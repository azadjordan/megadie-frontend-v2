import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowDown, FiCheckCircle } from 'react-icons/fi';
import SlotInspectionEditor, { ProductIdentity } from './SlotInspectionEditor';
import PackingDialog from './PackingDialog';
import { MoveItems } from './MakeSpaceWork';
import { moveStatus } from '../../utils/makeSpace';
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

export default function OrganizeStockTask({ job, send, busy, openDialog }) {
  const [restore, setRestore] = useState(false);
  const [checked, setChecked] = useState(false);
  const step = job.steps[0];
  const receipt = job.placements[0];
  const moving = job.phase === 'moving';
  useEffect(() => { window.scrollTo(0, 0); }, [job.phase, job.state]);

  const checkCount = job.check?.count ?? job.check?.shelves?.length;
  if (job.state === 'issue') return <div role="status" className={box}>
    <h2 className="font-semibold">Waiting for review</h2><p>{job.issue?.note}</p>
  </div>;
  if (job.state === 'paused') return <section className={box}>
    <p>Check both slots again before lifting stock.</p>
    <button className={primary} disabled={busy} onClick={() => send({ action: 'resume' })}>Resume and check slots</button>
    <button className={secondary} disabled={busy} onClick={() => openDialog('close')}>Close task</button>
  </section>;
  if (job.phase === 'done') return <section className={box + ' text-center'}>
    <FiCheckCircle className="mx-auto h-8 w-8 text-emerald-600" aria-hidden="true" />
    <h2 className="text-xl font-bold">{moveStatus(job)}</h2>
    {job.grouped > 0 && <p>{job.grouped} {job.grouped === 1 ? 'product' : 'products'} grouped</p>}
    {job.check?.state === 'completed' && <p>{checkCount} {checkCount === 1 ? 'slot' : 'slots'} checked</p>}
    {job.closedReason === 'follow_up' && <Link className={secondary} to={'/packing/check-slots/' + job.inspection}>Continue in Check Slots</Link>}
    {receipt && <details className="text-left text-sm"><summary>Original placement in {receipt.destination.label}</summary>
      <MoveItems items={receipt.items} /></details>}
    <Link className={primary} to="/packing/make-space">Done</Link>
    {receipt && job.closedReason !== 'restored' && <button className={secondary} disabled={busy} onClick={() => openDialog('wrong')}>Report wrong slot or quantity</button>}
  </section>;
  if (job.phase === 'checking') return job.check?.state === 'checking' ? <>
    <p className="rounded-xl bg-indigo-50 p-3 text-sm font-medium text-indigo-900">Leave all stock in place until both slots are checked.</p>
    <details className="text-sm"><summary className="cursor-pointer">Proposed items to move</summary><MoveItems items={step.items} /></details>
    <SlotInspectionEditor guided key={job.check.id + '-' + job.check.version} inspection={job.check} send={send} busy={busy} />
  </> : <p role="alert">Reopen the task to check the latest inspection.</p>;

  if (job.phase === 'verify') {
    const { remaining, final } = afterPlacement(job, receipt.items);
    return <>
      <section className={box}>
        <h2 className="font-bold">Saved in {receipt.destination.label}</h2>
        <Contents rows={final} />
      </section>
      <section className={box}>
        <h2 className="text-xl font-bold">Check {job.source.label}</h2>
        {remaining.length ? <MoveItems items={remaining} /> : <p>Is this slot completely empty?</p>}
        <button className={primary} disabled={busy} onClick={() => send({ action: 'finish', verified: true })}>
          {remaining.length ? 'Remaining stock matches' : 'Confirm ' + job.source.label + ' is empty'}
        </button>
      </section>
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
