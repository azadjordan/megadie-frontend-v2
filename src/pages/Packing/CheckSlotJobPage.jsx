import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';
import { useParams, Link } from 'react-router-dom';
import { FiCheckCircle } from 'react-icons/fi';
import SlotInspectionEditor from '../../components/packing/SlotInspectionEditor';
import WorkerBackLink from '../../components/packing/WorkerBackLink';
import { useGetInspectionQuery, useGetInspectionOverviewQuery, useUpdateInspectionMutation } from '../../features/packing/slotInspectionApiSlice';
import { moveError, newMoveRequest } from '../../utils/makeSpace';
import { workerPrimary, packingSecondary, subscribePackingNetwork } from '../../utils/packing';

const destination = '/packing/check-slots';
function readPending(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function savePending(key, value) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch { /* The current in-memory request can still be retried. */ }
}

function InspectionJob({ id, storageKey }) {
  const query = useGetInspectionQuery(id, { refetchOnFocus: true, refetchOnReconnect: true });
  const [update, mutation] = useUpdateInspectionMutation();
  const [pending, setPending] = useState(() => readPending(storageKey));
  const [error, setError] = useState('');
  const writing = useRef(false);
  const online = useSyncExternalStore(subscribePackingNetwork, () => navigator.onLine, () => true);
  const job = query.currentData;
  const uncertain = pending && job?.lastAttempt !== pending.requestId ? pending : null;
  const progress = useGetInspectionOverviewQuery(undefined, { skip: job?.state !== 'completed', refetchOnMountOrArgChange: true });
  const busy = mutation.isLoading || query.isFetching || query.isError || !online;
  useEffect(() => {
    if (pending && !uncertain) savePending(storageKey, null);
  }, [pending, uncertain, storageKey]);

  async function send(action, retry) {
    if (writing.current || !online || !job) return null;
    writing.current = true;
    setError('');
    const body = retry || { ...action, version: job.version, requestId: newMoveRequest() };
    savePending(storageKey, body);
    setPending(body);
    try {
      const result = await update({ id, ...body }).unwrap();
      savePending(storageKey, null);
      setPending(null);
      await query.refetch();
      return result;
    } catch (failure) {
      const latest = await query.refetch();
      if (latest.data?.lastAttempt === body.requestId) {
        savePending(storageKey, null);
        setPending(null);
        return latest.data;
      }
      if (typeof failure.status === 'number' && failure.status < 500 && failure.status !== 401) {
        savePending(storageKey, null);
        setPending(null);
        setError(moveError(failure));
      }
      return null;
    } finally {
      writing.current = false;
    }
  }

  if (!job) return <div className="space-y-3">
    <WorkerBackLink to={destination} />
    <p role={query.isError ? 'alert' : 'status'}>{query.isError ? moveError(query.error) : 'Loading inspection…'}</p>
    {query.isError && <button className={packingSecondary} onClick={query.refetch}>Retry</button>}
  </div>;

  const label = job.shelves.map(shelf => shelf.label).join(', ');
  return <div className="mx-auto max-w-xl space-y-4">
    <WorkerBackLink to={destination} />
    {uncertain && <section className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
      <p className="font-semibold">Checking saved progress</p>
      <p className="text-sm">Reconnect and verify the last confirmation before continuing.</p>
      <button className={workerPrimary + ' w-full'} disabled={!online || mutation.isLoading} onClick={() => send(null, uncertain)}>Check save and retry</button>
    </section>}
    {!online && !uncertain && <p className="rounded-xl bg-amber-50 p-3 text-sm">Offline. Reconnect before saving counted stock.</p>}
    {query.isError && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm">{moveError(query.error)} <button className="underline" onClick={query.refetch}>Retry</button></p>}
    {error && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm">{error}</p>}
    {job.state === 'checking' && <SlotInspectionEditor key={job.version} inspection={job} busy={busy || Boolean(uncertain)} send={send} />}
    {job.state === 'pending' && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      <h1 className="text-2xl font-semibold">{label}</h1>
      <p className="text-sm text-slate-600">{job.identificationSlots.length ? 'Needs follow-up. Identify the product or resolve the difference before confirming the slot.' : 'Inspection paused. Recheck the contents when you resume.'}</p>
      <button className={workerPrimary + ' w-full'} disabled={busy || Boolean(uncertain)} onClick={() => send({ action: 'resume' })}>Resume check</button>
      {!job.identificationSlots.length && <button className={packingSecondary + ' w-full'} disabled={busy || Boolean(uncertain)} onClick={() => send({ action: 'cancel' })}>Cancel check</button>}
      <Link className={packingSecondary + ' w-full'} to={destination}>Back to Check Slots</Link>
    </section>}
    {job.state === 'completed' && <section className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-5">
      <div className="flex items-center gap-3 text-emerald-800"><FiCheckCircle className="h-8 w-8 shrink-0" />
        <h1 className="text-xl font-bold">{label} checked successfully</h1></div>
      {job.shelves.filter(shelf => shelf.overCapacity).map(shelf => (
        <p key={shelf.slotId} className="text-sm text-amber-800">{shelf.label} is above its estimated capacity. Your count was saved. Check that everything fits safely.</p>
      ))}
      <p className="text-sm text-slate-600">{job.shelves.reduce((sum, shelf) => sum + shelf.correctionCount, 0)} corrections saved.</p>
      {progress.currentData && <p className="font-semibold">Today's progress — {progress.currentData.todayCount} / {progress.currentData.target}</p>}
      <Link className={workerPrimary + ' w-full'} to={destination}>Check next slot</Link>
      <Link className={packingSecondary + ' w-full'} to="/packing">Done</Link>
    </section>}
    {job.state === 'cancelled' && <p className="text-sm text-slate-600">Inspection cancelled.</p>}
  </div>;
}

export default function CheckSlotJobPage() {
  const { id } = useParams();
  const worker = useSelector(state => state.auth.userInfo?._id);
  return <InspectionJob key={id} id={id} storageKey={'slot-inspection-pending:' + worker + ':' + id} />;
}
