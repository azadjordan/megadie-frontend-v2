import { useEffect, useState } from 'react';
import { FiBox, FiImage, FiTruck } from 'react-icons/fi';
import { apiBaseUrl } from '../../app/apiSlice';
import { useGetOrderEvidenceQuery } from '../../features/packing/workerEvidenceApiSlice';
import { packingSecondary } from '../../utils/packing';
import PackingDialog from '../packing/PackingDialog';

const voidedLabels = { reopened: 'Reopened', delivery_corrected: 'Corrected', reshelved: 'Returned to stock' };
const formatDate = value => new Date(value).toLocaleString(undefined, {
  timeZone: 'Asia/Dubai', year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});

function EvidencePhoto({ photoId, number }) {
  const [source, setSource] = useState(null);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    let url;
    async function load() {
      try {
        const response = await fetch(apiBaseUrl.replace(/\/$/, '') + '/packing/evidence/photos/' + photoId, {
          credentials: 'include', cache: 'no-store', signal: request.signal,
        });
        if (!response.ok) throw new Error('Photo unavailable.');
        const image = await response.blob();
        if (request.signal.aborted) return;
        url = URL.createObjectURL(image);
        setSource(url);
      } catch {
        if (!request.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => { request.abort(); if (url) URL.revokeObjectURL(url); };
  }, [photoId, retry]);

  if (failed) return <button type="button" className={packingSecondary} onClick={() => { setFailed(false); setRetry(value => value + 1); }}>Retry photo {number}</button>;
  if (!source) return <span role="status" className="text-sm text-slate-500">Loading photo {number}…</span>;
  return <>
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}
    aria-label={(expanded ? 'Minimize' : 'View') + ' photo ' + number}
    className={'overflow-hidden rounded-lg border border-slate-200 bg-slate-50 ' + (expanded ? 'basis-full' : 'h-16 w-20')}>
    <img src={source} alt={'Worker completion photo ' + number} className={expanded ? 'mx-auto max-h-[65vh] max-w-full object-contain' : 'h-full w-full object-cover'} />
    </button>
    {expanded && <a href={source} download={'photo-' + number + '.jpg'} className={packingSecondary}>Download photo {number}</a>}
  </>;
}

const titles = { products: 'Products and quantities', carton: 'Packed & Labelled Carton', pickup_location: 'Pickup location at packing', delivery: 'Delivery photo' };

function CompletionPhotos({ event, shareable }) {
  const proof = event.evidence;
  const groups = proof?.categories?.length ? Object.keys(titles) : ['legacy'];
  return <>
    {groups.map(category => {
      const photos = proof?.photos.map((id, i) => ({ id, number: i + 1 }))
        .filter(({ number }) => category === 'legacy' || proof.categories[number - 1] === category);
      if (!photos?.length) return null;
      return <div key={category} className="space-y-1">
        <p className="text-sm font-medium">{titles[category] || (event.stage === 'packed' ? 'Packing photos' : 'Delivery photos')}</p>
        <div className="flex flex-wrap gap-2">{photos.map(({ id, number }) =>
          <EvidencePhoto key={id} photoId={id} number={number} />)}</div>
      </div>;
    })}
    {Object.entries(proof?.missing || {}).map(([key, reason]) =>
      <p key={key} className="break-words text-sm text-amber-900">{titles[key]} · No photo · {reason}</p>)}
    {event.pickupUpdates?.map(({ at, actor, photoId }, i) =>
      <div key={photoId || at + i} className="space-y-1 border-t border-slate-100 pt-2 text-sm">
        <p className="font-medium">{shareable?.some(item => item.photoId === photoId) ? 'Current pickup location' : 'Pickup location update'}</p>
        <p className="text-slate-600">{[actor, formatDate(at)].filter(Boolean).join(' · ')}</p>
        {photoId ? <div className="flex flex-wrap gap-2"><EvidencePhoto photoId={photoId} number={(proof?.photos.length || 0) + i + 1} /></div>
          : <p>Photo expired</p>}
      </div>)}
  </>;
}

export function OrderEvidenceButton({ orderId, hasWorkerWork, onOpen }) {
  const [open, setOpen] = useState(false);
  const { currentData } = useGetOrderEvidenceQuery({ orderId }, {
    skip: hasWorkerWork === true, refetchOnFocus: true,
  });
  const canView = hasWorkerWork === true || Boolean(currentData?.data?.events.length);
  return <>
    {canView && <button type="button" className={packingSecondary}
      onClick={onOpen || (() => setOpen(true))}><FiImage aria-hidden="true" />Photos &amp; notes</button>}
    {open && <OrderEvidenceDialog orderId={orderId} onClose={() => setOpen(false)} />}
  </>;
}

export function OrderEvidenceDialog({ orderId, onClose }) {
  return <PackingDialog title="Photos & notes" onClose={onClose} wide>
    <OrderEvidence orderId={orderId} />
  </PackingDialog>;
}

export default function OrderEvidence({ orderId, orderNumber }) {
  const { currentData, isError, refetch } = useGetOrderEvidenceQuery(orderId ? { orderId } : { orderNumber }, {
    refetchOnMountOrArgChange: true, refetchOnFocus: true,
  });
  const data = currentData?.data;
  return <div className="space-y-3">
    {data?.orderNumber && <p className="text-sm font-semibold text-slate-700">{data.orderNumber}</p>}
    {isError ? <div><p role="alert" className="text-sm text-rose-800">Could not load the work history.</p>
      <button type="button" className={packingSecondary + ' mt-2'} onClick={refetch}>Retry history</button></div>
      : !data ? <p role="status" className="text-sm text-slate-500">Checking work history…</p>
      : !data.events.length ? <p className="text-sm text-slate-500">No worker completions found for this order.</p>
      : <ol className="divide-y divide-slate-100">{data.events.map(event => {
        const Icon = event.stage === 'packed' ? FiBox : FiTruck;
        return <li key={event.id} className="flex gap-3 py-3">
          <Icon aria-hidden="true" className="mt-0.5 shrink-0 text-indigo-700" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">{event.stage === 'packed' ? 'Packed' : 'Delivered'}</p>
              {!event.active && <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{voidedLabels[event.voidReason] || 'Corrected'}</span>}
            </div>
            <p className="text-sm text-slate-600">{[event.worker, formatDate(event.completedAt)].filter(Boolean).join(' · ')}</p>
            {event.actor && event.actor !== event.worker && <p className="text-sm text-slate-600">Recorded by {event.actor}</p>}
            {event.evidence?.mode === 'unavailable' && !event.evidence.missing && <p className="text-sm font-medium text-slate-700">No photo</p>}
            {event.evidence?.mode === 'expired' && <p className="text-sm font-medium text-slate-700">Photo expired</p>}
            {!event.evidence && <p className="text-sm text-slate-500">No evidence recorded</p>}
            <CompletionPhotos event={event} shareable={data.shareable} />
            {event.evidence?.note && (event.evidence.missing?.products !== event.evidence.note || event.evidence.missing?.carton !== event.evidence.note) && <p className="whitespace-pre-wrap break-words text-sm text-slate-800">{event.evidence.note}</p>}
          </div>
        </li>;
      })}</ol>}
  </div>;
}
