import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowDown, FiCheckCircle } from 'react-icons/fi';
import SlotInspectionEditor, { ProductIdentity } from './SlotInspectionEditor';
import PackingDialog from './PackingDialog';
import { MoveItems, MoveSteps } from './MakeSpaceWork';
import { moveStatus, shortSlot as short } from '../../utils/makeSpace';
import { workerPrimary, packingSecondary } from '../../utils/packing';

const primary = workerPrimary + ' w-full';
const secondary = packingSecondary + ' w-full';
const box = 'space-y-2 rounded-2xl border border-slate-200 bg-white p-4';

function afterPlacement(job, items) {
  const quantities = new Map(items.map(item => [item.productId, item.quantity]));
  const remaining = job.sourceBefore.map(item => ({ ...item, quantity: item.quantity - (quantities.get(item.productId) || 0) }))
    .filter(item => item.quantity > 0);
  const target = new Map(job.destinationBefore.map(item => [item.productId, item]));
  for (const item of items) {
    const before = target.get(item.productId)?.quantity || 0;
    target.set(item.productId, { ...item, before, added: item.quantity, quantity: before + item.quantity });
  }
  return { remaining, final: [...target.values()] };
}

function Contents({ rows }) {
  return <ul className="divide-y divide-slate-100">
    {rows.map(item => <li key={item.productId} className="flex flex-wrap items-center justify-between gap-2 py-2">
      <ProductIdentity product={item} />
      <div className="text-right text-sm tabular-nums">
        {item.added && <span className="font-semibold text-emerald-700">{item.before || ''} +{item.added} = </span>}
        <strong>{item.quantity}</strong>
        <p className="text-xs text-slate-500">{item.unit}</p>
      </div>
    </li>)}
  </ul>;
}

export function PlacementPreview({ job, step, moving = false }) {
  const { remaining, final } = afterPlacement(job, step.items);
  return <div>
    <section className={box}>
      <h2 className="text-xl font-bold"><span className="text-sm font-medium text-slate-500">From </span>{job.source.label}</h2>
      <MoveItems items={step.items} />
      {remaining.length ? <details className="text-sm text-slate-600">
        <summary className="cursor-pointer">Leave {remaining.length} other {remaining.length === 1 ? 'product' : 'products'} here</summary>
        <MoveItems items={remaining} />
      </details> : <p className="text-sm text-slate-600">This slot should be empty after the move.</p>}
    </section>
    <FiArrowDown className="mx-auto my-2 h-6 w-6 text-indigo-600" aria-hidden="true" />
    <section className={box}>
      <h2 className="text-xl font-bold"><span className="text-sm font-medium text-slate-500">To </span>{step.destination.label}</h2>
      {moving ? <details className="text-sm"><summary className="cursor-pointer">See contents after placement</summary><Contents rows={final} /></details> :
        <><p className="text-sm text-slate-600">After moving</p><Contents rows={final} /></>}
    </section>
  </div>;
}

function RecentCheck({ label, at, onCheck, busy }) {
  const day = time => Math.floor((time + 4 * 3600000) / 86400000); // Dubai
  const [now] = useState(Date.now);
  const ago = day(now) - day(Date.parse(at));
  const when = ago <= 0 ? 'today' : ago === 1 ? 'yesterday' : ago + ' days ago';
  return <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-emerald-800">
    <span>✓ {label} checked {when}</span>
    {onCheck && <button className="min-h-11 px-2 text-indigo-700 underline" disabled={busy} onClick={onCheck}>Check again</button>}
  </div>;
}

function TaskHeader({ job, title, active = 3 }) {
  return <header>
    <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
    <MoveSteps source={job.source.label} destination={job.originalSteps[0].destination.label}
      recent={[false, job.sourceResult === 'recent', job.destinationResult === 'recent']}
      active={active} />
  </header>;
}

function GuidedCount({ job, busy, send }) {
  const [edited, setEdited] = useState(false);
  const [opened, setOpened] = useState(false);
  const from = short(job.source.label);
  const to = short(job.steps[0].destination.label);
  const destination = Boolean(job.sourceResult);
  const shelf = job.check.shelves.find(row => row.slotId === (destination ? job.steps[0].destination.id : job.source.id));
  if (!shelf) return <p role="alert">Reload the move to see the current slot.</p>;
  const confirmingSource = destination && job.sourceResult !== 'recent' && !opened;
  const step = destination && !confirmingSource ? 2 : 1;
  const header = <TaskHeader job={job} active={step} title={'Check ' + (step === 1 ? from : to)} />;
  if (confirmingSource) return <>{header}<section className={box}>
    <h2 className="text-xl font-bold text-emerald-800">{from} {job.sourceResult === 'pending' ? 'count saved' : job.sourceResult}</h2>
    {job.sourceResult === 'pending' && <p>Check {to} to confirm both counts.</p>}
    {job.reconcileOnly && <p>The move has stopped. Only the count is needed.</p>}
    <button className={primary} disabled={busy} onClick={() => { setOpened(true); window.scrollTo(0, 0); }}>Next</button>
    <button className="min-h-11 w-full text-sm font-medium text-slate-600 hover:underline" disabled={busy} onClick={() => send({ action: 'pause' })}>Pause check</button>
  </section></>;
  return <>
    {header}
    {job.reconcileOnly && <p role="status">Move stopped. Count only.</p>}
    {job.sourceResult === 'recent' && <RecentCheck label={from} at={job.sourceCountAt} busy={busy}
      onCheck={edited ? undefined : () => send({ action: 'recheck' })} />}
    {job.destinationResult === 'pending' && <p role="status" className="text-amber-900">{to} count saved. Check {from} to confirm both counts.</p>}
    <SlotInspectionEditor staged onEdit={() => setEdited(true)} inspection={{ ...job.check, shelves: [shelf] }} send={send} busy={busy} />
  </>;
}

