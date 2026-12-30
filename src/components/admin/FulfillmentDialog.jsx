import { FiChevronDown } from 'react-icons/fi';
import CourierSelector from '../../features/couriers/CourierSelector';
import { useRef, useState } from 'react';
import { toast } from 'react-toastify';
import PackingDialog from '../packing/PackingDialog';
import LocationFields from '../common/LocationFields';
import { needsMapReview } from '../../utils/customerLocation';
import { packingPrimary, packingSecondary } from '../../utils/packing';
import { useGetFulfillmentQuery, useSaveFulfillmentMutation } from '../../features/orders/ordersApiSlice';

const methods = [['company','Our team'],['courier','External courier'],['collection','Customer collection'],['undecided','Decide later']];
const input = 'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal';

export default function FulfillmentDialog({ orderId, onClose }) {
  const query = useGetFulfillmentQuery(orderId, { refetchOnMountOrArgChange: true });
  const current = query.currentData?.data;
  const [refresh, setRefresh] = useState(0);
  const retry = async () => { if (!(await query.refetch()).error) setRefresh(n => n + 1); };
  if (!current || query.isError) return <PackingDialog title="Arrange fulfillment" onClose={onClose}>
    {query.isError ? <button className={packingSecondary} onClick={retry}>Reload assignment</button> : 'Loading assignment…'}
  </PackingDialog>;
  return <Editor key={refresh} data={current} refreshing={query.isFetching} reload={retry} onClose={onClose} />;
}

