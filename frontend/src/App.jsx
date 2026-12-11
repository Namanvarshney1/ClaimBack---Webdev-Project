import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, getDashboardPathForRole, useAuth } from './context/AuthContext';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { LoadingState } from './components/ui/States';

function lazyPage(importer, exportName) {
  return lazy(() =>
    importer().then((mod) => ({
      default: mod[exportName],
    }))
  );
}

import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';

const CustomerDashboardPage = lazyPage(() => import('./pages/dashboards/CustomerDashboardPage'), 'CustomerDashboardPage');
const ManufacturerDashboardPage = lazyPage(() => import('./pages/dashboards/ManufacturerDashboardPage'), 'ManufacturerDashboardPage');
const RetailerDashboardPage = lazyPage(() => import('./pages/dashboards/RetailerDashboardPage'), 'RetailerDashboardPage');
const ServiceCenterDashboardPage = lazyPage(() => import('./pages/dashboards/ServiceCenterDashboardPage'), 'ServiceCenterDashboardPage');
const SuperAdminDashboardPage = lazyPage(() => import('./pages/dashboards/SuperAdminDashboardPage'), 'SuperAdminDashboardPage');

const ProfileSettingsPage = lazyPage(() => import('./pages/settings/ProfileSettingsPage'), 'ProfileSettingsPage');
const WorkspacePage = lazyPage(() => import('./pages/workspace/WorkspacePage'), 'WorkspacePage');
const AdminBusinessesPage = lazyPage(() => import('./pages/admin/AdminBusinessesPage'), 'AdminBusinessesPage');
const AdminUsersPage = lazyPage(() => import('./pages/admin/AdminUsersPage'), 'AdminUsersPage');

const ProductCatalogPage = lazyPage(() => import('./pages/manufacturer/ProductCatalogPage'), 'ProductCatalogPage');
const ProductDetailsPage = lazyPage(() => import('./pages/manufacturer/ProductDetailsPage'), 'ProductDetailsPage');
const WarrantyPoliciesPage = lazyPage(() => import('./pages/manufacturer/WarrantyPoliciesPage'), 'WarrantyPoliciesPage');
const RegistrationsReviewPage = lazyPage(() => import('./pages/registrations/RegistrationsReviewPage'), 'RegistrationsReviewPage');
const RetailerCatalogPage = lazyPage(() => import('./pages/retailer/RetailerCatalogPage'), 'RetailerCatalogPage');
const RegisterProductPage = lazyPage(() => import('./pages/customer/RegisterProductPage'), 'RegisterProductPage');
const MyProductsPage = lazyPage(() => import('./pages/customer/MyProductsPage'), 'MyProductsPage');
const RegisteredProductDetailsPage = lazyPage(() => import('./pages/customer/RegisteredProductDetailsPage'), 'RegisteredProductDetailsPage');
const DigitalWarrantyPassPage = lazyPage(() => import('./pages/customer/DigitalWarrantyPassPage'), 'DigitalWarrantyPassPage');
const PublicWarrantyVerifyPage = lazyPage(() => import('./pages/public/PublicWarrantyVerifyPage'), 'PublicWarrantyVerifyPage');
const SubmitClaimPage = lazyPage(() => import('./pages/customer/SubmitClaimPage'), 'SubmitClaimPage');
const MyClaimsPage = lazyPage(() => import('./pages/customer/MyClaimsPage'), 'MyClaimsPage');
const ClaimDetailsPage = lazyPage(() => import('./pages/customer/ClaimDetailsPage'), 'ClaimDetailsPage');
const ClaimsQueuePage = lazyPage(() => import('./pages/manufacturer/ClaimsQueuePage'), 'ClaimsQueuePage');
const ClaimReviewPage = lazyPage(() => import('./pages/manufacturer/ClaimReviewPage'), 'ClaimReviewPage');
const ServiceProgressPage = lazyPage(() => import('./pages/manufacturer/ServiceProgressPage'), 'ServiceProgressPage');
const ServiceRequestsPage = lazyPage(() => import('./pages/serviceCenter/ServiceRequestsPage'), 'ServiceRequestsPage');
const ServiceRequestDetailsPage = lazyPage(() => import('./pages/serviceCenter/ServiceRequestDetailsPage'), 'ServiceRequestDetailsPage');
const NotificationsPage = lazyPage(() => import('./pages/shared/NotificationsPage'), 'NotificationsPage');
const AnalyticsPage = lazyPage(() => import('./pages/analytics/AnalyticsPage'), 'AnalyticsPage');
const AuditLogsPage = lazyPage(() => import('./pages/admin/AuditLogsPage'), 'AuditLogsPage');
const ScheduledJobsPage = lazyPage(() => import('./pages/admin/ScheduledJobsPage'), 'ScheduledJobsPage');