function StagedMove({ job, busy, send, openDialog, authorized, lastCount }) {
  const [resume, setResume] = useState(false);
  const step = job.steps[0];
  const from = short(job.source.label);
  const to = short(step.destination.label);
  const moving = job.phase === 'moving';
  // Stay on the last physical count until Begin succeeds. With two reused
  // counts there was no counting step, so the worker is still reviewing.
  const reviewStep = job.destinationResult === 'recent'
    ? (job.sourceResult === 'recent' ? 0 : 1)
    : (lastCount === job.source.id ? 1 : 2);
  const reused = job.sourceResult === 'recent' || job.destinationResult === 'recent';
  const changed = step.items.some(item => item.quantity !== job.originalSteps[0].items.find(old => old.productId === item.productId)?.quantity);
  const place = () => send({ action: 'place', destinationId: step.destination.id });
  if (moving && !authorized && !resume) return <>
    <TaskHeader job={job} title="Where are the rolls?" />
    <section className={box}>
    <p>Do not move them twice. Check the exact items below.</p>
    <MoveItems items={step.items} />
    <button className={primary} disabled={busy} onClick={place}>Already placed in {to}</button>
    <button className={secondary} disabled={busy} onClick={() => setResume(true)}>Still in {from} or carrying them</button>
    <button className={secondary} disabled={busy} onClick={() => openDialog('recheck')}>Returned to {from}</button>
    <button className={secondary} disabled={busy} onClick={() => openDialog('problem')}>Only some placed or unsure</button>
  </section></>;
  return <>
    <TaskHeader job={job} active={moving ? 3 : reviewStep} title={moving ? 'Move now' : 'Review move'} />
    <section className={box}>
      {!moving && job.destinationResult !== 'recent' && <p className="font-semibold text-emerald-800">{to} {job.destinationResult}</p>}
      {!moving && job.sourceResult === 'recent' && <RecentCheck label={from} at={job.sourceCountAt} />}
      {!moving && job.destinationResult === 'recent' && <RecentCheck label={to} at={job.destinationCountAt} />}
      {!moving && job.sourceResult === 'corrected' && <p>{from} corrected.</p>}
      {!moving && changed && <p role="status">Quantity changed. Check the new amount.</p>}
      <div className="flex items-center justify-center gap-4 text-2xl font-bold">
        <span className="rounded-xl bg-slate-100 px-5 py-3">{from}</span>
        <span className="text-indigo-600">→</span>
        <span className="rounded-xl bg-indigo-50 px-5 py-3 text-indigo-800">{to}</span>
      </div>
      <MoveItems items={step.items} />
      <button className={primary} disabled={busy} onClick={moving ? place : () => send({ action: 'begin' })}>
        {moving ? 'Placed in ' + to : 'Next'}
      </button>
    </section>
    <button className={secondary} disabled={busy} onClick={() => moving ? openDialog('problem') : send({ action: 'does_not_fit', verified: true })}>
      {moving ? 'Something is wrong' : 'No room or hard to pick'}
    </button>
    {!moving && <button className={secondary} disabled={busy} onClick={() => openDialog('recheck')}>{reused ? 'Check both again' : 'Recheck counts'}</button>}
    <button className={secondary} disabled={busy} onClick={() => openDialog('pause')}>Pause move</button>
  </>;
}

