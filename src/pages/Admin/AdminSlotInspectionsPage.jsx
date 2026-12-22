import { useState } from 'react';
import AdminInventoryTabs from '../../components/admin/AdminInventoryTabs';
import PackingDialog from '../../components/packing/PackingDialog';
import { useGetAdminInspectionsQuery, useGetAdminInspectionHistoryQuery } from '../../features/packing/slotInspectionApiSlice';
import { packingSecondary } from '../../utils/packing';
import { moveError } from '../../utils/makeSpace';

const dateFormat = new Intl.DateTimeFormat(undefined, { timeZone: 'Asia/Dubai', dateStyle: 'medium', timeStyle: 'short' });
const date = value => value ? dateFormat.format(new Date(value)) : 'Never checked';
function status(row) {
  if (row.pending?.state === 'checking') return 'Checking';
  if (row.pending?.state === 'pending') return row.pending.needsIdentification ? 'Needs follow-up' : 'Paused';
  if (!row.checkedAt) return 'Never checked';
  return row.correctionCount ? 'Corrected' : 'Matched';
}

function changedItems(inspection) {
  const oldItems = new Map(inspection.expected.map(item => [item.productId, item]));
  const actual = new Map(inspection.actual.map(item => [item.productId, item]));
  return [...new Set([...oldItems.keys(), ...actual.keys()])].map(key => {
    const previous = oldItems.get(key)?.quantity || 0;
    const next = actual.get(key)?.quantity || 0;
    return { ...(actual.get(key) || oldItems.get(key)), previous, next };
  }).filter(item => item.previous !== item.next);
}

function InspectionHistory({ slot, onClose }) {
  const [page, setPage] = useState(1);
  const query = useGetAdminInspectionHistoryQuery({ id: slot.id, page }, { refetchOnMountOrArgChange: true });
  return <PackingDialog title={slot.label + ' inspections'} onClose={onClose} wide>
    <div className="space-y-4">
      {slot.pending && <p className="rounded-xl bg-amber-50 p-3 text-sm">{status(slot)} · {slot.pending.workerName}</p>}
      {query.isError && <p role="alert">{moveError(query.error)} <button className="underline" onClick={query.refetch}>Retry</button></p>}
      {query.isFetching && <p role="status" className="text-sm text-slate-500">Loading inspections…</p>}
      {query.currentData?.rows.length === 0 && <p className="text-sm text-slate-500">No completed inspections yet.</p>}
      {query.currentData?.rows.map(inspection => {
        const changes = changedItems(inspection);
        return <section key={inspection.id} className="space-y-3 rounded-xl border border-slate-200 p-3">
          <div className="flex flex-wrap justify-between gap-2"><div>
            <p className="font-semibold">{date(inspection.completedAt)}</p><p className="text-sm text-slate-500">{inspection.workerName}</p>
          </div><span className="text-sm font-medium text-emerald-700">{changes.length ? changes.length + ' corrections' : 'Contents matched'}</span></div>
          {changes.map(item => <div key={item.productId} className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
            <div className="min-w-0"><p className="break-words text-sm font-medium">{item.name}</p><p className="break-words text-xs text-slate-500">{item.sku}</p></div>
            <strong className="shrink-0 tabular-nums">{item.previous} → {item.next}</strong>
          </div>)}
          <details className="text-sm"><summary className="font-medium text-slate-600">Verified contents</summary>
            {inspection.actual.map(item => <div key={item.productId} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 break-words">{item.name}</span><strong className="shrink-0 tabular-nums">{item.quantity}</strong>
            </div>)}
            {!inspection.actual.length && <p className="py-2 text-slate-500">Empty slot</p>}
          </details>
        </section>;
      })}
      {(page > 1 || query.currentData?.hasNext) && <div className="flex justify-between gap-3">
        <button className={packingSecondary} disabled={query.isFetching || page === 1} onClick={() => setPage(current => current - 1)}>Previous</button>
        <button className={packingSecondary} disabled={query.isFetching || !query.currentData?.hasNext} onClick={() => setPage(current => current + 1)}>Next</button>
      </div>}
    </div>
  </PackingDialog>;
}

