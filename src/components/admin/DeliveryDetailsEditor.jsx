import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { courierPickupConfig } from '../../config/courierConfig';
import { useUpdateOrderDeliveryMutation } from '../../features/orders/ordersApiSlice';
import { copyTextToClipboard } from '../../utils/clipboard';
import { needsMapReview } from '../../utils/customerLocation';
import { buildCourierShareText, getCourierDeliveryProfile, getCourierMissingFields, hasCourierProfileChanges, sameCourierContact } from '../../utils/orderCourierShare';
import CourierDetailsModal from './CourierDetailsModal';

const defaultNotes = () => Array.isArray(courierPickupConfig.courierNotes)
  ? courierPickupConfig.courierNotes.map(note => String(note || ''))
  : courierPickupConfig.courierNote ? [String(courierPickupConfig.courierNote)] : [];

export default function DeliveryDetailsEditor({ order: sourceOrder, showCourierTools, onReload, onSaved, onBusyChange, onDirtyChange }) {
  const [order, setReviewedOrder] = useState(sourceOrder);
  const [form, setForm] = useState(() => getCourierDeliveryProfile(order.resolvedDelivery?.details));
  const [notes, setNotes] = useState(defaultNotes);
  const [saveDefault, setSaveDefault] = useState(false);
  const [confirmedMap, setConfirmedMap] = useState(false);
  const [working, setWorking] = useState(false);
  const writing = useRef(false);
  const [update, { error, reset }] = useUpdateOrderDeliveryMutation();
  const baseline = getCourierDeliveryProfile(order.resolvedDelivery?.details);
  const locationBases = [baseline, ...(saveDefault ? [order.customerLocation] : [])];
  const missing = showCourierTools ? getCourierMissingFields(form) : [];
  const dirty = saveDefault || hasCourierProfileChanges(baseline, form) || JSON.stringify(notes) !== JSON.stringify(defaultNotes());
  const readOnly = !['Processing', 'Shipping'].includes(order.status);
  const requiresSave = !order.resolvedDelivery?.savedToOrder;
  const share = (source, profile) => buildCourierShareText(source, {
    deliveryProfile: profile, pickupConfig: { ...courierPickupConfig, courierNotes: notes },
  });

  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  async function submit(copy) {
    if (writing.current || (copy && missing.length) || (needsMapReview(locationBases, form) && !confirmedMap)) return;
    writing.current = true; setWorking(true); onBusyChange(true);
    try {
      let saved = order;
      if (saveDefault || hasCourierProfileChanges(baseline, form) || requiresSave) {
        if (readOnly) return;
        const movement = order.deliveryMovement;
        const out = order.fulfillment && movement?.departedAt && !movement.returnedAt && !movement.slotsReturnedAt;
        if (out && !window.confirm('Have you contacted the person carrying this carton about the new destination?')) return;
        const { data } = await update({
          confirmedContact: Boolean(out),
          id: order._id, deliveryDetails: form, expectedRevision: order.resolvedDelivery.revision,
          confirmedMapLocation: confirmedMap,
          ...(saveDefault ? { saveCustomerLocation: true, expectedCustomerLocation: order.customerLocation } : {}),
        }).unwrap();
        saved = { ...order, resolvedDelivery: data.resolvedDelivery, customerLocation: data.customerLocation ?? order.customerLocation };
        setSaveDefault(false);
        setForm(getCourierDeliveryProfile(saved.resolvedDelivery.details));
        setReviewedOrder(saved);
        if (!copy) await onSaved();
      }
      if (copy && order.fulfillment) {
        const latest = await onReload();
        if (!latest?.fulfillment?.canCopy || !sameCourierContact(order, latest) || latest.resolvedDelivery.revision !== saved.resolvedDelivery.revision)
          throw new Error('Delivery changed. Review the current order before copying.');
        saved = latest;
      }
      if (copy) await copyTextToClipboard(share(saved, getCourierDeliveryProfile(saved.resolvedDelivery.details)));
      toast.success(copy ? 'Courier details copied.' : saveDefault
        ? 'Order details and customer default location saved.' : 'Delivery details saved for this order.');
    } catch (err) {
      toast.error(err?.data?.message || err?.message || 'Could not save or copy the delivery details.');
    } finally {
      writing.current = false; setWorking(false); onBusyChange(false);
    }
  }

  return <CourierDetailsModal open embedded order={order} form={form} missingFields={missing}
    showCourierTools={showCourierTools} hasChanges={saveDefault || hasCourierProfileChanges(baseline, form)}
    readOnly={readOnly} requiresSave={requiresSave} courierNotes={notes}
    previewText={showCourierTools ? share(order, form) : ''}
    onFieldChange={(field, value) => setForm(previous => ({ ...previous, [field]: value }))}
    onCourierNoteChange={(index, value) => setNotes(previous => previous.map((note, i) => i === index ? value : note))}
    onCourierNotesReset={() => setNotes(defaultNotes())}
    saveCustomerLocation={saveDefault} onSaveCustomerLocationChange={setSaveDefault}
    locationBases={locationBases} confirmedMapLocation={confirmedMap} onConfirmMap={setConfirmedMap}
    onUseCustomerLocation={() => setForm(previous => ({ ...previous, ...order.customerLocation }))}
    onSaveOnly={() => submit(false)} onSubmit={() => submit(true)} error={error} isSaving={working}
    onRefresh={async () => {
      if (dirty && !window.confirm('Reload details and discard your unsaved changes?')) return;
      const latest = await onReload();
      if (!latest) return;
      setReviewedOrder(latest);
      setForm(getCourierDeliveryProfile(latest.resolvedDelivery?.details));
      setNotes(defaultNotes()); setSaveDefault(false); setConfirmedMap(false); reset();
    }} />;
}
