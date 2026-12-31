import { Link, useSearchParams } from 'react-router-dom';
import { FiCheckSquare, FiChevronRight, FiBox } from 'react-icons/fi';
import { useGetMakeSpaceHistoryQuery } from '../../features/packing/makeSpaceApiSlice';
import { useGetWorkerInspectionHistoryQuery } from '../../features/packing/slotInspectionApiSlice';
import { moveStatus, shortSlot } from '../../utils/makeSpace';
import useWorkClock from '../../hooks/useWorkClock';

const date = new Intl.DateTimeFormat(undefined, { timeZone: 'Asia/Dubai', dateStyle: 'medium' });
const time = new Intl.DateTimeFormat(undefined, { timeZone: 'Asia/Dubai', timeStyle: 'short' });
const filters = [['all', 'All'], ['moves', 'Moves'], ['checks', 'Checks']];
const refresh = { refetchOnFocus: true, refetchOnReconnect: true };
const dayMs = 24 * 60 * 60 * 1000;
const dubaiOffset = 4 * 60 * 60 * 1000;
const nextMidnight = now => (Math.floor((now + dubaiOffset) / dayMs) + 1) * dayMs - dubaiOffset;

function MoveRow({ job, show }) {
  const corrected = job.resolutions?.some(resolution => resolution.from);
  const destinations = [...new Set(job.placements.map(p => shortSlot(p.destination.label)))];
  return <Link to={'/packing/make-space/' + job.id} state={{ inventoryHistory: show }}
    className="flex items-center gap-3 rounded-xl p-3 hover:bg-indigo-50">
    <FiBox aria-hidden="true" className="shrink-0 text-lg text-indigo-700" />
    <span className="min-w-0 flex-1 break-words">
      <span className="block font-semibold">{shortSlot(job.source.label)}{!corrected && ' → ' + destinations.join(', ')}</span>
      <span className="text-sm text-slate-600">{corrected && 'Placement corrected · '}{moveStatus(job)}</span>
    </span>
    <time dateTime={job.closedAt} className="text-xs text-slate-600">{time.format(new Date(job.closedAt))}</time>
    <FiChevronRight aria-hidden="true" className="shrink-0 text-slate-400" />
  </Link>;
}

function CheckRow({ check }) {
  return <div className="flex items-center gap-3 p-3">
    <FiCheckSquare aria-hidden="true" className="shrink-0 text-lg text-emerald-700" />
    <div className="min-w-0 flex-1 break-words">
      <p className="font-semibold">{check.labels.map(shortSlot).join(', ')}</p>
      <p className="text-sm text-slate-600">{check.duringMove ? 'Checked during move' : check.labels.length > 1 ? 'Slots checked' : 'Slot checked'}
        {check.corrections > 0 && ' · ' + check.corrections + (check.corrections === 1 ? ' correction' : ' corrections')}</p>
    </div>
    <time dateTime={check.completedAt} className="pr-7 text-xs text-slate-600">{time.format(new Date(check.completedAt))}</time>
  </div>;
}

export default function RecentInventory({ canMakeSpace }) {
  const [params, setParams] = useSearchParams();
  const selected = params.get('show');
  const show = !canMakeSpace ? 'checks' : ['moves', 'checks'].includes(selected) ? selected : 'all';
  const moves = useGetMakeSpaceHistoryQuery(undefined, { ...refresh, skip: !canMakeSpace });
  const checks = useGetWorkerInspectionHistoryQuery(undefined, refresh);
  const sources = [];
  if (show !== 'checks') sources.push([moves, 'moves']);
  if (show !== 'moves') sources.push([checks, 'slot checks']);
  const now = useWorkClock(nextMidnight);
  const entries = [
    ...(show === 'checks' || moves.isError ? [] : moves.currentData || []).map(job => ({ job, at: new Date(job.closedAt) })),
    ...(show === 'moves' || checks.isError ? [] : checks.currentData || []).map(check => ({ check, at: new Date(check.completedAt) })),
  ].sort((a, b) => b.at - a.at);
  const days = new Map();
  for (const entry of entries) {
    const day = date.format(entry.at);
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(entry);
  }
  // Older servers route /check-slots/history to the inspection ID handler.
  const needsUpdate = checks.error?.status === 400 && checks.error.data?.message === 'Choose a valid slot or product.';
  const loading = sources.some(([query]) => query.isLoading);
  return <section aria-label="Recent inventory" className="space-y-4">
    {canMakeSpace && <div role="group" aria-label="Show inventory activity" className="grid grid-cols-3 gap-2">
      {filters.map(([key, label]) => <button key={key} type="button" aria-pressed={show === key}
        onClick={() => setParams(key === 'all' ? {} : { show: key }, { replace: true })}
        className={'min-h-11 rounded-xl border px-2 text-sm font-semibold ' + (show === key
          ? 'border-transparent bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-700')}>{label}</button>)}
    </div>}
    {sources.map(([query, label]) => query.isError &&
      <p key={label} role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        {query === checks && needsUpdate ? 'Slot check history needs a server update.' : 'Could not load ' + label + '.'}{' '}
        <button type="button" className="underline" onClick={query.refetch}>Retry</button></p>)}
    {loading && <p role="status" className="text-sm text-slate-600">Loading inventory history…</p>}
    {!loading && !sources.some(([query]) => query.isError) && !entries.length &&
      <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
        {show === 'moves' ? 'No recorded moves yet.' : show === 'checks' ? 'No completed checks yet.' : 'No recorded moves or checks yet.'}
      </p>}
    {!loading && [...days].map(([day, rows]) => <div key={day} className="space-y-2">
      <h2 className="text-sm font-semibold text-slate-700">{day === date.format(now) ? 'Today' :
        day === date.format(now - dayMs) ? 'Yesterday' : day}</h2>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-slate-900">
        {rows.map(({ job, check }) => job
          ? <li key={'move-' + job.id}><MoveRow job={job} show={show} /></li>
          : <li key={'check-' + check.id}><CheckRow check={check} /></li>)}
      </ul>
    </div>)}
  </section>;
}
