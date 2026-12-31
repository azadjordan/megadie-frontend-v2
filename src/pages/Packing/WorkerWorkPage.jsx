import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';
import { Link, createSearchParams, useLocation, useSearchParams } from 'react-router-dom';
import WorkNavigation, { ResumeWork } from '../../components/packing/WorkNavigation';
import { useGetActiveWorkerWorkQuery } from '../../features/packing/workApiSlice';
import { useGetMakeSpaceOverviewQuery } from '../../features/packing/makeSpaceApiSlice';
import { packingSecondary, subscribePackingNetwork } from '../../utils/packing';
import ActiveWorkCard from '../../components/packing/ActiveWorkCard';
import RecentWork from '../../components/packing/RecentWork';
import RecentInventory from '../../components/packing/RecentInventory';
import StockReturnHistory from '../../components/packing/StockReturnHistory';
import MakeSpaceSuggestionsPage from './MakeSpaceSuggestionsPage';
import CheckSlotsPage from './CheckSlotsPage';

const resumeAfterMs = 10 * 60 * 1000;

export default function WorkerWorkPage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const userId = useSelector(state => state.auth.userInfo?._id);
  const canCheckSlots = useSelector(state => Boolean(state.auth.userInfo?.isWorker));
  const path = location.pathname.replace(/\/$/, '');
  const makeSpace = path === '/packing/make-space';
  const checkSlots = path === '/packing/check-slots';
  const inventoryRecent = path === '/packing/inventory/recent';
  const orders = !makeSpace && !checkSlots && !inventoryRecent;
  const recent = orders && params.get('tab') === 'recent';
  const active = orders && !recent;
  const pages = Object.fromEntries(['todoPage', 'waitingPage'].filter(key => /^[1-9]\d{0,4}$/.test(params.get(key) || '')).map(key => [key, params.get(key)]));
  const query = useGetActiveWorkerWorkQuery(pages, { pollingInterval: active ? 15000 : 30000, skipPollingIfUnfocused: true, refetchOnReconnect: true, refetchOnFocus: true, refetchOnMountOrArgChange: true });
  const { refetch } = query;
  const denied = [401, 403, 404].includes(query.error?.status);
  const groups = !denied && query.currentData?.groups;
  const canMakeSpace = !denied && query.data?.makeSpaceAvailable;
  const inventoryTo = query.isLoading ? null : canMakeSpace ? '/packing/make-space' : '/packing/check-slots';
  const overview = useGetMakeSpaceOverviewQuery(undefined, { skip: !makeSpace || !canMakeSpace, pollingInterval: 60000,
    skipPollingIfUnfocused: true, refetchOnFocus: true, refetchOnReconnect: true, refetchOnMountOrArgChange: true });
  const resume = !denied && query.currentData?.inventoryResume;
  const checking = resume?.inspection?.state === 'checking';
  const moving = resume?.move?.state === 'active';
  const online = useSyncExternalStore(subscribePackingNetwork, () => navigator.onLine, () => true);
  const todoCount = online && query.isSuccess ? query.data?.groups.todo.pagination.total ?? 0 : 0;
  const returnTo = '/packing' + (params.toString() ? '?' + params.toString() : '');
  const scrollKey = 'worker-work-scroll:' + userId + ':' + location.search;
  const restored = useRef(false);
  const activeTab = useRef(null);

  useEffect(() => {
    if (!recent) return;
    let hiddenAt = null;
    let pendingResume = null;
    const cancelResume = () => { pendingResume = null; };

    async function onVisibilityChange() {
      const now = Date.now();
      if (document.visibilityState === 'hidden') {
        hiddenAt = now;
        cancelResume();
        return;
      }
      const tookBreak = hiddenAt !== null && now - hiddenAt >= resumeAfterMs;
      hiddenAt = null;
      if (!tookBreak || !navigator.onLine) return;

      const attempt = Symbol();
      pendingResume = attempt;
      let result = await refetch();
      if (pendingResume !== attempt) return;
      // A request already in flight can be shared by RTK Query. Check again if it began before the return.
      if (result.startedTimeStamp < now) result = await refetch();
      if (pendingResume === attempt && navigator.onLine && !result.error && result.data?.groups.todo.pagination.total > 0) {
        setParams({}, { replace: true });
        activeTab.current?.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      }
    }

    const interactionEvents = ['pointerdown', 'keydown', 'wheel', 'click'];
    document.addEventListener('visibilitychange', onVisibilityChange);
    for (const event of interactionEvents) document.addEventListener(event, cancelResume, { capture: true, passive: true });
    return () => {
      cancelResume();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      for (const event of interactionEvents) document.removeEventListener(event, cancelResume, true);
    };
  }, [recent, refetch, setParams]);

  useEffect(() => {
    if (!orders || !groups || restored.current) return;
    restored.current = true;
    if (!location.state?.restoreWorkScroll) return;
    const frame = requestAnimationFrame(() => window.scrollTo(0, Number(sessionStorage.getItem(scrollKey)) || 0));
    return () => cancelAnimationFrame(frame);
  }, [orders, groups, location.state, scrollKey]);
  const rememberScroll = () => sessionStorage.setItem(scrollKey, String(window.scrollY));
  function changePage(key, page) {
    const next = new URLSearchParams(params); next.delete('tab'); next.set(key + 'Page', String(page)); setParams(next);
  }
  const activeSearch = createSearchParams(pages).toString();
  function queue(key, title) {
    const { data, pagination } = groups[key];
    return <section aria-label={title} className="space-y-3">
      <h2 className="sr-only">{title} {pagination.total}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {data.map((card, index) => <ActiveWorkCard key={card.returnId || card.orderId} card={card}
          primary={key === 'todo' && index === 0 && !moving} refresh={query.refetch}
          returnTo={returnTo} onNavigate={rememberScroll} />)}
      </div>
      {(pagination.page > 1 || pagination.hasNext) && <nav aria-label={title + ' pages'} className="flex items-center justify-between gap-3">
        <button type="button" className={packingSecondary} disabled={query.isFetching || pagination.page === 1}
          onClick={() => changePage(key, pagination.page - 1)}>Previous</button>
        <span className="text-sm text-slate-500">Page {pagination.page}</span>
        <button type="button" className={packingSecondary} disabled={query.isFetching || !pagination.hasNext}
          onClick={() => changePage(key, pagination.page + 1)}>Next</button>
      </nav>}
    </section>;
  }
  const hasWork = groups?.todo.pagination.total > 0;
  const waiting = groups?.waiting.pagination.total || 0;
  return <div className="space-y-4">
    <h1 className="sr-only">My work</h1>
    <WorkNavigation {...{ active, recent, checkSlots, makeSpace, inventoryRecent, canCheckSlots, canMakeSpace, inventoryTo, activeTab, todoCount }}
      activeTo={'/packing' + (activeSearch ? '?' + activeSearch : '')}
      recentTo={'/packing?' + createSearchParams({ ...pages, tab: 'recent' })}
      refresh={query.refetch} busy={query.isFetching || !online} />
    <ResumeWork resume={resume} checkSlots={checkSlots} makeSpace={makeSpace} />
    {inventoryRecent ? query.isLoading ? <p role="status">Loading inventory history…</p> :
      canCheckSlots && !denied ? <RecentInventory canMakeSpace={canMakeSpace} /> : <p role="alert">Worker access required.</p> :
      makeSpace ? canMakeSpace ? <MakeSpaceSuggestionsPage overview={overview} checking={checking} online={online} /> :
      <p role="status" className="text-sm text-slate-600">{query.isLoading ? 'Loading Organize Stock…' : 'Organize Stock is unavailable.'}</p> :
      checkSlots ? canCheckSlots ? <CheckSlotsPage moving={moving} online={online} /> : <p className="text-sm text-slate-600">Worker access required.</p> :
      recent ? <><RecentWork /><StockReturnHistory /></> : <>
      {!online && <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Offline. Your last loaded orders are shown. Reconnect before recording progress.</p>}
      {query.isError && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{denied ? 'Your worker access changed. Check with an admin.' : groups ? 'Could not refresh. Your last loaded orders are shown.' : 'Could not load active orders. Try Refresh.'}</p>}
      {!groups ? !query.isError && <p role="status" className="text-sm text-slate-500">Loading active orders…</p> : <>
        {hasWork ? queue('todo', 'Needs your action') : !query.isError && online && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center">
          <h2 className="font-semibold">No orders need your action right now.</h2>
          {canCheckSlots && !resume && <Link className={packingSecondary} to={inventoryTo}>Go to inventory</Link>}
        </section>}
        {waiting > 0 && <details key={hasWork ? 'folded' : 'only'} open={!hasWork || Boolean(pages.waitingPage || location.state?.waiting)}
          className="rounded-2xl border border-slate-200 bg-white px-4 open:pb-4">
          <summary className="cursor-pointer py-4 text-sm font-semibold text-slate-600">Waiting ({waiting})</summary>
          {queue('waiting', 'Waiting')}
        </details>}
      </>}
    </>}
  </div>;
}
