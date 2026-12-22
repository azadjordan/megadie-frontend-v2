import { useEffect, useId, useRef, useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';
import { Link, createSearchParams, useLocation, useSearchParams } from 'react-router-dom';
import { FiList, FiClock, FiRefreshCw } from 'react-icons/fi';
import { useGetActiveWorkerWorkQuery } from '../../features/packing/workApiSlice';
import { useGetMakeSpaceOverviewQuery } from '../../features/packing/makeSpaceApiSlice';
import { packingSecondary, subscribePackingNetwork } from '../../utils/packing';
import ActiveWorkCard from '../../components/packing/ActiveWorkCard';
import RecentWork from '../../components/packing/RecentWork';
import StockReturnHistory from '../../components/packing/StockReturnHistory';
import MakeSpaceSuggestionsPage from './MakeSpaceSuggestionsPage';
import CheckSlotsPage from './CheckSlotsPage';

const sections = [{ key: 'todo', title: 'Needs your action', empty: 'No orders need your action right now.', Icon: FiList }, { key: 'waiting', title: 'Waiting', empty: 'No orders are waiting.', Icon: FiClock }];
const resumeAfterMs = 10 * 60 * 1000;

export default function WorkerWorkPage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const userId = useSelector(state => state.auth.userInfo?._id);
  const canCheckSlots = useSelector(state => Boolean(state.auth.userInfo?.isWorker));
  const makeSpace = location.pathname.replace(/\/$/, '') === '/packing/make-space';
  const checkSlots = location.pathname.replace(/\/$/, '') === '/packing/check-slots';
  const recent = !makeSpace && !checkSlots && params.get('tab') === 'recent';
  const active = !makeSpace && !checkSlots && !recent;
  const pages = Object.fromEntries(['todoPage', 'waitingPage'].filter(key => /^[1-9]\d{0,4}$/.test(params.get(key) || '')).map(key => [key, params.get(key)]));
  const query = useGetActiveWorkerWorkQuery(pages, { pollingInterval: active ? 15000 : 30000, skipPollingIfUnfocused: true, refetchOnReconnect: true, refetchOnFocus: true, refetchOnMountOrArgChange: true });
  const { refetch } = query;
  const denied = [401, 403, 404].includes(query.error?.status);
  const groups = !denied && query.currentData?.groups;
  const canMakeSpace = !denied && query.data?.makeSpaceAvailable;
  const overview = useGetMakeSpaceOverviewQuery(undefined, { skip: !canMakeSpace, pollingInterval: 60000,
    skipPollingIfUnfocused: true, refetchOnFocus: true, refetchOnReconnect: true, refetchOnMountOrArgChange: true });
  const ongoing = ['active', 'paused'].includes(overview.currentData?.active?.state);
  const online = useSyncExternalStore(subscribePackingNetwork, () => navigator.onLine, () => true);
  const todoCount = online && query.isSuccess ? query.data?.groups.todo.pagination.total ?? 0 : 0;
  const suggestionCount = online && !overview.isError ? overview.currentData?.routes?.length ?? 0 : 0;
  const inventory = online && !overview.isError && canMakeSpace ? overview.currentData : null;
  const checks = inventory?.inspections;
  const moves = inventory?.progress;
  const checkProgress = checks && (checks.completed >= checks.target ? 'Completed' : checks.completed + ' / ' + checks.target + ' checked');
  const moveProgress = ongoing ? 'Move in progress' : moves && (moves.target === 0 ? 'Optional today' :
    moves.completed >= moves.target ? 'Completed' :
    !suggestionCount ? (inventory.dismissedAll ? 'Suggestions hidden' : 'No moves available') :
    moves.completed + ' / ' + moves.target + (moves.target === 1 ? ' move' : ' moves'));
  const tabDescription = useId();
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
    if (!groups || restored.current) return;
    restored.current = true;
    if (!location.state?.restoreWorkScroll) return;
    const frame = requestAnimationFrame(() => window.scrollTo(0, Number(sessionStorage.getItem(scrollKey)) || 0));
    return () => cancelAnimationFrame(frame);
  }, [groups, location.state, scrollKey]);
  const rememberScroll = () => sessionStorage.setItem(scrollKey, String(window.scrollY));
  function changePage(key, page) {
    const next = new URLSearchParams(params); next.delete('tab'); next.set(key + 'Page', String(page)); setParams(next);
  }
  const activeSearch = createSearchParams(pages).toString();
  const tabs = [
    { key: 'active', label: 'Active orders', to: '/packing' + (activeSearch ? '?' + activeSearch : ''), selected: active,
      badge: todoCount || null, description: todoCount > 0 ? todoCount + (todoCount === 1 ? ' order needs' : ' orders need') + ' your action' : '' },
    ...(canMakeSpace || makeSpace ? [{ key: 'make-space', label: 'Organize Stock', to: '/packing/make-space', selected: makeSpace,
      progress: moveProgress }] : []),
    ...(canCheckSlots ? [{ key: 'check-slots', label: 'Check Slots', progress: checkProgress, to: '/packing/check-slots', selected: checkSlots }] : []),
    { key: 'recent', label: 'Recent orders', to: '/packing?' + createSearchParams({ ...pages, tab: 'recent' }), selected: recent },
  ];
  return <div className="space-y-6">
    <header className="flex items-start justify-between gap-3"><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">My work</h1>{active && <button type="button" onClick={query.refetch} disabled={query.isFetching || !online} aria-label="Refresh active orders" className={packingSecondary}><FiRefreshCw aria-hidden="true" className={query.isFetching ? 'animate-spin' : ''} /><span className="hidden sm:inline">Refresh</span></button>}</header>
    <nav aria-label="My work sections" className="grid gap-4 sm:grid-cols-2">
      {[['Orders', ['active', 'recent']], ['Inventory', ['check-slots', 'make-space']]].map(([group, keys]) =>
        tabs.some(tab => keys.includes(tab.key)) && <div key={group} role="group" aria-label={group}>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{group}</p>
        <div className="flex rounded-xl border border-slate-200 bg-white p-1">
      {keys.map(tabKey => tabs.find(tab => tab.key === tabKey)).filter(Boolean).map(({ key, label, to, selected, badge, description, progress }) => <Link key={key} to={to} aria-label={label}
        ref={key === 'active' ? activeTab : undefined} aria-current={selected ? 'page' : undefined}
        aria-describedby={description || progress ? tabDescription + key : undefined}
        className={'inline-flex min-h-11 min-w-0 flex-1 flex-wrap items-center justify-center gap-1 rounded-lg px-1 text-center text-sm font-semibold ' + (selected ? 'bg-indigo-700 text-white' : 'text-slate-600 hover:bg-slate-100')}>
        <span>{label}</span>
        {badge && <span aria-hidden="true" className={'rounded-md px-1.5 py-0.5 text-xs tabular-nums ' + (key === 'active' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-700')}>{badge}</span>}
        {progress && <span className="basis-full text-xs font-medium tabular-nums">
          {progress === 'Completed' && <span aria-hidden="true" className={selected ? 'text-emerald-200' : 'text-emerald-700'}>✓ </span>}
          {progress}
        </span>}
      </Link>)}
        </div>
      </div>)}
    </nav>
    {tabs.filter(tab => tab.description || tab.progress).map(({ key, description, progress }) => <span key={key} id={tabDescription + key} className="sr-only">{[description, progress].filter(Boolean).join('. ')}</span>)}
    {canMakeSpace && !makeSpace && (!online || overview.isError) && <p role="status" className="text-sm text-amber-800">Inventory progress unavailable. Refresh when connected.</p>}
    {makeSpace ? canMakeSpace ? <MakeSpaceSuggestionsPage overview={overview} online={online} /> :
      <p role="status" className="text-sm text-slate-600">{query.isLoading ? 'Loading Organize Stock…' : 'Organize Stock is unavailable.'}</p> :
      checkSlots ? canCheckSlots ? <CheckSlotsPage online={online} /> : <p className="text-sm text-slate-600">Worker access required.</p> :
      recent ? <><RecentWork /><StockReturnHistory /></> : <>
      {!online && <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Offline. Your last loaded orders are shown. Reconnect before recording progress.</p>}
      {query.isError && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{denied ? 'Your worker access changed. Check with an admin.' : groups ? 'Could not refresh. Your last loaded orders are shown.' : 'Could not load active orders. Try Refresh.'}</p>}
      {!groups ? !query.isError && <p role="status" className="text-sm text-slate-500">Loading active orders…</p> : sections.map(section => {
        const { key, title, empty } = section;
        const Icon = section.Icon;
        const group = groups[key];
        return <section key={key} aria-label={title} className="space-y-3"><h2 className="flex items-center gap-2 text-lg font-semibold"><Icon aria-hidden="true" className="h-5 w-5 text-slate-500" />{title}<span className="rounded-md bg-slate-200/60 px-2 py-0.5 text-xs tabular-nums text-slate-600">{group.pagination.total}</span></h2>
          {!group.pagination.total ? <p className="text-sm text-slate-500">{empty}</p> : <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">{group.data.map(card => <ActiveWorkCard key={card.orderId} card={card} refresh={query.refetch} returnTo={returnTo} onNavigate={rememberScroll} />)}</div>}
          {(group.pagination.page > 1 || group.pagination.hasNext) && <nav aria-label={title + ' pages'} className="flex items-center justify-between gap-3"><button type="button" className={packingSecondary} disabled={query.isFetching || group.pagination.page === 1} onClick={() => changePage(key, group.pagination.page - 1)}>Previous</button><span className="text-sm text-slate-500">Page {group.pagination.page}</span><button type="button" className={packingSecondary} disabled={query.isFetching || !group.pagination.hasNext} onClick={() => changePage(key, group.pagination.page + 1)}>Next</button></nav>}
        </section>;
      })}
    </>}
  </div>;
}
