import { useEffect, useMemo, useState } from 'react';
import { FiImage, FiShare2 } from 'react-icons/fi';
import { apiBaseUrl } from '../../app/apiSlice';
import { useGetOrderEvidenceQuery } from '../../features/packing/workerEvidenceApiSlice';
import { packingPrimary, packingSecondary } from '../../utils/packing';

function PhotoSelection({ orderId, items, refresh, selectAll }) {
  const [photos, setPhotos] = useState([]);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [selected, setSelected] = useState(() => selectAll ? items.map(item => item.photoId) : []);
  const chosen = photos.filter(photo => selected.includes(photo.photoId));
  const files = chosen.map(photo => photo.file);
  const canShare = Boolean(photos.length && navigator.share && navigator.canShare?.({ files: [photos[0].file] }));
  const canShareSelection = canShare && files.length > 0 && navigator.canShare({ files });

  useEffect(() => {
    const controller = new AbortController();
    const urls = [];
    async function load() {
      try {
        const loaded = await Promise.all(items.map(async ({ photoId, category }, index) => {
          const path = '/packing/evidence/photos/' + photoId + '?pickupFor=' + orderId;
          const response = await fetch(apiBaseUrl.replace(/\/$/, '') + path, {
            credentials: 'include', cache: 'no-store', signal: controller.signal,
          });
          if (!response.ok || !response.headers.get('content-type')?.startsWith('image/jpeg')) throw new Error();
          const blob = await response.blob();
          if (controller.signal.aborted) return;
          const location = category === 'pickup_location';
          const file = new File([blob], location ? 'pickup-location.jpg' : 'carton-' + (index + 1) + '.jpg', { type: 'image/jpeg' });
          const url = URL.createObjectURL(file);
          urls.push(url);
          return { photoId, category, file, url, label: location ? 'Pickup location' : 'Packed & Labelled Carton ' + (index + 1) };
        }));
        if (!controller.signal.aborted) setPhotos(loaded);
      } catch {
        if (!controller.signal.aborted) setError('Could not load the current photos. Refresh and try again.');
      }
    }
    void load();
    return () => { controller.abort(); urls.forEach(url => URL.revokeObjectURL(url)); };
  }, [orderId, items, retry]);

  async function send(photo) {
    setBusy(true);
    setError('');
    try {
      const { data } = await refresh().unwrap();
      const targets = photo ? [photo] : chosen;
      if (!targets.every(target => data.shareable?.some(item => item.photoId === target.photoId && item.category === target.category))) {
        setError('The pickup photos changed. Check the latest selection.');
        return;
      }
      if (photo) {
        const link = document.createElement('a');
        link.href = photo.url;
        link.download = photo.file.name;
        link.click();
      } else {
        await navigator.share({ files });
      }
    } catch (err) {
      if (err.name !== 'AbortError') setError('Could not share these photos. Check your connection or download each photo.');
    } finally { setBusy(false); }
  }

  return <div className="space-y-3">
    {!photos.length && !error && <p role="status">Loading photos…</p>}
    {photos.map(photo => <div key={photo.photoId} className="flex flex-wrap items-center gap-2">
      <button type="button" aria-label={'Preview ' + photo.label} aria-expanded={expanded === photo.photoId}
        onClick={() => setExpanded(expanded === photo.photoId ? null : photo.photoId)}
        className={expanded === photo.photoId ? 'basis-full' : 'h-16 w-20'}>
        <img src={photo.url} alt={photo.label} className="mx-auto h-full max-h-[50dvh] w-full rounded-lg bg-slate-100 object-contain" />
      </button>
      <label className="flex min-h-11 min-w-0 flex-1 basis-36 items-center gap-2 font-medium">
        {canShare && <input type="checkbox" disabled={busy} className="h-5 w-5 shrink-0" checked={selected.includes(photo.photoId)}
          onChange={e => setSelected(e.target.checked ? [...selected, photo.photoId] : selected.filter(id => id !== photo.photoId))} />}
        {photo.label}
      </label>
      <button type="button" disabled={busy} aria-label={'Download ' + photo.label} className={packingSecondary} onClick={() => send(photo)}>Download</button>
    </div>)}
    {canShare && <button type="button" className={packingPrimary} disabled={!canShareSelection || busy} onClick={() => send()}>
      <FiShare2 aria-hidden="true" />Share selected photos
    </button>}
    {photos.length > 0 && !canShare && <p className="text-xs text-slate-600">Download the photos and attach them in WhatsApp.</p>}
    {canShare && files.length > 0 && !canShareSelection && <p>Choose fewer photos to share at once.</p>}
    {error && <p role="alert" className="text-rose-700">{error}</p>}
    {error && !photos.length && <button type="button" className={packingSecondary}
      onClick={() => { setError(''); refresh(); setRetry(retry + 1); }}>Refresh photos</button>}
  </div>;
}

export default function PickupPhotos({ orderId, inline = false }) {
  const [open, setOpen] = useState(inline);
  const { currentData, refetch, isError } = useGetOrderEvidenceQuery({ orderId }, {
    skip: !open, refetchOnMountOrArgChange: true, refetchOnFocus: true, pollingInterval: 30000,
  });
  const shareable = currentData?.data?.shareable;
  const items = useMemo(() => shareable?.filter(item =>
    item.category === 'carton' || item.category === 'pickup_location'), [shareable]);
  return <section className="space-y-3 text-sm">
    {inline ? <h3 className="font-semibold text-slate-900">Pickup photos</h3> :
    <button type="button" aria-expanded={open} className={packingSecondary} onClick={() => setOpen(!open)}>
      <FiImage aria-hidden="true" />Pickup photos
    </button>}
    {open && (isError ? <button type="button" className={packingSecondary} onClick={refetch}>Retry pickup photos</button>
      : !currentData ? <p role="status">Checking photos…</p>
      : !items?.length ? <p>No current carton or pickup location photos.</p>
      : <PhotoSelection key={items.map(item => item.photoId).join()} items={items} orderId={orderId} refresh={refetch} selectAll={inline} />)}
  </section>;
}
