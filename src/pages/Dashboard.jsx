import React from 'react';
import { Link } from 'react-router-dom';
import { HiCurrencyDollar, HiUserGroup, HiDocumentText, HiChartBar, HiClipboardCheck, HiClipboardList, HiClock, HiCreditCard, HiReceiptTax, HiLocationMarker, HiBadgeCheck, HiScale, HiOfficeBuilding, HiBookOpen, HiSparkles, HiCash, HiCube, HiInbox, HiPencilAlt, HiTruck } from 'react-icons/hi';
import AlertsPanel from '../components/AlertsPanel';
import useDashboardAlerts from '../hooks/useDashboardAlerts';
import { useAuth } from '../hooks/useAuth';

const sections = [
  {
    id: 'accounts',
    title: 'Accounts',
    description: 'BPV Manager - Bank Payment Vouchers',
    icon: HiDocumentText,
    path: '/bpv',
    color: 'blue',
    gradient: 'from-blue-500 to-blue-600',
    hoverGradient: 'hover:from-blue-600 hover:to-blue-700',
    iconBg: 'bg-blue-100',
    iconColor: 'text-blue-600',
    disabled: false,
  },
  {
    id: 'attendance',
    title: 'Attendance',
    description: 'Daily Labour & Staff Attendance',
    icon: HiClipboardCheck,
    path: '/attendance',
    color: 'purple',
    gradient: 'from-purple-500 to-purple-600',
    hoverGradient: 'hover:from-purple-600 hover:to-purple-700',
    iconBg: 'bg-purple-100',
    iconColor: 'text-purple-600',
    disabled: false,
  },
  {
    id: 'employees',
    title: 'Employees',
    description: 'Employee Master Data & Salaries',
    icon: HiUserGroup,
    path: '/employees',
    color: 'green',
    gradient: 'from-emerald-500 to-emerald-600',
    hoverGradient: 'hover:from-emerald-600 hover:to-emerald-700',
    iconBg: 'bg-emerald-100',
    iconColor: 'text-emerald-600',
    disabled: false,
  },
  {
    id: 'monthend',
    title: 'Month End',
    description: 'OT Hours & Deductions Entry',
    icon: HiClock,
    path: '/month-end',
    color: 'amber',
    gradient: 'from-amber-500 to-amber-600',
    hoverGradient: 'hover:from-amber-600 hover:to-amber-700',
    iconBg: 'bg-amber-100',
    iconColor: 'text-amber-600',
    disabled: false,
  },
  {
    id: 'payroll',
    title: 'Payroll',
    description: 'Calculate & Export Monthly Payroll',
    icon: HiCurrencyDollar,
    path: '/payroll',
    color: 'orange',
    gradient: 'from-orange-500 to-orange-600',
    hoverGradient: 'hover:from-orange-600 hover:to-orange-700',
    iconBg: 'bg-orange-100',
    iconColor: 'text-orange-600',
    disabled: false,
  },
  {
    id: 'salaries',
    title: 'Salaries',
    description: 'Employee Salary Records',
    icon: HiCurrencyDollar,
    path: '/salaries',
    color: 'indigo',
    gradient: 'from-indigo-500 to-indigo-600',
    hoverGradient: 'hover:from-indigo-600 hover:to-indigo-700',
    iconBg: 'bg-indigo-100',
    iconColor: 'text-indigo-600',
    disabled: false,
  },
  {
    id: 'time-log',
    title: 'Time Log',
    description: 'Site Check-In / Check-Out Times',
    icon: HiLocationMarker,
    path: '/time-log',
    color: 'fuchsia',
    gradient: 'from-fuchsia-500 to-fuchsia-600',
    hoverGradient: 'hover:from-fuchsia-600 hover:to-fuchsia-700',
    iconBg: 'bg-fuchsia-100',
    iconColor: 'text-fuchsia-600',
    disabled: false,
  },
  {
    id: 'site-log',
    title: 'Site Log',
    description: "Labour Daily Sheet from the Engineers",
    icon: HiClipboardList,
    path: '/site-log',
    color: 'lime',
    gradient: 'from-lime-500 to-lime-600',
    hoverGradient: 'hover:from-lime-600 hover:to-lime-700',
    iconBg: 'bg-lime-100',
    iconColor: 'text-lime-600',
    disabled: false,
  },
  {
    id: 'pdc',
    title: 'PDC Tracker',
    description: 'Post-Dated Cheques Management',
    icon: HiCreditCard,
    path: '/pdc',
    color: 'cyan',
    gradient: 'from-cyan-500 to-cyan-600',
    hoverGradient: 'hover:from-cyan-600 hover:to-cyan-700',
    iconBg: 'bg-cyan-100',
    iconColor: 'text-cyan-600',
    disabled: false,
  },
  {
    id: 'cdc',
    title: 'CDC Tracker',
    description: 'Current-Dated Cheques Management',
    icon: HiCreditCard,
    path: '/cdc',
    color: 'rose',
    gradient: 'from-rose-500 to-rose-600',
    hoverGradient: 'hover:from-rose-600 hover:to-rose-700',
    iconBg: 'bg-rose-100',
    iconColor: 'text-rose-600',
    disabled: false,
  },
  {
    id: 'cheque-writer',
    title: 'Cheque Writer',
    description: 'Print a cheque and save its BPV in one step',
    icon: HiCreditCard,
    path: '/cheque-writer',
    color: 'blue',
    gradient: 'from-blue-500 to-blue-600',
    hoverGradient: 'hover:from-blue-600 hover:to-blue-700',
    iconBg: 'bg-blue-100',
    iconColor: 'text-blue-600',
    disabled: false,
  },
  {
    id: 'cheque-release',
    title: 'Cheque Release',
    description: "This month's PDC + CDC cheques, released or not",
    icon: HiCash,
    path: '/cheque-release',
    color: 'emerald',
    gradient: 'from-emerald-500 to-emerald-600',
    hoverGradient: 'hover:from-emerald-600 hover:to-emerald-700',
    iconBg: 'bg-emerald-100',
    iconColor: 'text-emerald-600',
    disabled: false,
  },
  {
    id: 'cheque-signatures',
    title: 'Cheque Signatures',
    description: "Cheques the manager hasn't signed yet",
    icon: HiPencilAlt,
    path: '/cheque-signatures',
    color: 'red',
    gradient: 'from-red-500 to-red-600',
    hoverGradient: 'hover:from-red-600 hover:to-red-700',
    iconBg: 'bg-red-100',
    iconColor: 'text-red-600',
    disabled: false,
  },
  {
    id: 'lpo',
    title: 'LPO Generator',
    description: 'Local Purchase Orders from Quotations',
    icon: HiDocumentText,
    path: '/lpo',
    color: 'teal',
    gradient: 'from-teal-500 to-teal-600',
    hoverGradient: 'hover:from-teal-600 hover:to-teal-700',
    iconBg: 'bg-teal-100',
    iconColor: 'text-teal-600',
    disabled: false,
  },
  {
    id: 'materials',
    title: 'Materials Library',
    description: 'Every material from your LPOs, by category',
    icon: HiCube,
    path: '/materials',
    color: 'sky',
    gradient: 'from-sky-500 to-sky-600',
    hoverGradient: 'hover:from-sky-600 hover:to-sky-700',
    iconBg: 'bg-sky-100',
    iconColor: 'text-sky-600',
    disabled: false,
  },
  {
    id: 'material-requests',
    title: 'Material Requests',
    description: 'What site engineers asked for; material list PDF for supplier quotes',
    icon: HiInbox,
    path: '/material-requests',
    color: 'cyan',
    gradient: 'from-cyan-500 to-cyan-600',
    hoverGradient: 'hover:from-cyan-600 hover:to-cyan-700',
    iconBg: 'bg-cyan-100',
    iconColor: 'text-cyan-600',
    disabled: false,
  },
  {
    id: 'cash-purchases',
    title: 'Cash Purchases',
    description: "Ahmed's invoice photos, the cheque or cash they came from, what is still with him",
    icon: HiCash,
    path: '/cash-purchases',
    color: 'lime',
    gradient: 'from-lime-500 to-lime-600',
    hoverGradient: 'hover:from-lime-600 hover:to-lime-700',
    iconBg: 'bg-lime-100',
    iconColor: 'text-lime-600',
    disabled: false,
  },
  {
    id: 'job-order',
    title: 'Job Order Generator',
    description: 'Work Orders for Subcontractors',
    icon: HiClipboardList,
    path: '/job-order',
    color: 'violet',
    gradient: 'from-violet-500 to-violet-600',
    hoverGradient: 'hover:from-violet-600 hover:to-violet-700',
    iconBg: 'bg-violet-100',
    iconColor: 'text-violet-600',
    disabled: false,
  },
  {
    id: 'payment-cert',
    title: 'Payment Certificates',
    description: 'Certify Subcontractor Monthly Payments',
    icon: HiBadgeCheck,
    path: '/payment-cert',
    color: 'pink',
    gradient: 'from-pink-500 to-pink-600',
    hoverGradient: 'hover:from-pink-600 hover:to-pink-700',
    iconBg: 'bg-pink-100',
    iconColor: 'text-pink-600',
    disabled: false,
  },
  {
    id: 'tax-invoices',
    title: 'Tax Invoices',
    description: 'Received Supplier Invoices & VAT Log',
    icon: HiReceiptTax,
    path: '/tax-invoices',
    color: 'sky',
    gradient: 'from-sky-500 to-sky-600',
    hoverGradient: 'hover:from-sky-600 hover:to-sky-700',
    iconBg: 'bg-sky-100',
    iconColor: 'text-sky-600',
    disabled: false,
  },
  {
    id: 'supplier-ledger',
    title: 'Supplier Ledger',
    description: 'Payables, Ageing & Invoices Due',
    icon: HiScale,
    path: '/supplier-ledger',
    color: 'red',
    gradient: 'from-red-500 to-red-600',
    hoverGradient: 'hover:from-red-600 hover:to-red-700',
    iconBg: 'bg-red-100',
    iconColor: 'text-red-600',
    disabled: false,
  },
  {
    id: 'projects',
    title: 'Projects',
    description: 'Site Balance Sheet: Contract, Received & Spent',
    icon: HiOfficeBuilding,
    path: '/projects',
    color: 'emerald',
    gradient: 'from-emerald-500 to-emerald-600',
    hoverGradient: 'hover:from-emerald-600 hover:to-emerald-700',
    iconBg: 'bg-emerald-100',
    iconColor: 'text-emerald-600',
    disabled: false,
  },
  {
    id: 'client-invoices',
    title: 'Main Contractor Invoices',
    description: 'Our Invoices to Contractors, With PDFs & Cheque Copies',
    icon: HiReceiptTax,
    path: '/client-invoices',
    color: 'emerald',
    gradient: 'from-teal-500 to-teal-600',
    hoverGradient: 'hover:from-teal-600 hover:to-teal-700',
    iconBg: 'bg-teal-100',
    iconColor: 'text-teal-600',
    disabled: false,
  },
  {
    id: 'delivery-orders',
    title: 'Delivery Orders',
    description: 'Signed Delivery Notes & What Is Still to Come per LPO',
    icon: HiTruck,
    path: '/delivery-orders',
    color: 'slate',
    gradient: 'from-slate-500 to-slate-600',
    hoverGradient: 'hover:from-slate-600 hover:to-slate-700',
    iconBg: 'bg-slate-100',
    iconColor: 'text-slate-600',
    disabled: false,
  },
  {
    id: 'credit-form',
    title: 'Credit Application',
    description: 'Supplier Credit Forms, Filled Automatically',
    icon: HiClipboardCheck,
    path: '/credit-form',
    color: 'amber',
    gradient: 'from-amber-500 to-amber-600',
    hoverGradient: 'hover:from-amber-600 hover:to-amber-700',
    iconBg: 'bg-amber-100',
    iconColor: 'text-amber-600',
    disabled: false,
  },
  {
    id: 'assistant',
    title: 'Newell Assistant',
    description: 'Ask About UAE Tax, Payroll & Compliance, Read Files, Checked Answers',
    icon: HiSparkles,
    path: '/assistant',
    color: 'purple',
    gradient: 'from-purple-500 to-indigo-600',
    hoverGradient: 'hover:from-purple-600 hover:to-indigo-700',
    iconBg: 'bg-purple-100',
    iconColor: 'text-purple-600',
    disabled: false,
  },
  {
    id: 'assistant-knowledge',
    title: 'Assistant Knowledge',
    description: "What the Newell Assistant Knows: UAE Tax, Payroll & Newell",
    icon: HiBookOpen,
    path: '/assistant-knowledge',
    color: 'purple',
    gradient: 'from-purple-500 to-indigo-600',
    hoverGradient: 'hover:from-purple-600 hover:to-indigo-700',
    iconBg: 'bg-purple-100',
    iconColor: 'text-purple-600',
    disabled: false,
  },
];

