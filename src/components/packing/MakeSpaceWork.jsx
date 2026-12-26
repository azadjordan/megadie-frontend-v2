import { Link } from 'react-router-dom';
import { useGetMakeSpaceHistoryQuery } from '../../features/packing/makeSpaceApiSlice';
import { packingSecondary, workerPrimary } from '../../utils/packing';
import { moveStatus, shortSlot } from '../../utils/makeSpace';

export function MoveSteps({ source, destination, active, recent = [] }) {
  const labels = ['Preview', source, destination, 'Move'];
  return <ol aria-label="Move steps" className="grid grid-cols-4 pt-3 pb-1 text-sm font-semibold">
    {labels.map((label, i) => (
      <li key={i} aria-current={i === active ? 'step' : undefined}
        className="relative flex flex-col items-center gap-1.5">
        {i > 0 && <span aria-hidden="true"
          className={'absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2 ' +
            (i <= active ? 'bg-indigo-600' : 'bg-slate-300')} />}
        <span className={'relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 font-bold ' +
          (recent[i] ? 'border-emerald-600 bg-emerald-50 text-emerald-800' :
            i === active ? 'border-indigo-700 bg-indigo-700 text-white ring-4 ring-indigo-100' :
            i < active ? 'border-indigo-600 bg-white text-indigo-700' : 'border-slate-300 bg-white text-slate-600')}>
          {recent[i] ? <><span aria-hidden="true">✓</span><span className="sr-only">Step {i + 1} recently checked</span></> : i + 1}
        </span>
        <span className={i === active ? 'font-bold text-indigo-700' : 'text-slate-600'}>{shortSlot(label)}</span>
      </li>
    ))}
  </ol>;
}

export function MoveItems({ items, preview = false }) {
  return <ul className="divide-y divide-slate-100">
    {items.map(item => <li key={item.productId} className="flex items-start justify-between gap-3 py-2.5">
      {item.image && <img src={item.image} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />}
      <div className="min-w-0 flex-1"><p className="break-words font-medium text-slate-900">{item.name || (preview ? 'Ribbon' : item.sku)}</p>
        {preview ? item.size && !item.name?.includes(item.size) && <p className="text-sm text-slate-500">{item.size}</p> :
          <p className="break-words text-sm text-slate-500">{[item.size, item.sku].filter(Boolean).join(' · ')}</p>}</div>
      {!preview && <span className="shrink-0 text-right text-sm font-semibold text-slate-900"><span className="text-base tabular-nums">{item.quantity}</span><br />{item.unit}</span>}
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
