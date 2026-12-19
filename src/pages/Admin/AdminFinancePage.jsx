import { useState } from "react";
import { FiDollarSign, FiFileText } from "react-icons/fi";
import { toast } from "react-toastify";

import AdminClientPicker from "../../components/admin/AdminClientPicker";
import ReceiveCustomerPaymentModal from "../../components/admin/ReceiveCustomerPaymentModal";

import {
  useGetInvoicesAdminSummaryQuery,
  useLazyGetOutstandingBalancePdfQuery,
  useLazyGetStatementOfAccountPdfQuery,
} from "../../features/invoices/invoicesApiSlice";

function formatCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0";
  return new Intl.NumberFormat().format(n);
}

function moneyMinorRounded(amountMinor, currency = "AED", factor = 100) {
  if (typeof amountMinor !== "number" || !Number.isFinite(amountMinor))
    return "";

  const f = typeof factor === "number" && factor > 0 ? factor : 100;
  const major = amountMinor / f;

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(major);
  } catch {
    return `${Math.round(major)} ${currency}`;
  }
}

function friendlyApiError(err) {
  const msg =
    err?.data?.message || err?.error || err?.message || "Something went wrong.";
  return String(msg);
}

function getTodayInputValue() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function AdminFinancePage() {
  const [selectedUser, setSelectedUser] = useState(null);
  const [soaUserId, setSoaUserId] = useState(null);
  const [outstandingReportUserId, setOutstandingReportUserId] = useState(null);
  const [soaStartDate, setSoaStartDate] = useState("");
  const [soaCutoffDate, setSoaCutoffDate] = useState(() => getTodayInputValue());
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const todayInputValue = getTodayInputValue();

  const selectedUserId = selectedUser?._id || selectedUser?.id || "";
  const selectedUserLabel = selectedUserId
    ? [selectedUser?.name, selectedUser?.email].filter(Boolean).join(" - ") || selectedUserId
    : "All clients";

  const {
    currentData: summaryData,
    isFetching: summaryFetching,
    isError: summaryError,
  } = useGetInvoicesAdminSummaryQuery(
    selectedUserId ? { user: selectedUserId } : undefined
  );

  const summaryLoading = summaryFetching && !summaryData;

  const [getStatementOfAccountPdf, { isFetching: isSoaLoading }] =
    useLazyGetStatementOfAccountPdfQuery();
  const [getOutstandingBalancePdf, { isFetching: isOutstandingReportLoading }] =
    useLazyGetOutstandingBalancePdfQuery();

  const unpaidSummary = summaryData?.unpaidTotalMinor ?? 0;
  const overdueSummary = summaryData?.overdueTotalMinor ?? 0;
  const unpaidCount = summaryData?.unpaidCount ?? 0;
  const overdueCount = summaryData?.overdueCount ?? 0;
  const summaryCurrency = summaryData?.currency || "AED";
  const summaryFactor = summaryData?.minorUnitFactor || 100;

  const soaScopeLabel = soaStartDate
    ? `Builds a ledger from ${soaStartDate} to ${soaCutoffDate} with opening and closing balances.`
    : `Builds full account activity through ${soaCutoffDate}.`;

  const handleSoa = async () => {
    if (!selectedUserId || !soaCutoffDate) return;
    if (soaStartDate && soaStartDate > soaCutoffDate) {
      toast.error("From date must be before or equal to Up To Date.");
      return;
    }

    try {
      setSoaUserId(selectedUserId);
      const blob = await getStatementOfAccountPdf({
        userId: selectedUserId,
        from: soaStartDate,
        to: soaCutoffDate,
      }).unwrap();
      const safeName = String(selectedUser?.name || selectedUserId)
        .trim()
        .replace(/[^A-Za-z0-9_-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "");
      const dateTag = soaCutoffDate || todayInputValue;
      const fileName = soaStartDate
        ? `soa-${safeName || selectedUserId}-${soaStartDate}-to-${dateTag}.pdf`
        : `soa-${safeName || selectedUserId}-${dateTag}.pdf`;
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
    } catch (err) {
      toast.error(friendlyApiError(err));
    } finally {
      setSoaUserId(null);
    }
  };

  const handleOutstandingBalance = async () => {
    if (!selectedUserId) return;

    try {
      setOutstandingReportUserId(selectedUserId);
      const blob = await getOutstandingBalancePdf(selectedUserId).unwrap();
      const safeName = String(selectedUser?.name || selectedUserId)
        .trim()
        .replace(/[^A-Za-z0-9_-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "");
      const fileName = `outstanding-balance-${safeName || selectedUserId}-${todayInputValue}.pdf`;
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
    } catch (err) {
      toast.error(friendlyApiError(err));
    } finally {
      setOutstandingReportUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      {paymentModalOpen && (
        <ReceiveCustomerPaymentModal
          onClose={() => setPaymentModalOpen(false)}
          initialCustomer={selectedUser}
        />
      )}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-lg font-semibold text-slate-900">Finance</div>
          <div className="text-sm text-slate-500">
            Track balances, receive payments, and generate client reports.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
            {selectedUserId ? "Client scoped" : "All clients"}
          </div>
          <button
            type="button"
            onClick={() => setPaymentModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <FiDollarSign className="h-4 w-4" />
            Receive Payment
          </button>
        </div>
      </div>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4">
          <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            <div className="text-sm font-semibold text-slate-900">
              Client scope
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Choose a client to scope balances, payments, and reports.
            </div>

            <div className="mt-4 max-w-xl">
              <AdminClientPicker
                id="finance-user-select"
                label="Client"
                labelClassName="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500"
                value={selectedUserId}
                selectedClient={selectedUser}
                role="user"
                approvalStatus="Approved"
                placeholder="All clients"
                clearLabel="All clients"
                onChange={(_id, client) => setSelectedUser(client)}
              />
              <div className="mt-2 text-xs text-slate-500">
                Open the dropdown to search approved clients.
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Balance snapshot
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {selectedUserId ? selectedUserLabel : "All clients"}
                </div>
              </div>
              {summaryError ? (
                <div className="text-xs font-semibold text-rose-600">
                  Unavailable
                </div>
              ) : null}
            </div>

            <div className="mt-4 grid grid-cols-1 border-t border-slate-200 sm:grid-cols-2">
              <div className="py-3 sm:pr-4">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Unpaid balance
                </div>
                <div className="mt-1 text-base font-semibold text-slate-900 tabular-nums">
                  {summaryLoading
                    ? "..."
                    : summaryError
                    ? "--"
                    : moneyMinorRounded(
                        unpaidSummary,
                        summaryCurrency,
                        summaryFactor
                      )}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {summaryLoading
                    ? "Loading..."
                    : summaryError
                    ? "Unavailable"
                    : `${formatCount(unpaidCount)} invoice${
                        unpaidCount === 1 ? "" : "s"
                  }`}
                </div>
              </div>

              <div className="border-t border-slate-200 py-3 sm:border-l sm:border-t-0 sm:pl-4">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-rose-600">
                  Overdue balance
                </div>
                <div className="mt-1 text-base font-semibold text-rose-800 tabular-nums">
                  {summaryLoading
                    ? "..."
                    : summaryError
                    ? "--"
                    : moneyMinorRounded(
                        overdueSummary,
                        summaryCurrency,
                        summaryFactor
                      )}
                </div>
                <div className="mt-1 text-xs text-rose-700">
                  {summaryLoading
                    ? "Loading..."
                    : summaryError
                    ? "Unavailable"
                    : `${formatCount(overdueCount)} overdue`}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            <div className="text-sm font-semibold text-slate-900">
              Statement of Account
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Ledger report with account activity, opening balance, payments,
              and closing balance.
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="finance-soa-start"
                  className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500"
                >
                  From Date
                </label>
                <input
                  id="finance-soa-start"
                  type="date"
                  value={soaStartDate}
                  max={soaCutoffDate || todayInputValue}
                  onChange={(e) => setSoaStartDate(e.target.value)}
                  className="w-full rounded-xl bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <div className="mt-1 text-[11px] text-slate-500">
                  Optional. Leave blank to start from the first account activity.
                </div>
              </div>
              <div>
                <label
                  htmlFor="finance-soa-cutoff"
                  className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500"
                >
                  Up To Date
                </label>
                <input
                  id="finance-soa-cutoff"
                  type="date"
                  value={soaCutoffDate}
                  min={soaStartDate || undefined}
                  max={todayInputValue}
                  onChange={(e) => setSoaCutoffDate(e.target.value)}
                  className="w-full rounded-xl bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>
            </div>
            <div className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
              {selectedUserId
                ? `Ready for ${selectedUserLabel}. ${soaScopeLabel}`
                : "Select a client to enable SOA."}
            </div>
            <div className="mt-2 text-xs text-slate-500">
              Date fields apply only to this report.
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSoa}
                disabled={
                  !selectedUserId ||
                  !soaCutoffDate ||
                  (isSoaLoading && soaUserId === selectedUserId)
                }
                className={[
                  "inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold",
                  selectedUserId && soaCutoffDate
                    ? "bg-violet-600 text-white hover:bg-violet-500"
                    : "cursor-not-allowed bg-slate-100 text-slate-400",
                ].join(" ")}
              >
                <FiFileText className="h-4 w-4" />
                {isSoaLoading && soaUserId === selectedUserId
                  ? "Generating..."
                  : "Generate SOA"}
              </button>
              {!selectedUserId ? (
                <span className="text-xs text-slate-500">
                  Select a client first.
                </span>
              ) : !soaCutoffDate ? (
                <span className="text-xs text-slate-500">
                  Choose a cutoff date.
                </span>
              ) : null}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            <div className="text-sm font-semibold text-slate-900">
              Outstanding Balance Statement
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Current collection report. Lists only issued invoices that are not
              fully paid, using today&apos;s recorded balances.
            </div>
            <div className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
              {selectedUserId
                ? `Ready for ${selectedUserLabel}. This report is not affected by the SOA date range.`
                : "Select a client to enable Outstanding Balance Statement."}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleOutstandingBalance}
                disabled={
                  !selectedUserId ||
                  (isOutstandingReportLoading &&
                    outstandingReportUserId === selectedUserId)
                }
                className={[
                  "inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold",
                  selectedUserId
                    ? "bg-slate-900 text-white hover:bg-slate-800"
                    : "cursor-not-allowed bg-slate-100 text-slate-400",
                ].join(" ")}
              >
                <FiFileText className="h-4 w-4" />
                {isOutstandingReportLoading &&
                outstandingReportUserId === selectedUserId
                  ? "Generating..."
                  : "Outstanding Balance"}
              </button>
              {!selectedUserId ? (
                <span className="text-xs text-slate-500">
                  Select a client first.
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
