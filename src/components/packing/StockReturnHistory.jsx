import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useGetRecentStockReturnsQuery } from '../../features/packing/stockReturnApiSlice';
import { packingSecondary } from '../../utils/packing';
import useWorkClock from '../../hooks/useWorkClock';

export default function StockReturnHistory({ admin = false }) {
  const [page, setPage] = useState(1);
  const query = useGetRecentStockReturnsQuery({ page, all: admin }, {
    refetchOnMountOrArgChange: true,
    refetchOnFocus: !admin,
    refetchOnReconnect: !admin,
    pollingInterval: admin ? 0 : 30000,
    skipPollingIfUnfocused: true,
  });
  const data = query.currentData;
  const { refetch } = query;
  const now = useWorkClock(admin ? undefined : data?.refreshAt);
  const stale = !admin && data?.refreshAt && now >= +new Date(data.refreshAt);
  useEffect(() => { if (stale) refetch(); }, [stale, refetch]);

  if (!admin) {
    const denied = [401, 403, 404].includes(query.error?.status);
    const count = !denied && !stale && Number.isInteger(data?.completedCount) ? data.completedCount : null;
    return <section className="rounded-2xl border border-slate-200 bg-white p-4" aria-label="Completed returns">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Completed returns</h2>
          <p className="mt-1 text-xs text-slate-500">Today and the previous two days</p>
        </div>
        <strong className="text-2xl font-semibold tabular-nums text-slate-900" aria-label="Recent completed return count">{count ?? '—'}</strong>
      </div>
      {query.isError && <p role="alert" className="mt-2 text-xs text-slate-600">Could not refresh completed returns. <button type="button" className="underline" onClick={refetch}>Retry</button></p>}
      {stale && <p role="status" className="mt-2 text-xs text-slate-600">Refreshing the recent count.</p>}
    </section>;
  }
  return <section className="space-y-3" aria-label="Completed returns">
    <h2 className="text-lg font-semibold">Completed returns</h2>
    {query.isError && <p role="alert" className="text-sm">Could not load return history. <button className="underline" onClick={query.refetch}>Retry</button></p>}
    {query.isLoading && <p role="status" className="text-sm">Loading return history…</p>}
    {data?.data.length === 0 && <p className="text-sm text-slate-600">No completed returns yet.</p>}
    <ul className="divide-y divide-slate-200">{data?.data.map(returned => <li key={returned.id} className="py-2">
      <Link to={'/admin/returns/' + returned.id}
        className="inline-flex min-h-11 items-center font-semibold text-indigo-800 underline">{returned.carton || returned.orderNumber}</Link>
      <p className="text-sm text-slate-600">{returned.total} return lines · {new Date(returned.completedAt).toLocaleDateString('en-AE', { timeZone: 'Asia/Dubai' })}</p>
    </li>)}</ul>
    {data?.pagination.pages > 1 && <nav aria-label="Return history pages" className="flex flex-wrap gap-2">
      <button className={packingSecondary} disabled={query.isFetching || data.pagination.page <= 1} onClick={() => setPage(data.pagination.page - 1)}>Previous</button>
      <button className={packingSecondary} disabled={query.isFetching || data.pagination.page >= data.pagination.pages} onClick={() => setPage(data.pagination.page + 1)}>Next</button>
    </nav>}
  </section>;
}
