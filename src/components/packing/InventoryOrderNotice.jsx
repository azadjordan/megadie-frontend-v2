import { useGetActiveWorkerWorkQuery } from '../../features/packing/workApiSlice';

// Inform only. Never navigate away from an unfinished count or placement.
export default function InventoryOrderNotice() {
  const query = useGetActiveWorkerWorkQuery({}, {
    pollingInterval: 30000, skipPollingIfUnfocused: true, refetchOnFocus: true, refetchOnReconnect: true,
  });
  const count = query.currentData?.groups.todo.pagination.total;
  if (!count || query.isError) return null;
  return <span role="status" className="peer orders whitespace-nowrap rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold tabular-nums text-slate-700">
    <span className="max-sm:sr-only">Active </span>Orders ({count})
  </span>;
}
