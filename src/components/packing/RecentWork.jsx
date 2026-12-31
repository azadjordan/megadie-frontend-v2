import { toast } from 'react-toastify';
import ProofPhotos from './ProofPhotos';
import { useUploadWorkerPhotoMutation } from '../../features/packing/workerEvidenceApiSlice';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight, FiBox, FiCheckCircle, FiClock, FiRefreshCw, FiTruck } from 'react-icons/fi';
import WorkerBackLink from './WorkerBackLink';
import PackingDialog from './PackingDialog';
import OrderEvidence from '../admin/OrderEvidence';
import { useGetWorkerWorkQuery } from '../../features/packing/workApiSlice';
import { packingError, packingCartonReference, packingSecondary, workerPrimary } from '../../utils/packing';
import RecordedContents from './RecordedContents';
import useWorkClock from '../../hooks/useWorkClock';

const workerPeriods = [['today', 'Today'], ['yesterday', 'Yesterday'], ['dayBeforeYesterday', 'Day before yesterday'], ['packedReview', 'Packed orders']];
const adminPeriods = [['today', 'Today'], ['yesterday', 'Yesterday'], ['last7', 'Last 7 days']];
const formatDate = value => new Date(value).toLocaleString(undefined, { timeZone: 'Asia/Dubai', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const evidenceLabels = { photos: 'Photo saved', unavailable: 'No photo', expired: 'Photo expired' };

function PickupPhotoAction({ card }) {
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [upload, { isLoading }] = useUploadWorkerPhotoMutation();
  const label = card.pickupPhoto.exists ? 'Update pickup photo' : 'Add pickup photo';
  async function save() {
    if (isLoading || !draft.photos.length) return;
    const photo = draft.photos[0];
    try {
      await upload({ orderId: card.orderId, stage: 'pickup', attemptId: photo.id,
        revision: draft.revision, photoRevision: draft.photoRevision, file: photo.file }).unwrap();
      toast.success('Pickup photo saved.');
      setDraft(null);
    } catch (err) {
      if ([403, 404, 409].includes(err.status)) {
        toast.error('This order changed. Check Packed orders again.');
        setDraft(null);
      } else setError(packingError(err));
    }
  }
  return <>
    <button type="button" className={packingSecondary + ' mt-3'} onClick={() => {
      setError('');
      setDraft({ label, ...card.pickupPhoto, photos: [] });
    }}>{label}</button>
    {draft && <PackingDialog title={draft.label} busy={isLoading} onClose={() => setDraft(null)}
      footer={<button type="button" className={workerPrimary + ' w-full'} disabled={isLoading || !draft.photos.length}
        onClick={save}>{isLoading ? 'Saving…' : 'Save pickup photo'}</button>}>
      <p className="mb-3 font-semibold">Carton {packingCartonReference(card)}</p>
      <ProofPhotos category="pickup_location" disabled={isLoading} photos={draft.photos}
        onChange={photos => { setDraft({ ...draft, photos }); setError(''); }} />
      {error && <p role="alert" className="mt-2 text-sm text-rose-800">{error}</p>}
    </PackingDialog>}
  </>;
}

export function WorkCard({ card, onEvidence, showPickedByDefault = false }) {
  const latest = card.work[0];
  const units = card.totalUnits ?? card.items.reduce((sum, item) => sum + item.qty, 0);
  return <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="flex flex-wrap gap-2">{card.work.map((work, i) => <span key={work.type + i} className={'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ' + (!work.active ? 'bg-slate-100 text-slate-500' : work.type === 'delivered' ? 'bg-emerald-50 text-emerald-800' : 'bg-blue-50 text-blue-800')}>{work.type === 'delivered' ? <FiTruck aria-hidden="true" /> : <FiBox aria-hidden="true" />}{work.type === 'delivered' ? 'Delivered' : 'Packed'}{!work.active && (work.voidReason === 'delivery_corrected' ? ' · corrected, not counted' : ' · reopened, not counted')}</span>)}</div>
    <h3 className="mt-3 break-words text-xl font-semibold text-slate-900">{card.customerName || 'Carton ' + packingCartonReference(card)}</h3>
    {card.customerName && <p className="mt-1 break-words text-xs text-slate-500">Carton {packingCartonReference(card)}</p>}
    {card.reviewStatus && <p className="mt-2 text-sm font-medium text-slate-600">{card.reviewStatus === 'awaiting-delivery' ? 'Awaiting delivery' : 'Delivery complete'}</p>}
    <ul className="mt-3 space-y-1 text-sm text-slate-600">{card.work.map((work, i) => <li key={i}>{work.type === 'delivered' ? 'Delivered' : 'Packed'} · {formatDate(work.completedAt)}
      {evidenceLabels[work.evidenceMode] && <span> · {evidenceLabels[work.evidenceMode]}</span>}
    </li>)}</ul>
    {!onEvidence && card.pickupPhoto && <PickupPhotoAction card={card} />}
    {onEvidence && <button type="button" className={packingSecondary + ' mt-3'} onClick={() => onEvidence({ orderId: card.orderId })}>View photos &amp; notes</button>}
    <details open={showPickedByDefault && Array.isArray(card.pickedFrom) || undefined} className="mt-4 border-t border-slate-100 pt-2"><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-indigo-700">{Array.isArray(card.pickedFrom) ? 'View items & picked slots' : 'View items'} · {card.totalItems ?? card.items.length} {(card.totalItems ?? card.items.length) === 1 ? 'item' : 'items'} · {units} {units === 1 ? 'unit' : 'units'}</summary>
      {card.work.length > 1 && <p className="mb-2 text-xs text-slate-500">Contents recorded when last {latest.type}.</p>}
      <RecordedContents items={card.items} pickedFrom={card.pickedFrom} />
    </details>
  </article>;
}

export function CompletedWorkSummary({ task, refetch, packingFinished = false }) {
  const deadline = task.privacyRefreshAt && task.expiresAt ? new Date(Math.min(+new Date(task.privacyRefreshAt), +new Date(task.expiresAt))).toISOString() : task.expiresAt;
  const now = useWorkClock(deadline);
  const refreshPrivacy = Boolean(task.privacyRefreshAt && now >= +new Date(task.privacyRefreshAt));
  const expired = task.expiresAt && now >= +new Date(task.expiresAt);
  useEffect(() => { if (expired || refreshPrivacy) refetch?.(); }, [expired, refreshPrivacy, refetch]);
  return <section className="space-y-4">
    <WorkerBackLink to={packingFinished ? undefined : '/packing?tab=recent'} />
    {expired ? <p role="status" className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">This order activity is outside your three-day history. Contact an admin if you need help.</p> : <>
      {task.handoff && !refreshPrivacy && <p className="break-words text-sm font-semibold text-indigo-900">{task.handoff}</p>}
      {packingFinished && <p role="status" className="flex items-start gap-2 text-sm font-semibold text-emerald-800"><FiCheckCircle aria-hidden="true" className="mt-0.5 shrink-0" />Packing complete. Your work on this order is finished.</p>}
      <p className="text-sm text-slate-500">Contact an admin about any corrections.</p>
      <WorkCard card={refreshPrivacy ? { ...task, customerName: undefined, label: undefined } : task} showPickedByDefault={packingFinished} />
      {packingFinished && <Link to="/packing?tab=recent" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-indigo-700">View recent orders<FiArrowRight aria-hidden="true" /></Link>}
    </>}
    {refetch && <button type="button" onClick={refetch} className={packingSecondary}><FiRefreshCw aria-hidden="true" />Refresh</button>}
  </section>;
}

export default function RecentWork({ workerId }) {
  const [period, setPeriod] = useState('today');
  const [page, setPage] = useState(1);
  const [dates, setDates] = useState({ from: '', to: '' });
  const [range, setRange] = useState(null);
  const [orderNumber, setOrderNumber] = useState('');
  const [evidenceTarget, setEvidenceTarget] = useState(null);
  const query = useGetWorkerWorkQuery({ ...(workerId ? { workerId } : {}), ...(range || { period }), page }, { pollingInterval: 30000, skipPollingIfUnfocused: true, refetchOnFocus: true, refetchOnReconnect: true, refetchOnMountOrArgChange: true });
  const response = query.currentData;
  const { refetch } = query;
  const now = useWorkClock(response?.refreshAt);
  const denied = [401, 403, 404].includes(query.error?.status);
  const stale = !workerId && response && now >= +new Date(response.refreshAt);
  const data = !denied && !stale ? response : null;
  useEffect(() => { if (stale) refetch(); }, [stale, refetch]);
  const historyLabel = workerId ? 'work history' : 'packing and delivery history';
  const packedReview = !workerId && period === 'packedReview';
  function choose(value) { setPeriod(value); setRange(null); setPage(1); }
  return <section className="space-y-5" aria-label={workerId ? 'Worker work report' : 'Packing and deliveries'}>
    <div className="flex items-center justify-between gap-2"><div><h2 className="flex items-center gap-2 text-xl font-semibold"><FiClock aria-hidden="true" />{workerId ? 'Work report' : 'Packing and deliveries'}</h2><p className="mt-2 text-sm leading-6 text-slate-500">{workerId ? 'Company work records for this account. Corrected completions are excluded from totals. Delivery totals support review; they do not record petrol payments.' : 'Today and the previous two days · Dubai time'}</p></div><button type="button" onClick={query.refetch} disabled={query.isFetching} aria-label={'Refresh ' + historyLabel} className={packingSecondary}><FiRefreshCw className={query.isFetching ? 'animate-spin' : ''} aria-hidden="true" /></button></div>
    <div className={workerId ? 'flex flex-wrap items-center gap-2' : 'grid auto-rows-fr grid-cols-2 gap-2 sm:grid-cols-4'}>{(workerId ? adminPeriods : workerPeriods).map(([key, text]) => {
      const selected = !range && period === key;
      return <button type="button" key={key} aria-pressed={selected} onClick={() => choose(key)}
        className={(selected ? workerPrimary + ' border border-transparent' : packingSecondary) + (workerId ? '' : ' px-1! max-[360px]:text-[13px]')}>{text}</button>;
    })}</div>
    {!workerId && data?.monthly && <div aria-label="Monthly delivery total" className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5"><div><p className="flex items-center gap-2 text-sm font-semibold text-slate-700"><FiTruck aria-hidden="true" />Orders delivered this month</p><p className="mt-1 text-xs text-slate-500">{new Date(data.monthly.month + '-01T12:00:00+04:00').toLocaleDateString(undefined, { timeZone: 'Asia/Dubai', month: 'long', year: 'numeric' })}</p></div><strong className="text-3xl font-semibold tabular-nums text-slate-900">{data.monthly.delivered}</strong></div>}
    {workerId && <form onSubmit={event => { event.preventDefault(); setRange(dates); setPage(1); }} className="flex flex-wrap items-end gap-3"><label className="text-sm">From<input type="date" required value={dates.from} onChange={e => setDates({ ...dates, from: e.target.value })} className="mt-1 block rounded-xl border border-slate-300 px-3 py-2" /></label><label className="text-sm">To<input type="date" required value={dates.to} onChange={e => setDates({ ...dates, to: e.target.value })} className="mt-1 block rounded-xl border border-slate-300 px-3 py-2" /></label><button className={packingSecondary}>Apply dates</button></form>}
    {workerId && <form onSubmit={event => {
      event.preventDefault();
      if (orderNumber.trim()) setEvidenceTarget({ orderNumber: orderNumber.trim() });
    }} className="flex flex-wrap items-end gap-3">
      <label className="text-sm">Order number<input type="search" value={orderNumber} maxLength={60} onChange={event => setOrderNumber(event.target.value)}
        className="mt-1 block min-h-11 rounded-xl border border-slate-300 px-3 text-base" /></label>
      <button type="submit" className={packingSecondary} disabled={!orderNumber.trim()}>Find photos &amp; notes</button>
    </form>}
    {packedReview && <p className="text-sm text-slate-500">Review orders you packed that are waiting for delivery or were delivered in the last three days.</p>}
    {data && !packedReview && <div className="grid grid-cols-2 gap-3"><div className="rounded-2xl border border-blue-100 bg-blue-50 p-4"><p className="flex items-center gap-2 text-sm text-blue-800"><FiBox aria-hidden="true" />Packed</p><p className="mt-1 text-3xl font-semibold tabular-nums text-blue-950">{data.counts.packed}</p></div><div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4"><p className="flex items-center gap-2 text-sm text-emerald-800"><FiTruck aria-hidden="true" />Delivered</p><p className="mt-1 text-3xl font-semibold tabular-nums text-emerald-950">{data.counts.delivered}</p></div></div>}
    {query.isError && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{denied ? 'This history is no longer available to this account.' : query.error?.data?.message || 'Could not refresh ' + historyLabel + '. Reconnect and try again.'}</p>}
    {!data ? <p role="status" className="text-sm text-slate-500">{stale ? 'A new day has started. Refresh to see the latest activity.' : query.isError ? 'History unavailable.' : 'Loading ' + historyLabel + '…'}</p>
      : !data.data.length ? <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">{packedReview ? 'No packed orders to review.' : workerId ? 'No completed work in this period.' : 'No packing or deliveries recorded for this day.'}</p>
        : <><div className={'grid gap-4 md:grid-cols-2' + (workerId ? ' xl:grid-cols-3' : '')}>{data.data.map(card => <WorkCard key={card.orderId} card={card} onEvidence={workerId ? setEvidenceTarget : undefined} />)}</div>{data.pagination.total > 12 && <nav aria-label={historyLabel + ' pages'} className="flex items-center justify-between gap-3"><button type="button" disabled={data.pagination.page <= 1 || query.isFetching} onClick={() => setPage(data.pagination.page - 1)} className={packingSecondary}>Previous</button><span className="text-sm text-slate-500">Page {data.pagination.page}</span><button type="button" disabled={!data.pagination.hasNext || query.isFetching} onClick={() => setPage(data.pagination.page + 1)} className={packingSecondary}>Next</button></nav>}</>}
    {workerId && data?.notice && <p className="text-xs leading-5 text-slate-500">{data.notice}</p>}
    {workerId && evidenceTarget && <PackingDialog title="Photos & notes" onClose={() => setEvidenceTarget(null)} wide>
      <OrderEvidence {...evidenceTarget} />
    </PackingDialog>}
  </section>;
}
