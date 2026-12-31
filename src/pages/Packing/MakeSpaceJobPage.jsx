import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';
import { useLocation, useParams } from 'react-router-dom';
import PackingDialog from '../../components/packing/PackingDialog';
import OrganizeStockTask from '../../components/packing/OrganizeStockTask';
import WorkerBackLink from '../../components/packing/WorkerBackLink';
import { MoveItems, RouteDetails } from '../../components/packing/MakeSpaceWork';
import { useGetMakeSpaceJobQuery, useUpdateMakeSpaceMutation } from '../../features/packing/makeSpaceApiSlice';
import { packingSecondary, subscribePackingNetwork, workerPrimary } from '../../utils/packing';
import { moveError, moveStatus, newMoveRequest } from '../../utils/makeSpace';

function pendingRequest(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function keepRequest(key, value) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch { /* The in-memory request remains available for this visit. */ }
}

function ProblemDialog({ step, staged, mode, placementIndex, busy, error, onClose, onSubmit }) {
  const [kind, setKind] = useState(mode === 'wrong' ? 'placement_wrong' : '');
  const [note, setNote] = useState('');
  const [counts, setCounts] = useState({});
  const [verified, setVerified] = useState(false);
  const closing = staged && mode === 'close';
  const simple = ['pause', 'close', 'recheck'].includes(mode);
  const partial = kind === 'partial';
  const fit = kind === 'fit';
  const quantities = partial && step ? step.items.map(item => {
    const count = counts[item.productId];
    return { productId: item.productId, quantity: count === undefined || count === '' ? null : Number(count) };
  }) : [];
  const completeCounts = partial && Boolean(step) &&
    quantities.every(({ quantity }, index) => Number.isSafeInteger(quantity) && quantity >= 0 && quantity <= step.items[index].quantity);
  const valid = partial ? verified && completeCounts && quantities.some(({ quantity }) => quantity > 0) :
    fit ? Boolean(step) && verified : simple ? verified : Boolean(kind && note.trim());
  const title = mode === 'recheck' ? 'Recheck both slots' : mode === 'pause' ? 'Pause move' : mode === 'close' ? 'Close move' : 'Report a problem';
  const payload = () => {
    if (simple) return { action: mode, verified };
    if (fit) return { action: 'does_not_fit', verified };
    if (partial) return { action: 'place', destinationId: step.destination.id, verified, quantities };
    return { action: 'report', kind, note, placementIndex: kind === 'placement_wrong' ? placementIndex : undefined };
  };
  return <PackingDialog title={closing ? 'Close move?' : title} closeLabel={closing ? 'Cancel' : undefined} onClose={onClose} busy={busy}
    footer={<button className={workerPrimary + ' w-full'} disabled={!valid || busy} onClick={() => onSubmit(payload())}>
      {busy ? 'Saving…' : simple ? title : partial ? 'Save actual placement' : fit ? 'Save and review suggestions' : 'Send for review'}
    </button>}>
    <div className="space-y-4">
      {closing && <p className="text-sm text-slate-700">Completed slot checks and corrections will remain saved.</p>}
      {!simple && <label className="block text-sm font-medium text-slate-700">What happened?
        <select className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base" value={kind} onChange={event => { setKind(event.target.value); setVerified(false); }}>
          <option value="">Choose an issue</option>
          {mode === 'wrong' && <option value="placement_wrong">Wrong placement</option>}
          {step && <><option value="fit">Doesn’t fit</option><option value="partial">Only some fit</option></>}
          <option value="stock_differs">Stock differs</option><option value="uncertain">I’m unsure where the stock is</option>
        </select>
      </label>}
      {partial && step && <div className="space-y-3">
        <p className="text-sm text-slate-600">Enter how many you placed in {step.destination.label} for each SKU. Enter zero if none reached the slot.</p>
        {step.items.map((item, index) => {
          const actual = quantities[index].quantity;
          const remaining = Number.isSafeInteger(actual) && actual >= 0 && actual <= item.quantity ? item.quantity - actual : null;
          return <label key={item.productId} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2 text-sm">
            <span className="min-w-0 break-words"><strong>{item.name || item.sku}</strong><br />
              <span className="text-slate-600">{item.sku} · {item.quantity} planned · {item.unit}</span>
              {remaining !== null && <span className="block text-slate-600">{remaining} to put back from this stop</span>}
            </span>
            <input aria-label={'Actual placed quantity for ' + (item.sku || item.name)}
              className="min-h-11 w-20 shrink-0 rounded-lg border border-slate-300 px-2 text-base"
              type="number" inputMode="numeric" min="0" max={item.quantity} step="1"
              value={counts[item.productId] ?? ''} onChange={event => {
                setCounts(current => ({ ...current, [item.productId]: event.target.value }));
                setVerified(false);
              }} />
          </label>;
        })}
        {completeCounts && quantities.every(({ quantity }) => quantity === 0) && <p className="text-sm text-slate-600">Choose Doesn’t fit if nothing was placed.</p>}
      </div>}
      {(simple || fit || partial) ? <label className="flex min-h-11 items-start gap-2 text-sm text-slate-700">
        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={verified} onChange={event => setVerified(event.target.checked)} />
        {closing ? 'All products are still in their original slots.' : partial ? 'I put the unplaced stock back in the source.' : mode === 'recheck' ? 'I have returned anything I lifted. Nothing from this move is in transit or at the destination.' : 'All stock is still where the app shows it.'}
      </label> : kind && <label className="block text-sm font-medium text-slate-700">What did you find?
        <textarea value={note} onChange={event => setNote(event.target.value)} maxLength={600} rows={3}
          className="mt-1 block w-full rounded-lg border border-slate-300 p-2 text-base" placeholder="Include the affected slot and quantity if you know them." />
      </label>}
      {error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm">{error}</p>}
    </div>
  </PackingDialog>;
}

function WorkerMove({ id, storageKey }) {
  const { state } = useLocation();
  const returnTo = state?.inventoryHistory
    ? '/packing/inventory/recent' + (state.inventoryHistory === 'moves' ? '?show=moves' : '')
    : '/packing/make-space';
  const query = useGetMakeSpaceJobQuery(id, { refetchOnFocus: true, refetchOnReconnect: true });
  const [update, mutation] = useUpdateMakeSpaceMutation();
  const [pending, setPending] = useState(() => pendingRequest(storageKey));
  const [dialog, setDialog] = useState('');
  const [lastCount, setLastCount] = useState(() => pendingRequest(storageKey + ':step'));
  const [authorized, setAuthorized] = useState(null);
  const [reportedPlacement, setReportedPlacement] = useState(null);
  const [error, setError] = useState('');
  const writing = useRef(false);
  const online = useSyncExternalStore(subscribePackingNetwork, () => navigator.onLine, () => true);
  const job = query.currentData;
  const uncertain = pending && job?.lastAttempt !== pending.requestId ? pending : null;
  const busy = mutation.isLoading || !online;
  useEffect(() => {
    if (pending && !uncertain) keepRequest(storageKey, null);
  }, [storageKey, pending, uncertain]);

  useEffect(() => {
    if (job && !['checking', 'ready'].includes(job.phase)) keepRequest(storageKey + ':step', null);
  }, [job, storageKey]);

  async function send(action, sameRequest) {
    if (writing.current || !online) return;
    writing.current = true;
    setError('');
    const body = sameRequest || { ...action, requestId: newMoveRequest(), version: job.version };
    if (body.action === 'save_slot') {
      const step = { requestId: body.requestId, slotId: body.sheets[0].slotId };
      setLastCount(step);
      keepRequest(storageKey + ':step', step);
    }
    const verifySave = ['place', 'finish', 'restore', 'complete', 'destination_only', 'save_slot', 'begin'].includes(body.action);
    if (verifySave) {
      keepRequest(storageKey, body);
      setPending(body);
    }
    try {
      const saved = await update({ id, ...body }).unwrap();
      if (body.action === 'begin' && saved?.phase === 'moving') setAuthorized(saved.version);
      keepRequest(storageKey, null);
      setPending(null);
      setDialog('');
    } catch (failure) {
      const latest = await query.refetch();
      if (latest.data?.lastAttempt === body.requestId) {
        keepRequest(storageKey, null);
        setPending(null);
        setDialog('');
      } else if (verifySave && (typeof failure.status !== 'number' || failure.status >= 500 || failure.status === 401)) setDialog('');
      else {
        keepRequest(storageKey, null);
        setPending(null);
        setError(moveError(failure));
      }
    } finally {
      writing.current = false;
    }
  }

  if (!job) return <div className="space-y-3"><WorkerBackLink to={returnTo} />
    <p role={query.isError ? 'alert' : 'status'}>{query.isError ? moveError(query.error) : 'Loading move…'}</p></div>;
  const step = job.steps[0];
  const actionable = !uncertain && !query.isFetching && !query.isError;
  const finish = job.state === 'active' && !step;
  const terminal = ['closed', 'freed'].includes(job.state);
  const pendingStop = job.steps.find(next => next.destination.id === uncertain?.destinationId);
  const stillAtSource = new Map();
  for (const remaining of job.steps.flatMap(next => next.items)) {
    stillAtSource.set(remaining.unit, (stillAtSource.get(remaining.unit) || 0) + remaining.quantity);
  }

  if (job.phase) return <div className="mx-auto max-w-xl space-y-4">
    {!(job.staged && job.state === 'active' && job.phase === 'verify' && !job.partial) && <WorkerBackLink to={returnTo} />}
    {(!job.staged || job.state !== 'active') && <header>
      <p className="text-sm font-semibold text-indigo-700">Organize Stock · {moveStatus(job)}</p>
      {!job.staged && <h1 className="text-xl font-bold">{job.source.label} → {job.originalSteps[0].destination.label}</h1>}
    </header>}
    {!online && <p role="alert">Offline. Leave stock in place and reconnect before continuing.</p>}
    {query.isError && <button className={packingSecondary} onClick={query.refetch}>Refresh saved progress</button>}
    {error && !dialog && <p role="alert" className="rounded-xl bg-amber-50 p-3">{error}</p>}
    {uncertain && <section className="space-y-3 rounded-xl bg-amber-50 p-4">
      <p>Checking your last save. Leave stock in place. Do not repeat the physical move.</p>
      <button className={packingSecondary} disabled={busy} onClick={() => send(null, uncertain)}>Check save and retry</button>
    </section>}
    <div className={uncertain ? 'hidden' : 'space-y-4'}>
      <OrganizeStockTask job={job} returnTo={returnTo} lastCount={lastCount?.requestId === job.lastAttempt ? lastCount?.slotId : undefined}
        authorized={authorized === job.version} busy={busy || !actionable} send={send}
        openDialog={mode => { setError(''); setDialog(mode); }} />
    </div>
    {dialog && <ProblemDialog staged={job.staged} step={job.phase === 'moving' ? step : null} mode={dialog} placementIndex={0}
      busy={busy || !actionable} error={error} onClose={() => setDialog('')} onSubmit={send} />}
  </div>;

  return <div className="mx-auto max-w-xl space-y-4">
    <WorkerBackLink to={returnTo} />
    <header>
      <p className="text-sm font-medium text-indigo-700">Organize Stock · {moveStatus(job)}</p>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{finish ? 'Check ' : terminal ? '' : 'Free '}{job.source.label}</h1>
    </header>
    {job.placements.map((placement, index) => <details key={index} className="rounded-xl border border-emerald-200 bg-white p-3">
      <summary className="cursor-pointer font-semibold text-emerald-800">
        {job.resolutions?.some(resolution => resolution.from?.id === placement.destination.id) ? 'Originally recorded in ' : 'Saved in '}{placement.destination.label}
        <span className="ml-2 text-sm font-normal text-slate-600">{placement.items.length === 1 ? `${placement.items[0].quantity} × ${placement.items[0].unit}` : `${placement.items.length} products`}</span>
      </summary>
      <MoveItems items={placement.items} />
      {job.state !== 'issue' && actionable && <button className={packingSecondary} disabled={busy}
        onClick={() => { setError(''); setReportedPlacement(index); setDialog('wrong'); }}>Report wrong slot or quantity</button>}
    </details>)}
    {job.resolutions?.filter(resolution => resolution.to).map((resolution, index) =>
      <p key={index} className="rounded-xl bg-slate-100 p-3 text-sm text-slate-700">
        {resolution.from ? `Verified location correction · ${resolution.quantity} to ${resolution.to.label}` :
          `Verified shelf count · ${resolution.quantity} in ${resolution.to.label}`}
      </p>)}
    {job.state === 'issue' && <section role="status" className="space-y-2 rounded-xl bg-amber-50 p-4">
      <p className="font-semibold">An admin is reviewing this move</p><p>{job.issue?.note}</p>
    </section>}
    {uncertain && <section role="status" className="space-y-3 rounded-xl bg-amber-50 p-4">
      <p className="font-semibold">{pendingStop ? `Checking the ${pendingStop.destination.label} save` : 'Checking saved progress'}</p>
      {pendingStop && <><MoveItems items={pendingStop.items.map(item => ({
        ...item, quantity: uncertain.quantities?.find(row => row.productId === item.productId)?.quantity ?? item.quantity,
      })).filter(item => item.quantity > 0)} /><p className="text-sm">Reported placed. Leave the stock in {pendingStop.destination.label}.</p></>}
      <button className={packingSecondary} disabled={busy} onClick={() => send(null, uncertain)}>
        {!online ? 'Waiting for connection' : busy ? 'Checking…' : 'Check save and retry'}
      </button>
    </section>}
    {!online && !uncertain && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm">Offline. Reconnect and check the current move before moving stock.</p>}
    {!uncertain && query.isError && <div role="alert" className="space-y-2 rounded-xl bg-amber-50 p-3">
      <p>{moveError(query.error)}</p><button className={packingSecondary} onClick={query.refetch}>Check latest progress</button>
    </div>}
    {job.state === 'active' && step && actionable && <section className="space-y-3 rounded-2xl border border-indigo-200 bg-white p-4">
      <div><p className="text-sm font-medium text-slate-600">From {job.source.label}</p>
        <h2 className="text-xl font-semibold text-slate-900">Take to {step.destination.label}</h2></div>
      {job.steps.length > 1 && <p className="text-sm text-slate-600">
        Still in {job.source.label} · {[...stillAtSource].map(([unit, qty]) => `${qty} × ${unit}`).join(' · ')}
      </p>}
      <MoveItems items={step.items} />
      <button className={workerPrimary + ' w-full'} disabled={busy} onClick={() => send({ action: 'place', destinationId: step.destination.id })}>
        Confirm placed in {step.destination.label}
      </button>
      {job.steps.length > 1 && <p className="text-sm text-slate-600">Next stop · {job.steps[1].destination.label}</p>}
    </section>}
    {finish && actionable && <section className="space-y-3 rounded-xl border border-indigo-200 bg-white p-4">
      <p>Look at {job.source.label} before confirming it’s empty.</p>
      <button className={workerPrimary + ' w-full'} disabled={busy} onClick={() => send({ action: 'finish', verified: true })}>
        Confirm {job.source.label} is empty
      </button>
    </section>}
    {job.state === 'paused' && actionable && <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="font-semibold text-slate-900">Review the route before resuming</h2>
      {job.resume?.route ? <RouteDetails route={job.resume.route} /> : step && <p className="text-sm text-slate-600">{job.resume?.reason}</p>}
      {(job.resume?.route || !step) && <button className={workerPrimary} disabled={busy} onClick={() => send({ action: 'resume', token: job.resume?.route?.token })}>Resume move</button>}
      {step && <button className={packingSecondary} disabled={busy} onClick={() => { setError(''); setDialog('close'); }}>Close move</button>}
    </section>}
    {(job.state === 'active' || job.state === 'paused') && actionable && <div className="flex flex-wrap gap-2">
      <button className={packingSecondary} disabled={busy} onClick={() => { setError(''); setDialog('problem'); }}>Report a problem</button>
      {job.state === 'active' && <button className={packingSecondary} disabled={busy} onClick={() => { setError(''); setDialog('pause'); }}>Pause move</button>}
      {job.state === 'active' && step && !job.placements.length && <button className={packingSecondary} disabled={busy} onClick={() => { setError(''); setDialog('close'); }}>Close move</button>}
    </div>}
    {job.state === 'freed' && <p role="status" className="rounded-xl bg-emerald-50 p-4 font-semibold text-emerald-900">{job.source.label} is free for incoming stock</p>}
    {error && !dialog && <p role="alert" className="rounded-xl bg-amber-50 p-3">{error}</p>}
    {dialog && <ProblemDialog step={job.state === 'active' ? step : null} mode={dialog} placementIndex={reportedPlacement}
      busy={busy} error={error} onClose={() => setDialog('')} onSubmit={send} />}
  </div>;
}

export default function MakeSpaceJobPage() {
  const { id } = useParams();
  const worker = useSelector(state => state.auth.userInfo?._id);
  return <WorkerMove key={id} id={id} storageKey={`make-space-pending:${worker}:${id}`} />;
}
