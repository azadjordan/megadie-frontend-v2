import CourierShareDialog from './CourierShareDialog';
import PickupPhotos from './PickupPhotos';
import FulfillmentDialog from './FulfillmentDialog';
import { useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { Link } from 'react-router-dom';
import PackingDialog from '../packing/PackingDialog';
import StockReturnAssignment from './StockReturnAssignment';
import DeliveryAssignmentForm from './DeliveryAssignmentForm';
import CourierPickupPanel from './CourierPickupPanel';
import DeliveryDetailsEditor from './DeliveryDetailsEditor';
import DeliveryMethodForm from './DeliveryMethodForm';
import OrderEvidence, { OrderEvidenceButton } from './OrderEvidence';
import { DeliveryHistory, DeliveryMovementForm } from './DeliveryMovementModal';
import { useGetOrderByIdQuery, useGetOrderMovementQuery, useUpdateCourierPickupMutation, useUpdateOrderMovementMutation } from '../../features/orders/ordersApiSlice';
import { adminDeliveryLabels, canChangeDeliveryMethod, canShareCourierMessage, canShareWithCourier, getAdminDeliveryAction } from '../../utils/adminOrderActions';
import { copyTextToClipboard } from '../../utils/clipboard';
import { buildCourierShareText, canCopySavedCourierMessage, sameCourierContact } from '../../utils/orderCourierShare';
import { packingPrimary, packingSecondary } from '../../utils/packing';

const taskSections = {
  collection: 'departed', fulfillment: 'plan', manual_ready: 'plan',
  choose_method: 'method', arrange_pickup: 'booking', review_booking: 'booking',
  handoff: 'departed', manual_handoff: 'departed', receipt: 'delivered',
  history: 'history', details: 'details',
};
const sectionLabels = {
  details: 'Delivery details', message: 'Courier message', method: 'Change delivery method',
  booking: 'Courier booking', assignment: 'Delivery worker', departed: 'Record handoff',
  delivered: 'Record receipt', returned: 'Return to store', corrected: 'Correct recorded status',
  history: 'Delivery history',
};
const movements = ['departed', 'delivered', 'returned', 'corrected'];
const pickupMessages = {
  plan: 'Delivery method saved.', book: 'Courier pickup booked.',
  keep: 'Courier booking reconfirmed.', clear: 'Courier booking cleared.',
};

export default function AdminDeliveryDialog({ orderId, onClose, initialSection = '' }) {
  const [selection, setSelection] = useState(initialSection);
  const [bookingChoice, setBookingChoice] = useState(null);
  const [shareOrigin, setShareOrigin] = useState(null);
  const [assignReturn, setAssignReturn] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);
  const [detailsDirty, setDetailsDirty] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [pickupError, setPickupError] = useState('');
  const writingPickup = useRef(false);
  const orderQuery = useGetOrderByIdQuery(orderId, { refetchOnMountOrArgChange: true });
  const order = orderQuery.currentData?.data;
  const action = order ? getAdminDeliveryAction(order) : 'details';
  const section = selection || taskSections[action];
  const needsMovement = Boolean(order && (movements.includes(section) || section === 'history'));
  const movementQuery = useGetOrderMovementQuery(orderId, { skip: !needsMovement, refetchOnMountOrArgChange: true });
  const view = movementQuery.currentData?.data;
  const [savePickupRequest, { isLoading: savingPickup }] = useUpdateCourierPickupMutation();
  const [saveMovement, { isLoading: savingMovement }] = useUpdateOrderMovementMutation();
  const pickup = order?.courierPickup;
  // Preserve a pending selection across the share preview only for this pickup revision.
  const choice = bookingChoice && bookingChoice.version === pickup?.version ? bookingChoice.courier : undefined;
  const busy = editingDetails || assigning || savingPickup || savingMovement;
  const refreshing = orderQuery.isFetching || movementQuery.isFetching;
  const out = order?.status === 'Shipping' && order.deliveryMovement?.departedAt &&
    !order.deliveryMovement.returnedAt && !order.deliveryMovement.slotsReturnedAt;
  const active = order?.status === 'Shipping' && !order.stockFinalizedAt;
  const plan = order?.fulfillment;
  const canEdit = active && !plan?.paused && (!plan || !out || order.deliveryMovement.method === 'company');
  const editLabel = out ? 'Transfer responsibility' : order?.packingSentAt || plan?.manual || order?.pickupPlan ? 'Edit fulfillment' : 'Arrange fulfillment';
  const canHandoff = plan ? ['handoff','collection'].includes(action) : active && !out && order.allocationStatus === 'Allocated' &&
    (!order.packingSentAt || order.packedAt);
  const hasBooking = ['can_book', 'booked', 'review_booking', 'needs_pickup'].includes(pickup?.state);
  const canCorrect = !order?.stockFinalizedAt && (out || order?.status === 'Delivered');
  const canShare = order && canShareCourierMessage(order);
  const shareAvailable = canShareWithCourier(order);
  const sameRevision = !pickup || !view || pickup.version === view.version;
  const options = order ? [
    'details', ...(canShare && !shareAvailable ? ['message'] : []), ...(canChangeDeliveryMethod(order) ? ['method'] : []),
    ...(canEdit && section !== 'plan' ? ['assignment'] : []), ...(hasBooking && section !== 'plan' ? ['booking'] : []),
    ...(canHandoff ? (action === 'collection' ? ['departed'] : ['departed', 'delivered']) : []), ...(out ? ['returned'] : []),
    ...(canCorrect ? ['corrected'] : []), 'history',
  ].filter(option => option !== section) : [];

  function goTo(next) {
    if (busy || (detailsDirty && !window.confirm('Discard unsaved delivery details?'))) return;
    if (next === 'share' && section !== 'message') {
      setShareOrigin({ selection, courier: section === 'booking' ? choice : undefined, version: pickup?.version });
    } else if (next !== 'message' && next !== 'share') {
      setShareOrigin(null);
    }
    if (next !== 'share') setPickupError('');
    setSelection(next);
  }

  async function reloadOrder() {
    const result = await orderQuery.refetch();
    if (result.error) toast.error('Could not reload the order. Try again.');
    return result.data?.data;
  }

  async function reloadMovement() {
    const [latestOrder, latestMovement] = await Promise.all([reloadOrder(), movementQuery.refetch()]);
    return Boolean(latestOrder && !latestMovement.error);
  }

  async function refreshTask() {
    setSelection('');
    await reloadOrder();
  }

  async function savePickup(update, version = pickup.version) {
    if (busy || refreshing || pickupError || writingPickup.current) return;
    writingPickup.current = true;
    try {
      if (update.action === 'bookDepart') {
        await saveMovement({ id:orderId, expectedRevision:version, action:'departed', confirmedBooking:true,
          confirmedReady:true, courierId:update.courierId }).unwrap();
        toast.success('Courier handoff recorded.');
      } else {
        await savePickupRequest({ id: orderId, expectedRevision: version, ...update }).unwrap();
        toast.success(pickupMessages[update.action]);
      }
      await refreshTask();
    } catch (error) {
      setPickupError(error?.data?.message || 'Could not save courier pickup.');
    } finally { writingPickup.current = false; }
  }

  async function reloadPickup() {
    if (!await reloadOrder()) return false;
    setPickupError('');
    return true;
  }

  const needsDetails = !canCopySavedCourierMessage(order);

  async function copyCourierMessage() {
    if (needsDetails) { goTo('message'); return; }
    try {
      const latest = await reloadOrder();
      if (!latest || !canShareCourierMessage(latest) || !sameCourierContact(order, latest) || !canCopySavedCourierMessage(latest) ||
        latest.resolvedDelivery.revision !== order.resolvedDelivery.revision ||
        (section === 'share' && (!canShareWithCourier(latest) || buildCourierShareText(latest) !== buildCourierShareText(order)))) {
        toast.warning('Delivery changed. Review the current order first.');
        return;
      }
      await copyTextToClipboard(buildCourierShareText(latest));
      toast.success('Courier message copied.');
    } catch { toast.error('Could not copy the courier message. Try again.'); }
  }

  function renderSection() {
    if (section === 'plan' && plan) return <div className="space-y-2">
      <p className="break-words text-sm">{plan.label}{plan.courierName && ' · ' + plan.courierName}</p>
      {pickup?.state === 'booked' && !plan.ready && <p className="text-sm text-emerald-800">Pickup booked. Finish packing before handoff.</p>}
      {['can_book', 'booked'].includes(pickup?.state) && <button type="button" className={packingSecondary}
        disabled={busy || refreshing} onClick={() => goTo('booking')}>
        {pickup.state === 'can_book' ? 'Arrange pickup' : 'Manage booking'}
      </button>}
      {plan.issue && <p className="text-sm text-amber-800">{plan.issue}</p>}
      {canEdit && <button type="button" className={packingPrimary + ' block'} onClick={() => goTo('assignment')}>{editLabel}</button>}
    </div>;
    if (section === 'method') return <DeliveryMethodForm order={order} saving={savingPickup}
      refreshing={refreshing} error={pickupError} onSave={savePickup} onReload={reloadPickup} />;
    if (section === 'booking') return hasBooking
      ? <CourierPickupPanel key={pickup.version} plan={plan} needsDetails={Boolean(plan && needsDetails)}
          choice={choice} setChoice={courier => setBookingChoice({ version: pickup.version, courier })}
          pickup={pickup} saving={busy || refreshing} error={pickupError} onAction={savePickup} onReload={reloadPickup}>
        {shareAvailable ? <button type="button" className={packingPrimary} disabled={busy || refreshing || Boolean(pickupError)}
          onClick={() => goTo('share')}>Share with courier</button> :
          plan && needsDetails && <button type="button" className={packingSecondary} disabled={busy || refreshing}
            onClick={() => goTo('details')}>Add delivery details</button>}
      </CourierPickupPanel>
      : <p className="text-sm text-slate-600">There is no active courier booking.</p>;
    if (section === 'assignment' && plan) return <p>Check the current trip before changing responsibility.</p>;
    if (section === 'assignment') return <DeliveryAssignmentForm orderId={orderId} onBusyChange={setAssigning}
      onSaved={() => { setAssigning(false); void refreshTask(); }} />;
    if (section === 'message' && !canShare) return <p>Review the current delivery method before copying.</p>;
    if (['details', 'message'].includes(section)) return <DeliveryDetailsEditor key={section} order={order}
      showCourierTools={section === 'message'} onReload={reloadOrder} onSaved={reloadOrder}
      onBusyChange={setEditingDetails} onDirtyChange={setDetailsDirty} />;
    if (movementQuery.isError) return <div className="space-y-2">
      <p role="alert" className="text-sm text-rose-700">Could not load delivery movement.</p>
      <button type="button" className={packingSecondary} onClick={reloadMovement}>Try again</button>
    </div>;
    if (!view) return <p role="status" className="text-sm text-slate-600">Loading delivery status…</p>;
    if (!sameRevision) return <div className="space-y-2">
      <p role="status" className="text-sm text-slate-600">Delivery changed. Check the latest order before continuing.</p>
      <button type="button" className={packingSecondary} disabled={refreshing} onClick={reloadMovement}>Check latest delivery</button>
    </div>;
    if (section === 'history') return <div className="space-y-3">
      <DeliveryHistory view={view} />
      <OrderEvidenceButton orderId={orderId} hasWorkerWork={order.hasWorkerWork} onOpen={() => goTo('evidence')} />
    </div>;
    return <DeliveryMovementForm key={section} order={order} action={section} view={view}
      saving={savingMovement} refreshing={refreshing} save={update => {
        setSelection(section);
        return saveMovement(update);
      }} reload={reloadMovement} onSaved={refreshTask}
      onAssign={active ? () => goTo('assignment') : undefined} />;
  }

  if (section === 'share') return <CourierShareDialog order={order} query={orderQuery}
    selectedCourier={shareOrigin?.courier} selectionVersion={shareOrigin?.version}
    onReview={() => goTo('message')} onCopy={copyCourierMessage}
    onBack={shareOrigin ? () => goTo(shareOrigin.selection) : undefined} onClose={onClose} />;
  if (assignReturn) return <StockReturnAssignment orderId={orderId} onClose={() => setAssignReturn(false)} />;
  if (order?.stockReturn?.task) return <PackingDialog title="Delivery" onClose={onClose}>
    <p className="mb-3 text-sm text-slate-700">{order.stockReturn.releasedAt ? 'Stock was released through a return.' : 'Fulfillment is paused for a return to slots.'}</p>
    <Link className={packingPrimary} to={'/admin/returns/' + order.stockReturn.task} onClick={onClose}>View return</Link>
  </PackingDialog>;
  if (plan && section === 'assignment' && canEdit) return <FulfillmentDialog orderId={orderId} onClose={onClose} />;
  if (section === 'evidence') return <PackingDialog key="evidence" title="Photos & notes" onClose={onClose} wide>
    <button type="button" className={packingSecondary + ' mb-4'} onClick={() => goTo(taskSections[action] === 'history' ? '' : 'history')}>Back to delivery history</button>
    <OrderEvidence orderId={orderId} />
  </PackingDialog>;

  return <PackingDialog title="Delivery" wide={section === 'message'} busy={busy} onClose={() => {
    if (!detailsDirty || window.confirm('Discard unsaved delivery details?')) onClose();
  }}>
    {orderQuery.isError ? <div className="space-y-3">
      <p role="alert" className="text-sm text-rose-700">Could not load this order.</p>
      <button type="button" className={packingSecondary} onClick={reloadOrder}>Reload order</button>
    </div> : !order ? <p role="status" className="text-sm text-slate-600">Loading order…</p> :
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-semibold text-slate-900">{order.user?.name || 'Order ' + order.orderNumber}</p>
            {order.user?.name && <p className="text-xs text-slate-500">{order.orderNumber}</p>}
          </div>
          {selection && <button type="button" className={packingSecondary} disabled={busy} onClick={() => goTo(section === 'message' && shareAvailable ? 'share' : '')}>
            {section === 'message' && shareAvailable ? 'Back to sharing' : 'Back to current task'}</button>}
        </div>
        {!['method', 'booking', 'history'].includes(section) && <h3 className="text-sm font-semibold text-slate-900">
          {selection ? sectionLabels[section] : action === 'manual_handoff' ? 'Confirm handoff' : adminDeliveryLabels[action]}
        </h3>}
        {plan && pickup?.state === 'review_booking' && section !== 'booking' &&
          <button className={packingSecondary} disabled={busy} onClick={() => goTo('booking')}>Review outstanding courier booking</button>}
        {renderSection()}
        {!shareAvailable && active && order.packedAt && !out && order.hasWorkerWork && <PickupPhotos key={orderId} orderId={orderId} />}
        {shareAvailable && !['booking', 'message'].includes(section) &&
          <button type="button" className={packingSecondary} disabled={busy || refreshing || detailsDirty}
            onClick={() => goTo('share')}>Share with courier</button>}
        {plan?.ready && active && !out && !plan.returned && <button className={packingSecondary}
          disabled={busy || refreshing} onClick={() => setAssignReturn(true)}>Start return to slots</button>}
        {active && order.deliveryMovement?.returnedAt && !order.deliveryMovement?.slotsReturnedAt &&
          <div className="space-y-2 rounded-xl bg-slate-50 p-3 text-sm">
            <p>Keep the carton packed for redelivery, or return the items to their slots and release the reservations.</p>
            <button type="button" className={packingSecondary} disabled={busy || refreshing} onClick={() => setAssignReturn(true)}>Start return to slots</button>
          </div>}
        {options.length > 0 && <details key={'actions-' + section} className="border-t border-slate-200 pt-2">
          <summary className="cursor-pointer py-2 text-sm font-medium text-slate-700">More delivery actions</summary>
          <div className="flex flex-wrap gap-2 pt-2">
            {options.map(option => <button key={option} type="button" className={packingSecondary}
              disabled={busy} onClick={() => goTo(option)}>{option === 'assignment' && plan ? editLabel : sectionLabels[option]}</button>)}
            {active && out && <button type="button" className={packingSecondary} disabled={busy || refreshing}
              onClick={() => setAssignReturn(true)}>Received with a discrepancy</button>}
          </div>
        </details>}
      </div>}
  </PackingDialog>;
}