export default function AdminSlotInspectionsPage() {
  const query = useGetAdminInspectionsQuery(undefined, { refetchOnFocus: true, refetchOnReconnect: true });
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const data = query.currentData;
  const rows = (data?.rows || []).filter(row => row.label.toLowerCase().includes(search.trim().toLowerCase()) &&
    (filter === 'all' || status(row) === filter));
  const visiblePage = Math.min(page, Math.max(1, Math.ceil(rows.length / 25)));
  const selectedSlot = data?.rows.find(row => row.id === selected);
  return <div className="space-y-4">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-semibold tracking-tight text-slate-900">Check Slots</h1>
        <p className="text-sm text-slate-500">Physical inventory inspections and corrections.</p></div>
      <button className={packingSecondary} disabled={query.isFetching} onClick={query.refetch}>Refresh</button>
    </header>
    <div className="grid grid-cols-3 gap-2 sm:gap-4">
      {[['Checked today', data?.todayCount], ['Awaiting follow-up', data?.pendingCount], ['Never checked', data?.neverChecked]].map(([label, value]) =>
        <div key={label} className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
          <p className="text-xs font-medium text-slate-600 sm:text-sm">{label}</p>
          <p className="mt-1 text-xl font-bold tabular-nums sm:text-2xl">{value ?? '—'}</p>
        </div>)}
    </div>
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
      <AdminInventoryTabs />
      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <label className="text-sm font-medium text-slate-600">Search slot
          <input value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}
            placeholder="Slot name" className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3" />
        </label>
        <label className="text-sm font-medium text-slate-600">Status
          <select value={filter} onChange={event => { setFilter(event.target.value); setPage(1); }}
            className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3">
            <option value="all">All slots</option>
            {['Matched', 'Corrected', 'Never checked', 'Checking', 'Needs follow-up', 'Paused'].map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
      </div>
    </section>
    {query.isError && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm">{moveError(query.error)}</p>}
    {query.isLoading && <p role="status" className="text-sm text-slate-500">Loading slot inspections…</p>}
    {data && <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <table className="w-full min-w-[620px] text-left text-sm">
        <thead className="bg-slate-50 text-slate-600"><tr>
          {['Slot', 'Last checked', 'Checked by', 'Result', ''].map((heading, index) => <th key={index} className="px-4 py-3">{heading}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-slate-100">
          {rows.slice((visiblePage - 1) * 25, visiblePage * 25).map(row => <tr key={row.id}>
            <td className="px-4 py-3 font-semibold">{row.label}</td><td className="px-4 py-3">{date(row.checkedAt)}</td>
            <td className="px-4 py-3">{row.workerName || '—'}</td>
            <td className="px-4 py-3"><span className={row.pending ? 'text-amber-800' : row.checkedAt ? 'text-emerald-700' : 'text-slate-500'}>{status(row)}</span>
              {row.pending && <p className="text-xs text-slate-500">{row.pending.workerName}</p>}</td>
            <td className="px-4 py-3 text-right"><button className={packingSecondary} onClick={() => setSelected(row.id)}>View</button></td>
          </tr>)}
        </tbody>
      </table>
      {!rows.length && <p className="p-4 text-sm text-slate-600">No matching slots.</p>}
      {rows.length > 25 && <div className="flex items-center justify-between gap-2 border-t border-slate-200 p-3">
        <button className={packingSecondary} disabled={visiblePage === 1} onClick={() => setPage(visiblePage - 1)}>Previous</button>
        <span className="text-sm text-slate-600">Page {visiblePage} of {Math.ceil(rows.length / 25)}</span>
        <button className={packingSecondary} disabled={visiblePage * 25 >= rows.length} onClick={() => setPage(visiblePage + 1)}>Next</button>
      </div>}
    </section>}
    {selectedSlot && <InspectionHistory key={selectedSlot.id} slot={selectedSlot} onClose={() => setSelected(null)} />}
  </div>;
}
