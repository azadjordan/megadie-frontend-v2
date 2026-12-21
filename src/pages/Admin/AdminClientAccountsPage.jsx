import { useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { FiFileText, FiRefreshCw } from "react-icons/fi";
import { toast } from "react-toastify";
import AdminClientPicker from "../../components/admin/AdminClientPicker";
import {
  useLazyGetOutstandingBalancePdfQuery,
  useLazyGetStatementOfAccountPdfQuery,
} from "../../features/invoices/invoicesApiSlice";
import { formatInvoiceMoneyMinor } from "../../utils/invoiceMoney";
import { getTodayDateInputValue } from "../../utils/invoiceDates";

const count = new Intl.NumberFormat();
const secondaryAction = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const reportAction = "inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50";
const dateInputStyle = "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900";

function openPdf(blob, fileName) {
  const url = window.URL.createObjectURL(blob);
  const newTab = window.open(url, "_blank", "noopener,noreferrer");
  if (!newTab) {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}

function friendlyApiError(error) {
  return error?.data?.message || error?.error || error?.message || "Something went wrong.";
}

export default function AdminClientAccountsPage() {
  const { selectedUserId, customer, userLoading, userError, balances } = useOutletContext();
  const [, setSearchParams] = useSearchParams();
  const [soaStartDate, setSoaStartDate] = useState("");
  const [soaCutoffDate, setSoaCutoffDate] = useState(getTodayDateInputValue);
  const [getStatement, { isFetching: generatingSoa }] = useLazyGetStatementOfAccountPdfQuery();
  const [getOutstanding, { isFetching: generatingOutstanding }] = useLazyGetOutstandingBalancePdfQuery();
  const today = getTodayDateInputValue();

  const overview = balances.currentData;
  const row = overview?.rows.find((item) => String(item.userId).toLowerCase() === selectedUserId.toLowerCase());
  const accountReady = Boolean(customer && !userError);
  const label = [customer?.name, customer?.email].filter(Boolean).join(" - ");
  const ineligible = customer && (
    customer.isAdmin || customer.isWorker ||
    (customer.approvalStatus && customer.approvalStatus !== "Approved")
  );
  const accountSearch = `?user=${encodeURIComponent(selectedUserId)}`;
  const money = (amount) => overview
    ? formatInvoiceMoneyMinor(amount, overview.currency, overview.minorUnitFactor, {
        minimumFractionDigits: 2, maximumFractionDigits: 2,
      })
    : balances.isError ? "Unavailable" : "…";
  const fileName = String(customer?.name || selectedUserId)
    .trim().replace(/[^A-Za-z0-9_-]+/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "")
    || selectedUserId;

  async function handleSoa() {
    if (!accountReady || !soaCutoffDate) return;
    if (soaStartDate && soaStartDate > soaCutoffDate) {
      toast.error("From date must be before or equal to Up To Date.");
      return;
    }
    try {
      const blob = await getStatement({
        userId: selectedUserId, from: soaStartDate, to: soaCutoffDate,
      }).unwrap();
      const dateTag = soaStartDate ? `${soaStartDate}-to-${soaCutoffDate}` : soaCutoffDate;
      openPdf(blob, `soa-${fileName}-${dateTag}.pdf`);
    } catch (error) {
      toast.error(friendlyApiError(error));
    }
  }

  async function handleOutstanding() {
    if (!accountReady) return;
    try {
      const blob = await getOutstanding(selectedUserId).unwrap();
      openPdf(blob, `outstanding-balance-${fileName}-${today}.pdf`);
    } catch (error) {
      toast.error(friendlyApiError(error));
    }
  }

  return (
    <div className="space-y-4">
      <section aria-labelledby="client-account-title" className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
        <h2 id="client-account-title" className="font-semibold text-slate-900">Client Accounts</h2>
        <div className="mt-3 max-w-xl">
          <AdminClientPicker
            id="finance-user-select"
            label="Client"
            value={selectedUserId}
            selectedClient={customer}
            role="user"
            placeholder="Select a client"
            clearLabel="Clear selection"
            expandInPlace
            onChange={(id) => setSearchParams(id ? { user: id } : {})}
          />
        </div>
        {userLoading && !customer && <p role="status" className="mt-3 text-sm text-slate-500">Loading client…</p>}
        {userError && <p role="alert" className="mt-3 text-sm text-rose-700">Could not load this account. Select a client to continue.</p>}
        {customer?.phoneNumber && (
          <p className="mt-3 break-words text-sm text-slate-600">
            Phone <a href={`tel:${customer.phoneNumber}`} className="font-medium text-blue-700 underline">{customer.phoneNumber}</a>
          </p>
        )}
        {ineligible && <p className="mt-2 text-xs text-amber-700">Customer payments require an approved client account.</p>}
        {!selectedUserId && <p className="mt-3 text-sm text-slate-500">Select a client to review their balances, invoices, payments and statements.</p>}
      </section>

      {accountReady && (
        <section aria-labelledby="client-balance-title" className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="client-balance-title" className="font-semibold text-slate-900">Balance snapshot</h2>
              <p className="break-words text-xs text-slate-500">{label}</p>
            </div>
            <button type="button" className={secondaryAction} disabled={balances.isFetching} onClick={balances.refetch}>
              <FiRefreshCw aria-hidden="true" className={balances.isFetching ? "animate-spin" : ""} />
              Refresh balances
            </button>
          </div>
          {balances.isError && (
            <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              {overview ? "Showing the last successful balance update. " : "Could not load balances. "}
              {friendlyApiError(balances.error)}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="min-w-0 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
              <div className="text-xs font-medium text-slate-600">Unpaid balance</div>
              <div className="mt-2 break-words text-base font-semibold tabular-nums text-slate-900 sm:text-lg">{money(row?.unpaidTotalMinor ?? 0)}</div>
            </div>
            <div className="min-w-0 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
              <div className="text-xs font-medium text-slate-600">Overdue balance</div>
              <div className="mt-2 break-words text-base font-semibold tabular-nums text-rose-700 sm:text-lg">{money(row?.overdueTotalMinor ?? 0)}</div>
            </div>
            <div className="col-span-2 flex min-w-0 items-center justify-between rounded-2xl bg-white p-3 ring-1 ring-slate-200 sm:col-span-1 sm:block">
              <div className="text-xs font-medium text-slate-600">Unpaid invoices</div>
              <div className="font-semibold tabular-nums text-slate-900 sm:mt-2 sm:text-lg">
                {overview ? count.format(row?.unpaidCount ?? 0) : balances.isError ? "Unavailable" : "…"}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link className={secondaryAction} to={`/admin/invoices${accountSearch}`}>View invoices</Link>
            <Link className={secondaryAction} to={`/admin/invoices${accountSearch}&paymentStatus=outstanding&sort=dueOldest`}>View unpaid invoices</Link>
            <Link className={secondaryAction} to={`/admin/payments${accountSearch}`}>View payments</Link>
          </div>
        </section>
      )}

      <section aria-label="Client statements" className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Statement of Account</h2>
          <p className="mt-1 text-xs text-slate-500">Account activity, opening balance, payments and closing balance.</p>
          <div className="mt-4 grid grid-cols-1 gap-3 min-[430px]:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor="finance-soa-start" className="mb-1 block text-xs font-medium text-slate-600">From Date</label>
              <input id="finance-soa-start" type="date" value={soaStartDate}
                max={soaCutoffDate || today} onChange={(event) => setSoaStartDate(event.target.value)}
                className={dateInputStyle} />
              <p className="mt-1 text-xs text-slate-500">Optional. Leave blank for full history.</p>
            </div>
            <div className="min-w-0">
              <label htmlFor="finance-soa-cutoff" className="mb-1 block text-xs font-medium text-slate-600">Up To Date</label>
              <input id="finance-soa-cutoff" type="date" value={soaCutoffDate}
                min={soaStartDate || undefined} max={today} onChange={(event) => setSoaCutoffDate(event.target.value)}
                className={dateInputStyle} />
            </div>
          </div>
          <p className="mt-3 break-words text-xs text-slate-500">
            {accountReady ? `Statement for ${label}.` : "Select a client to enable the statement."}
          </p>
          <button type="button" className={`${reportAction} mt-3`} onClick={handleSoa}
            disabled={!accountReady || !soaCutoffDate || generatingSoa}>
            <FiFileText className="h-4 w-4" aria-hidden="true" />
            {generatingSoa ? "Generating…" : "Generate SOA"}
          </button>
        </div>
        <div className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Outstanding Balance Statement</h2>
          <p className="mt-1 text-xs text-slate-500">Current unpaid invoices and remaining balances as of today.</p>
          <p className="mt-4 break-words text-xs text-slate-500">
            {accountReady ? `Statement for ${label}.` : "Select a client to enable the statement."}
          </p>
          <button type="button" className={`${reportAction} mt-3`} onClick={handleOutstanding}
            disabled={!accountReady || generatingOutstanding}>
            <FiFileText className="h-4 w-4" aria-hidden="true" />
            {generatingOutstanding ? "Generating…" : "Outstanding Balance"}
          </button>
        </div>
      </section>
    </div>
  );
}
