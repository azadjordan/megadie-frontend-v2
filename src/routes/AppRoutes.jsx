// src/routes/AppRoutes.jsx
import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";

import ForgotPasswordPage from "../pages/Auth/ForgotPasswordPage";
import ResetPasswordPage from "../pages/Auth/ResetPasswordPage";

import PublicLayout from "../components/layout/PublicLayout";

import HomePage from "../pages/Public/HomePage";
import ShopPage from "../pages/Public/ShopPage";
import ProductDetailsPage from "../pages/Public/ProductDetailsPage";
import CartPage from "../pages/Public/CartPage";

import AboutPage from "../pages/Public/AboutPage";
import ContactPage from "../pages/Public/ContactPage";
import PrivacyPolicyPage from "../pages/Public/PrivacyPolicyPage";
import TermsPage from "../pages/Public/TermsPage";
import NotFoundPage from "../pages/Public/NotFoundPage";

import LoginPage from "../pages/Auth/LoginPage";
import RegisterPage from "../pages/Auth/RegisterPage";

// Guards
import RequireAdmin from "../components/auth/RequireAdmin";
import RequireAuth from "../components/auth/RequireAuth";
import RequireShopApproval from "../components/auth/RequireShopApproval";
import RequireAccountApproval from "../components/auth/RequireAccountApproval";
import AccountLandingRedirect from "../components/auth/AccountLandingRedirect";

// Account layout + pages
import AccountLayout from "../components/layout/AccountLayout";
import AccountOverviewPage from "../pages/Account/AccountOverviewPage";
import AccountProfilePage from "../pages/Account/AccountProfilePage";
import AccountRequestsPage from "../pages/Account/AccountRequestsPage";
import AccountOrdersPage from "../pages/Account/AccountOrdersPage";
import AccountNotFoundPage from "../pages/Account/AccountNotFoundPage";

// ✅ Billing (Invoices list + Invoice details + Order details)
import AccountInvoicesReceiptPage from "../pages/Account/AccountInvoicesReceiptPage";

const CatalogPage = lazy(() => import("../pages/Public/CatalogPage"));
const PackingLayout = lazy(() => import("../pages/Packing/PackingLayout"));
const PackingOrdersPage = lazy(() => import("../pages/Packing/PackingOrdersPage"));
const PackingOrderPage = lazy(() => import("../pages/Packing/PackingOrderPage"));
const StockReturnPage = lazy(() => import("../pages/Packing/StockReturnPage"));
const MakeSpaceJobPage = lazy(() => import("../pages/Packing/MakeSpaceJobPage"));
const CheckSlotJobPage = lazy(() => import("../pages/Packing/CheckSlotJobPage"));
const AdminSlotInspectionsPage = lazy(() => import("../pages/Admin/AdminSlotInspectionsPage"));
const DeliveryOrderPage = lazy(() => import('../pages/Packing/DeliveryOrderPage'));

