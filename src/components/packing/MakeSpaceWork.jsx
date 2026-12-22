import { Link } from 'react-router-dom';
import { useGetMakeSpaceHistoryQuery } from '../../features/packing/makeSpaceApiSlice';
import { packingSecondary, workerPrimary } from '../../utils/packing';
import { moveStatus } from '../../utils/makeSpace';

export function MoveItems({ items }) {
  return <ul className="divide-y divide-slate-100">
    {items.map(item => <li key={item.productId} className="flex items-start justify-between gap-3 py-2.5">
      {item.image && <img src={item.image} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />}
      <div className="min-w-0 flex-1"><p className="break-words font-medium text-slate-900">{item.name || item.sku}</p>
        <p className="break-words text-sm text-slate-500">{[item.size, item.sku].filter(Boolean).join(' · ')}</p></div>
      <span className="shrink-0 text-right text-sm font-semibold text-slate-900"><span className="text-base tabular-nums">{item.quantity}</span><br />{item.unit}</span>
    </li>)}
  </ul>;
}

export function RouteDetails({ route, label = 'Take to' }) {
  return <div className="space-y-3">
    {route.steps.map(step => <section key={step.destination.id} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
      <h3 className="font-semibold text-slate-900">{label} {step.destination.label}</h3>
      <MoveItems items={step.items} />
    </section>)}
  </div>;
}

export function OpenMakeSpaceMove({ job }) {
  const nextStep = job.steps[0];
  const issue = job.state === 'issue';
  const nextAction = issue ? 'Waiting for admin review' : job.phase ?
    job.source.label + ' → ' + job.originalSteps[0].destination.label :
    job.state === 'paused' && nextStep ? 'Review the current route before lifting stock.' :
      nextStep ? `Next stop · ${nextStep.destination.label}` : `Check that ${job.source.label} is empty`;
  return <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
    <div>
      <h2 className="font-semibold text-slate-900">{job.source.label} · {moveStatus(job)}</h2>
      <p className="text-sm text-slate-700">{nextAction}</p>
    </div>
    <Link className={issue ? packingSecondary : workerPrimary} to={'/packing/make-space/' + job.id}>
      {issue ? 'View issue' : 'Continue move'}
    </Link>
  </section>;
}

const historyDate = new Intl.DateTimeFormat(undefined, { timeZone: 'Asia/Dubai', dateStyle: 'medium', timeStyle: 'short' });

export function MakeSpaceHistory() {
  const history = useGetMakeSpaceHistoryQuery(undefined, { refetchOnFocus: true, refetchOnReconnect: true });
  return <section aria-label="Move history" className="space-y-2">
    <h2 className="text-lg font-semibold text-slate-900">Move history</h2>
    {history.isLoading && <p role="status" className="text-sm text-slate-600">Loading move history…</p>}
    {history.isError && <p role="alert" className="text-sm text-slate-600">Could not load move history. <button type="button" className="underline" onClick={history.refetch}>Retry</button></p>}
    {history.data?.length === 0 && <p className="text-sm text-slate-600">No recorded moves yet.</p>}
    {history.data?.map(job => {
      const corrected = job.resolutions?.some(resolution => resolution.from);
      const destinations = [...new Set(job.placements.map(placement => placement.destination.label))].join(', ');
      return <Link key={job.id} to={'/packing/make-space/' + job.id}
        className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 hover:border-indigo-400">
        <span>
          <span className="block font-semibold text-slate-900">{job.source.label}</span>
          <span className="block text-sm text-slate-600">{corrected ? 'Placement corrected' : 'Saved in ' + destinations}</span>
        </span>
        <span className="text-right text-sm text-slate-600">
          <span className="block font-medium">{moveStatus(job)}</span>
          <span>{historyDate.format(new Date(job.closedAt))}</span>
        </span>
      </Link>;
    })}
  </section>;
}