function Editor({ data, refreshing, reload, onClose }) {
  const [initial] = useState(data);
  const { sheet, plan, pickup, staff, out } = initial;
  const [save, mutation] = useSaveFulfillmentMutation();
  const [error, setError] = useState('');
  const sending = useRef(false);
  const originalPacker = (sheet.sentAt && sheet.worker?.id) || (plan.manual ? 'manual' : '');
  const originalPerson = plan.worker ? 'worker/' + plan.worker : plan.owner ? 'owner/' + plan.owner : '';
  const [packer,setPacker] = useState(originalPacker);
  const [method,setMethod] = useState(out ? 'company' : plan.method);
  const [person,setPerson] = useState(originalPerson);
  const [details,setDetails] = useState(sheet.deliveryDetails);
  const [instructions,setInstructions] = useState(initial.driverInstructions);
  const [saveDefault,setDefault] = useState(false);
  const [map,setMap] = useState(false);
  const [confirmed,setConfirmed] = useState({});
  const [courier,setCourier] = useState(plan.provider || null);
  const courierId = courier?._id || null;
  const courierChanged = method === 'courier' && (plan.courier || null) !== courierId;
  const [handoff,setHandoff] = useState(false);
  const [manual,setManual] = useState('');
  const [role,personId] = person.split('/');
  const dualRole = staff.find(user => user._id === personId && user.isWorker && user.isAdmin && user.canDeliverAsOwner);
  const worker = staff.find(user => user._id === packer && user.isWorker);
  const driver = staff.find(user => user._id === personId && (role === 'worker' ? user.isWorker : user.isAdmin && user.canDeliverAsOwner));
  const deliveryChanged = courierChanged || method !== plan.method || (method === 'company' && person !== originalPerson) || plan.conflict;
  const packerChanged = originalPacker !== packer;
  const isWorker = method === 'company' && role === 'worker';
  const location = !out && (method === 'courier' || method === 'company');
  const detailsChanged = location && (saveDefault || JSON.stringify(details) !== JSON.stringify(sheet.deliveryDetails) || !sheet.deliverySavedToOrder);
  const instructionsChanged = !out && isWorker && (instructions !== initial.driverInstructions || originalPerson !== person);
  const dirty = packerChanged || deliveryChanged || detailsChanged || instructionsChanged || manual;
  const ready = manual === 'ready';
  const stale = sheet.version !== data.sheet.version;
  const missingDestination = !details.address?.trim() && !details.googleMapsUrl?.trim();
  const missingCourier = method === 'courier' && (missingDestination || !details.contactName?.trim() || !details.phoneNumber?.trim());
  const busy = mutation.isLoading || refreshing;
  const hasBooking = ['booked','review_booking'].includes(pickup.state);
  const emptyCourierLabel = hasBooking && !plan.courier ? 'Keep booking with ' + pickup.booking.courierName : 'Decide later';
  const cancellation = hasBooking && (method !== 'courier' || courierChanged);
  const needsReservation = !out && !sheet.packedAt && sheet.items.some(item => item.reservedQty !== item.qty);
  const stop = packerChanged && sheet.sentAt && (packer === 'manual' || sheet.summary.pickedUnits > 0);
  const bases = [sheet.deliveryDetails, ...(saveDefault ? [sheet.customerLocation] : [])];
  const immediate = ready && handoff && method !== 'undecided';
  const keepingBooking = hasBooking && !cancellation;
  const reviewFirst = keepingBooking && (plan.unavailable || pickup.state === 'review_booking' || detailsChanged);
  const courierBlocked = method === 'courier' && (keepingBooking ? reviewFirst : !courier?.isActive);
  const disabled = busy || !dirty || stale || error || plan.paused || initial.blocked ||
    (method === 'company' && (!driver || (out && (!confirmed.transfer || person === originalPerson)))) ||
    (needsReservation && (packerChanged || ready)) || (cancellation && !confirmed.cancel) || (stop && !confirmed.stop) || (manual && !confirmed.manual) ||
    (detailsChanged && !map && needsMapReview(bases,details)) ||
    (immediate && (missingCourier || (isWorker && missingDestination) || !confirmed.handoff || courierBlocked));
  const title = out ? 'Transfer responsibility' : sheet.sentAt || sheet.packedAt || plan.manual || sheet.pickupPlan ? 'Edit fulfillment' : 'Arrange fulfillment';
  const close = () => { if (!dirty || window.confirm('Discard unsaved changes?')) onClose(); };
  const change = (key,value) => { setDetails({ ...details,[key]:value }); setMap(false); };
  const check = (key,label) => <label className="flex min-h-11 items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm">
    <input type="checkbox" className="mt-1" checked={Boolean(confirmed[key])} onChange={e => setConfirmed({ ...confirmed,[key]:e.target.checked })} />{label}</label>;
  async function submit() {
    if (disabled || sending.current) return;
    sending.current = true;
    try {
      await save({ id:sheet.orderId, expectedRevision:sheet.version, deliveryRevision:sheet.deliveryRevision,
        ...(packerChanged ? { packer, stopped:confirmed.stop } : {}),
        ...(deliveryChanged ? { plan:{ method, ...(method === 'company' ? { [role]:personId } : method === 'courier' ? { courierId } : {}) },
          confirmedHandover:confirmed.transfer, cancelledBooking:confirmed.cancel } : {}),
        ...(detailsChanged ? { details, confirmedMapLocation:map, saveCustomerLocation:saveDefault, expectedCustomerLocation:sheet.customerLocation } : {}),
        ...(instructionsChanged ? { driverInstructions:instructions } : {}),
        ...(manual ? { manual, confirmedSources:confirmed.manual, handoff:immediate,
          confirmedBooking:confirmed.handoff, confirmedReceived:confirmed.handoff } : {}),
      }).unwrap();
      toast.success('Fulfillment saved.');
      onClose();
    } catch (failure) { setError(failure.data?.message || 'Save status unknown. Check the latest assignment before trying again.'); }
    finally { sending.current = false; }
  }
  return <PackingDialog title={title} busy={mutation.isLoading} onClose={close} footer={<div className="space-y-2">
    {stale || error ? <div role="alert" className="text-sm text-amber-900">{error || 'This order changed.'}
      <button disabled={busy} className={packingSecondary} onClick={reload}>Reload saved assignment</button></div> :
      <button className={packingPrimary + ' w-full'} disabled={Boolean(disabled)} onClick={submit}>
        {mutation.isLoading ? 'Saving…' : immediate ? 'Confirm preparation and handoff' : ready ? 'Mark ready' : manual ? 'Reopen preparation' : 'Save fulfillment'}
      </button>}
  </div>}>
    <div className="mb-4 break-words"><p className="font-semibold">{sheet.label}</p>
      <p className="text-sm text-slate-600">{sheet.orderNumber} · {sheet.summary.totalItems} {sheet.summary.totalItems === 1 ? 'product' : 'products'} · {sheet.summary.pickedUnits} of {sheet.summary.totalUnits} units collected</p>
    </div>
    {initial.blocked || plan.paused ? <p>Assignment editing is unavailable. Review the order status.</p> :
    <fieldset disabled={busy || stale} className="min-w-0 space-y-4">
      {needsReservation && <p className="text-sm text-amber-800">Reserve all items before assigning packing. You can still save a delivery choice.</p>}
      {!out && (sheet.packedAt ? <p>Prepared by {sheet.packedBy || sheet.worker?.name || 'admin'}</p> :
        <label className="block text-sm font-semibold">Packing
          <select aria-label="Packing" disabled={needsReservation} className={input} value={packer} onChange={e => {setPacker(e.target.value); setManual(''); setConfirmed({});}}>
            <option value="" disabled={Boolean(originalPacker)}>Choose later</option>
            {sheet.worker && !staff.some(p => p._id === sheet.worker.id && p.isWorker) && <option value={sheet.worker.id} disabled>{sheet.worker.name} · unavailable</option>}
            {staff.filter(p => p.isWorker).map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
            <option value="manual">Manual preparation</option>
          </select>
        </label>)}
      {stop && check('stop',packer === 'manual' ? 'Picking stopped and all goods are back in their original slots.' : 'Picking stopped. The new packer will check the existing carton.')}
      {!out && <fieldset className="grid min-w-0 grid-cols-2 gap-2"><legend className="mb-2 text-sm font-semibold">Delivery method</legend>
        {methods.map(([value,label]) => <label key={value} className={'flex min-h-12 items-center gap-2 rounded-lg border p-2 text-sm ' + (method === value ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200')}>
          <input name="method" type="radio" checked={method === value} onChange={() => {setMethod(value); setConfirmed({}); setHandoff(false);}} />{label}</label>)}
      </fieldset>}
      {method === 'company' && <>
        <label className="block text-sm font-semibold">Who will deliver?
          <select aria-label="Who will deliver?" className={input} value={person} onChange={e => {setPerson(e.target.value);setInstructions(e.target.value === originalPerson ? initial.driverInstructions : '');setConfirmed({});}}>
            <option value="">Choose a person</option>
            {person && !driver && <option disabled value={person}>Unavailable · choose another person</option>}
            {staff.filter(p => p.isWorker).map(p => <option key={p._id} value={(dualRole === p && role === 'owner' ? 'owner/' : 'worker/') + p._id}>{p.name}{p.isAdmin && p.canDeliverAsOwner ? ' · Worker or owner' : p._id === worker?._id ? ' · Same as packing worker' : ' · Worker'}</option>)}
            {staff.filter(p => !p.isWorker && p.isAdmin && p.canDeliverAsOwner).map(p => <option key={p._id} value={'owner/' + p._id}>{p.name} · Owner</option>)}
          </select>
        </label>
        {dualRole && <label className="block text-sm">Delivering as
          <select className={input} value={role} onChange={e => {setPerson(e.target.value + '/' + personId); setConfirmed({}); setInstructions('');}}>
            <option value="worker">Worker</option><option value="owner">Owner</option>
          </select></label>}
        {out && check('transfer','The carton is physically with the selected person.')}
      </>}
      {method === 'courier' && (!immediate || hasBooking) && <label className="block text-sm font-semibold">
        Courier {!hasBooking && <span className="font-normal text-slate-500">(optional)</span>}
        <span className="relative mt-1 flex min-h-11 items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal focus-within:ring-2 focus-within:ring-blue-600">
          <span className="min-w-0 break-words" aria-hidden="true">{courier?.name || emptyCourierLabel}</span>
          <FiChevronDown aria-hidden="true" className="shrink-0" />
          <select aria-label="Courier" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={courierId || ''} onChange={e => {
            setCourier(initial.couriers.find(row => row._id === e.target.value) || null);
            setConfirmed({...confirmed, cancel:false, handoff:false});
          }}>
            <option value="">{emptyCourierLabel}</option>
            {courier && !initial.couriers.some(row => row._id === courierId) &&
              <option value={courierId} disabled={!courier.isActive}>{courier.name}{!courier.isActive && ' · Inactive'}</option>}
            {initial.couriers.map(row => <option key={row._id} value={row._id}>{row.name}</option>)}
          </select>
        </span>
      </label>}
      {method === 'courier' && plan.unavailable && !courierChanged &&
        <p className="text-sm text-amber-800">This courier is unavailable. Review the arrangement before pickup.</p>}
      {pickup.booking && hasBooking &&
        <p className="break-words text-sm font-medium">Existing courier booking · {pickup.booking.courierName}</p>}
      {cancellation && check('cancel','I cancelled the pickup with ' + pickup.booking.courierName + '.')}
      {location && <details open={missingDestination || missingCourier} className="rounded-xl border border-slate-200 p-3">
        <summary className="cursor-pointer text-sm font-semibold">Delivery details</summary>
        <div className="mt-3 space-y-3">
          {['contactName','phoneNumber','secondaryPhoneNumber'].map((key,index) => <label key={key} className="block text-sm">
            {['Recipient name','Phone number','Backup phone'][index]}<input className={input} value={details[key] || ''} onChange={e => change(key,e.target.value)} /></label>)}
          <LocationFields value={details} onChange={change} baseLocations={bases} confirmedMapLocation={map} onConfirmMap={setMap}
            customerLocation={sheet.customerLocation} onUseDefault={() => {setDetails({...details,...sheet.customerLocation});setMap(false);}}
            saveDefault={saveDefault} onSaveDefault={setDefault} />
          {isWorker && <label className="block text-sm">Instructions visible to the driver
            <textarea className={input} value={instructions} maxLength={1000} onChange={e=>setInstructions(e.target.value)} /></label>}
        </div>
      </details>}
      {location && (missingCourier || (isWorker && missingDestination)) && <p className="text-sm text-amber-800">
        {missingCourier ? 'Add the recipient, phone and address or map before booking.' : 'Add an address or map before departure.'} Packing can continue.
      </p>}
      {deliveryChanged && plan.driver && <p className="text-sm text-amber-800">{plan.driver} will no longer be responsible for delivery.</p>}
      {packer === 'manual' && !out && !plan.returned && <div className="space-y-2">
        <button type="button" className={packingSecondary} onClick={() => {setManual(manual ? '' : sheet.packedAt ? 'reopen' : 'ready');setConfirmed({});}}>
          {manual ? 'Cancel preparation change' : sheet.packedAt ? 'Reopen manual preparation' : 'Review items and mark ready'}</button>
        {ready && sheet.items.map(item => <div key={item.productId} className="break-words text-sm">
          <p className="font-medium">{item.name} · {item.qty} {item.unit}</p>
          {item.allocations.map(a => <p key={a.allocationId}>{a.slot} · {a.qty}</p>)}</div>)}
        {manual && check('manual',ready ? 'I prepared the complete carton from these slots and verified all quantities.' : 'Reopen preparation and keep the recorded picks.')}
        {ready && method !== 'undecided' && <label className="flex gap-2 text-sm"><input type="checkbox" checked={handoff} onChange={e=>{setHandoff(e.target.checked);setConfirmed({...confirmed,handoff:false});}} />Record handoff now</label>}
        {immediate && method === 'courier' && !hasBooking &&
          <CourierSelector selected={courier} onSelect={row => { setCourier(row); setConfirmed({...confirmed,handoff:false}); }} />}
        {immediate && reviewFirst && <p className="text-sm text-amber-800">Turn off immediate handoff and review this booking before releasing the carton.</p>}
        {immediate && check('handoff',method === 'collection' ? 'The customer received the complete order.' : 'The selected person or confirmed courier has taken the carton.')}
      </div>}
      <div className="rounded-xl bg-slate-50 p-3 text-sm">
        {out ? 'Transfer to ' : (worker?.name || (packer === 'manual' ? 'Manual preparation' : 'Packing undecided')) + ' → '}
        <strong>{method === 'company' ? driver?.name || 'Choose a person' : method === 'courier' && courier ? courier.name : methods.find(([v])=>v===method)?.[1]}</strong>
      </div>
    </fieldset>}
  </PackingDialog>;
}
