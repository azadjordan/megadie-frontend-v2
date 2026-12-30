import { useState } from 'react';
import { FaWhatsapp } from 'react-icons/fa';
import { FiTruck } from 'react-icons/fi';
import PackingDialog from '../packing/PackingDialog';
import { useLazyGetCouriersQuery } from '../../features/couriers/couriersApiSlice';
import PickupPhotos from './PickupPhotos';
import { canShareWithCourier } from '../../utils/adminOrderActions';
import { buildCourierShareText, canCopySavedCourierMessage, sameCourierContact } from '../../utils/orderCourierShare';
import { packingButton, packingSecondary } from '../../utils/packing';

export default function CourierShareDialog({ order, query, selectedCourier, selectionVersion, onBack, onClose, onReview, onCopy }) {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [loadCouriers] = useLazyGetCouriersQuery();
  const courier = selectedCourier === undefined ? order?.fulfillment?.provider : selectedCourier;
  const staleChoice = selectedCourier !== undefined && order?.courierPickup?.version !== selectionVersion;
  const name = courier?.name || (selectedCourier === undefined && order?.courierPickup?.booking?.courierName);
  const number = courier?.whatsappNumber || courier?.phoneNumber;
  const phone = courier?.isActive && /^\+[1-9]\d{7,14}$/.test(number) ? number : '';
  const message = canShareWithCourier(order) && canCopySavedCourierMessage(order) ? buildCourierShareText(order) : '';

  async function openWhatsApp() {
    // Reserve the tab during the click so the browser can keep this preview open for photos.
    const tab = window.open('about:blank', '_blank');
    if (!tab) {
      setError('Allow pop-ups for this site to open WhatsApp, or copy the message from Orders.');
      return;
    }
    tab.opener = null;
    setOpening(true);
    setError('');
    try {
      const [{ data: latest }, contacts] = await Promise.all([
        query.refetch().unwrap(),
        selectedCourier ? loadCouriers().unwrap() : null,
      ]);
      if (selectedCourier) {
        const contact = contacts.find(row => row._id === selectedCourier._id);
        if (!contact?.isActive || contact.name !== courier.name ||
            (contact.whatsappNumber || contact.phoneNumber) !== phone ||
            latest.courierPickup?.version !== selectionVersion) {
          tab.close();
          setError('Courier or booking changed. Go back and select the courier again.');
          return;
        }
      }
      if (!canShareWithCourier(latest) || !sameCourierContact(order, latest) ||
          !canCopySavedCourierMessage(latest) || buildCourierShareText(latest) !== message) {
        tab.close();
        setError('Delivery details changed. Review the updated message and courier before sharing.');
        return;
      }
      const url = new URL('https://wa.me/' + phone.slice(1));
      url.searchParams.set('text', message);
      tab.location.replace(url.href);
    } catch {
      tab.close();
      setError('Could not verify the delivery details. Please try again.');
    } finally {
      setOpening(false);
    }
  }

  return <PackingDialog title="Share with courier" busy={opening} onClose={onBack || onClose} closeLabel={onBack ? 'Back' : 'Close'}>
    {query.isError ? <div role="alert" className="space-y-3">
      <p>Could not load the current delivery details.</p>
      <button type="button" className={packingSecondary} onClick={query.refetch}>Retry</button>
    </div> : !order || (query.isFetching && !opening) ? <p role="status">Checking delivery details…</p>
      : staleChoice ? <p role="alert">Booking changed. Go back and check the selected courier.</p>
      : !canShareWithCourier(order) ? <p role="alert">Sharing is unavailable. Check the order’s current delivery plan.</p>
      : <div className="space-y-4 text-sm text-slate-700">
        <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-3">
          <FiTruck aria-hidden="true" className="mt-1 h-5 w-5 shrink-0" />
          <div className="min-w-0 break-words">
            <p className="font-semibold text-slate-900">{name || 'Choose a courier in WhatsApp'}</p>
            <p>{phone || (name && 'Choose the chat in WhatsApp')}</p>
            <p className="mt-1 text-xs text-slate-500">{order.orderNumber} · {order.user?.name}</p>
          </div>
        </div>
        {message ? <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <h3 className="font-semibold text-slate-900">Delivery message</h3>
            <button type="button" disabled={opening} onClick={onCopy}
              className="min-h-11 font-semibold text-blue-700 underline underline-offset-4 disabled:opacity-50">Copy message</button>
          </div>
          <div tabIndex={0} className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 p-3 leading-6">{message}</div>
          <button type="button" disabled={opening} onClick={openWhatsApp}
            className={packingButton + ' w-full bg-emerald-700 text-white hover:bg-emerald-800'}>
            <FaWhatsapp className="h-5 w-5 shrink-0" aria-hidden="true" />
            {opening ? 'Checking details…' : 'Open WhatsApp with message'}
          </button>
          <button type="button" disabled={opening} onClick={onReview} className={packingSecondary}>Review details and instructions</button>
        </section> : <button type="button" className={packingSecondary} onClick={onReview}>Review delivery details</button>}
        {error && <p role="alert" className="text-rose-700">{error}</p>}
        <div className="border-t border-slate-200 pt-4">
          {order.packedAt && order.hasWorkerWork ? <PickupPhotos orderId={order._id} inline /> :
            <p className="text-slate-500">{order.packedAt ? 'No pickup photos available.' : 'Pickup photos will appear here once the worker finishes packing.'}</p>}
        </div>
      </div>}
  </PackingDialog>;
}
