import { useState } from 'react';

const timestamp = new Intl.DateTimeFormat('en-AE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dubai' });
const actionClass = 'min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 disabled:opacity-50';
const headings = {
  needs_pickup: 'Needs courier pickup',
  booked: 'Awaiting courier pickup',
  review_booking: 'Review courier booking',
};

export default function CourierPickupPanel({ pickup, allowHandoff, onAction, saving, error, onReload, children }) {
  const [courierName, setCourierName] = useState('');
  const { state, booking, canKeepBooking } = pickup;
  const heading = headings[state];
  if (!heading) return null;

  return <section aria-label="Courier pickup" className="space-y-3 rounded-2xl border border-slate-200 p-3">
    <h3 className="text-sm font-semibold text-slate-900">{heading}</h3>
    {children}
    {state === 'needs_pickup' && <div className="space-y-2">
      <label className="block text-sm text-slate-700">Courier company
        <input value={courierName} onChange={event => setCourierName(event.target.value)} maxLength={120} disabled={saving} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-2 text-base" />
      </label>
      <p className="text-xs text-slate-600">Confirm after the courier agrees to collect.</p>
      <button type="button" className={actionClass} disabled={saving || Boolean(error) || !courierName.trim()} onClick={() => onAction({ action: 'book', courierName })}>Confirm pickup booked</button>
      {allowHandoff && <button type="button" className={actionClass} disabled={saving || Boolean(error) || !courierName.trim()} onClick={() => {
        if (window.confirm('Has ' + courierName.trim() + ' confirmed the booking and physically taken the complete carton?'))
          onAction({ action:'bookDepart', courierName });
      }}>Confirm booking and handoff</button>}
    </div>}
    {booking && state !== 'needs_pickup' && <div className="space-y-2">
      <p className="break-words text-sm text-slate-700">{booking.courierName} · Booked by {booking.bookedByName} · {timestamp.format(new Date(booking.bookedAt))}</p>
      {state === 'review_booking' && <p className="text-sm text-amber-900">The delivery plan or packing status changed. Check the booking with the courier.</p>}
      <div className="flex flex-wrap gap-2">
        {state === 'review_booking' && canKeepBooking && <button type="button" className={actionClass} disabled={saving || Boolean(error)} onClick={() => onAction({ action: 'keep' })}>Keep booking</button>}
        <button type="button" className={actionClass} disabled={saving || Boolean(error)} onClick={() => {
          if (window.confirm('Confirm the courier booking has been cancelled.')) onAction({ action: 'clear' });
        }}>Clear booking</button>
      </div>
    </div>}
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    {error && <button type="button" onClick={onReload} disabled={saving} className={actionClass}>Reload pickup</button>}
  </section>;
}
