import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useSearchParams } from "react-router-dom";
import { FiDollarSign } from "react-icons/fi";
import { useGetUserByIdQuery } from "../../features/users/usersApiSlice";
import { useGetOutstandingClientsQuery } from "../../features/invoices/invoicesApiSlice";
import ReceiveCustomerPaymentModal from "../admin/ReceiveCustomerPaymentModal";

const tabs = [
  { to: "/admin/finance", label: "Overview", end: true },
  { to: "/admin/finance/clients", label: "Client Accounts", end: true },
  { to: "/admin/invoices", label: "Invoices" },
  { to: "/admin/payments", label: "Payments", end: true },
];

function FinancePaymentAction({ userId, customer, loading, unavailable }) {
  const [open, setOpen] = useState(false);
  const ineligible = customer && (
    customer.isAdmin || customer.isWorker ||
    (customer.approvalStatus && customer.approvalStatus !== "Approved")
  );
  const disabled = Boolean(userId && (!customer || loading || unavailable || ineligible));
  const message = ineligible
    ? "Customer payments require an approved client account."
    : unavailable ? "The selected client is unavailable." : "Wait for the selected client to load.";

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        title={disabled ? message : undefined}
        onClick={() => setOpen(true)}
        className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <FiDollarSign className="h-4 w-4" aria-hidden="true" />
        Receive Payment
      </button>
      {open && (
        <ReceiveCustomerPaymentModal
          initialCustomer={customer}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export default function AdminFinanceLayout() {
  const { pathname, search } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const path = pathname.replace(/\/+$/, "").toLowerCase();
  const overview = path === "/admin/finance";
  const invoiceDetail = path.startsWith("/admin/invoices/");
  const selectedUserId = overview ? "" : searchParams.get("user") || "";
  const validId = /^[a-f\d]{24}$/i.test(selectedUserId);
  const lookup = useGetUserByIdQuery(selectedUserId, {
    skip: !validId || invoiceDetail,
    refetchOnMountOrArgChange: true,
  });
  const result = lookup.currentData?.data ?? lookup.currentData;
  const customer = result && String(result._id || result.id).toLowerCase() === selectedUserId.toLowerCase()
    ? result
    : null;
  const userError = Boolean(selectedUserId && (!validId || lookup.isError || (!lookup.isFetching && !customer)));
  const scopeSearch = validId ? `?user=${encodeURIComponent(selectedUserId)}` : "";
  const showListScope = Boolean(selectedUserId) && ["/admin/invoices", "/admin/payments"].includes(path);
  const balances = useGetOutstandingClientsQuery(undefined, {
    skip: !overview && !(path === "/admin/finance/clients" && validId),
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
    pollingInterval: 60000,
    skipPollingIfUnfocused: true,
  });

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [pathname]);

  return (
    <div className="min-w-0 space-y-5">
      <header className="space-y-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg font-semibold text-slate-900">Finance</h1>
          {!invoiceDetail && (
            <FinancePaymentAction
              key={`${pathname}:${selectedUserId}`}
              userId={selectedUserId}
              customer={customer}
              loading={lookup.isFetching}
              unavailable={userError}
            />
          )}
        </div>
        <nav aria-label="Finance navigation" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to + (
                tab.to === path || (invoiceDetail && tab.to === "/admin/invoices")
                  ? search
                  : tab.to === "/admin/finance" ? "" : scopeSearch
              )}
              end={tab.end}
              className={({ isActive }) =>
                `inline-flex min-h-10 items-center justify-center rounded-xl px-3 py-2 text-sm font-semibold transition ${isActive
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50"}`
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
        {showListScope && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
            <span className="min-w-0 break-all">
              Client: {customer ? [customer.name, customer.email].filter(Boolean).join(" - ") : userError ? "Unavailable" : "Loading…"}
            </span>
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.delete("user");
                next.delete("page");
                setSearchParams(next);
              }}
              className="min-h-8 font-semibold text-blue-700 underline"
            >
              Clear client
            </button>
          </div>
        )}
      </header>
      <Outlet context={{
        selectedUserId,
        customer,
        userLoading: lookup.isFetching,
        userError,
        balances,
      }} />
    </div>
  );
}
