import { useId } from 'react';
import { Link } from 'react-router-dom';
import { FiClipboard, FiGrid, FiRefreshCw } from 'react-icons/fi';
import { shortSlot } from '../../utils/makeSpace';
import { packingSecondary } from '../../utils/packing';

const focus = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500';
const area = 'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-2 text-sm font-semibold sm:min-h-12 sm:text-base [&>svg]:size-[18px] ' + focus;
const tab = 'flex min-h-12 items-center justify-center border-b-2 px-1 text-sm font-semibold ' + focus;
const current = selected => selected ? 'page' : undefined;
const sectionClass = on => area + (on ? ' bg-indigo-600 text-white shadow-sm' : ' text-slate-600 hover:bg-slate-100');
const tabClass = on => tab + (on ? ' border-indigo-600 text-indigo-700' : ' border-transparent text-slate-600 hover:text-indigo-700');

export default function WorkNavigation({ active, recent, checkSlots, makeSpace, inventoryRecent, canCheckSlots, canMakeSpace,
  activeTo, recentTo, inventoryTo, activeTab, todoCount, refresh, busy }) {
  const countId = useId();
  const orders = active || recent;
  const inventory = canCheckSlots || canMakeSpace || makeSpace;
  const inventoryLabel = <><FiGrid aria-hidden="true" />Inventory</>;
  const organize = canMakeSpace || makeSpace;
  const badge = todoCount > 0 && <span className={'absolute left-full top-1/2 ml-1 -translate-y-1/2 rounded-full px-1.5 py-0.5 text-xs tabular-nums ' +
    (orders ? 'bg-white text-indigo-700' : 'bg-indigo-700 text-white')}>{todoCount}</span>;
  return <nav aria-label="My work sections" className="rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="flex gap-1 border-b border-slate-100 p-1">
      <Link to={activeTo} aria-label="Orders" aria-describedby={todoCount > 0 ? countId : undefined} aria-current={current(orders)} className={sectionClass(orders)}>
        <FiClipboard aria-hidden="true" /><span className="relative">Orders{badge}</span>
      </Link>
      {todoCount > 0 && <span id={countId} className="sr-only">{todoCount} {todoCount === 1 ? 'task needs' : 'tasks need'} your attention</span>}
      {inventory && (inventoryTo
        ? <Link to={inventoryTo} aria-current={current(!orders)} className={sectionClass(!orders)}>{inventoryLabel}</Link>
        : <span aria-busy="true" className={sectionClass(!orders)}>{inventoryLabel}</span>)}
    </div>
    <div className="relative grid min-h-12 grid-cols-8">
      {orders ? <>
        <Link ref={activeTab} to={activeTo} aria-label="Active orders" aria-current={current(active)} className={'col-span-2 col-start-2 ' + tabClass(active)}>Active</Link>
        <Link to={recentTo} aria-label="Recent orders" aria-current={current(recent)} className={'col-span-2 col-start-6 ' + tabClass(recent)}>Recent</Link>
        {active && <button type="button" onClick={refresh} disabled={busy} aria-label="Refresh active orders"
          className={'absolute inset-y-0 right-0 flex w-1/8 max-w-11 items-center justify-center rounded-xl text-slate-500 hover:text-indigo-700 sm:right-1 ' + focus}>
          <FiRefreshCw aria-hidden="true" className={busy ? 'animate-spin' : ''} />
        </button>}
      </> : inventoryTo && <>
        {organize && <Link to="/packing/make-space" aria-current={current(makeSpace)} className={'col-span-2 col-start-2 ' + tabClass(makeSpace)}>Organize</Link>}
        {canCheckSlots && <Link to="/packing/check-slots" aria-current={current(checkSlots)} className={(organize ? 'col-start-4 ' : 'col-start-2 ') + 'col-span-2 ' + tabClass(checkSlots)}>Check</Link>}
        {canCheckSlots && <Link to="/packing/inventory/recent" aria-label="Recent inventory" aria-current={current(inventoryRecent)} className={'col-span-2 col-start-6 ' + tabClass(inventoryRecent)}>Recent</Link>}
      </>}
    </div>
  </nav>;
}

export function ResumeMove({ move }) {
  const message = move.phase === 'moving' ? 'Confirm where the rolls are.' :
    move.phase === 'verify' ? 'Finish to release the slots.' :
      move.state === 'paused' ? 'Move paused' : move.phase === 'checking' ? 'Checking slots' : 'Move in progress';
  return <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
    <div><strong>{shortSlot(move.source)}{move.destination && ' → ' + shortSlot(move.destination)}</strong>
      <p>{message}</p></div>
    <Link className={packingSecondary} to={'/packing/make-space/' + move.id}>Resume move</Link>
  </div>;
}

export function ResumeWork({ resume, checkSlots, makeSpace }) {
  const { move, inspection } = resume || {};
  const showMove = move && !makeSpace && inspection?.state !== 'checking' &&
    !(checkSlots && move.phase === 'checking' && move.state === 'active');
  const showCheck = inspection && !checkSlots && (!move || move.state === 'paused');
  if (!showMove && !showCheck) return null;
  return <div className="space-y-2">
    {showMove && <ResumeMove move={move} />}
    {showCheck && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-sm text-indigo-950">
      <strong>Unfinished check{inspection.label && ' · ' + shortSlot(inspection.label)}</strong>
      <Link className={packingSecondary} to={'/packing/check-slots/' + inspection.id}>Resume check</Link>
    </div>}
  </div>;
}
