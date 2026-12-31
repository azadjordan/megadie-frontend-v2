import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiMoreHorizontal, FiRefreshCw } from 'react-icons/fi';
import PackingDialog from '../../components/packing/PackingDialog';
import { MakeSpaceHistory, OpenMakeSpaceMove, MoveSteps, MoveItems } from '../../components/packing/MakeSpaceWork';
import { useCheckMakeSpaceMutation, useRestoreMakeSpaceMutation, useSkipMakeSpaceMutation, useStartMakeSpaceMutation } from '../../features/packing/makeSpaceApiSlice';
import { packingSecondary, workerPrimary } from '../../utils/packing';
import { moveError, newMoveRequest, shortSlot } from '../../utils/makeSpace';

function benefit(route) {
  if (route.frees && route.grouped) return 'Groups identical products and frees a slot';
  return route.frees ? 'Frees a slot' : 'Groups identical products';
}

export default function MakeSpaceSuggestionsPage({ overview, online, checking }) {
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
  const ongoing = ['active', 'paused'].includes(data?.active?.state);
  const [selected, setSelected] = useState(null);
  const routes = hasSuggestions ? data.routes : [];
  const index = Math.max(0, routes.findIndex(route => route.token === selected));
  const route = routes[index];
  const editable = !checking && online && !error && Boolean(data?.enabled) && hasSuggestions && !ongoing;
  const menuBusy = !editable || skipState.isLoading || restoreState.isLoading;
  const changedRoute = warning && startState.error?.status === 409;


  useEffect(() => {
    if (!online || error || isFetching || !hasSuggestions || !data?.enabled || checking || ongoing || !data.day || data.check ||
      checkedDay.current === data.day) return;
    const day = data.day;
    checkedDay.current = day;
    recordCheck().unwrap().catch(() => {
      if (checkedDay.current === day) checkedDay.current = null;
    });
  }, [data?.check, data?.day, data?.enabled, error, hasSuggestions, isFetching, checking, ongoing, online, recordCheck]);

  useEffect(() => { if (dismissed) undoButton.current?.focus(); }, [dismissed]);

  const choose = route => {
    requestRef.current = { workflow: 'organize', checkVersion: 2, sourceId: route.source.id, destinationId: route.steps[0].destination.id,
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
      setSelected(null);
      setDismissed(null);
    } catch (failure) { setWarning(moveError(failure)); }
  }

  function refreshAfterConflict() {
    setWarning('');
    setReview(null);
    refetch();
  }

  return <div className="mx-auto max-w-xl space-y-6">
    {data?.active && <OpenMakeSpaceMove job={data.active} />}
    {!data && isFetching && <p role="status" className="text-sm text-slate-500">Checking current stock…</p>}
    {!online && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm">Offline. Reconnect to review current suggestions.</p>}
    {error && <div role="alert" className="space-y-2 rounded-xl bg-amber-50 p-4">
      <p>{moveError(error)}</p><button type="button" className={packingSecondary} onClick={refetch} disabled={!online}>Try again</button>
    </div>}
    {warning && !review && <p role="alert" className="rounded-xl bg-amber-50 p-3">{warning}</p>}
    {data && !data.enabled && <p className="text-sm text-slate-600">New moves are paused.</p>}
    {checking && <p className="text-sm text-slate-600">Finish or pause your slot check before starting a move.</p>}
    {data?.enabled && !checking && !ongoing && <section aria-label="Suggested moves" className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-900">Suggested move</h2>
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
      {online && !error && hasSuggestions && data.routes.length === 0 && <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
        <p>{data.dismissedAll ? 'Today’s suggestions are hidden.' : 'No suitable moves right now.'}</p>
        <Link className={packingSecondary} to="/packing/check-slots">Check slots</Link>
      </div>}
      {route && <article key={route.source.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h3 className="flex items-center justify-center gap-4 text-2xl font-bold text-slate-900">
            <span className="rounded-xl bg-slate-100 px-5 py-3">{shortSlot(route.source.label)}</span>
            <span className="text-indigo-600">→</span>
            <span className="rounded-xl bg-indigo-50 px-5 py-3 text-indigo-800">{shortSlot(route.steps[0].destination.label)}</span>
          </h3>
          <p className="mt-3 text-center text-sm font-medium text-slate-600">{benefit(route)}</p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <button type="button" className={workerPrimary + ' flex-1'} onClick={() => choose(route)} disabled={!editable}>Review move</button>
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
      </article>}
      {routes.length > 1 && <button type="button" className={packingSecondary + ' w-full'} disabled={menuBusy}
        onClick={() => { setSelected(routes[(index + 1) % routes.length].token); setWarning(''); }}>Choose another</button>}
    </section>}
    {data && <MakeSpaceHistory />}
    {review && <PackingDialog title={shortSlot(review.source.label) + ' → ' + shortSlot(review.steps[0].destination.label)} onClose={() => { setReview(null); setWarning(''); }} busy={startState.isLoading}
      footer={<button className={workerPrimary + ' w-full'} disabled={!editable || changedRoute || startState.isLoading} onClick={startMove}>{startState.isLoading ? 'Starting…' : 'Check slots'}</button>}>
      <div className="space-y-3">
        <MoveSteps source={review.source.label} destination={review.steps[0].destination.label} active={0} />
        <MoveItems preview items={review.steps[0].items} />
        <p className="rounded-lg bg-indigo-50 p-3 text-sm text-indigo-900">
          Wait for “Move now” before moving rolls.
        </p>
        {warning && <div className="space-y-2 rounded-lg bg-amber-50 p-3"><p role="alert">{warning}</p>{changedRoute &&
          <button type="button" className={packingSecondary} onClick={refreshAfterConflict}>Refresh suggestions</button>}</div>}
      </div>
    </PackingDialog>}
  </div>;
}
