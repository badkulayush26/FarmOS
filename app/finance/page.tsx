'use client';

import { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';

export type FinanceSubTab = 'executive' | 'cost-analysis' | 'ledger' | 'invoices';

export interface SeasonBudget {
  category: string;
  allocated: number;
  actual: number;
  variance: number;
  status: 'Under' | 'Over';
}

export interface FieldCostItem {
  id: string;
  name: string;
  crop: string;
  acres: number;
  labor: number;
  diesel: number;
  machinery: number;
  seedChem: number;
  photo: string;
}

const initialBudgets: SeasonBudget[] = [
  { category: 'Wheat Irrigation', allocated: 850000, actual: 824500, variance: -25500, status: 'Under' },
  { category: 'Mustard Fertilizer', allocated: 420000, actual: 452100, variance: 32100, status: 'Over' },
  { category: 'Equipment Rental', allocated: 280000, actual: 210000, variance: -70000, status: 'Under' },
];

const initialFieldCosts: FieldCostItem[] = [
  {
    id: 'f-1',
    name: 'Tala North',
    crop: 'Wheat',
    acres: 45,
    labor: 4250,
    diesel: 1120,
    machinery: 2300,
    seedChem: 8940,
    photo:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuCtWUhQhNY_iTHaHjnQXMLYSqE8tqx0DdaZYRRJOrgl7-QArnW2YxkmQZkHpqirheiQ-n1zJLIw6tzVdURsJi-QYuck9s01ewGvPdWjFXcQjd9EeSlVnp9-jybmfLEICmPbAyxgakrtiTJ59tkXiiGlL-WJ22ofx8ZGxsRbfwVi4AovEkaUguXzAY7HGiOUn22Lph3KaP2htSEunxR8Xle4m6c1JDVeFOoBTYwyoT6vHQ2NBwzWRClL',
  },
  {
    id: 'f-2',
    name: 'Paharua Ridge',
    crop: 'Mustard',
    acres: 60,
    labor: 5100,
    diesel: 2450,
    machinery: 1900,
    seedChem: 4200,
    photo:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDUl33Gg98ZegDtaFehAQqwGfPNvgLzQMjw8NgFDQ1bb5KLeqC3LSCjZ1YNJpCNKVqg6iollT7-mZWr2uKwPtUcMThQrOHuuSApQHsh16aKv-F29BQ87dJsZRwnPr9wMlFN9vO1RN_KrP45OxygGrKKxiSAs461NGeTRDVOz99eHd69mMU450jbpdfl0aVv2kEXwRkcyMHDwiTD-_W6qcqSgGRK5nPXkokXhHbigKA7PluWzMn5PIKX',
  },
  {
    id: 'f-3',
    name: 'Tarenta Plot',
    crop: 'Gram',
    acres: 30,
    labor: 2800,
    diesel: 980,
    machinery: 1500,
    seedChem: 4520,
    photo:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBKWQ76IDG8yRdv4lK98_lBAEMHbcY1Ism2HLsFumiahq3GmgdiVX7i6clerC-F8bhcmoRj9sWbz7Sj6je48ArUD3xufOMEa5VyclGFKSOZmzWaWTr8LsvMqtc6ZfR6aP0rVB5755Z-Ut10JLx9cWVAhySZ8ST14Qyg7ohGzEC5RNJ-efFxFfF1xhkgLGo-XZ9SCKBEMODO2x8-YBffqr9SDiDH-if79jY4lLz6ZmtIXpEBmB5xYq32',
  },
];

export default function FinancePage() {
  const [activeTab, setActiveTab] = useState<FinanceSubTab>('executive');
  const [expandedFieldId, setExpandedFieldId] = useState<string | null>('f-1');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSeason, setSelectedSeason] = useState('Rabi 2024');
  const [selectedCrop, setSelectedCrop] = useState('All Crops');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showTransactionModal, setShowTransactionModal] = useState(false);

  // New Transaction Form State
  const [txType, setTxType] = useState<'Expense' | 'Revenue'>('Expense');
  const [txCategory, setTxCategory] = useState('Inputs & Fertilizers');
  const [txAmount, setTxAmount] = useState('');
  const [txParty, setTxParty] = useState('');

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleAddTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!txAmount || !txParty) return;

    setShowTransactionModal(false);
    triggerToast(`Logged ${txType} of ₹${Number(txAmount).toLocaleString()} for ${txParty}.`);
    setTxAmount('');
    setTxParty('');
  };

  const handleExportCSV = () => {
    const headers = ['Field Name', 'Crop', 'Acres', 'Labor', 'Diesel', 'Machinery', 'Seed/Chem', 'Total Cost'];
    const rows = initialFieldCosts.map((f) => [
      `"${f.name}"`,
      `"${f.crop}"`,
      `"${f.acres}"`,
      `"$${f.labor}"`,
      `"$${f.diesel}"`,
      `"$${f.machinery}"`,
      `"$${f.seedChem}"`,
      `"$${f.labor + f.diesel + f.machinery + f.seedChem}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `farmos_finance_field_report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerToast('Exported field-wise cost analysis to CSV.');
  };

  const filteredFieldCosts = initialFieldCosts.filter((f) => {
    if (selectedCrop !== 'All Crops' && f.crop !== selectedCrop) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return f.name.toLowerCase().includes(q) || f.crop.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <AppShell
      searchPlaceholder="Search accounts, fields, crops..."
      onSearchChange={(val) => setSearchQuery(val)}
    >
      <div className="flex-1 flex flex-col min-h-[calc(100vh-64px)] relative bg-farm-surface-bright font-body-lg">
        {/* Toast Alert */}
        {toastMsg && (
          <div className="fixed bottom-6 right-6 z-50 bg-farm-on-background text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-white/10 animate-slide-up">
            <span className="material-symbols-outlined text-farm-primary-fixed-dim text-[20px]">check_circle</span>
            <span className="text-sm font-semibold">{toastMsg}</span>
          </div>
        )}

        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 w-full bg-white/80 backdrop-blur-md border-b border-farm-outline-variant/30 flex justify-between items-center h-16 px-8">
          <div className="flex items-center gap-6">
            <h2 className="text-xl font-bold text-farm-on-surface tracking-tight font-headline-md">Hukum&apos;s Farm Finance</h2>
            <nav className="flex gap-4">
              {[
                { id: 'executive', label: 'Executive Dashboard' },
                { id: 'cost-analysis', label: 'Field Cost Analysis' },
                { id: 'ledger', label: 'General Ledger' },
                { id: 'invoices', label: 'Invoices & Payments' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as FinanceSubTab)}
                  className={`text-xs font-bold py-1 transition-colors border-b-2 cursor-pointer ${
                    activeTab === tab.id
                      ? 'text-farm-primary border-farm-primary font-bold'
                      : 'text-farm-secondary border-transparent hover:text-farm-primary'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowTransactionModal(true)}
              className="bg-farm-primary text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-farm-primary/90 transition-all cursor-pointer shadow-sm"
            >
              <span className="material-symbols-outlined text-[16px]">add_circle</span>
              New Transaction
            </button>
          </div>
        </header>

        {/* View 1: Executive Financial Dashboard */}
        {activeTab === 'executive' && (
          <main className="p-8 space-y-6 flex-1 overflow-y-auto">
            {/* Top 3 Stats KPI Row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Net Profit Card */}
              <div className="glass-card bg-white/80 backdrop-blur-md rounded-2xl p-6 border border-farm-outline-variant/30 flex flex-col gap-2 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-bold text-farm-outline uppercase tracking-wider">Net Profit</span>
                  <div className="bg-farm-primary/10 text-farm-primary p-2 rounded-xl">
                    <span className="material-symbols-outlined">payments</span>
                  </div>
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <h2 className="text-4xl font-extrabold text-farm-on-surface font-mono tracking-tight">₹4.2M</h2>
                  <span className="text-farm-primary font-bold text-xs flex items-center">
                    <span className="material-symbols-outlined text-[16px]">trending_up</span> +14.2%
                  </span>
                </div>
                <p className="text-xs font-medium text-farm-outline mt-1">vs. Last Season (Rabi 2023)</p>
              </div>

              {/* Total Revenue Card */}
              <div className="glass-card bg-white/80 backdrop-blur-md rounded-2xl p-6 border border-farm-outline-variant/30 flex flex-col gap-2 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-bold text-farm-outline uppercase tracking-wider">Total Revenue</span>
                  <div className="bg-farm-tertiary-container/20 text-farm-tertiary p-2 rounded-xl">
                    <span className="material-symbols-outlined">show_chart</span>
                  </div>
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <h2 className="text-4xl font-extrabold text-farm-on-surface font-mono tracking-tight">₹8.7M</h2>
                  <span className="text-farm-primary font-bold text-xs flex items-center">
                    <span className="material-symbols-outlined text-[16px]">trending_up</span> +8.5%
                  </span>
                </div>
                <p className="text-xs font-medium text-farm-outline mt-1">Realized Crop Sales</p>
              </div>

              {/* Total Expenses Card */}
              <div className="glass-card bg-white/80 backdrop-blur-md rounded-2xl p-6 border border-farm-outline-variant/30 flex flex-col gap-2 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-bold text-farm-outline uppercase tracking-wider">Total Expenses</span>
                  <div className="bg-farm-error-container/50 text-farm-error p-2 rounded-xl">
                    <span className="material-symbols-outlined">account_balance</span>
                  </div>
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <h2 className="text-4xl font-extrabold text-farm-on-surface font-mono tracking-tight">₹4.5M</h2>
                  <span className="text-farm-error font-bold text-xs flex items-center">
                    <span className="material-symbols-outlined text-[16px]">trending_down</span> -2.1%
                  </span>
                </div>
                <p className="text-xs font-medium text-farm-outline mt-1">Operations & Input Costs</p>
              </div>
            </div>

            {/* Main Charts & Breakdown Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column (8 Spans): Revenue vs Expenses Chart & Season Summary */}
              <div className="lg:col-span-8 flex flex-col gap-6">
                {/* Revenue vs Expenses Chart Card */}
                <div className="bg-white rounded-2xl p-6 border border-farm-outline-variant/30 shadow-sm flex flex-col min-h-[380px]">
                  <div className="flex justify-between items-center mb-6">
                    <div>
                      <h3 className="text-lg font-bold text-farm-on-surface">Revenue vs Expenses</h3>
                      <p className="text-xs text-farm-outline font-medium">Monthly financial flow for current cycle</p>
                    </div>
                    <div className="flex bg-farm-surface-container rounded-lg p-1">
                      <button className="px-3 py-1 bg-white rounded shadow-sm text-xs font-bold text-farm-on-surface">Monthly</button>
                      <button className="px-3 py-1 text-xs font-semibold text-farm-outline">Weekly</button>
                    </div>
                  </div>

                  {/* Bar Chart Representation */}
                  <div className="flex-1 relative flex items-end justify-between gap-4 px-6 pb-10 pt-6">
                    {[
                      { month: 'Oct', revPct: '60%', expPct: '40%' },
                      { month: 'Nov', revPct: '75%', expPct: '35%' },
                      { month: 'Dec', revPct: '45%', expPct: '55%' },
                      { month: 'Jan', revPct: '90%', expPct: '45%' },
                      { month: 'Feb', revPct: '65%', expPct: '42%', active: true, label: '₹1.2M Rev / ₹0.8M Exp' },
                    ].map((bar) => (
                      <div key={bar.month} className="flex-1 flex flex-col items-center gap-1.5 group relative">
                        <div className="w-full flex items-end justify-center gap-1 h-44">
                          <div style={{ height: bar.revPct }} className="w-6 bg-farm-tertiary-container rounded-t-sm group-hover:brightness-110 transition-all" />
                          <div style={{ height: bar.expPct }} className="w-6 bg-farm-primary rounded-t-sm group-hover:brightness-110 transition-all" />
                        </div>
                        {bar.label && (
                          <div className="absolute -top-6 bg-farm-on-background text-white text-[10px] font-mono py-1 px-2 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap shadow-md">
                            {bar.label}
                          </div>
                        )}
                        <span className={`text-xs font-bold mt-2 ${bar.active ? 'text-farm-primary' : 'text-farm-outline'}`}>{bar.month}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-6 mt-4 justify-center">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 bg-farm-tertiary-container rounded-full" />
                      <span className="text-xs font-bold text-farm-outline">Revenue</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 bg-farm-primary rounded-full" />
                      <span className="text-xs font-bold text-farm-outline">Expenses</span>
                    </div>
                  </div>
                </div>

                {/* Season Summary Table */}
                <div className="bg-white rounded-2xl overflow-hidden border border-farm-outline-variant/30 shadow-sm">
                  <div className="p-6 border-b border-farm-outline-variant/20">
                    <h3 className="text-lg font-bold text-farm-on-surface">Rabi Season Comparison</h3>
                    <p className="text-xs text-farm-outline font-medium">Budget vs Actuals as of Feb 2024</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-farm-surface-container-low text-xs font-bold text-farm-outline uppercase tracking-wider">
                        <tr>
                          <th className="p-4">Category</th>
                          <th className="p-4">Allocated Budget</th>
                          <th className="p-4">Actual Spend</th>
                          <th className="p-4">Variance</th>
                          <th className="p-4 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="text-xs font-medium text-farm-on-surface divide-y divide-farm-outline-variant/10">
                        {initialBudgets.map((b) => (
                          <tr key={b.category} className="hover:bg-farm-primary/5 transition-colors">
                            <td className="p-4 font-bold text-farm-on-surface">{b.category}</td>
                            <td className="p-4 font-mono">₹{b.allocated.toLocaleString()}</td>
                            <td className="p-4 font-mono">₹{b.actual.toLocaleString()}</td>
                            <td className={`p-4 font-mono font-bold ${b.variance < 0 ? 'text-farm-primary' : 'text-farm-error'}`}>
                              {b.variance < 0 ? '-' : '+'}₹{Math.abs(b.variance).toLocaleString()}
                            </td>
                            <td className="p-4 text-right">
                              <span
                                className={`px-3 py-1 rounded-full text-[10px] font-bold ${
                                  b.status === 'Under' ? 'bg-farm-primary/10 text-farm-primary' : 'bg-farm-error-container/50 text-farm-error'
                                }`}
                              >
                                {b.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Right Column (4 Spans): Expense Donut & Pending Invoices */}
              <div className="lg:col-span-4 flex flex-col gap-6">
                {/* Donut Breakdown */}
                <div className="bg-white rounded-2xl p-6 border border-farm-outline-variant/30 shadow-sm space-y-4">
                  <h3 className="text-base font-bold text-farm-on-surface">Expense Breakdown</h3>
                  <div className="relative w-44 h-44 mx-auto my-2">
                    <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                      <circle cx="18" cy="18" fill="transparent" r="15.915" stroke="#dae2fd" strokeWidth="3" />
                      <circle cx="18" cy="18" fill="transparent" r="15.915" stroke="#10b981" strokeDasharray="40 60" strokeWidth="3" />
                      <circle cx="18" cy="18" fill="transparent" r="15.915" stroke="#005ac2" strokeDasharray="25 75" strokeDashoffset="-40" strokeWidth="3" />
                      <circle cx="18" cy="18" fill="transparent" r="15.915" stroke="#ff8a65" strokeDasharray="20 80" strokeDashoffset="-65" strokeWidth="3" />
                      <circle cx="18" cy="18" fill="transparent" r="15.915" stroke="#93000a" strokeDasharray="15 85" strokeDashoffset="-85" strokeWidth="3" />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-2xl font-black font-mono text-farm-on-surface">4.5M</span>
                      <span className="text-[10px] font-bold text-farm-outline uppercase">Total INR</span>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2">
                    {[
                      { label: 'Labor', pct: '40%', color: 'bg-[#10b981]' },
                      { label: 'Seeds/Fert', pct: '25%', color: 'bg-[#005ac2]' },
                      { label: 'Fuel', pct: '20%', color: 'bg-[#ff8a65]' },
                      { label: 'Maintenance', pct: '15%', color: 'bg-[#93000a]' },
                    ].map((item) => (
                      <div key={item.label} className="flex justify-between items-center px-2 py-1 rounded-lg hover:bg-farm-surface-container-low transition-colors text-xs font-semibold">
                        <div className="flex items-center gap-2">
                          <div className={`w-3 h-3 ${item.color} rounded-sm`} />
                          <span className="text-farm-on-surface">{item.label}</span>
                        </div>
                        <span className="font-mono font-bold">{item.pct}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Pending Payments Panel */}
                <div className="bg-white rounded-2xl border border-farm-outline-variant/30 shadow-sm flex-1 flex flex-col overflow-hidden">
                  <div className="p-4 border-b border-farm-outline-variant/20 flex justify-between items-center bg-farm-surface-container-low">
                    <h3 className="text-sm font-bold text-farm-on-surface">Pending Payments</h3>
                    <button onClick={() => setActiveTab('invoices')} className="text-xs font-bold text-farm-primary hover:underline">
                      View All
                    </button>
                  </div>

                  <div className="p-4 space-y-3 flex-1">
                    <div className="p-3 bg-farm-surface rounded-xl border border-farm-outline-variant/20 flex items-center justify-between hover:border-farm-primary transition-all cursor-pointer">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-farm-error-container/20 flex items-center justify-center text-farm-error">
                          <span className="material-symbols-outlined text-[18px]">description</span>
                        </div>
                        <div>
                          <p className="text-xs font-bold text-farm-on-surface">AgriCorp Chemicals</p>
                          <p className="text-[10px] text-farm-outline">Due in 4 days</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold font-mono text-farm-on-surface">₹182,400</p>
                        <p className="text-[10px] text-farm-error font-bold uppercase">Critical</p>
                      </div>
                    </div>

                    <div className="p-3 bg-farm-surface rounded-xl border border-farm-outline-variant/20 flex items-center justify-between hover:border-farm-primary transition-all cursor-pointer">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-farm-secondary-container/30 flex items-center justify-center text-farm-secondary">
                          <span className="material-symbols-outlined text-[18px]">engineering</span>
                        </div>
                        <div>
                          <p className="text-xs font-bold text-farm-on-surface">Diesel Supply Co.</p>
                          <p className="text-[10px] text-farm-outline">Due in 12 days</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold font-mono text-farm-on-surface">₹45,200</p>
                        <p className="text-[10px] text-farm-secondary font-bold uppercase">Pending</p>
                      </div>
                    </div>

                    <div className="p-3 bg-farm-surface rounded-xl border border-farm-outline-variant/20 flex items-center justify-between hover:border-farm-primary transition-all cursor-pointer">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-farm-primary/10 flex items-center justify-center text-farm-primary">
                          <span className="material-symbols-outlined text-[18px]">person</span>
                        </div>
                        <div>
                          <p className="text-xs font-bold text-farm-on-surface">Contract Labor Payout</p>
                          <p className="text-[10px] text-farm-outline">Due Today</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold font-mono text-farm-on-surface">₹312,000</p>
                        <p className="text-[10px] text-farm-primary font-bold uppercase">Processing</p>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 pt-0">
                    <div className="bg-farm-on-background rounded-xl p-4 flex items-center justify-between text-white shadow-md">
                      <div>
                        <p className="text-[10px] font-bold uppercase opacity-70">Total Pending</p>
                        <h4 className="text-xl font-bold font-mono">₹539,600</h4>
                      </div>
                      <button
                        onClick={() => triggerToast('Bulk payment process initiated.')}
                        className="bg-white text-farm-on-background rounded-full w-9 h-9 flex items-center justify-center hover:bg-farm-primary hover:text-white transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </main>
        )}

        {/* View 2: Field Cost Analysis */}
        {(activeTab === 'cost-analysis' || activeTab === 'ledger' || activeTab === 'invoices') && (
          <main className="p-8 space-y-6 flex-1 overflow-y-auto">
            {/* Header & Filter Controls */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-farm-outline-variant/20 pb-4">
              <div>
                <h3 className="text-3xl font-extrabold text-farm-on-surface tracking-tight font-headline-lg">Cost Distribution Analysis</h3>
                <p className="text-xs text-farm-outline font-medium mt-1">Detailed breakdown of operational expenditures per plot.</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex bg-white rounded-lg border border-farm-outline-variant/30 p-1 shadow-sm">
                  {['Rabi 2024', 'Kharif 2023'].map((season) => (
                    <button
                      key={season}
                      onClick={() => setSelectedSeason(season)}
                      className={`px-3 py-1.5 text-xs font-bold rounded cursor-pointer transition-colors ${
                        selectedSeason === season ? 'bg-farm-primary text-white shadow-sm' : 'text-farm-outline hover:bg-farm-surface-container'
                      }`}
                    >
                      {season}
                    </button>
                  ))}
                </div>

                <select
                  value={selectedCrop}
                  onChange={(e) => setSelectedCrop(e.target.value)}
                  className="bg-white border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs font-semibold focus:ring-1 focus:ring-farm-primary outline-none shadow-sm"
                >
                  <option>All Crops</option>
                  <option>Wheat</option>
                  <option>Mustard</option>
                  <option>Gram</option>
                </select>

                <button
                  onClick={handleExportCSV}
                  className="flex items-center gap-1.5 px-3 py-2 bg-white border border-farm-outline-variant/40 rounded-lg text-xs font-bold text-farm-on-surface hover:bg-farm-surface-container-low transition-colors shadow-sm cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span>
                  Export CSV Report
                </button>
              </div>
            </div>

            {/* 4 KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="bg-white p-5 rounded-2xl border border-farm-outline-variant/30 shadow-sm space-y-2">
                <p className="text-[11px] font-bold text-farm-outline uppercase tracking-wider">Total Operating Cost</p>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold font-mono text-farm-on-surface">$142,850</span>
                  <span className="text-farm-primary font-bold text-xs">+4.2%</span>
                </div>
                <div className="w-full bg-farm-surface-container h-1.5 rounded-full overflow-hidden">
                  <div className="bg-farm-primary h-full rounded-full" style={{ width: '65%' }} />
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-farm-outline-variant/30 shadow-sm space-y-2">
                <p className="text-[11px] font-bold text-farm-outline uppercase tracking-wider">Avg Cost per Acre</p>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold font-mono text-farm-on-surface">$842.10</span>
                  <span className="text-farm-error font-bold text-xs">-1.5%</span>
                </div>
                <div className="w-full bg-farm-surface-container h-1.5 rounded-full overflow-hidden">
                  <div className="bg-farm-tertiary-container h-full rounded-full" style={{ width: '42%' }} />
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-farm-outline-variant/30 shadow-sm space-y-1">
                <p className="text-[11px] font-bold text-farm-outline uppercase tracking-wider">Highest Cost Factor</p>
                <span className="text-3xl font-extrabold text-farm-on-surface">Chemicals</span>
                <p className="text-xs text-farm-outline font-medium">32% of total budget</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-farm-outline-variant/30 shadow-sm space-y-1">
                <p className="text-[11px] font-bold text-farm-outline uppercase tracking-wider">Efficiency Score</p>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold text-farm-primary">A+</span>
                  <span className="text-xs text-farm-outline font-medium">Top 5%</span>
                </div>
                <p className="text-xs text-farm-outline font-medium">Cost vs. Yield ratio</p>
              </div>
            </div>

            {/* Field Breakdown Expandable Table */}
            <div className="bg-white border border-farm-outline-variant/30 rounded-2xl overflow-hidden shadow-sm">
              <div className="p-4 bg-farm-surface-container-low border-b border-farm-outline-variant/20 flex justify-between items-center">
                <h4 className="text-base font-bold text-farm-on-surface">Field-Wise Expense Breakdown</h4>
                <span className="text-xs font-semibold text-farm-outline">Click row to view field snapshot & sub-ledger</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-farm-surface/50 border-b border-farm-outline-variant/20 text-xs font-bold text-farm-outline uppercase tracking-wider">
                    <tr>
                      <th className="p-4">Field Name</th>
                      <th className="p-4 text-right">Labor Cost</th>
                      <th className="p-4 text-right">Diesel Cost</th>
                      <th className="p-4 text-right">Machinery</th>
                      <th className="p-4 text-right">Seed/Chem</th>
                      <th className="p-4 text-right">Total Cost</th>
                      <th className="p-4 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-farm-outline-variant/10 text-xs font-medium">
                    {filteredFieldCosts.map((field) => {
                      const total = field.labor + field.diesel + field.machinery + field.seedChem;
                      const isExpanded = expandedFieldId === field.id;

                      return (
                        <tr key={field.id} className="group">
                          <td colSpan={7} className="p-0">
                            <div
                              onClick={() => setExpandedFieldId(isExpanded ? null : field.id)}
                              className="flex items-center justify-between p-4 hover:bg-farm-primary/5 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-3 w-1/4">
                                <div className="w-9 h-9 rounded-lg bg-farm-surface-container-high flex items-center justify-center text-farm-primary">
                                  <span className="material-symbols-outlined text-[18px]">potted_plant</span>
                                </div>
                                <div>
                                  <p className="font-bold text-farm-on-surface text-sm">{field.name}</p>
                                  <p className="text-[11px] text-farm-outline">{field.crop} &bull; {field.acres} Acres</p>
                                </div>
                              </div>

                              <div className="font-mono text-right w-24">${field.labor.toLocaleString()}</div>
                              <div className="font-mono text-right w-24">${field.diesel.toLocaleString()}</div>
                              <div className="font-mono text-right w-24">${field.machinery.toLocaleString()}</div>
                              <div className="font-mono text-right w-24">${field.seedChem.toLocaleString()}</div>
                              <div className="font-mono text-right font-bold text-farm-on-surface w-28 text-sm">${total.toLocaleString()}</div>

                              <div className="text-center w-12">
                                <span className={`material-symbols-outlined text-farm-outline group-hover:text-farm-primary transition-transform ${isExpanded ? 'rotate-90' : ''}`}>
                                  chevron_right
                                </span>
                              </div>
                            </div>

                            {/* Drawer Content */}
                            {isExpanded && (
                              <div className="p-6 bg-farm-surface-container-low/40 border-t border-b border-farm-outline-variant/20 grid grid-cols-1 md:grid-cols-3 gap-6 animate-fade-in">
                                <div className="space-y-2">
                                  <h5 className="text-xs font-bold text-farm-primary uppercase tracking-wider">Sowing Activities</h5>
                                  <ul className="space-y-1.5 text-xs">
                                    <li className="flex justify-between"><span>Seed Drill Rental</span> <span className="font-mono font-bold">$1,200</span></li>
                                    <li className="flex justify-between"><span>Certified Seed</span> <span className="font-mono font-bold">$3,400</span></li>
                                    <li className="flex justify-between"><span>Pre-emergent Herbicide</span> <span className="font-mono font-bold">$850</span></li>
                                  </ul>
                                </div>

                                <div className="space-y-2">
                                  <h5 className="text-xs font-bold text-farm-primary uppercase tracking-wider">Maintenance</h5>
                                  <ul className="space-y-1.5 text-xs">
                                    <li className="flex justify-between"><span>Irrigation Labor (x3)</span> <span className="font-mono font-bold">$2,100</span></li>
                                    <li className="flex justify-between"><span>Urea Top Dressing</span> <span className="font-mono font-bold">$1,800</span></li>
                                    <li className="flex justify-between"><span>Pesticide Spray</span> <span className="font-mono font-bold">$920</span></li>
                                  </ul>
                                </div>

                                <div className="space-y-2">
                                  <h5 className="text-xs font-bold text-farm-primary uppercase tracking-wider">Field Snapshot</h5>
                                  <div className="w-full h-24 rounded-xl overflow-hidden border border-farm-outline-variant/30 shadow-sm">
                                    <img src={field.photo} alt={field.name} className="w-full h-full object-cover" />
                                  </div>
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </main>
        )}

        {/* Modal: New Transaction */}
        {showTransactionModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-farm-outline-variant/30 space-y-4">
              <div className="flex justify-between items-center border-b border-farm-outline-variant/20 pb-3">
                <h3 className="text-lg font-bold text-farm-on-surface">Record Financial Transaction</h3>
                <button onClick={() => setShowTransactionModal(false)} className="text-farm-secondary hover:text-farm-on-surface">
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              <form onSubmit={handleAddTransaction} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-farm-secondary uppercase mb-1">Type</label>
                    <select
                      value={txType}
                      onChange={(e) => setTxType(e.target.value as 'Expense' | 'Revenue')}
                      className="w-full bg-farm-surface border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-farm-primary outline-none"
                    >
                      <option value="Expense">Expense</option>
                      <option value="Revenue">Revenue</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-farm-secondary uppercase mb-1">Category</label>
                    <select
                      value={txCategory}
                      onChange={(e) => setTxCategory(e.target.value)}
                      className="w-full bg-farm-surface border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-farm-primary outline-none"
                    >
                      <option>Inputs & Fertilizers</option>
                      <option>Labor & Workforce</option>
                      <option>Equipment & Fuel</option>
                      <option>Crop Sales Revenue</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-farm-secondary uppercase mb-1">Party / Supplier Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. AgriCorp Chemicals"
                    value={txParty}
                    onChange={(e) => setTxParty(e.target.value)}
                    className="w-full bg-farm-surface border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-farm-primary outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-farm-secondary uppercase mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    placeholder="e.g. 45000"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="w-full bg-farm-surface border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-farm-primary outline-none"
                  />
                </div>

                <div className="pt-3 border-t border-farm-outline-variant/20 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowTransactionModal(false)}
                    className="px-4 py-2 bg-farm-surface-container text-farm-on-surface text-xs font-semibold rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-farm-primary text-white text-xs font-bold rounded-lg shadow-md hover:bg-farm-primary/90"
                  >
                    Save Transaction
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
