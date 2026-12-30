import CourierSelector from '../../features/couriers/CourierSelector';
import { useRef, useState } from 'react';
import { toast } from 'react-toastify';
import PackingDialog from '../packing/PackingDialog';
import { useGetOrderMovementQuery, useUpdateOrderMovementMutation } from '../../features/orders/ordersApiSlice';
import { packingPrimary, packingSecondary } from '../../utils/packing';

const labels = {
  planned: 'Delivery plan changed', destination: 'Delivery details updated',
  manual_ready: 'Prepared manually', manual_reopened: 'Manual preparation reopened',
  assigned: 'Delivery worker changed', corrected: 'Recorded status corrected', departed: 'Out for delivery',
  delivered: 'Delivered', collected: 'Collected by customer', returned: 'Returned to store',
  reshelved: 'Returned to original slots', courier_booked: 'Courier pickup booked',
  courier_booking_cleared: 'Courier booking cleared', courier_booking_confirmed: 'Courier booking reconfirmed',
};
const descriptions = {
  departed: 'Confirm when the complete carton has physically left the store.',
  delivered: 'Confirm after the customer receives the complete order.',
  collected: 'Confirm after the customer collects the complete order.',
  returned: 'Confirm that all goods are physically back in the store. The order stays packed and reserved.',
  reshelved: 'Before changing stock or preparation, return every unit to its original slot.',
  corrected: 'Explain how the recorded event differs from what physically happened.',
};
const deliveryOwners = new Map([['azad', 'Azad'], ['momani', 'Momani']]);
const methodInput = 'mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base';

export function DeliveryHistory({ view }) {
  return <section aria-label="Delivery history">
    <h3 className="mb-3 text-sm font-semibold text-slate-900">Delivery history</h3>
    {view.history.length ? <ol className="space-y-4">{[...view.history].reverse().map((event, index) =>
      <li key={event._id || index} className="border-l-2 border-slate-200 pl-3 text-sm">
        <p className="font-medium">{labels[event.action] || event.action}{event.handler ? ' · ' + event.handler : ''}</p>
        <p className="text-xs text-slate-500">{event.at ? new Date(event.at).toLocaleString() : ''} · {event.actorName || 'Admin'}</p>
        {event.sources?.map((line,i) => <p key={i} className="break-words">{line.slot} · {line.sku} × {line.qty}</p>)}
        {event.note && <p className="mt-1 whitespace-pre-wrap break-words text-slate-600">{event.note}</p>}
      </li>)}</ol> : <p className="text-sm text-slate-500">No delivery events recorded.</p>}
  </section>;
}