function RootRedirect() {
  const { isAuthenticated, initializing, user } = useAuth();
  if (initializing) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <LoadingState label="Loading ClaimBack..." />
      </div>
    );
  }
  return (
    <Navigate
      to={isAuthenticated ? getDashboardPathForRole(user?.role) : '/login'}
      replace
    />
  );
}

function PublicOnlyRoute({ children }) {
  const { isAuthenticated, initializing, user } = useAuth();
  if (initializing) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <LoadingState label="Checking session..." />
      </div>
    );
  }
  if (isAuthenticated) {
    return <Navigate to={getDashboardPathForRole(user?.role)} replace />;
  }
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense
          fallback={
            <div className="min-h-screen bg-surface flex items-center justify-center">
              <LoadingState label="Loading view..." />
            </div>
          }
        >
          <Routes>
          <Route path="/" element={<RootRedirect />} />

          {/* Public Authentication Routes */}
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <RegisterPage />
              </PublicOnlyRoute>
            }
          />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify/:token" element={<PublicWarrantyVerifyPage />} />

          {/* Role Dashboards */}
          <Route
            path="/customer/dashboard"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <CustomerDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manufacturer/dashboard"
            element={
              <ProtectedRoute allowedRoles={['manufacturer']}>
                <ManufacturerDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/retailer/dashboard"
            element={
              <ProtectedRoute allowedRoles={['retailer']}>
                <RetailerDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/service-center/dashboard"
            element={
              <ProtectedRoute allowedRoles={['service_center']}>
                <ServiceCenterDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <SuperAdminDashboardPage />
              </ProtectedRoute>
            }
          />

          {/* Part 1 Shared & Role-Scoped Management */}
          <Route
            path="/settings/profile"
            element={
              <ProtectedRoute>
                <ProfileSettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/workspace"
            element={
              <ProtectedRoute allowedRoles={['manufacturer', 'retailer', 'service_center']}>
                <WorkspacePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/businesses"
            element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <AdminBusinessesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <AdminUsersPage />
              </ProtectedRoute>
            }
          />

          {/* Part 2 — Customer Product & Warranty Routes */}
          <Route
            path="/customer/products"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <MyProductsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/customer/products/:id"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <RegisteredProductDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/customer/warranties/:id/pass"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <DigitalWarrantyPassPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/customer/register-product"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <RegisterProductPage />
              </ProtectedRoute>
            }
          />
          {/* Part 3 — Customer Claims & Notifications */}
          <Route
            path="/customer/claims/new"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <SubmitClaimPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/customer/claims"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <MyClaimsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/customer/claims/:id"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <ClaimDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/customer/analytics"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <AnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/customer/notifications"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />

          {/* Part 2 — Manufacturer Product, Policy & Registration Routes */}
          <Route
            path="/manufacturer/catalog"
            element={
              <ProtectedRoute allowedRoles={['manufacturer']}>
                <ProductCatalogPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manufacturer/products/:id"
            element={
              <ProtectedRoute allowedRoles={['manufacturer']}>
                <ProductDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manufacturer/policies"
            element={
              <ProtectedRoute allowedRoles={['manufacturer']}>
                <WarrantyPoliciesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manufacturer/registrations"
            element={
              <ProtectedRoute allowedRoles={['manufacturer']}>
                <RegistrationsReviewPage
                  breadcrumb="Registrations"
                  title="Product Registrations"
                  subtitle="Verify customer purchase records and issue Digital Warranty Passes."
                />
              </ProtectedRoute>
            }
          />
          {/* Part 3 — Manufacturer Claims & Service Monitoring */}
          <Route
            path="/manufacturer/claims"
            element={
              <ProtectedRoute allowedRoles={['manufacturer']}>
                <ClaimsQueuePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manufacturer/claims/:id"
            element={
              <ProtectedRoute allowedRoles={['manufacturer']}>
                <ClaimReviewPage backPath="/manufacturer/claims" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manufacturer/service-centers"
            element={
              <ProtectedRoute allowedRoles={['manufacturer']}>
                <ServiceProgressPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manufacturer/retailers"
            element={
              <ProtectedRoute allowedRoles={['manufacturer']}>
                <WorkspacePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manufacturer/analytics"
            element={
              <ProtectedRoute allowedRoles={['manufacturer']}>
                <AnalyticsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/retailer/catalog"
            element={
              <ProtectedRoute allowedRoles={['retailer']}>
                <RetailerCatalogPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/retailer/verifications"
            element={
              <ProtectedRoute allowedRoles={['retailer']}>
                <RegistrationsReviewPage
                  breadcrumb="Purchase Verification"
                  title="Retailer Purchase Verification"
                  subtitle="Verify customer purchase records and invoices linked to your retailer workspace."
                />
              </ProtectedRoute>
            }
          />
          {/* Part 3 — Retailer Related Claims */}
          <Route
            path="/retailer/claims"
            element={
              <ProtectedRoute allowedRoles={['retailer']}>
                <ClaimsQueuePage
                  breadcrumb="Related Claims"
                  title="Retailer Related Claims"
                  subtitle="Inspect claims linked to purchases verified by or associated with your retailer workspace."
                  detailBasePath="/retailer/claims"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/retailer/claims/:id"
            element={
              <ProtectedRoute allowedRoles={['retailer']}>
                <ClaimReviewPage backPath="/retailer/claims" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/retailer/analytics"
            element={
              <ProtectedRoute allowedRoles={['retailer']}>
                <AnalyticsPage />
              </ProtectedRoute>
            }
          />

          {/* Part 3 — Service Center Operations */}
          <Route
            path="/service-center/requests"
            element={
              <ProtectedRoute allowedRoles={['service_center']}>
                <ServiceRequestsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/service-center/repairs"
            element={
              <ProtectedRoute allowedRoles={['service_center']}>
                <ServiceRequestsPage
                  breadcrumb="Inspection & Repair"
                  title="Active Inspections & Repairs"
                  subtitle="Accepted assignments currently in diagnostic inspection or repair stages."
                  initialFilter="Accepted"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/service-center/reports"
            element={
              <ProtectedRoute allowedRoles={['service_center']}>
                <ServiceRequestsPage
                  breadcrumb="Service Reports"
                  title="Completed Jobs & Service Reports"
                  subtitle="Closed and resolved warranty service requests handled by your facility."
                  initialFilter="Completed"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/service-center/requests/:id"
            element={
              <ProtectedRoute allowedRoles={['service_center']}>
                <ServiceRequestDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/service-center/analytics"
            element={
              <ProtectedRoute allowedRoles={['service_center']}>
                <AnalyticsPage />
              </ProtectedRoute>
            }
          />

          {/* Part 3 — Super Admin Claims Oversight */}
          <Route
            path="/admin/claims"
            element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <ClaimsQueuePage
                  breadcrumb="All Claims"
                  title="Platform Claims Oversight"
                  subtitle="Monitor cross-tenant claim workflows and service resolution statuses across ClaimBack."
                  detailBasePath="/admin/claims"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/claims/:id"
            element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <ClaimReviewPage backPath="/admin/claims" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/analytics"
            element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <AnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/audit-logs"
            element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <AuditLogsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/scheduled-jobs"
            element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <ScheduledJobsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/audit-logs"
            element={
              <ProtectedRoute
                allowedRoles={['super_admin', 'manufacturer', 'retailer', 'service_center']}
              >
                <AuditLogsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/*"
            element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <Navigate to="/admin/dashboard" replace />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<RootRedirect />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
