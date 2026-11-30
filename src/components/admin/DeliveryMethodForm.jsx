import { useRef, useState } from 'react';
import { canChangeDeliveryMethod } from '../../utils/adminOrderActions';
import { DELIVERY_METHOD_OPTIONS } from '../../utils/orderCourierShare';
import { packingPrimary, packingSecondary } from '../../utils/packing';

export default function DeliveryMethodForm({ order, saving, refreshing, error, onSave, onReload }) {
  const [draft, setDraft] = useState(null);
  const writing = useRef(false);
  const pickup = order.courierPickup;
  const method = draft?.method ?? pickup?.plan ?? '';
  const changed = Boolean(draft && method !== pickup?.plan);
  const stale = changed && draft.version !== pickup?.version;
  const blocked = saving || refreshing || Boolean(error) || stale;
  const arrange = method === 'courier' && order.packingSentAt && order.packedAt &&
    order.allocationStatus === 'Allocated' && !['booked', 'review_booking'].includes(pickup?.state);

  async function submit(event) {
    event.preventDefault();
    if (writing.current || blocked || !changed) return;
    writing.current = true;
    try { await onSave({ action: 'plan', plan: method }, draft.version); }
    finally { writing.current = false; }
  }

  if (!pickup || !canChangeDeliveryMethod(order)) return <p role="status" className="text-sm text-slate-600">
    The order is no longer available for a delivery-method change.
  </p>;

  return <form onSubmit={submit} className="space-y-4">
    <fieldset disabled={blocked} className="space-y-2">
      <legend className="mb-2 text-sm font-semibold text-slate-900">Choose delivery method</legend>
      {DELIVERY_METHOD_OPTIONS.map(([value, label]) => <label key={value}
        className={'flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 text-sm font-medium ' +
          (value === method ? 'border-blue-500 bg-blue-50 text-blue-900' : 'border-slate-200 text-slate-800')}>
        <input type="radio" name="delivery-method" value={value} checked={method === value}
          onChange={event => setDraft({ method: event.target.value, version: pickup.version })} />
        {label}
      </label>)}
    </fieldset>
    {changed && ['review_booking', 'booked'].includes(pickup.state) &&
      <p className="text-sm text-amber-800">Review the existing courier booking after changing the delivery method.</p>}
    {(stale || error) && <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="text-sm text-rose-700">{error || 'The order changed. Reload before saving the delivery method.'}</p>
      <button type="button" className={packingSecondary} disabled={saving || refreshing} onClick={async () => {
        if (await onReload()) setDraft(null);
      }}>Reload order</button>
    </div>}
    <button type="submit" disabled={!changed || blocked} className={packingPrimary}>
      {saving ? 'Saving…' : arrange ? 'Save & arrange pickup' : 'Save delivery method'}
    </button>
  </form>;
}
