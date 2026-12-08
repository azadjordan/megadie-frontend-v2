import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGetRecentStockReturnsQuery } from '../../features/packing/stockReturnApiSlice';
import { packingSecondary } from '../../utils/packing';

export default function StockReturnHistory({ admin = false }) {
  const [page, setPage] = useState(1);
  const query = useGetRecentStockReturnsQuery({ page, all: admin }, { refetchOnMountOrArgChange: true });
  const data = query.currentData;
  return <section className="space-y-3" aria-label="Completed returns">
    <h2 className="text-lg font-semibold">Completed returns</h2>
    {query.isError && <p role="alert" className="text-sm">Could not load return history. <button className="underline" onClick={query.refetch}>Retry</button></p>}
    {query.isLoading && <p role="status" className="text-sm">Loading return history…</p>}
    {data?.data.length === 0 && <p className="text-sm text-slate-600">No completed returns yet.</p>}
    <ul className="divide-y divide-slate-200">{data?.data.map(returned => <li key={returned.id} className="py-2">
      <Link to={(admin ? '/admin' : '/packing') + '/returns/' + returned.id}
        className="inline-flex min-h-11 items-center font-semibold text-indigo-800 underline">{returned.carton || returned.orderNumber}</Link>
      <p className="text-sm text-slate-600">{returned.total} return lines · {new Date(returned.completedAt).toLocaleDateString('en-AE', { timeZone: 'Asia/Dubai' })}</p>
    </li>)}</ul>
    {data?.pagination.pages > 1 && <nav aria-label="Return history pages" className="flex flex-wrap gap-2">
      <button className={packingSecondary} disabled={query.isFetching || data.pagination.page <= 1} onClick={() => setPage(data.pagination.page - 1)}>Previous</button>
      <button className={packingSecondary} disabled={query.isFetching || data.pagination.page >= data.pagination.pages} onClick={() => setPage(data.pagination.page + 1)}>Next</button>
    </nav>}
  </section>;
}