const AdminLayout = lazy(() => import("../components/layout/AdminLayout"));
const AdminDashboardPage = lazy(() => import("../pages/Admin/AdminDashboardPage"));
const AdminAnalyticsPage = lazy(() => import("../pages/Admin/AdminAnalyticsPage"));
const AdminRequestsPage = lazy(() => import("../pages/Admin/AdminRequestsPage"));
const AdminRequestDetailsPage = lazy(() =>
  import("../pages/Admin/AdminRequestDetailsPage")
);
const AdminOrdersPage = lazy(() => import("../pages/Admin/AdminOrdersPage"));
const AdminPackingPage = lazy(() => import("../pages/Admin/AdminPackingPage"));
const AdminOrderDetailsPage = lazy(() =>
  import("../pages/Admin/AdminOrderDetailsPage")
);
const AdminInvoicesPage = lazy(() => import("../pages/Admin/AdminInvoicesPage"));
const AdminInvoiceEditPage = lazy(() =>
  import("../pages/Admin/AdminInvoiceEditPage")
);
const AdminFinancePage = lazy(() => import("../pages/Admin/AdminFinancePage"));
const AdminFinanceLayout = lazy(() => import("../components/layout/AdminFinanceLayout"));
const AdminClientAccountsPage = lazy(() => import("../pages/Admin/AdminClientAccountsPage"));
const AdminPaymentsPage = lazy(() => import("../pages/Admin/AdminPaymentsPage"));
const AdminUsersPage = lazy(() => import("../pages/Admin/AdminUsersPage"));
const AdminCouriersPage = lazy(() => import("../pages/Admin/AdminCouriersPage"));
const AdminUserDetailsPage = lazy(() =>
  import("../pages/Admin/AdminUserDetailsPage")
);
const AdminInventoryPage = lazy(() => import("../pages/Admin/AdminInventoryPage"));
const AdminInventorySlotsPage = lazy(() =>
  import("../pages/Admin/AdminInventorySlotsPage")
);
const AdminInventoryAllocationsPage = lazy(() =>
  import("../pages/Admin/AdminInventoryAllocationsPage")
);
const AdminInventoryMovementsPage = lazy(() =>
  import("../pages/Admin/AdminInventoryMovementsPage")
);
const AdminSlotDetailsPage = lazy(() =>
  import("../pages/Admin/AdminSlotDetailsPage")
);
const AdminProductCreatePage = lazy(() =>
  import("../pages/Admin/AdminProductCreatePage")
);
const AdminProductEditPage = lazy(() =>
  import("../pages/Admin/AdminProductEditPage")
);
const AdminInventoryCategoriesPage = lazy(() =>
  import("../pages/Admin/AdminInventoryCategoriesPage")
);
const AdminPriceRulesPage = lazy(() =>
  import("../pages/Admin/AdminPriceRulesPage")
);
const AdminFilterConfigsPage = lazy(() =>
  import("../pages/Admin/AdminFilterConfigsPage")
);
const AdminFilterConfigEditPage = lazy(() =>
  import("../pages/Admin/AdminFilterConfigEditPage")
);
const AdminNotFoundPage = lazy(() => import("../pages/Admin/AdminNotFoundPage"));

function AdminShellLoading() {
  return (
    <div role="status" aria-live="polite" className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto flex min-h-[45vh] w-full max-w-sm items-center justify-center">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
          <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" />
          <div className="mt-3 text-sm font-semibold text-slate-900">
            Loading admin...
          </div>
        </div>
      </div>
    </div>
  );
}

// ✅ Backward-compat param redirects (Navigate can't keep ":id" by itself)
function InvoiceRedirect() {
  return <Navigate to="/account/invoices" replace />;
}
function OrderRedirect() {
  return <Navigate to="/account/orders" replace />;
}

