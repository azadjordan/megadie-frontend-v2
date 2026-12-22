import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { FiCamera, FiCheckCircle, FiImage, FiMaximize2, FiRefreshCw } from 'react-icons/fi';
import { toast } from 'react-toastify';
import PackingDialog from './PackingDialog';
import { useGetPackingOrderQuery, useSavePackingMutation } from '../../features/packing/packingApiSlice';
import { useGetDeliveryTaskQuery, useMoveDeliveryMutation } from '../../features/packing/deliveryApiSlice';
import { useLazyGetWorkerEvidenceAttemptQuery, useUploadWorkerPhotoMutation } from '../../features/packing/workerEvidenceApiSlice';
import { packingError, packingSecondary, subscribePackingNetwork, workerPrimary } from '../../utils/packing';

const MAX_PHOTOS = 4;
const MAX_BYTES = 12 * 1024 * 1024;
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
  const [expandedPhoto, setExpandedPhoto] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');
  const [failure, setFailure] = useState(null);
  const [discard, setDiscard] = useState(false);
  const formId = useId();
  const cameraInput = useRef(null);
  const galleryInput = useRef(null);
  const cameraButton = useRef(null);
  const replacement = useRef(null);
  const noteInput = useRef(null);
  const writing = useRef(false);
  const submitted = useRef(null);
  const packingHandoff = useRef(false);
  const objectUrls = useRef(new Set());
  const online = useSyncExternalStore(subscribePackingNetwork, () => navigator.onLine, () => true);
  const task = query.currentData?.data;
  const allowed = packing ? task?.canPack : task?.canDeliver;
  const activeNote = unavailable ? reason : note;

  if (revision === null && task && !query.isFetching && !query.isError) setRevision(task.version);
  const changed = revision !== null && Boolean(task) && task.version !== revision;
  const needsConfirmationCheck = failure?.type === 'uncertain';
  const canRetryConfirmation = failure?.type === 'pending';
  const unresolved = needsConfirmationCheck || canRetryConfirmation;
  const needsRefresh = !unresolved && (changed || failure?.type === 'refresh');
  const editable = !busy && !unresolved && !needsRefresh && allowed && !query.isError;
  const canConfirm = Boolean(editable && online && !query.isFetching && revision !== null);
  const evidenceReady = unavailable ? Boolean(reason.trim()) : photos.length > 0;
  const retryPhoto = failure?.type === 'upload' && photos.length > 0 && !unavailable;

  useEffect(() => {
    const urls = objectUrls.current;
    return () => { for (const url of urls) URL.revokeObjectURL(url); urls.clear(); };
  }, []);

  function addPhoto(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    const previous = replacement.current;
    replacement.current = null;
    if (!file || !editable || (!previous && photos.length >= MAX_PHOTOS)) return;
    if (file.size > MAX_BYTES) {
      setFailure({ type: 'upload', message: 'That photo is larger than 12 MB. Try a smaller photo or enter a reason.' });
      return;
    }
    const url = URL.createObjectURL(file);
    objectUrls.current.add(url);
    const photo = { id: crypto.randomUUID(), file, url, fromGallery: input === galleryInput.current };
    if (previous) {
      URL.revokeObjectURL(previous.url);
      objectUrls.current.delete(previous.url);
      setExpandedPhoto(current => current === previous.id ? photo.id : current);
    }
    setPhotos(current => previous ? current.map(entry => entry.id === previous.id ? photo : entry) : [...current, photo]);
    setFailure(null);
  }
  function choosePhoto(input, photo = null) {
    replacement.current = photo;
    input.current?.click();
  }
  function removePhoto(photo) {
    URL.revokeObjectURL(photo.url);
    objectUrls.current.delete(photo.url);
    setPhotos(current => current.filter(entry => entry.id !== photo.id));
    setExpandedPhoto(current => current === photo.id ? null : current);
    setFailure(null);
  }
  function changePhotoAvailability(next) {
    setUnavailable(next);
    setFailure(null);
    if (next) noteInput.current?.focus();
  }
  function close() {
    if (writing.current) return;
    if (!discard && !unresolved && (photos.length || note.trim() || reason.trim() || unavailable)) setDiscard(true);
    else onClose();
  }
  function saved() {
    toast.success(packing ? (packingHandoff.current ? 'Packed. Keep the cartons ready for pickup.' : 'Packing complete.') : 'Order delivered.');
    onSaved?.();
  }
  async function loadLatest() {
    try {
      const latest = await query.refetch().unwrap();
      if (latest.data.version !== revision && photos.length) {
        for (const url of objectUrls.current) URL.revokeObjectURL(url);
        objectUrls.current.clear();
        setPhotos([]);
        setExpandedPhoto(null);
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
      setFailure({ type: 'validation', message: unavailable ? 'Enter a short reason to confirm.' : 'Add a photo or choose Unable to provide a photo.' });
      if (unavailable) noteInput.current?.focus();
      else cameraButton.current?.focus();
      return;
    }
    writing.current = true;
    const attempt = { orderId, stage, attemptId };
    let writingOrder = false;
    try {
      if (!canRetryConfirmation) {
        packingHandoff.current = packing && task.preparationMode === 'prepare_only';
        const uploads = [];
        if (!unavailable) {
          for (const [index, photo] of photos.entries()) {
            let uploadId = photo.uploadId;
            if (!uploadId) {
              setBusy(`Uploading photo ${index + 1} of ${photos.length}…`);
              const { data } = await upload({ ...attempt, file: photo.file, revision }).unwrap();
              uploadId = data.photoId;
              setPhotos(current => current.map(entry => entry.id === photo.id ? { ...entry, uploadId } : entry));
            }
            uploads.push(uploadId);
          }
        }
        submitted.current = { orderId, action: stage, expectedRevision: revision,
          ...(packing ? {} : { confirmedReady: true, confirmedReceived: true }),
          evidence: { attemptId, mode: unavailable ? 'unavailable' : 'photos', note: activeNote.trim(), photos: uploads } };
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
        setFailure({ type: writingOrder ? 'validation' : 'upload', message: packingError(error) });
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
      onClick={() => changePhotoAvailability(true)}>Enter a reason instead</button>}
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
        <fieldset disabled={!editable} className="min-w-0 space-y-3">
          <legend className={unavailable ? 'sr-only' : 'font-semibold'}>{packing ? 'Packing photo' : 'Delivery photo'}</legend>
          {!unavailable && <>
            <p className="text-sm text-slate-600">{packing ? 'Show the packed parcels and the order reference.' : 'Show the parcels at handoff or a signed delivery slip. Keep faces and contact details out of view.'}</p>
            {photos.map((photo, index) => {
              const expanded = expandedPhoto === photo.id;
              const replaceLabel = photo.fromGallery ? 'Replace' : 'Retake';
              return <div key={photo.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2">
                <button type="button" aria-expanded={expanded} aria-label={(expanded ? 'Minimize' : 'View') + ' selected photo ' + (index + 1)}
                  onClick={() => setExpandedPhoto(expanded ? null : photo.id)} className={'relative overflow-hidden rounded-lg bg-slate-50 ' + (expanded ? 'basis-full' : 'h-14 w-16')}>
                  <img src={photo.url} alt={'Selected photo ' + (index + 1)} className={expanded ? 'mx-auto max-h-[55dvh] max-w-full object-contain' : 'h-full w-full object-cover'} />
                  {!expanded && <FiMaximize2 aria-hidden="true" className="absolute right-1 bottom-1 rounded bg-white p-0.5 text-slate-700" />}
                </button>
                <span className="grow text-sm">Photo {index + 1}</span>
                <button type="button" onClick={() => choosePhoto(photo.fromGallery ? galleryInput : cameraInput, photo)}
                  className={packingSecondary} aria-label={`${replaceLabel} photo ${index + 1}`}>{replaceLabel}</button>
                <button type="button" onClick={() => removePhoto(photo)} className={packingSecondary} aria-label={'Remove photo ' + (index + 1)}>Remove</button>
              </div>;
            })}
            {photos.length < MAX_PHOTOS && <div className="grid gap-2 sm:grid-cols-2">
              <button ref={cameraButton} type="button" className={photos.length ? packingSecondary : workerPrimary} onClick={() => choosePhoto(cameraInput)}>
                <FiCamera aria-hidden="true" />Take photo
              </button>
              <button type="button" className={packingSecondary} onClick={() => choosePhoto(galleryInput)}>
                <FiImage aria-hidden="true" />Choose from gallery
              </button>
            </div>}
            <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={addPhoto} />
            <input ref={galleryInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={addPhoto} />
          </>}
          {(!photos.length || unavailable) && <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5" checked={unavailable} onChange={event => changePhotoAvailability(event.target.checked)} />
            Unable to provide a photo
          </label>}
          <label className="block text-sm font-medium">{unavailable ? 'Why couldn’t you provide a photo? (required)' : 'Note (optional)'}
            <textarea ref={noteInput} rows={2} maxLength={500} value={activeNote} aria-required={unavailable}
              placeholder={unavailable ? 'Enter a short reason' : packing ? 'E.g. Three cartons, staged by the side door' : 'E.g. Received by building reception'}
              onChange={event => (unavailable ? setReason : setNote)(event.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
          </label>
        </fieldset>
      </>}
      {!footer && notices}
    </form>}
  </PackingDialog>;
}
