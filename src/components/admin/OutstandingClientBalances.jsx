import { useState } from "react";
import { FiRefreshCw, FiSearch } from "react-icons/fi";
import { Link } from "react-router-dom";

const count = new Intl.NumberFormat();
const dueDateFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dubai",
});
const timeFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Dubai",
});
const rowLayout = "grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_6rem_minmax(0,1fr)_5.5rem] lg:items-center lg:gap-x-3";

function overdueAge(date, asOf) {
  const days = Math.floor((Date.parse(asOf) - Date.parse(date)) / 86400000);
  return days < 1 ? "Less than 1 day" : `${days} day${days === 1 ? "" : "s"}`;
}

function SummaryCard({ label, value, detail, overdue = false, className = "" }) {
  return (
    <div className={`min-w-0 rounded-2xl bg-white p-3 ring-1 ring-slate-200 sm:p-4 ${className}`}>
      <h3 className="text-xs font-medium text-slate-600 sm:text-sm">{label}</h3>
      <div className={`mt-1 break-words text-base font-semibold tabular-nums sm:mt-2 sm:text-xl ${overdue ? "text-rose-700" : "text-slate-900"}`}>
        {value}
      </div>
      {detail && <div className="mt-1 text-xs text-slate-500">{detail}</div>}
    </div>
  );
}

