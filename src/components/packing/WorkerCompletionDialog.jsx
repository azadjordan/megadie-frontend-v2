import { useId, useRef, useState, useSyncExternalStore } from 'react';
import { FiCheckCircle, FiRefreshCw } from 'react-icons/fi';
import { toast } from 'react-toastify';
import ProofPhotos from './ProofPhotos';
import PackingDialog from './PackingDialog';
import { useGetPackingOrderQuery, useSavePackingMutation } from '../../features/packing/packingApiSlice';
import { useGetDeliveryTaskQuery, useMoveDeliveryMutation } from '../../features/packing/deliveryApiSlice';
import { useLazyGetWorkerEvidenceAttemptQuery, useUploadWorkerPhotoMutation } from '../../features/packing/workerEvidenceApiSlice';
import { packingError, packingSecondary, subscribePackingNetwork, workerPrimary } from '../../utils/packing';

const MAX_PHOTOS = 4;

const connectivityError = error => !Number.isInteger(error?.status) || error.status >= 500;

export default function WorkerCompletionDialog({ orderId, stage, onClose, onSaved }) {
  const packing = stage === 'packed';
  const title = packing ? 'Mark packed' : 'Mark delivered';
  const packingQuery = useGetPackingOrderQuery(orderId, { skip: !packing, refetchOnMountOrArgChange: true });
  const deliveryQuery = useGetDeliveryTaskQuery(orderId, { skip: packing, refetchOnMountOrArgChange: true });
  const query = packing ? packingQuery : deliveryQuery;
  const [markPacked] = useSavePackingMutation();
  const [markDelivered] = useMoveDeliveryMutation();
  const [upload] = useUploadWorkerPhotoMutation();
  const [checkAttempt] = useLazyGetWorkerEvidenceAttemptQuery();
  const [attemptId, setAttemptId] = useState(() => crypto.randomUUID());
  const [revision, setRevision] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [reasons, setReasons] = useState({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [failure, setFailure] = useState(null);
  const [discard, setDiscard] = useState(false);
  const formId = useId();
  const writing = useRef(false);
  const submitted = useRef(null);
  const packingHandoff = useRef(false);
  const online = useSyncExternalStore(subscribePackingNetwork, () => navigator.onLine, () => true);
  const task = query.currentData?.data;
  const allowed = packing ? task?.canPack : task?.canDeliver;
  const required = packing ? ['products', 'carton'] : ['delivery'];
  const categories = packing ? [...required, 'pickup_location'] : required;
  const hasPhoto = category => photos.some(photo => photo.category === category);

  if (revision === null && task && !query.isFetching && !query.isError) setRevision(task.version);
  const changed = revision !== null && Boolean(task) && task.version !== revision;
  const needsConfirmationCheck = failure?.type === 'uncertain';
  const canRetryConfirmation = failure?.type === 'pending';
  const unresolved = needsConfirmationCheck || canRetryConfirmation;
  const needsRefresh = !unresolved && (changed || failure?.type === 'refresh');
  const editable = !busy && !unresolved && !needsRefresh && allowed && !query.isError;
  const canConfirm = Boolean(editable && online && !query.isFetching && revision !== null);
  const incomplete = required.find(category => !hasPhoto(category) && !reasons[category]?.trim());
  const evidenceReady = !incomplete;
  const failedPhoto = photos.find(photo => photo.id === failure?.photoId);
  const retryPhoto = Boolean(failedPhoto);
  function changeReason(category, value) {
    const next = { ...reasons };
    if (value === undefined) delete next[category];
    else next[category] = value;
    setReasons(next);
    setFailure(null);
  }
  function skipFailedPhoto() {
    const remaining = photos.filter(photo => photo !== failedPhoto);
    setPhotos(remaining);
    if (required.includes(failedPhoto.category) && !remaining.some(photo => photo.category === failedPhoto.category)) {
      changeReason(failedPhoto.category, '');
    } else setFailure(null);
  }
  function close() {
    if (writing.current) return;
    if (!discard && !unresolved && (photos.length || note.trim() || Object.keys(reasons).length)) setDiscard(true);
    else onClose();
  }
  function saved() {
    toast.success(packing ? (packingHandoff.current ? 'Packed. Keep the cartons ready for pickup.' : 'Packing complete.') : 'Order delivered.');
    onSaved?.();
  }
  async function loadLatest() {
    try {
      const latest = await query.refetch().unwrap();
      if (latest.data.version !== revision) {
        setPhotos([]);
        setReasons({});
        setNote('');
        setFailure({ type: 'validation', message: 'The order changed. Add a photo of the current parcels or enter a reason.' });
      } else {
        setPhotos(current => current.map(photo => ({ ...photo, uploadId: null })));
        setFailure(null);
      }
      setRevision(latest.data.version);
      setAttemptId(crypto.randomUUID());
      submitted.current = null;
    } catch (error) { setFailure({ type: 'refresh', message: packingError(error) }); }
  }
  async function readConfirmation() {
    setBusy('Checking confirmation…');
    try {
      const { data } = await checkAttempt({ orderId, stage, attemptId }, false).unwrap();
      if (data.status === 'confirmed') saved();
      else if (data.status === 'corrected') {
        setFailure({ type: 'refresh', message: 'This completion was recorded and later corrected. Review the latest task.' });
      } else {
        setFailure({ type: 'pending', message: 'We haven’t found a saved confirmation yet. You can retry this attempt.' });
      }
    } catch {
      setFailure({ type: 'uncertain', message: 'The confirmation may have saved. Check it when you have a connection.' });
    }
  }
  async function checkConfirmation() {
    if (!online || writing.current) return;
    writing.current = true;
    try { await readConfirmation(); }
    finally { writing.current = false; setBusy(''); }
  }
  async function confirm(event) {
    event.preventDefault();
    if (!online || writing.current || (!canConfirm && !canRetryConfirmation)) return;
    if (!canRetryConfirmation && !evidenceReady) {
      const section = document.getElementById(formId)?.querySelectorAll('fieldset')[categories.indexOf(incomplete)];
      setFailure({ type: 'validation', category: incomplete, message: reasons[incomplete] !== undefined ? 'Enter a short reason to confirm.' : 'Add a photo or a reason in the highlighted section.' });
      section?.querySelector('textarea,button')?.focus();
      return;
    }
    writing.current = true;
    const attempt = { orderId, stage, attemptId };
    let writingOrder = false;
    let photoId;
    try {
      if (!canRetryConfirmation) {
        packingHandoff.current = packing && task.preparationMode === 'prepare_only';
        const uploads = [];
        for (const [index, photo] of photos.entries()) {
          photoId = photo.id;
          let uploadId = photo.uploadId;
          if (!uploadId) {
            setBusy(`Uploading photo ${index + 1} of ${photos.length}…`);
            const { data } = await upload({ ...attempt, file: photo.file, revision }).unwrap();
            uploadId = data.photoId;
            setPhotos(current => current.map(entry => entry.id === photo.id ? { ...entry, uploadId } : entry));
          }
          uploads.push(uploadId);
        }
        submitted.current = { orderId, action: stage, expectedRevision: revision,
          ...(packing ? {} : { confirmedReady: true, confirmedReceived: true }),
          evidence: { attemptId, mode: uploads.length ? 'photos' : 'unavailable', note: (reasons.delivery ?? note).trim(),
            photos: uploads, categories: photos.map(photo => photo.category), ...(packing ? { missing: reasons } : {}) } };
      }
      setBusy('Saving confirmation…');
      writingOrder = true;
      await (packing ? markPacked(submitted.current) : markDelivered(submitted.current)).unwrap();
      saved();
    } catch (error) {
      if (writingOrder && connectivityError(error)) {
        await readConfirmation();
      } else if ([403, 404, 409].includes(error?.status)) {
        setFailure({ type: 'refresh', message: packingError(error) });
      } else {
        setFailure({ type: writingOrder ? 'validation' : 'upload', photoId: writingOrder ? undefined : photoId, message: packingError(error) });
      }
    } finally { writing.current = false; setBusy(''); }
  }

  let action;
  if (needsRefresh || (!unresolved && query.isError)) {
    action = <button type="button" className={packingSecondary + ' w-full'} disabled={!online || query.isFetching || Boolean(busy)} onClick={loadLatest}>
      <FiRefreshCw aria-hidden="true" />Check latest task
    </button>;
  } else if (needsConfirmationCheck) {
    action = <button type="button" className={workerPrimary + ' w-full'} onClick={checkConfirmation} disabled={!online || Boolean(busy)}>
      <FiRefreshCw aria-hidden="true" />{busy || 'Check confirmation'}
    </button>;
  } else if (allowed || canRetryConfirmation) {
    const confirmLabel = packing ? 'Confirm packed' : 'Confirm delivered';
    const retryLabel = packing ? 'Retry and confirm packing' : 'Retry and confirm delivery';
    action = <button type="submit" form={formId} className={(evidenceReady || canRetryConfirmation ? workerPrimary : packingSecondary) + ' w-full'}
      disabled={Boolean(busy) || !online || (!canConfirm && !canRetryConfirmation)}>
      <FiCheckCircle aria-hidden="true" />{busy || (canRetryConfirmation ? 'Retry confirmation' : retryPhoto ? retryLabel : confirmLabel)}
    </button>;
  }
  const notices = !busy && <>
    {failure?.message && <p role="alert" className="text-sm text-rose-800">{failure.message}</p>}
    {!online && <p role="status" className="text-sm text-amber-900">Offline. Reconnect before confirming. Your draft is here while this dialog stays open.</p>}
    {changed && !unresolved && <p role="status" className="text-sm text-amber-900">This order changed. Check the latest task before confirming.</p>}
  </>;
  const footer = !discard && action ? <div className="space-y-2">
    {!packing && !needsRefresh && !unresolved && allowed && <p className="text-sm text-slate-700">Confirm that the customer received the complete order.</p>}
    {notices}
    {busy && <span className="sr-only" role="status">{busy}</span>}
    {action}
    {retryPhoto && !busy && <button type="button" className={packingSecondary + ' w-full'} disabled={!editable}
      onClick={skipFailedPhoto}>{required.includes(failedPhoto.category) && photos.filter(photo => photo.category === failedPhoto.category).length === 1
        ? 'Enter a reason instead' : 'Remove failed photo'}</button>}
  </div> : null;

  return <PackingDialog title={title} onClose={close} busy={Boolean(busy)} footer={footer}>
    {discard ? <div className="space-y-3"><p>Discard the photos and note for this confirmation?</p><div className="flex flex-wrap gap-2">
      <button type="button" className={packingSecondary} onClick={() => setDiscard(false)}>Keep editing</button>
      <button type="button" className={packingSecondary} onClick={onClose}>Discard draft</button>
    </div></div> : <form id={formId} onSubmit={confirm} className="space-y-4">
      {task && <div><p className="text-lg font-semibold">{task.customerName}</p><p className="break-words text-sm text-slate-500">{task.orderNumber}</p></div>}
      {!task && !query.isError && <p role="status">Checking order…</p>}
      {!unresolved && task && !allowed && !needsRefresh && <p role="status">This completion is no longer available. Check the order for its current status.</p>}
      {task && allowed && !unresolved && <>
        {!packing && <p className="text-sm text-amber-900">Partial or refused delivery? Contact an admin.</p>}
        {categories.map(category => <ProofPhotos key={category} category={category} photos={photos} disabled={!editable} invalid={category === failure?.category || category === failedPhoto?.category}
          canAdd={photos.length + required.filter(other => other !== category && !hasPhoto(other) && reasons[other] === undefined).length < MAX_PHOTOS}
          onChange={next => { setPhotos(next); setFailure(null); }} reason={reasons[category]}
          onReason={value => changeReason(category, value)} />)}
        {packing && <p className="text-sm text-slate-600">Up to four photos. You can add or update the pickup photo later in Recent orders → Packed orders.</p>}
        {reasons.delivery === undefined && <label className="block text-sm font-medium">Note (optional)
          <textarea disabled={!editable} rows={2} maxLength={500} value={note}
            placeholder={packing ? 'E.g. Three cartons, staged by the side door' : 'E.g. Received by building reception'}
            onChange={event => setNote(event.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
        </label>}
      </>}
      {!footer && notices}
    </form>}
  </PackingDialog>;
}