export default function OrganizeStockTask({ job, authorized, send, busy, openDialog, lastCount }) {
  const [restore, setRestore] = useState(false);
  const [checked, setChecked] = useState(false);
  const step = job.steps[0];
  const receipt = job.placements[0];
  const moving = job.phase === 'moving';
  useEffect(() => { window.scrollTo(0, 0); }, [job.phase, job.state, job.sourceResult]);

  if (job.state === 'issue') return <div role="status" className={box}>
    <h2 className="font-semibold">Waiting for review</h2><p>{job.issue?.note}</p>
  </div>;
  if (job.state === 'paused') return <section className={box}>
    <button className={primary} disabled={busy} onClick={() => send({ action: 'resume' })}>Resume and check slots</button>
    <button className={secondary} disabled={busy} onClick={() => openDialog('close')}>Close task</button>
  </section>;
  if (job.phase === 'done') return <section className={box + ' text-center'}>
    <FiCheckCircle className="mx-auto h-8 w-8 text-emerald-600" aria-hidden="true" />
    <h2 className="text-xl font-bold">{moveStatus(job)}</h2>
    {job.staged && job.closedReason === 'checked_only' && <p>{job.sourceResult === 'recent' || job.destinationResult === 'recent' ? 'Count saved. ' : !job.destinationResult ? 'Source saved. ' : 'Both counts saved. '}The move no longer fits or groups the same products. Leave everything in place.</p>}
    {job.closedReason === 'follow_up' && <Link className={secondary} to={'/packing/check-slots/' + job.inspection}>Continue in Check Slots</Link>}
    {receipt && <details className="text-left text-sm"><summary>Original placement in {receipt.destination.label}</summary>
      <MoveItems items={receipt.items} /></details>}
    <Link className={primary} to="/packing/make-space">Done</Link>
    {receipt && job.closedReason !== 'restored' && <button className={secondary} disabled={busy} onClick={() => openDialog('wrong')}>Report wrong slot or quantity</button>}
  </section>;
  if (job.staged && job.phase === 'checking' && job.check?.state === 'checking') {
    return <GuidedCount key={job.check.id + '-' + job.check.version} job={job} send={send} busy={busy} />;
  }
  if (job.phase === 'checking') return job.check?.state === 'checking' ? <>
    <p className="rounded-xl bg-indigo-50 p-3 text-sm font-medium text-indigo-900">Leave all stock in place until both slots are checked.</p>
    <SlotInspectionEditor guided key={job.check.id + '-' + job.check.version} inspection={job.check} send={send} busy={busy} />
  </> : <p role="alert">Reopen the task to check the latest inspection.</p>;

  if (job.phase === 'verify') {
    const { remaining, final } = afterPlacement(job, receipt.items);
    return <>
      {job.staged && <TaskHeader job={job} title={'Saved in ' + short(receipt.destination.label)} />}
      <section className={box}>
        {!job.staged && <h2 className="font-bold">Saved in {receipt.destination.label}</h2>}
        {job.staged && !job.partial ? <>
          <button className={primary} disabled={busy} onClick={() => send({ action: 'finish' })}>Finish</button>
        </> : <Contents rows={final} />}
      </section>
      {(!job.staged || job.partial) && <section className={box}>
        <h2 className="text-xl font-bold">Check {job.source.label}</h2>
        {remaining.length ? <MoveItems items={remaining} /> : <p>Is this slot completely empty?</p>}
        <button className={primary} disabled={busy} onClick={() => send({ action: 'finish', verified: true })}>
          {remaining.length ? 'Remaining stock matches' : 'Confirm ' + job.source.label + ' is empty'}
        </button>
      </section>}
      <button className={secondary} disabled={busy} onClick={() => setRestore(true)}>Fix a wrong placement</button>
      <button className={secondary} disabled={busy} onClick={() => openDialog('wrong')}>I need help</button>
      {restore && <PackingDialog title="Restore the original counts" busy={busy} onClose={() => setRestore(false)}>
        <div className="space-y-3">
          <p>Return the rolls from this move to {job.source.label}. Check both slots against the original counts below. If unsure, leave this open and ask for help.</p>
          <strong>{job.source.label}</strong><MoveItems items={job.sourceBefore} />
          <strong>{receipt.destination.label}</strong><MoveItems items={job.destinationBefore} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />Both slots match their original counts.</label>
          <button className={primary} disabled={!checked || busy} onClick={() => { setRestore(false); send({ action: 'restore', verified: true }); }}>Reverse saved placement</button>
        </div>
      </PackingDialog>}
    </>;
  }
  if (job.staged) return <StagedMove job={job} lastCount={lastCount} send={send} busy={busy} openDialog={openDialog} authorized={authorized} />;
  return <>
    <PlacementPreview job={job} step={step} moving={moving} />
    {!moving && <p className="text-sm text-slate-600">Check the fit and keep every product easy to find and pick.</p>}
    <button className={primary} disabled={busy} onClick={() => send(moving ?
      { action: 'place', destinationId: step.destination.id } : { action: 'begin', verified: true })}>
      {moving ? 'Placed in ' + step.destination.label : 'Start move'}
    </button>
    {moving && <p className="text-sm text-slate-600">If you used the wrong shelf, bring the stock to the displayed destination before confirming. If unsure, stop and report it.</p>}
    <button className={secondary} disabled={busy}
      onClick={() => moving ? openDialog('problem') : send({ action: 'does_not_fit', verified: true })}>
      {moving ? 'Something is wrong' : 'Won’t fit or hard to pick'}
    </button>
    <button className={secondary} disabled={busy} onClick={() => openDialog('recheck')}>Recheck shelf counts</button>
    <button className={secondary} disabled={busy} onClick={() => openDialog('pause')}>Pause move</button>
  </>;
}
