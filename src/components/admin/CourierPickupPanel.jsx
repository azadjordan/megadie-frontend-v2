import { useState } from 'react';

const plans = [
  ['courier', 'Courier pickup'],
  ['company', 'Company delivery'],
  ['collection', 'Customer collection'],
];
const timestamp = new Intl.DateTimeFormat('en-AE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dubai' });
const actionClass = 'min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 disabled:opacity-50';

export default function CourierPickupPanel({ order, onAction, saving, error }) {
  const { pickup, deliveryMovement, stockFinalizedAt, status } = order;
  const [plan, setPlan] = useState(pickup?.plan || 'courier');
  const [courierName, setCourierName] = useState('');
  if (!pickup) return null;
  const { state, booking, canKeepBooking } = pickup;
  const canEditPlan = status === 'Shipping' && !stockFinalizedAt && (!deliveryMovement?.departedAt || deliveryMovement?.slotsReturnedAt);
  if (!canEditPlan && state !== 'review_booking') return null;
  const hasActiveBooking = state === 'booked' || state === 'review_booking';
  const headings = {
    needs_pickup: 'Needs courier pickup',
    review_plan: 'Review pickup plan',
    booked: 'Awaiting courier pickup',
    review_booking: 'Review courier booking',
  };

  return <section aria-label="Courier pickup" className="space-y-3 rounded-2xl border border-slate-200 p-3">
    <h3 className="text-sm font-semibold text-slate-900">{headings[state] || 'Pickup plan'}</h3>
    {canEditPlan && <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-36 flex-1 text-sm text-slate-700">Delivery plan
        <select value={plan} onChange={event => setPlan(event.target.value)} disabled={saving} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-base">
          {plans.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {plan !== pickup.plan && <button type="button" className={actionClass} disabled={saving || Boolean(error)} onClick={() => onAction({ action: 'plan', plan })}>Save pickup plan</button>}
    </div>}
    {state === 'review_plan' && <p className="text-xs text-slate-600">Choose how this packed order will leave the store.</p>}
    {state === 'needs_pickup' && <div className="space-y-2 border-t border-slate-100 pt-3">
      <label className="block text-sm text-slate-700">Courier company
        <input value={courierName} onChange={event => setCourierName(event.target.value)} maxLength={120} disabled={saving} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-2 text-base" />
      </label>
      <p className="text-xs text-slate-600">Confirm after the courier agrees to collect.</p>
      <button type="button" className={actionClass} disabled={saving || Boolean(error) || plan !== pickup.plan || !courierName.trim()} onClick={() => onAction({ action: 'book', courierName })}>Confirm pickup booked</button>
    </div>}
    {hasActiveBooking && <div className="space-y-2">
      <p className="break-words text-sm text-slate-700">{booking.courierName} · Booked by {booking.bookedByName} · {timestamp.format(new Date(booking.bookedAt))}</p>
      {state === 'review_booking' && <p className="text-sm text-amber-900">The delivery plan or packing status changed. Check the booking with the courier.</p>}
      <div className="flex flex-wrap gap-2">
        {state === 'review_booking' && canKeepBooking && <button type="button" className={actionClass} disabled={saving || Boolean(error)} onClick={() => onAction({ action: 'keep' })}>Keep booking</button>}
        <button type="button" className={actionClass} disabled={saving || Boolean(error)} onClick={() => {
          if (window.confirm('Confirm the courier booking has been cancelled.')) onAction({ action: 'clear' });
        }}>Clear booking</button>
      </div>
    </div>}
    {error && <p role="alert" className="text-sm text-rose-700">{error} Use Reload details to review the current pickup.</p>}
  </section>;
}