export function DeliveryMovementForm({ order, action, view, saving, refreshing, save, reload, onSaved, onAssign }) {
  const [draft, setDraft] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const writing = useRef(false);
  const pickup = order.courierPickup;
  const plan = order.fulfillment;
  const direct = plan && action === 'delivered' && !view.isOut;
  const needsMethod = !plan && ['departed', 'delivered'].includes(action) && !view.isOut && !view.deliveryWorker;
  const planned = ['courier', 'collection'].includes(pickup?.plan) ? pickup.plan : '';
  const method = draft?.method ?? planned;
  const booking = pickup?.state === 'booked' ? pickup.booking : null;
  const courier = draft?.courier;
  const event = (needsMethod && method === 'collection') || (plan?.method === 'collection' && !view.isOut && ['departed','delivered'].includes(action)) ? 'collected' : action;
  const needsConfirmation = action === 'reshelved' || action === 'corrected';
  const stale = draft && draft.version !== view.version;
  const busy = saving || refreshing;
  const invalidMethod = needsMethod && (!['azad', 'momani', 'courier', 'collection'].includes(method) || (method === 'courier' && !booking && !courier));
  const reason = action === 'departed' ? view.departureReadyReason ?? view.readyReason
    : action === 'delivered' ? view.readyReason : '';
  const alreadyReshelved = action === 'reshelved' && view.movement?.slotsReturnedAt && !view.holdsGoods && view.status === 'Shipping';
  const invalidStage = (view.status !== 'Shipping' && !(action === 'corrected' && view.status === 'Delivered')) ||
    (action === 'departed' && view.isOut) || (action === 'returned' && !view.isOut) ||
    (action === 'reshelved' && (!view.holdsGoods || view.isOut)) ||
    (action === 'corrected' && !(view.isOut || view.status === 'Delivered'));
  const disabled = busy || stale || Boolean(error) || Boolean(reason) || invalidMethod || invalidStage ||
    (needsConfirmation && !confirmed) || ((action === 'corrected' || direct) && !note.trim());
  const buttonLabel = {
    departed: 'Mark out for delivery', delivered: 'Confirm receipt', collected: 'Confirm collection',
    returned: 'Confirm return to store', reshelved: 'Continue', corrected: 'Save correction',
  }[event];

  function change(values) {
    setDraft({ method, courier, version: view.version, ...values });
  }

  async function submit(e) {
    e.preventDefault();
    if (disabled || writing.current) return;
    writing.current = true;
    try {
      const owner = deliveryOwners.get(method);
      await save({ id: order._id, expectedRevision: view.version, action: event,
        ...(needsMethod ? { method: owner ? 'company' : method, ...(owner ? { handler: owner } : method === 'courier' && !booking ? { courierId: courier._id } : {}) } : {}),
        ...(direct ? { note: note.trim() } : {}),
        ...(action === 'corrected' ? { confirmedCorrection: confirmed, note: note.trim() } : {}),
        confirmedReady: true, confirmedReceived: true, confirmedReturn: true,
      }).unwrap();
      toast.success(labels[event] + '.');
      await onSaved();
    } catch (err) {
      setConfirmed(false);
      setError(err?.data?.message || 'Could not confirm the update. Reload to check what was saved.');
    } finally { writing.current = false; }
  }

  async function reloadMovement() {
    if (!await reload()) return;
    setDraft(null); setConfirmed(false); setError('');
  }

  if (alreadyReshelved) return <div className="space-y-3">
    <p role="status" className="text-sm">The goods are already recorded back in their original slots.</p>
    <button type="button" className={packingPrimary} onClick={onSaved}>Continue</button>
  </div>;

  return <form onSubmit={submit} className="space-y-4">
    {!invalidStage && <>
      <p className="text-sm leading-6 text-slate-600">{descriptions[event]}</p>
      {view.isOut && ['delivered', 'returned'].includes(action) &&
        <p className="text-sm font-medium">Handed to {view.movement?.handler || view.deliveryWorker?.name || 'delivery team'}</p>}
      {plan && !view.isOut && ['departed','delivered'].includes(action) && <p className="break-words font-semibold">{plan.label}{pickup?.booking && ' · ' + pickup.booking.courierName}</p>}
      {!plan && !view.isOut && ['departed', 'delivered'].includes(action) && (view.deliveryWorker
        ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3">
          <div><p className="text-xs text-slate-500">Delivery worker</p><p className="font-semibold">{view.deliveryWorker.name}</p></div>
          {onAssign && <button type="button" className={packingSecondary} onClick={onAssign} disabled={busy}>Change delivery worker</button>}
        </div>
        : <fieldset disabled={busy || Boolean(error) || stale} className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
          <label className="text-sm font-medium">Delivery method
            <select className={methodInput} disabled={Boolean(booking)} value={method} onChange={e => change({ method: e.target.value, courier: null })}>
              <option value="">Choose delivery method</option>
              {[...deliveryOwners].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              <option value="courier">Courier</option><option value="collection">Customer collection</option>
            </select>
          </label>
          {method === 'courier' && (booking
            ? <p className="self-center break-words font-medium">Booked with {booking.courierName}</p>
            : <div className="min-w-0 sm:col-span-2"><CourierSelector selected={courier} onSelect={row => change({ courier: row })} /></div>)}
        </fieldset>)}
      {view.manualPreparation && ['departed', 'delivered'].includes(action) &&
        <p className="text-xs leading-5 text-slate-600">The complete order must be prepared from its reserved slots.</p>}
      {(direct || action === 'corrected') && <label className="block text-sm font-medium">{direct ? 'Why was departure not recorded?' : 'Reason'}
        <textarea className={methodInput} value={note} maxLength={500} rows={2} disabled={busy || Boolean(error)} onChange={e => { change({}); setNote(e.target.value); }} />
      </label>}
      {needsConfirmation && <label className="flex items-start gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        <input type="checkbox" checked={confirmed} disabled={busy || Boolean(error)} onChange={e => { change({}); setConfirmed(e.target.checked); }} className="mt-1 h-4 w-4 shrink-0" />
        {action === 'reshelved' ? 'Every unit is physically back in its original slot.' : 'This event was recorded by mistake, and the correction matches the physical situation.'}
      </label>}
      {reason && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{reason}</p>}
      <button type="submit" className={packingPrimary} disabled={disabled}>{saving ? 'Saving…' : buttonLabel}</button>
    </>}
    {invalidStage && <p role="status" className="rounded-xl bg-slate-50 p-3 text-sm">{view.isOut && action === 'departed' ? 'This order is already out for delivery.' : 'The order’s delivery status changed. Review the current status before recording this action.'}</p>}
    {(error || stale) && <div className="space-y-2">
      <p role="alert" className="text-sm text-rose-700">{error || 'The delivery changed while you were reviewing it.'}</p>
      <button type="button" className={packingSecondary} disabled={busy} onClick={reloadMovement}>Check latest delivery</button>
    </div>}
  </form>;
}

export default function DeliveryMovementModal({ open, order, action, onClose, onSaved }) {
  if (!open || !order?._id) return null;
  return <StockMovementDialog order={order} action={action} onClose={onClose} onSaved={onSaved} />;
}

function StockMovementDialog({ order, action, onClose, onSaved }) {
  const query = useGetOrderMovementQuery(order._id, { refetchOnMountOrArgChange: true });
  const [save, { isLoading }] = useUpdateOrderMovementMutation();
  const view = query.currentData?.data;
  return <PackingDialog title="Change reserved stock" onClose={onClose} busy={isLoading}>
    {query.isError ? <button type="button" className={packingSecondary} onClick={query.refetch}>Retry loading delivery</button>
      : !view ? <p role="status">Loading delivery…</p>
      : <DeliveryMovementForm order={order} view={view} action={action} saving={isLoading} refreshing={query.isFetching}
        save={save} reload={async () => !(await query.refetch()).error} onSaved={onSaved || onClose} />}
  </PackingDialog>;
}