export default function OutstandingClientBalances({
  overview,
  isFetching,
  isError,
  errorMessage,
  onRefresh,
  money,
}) {
  const [search, setSearch] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sort, setSort] = useState("outstanding");

  const searchText = search.trim().toLowerCase();
  const rows = (overview?.rows || []).filter((row) => {
    const label = [row.customer?.name, row.customer?.email, row.customer?.phoneNumber, row.userId]
      .filter(Boolean).join(" ").toLowerCase();
    return (!overdueOnly || row.overdueTotalMinor > 0) && label.includes(searchText);
  });
  rows.sort((a, b) => {
    if (sort === "overdue" && a.overdueTotalMinor !== b.overdueTotalMinor) {
      return b.overdueTotalMinor - a.overdueTotalMinor;
    }
    if (sort === "oldest") {
      const aDate = a.oldestOverdueDate ? Date.parse(a.oldestOverdueDate) : Infinity;
      const bDate = b.oldestOverdueDate ? Date.parse(b.oldestOverdueDate) : Infinity;
      if (aDate !== bDate) return aDate - bDate;
    }
    return b.unpaidTotalMinor - a.unpaidTotalMinor;
  });

  const placeholder = isError ? "Unavailable" : "…";
  const totalRows = overview?.rows.length || 0;
  const updatedLabel = overview?.asOf ? timeFormat.format(new Date(overview.asOf)) : "";

  return (
    <section aria-labelledby="outstanding-clients-title" className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <SummaryCard label="Total outstanding" value={overview ? money(overview.unpaidTotalMinor) : placeholder}
          detail={overview && `${count.format(overview.unpaidCount)} unpaid invoices`} />
        <SummaryCard label="Total overdue" value={overview ? money(overview.overdueTotalMinor) : placeholder}
          detail={overview && `${count.format(overview.overdueCount)} overdue invoices`} overdue />
        <SummaryCard label="Clients owing" value={overview ? count.format(overview.clientCount) : placeholder}
          className="col-span-2 flex flex-wrap items-center justify-between gap-x-3 sm:col-span-1 sm:block"
          detail={overview?.otherAccountCount > 0 && `Plus ${count.format(overview.otherAccountCount)} other account${overview.otherAccountCount === 1 ? "" : "s"}`} />
      </div>

      <div className="min-w-0 rounded-2xl bg-white ring-1 ring-slate-200">
        <div className="flex flex-wrap items-start justify-between gap-3 p-4">
          <div>
            <h2 id="outstanding-clients-title" className="font-semibold text-slate-900">Outstanding client balances</h2>
            <p className="mt-1 text-xs text-slate-500">Review clients with unpaid invoices and follow up on overdue payments.</p>
          </div>
          <button type="button" onClick={onRefresh} disabled={isFetching}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <FiRefreshCw aria-hidden="true" className={isFetching ? "animate-spin" : ""} />
            Refresh balances
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-slate-200 px-4 py-3 min-[360px]:grid-cols-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="min-w-0 min-[360px]:col-span-2 sm:col-span-1">
            <label htmlFor="outstanding-client-search" className="mb-1 block text-xs font-medium text-slate-600">Search clients</label>
            <div className="relative">
              <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input id="outstanding-client-search" value={search} onChange={(event) => setSearch(event.target.value)}
                placeholder="Name, email or phone" className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900" />
            </div>
          </div>
          <div className="min-w-0">
            <label htmlFor="outstanding-client-filter" className="mb-1 block text-xs font-medium text-slate-600">Balances</label>
            <select id="outstanding-client-filter" value={overdueOnly ? "overdue" : "all"} onChange={(event) => setOverdueOnly(event.target.value === "overdue")}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900">
              <option value="all">All outstanding</option>
              <option value="overdue">Overdue only</option>
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="outstanding-client-sort" className="mb-1 block text-xs font-medium text-slate-600">Sort by</label>
            <select id="outstanding-client-sort" value={sort} onChange={(event) => setSort(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900">
              <option value="outstanding">Highest balance</option>
              <option value="overdue">Highest overdue</option>
              <option value="oldest">Oldest overdue</option>
            </select>
          </div>
        </div>

        {isError && (
          <div role="alert" className="border-t border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {overview ? "Could not refresh balances. Showing the last successful update. " : "Could not load outstanding balances. "}
            {errorMessage}
          </div>
        )}
        {overview && (
          <div className="flex flex-wrap justify-between gap-2 border-t border-slate-200 px-4 py-2 text-xs text-slate-500">
            <span>{count.format(rows.length)} of {count.format(totalRows)} accounts</span>
            <span role="status">{isFetching ? "Refreshing…" : `Updated ${updatedLabel}`}</span>
          </div>
        )}

        {!overview && !isError && <p role="status" className="border-t border-slate-200 p-4 text-sm text-slate-500">Loading balances…</p>}
        {overview && !rows.length && (
          <p className="border-t border-slate-200 p-6 text-center text-sm text-slate-500">
            {totalRows ? "No clients match your filters." : "There are no outstanding balances."}
          </p>
        )}
        {rows.length > 0 && (
          <>
            <div className={`${rowLayout} hidden border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600 lg:grid`}>
              <span>Client</span>
              <span>Outstanding</span>
              <span>Overdue</span>
              <span>Unpaid invoices</span>
              <span>Oldest overdue</span>
              <span className="sr-only">Action</span>
            </div>
            <ul aria-label="Outstanding accounts" className="divide-y divide-slate-200 border-t border-slate-200">
              {rows.map((row) => {
                const customer = row.customer;
                const name = customer?.name || customer?.email || "Unknown account";
                const accountType = !customer
                  ? "Missing account"
                  : customer.isAdmin
                  ? "Admin account"
                  : customer.isWorker
                  ? "Worker account"
                  : customer.approvalStatus && customer.approvalStatus !== "Approved"
                  ? customer.approvalStatus
                  : "";
                return (
                  <li key={row.userId || "unknown"} className={`${rowLayout} px-4 py-4 text-sm`}>
                    <div className="col-span-2 min-w-0 lg:col-span-1">
                      <div className="break-words font-semibold text-slate-900">{name}</div>
                      <div className="break-all text-xs text-slate-500">{customer?.email || row.userId}</div>
                      {accountType && <div className="mt-1 text-xs font-medium text-slate-600">{accountType}</div>}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500 lg:hidden">Outstanding</div>
                      <div className="break-words font-semibold tabular-nums text-slate-900">{money(row.unpaidTotalMinor)}</div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500 lg:hidden">Overdue</div>
                      <div className={`break-words font-semibold tabular-nums ${row.overdueTotalMinor ? "text-rose-700" : "text-slate-500"}`}>{money(row.overdueTotalMinor)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 lg:hidden">Unpaid invoices</div>
                      <div className="tabular-nums font-medium text-slate-900">{count.format(row.unpaidCount)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 lg:hidden">Oldest overdue</div>
                      {row.oldestOverdueDate ? (
                        <>
                          <div className="font-medium text-slate-900">{overdueAge(row.oldestOverdueDate, overview.asOf)}</div>
                          <div className="text-xs text-slate-500">{dueDateFormat.format(new Date(row.oldestOverdueDate))}</div>
                        </>
                      ) : <span className="text-slate-400">—</span>}
                    </div>
                    <div className="col-span-2 lg:col-span-1">
                      {customer ? (
                        <Link
                          aria-label={`Review ${name} ${customer.email || ""}`.trim()}
                          to={`/admin/finance/clients?user=${encodeURIComponent(row.userId)}`}
                          className="inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 lg:w-auto"
                        >
                          Review
                        </Link>
                      ) : row.userId && (
                        <Link className="text-xs font-semibold text-blue-700 underline" to={`/admin/invoices?user=${row.userId}&paymentStatus=outstanding&sort=dueOldest`}>View invoices</Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
