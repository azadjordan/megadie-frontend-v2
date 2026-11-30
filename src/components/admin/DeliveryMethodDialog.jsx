import { useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { useGetOrderByIdQuery, useUpdateCourierPickupMutation } from '../../features/orders/ordersApiSlice';
import { canChangeDeliveryMethod } from '../../utils/adminOrderActions';
import { DELIVERY_METHOD_OPTIONS } from '../../utils/orderCourierShare';
import { packingPrimary, packingSecondary } from '../../utils/packing';
import PackingDialog from '../packing/PackingDialog';

export default function DeliveryMethodDialog({ orderId, choosing, onClose, onSaved }) {
  const [draft, setDraft] = useState(null);
  const writing = useRef(false);
  const query = useGetOrderByIdQuery(orderId, { refetchOnMountOrArgChange: true });
  const [updatePickup, { isLoading: saving, error, reset }] = useUpdateCourierPickupMutation();
  const order = query.currentData?.data;
  const pickup = order?.courierPickup;
  const method = draft?.method ?? pickup?.plan ?? '';
  const canEdit = pickup && canChangeDeliveryMethod(order);
  const changed = Boolean(method) && method !== pickup?.plan;
  const stale = changed && draft?.version !== pickup?.version;
  const arrange = method === 'courier' && order?.packingSentAt && order?.packedAt &&
    order.allocationStatus === 'Allocated' && pickup?.state !== 'review_booking' && pickup?.state !== 'booked';
  const blocked = saving || query.isFetching || Boolean(error) || stale;

  async function save(event) {
    event.preventDefault();
    if (!canEdit || !changed || blocked || writing.current) return;
    writing.current = true;
    try {
      const { data } = await updatePickup({
        id: orderId,
        action: 'plan',
        plan: method,
        expectedRevision: draft.version,
      }).unwrap();
      toast.success('Delivery method saved.');
      onSaved(order, data);
    } catch { /* The dialog displays the mutation error. */ }
    finally { writing.current = false; }
  }

  async function reload() {
    try {
      await query.refetch().unwrap();
      setDraft(null);
      reset();
    } catch { /* The dialog displays the query error. */ }
  }

  return <PackingDialog title={choosing ? 'Choose delivery method' : 'Change delivery method'} onClose={onClose} busy={saving}>
    {query.isError ? <div className="space-y-3">
      <p role="alert" className="text-sm text-rose-700">{query.error?.data?.message || 'Could not load the order.'}</p>
      <button type="button" className={packingSecondary} onClick={reload} disabled={query.isFetching}>Reload order</button>
    </div> : !order ? <p role="status" className="text-sm text-slate-600">Loading order…</p> :
      !canEdit ? <p role="status" className="text-sm text-slate-600">The order is no longer available for a delivery-method change.</p> :
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-slate-600">Order {order.orderNumber || orderId}</p>
        <fieldset disabled={blocked} className="space-y-2">
          <legend className="sr-only">Delivery method</legend>
          {DELIVERY_METHOD_OPTIONS.map(([value, label]) => <label key={value}
            className={'flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 text-sm font-medium ' +
              (value === method ? 'border-blue-500 bg-blue-50 text-blue-900' : 'border-slate-200 text-slate-800')}>
            <input type="radio" name="delivery-method" value={value} checked={method === value}
              onChange={event => setDraft({ method: event.target.value, version: pickup.version })} />
            {label}
          </label>)}
        </fieldset>
        {changed && (pickup.state === 'review_booking' || pickup.state === 'booked') &&
          <p className="text-sm text-amber-800">Review the existing courier booking after changing the delivery method.</p>}
        {(stale || error) && <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-rose-700">{error?.data?.message || 'The order changed. Reload before saving the delivery method.'}</p>
          <button type="button" className={packingSecondary} onClick={reload} disabled={saving || query.isFetching}>Reload order</button>
        </div>}
        <button type="submit" disabled={!changed || blocked} className={packingPrimary}>
          {saving ? 'Saving…' : arrange ? 'Save & arrange pickup' : 'Save'}
        </button>
      </form>}
  </PackingDialog>;
}
