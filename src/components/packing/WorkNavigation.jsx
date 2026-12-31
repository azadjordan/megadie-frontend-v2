import { useId } from 'react';
import { Link } from 'react-router-dom';
import { FiClipboard, FiGrid, FiRefreshCw } from 'react-icons/fi';
import { shortSlot } from '../../utils/makeSpace';
import { packingSecondary } from '../../utils/packing';

const area = 'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-2 text-sm font-semibold ';
const tab = 'inline-flex min-h-12 items-center gap-2 border-b-2 px-1 text-sm font-semibold ';
const current = selected => selected ? 'page' : undefined;

export default function WorkNavigation({ active, recent, checkSlots, makeSpace, canCheckSlots, canMakeSpace,
  activeTo, recentTo, inventoryTo, activeTab, todoCount, refresh, busy }) {
  const countId = useId();
  const orders = active || recent;
  const inventory = canCheckSlots || canMakeSpace || makeSpace;
  const inventoryLabel = <><FiGrid aria-hidden="true" />Inventory</>;
  const badge = todoCount > 0 && <span className="rounded-full bg-indigo-700 px-1.5 py-0.5 text-xs text-white">{todoCount}</span>;
  const sectionClass = on => area + (on ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:bg-white/60');
  const tabClass = on => tab + (on ? 'border-indigo-700 text-indigo-700' : 'border-transparent text-slate-600');
  return <nav aria-label="My work sections">
    <div className="flex gap-1 rounded-2xl bg-slate-200/80 p-1 sm:max-w-md">
      <Link to={activeTo} aria-label="Orders" aria-describedby={todoCount > 0 ? countId : undefined} aria-current={current(orders)} className={sectionClass(orders)}>
        <FiClipboard aria-hidden="true" />Orders{badge}
      </Link>
      {todoCount > 0 && <span id={countId} className="sr-only">{todoCount} {todoCount === 1 ? 'task needs' : 'tasks need'} your attention</span>}
      {inventory && (inventoryTo
        ? <Link to={inventoryTo} aria-current={current(!orders)} className={sectionClass(!orders)}>{inventoryLabel}</Link>
        : <span aria-busy="true" className={sectionClass(!orders)}>{inventoryLabel}</span>)}
    </div>
    <div className="flex items-center gap-5 border-b border-slate-200">
      {orders ? <>
        <Link ref={activeTab} to={activeTo} aria-label="Active orders" aria-current={current(active)} className={tabClass(active)}>Active</Link>
        <Link to={recentTo} aria-label="Recent orders" aria-current={current(recent)} className={tabClass(recent)}>Recent</Link>
        {active && <button type="button" onClick={refresh} disabled={busy} aria-label="Refresh active orders"
          className="ml-auto inline-flex min-h-11 min-w-11 items-center justify-center text-slate-600">
          <FiRefreshCw aria-hidden="true" className={busy ? 'animate-spin' : ''} />
        </button>}
      </> : <>
        {(canMakeSpace || makeSpace) && <Link to="/packing/make-space" aria-current={current(makeSpace)} className={tabClass(makeSpace)}>Organize</Link>}
        {canCheckSlots && <Link to="/packing/check-slots" aria-current={current(checkSlots)} className={tabClass(checkSlots)}>Check</Link>}
      </>}
    </div>
  </nav>;
}

export function ResumeWork({ resume, checkSlots, makeSpace }) {
  const { move, inspection } = resume || {};
  const showMove = move && !makeSpace && inspection?.state !== 'checking' &&
    !(checkSlots && move.phase === 'checking' && move.state === 'active');
  const showCheck = inspection && !checkSlots && (!move || move.state === 'paused');
  if (!showMove && !showCheck) return null;
  const message = move?.phase === 'moving' ? 'Confirm where the rolls are.' :
    move?.phase === 'verify' ? 'Finish to release the slots.' :
      move?.state === 'paused' ? 'Move paused' : 'Move in progress';
  return <div className="space-y-2">
    {showMove && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
      <div><strong>{shortSlot(move.source)}{move.destination && ' → ' + shortSlot(move.destination)}</strong>
        <p>{message}</p></div>
      <Link className={packingSecondary} to={'/packing/make-space/' + move.id}>Resume move</Link>
    </div>}
    {showCheck && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-sm text-indigo-950">
      <strong>Unfinished check{inspection.label && ' · ' + shortSlot(inspection.label)}</strong>
      <Link className={packingSecondary} to={'/packing/check-slots/' + inspection.id}>Resume check</Link>
    </div>}
  </div>;
}
