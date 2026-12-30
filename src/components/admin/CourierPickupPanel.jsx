import CourierWhatsApp from '../../features/couriers/CourierWhatsApp';
import CourierSelector from '../../features/couriers/CourierSelector';

const timestamp = new Intl.DateTimeFormat('en-AE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dubai' });
const actionClass = 'min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 disabled:opacity-50';
const headings = {
  can_book: 'Arrange pickup before packing is complete',
  needs_pickup: 'Needs courier pickup',
  booked: 'Awaiting courier pickup',
  review_booking: 'Review courier booking',
};

export default function CourierPickupPanel({ pickup, plan, needsDetails, onAction, saving, error, onReload, choice, setChoice, children }) {
  // Undefined follows the saved assignment. Null means the admin is choosing another.
  const courier = choice === undefined ? (plan?.provider?.isActive ? plan.provider : null) : choice;
  const { state, booking, canKeepBooking } = pickup;
  const canBook = state === 'needs_pickup' || state === 'can_book';
  const blocked = saving || Boolean(error) || needsDetails || !courier;
  const heading = state === 'booked' && plan?.unavailable ? headings.review_booking :
    state === 'booked' && plan && !plan.ready ? 'Pickup booked · Packing pending' : headings[state];
  if (!heading) return null;

  return <section aria-label="Courier pickup" className="space-y-3 rounded-2xl border border-slate-200 p-3">
    <h3 className="text-sm font-semibold text-slate-900">{heading}</h3>
    {plan?.unavailable && <p className="text-sm text-amber-800">{plan.issue}</p>}
    {canBook && <div className="space-y-2">
      {plan?.paused && <p className="text-sm text-amber-800">Courier assignment changes are paused.</p>}
      <fieldset disabled={saving || Boolean(error) || plan?.paused} className="min-w-0">
        <legend className="mb-2 text-sm font-medium">Choose courier</legend>
        <CourierSelector selected={courier} onSelect={setChoice} />
      </fieldset>
      {!error && !children && <CourierWhatsApp courier={courier} />}
      {children}
      <p className="text-xs text-slate-600">{needsDetails ? 'Save the recipient, phone and destination before booking.' : 'Confirm after the courier agrees to collect.'}</p>
      <button type="button" className={actionClass} disabled={blocked} onClick={() => onAction({ action: 'book', courierId: courier._id })}>Confirm pickup booked</button>
      {plan?.ready && !needsDetails && <button type="button" className={actionClass} disabled={blocked} onClick={() => {
        if (window.confirm('Has ' + courier.name + ' confirmed the booking and physically taken the complete carton?'))
          onAction({ action:'bookDepart', courierId: courier._id });
      }}>Confirm booking and handoff</button>}
    </div>}
    {booking && !canBook && <div className="space-y-2">
      {children}
      <p className="break-words text-sm text-slate-700">{booking.courierName} · Booked by {booking.bookedByName} · {timestamp.format(new Date(booking.bookedAt))}</p>
      {state === 'review_booking' && <p className="text-sm text-amber-900">Check the latest destination, order total and cartons with the courier before keeping this booking.</p>}
      <div className="flex flex-wrap gap-2">
        {state === 'review_booking' && canKeepBooking && !plan?.unavailable && <button type="button" className={actionClass} disabled={saving || Boolean(error) || needsDetails} onClick={() => onAction({ action: 'keep' })}>Keep booking</button>}
        <button type="button" className={actionClass} disabled={saving || Boolean(error)} onClick={() => {
          if (window.confirm('Confirm the courier booking has been cancelled.')) onAction({ action: 'clear' });
        }}>Clear booking</button>
      </div>
    </div>}
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    {error && <button type="button" onClick={async () => {
      if (await onReload()) setChoice(undefined);
    }} disabled={saving} className={actionClass}>Reload pickup</button>}
  </section>;
}