export default function Dashboard() {
  const { alerts, dismissed, dismiss, restore, loading: alertsLoading, checkedAt, refresh, countsByModule } = useDashboardAlerts();
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg">
              <HiChartBar className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-800">Newell Electromechanical Works LLC</h1>
              <p className="text-sm text-slate-500">Management Dashboard</p>
            </div>
            {user && (
              <div className="ml-auto flex flex-wrap justify-end gap-x-4 gap-y-1 text-sm text-slate-600">
                <span className="text-slate-800">{user.name}</span>
                {user.role === 'owner' && <Link to="/users" className="underline hover:text-slate-900">Logins</Link>}
                <button type="button" onClick={logout} className="underline hover:text-slate-900">Log out</button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <AlertsPanel
          alerts={alerts}
          dismissed={dismissed}
          loading={alertsLoading}
          checkedAt={checkedAt}
          onRefresh={refresh}
          onDismiss={dismiss}
          onRestore={restore}
        />

        <div className="mb-8">
          <h2 className="text-xl font-semibold text-slate-700">Select a Module</h2>
          <p className="text-slate-500 mt-1">Choose a section to manage</p>
        </div>

        {/* Section Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {sections.map((section) => {
            const IconComponent = section.icon;
            const badge = countsByModule[section.id];
            if (section.disabled) {
              return (
                <div
                  key={section.id}
                  className="relative bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden"
                >
                  <div className={`h-2 bg-gradient-to-r ${section.gradient}`} />
                  <div className="p-6">
                    <div className={`w-14 h-14 ${section.iconBg} rounded-xl flex items-center justify-center mb-4`}>
                      <IconComponent className={`w-8 h-8 ${section.iconColor}`} />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800 mb-2">{section.title}</h3>
                    <p className="text-slate-500 text-sm">{section.description}</p>
                    <div className="mt-4 flex items-center text-slate-400">
                      <span className="text-sm font-medium">Open</span>
                      <svg className="w-4 h-4 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </div>
                </div>
              );
            }
            return (
              <Link
                key={section.id}
                to={section.path}
                className="group relative bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden transition-all duration-300 hover:shadow-xl hover:scale-[1.02] hover:border-transparent"
              >
                {/* Gradient accent bar */}
                <div className={`h-2 bg-gradient-to-r ${section.gradient}`} />

                {/* Alert count from the "Needs attention" panel */}
                {badge && (
                  <span
                    className={`absolute top-4 right-4 min-w-[1.5rem] h-6 px-2 rounded-full flex items-center justify-center text-xs font-bold text-white shadow ${badge.severity === 'red' ? 'bg-red-500' : 'bg-amber-500'}`}
                    title={`${badge.count} item${badge.count === 1 ? '' : 's'} need attention`}
                  >
                    {badge.count}
                  </span>
                )}

                <div className="p-6">
                  {/* Icon */}
                  <div className={`w-14 h-14 ${section.iconBg} rounded-xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300`}>
                    <IconComponent className={`w-8 h-8 ${section.iconColor}`} />
                  </div>

                  {/* Title & Description */}
                  <h3 className="text-xl font-bold text-slate-800 mb-2">{section.title}</h3>
                  <p className="text-slate-500 text-sm">{section.description}</p>

                  {/* Arrow indicator */}
                  <div className="mt-4 flex items-center text-slate-400 group-hover:text-slate-600 transition-colors">
                    <span className="text-sm font-medium">Open</span>
                    <svg className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </div>
              </Link>
            );
          })}

          {/* Coming Soon Card */}
          <div className="bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200 p-6 flex flex-col items-center justify-center text-center min-h-[200px]">
            <div className="w-14 h-14 bg-slate-100 rounded-xl flex items-center justify-center mb-4">
              <HiCurrencyDollar className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="text-lg font-semibold text-slate-400">More Coming Soon</h3>
            <p className="text-slate-400 text-sm mt-1">Finance, Inventory, Projects...</p>
          </div>
        </div>
      </main>
    </div>
  );
}