export default function AppRoutes() {
  return (
    <Routes>
      {/* Public routes */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />

        {/* Protected user routes */}
        <Route element={<RequireAuth />}>
          <Route element={<RequireShopApproval />}>
            <Route path="/shop" element={<ShopPage />} />
            <Route path="/shop/catalog/:productType" element={
              <Suspense fallback={<p role="status">Loading catalog…</p>}>
                <CatalogPage />
              </Suspense>
            } />
            <Route path="/shop/catalog/:productType/:catalogId/:entryId" element={
              <Suspense fallback={<p role="status">Loading ribbon options…</p>}>
                <CatalogPage />
              </Suspense>
            } />
            <Route path="/shop/:id" element={<ProductDetailsPage />} />
            <Route path="/cart" element={<CartPage />} />
          </Route>

          <Route element={<AccountLayout />}>
            {/* Default account landing */}
            <Route
              path="/account"
              element={<AccountLandingRedirect />}
            />

            {/* Account */}
            <Route path="/account/profile" element={<AccountProfilePage />} />
            <Route element={<RequireAccountApproval />}>
              <Route
                path="/account/overview"
                element={<AccountOverviewPage />}
              />
              <Route path="/account/requests" element={<AccountRequestsPage />} />
              <Route path="/account/orders" element={<AccountOrdersPage />} />
              <Route
                path="/account/invoices"
                element={<AccountInvoicesReceiptPage />}
              />

              {/* Billing section (single sidebar item) */}
              <Route
                path="/account/billing"
                element={<Navigate to="/account/invoices" replace />}
              />
              <Route
                path="/account/billing/invoices"
                element={<Navigate to="/account/invoices" replace />}
              />
              <Route
                path="/account/billing/invoices/:id"
                element={<InvoiceRedirect />}
              />
              <Route
                path="/account/billing/orders/:id"
                element={<OrderRedirect />}
              />
              <Route path="/account/*" element={<AccountNotFoundPage />} />
            </Route>
          </Route>
        </Route>

        {/* Footer pages */}
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
        <Route path="/terms" element={<TermsPage />} />

        {/* Catch-all (keeps Header/Footer) */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* Auth */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password/:token" element={<ResetPasswordPage />} />

      {/* Admin routes (protected) */}
      <Route path="/packing" element={<Suspense fallback={<p role="status" className="p-6">Loading packing…</p>}><PackingLayout /></Suspense>}>
        <Route index element={<PackingOrdersPage />} />
        <Route path="orders/:id" element={<PackingOrderPage />} />
        <Route path="returns/:id" element={<StockReturnPage />} />
        <Route path="make-space" element={<PackingOrdersPage inventory />} />
        <Route path="inventory/recent" element={<PackingOrdersPage inventory />} />
        <Route path="make-space/:id" element={<MakeSpaceJobPage />} />
        <Route path="check-slots" element={<PackingOrdersPage inventory />} />
        <Route path="check-slots/:id" element={<CheckSlotJobPage />} />
        <Route path="deliveries/:id" element={<DeliveryOrderPage />} />
        <Route path="*" element={<Navigate to="/packing" replace />} />
      </Route>
      <Route element={<RequireAdmin />}>
        <Route
          path="/admin"
          element={
            <Suspense fallback={<AdminShellLoading />}>
              <AdminLayout />
            </Suspense>
          }
        >
          <Route index element={<AdminDashboardPage />} />
          <Route path="analytics" element={<AdminAnalyticsPage />} />

          <Route path="requests" element={<AdminRequestsPage />} />
          <Route path="requests/:id" element={<AdminRequestDetailsPage />} />

          <Route path="orders" element={<AdminOrdersPage />} />
          <Route path="orders/:id" element={<AdminOrderDetailsPage />} />
          <Route path="returns/:id" element={<StockReturnPage admin />} />
          <Route path="orders/:id/packing" element={<AdminPackingPage />} />
          <Route element={<AdminFinanceLayout />}>
            <Route path="finance" element={<AdminFinancePage />} />
            <Route path="finance/clients" element={<AdminClientAccountsPage />} />
            <Route path="invoices" element={<AdminInvoicesPage />} />
            <Route path="invoices/:id/edit" element={<AdminInvoiceEditPage />} />
            <Route path="payments" element={<AdminPaymentsPage />} />
          </Route>
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="couriers" element={<AdminCouriersPage />} />
          <Route path="users/:id/edit" element={<AdminUserDetailsPage />} />
          <Route
            path="inventory"
            element={<Navigate to="/admin/inventory/slots" replace />}
          />
          <Route path="inventory/products" element={<AdminInventoryPage />} />
          <Route path="inventory/slots" element={<AdminInventorySlotsPage />} />
          <Route
            path="inventory/categories"
            element={<Navigate to="/admin/categories" replace />}
          />
          <Route
            path="inventory/allocations"
            element={<AdminInventoryAllocationsPage />}
          />
          <Route
            path="inventory/movements"
            element={<AdminInventoryMovementsPage />}
          />
          <Route path="inventory/slots/:id" element={<AdminSlotDetailsPage />} />
          <Route path="inventory/check-slots" element={<AdminSlotInspectionsPage />} />
          <Route
            path="inventory/products/new"
            element={<AdminProductCreatePage />}
          />
          <Route
            path="inventory/products/:id/edit"
            element={<AdminProductEditPage />}
          />
          <Route path="price-rules" element={<AdminPriceRulesPage />} />
          <Route path="categories" element={<AdminInventoryCategoriesPage />} />
          <Route path="filter-configs" element={<AdminFilterConfigsPage />} />
          <Route
            path="filter-configs/:productType/edit"
            element={<AdminFilterConfigEditPage />}
          />
          <Route path="*" element={<AdminNotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
