import { useState } from 'react';
import PackingDialog from '../packing/PackingDialog';
import { MoveItems, RouteDetails } from '../packing/MakeSpaceWork';
import { useGetAdminMakeSpaceQuery, useGetMakeSpaceJobQuery, useUpdateMakeSpaceMutation } from '../../features/packing/makeSpaceApiSlice';
import { moveError, moveStatus, newMoveRequest } from '../../utils/makeSpace';
import { packingSecondary, workerPrimary } from '../../utils/packing';

const dateTime = value => value ? new Intl.DateTimeFormat(undefined, { timeZone: 'Asia/Dubai', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '';
const inputStyle = 'block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm';
const issueTitle = issue => ({ stock_differs: 'Stock differs', placement_wrong: 'Wrong slot or quantity reported',
  uncertain: 'Placement needs verification', unattended: 'Move still holding stock' }[issue?.kind] || 'Move needs attention');

function JobRow({ job, onSelect, issue }) {
  return <li className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 py-3">
    <div className="min-w-0 space-y-0.5">
      <p className="font-semibold text-slate-900">{job.source.label} <span className="text-sm font-normal text-slate-600">· {job.workerName}</span></p>
      {issue ? <p className="break-words text-sm text-amber-900">{issueTitle(job.issue)} · {job.issue.note}</p> :
        <p className="text-sm text-slate-600">{moveStatus(job)}{job.placements.length > 0 && ` · Saved in ${[...new Set(job.placements.map(item => item.destination.label))].join(', ')}`}</p>}
      <p className="text-xs text-slate-500">{dateTime(job.updatedAt)}</p>
    </div>
    <button className={packingSecondary} onClick={() => onSelect(job.id)}>{issue ? 'Review issue' : 'View move'}</button>
  </li>;
}

function AdminMoveDetails({ id, onClose }) {
  const query = useGetMakeSpaceJobQuery(id, { refetchOnFocus: true });
  const [update, request] = useUpdateMakeSpaceMutation();
  const [outcome, setOutcome] = useState('');
  const [selectedVersion, setSelectedVersion] = useState(null);
  const [note, setNote] = useState('');
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState('');
  const [productId, setProductId] = useState('');
  const [slotLabel, setSlotLabel] = useState('');
  const [quantity, setQuantity] = useState('');
  const [placedCounts, setPlacedCounts] = useState({});
  const job = query.currentData;
  const step = job?.steps?.[0];
  const open = job && ['issue', 'paused', 'active'].includes(job.state);
  const historical = ['freed', 'closed'].includes(job?.issue?.previousState);
  const correctingLocation = outcome === 'correct_location';
  const correcting = correctingLocation || outcome === 'correct_count';
  const recording = outcome === 'record_placement';
  const receipt = job?.placements?.[job.issue?.placementIndex];
  const products = [...new Map((correctingLocation ? receipt?.items || [] :
    [...(job?.originalSteps || []), ...(job?.placements || [])].flatMap(stop => stop.items)).map(item => [item.productId, item])).values()];
  const shelves = [...new Set(job ? [job.source.label, ...[...job.originalSteps, ...job.placements].map(stop => stop.destination.label)] : [])];
  const actualPlacement = recording && step ? step.items.map(item => {
    const entered = placedCounts[item.productId];
    return { productId: item.productId, quantity: entered === '' || entered === undefined ? null : Number(entered) };
  }) : [];
  const invalidPlacement = recording && (!step || !actualPlacement.some(item => item.quantity > 0) ||
    actualPlacement.some((item, index) => !Number.isSafeInteger(item.quantity) || item.quantity < 0 || item.quantity > step.items[index].quantity));
  const stale = Boolean(outcome) && selectedVersion !== job?.version;
  const incomplete = stale || !verified || !outcome || !note.trim() || invalidPlacement ||
    (correcting && (!productId || !slotLabel.trim() || quantity === ''));
  const verificationText = {
    record_placement: `I verified the quantities in ${step?.destination.label} and confirmed the unplaced stock is still in ${job?.source.label}.`,
    close: 'I confirmed that all stock is in its recorded locations and the quantities match.',
    correct_location: 'I verified this correction and confirmed the rest of the stock matches its recorded locations and quantities.',
    correct_count: 'I verified this correction and confirmed the rest of the stock matches its recorded locations and quantities.',
    finish: job?.phase ? 'I checked both shelves against the saved placement and remaining quantities.' : `I checked that ${job?.source.label} is physically empty.`,
  }[outcome];

  async function resolveMove(event) {
    event.preventDefault();
    if (incomplete) return;
    setError('');
    try {
      await update({ id, action: 'resolve', outcome, note, verified, destinationId: step?.destination.id,
        ...(correcting ? { productId, slotLabel, quantity: Number(quantity) } : {}),
        ...(recording ? { quantities: actualPlacement } : {}),
        recordedStockMatches: outcome !== 'finish' && verified, version: selectedVersion, requestId: newMoveRequest() }).unwrap();
      setNote('');
      setVerified(false);
      setOutcome('');
    } catch (failure) { setError(moveError(failure)); }
  }

  return <PackingDialog title={job ? 'Move · ' + job.source.label : 'Move details'} busy={request.isLoading} onClose={onClose} wide>
    {!job ? <p role={query.isError ? 'alert' : 'status'}>{query.isError ? moveError(query.error) : 'Loading move…'}</p> : <div className="space-y-4">
      <p className="text-sm text-slate-600">{job.workerName} · {moveStatus(job)}</p>
      {job.check?.shelves && <details className="space-y-2">
        <summary className="cursor-pointer font-medium">Slot inspection · {job.check.state}</summary>
        {job.check.shelves.map(shelf => <div className="rounded-xl border p-3" key={shelf.slotId}>
          <p className="font-semibold">{shelf.label} · Recorded before inspection</p><MoveItems items={shelf.expected} />
          {(shelf.completedSeparately || job.check.state === 'completed') && <><p className="font-semibold">Physically counted</p>
            {shelf.actual.length ? <MoveItems items={shelf.actual} /> : <p>Empty</p>}</>}
        </div>)}
      </details>}
      {job.issue && <section className="rounded-xl bg-amber-50 p-3"><p className="font-semibold">{issueTitle(job.issue)}</p><p className="break-words text-sm">{job.issue.note}</p></section>}
      {job.placements.map((placement, index) => <section key={index} className="rounded-xl border border-slate-200 p-3">
        <h3 className="font-semibold text-emerald-800">Saved in {placement.destination.label}</h3>
        <p className="text-xs text-slate-500">{dateTime(placement.at)}</p><MoveItems items={placement.items} />
      </section>)}
      {open && !job.reconcileOnly && job.steps.length > 0 && <section className="space-y-2">
        <h3 className="font-semibold text-slate-900">Placements still to record</h3><RouteDetails route={job} label="Planned for" />
      </section>}
      {job.originalSteps?.length > 0 && <details className="space-y-2"><summary className="cursor-pointer font-medium text-slate-700">Original route</summary>
        <RouteDetails route={{ steps: job.originalSteps }} /></details>}
      {job.resolutions?.map((resolution, index) => <div key={index} className="rounded-lg bg-slate-50 p-3 text-sm">
        {resolution.from && <p className="font-medium">{resolution.quantity} from {resolution.from.label} to {resolution.to.label}</p>}
        {!resolution.from && resolution.to && <p className="font-medium">{resolution.to.label} · verified count {resolution.quantity}</p>}
        <p>{resolution.note} · {dateTime(resolution.at)}</p>
      </div>)}
      {open && <form onSubmit={resolveMove} className="space-y-3 border-t border-slate-200 pt-4">
        <h3 className="font-semibold">Resolve move</h3>
        <p className="text-sm text-slate-600">Verify the shelf and saved placements before releasing any stock.</p>
        <label className="block text-sm font-medium">Outcome
          <select className={'mt-1 ' + inputStyle} value={outcome} onChange={event => {
            setOutcome(event.target.value); setSelectedVersion(job.version); setVerified(false); setPlacedCounts({});
            setProductId(''); setSlotLabel(''); setQuantity(''); setError('');
          }}>
            <option value="">Choose an outcome</option>
            <option value="close">Close with stock in recorded locations</option>
            {!historical && (!job.phase || job.phase === 'moving') && step && job.state !== 'paused' && job.issue?.previousState !== 'paused' &&
              <option value="record_placement">Record actual placement in {step.destination.label}</option>}
            {!historical && !step && <option value="finish">{job.phase ? 'Verify the final shelf contents' : 'Confirm the source shelf is empty'}</option>}
            {job.issue?.kind === 'placement_wrong' && receipt && <option value="correct_location">Correct a recorded placement</option>}
            {job.state === 'issue' && job.issue?.kind === 'stock_differs' && <option value="correct_count">Correct a verified shelf count</option>}
          </select>
        </label>
        {recording && step && <div className="space-y-2">
          <p className="text-sm text-slate-600">Enter how much actually reached {step.destination.label}. Enter zero for a SKU if none of it moved.</p>
          {step.items.map(item => <label key={item.productId}
            className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-2 text-sm">
            <span><strong>{item.sku || item.name}</strong><br />{item.quantity} planned · {item.unit}</span>
            <span className="w-24 shrink-0">
              <input className={inputStyle} aria-label={'Actual placed quantity for ' + (item.sku || item.name)}
                type="number" min="0" max={item.quantity} step="1" value={placedCounts[item.productId] ?? ''}
                onChange={event => {
                  setPlacedCounts(current => ({ ...current, [item.productId]: event.target.value })); setVerified(false);
                }} />
            </span>
          </label>)}
        </div>}
        {correcting && <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-sm">Product<select className={'mt-1 ' + inputStyle} value={productId}
            onChange={event => { setProductId(event.target.value); setVerified(false); }}>
            <option value="">Choose SKU</option>{products.map(item => <option key={item.productId} value={item.productId}>{item.sku}</option>)}
          </select></label>
          <label className="text-sm">{correctingLocation ? 'Actual shelf' : 'Counted shelf'}
            {correctingLocation ? <input className={'mt-1 ' + inputStyle} value={slotLabel} placeholder="A4-AE1"
              onChange={event => { setSlotLabel(event.target.value); setVerified(false); }} /> :
              <select className={'mt-1 ' + inputStyle} value={slotLabel} onChange={event => { setSlotLabel(event.target.value); setVerified(false); }}>
                <option value="">Choose shelf</option>{shelves.map(shelf => <option key={shelf}>{shelf}</option>)}
              </select>}
          </label>
          <label className="text-sm">{correctingLocation ? 'Quantity to correct' : 'Actual count'}
            <input className={'mt-1 ' + inputStyle} type="number" min={correctingLocation ? 1 : 0} step="1" value={quantity}
              onChange={event => { setQuantity(event.target.value); setVerified(false); }} />
          </label>
        </div>}
        <label className="block text-sm font-medium">What did you verify?
          <textarea value={note} onChange={event => setNote(event.target.value)} rows={2} maxLength={600} className={'mt-1 p-2 ' + inputStyle} />
        </label>
        {verificationText && <label className="flex min-h-11 items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={verified}
            onChange={event => setVerified(event.target.checked)} />{verificationText}
        </label>}
        {stale && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm">The move changed. Review the latest placements and choose the resolution again.</p>}
        {error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm">{error}</p>}
        <button className={workerPrimary} disabled={request.isLoading || incomplete}>
          {request.isLoading ? 'Saving…' : 'Save resolution'}
        </button>
      </form>}
    </div>}
  </PackingDialog>;
}

export default function AdminMakeSpace() {
  const [filters, setFilters] = useState({});
  const [selected, setSelected] = useState('');
  const query = useGetAdminMakeSpaceQuery(filters, { refetchOnFocus: true });
  const data = query.data;
  const changeFilter = (field, value) => setFilters(current => {
    const next = { ...current };
    if (value) next[field] = value;
    else delete next[field];
    return next;
  });
  const checkByWorker = new Map((data?.checks || []).map(check => [check.worker, check]));

  if (!data) return <p role={query.isError ? 'alert' : 'status'} className="rounded-xl bg-white p-4 text-sm">{query.isError ? moveError(query.error) : 'Loading warehouse moves…'}</p>;
  return <div className="space-y-4">
    {data.issues.length > 0 && <section className="rounded-xl border border-amber-200 bg-white p-4">
      <h2 className="mb-2 text-lg font-semibold text-slate-900">Needs attention</h2>
      <ul>{data.issues.map(job => <JobRow key={job.id} job={job} onSelect={setSelected} issue />)}</ul>
    </section>}
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
        <p><strong className="mr-1 text-2xl tabular-nums">{data.emptyNow}</strong> empty shelf slots now</p>
        <p className="text-sm text-slate-600">{data.groupedToday ?? 0} product locations reduced today</p>
        <p className="text-sm text-slate-600">{data.slotsFreedToday} slots freed today</p>
      </div>
      <ul className="space-y-1 text-sm text-slate-600">
        {data.workers.map(worker => {
          const check = checkByWorker.get(worker._id);
          return <li key={worker._id}>{worker.name} · {check ?
            `Viewed suggestions at ${new Intl.DateTimeFormat(undefined, { timeZone: 'Asia/Dubai', timeStyle: 'short' }).format(new Date(check.checkedAt))} · ${check.suggestions ? 'Suggestions available' : 'No moves suggested'}` :
            'Suggestions not viewed today'}</li>;
        })}
      </ul>
      {!data.enabled && <p className="text-sm text-slate-600">New moves are paused. Existing moves can be completed or reviewed.</p>}
    </section>
    {data.open.length > 0 && <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="mb-2 text-lg font-semibold">Open work</h2>
      <ul>{data.open.map(job => <JobRow key={job.id} job={job} onSelect={setSelected} />)}</ul>
    </section>}
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="text-lg font-semibold">History</h2>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-sm">Worker<select className={inputStyle} value={filters.worker || ''} onChange={event => changeFilter('worker', event.target.value)}>
          <option value="">All workers</option>{data.workers.map(worker => <option key={worker._id} value={worker._id}>{worker.name}</option>)}</select></label>
        <label className="text-sm">Result<select className={inputStyle} value={filters.result || ''} onChange={event => changeFilter('result', event.target.value)}>
          <option value="">All results</option><option value="freed">Slot freed</option><option value="closed">Move closed</option></select></label>
        <label className="text-sm">Date<input className={inputStyle} type="date" value={filters.day || data.day} onChange={event => changeFilter('day', event.target.value)} /></label>
        <label className="text-sm">Search slot or SKU<input className={inputStyle} type="search" value={filters.q || ''} onChange={event => changeFilter('q', event.target.value)} /></label>
      </div>
      {query.isFetching ? <p role="status" className="text-sm text-slate-500">Loading history…</p> : data.history.length ?
        <ul>{data.history.map(job => <JobRow key={job.id} job={job} onSelect={setSelected} />)}</ul> :
        <p className="text-sm text-slate-500">No moves match these filters.</p>}
    </section>
    {selected && <AdminMoveDetails id={selected} key={selected} onClose={() => setSelected('')} />}
  </div>;
}
