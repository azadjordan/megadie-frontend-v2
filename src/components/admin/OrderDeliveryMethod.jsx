import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useUpdateCourierPickupMutation } from '../../features/orders/ordersApiSlice';
import { orderListParams } from '../../utils/adminOrderListState';
import { DELIVERY_METHOD_OPTIONS } from '../../utils/orderCourierShare';

const pickupActions = {
  needs_pickup: 'Arrange pickup',
  booked: 'View courier booking',
  review_booking: 'Review courier booking',
};
const secondary = 'min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 disabled:opacity-50';

export default function OrderDeliveryMethod({ order, focusMethod, listSearch, reloadOrder }) {
  const section = useRef(null);
  const writing = useRef(false);
  const [draft, setDraft] = useState(null);
  const [savedPickup, setSavedPickup] = useState(null);
  const [reloading, setReloading] = useState(false);
  const [savePickup, { isLoading, error, reset }] = useUpdateCourierPickupMutation();
  const orderPickup = order.courierPickup;
  const pickup = savedPickup && savedPickup.version > (orderPickup?.version ?? -1) ? savedPickup : orderPickup;
  const hasDriver = Boolean(order.deliveryWorker || (
    order.deliveryWorker === undefined && order.preparationMode === 'prepare_deliver' && order.packingSentAt && order.packingWorker
  ));
  const canEdit = pickup && order.status === 'Shipping' && !hasDriver && !order.stockFinalizedAt &&
    (!order.deliveryMovement?.departedAt || order.deliveryMovement?.slotsReturnedAt);

  useEffect(() => {
    if (focusMethod && section.current) {
      section.current.scrollIntoView({ block: 'center' });
      section.current.focus({ preventScroll: true });
    }
  }, [focusMethod]);

  const courierAction = pickupActions[pickup?.state];
  if (!canEdit && !courierAction) return null;

  const method = draft?.method ?? pickup.plan ?? '';
  const dirty = Boolean(draft && method && method !== pickup.plan);
  const stale = dirty && draft.version !== pickup.version;
  const busy = isLoading || reloading;
  const params = orderListParams(listSearch);
  params.set('pickup', order._id || order.id);

  async function save(event) {
    event.preventDefault();
    if (!dirty || stale || busy || error || writing.current) return;
    writing.current = true;
    try {
      const { data } = await savePickup({
        id: order._id || order.id,
        action: 'plan',
        plan: method,
        expectedRevision: draft.version,
      }).unwrap();
      setSavedPickup(data);
      setDraft(null);
      toast.success('Delivery method saved.');
    } catch { /* The mutation error is shown below. */ }
    finally { writing.current = false; }
  }

  async function reload() {
    setReloading(true);
    try {
      await reloadOrder().unwrap();
      setDraft(null);
      reset();
    } catch {
      toast.error('Could not reload the order. Try again.');
    } finally { setReloading(false); }
  }

  return <div ref={section} tabIndex={-1} className="space-y-2 border-t border-slate-200 pt-3">
    {canEdit && <form onSubmit={save} className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-44 flex-1 text-sm font-medium text-slate-700">Delivery method
          <select value={method} onChange={event => setDraft({ method: event.target.value, version: pickup.version })}
            disabled={busy || stale || Boolean(error)} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-base">
            <option value="" disabled>Choose delivery method</option>
            {DELIVERY_METHOD_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {dirty && <button type="submit" disabled={busy || stale || Boolean(error)} className={secondary}>{isLoading ? 'Saving…' : 'Save delivery method'}</button>}
      </div>
      {(error || stale) && <div className="flex flex-wrap items-center gap-2">
        <p role="alert" className="text-sm text-rose-700">{error?.data?.message || 'The order changed. Reload before saving the delivery method.'}</p>
        <button type="button" onClick={reload} disabled={busy} className={secondary}>Reload order</button>
      </div>}
    </form>}
    {courierAction && <Link to={'/admin/orders?' + params} className="inline-flex min-h-11 items-center text-sm font-semibold text-blue-800 underline">{courierAction}</Link>}
  </div>;
}
