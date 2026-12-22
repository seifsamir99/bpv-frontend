import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import BPVPage from './pages/BPVPage';
import SalariesPage from './pages/SalariesPage';
import AttendancePage from './pages/AttendancePage';
import EmployeesPage from './pages/EmployeesPage';
import MonthEndPage from './pages/MonthEndPage';
import PayrollPage from './pages/PayrollPage';
import PDCPage from './pages/PDCPage';
import CDCPage from './pages/CDCPage';
import ChequeReleasePage from './pages/ChequeReleasePage';
import ChequeSignaturesPage from './pages/ChequeSignaturesPage';
import ChequeWriterPage from './pages/ChequeWriterPage';
import MaterialsPage from './pages/MaterialsPage';
import MaterialRequestsPage from './pages/MaterialRequestsPage';
import CashPurchasesPage from './pages/CashPurchasesPage';
import DeliveryOrdersPage from './pages/DeliveryOrdersPage';
import LPOPage from './pages/LPOPage';
import JobOrderPage from './pages/JobOrderPage';
import PaymentCertPage from './pages/PaymentCertPage';
import TaxInvoicesPage from './pages/TaxInvoicesPage';
import SupplierLedgerPage from './pages/SupplierLedgerPage';
import ProjectsPage from './pages/ProjectsPage';
import ClientInvoicesPage from './pages/ClientInvoicesPage';
import TimeLogPage from './pages/TimeLogPage';
import SiteLogPage from './pages/SiteLogPage';
import CreditFormPage from './pages/CreditFormPage';
import AssistantKnowledgePage from './pages/AssistantKnowledgePage';
import AssistantPage from './pages/AssistantPage';
import AIChatWidget from './components/AIChatWidget';
import UsersPage from './pages/UsersPage';
import SetPasswordPage from './pages/SetPasswordPage';
import AuthGate from './components/AuthGate';
import { AuthProvider } from './hooks/useAuth';

// Note: the engineer-facing pages (/checkin/:token and the labour sheet
// /crew/:token) intentionally live on a separate deployment (bpv-checkin, its
// own Vercel project) — not here — so a leaked link can never lead into this
// app. /site-log below is the office's read/correct view of what they filled.
// Everything here needs a login (AuthGate); the server refuses the calls by
// itself as well. See directives/logins_and_staff_page.md.
export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/set-password/:token" element={<SetPasswordPage />} />
        <Route path="*" element={<AuthGate><Office /></AuthGate>} />
      </Routes>
    </AuthProvider>
  );
}

function Office() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/bpv" element={<BPVPage />} />
        <Route path="/salaries" element={<SalariesPage />} />
        <Route path="/attendance" element={<AttendancePage />} />
        <Route path="/employees" element={<EmployeesPage />} />
        <Route path="/month-end" element={<MonthEndPage />} />
        <Route path="/payroll" element={<PayrollPage />} />
        <Route path="/pdc" element={<PDCPage />} />
        <Route path="/cdc" element={<CDCPage />} />
        <Route path="/cheque-release" element={<ChequeReleasePage />} />
        <Route path="/cheque-signatures" element={<ChequeSignaturesPage />} />
        <Route path="/cheque-writer" element={<ChequeWriterPage />} />
        <Route path="/materials" element={<MaterialsPage />} />
        <Route path="/material-requests" element={<MaterialRequestsPage />} />
        <Route path="/cash-purchases" element={<CashPurchasesPage />} />
        <Route path="/delivery-orders" element={<DeliveryOrdersPage />} />
        <Route path="/lpo" element={<LPOPage />} />
        <Route path="/job-order" element={<JobOrderPage />} />
        <Route path="/payment-cert" element={<PaymentCertPage />} />
        <Route path="/tax-invoices" element={<TaxInvoicesPage />} />
        <Route path="/supplier-ledger" element={<SupplierLedgerPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/client-invoices" element={<ClientInvoicesPage />} />
        <Route path="/time-log" element={<TimeLogPage />} />
        <Route path="/site-log" element={<SiteLogPage />} />
        <Route path="/credit-form" element={<CreditFormPage />} />
        <Route path="/users" element={<UsersPage />} />
        <Route path="/assistant" element={<AssistantPage />} />
        <Route path="/assistant-knowledge" element={<AssistantKnowledgePage />} />
      </Routes>
      <AIChatWidget />
    </>
  );
}
