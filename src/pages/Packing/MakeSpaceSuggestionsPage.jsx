import InventoryProgress from './InventoryProgress';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiMoreHorizontal, FiRefreshCw } from 'react-icons/fi';
import PackingDialog from '../../components/packing/PackingDialog';
import { MakeSpaceHistory, OpenMakeSpaceMove, MoveItems } from '../../components/packing/MakeSpaceWork';
import { useCheckMakeSpaceMutation, useRestoreMakeSpaceMutation, useSkipMakeSpaceMutation, useStartMakeSpaceMutation } from '../../features/packing/makeSpaceApiSlice';
import { packingSecondary, workerPrimary } from '../../utils/packing';
import { moveError, newMoveRequest } from '../../utils/makeSpace';

function benefit(route) {
  if (route.frees && route.grouped) return 'Groups identical products and frees a slot';
  return route.frees ? 'Frees a slot' : 'Groups identical products';
}

function slotSummary(step) {
  const units = new Set(step.items.map(item => item.unit));
  return units.size === 1 ? `${step.items.reduce((sum, item) => sum + item.quantity, 0)} × ${step.items[0].unit}` :
    `${step.items.length} products`;
}

export default function MakeSpaceSuggestionsPage({ overview, online }) {
  const { currentData: data, error, isFetching, refetch } = overview;
  const [recordCheck] = useCheckMakeSpaceMutation();
  const [skip, skipState] = useSkipMakeSpaceMutation();
  const [restore, restoreState] = useRestoreMakeSpaceMutation();
  const [start, startState] = useStartMakeSpaceMutation();
  const navigate = useNavigate();
  const checkedDay = useRef(null);
  const requestRef = useRef(null);
  const [review, setReview] = useState(null);
  const [warning, setWarning] = useState('');
  const [dismissed, setDismissed] = useState(null);
  const undoButton = useRef(null);
  const hasSuggestions = data?.workflow === 'organize' && Array.isArray(data?.routes);
  const progress = online && !error ? data?.progress : null;
  const ongoing = ['active', 'paused'].includes(data?.active?.state);
  const editable = online && !error && Boolean(data?.enabled) && hasSuggestions && !ongoing;
  const menuBusy = !editable || skipState.isLoading || restoreState.isLoading;
  const changedRoute = warning && startState.error?.status === 409;


  useEffect(() => {
    if (!online || error || isFetching || !hasSuggestions || !data?.enabled || ongoing || !data.day || data.check ||
      checkedDay.current === data.day) return;
    const day = data.day;
    checkedDay.current = day;
    recordCheck().unwrap().catch(() => {
      if (checkedDay.current === day) checkedDay.current = null;
    });
  }, [data?.check, data?.day, data?.enabled, error, hasSuggestions, isFetching, ongoing, online, recordCheck]);

  useEffect(() => { if (dismissed) undoButton.current?.focus(); }, [dismissed]);

  const choose = route => {
    requestRef.current = { workflow: 'organize', sourceId: route.source.id, destinationId: route.steps[0].destination.id,
      token: route.token, requestId: newMoveRequest() };
    setReview(route);
    setWarning('');
  };

  async function startMove() {
    if (!editable || startState.isLoading || !requestRef.current) return;
    setWarning('');
    try {
      const job = await start(requestRef.current).unwrap();
      navigate('/packing/make-space/' + job.id, { replace: true });
    } catch (failure) {
      setWarning(moveError(failure));
      const latest = await refetch();
      if (latest.data?.active) setReview(null);
    }
  }

  async function dismiss(source) {
    setWarning('');
    try {
      const { day } = await skip(source.id).unwrap();
      setDismissed({ id: source.id, label: source.label, day });
    } catch (failure) { setWarning(moveError(failure)); }
  }

  async function undoDismissal() {
    setWarning('');
    try {
      await restore(dismissed).unwrap();
      setDismissed(null);
    } catch (failure) { setWarning(moveError(failure)); }
  }

  function refreshAfterConflict() {
    setWarning('');
    setReview(null);
    refetch();
  }

  return <div className="mx-auto max-w-xl space-y-6">
    {progress && <InventoryProgress {...progress} label="Daily movements" />}
    {data?.active && <OpenMakeSpaceMove job={data.active} />}
    {!data && isFetching && <p role="status" className="text-sm text-slate-500">Checking current stock…</p>}
    {!online && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm">Offline. Reconnect to review current suggestions.</p>}
    {error && <div role="alert" className="space-y-2 rounded-xl bg-amber-50 p-4">
      <p>{moveError(error)}</p><button type="button" className={packingSecondary} onClick={refetch} disabled={!online}>Try again</button>
    </div>}
    {warning && !review && <p role="alert" className="rounded-xl bg-amber-50 p-3">{warning}</p>}
    {data && !data.enabled && <p className="text-sm text-slate-600">New moves are paused.</p>}
    {data?.enabled && !ongoing && <section aria-label="Suggested moves" className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-900">Organize Stock</h2>
        <button type="button" className={packingSecondary + ' px-3'} onClick={refetch} disabled={!online || isFetching} aria-label="Refresh suggestions">
          <FiRefreshCw aria-hidden="true" className={isFetching ? 'animate-spin' : ''} />
        </button>
      </header>

      {dismissed && dismissed.day === data.day && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100 px-3 py-1 text-sm">
        <span role="status">{dismissed.label} hidden for today.</span>
        <button type="button" ref={undoButton} className={packingSecondary} disabled={menuBusy} onClick={undoDismissal}>Undo</button>
      </div>}
      {!error && !hasSuggestions && <p role="alert" className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
        Could not load suggestions. Try Refresh suggestions.
      </p>}
      {online && !error && hasSuggestions && data.routes.length === 0 && <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
        {data.dismissedAll ? 'Today’s suggestions are hidden.' : 'No suitable moves right now. Check again later.'}
      </p>}
      {hasSuggestions && data.routes.map(route => <article key={route.source.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h3 className="flex items-center gap-3 text-lg font-bold text-slate-900">
            {route.source.label} <span className="text-indigo-600">→</span> {route.steps[0].destination.label}
          </h3>
          <p className="mt-1 text-sm text-slate-600">{slotSummary(route.steps[0])}</p>
          <p className="mt-1 text-sm font-medium text-emerald-700">{benefit(route)}</p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <button type="button" className={workerPrimary} onClick={() => choose(route)} disabled={!editable}>Review move</button>
          <details className="relative">
            <summary className={packingSecondary + ' list-none px-3 [&::-webkit-details-marker]:hidden'} aria-label={'More options for ' + route.source.label}>
              <FiMoreHorizontal aria-hidden="true" />
            </summary>
            <div className="absolute bottom-full right-0 z-10 mb-1 w-max rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
              <button type="button" className={packingSecondary + ' border-transparent'} disabled={menuBusy} onClick={event => {
                event.currentTarget.closest('details').open = false;
                dismiss(route.source);
              }}>Hide for today</button>
            </div>
          </details>
        </div>
      </article>)}
    </section>}
    {data && <MakeSpaceHistory />}
    {review && <PackingDialog title={review.source.label + ' → ' + review.steps[0].destination.label} onClose={() => { setReview(null); setWarning(''); }} busy={startState.isLoading}
      footer={<button className={workerPrimary + ' w-full'} disabled={!editable || changedRoute || startState.isLoading} onClick={startMove}>{startState.isLoading ? 'Starting…' : 'Check slots'}</button>}>
      <div className="space-y-3">
        <p className="font-medium text-emerald-700">{benefit(review)}</p>
        <MoveItems items={review.steps[0].items} />
        <p className="rounded-lg bg-indigo-50 p-3 text-sm text-indigo-900">
          Check {review.lines} product lines across both slots. Leave everything in place until both checks are done.
        </p>
        {warning && <div className="space-y-2 rounded-lg bg-amber-50 p-3"><p role="alert">{warning}</p>{changedRoute &&
          <button type="button" className={packingSecondary} onClick={refreshAfterConflict}>Refresh suggestions</button>}</div>}
      </div>
    </PackingDialog>}
  </div>;
}
