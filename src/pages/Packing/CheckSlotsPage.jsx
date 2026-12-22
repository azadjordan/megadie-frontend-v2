import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiSearch, FiRefreshCw } from 'react-icons/fi';
import { useGetInspectionOverviewQuery, useStartInspectionMutation } from '../../features/packing/slotInspectionApiSlice';
import { workerPrimary, packingSecondary } from '../../utils/packing';
import { moveError, newMoveRequest } from '../../utils/makeSpace';
import SlotInspectionPicker from '../../components/packing/SlotInspectionPicker';
import { lastChecked } from '../../utils/slotInspection';

export default function CheckSlotsPage({ online }) {
  const query = useGetInspectionOverviewQuery(undefined, { refetchOnFocus: true, refetchOnReconnect: true,
    pollingInterval: 60000, skipPollingIfUnfocused: true });
  const [start, mutation] = useStartInspectionMutation();
  const navigate = useNavigate();
  const [skipped, setSkipped] = useState([]);
  const [search, setSearch] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(null);
  const writing = useRef(false);
  const data = query.currentData;
  const options = data?.options || [];
  const eligible = options.filter(slot => slot.available);
  const suggestion = eligible.find(slot => !skipped.includes(slot.id)) || eligible[0];
  const busy = mutation.isLoading || query.isFetching || !online;

  async function selectSlot(slotId) {
    if (writing.current || busy) return;
    writing.current = true;
    setError('');
    if (request.current?.slotId !== slotId) request.current = { slotId, requestId: newMoveRequest() };
    try {
      const inspection = await start(request.current).unwrap();
      navigate('/packing/check-slots/' + inspection.id);
    } catch (failure) {
      setError(moveError(failure));
      const latest = await query.refetch();
      if (latest.data?.active) navigate('/packing/check-slots/' + latest.data.active.id);
    } finally {
      writing.current = false;
    }
  }

  if (!data) return <div className="space-y-3">
    <p role={query.isError ? 'alert' : 'status'}>{query.isError ? moveError(query.error) : 'Loading slot inspections…'}</p>
    {query.isError && <button className={packingSecondary} onClick={query.refetch}>Retry</button>}
  </div>;
  const progress = Math.min(100, data.todayCount / data.target * 100);
  return <div className="mx-auto max-w-xl space-y-4">
    <div className="flex items-center justify-between">
      <h2 className="text-xl font-semibold">Check Slots</h2>
      <button type="button" className={packingSecondary} disabled={busy} onClick={query.refetch} aria-label="Refresh slots"><FiRefreshCw className={query.isFetching ? 'animate-spin' : ''} /></button>
    </div>
    <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-medium text-slate-600">Today's progress</h3>
        <strong className="text-lg tabular-nums">{data.todayCount} / {data.target}</strong>
      </div>
      <div className="h-2 rounded-full bg-slate-100" role="progressbar" aria-label="Daily inspections" aria-valuemin={0} aria-valuemax={data.target} aria-valuenow={Math.min(data.todayCount, data.target)}>
        <div className="h-full rounded-full bg-emerald-500" style={{ width: progress + '%' }} />
      </div>
      {data.todayCount >= data.target && <p className="text-sm text-emerald-700">Today's target reached.</p>}
    </section>
    {data.active && <section className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
      <div><h3 className="font-semibold">Inspection in progress</h3><p className="text-sm text-slate-600">{data.active.shelves.map(shelf => shelf.label).join(', ')}</p></div>
      <Link className={workerPrimary + ' w-full'} to={data.active.organizeJob ? '/packing/make-space/' + data.active.organizeJob : '/packing/check-slots/' + data.active.id}>Continue inspection</Link>
    </section>}
    {data.pending.length > 0 && <section className="space-y-2">
      <h3 className="text-sm font-semibold text-slate-600">Unfinished inspections</h3>
      {data.pending.map(inspection => <div key={inspection.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div><p className="font-semibold">{inspection.shelves.map(shelf => shelf.label).join(', ')}</p>
          <p className="text-sm text-slate-500">{inspection.needsIdentification ? 'Needs follow-up' : 'Paused'}</p></div>
        <Link className={packingSecondary} to={'/packing/check-slots/' + inspection.id}>Continue</Link>
      </div>)}
    </section>}
    {!data.active && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      <h3 className="text-sm font-medium text-slate-600">Next suggested slot</h3>
      {suggestion ? <>
        <div><p className="text-3xl font-bold tracking-tight">{suggestion.label}</p>
          <p className="mt-1 text-sm text-slate-600">{lastChecked(suggestion.checkedAt)} · {suggestion.products} {suggestion.products === 1 ? 'product' : 'products'}</p></div>
        <button className={workerPrimary + ' w-full'} disabled={busy || query.isError} onClick={() => selectSlot(suggestion.id)}>Check slot</button>
        <div className="flex flex-wrap justify-center gap-2">
          {eligible.length > 1 && <button className={packingSecondary} onClick={() => setSkipped(current => current.length >= eligible.length - 1 ? [suggestion.id] : [...current, suggestion.id])}>Choose another</button>}
          <button className={packingSecondary} onClick={() => setSearch(true)}><FiSearch /> Find a slot</button>
        </div>
      </> : <p className="text-sm text-slate-600">No available slots right now. Refresh or continue an unfinished inspection.</p>}
    </section>}
    {!online && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm">Reconnect before inspecting stock.</p>}
    {(query.isError || error) && !search && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm">{error || moveError(query.error)}</p>}
    {search && <SlotInspectionPicker options={options} onClose={() => setSearch(false)} onSelect={selectSlot} busy={busy} error={error} />}
  </div>;
}
