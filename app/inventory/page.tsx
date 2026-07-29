'use client';

import { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';

export type InventorySubTab =
  | 'overview'
  | 'command-center'
  | 'warehouse-map'
  | 'ledger'
  | 'fuel'
  | 'seeds'
  | 'fertilizers'
  | 'spares';

export interface InventoryItem {
  id: string;
  name: string;
  category: 'Fuel' | 'Seeds' | 'Fertilizer' | 'Chemicals' | 'Spare Parts';
  currentQty: number;
  maxQty: number;
  unit: string;
  status: 'Optimal' | 'Warning' | 'Critical';
  warehouse: string;
  value: number;
}

export interface PurchaseOrder {
  poNumber: string;
  supplier: string;
  date: string;
  amount: number;
  status: 'RECEIVED' | 'PENDING' | 'DRAFT';
}

export interface SiloBin {
  id: string;
  crop: string;
  fillPct: number;
  isHold?: boolean;
}

export interface FloorBin {
  id: string;
  crop: string;
  fillPct: number;
  moisture: string;
  volumeBu: string;
}

const initialStockItems: InventoryItem[] = [
  { id: 'sk-1', name: 'Red Diesel (Fuel)', category: 'Fuel', currentQty: 9500, maxQty: 12000, unit: 'L', status: 'Optimal', warehouse: 'Depot A-12', value: 18050 },
  { id: 'sk-2', name: 'Wheat Seeds (Winter)', category: 'Seeds', currentQty: 45, maxQty: 100, unit: 'Bags', status: 'Critical', warehouse: 'Grain Vault', value: 6750 },
  { id: 'sk-3', name: 'NPK 20-20-20', category: 'Fertilizer', currentQty: 80, maxQty: 120, unit: 'Bags', status: 'Warning', warehouse: 'Main Silo 4', value: 5600 },
  { id: 'sk-4', name: 'Glyphosate Mix', category: 'Chemicals', currentQty: 420, maxQty: 500, unit: 'L', status: 'Optimal', warehouse: 'Chemical Depot 4', value: 12600 },
];

const initialOrders: PurchaseOrder[] = [
  { poNumber: 'PO-2023-0891', supplier: 'Global Agrico Solutions', date: 'Oct 24, 2023', amount: 12450.0, status: 'RECEIVED' },
  { poNumber: 'PO-2023-0902', supplier: 'PetroDynamics Fuel Corp', date: 'Oct 25, 2023', amount: 45200.0, status: 'PENDING' },
  { poNumber: 'PO-2023-0915', supplier: 'BioSeed International', date: 'Oct 27, 2023', amount: 8120.0, status: 'DRAFT' },
  { poNumber: 'PO-2023-0922', supplier: 'Titan Spare Parts Ltd', date: 'Oct 28, 2023', amount: 3440.5, status: 'PENDING' },
];

const initialSilos: SiloBin[] = [
  { id: 'S-01', crop: 'WHEAT', fillPct: 90 },
  { id: 'S-02', crop: 'CORN', fillPct: 45 },
  { id: 'S-03', crop: 'SOY', fillPct: 78 },
  { id: 'S-04', crop: 'WHEAT', fillPct: 12 },
  { id: 'S-05', crop: 'HOLD', fillPct: 0, isHold: true },
  { id: 'S-06', crop: 'CORN', fillPct: 100 },
  { id: 'S-07', crop: 'OATS', fillPct: 60 },
  { id: 'S-08', crop: 'WHEAT', fillPct: 25 },
  { id: 'S-09', crop: 'CORN', fillPct: 95 },
];

// Generate 48 Bins for Warehouse 2D Map
const floorBins: FloorBin[] = Array.from({ length: 48 }, (_, i) => {
  const crops = ['Wheat', 'Corn', 'Soy', 'Barley'];
  const crop = crops[i % crops.length];
  const fillPct = (i * 17) % 95 + 10;
  const moisture = (11.0 + ((i * 3) % 40) / 10).toFixed(1);
  return {
    id: `B-${1000 + i + 1}`,
    crop,
    fillPct,
    moisture,
    volumeBu: `${(fillPct * 140).toLocaleString()} Bu`,
  };
});

export default function InventoryPage() {
  const [activeTab, setActiveTab] = useState<InventorySubTab>('overview');
  const [ledgerSubTab, setLedgerSubTab] = useState<'po' | 'logs'>('po');
  const [stockItems, setStockItems] = useState<InventoryItem[]>(initialStockItems);
  const [orders, setOrders] = useState<PurchaseOrder[]>(initialOrders);
  const [selectedBin, setSelectedBin] = useState<FloorBin>(floorBins[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWarehouse, setSelectedWarehouse] = useState('All Primary Sites');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showOrderModal, setShowOrderModal] = useState(false);

  // Quick Order Form State
  const [orderItemName, setOrderItemName] = useState('Wheat Seeds (Winter)');
  const [orderQty, setOrderQty] = useState(55);
  const [orderSupplier, setOrderSupplier] = useState('BioSeed International');

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const newPO: PurchaseOrder = {
      poNumber: `PO-2023-09${Math.floor(Math.random() * 90 + 10)}`,
      supplier: orderSupplier,
      date: new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
      amount: orderQty * 150,
      status: 'PENDING',
    };

    setOrders([newPO, ...orders]);
    setShowOrderModal(false);
    triggerToast(`Created Purchase Order ${newPO.poNumber} for ${orderQty} units of ${orderItemName}.`);
  };

  const handleExportCSV = () => {
    const headers = ['PO Number', 'Supplier', 'Date', 'Amount', 'Status'];
    const rows = orders.map((o) => [
      `"${o.poNumber}"`,
      `"${o.supplier}"`,
      `"${o.date}"`,
      `"$${o.amount.toFixed(2)}"`,
      `"${o.status}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `farmos_inventory_ledger_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerToast(`Exported ${orders.length} transaction records to CSV.`);
  };

  const filteredItems = stockItems.filter((item) => {
    if (selectedWarehouse !== 'All Primary Sites' && item.warehouse !== selectedWarehouse) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q) || item.warehouse.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <AppShell
      searchPlaceholder="Search SKU, Batch, or Warehouse..."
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

        {/* Top Bar Header */}
        <header className="sticky top-0 z-30 w-full bg-white/80 backdrop-blur-md border-b border-farm-outline-variant/30 flex justify-between items-center h-16 px-8">
          <div className="flex items-center gap-6">
            <h2 className="text-xl font-bold text-farm-on-surface tracking-tight font-headline-md">Inventory & Warehouse ERP</h2>
            <nav className="flex gap-4">
              {[
                { id: 'overview', label: 'Inventory Overview' },
                { id: 'command-center', label: 'Terminal West Command' },
                { id: 'warehouse-map', label: 'Warehouse Map (2D Grid)' },
                { id: 'ledger', label: 'Transaction Ledger' },
                { id: 'fuel', label: 'Fuel' },
                { id: 'seeds', label: 'Seeds' },
                { id: 'fertilizers', label: 'Fertilizers' },
                { id: 'spares', label: 'Spare Parts' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as InventorySubTab)}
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
              onClick={() => triggerToast('Warehouse data synchronized with CloudHub.')}
              className="bg-farm-primary text-white px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 hover:bg-farm-primary/90 transition-all cursor-pointer shadow-sm"
            >
              <span className="material-symbols-outlined text-[16px]">sync</span>
              Sync Data
            </button>
            <button
              onClick={() => setShowOrderModal(true)}
              className="bg-farm-primary-container text-farm-on-primary-container px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 hover:opacity-90 transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">add_shopping_cart</span>
              Order Supplies
            </button>
          </div>
        </header>

        {/* View 1: Inventory Overview (Command Center) */}
        {activeTab === 'overview' && (
          <main className="p-8 space-y-6 flex-1 overflow-y-auto">
            {/* Dashboard Header Filters */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-farm-outline-variant/20 pb-4">
              <div>
                <h1 className="text-3xl font-extrabold text-farm-on-surface tracking-tight font-headline-lg">Inventory Overview</h1>
                <p className="text-xs font-medium text-farm-on-surface-variant mt-1">Real-time supply chain and stock monitoring for Farm Cluster Alpha.</p>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-farm-outline uppercase mb-1">Warehouse Location</span>
                  <select
                    value={selectedWarehouse}
                    onChange={(e) => setSelectedWarehouse(e.target.value)}
                    className="bg-white border border-farm-outline-variant/40 text-xs font-semibold px-3 py-2 rounded-lg focus:ring-1 focus:ring-farm-primary outline-none"
                  >
                    <option>All Primary Sites</option>
                    <option>Depot A-12</option>
                    <option>Grain Vault</option>
                    <option>Main Silo 4</option>
                    <option>Chemical Depot 4</option>
                  </select>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-farm-outline uppercase mb-1">Date Range</span>
                  <div className="flex items-center bg-white border border-farm-outline-variant/40 rounded-lg px-3 py-2 gap-2 text-xs font-medium">
                    <span className="material-symbols-outlined text-[16px] text-farm-outline">calendar_today</span>
                    <span>Oct 01 - Oct 31, 2023</span>
                  </div>
                </div>
              </div>
            </div>

            {/* KPI Cards 4 Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-white border border-farm-outline-variant/30 p-5 rounded-2xl shadow-sm hover:shadow-md transition-shadow space-y-2">
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-bold text-farm-outline uppercase tracking-wider">Total Inventory Value</span>
                  <span className="material-symbols-outlined text-farm-primary text-[20px]">payments</span>
                </div>
                <div className="text-3xl font-extrabold font-mono text-farm-on-surface">$452,890.00</div>
                <div className="flex items-center gap-1 text-xs text-farm-primary font-bold">
                  <span className="material-symbols-outlined text-[14px]">trending_up</span>
                  <span>+4.2% from last month</span>
                </div>
              </div>

              <div className="bg-white border border-farm-outline-variant/30 p-5 rounded-2xl shadow-sm hover:shadow-md transition-shadow space-y-2">
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-bold text-farm-outline uppercase tracking-wider">Low Stock Alerts</span>
                  <span className="material-symbols-outlined text-farm-error text-[20px]">warning</span>
                </div>
                <div className="text-3xl font-extrabold font-mono text-farm-error">08 Items</div>
                <div className="flex items-center gap-1 text-xs text-farm-error font-bold">
                  <span className="material-symbols-outlined text-[14px]">priority_high</span>
                  <span>Requires immediate action</span>
                </div>
              </div>

              <div className="bg-white border border-farm-outline-variant/30 p-5 rounded-2xl shadow-sm hover:shadow-md transition-shadow space-y-2">
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-bold text-farm-outline uppercase tracking-wider">Active POs</span>
                  <span className="material-symbols-outlined text-farm-secondary text-[20px]">local_shipping</span>
                </div>
                <div className="text-3xl font-extrabold font-mono text-farm-on-surface">12 Pending</div>
                <div className="flex items-center gap-1 text-xs text-farm-outline font-medium">
                  <span className="material-symbols-outlined text-[14px]">schedule</span>
                  <span>Expected within 48h</span>
                </div>
              </div>

              <div className="bg-white border border-farm-outline-variant/30 p-5 rounded-2xl shadow-sm hover:shadow-md transition-shadow space-y-2">
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-bold text-farm-outline uppercase tracking-wider">Consumption Trend</span>
                  <span className="material-symbols-outlined text-farm-on-surface-variant text-[20px]">bar_chart</span>
                </div>
                <div className="text-3xl font-extrabold font-mono text-farm-on-surface">-12% Usage</div>
                <div className="flex items-center gap-1 text-xs text-farm-primary font-bold">
                  <span className="material-symbols-outlined text-[14px]">check_circle</span>
                  <span>Efficiency target met</span>
                </div>
              </div>
            </div>

            {/* Bento Grid: Stock Level Dynamics & Critical Alerts */}
            <div className="grid grid-cols-12 gap-6">
              {/* Left Column (8 Spans): Stock Gauges & Transactions */}
              <div className="col-span-12 lg:col-span-8 space-y-6">
                <section className="bg-white border border-farm-outline-variant/30 rounded-2xl p-6 shadow-sm space-y-6">
                  <div className="flex justify-between items-center">
                    <h2 className="text-xl font-bold text-farm-on-surface">Stock Level Dynamics</h2>
                    <button onClick={() => setActiveTab('ledger')} className="text-xs font-bold text-farm-primary hover:underline">
                      View Detailed Ledger &rarr;
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {filteredItems.map((item) => {
                      const pct = Math.round((item.currentQty / item.maxQty) * 100);
                      const isCrit = item.status === 'Critical';
                      const isWarn = item.status === 'Warning';

                      return (
                        <div key={item.id} className="space-y-2.5 p-4 bg-farm-surface-container-low/40 rounded-xl border border-farm-outline-variant/20">
                          <div className="flex justify-between items-center">
                            <div className="flex items-center gap-2">
                              <span className={`material-symbols-outlined ${isCrit ? 'text-farm-error' : isWarn ? 'text-farm-secondary' : 'text-farm-primary'}`}>
                                {item.category === 'Fuel' ? 'ev_station' : item.category === 'Seeds' ? 'grass' : item.category === 'Fertilizer' ? 'science' : 'biotech'}
                              </span>
                              <span className={`font-bold text-sm ${isCrit ? 'text-farm-error' : 'text-farm-on-surface'}`}>{item.name}</span>
                            </div>
                            <span className={`font-mono font-bold text-xs ${isCrit ? 'text-farm-error' : 'text-farm-primary'}`}>
                              {item.currentQty} / {item.maxQty} {item.unit}
                            </span>
                          </div>

                          <div className="w-full h-3.5 bg-farm-surface-container rounded-full overflow-hidden flex border border-farm-outline-variant/30">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                isCrit ? 'bg-farm-error' : isWarn ? 'bg-farm-secondary-container' : 'bg-farm-primary-container'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <div className="flex justify-between text-[10px] font-bold text-farm-outline uppercase tracking-wider">
                            <span>{isCrit ? 'Critical' : 'Empty'}</span>
                            <span className={isCrit ? 'text-farm-error font-bold' : ''}>{pct}% ({isCrit ? 'REORDER NOW' : 'Capacity'})</span>
                            <span>Full</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Recent Transactions Table */}
                <section className="bg-white border border-farm-outline-variant/30 rounded-2xl overflow-hidden shadow-sm">
                  <div className="p-4 bg-farm-surface-container-low border-b border-farm-outline-variant/20 flex justify-between items-center">
                    <h3 className="text-base font-bold text-farm-on-surface">Recent Inventory Movements</h3>
                    <div className="flex gap-2">
                      <button onClick={handleExportCSV} className="px-3 py-1.5 bg-white border border-farm-outline-variant/30 rounded-lg text-xs font-bold hover:bg-farm-surface-container">
                        Export CSV
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-farm-surface/50 border-b border-farm-outline-variant/20 text-xs font-bold text-farm-outline uppercase tracking-wider">
                        <tr>
                          <th className="p-3">Type</th>
                          <th className="p-3">Item Name</th>
                          <th className="p-3">Warehouse</th>
                          <th className="p-3 text-right">Qty</th>
                          <th className="p-3">User</th>
                          <th className="p-3 text-right">Timestamp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-farm-outline-variant/10 text-xs font-medium">
                        <tr className="hover:bg-farm-surface-container-low/40">
                          <td className="p-3"><span className="px-2 py-0.5 rounded text-[10px] font-bold bg-green-100 text-green-800">IN (PO#882)</span></td>
                          <td className="p-3 font-bold text-farm-on-surface">Red Diesel</td>
                          <td className="p-3 text-farm-outline">Depot A-12</td>
                          <td className="p-3 text-right font-mono font-bold text-farm-primary">+2,500 L</td>
                          <td className="p-3 font-bold">M. Aris</td>
                          <td className="p-3 text-right font-mono text-farm-outline">Oct 24, 08:32</td>
                        </tr>
                        <tr className="hover:bg-farm-surface-container-low/40">
                          <td className="p-3"><span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">OUT (Usage)</span></td>
                          <td className="p-3 font-bold text-farm-on-surface">NPK Fertilizer</td>
                          <td className="p-3 text-farm-outline">Main Silo 4</td>
                          <td className="p-3 text-right font-mono font-bold text-farm-secondary">-12 Bags</td>
                          <td className="p-3 font-bold">S. Chen</td>
                          <td className="p-3 text-right font-mono text-farm-outline">Oct 24, 07:15</td>
                        </tr>
                        <tr className="hover:bg-farm-surface-container-low/40">
                          <td className="p-3"><span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">OUT (Usage)</span></td>
                          <td className="p-3 font-bold text-farm-on-surface">Wheat Seeds</td>
                          <td className="p-3 text-farm-outline">Grain Vault</td>
                          <td className="p-3 text-right font-mono font-bold text-farm-secondary">-25 Bags</td>
                          <td className="p-3 font-bold">R. Taylor</td>
                          <td className="p-3 text-right font-mono text-farm-outline">Oct 23, 16:45</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>

              {/* Right Column (4 Spans): Critical Alerts & Satellite Traffic Map */}
              <div className="col-span-12 lg:col-span-4 space-y-6">
                <section className="bg-white border border-farm-error/30 rounded-2xl overflow-hidden shadow-lg shadow-farm-error/5 flex flex-col">
                  <div className="p-4 bg-farm-error-container text-farm-on-error-container flex items-center gap-2 font-bold text-xs uppercase tracking-wider border-b border-farm-error/20">
                    <span className="material-symbols-outlined text-[20px]">priority_high</span>
                    <span>Critical Stock Alerts (2)</span>
                  </div>

                  <div className="p-5 space-y-4">
                    <div className="p-4 bg-farm-surface-container-low/40 border border-farm-outline-variant/30 rounded-xl space-y-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="text-[10px] font-bold text-farm-error uppercase tracking-wider">Stock Level: 45%</div>
                          <div className="font-bold text-sm text-farm-on-surface">Wheat Seeds (Winter)</div>
                        </div>
                        <span className="bg-farm-error-container text-farm-on-error-container text-[10px] font-bold px-2 py-0.5 rounded-full">Urgent</span>
                      </div>
                      <p className="text-xs text-farm-outline font-medium">Minimum threshold (60 Bags) breached. Seeding window closes in 14 days.</p>
                      <button
                        onClick={() => {
                          setOrderItemName('Wheat Seeds (Winter)');
                          setOrderQty(55);
                          setShowOrderModal(true);
                        }}
                        className="w-full bg-farm-primary text-white py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 hover:bg-farm-primary/90 transition-colors shadow-sm cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">shopping_cart</span>
                        Quick Buy: 55 Bags
                      </button>
                    </div>

                    <div className="p-4 bg-farm-surface-container-low/40 border border-farm-outline-variant/30 rounded-xl space-y-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="text-[10px] font-bold text-farm-secondary uppercase tracking-wider">Stock Level: 67%</div>
                          <div className="font-bold text-sm text-farm-on-surface">NPK Fertilizer</div>
                        </div>
                        <span className="bg-farm-secondary-container text-farm-on-secondary-container text-[10px] font-bold px-2 py-0.5 rounded-full">Monitor</span>
                      </div>
                      <p className="text-xs text-farm-outline font-medium">Forecasted consumption high for next 10 days. Reorder advised within 48h.</p>
                      <button
                        onClick={() => triggerToast('Supplier quotation requested for NPK 20-20-20.')}
                        className="w-full bg-farm-surface-container text-farm-on-surface py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 hover:bg-farm-surface-container-high transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">request_quote</span>
                        Request Quote
                      </button>
                    </div>

                    <div className="pt-2">
                      <span className="text-[10px] font-bold text-farm-outline uppercase tracking-wider mb-2 block">Warehouse Location Traffic</span>
                      <div className="h-44 w-full rounded-xl border border-farm-outline-variant/30 overflow-hidden relative shadow-sm">
                        <img
                          src="https://lh3.googleusercontent.com/aida-public/AB6AXuDpfrpMNjlbCqV8YCyXGzbG1KYwv0s-g5L1HnnTM0F856Mg2dQsgk4kJgLq0uvH22Z2tG6BMH-d7upY6sMWvREf2MWfe3nHUDzKvRHTpn5TKE48w0NHwkQFHCBRVak9OawG0OHB0sGxyNq6z0Ycx4EROt5309wPqa_PT6mpwtqHJL7U19EvPG_PC3n68fuCDHr296lH3_O-eXMVi7WQX9j1eS7Lcj7f9CQa-MUc4gMcMN5awNj8oRiw"
                          alt="Warehouse Satellite Imagery"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-black/10 flex items-center justify-center">
                          <div className="p-2.5 bg-white/90 backdrop-blur-md rounded-full shadow-xl border border-farm-primary/30 animate-pulse">
                            <span className="material-symbols-outlined text-farm-primary text-[24px]">location_on</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </main>
        )}

        {/* View 2: Terminal West Command Center */}
        {activeTab === 'command-center' && (
          <main className="p-8 space-y-6 flex-1 overflow-y-auto">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-farm-outline-variant/20 pb-4">
              <div>
                <p className="text-[10px] font-bold text-farm-primary tracking-widest uppercase">Operations Live</p>
                <h2 className="text-3xl font-extrabold text-farm-on-surface">Terminal West Command</h2>
              </div>
              <div className="flex gap-4 items-center">
                <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-farm-outline-variant/30 rounded-lg text-xs font-mono">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>SYSTEMS NOMINAL</span>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-farm-outline-variant/30 rounded-lg text-xs font-mono">
                  <span className="material-symbols-outlined text-sm">schedule</span>
                  <span>LAST SYNC: 14:32:05</span>
                </div>
                <button
                  onClick={() => triggerToast('Dispatch order generated for Terminal West.')}
                  className="px-4 py-2 bg-farm-primary text-white text-xs font-bold rounded-lg shadow-sm hover:bg-farm-primary/90"
                >
                  Dispatch
                </button>
              </div>
            </div>

            {/* Silo Capacity Grid */}
            <div className="grid grid-cols-12 gap-6">
              <section className="col-span-12 lg:col-span-8 bg-white border border-farm-outline-variant/30 rounded-2xl p-6 shadow-sm space-y-6">
                <div className="flex justify-between items-center border-b border-farm-outline-variant/20 pb-4">
                  <h3 className="text-sm font-bold text-farm-on-surface flex items-center gap-2">
                    <span className="material-symbols-outlined text-farm-primary">analytics</span>
                    Global Silo Bin Capacity Tracking
                  </h3>
                  <span className="text-xs font-bold text-farm-on-surface">84.2% Total Utilization</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                  {initialSilos.map((silo) => (
                    <div
                      key={silo.id}
                      onClick={() => triggerToast(`Selected ${silo.id} (${silo.crop}). Current Fill: ${silo.fillPct}%.`)}
                      className={`aspect-square bg-slate-800 border border-slate-700 rounded-xl flex flex-col items-center justify-center p-2 relative overflow-hidden group cursor-pointer hover:border-farm-primary transition-all`}
                    >
                      {!silo.isHold ? (
                        <div
                          className="absolute bottom-0 left-0 w-full bg-farm-primary transition-all duration-500"
                          style={{ height: `${silo.fillPct}%` }}
                        />
                      ) : (
                        <div className="absolute inset-0 bg-amber-500/20" />
                      )}
                      <span className="relative z-10 font-mono text-xs font-bold text-white">{silo.id}</span>
                      <span className="relative z-10 text-[9px] font-bold text-white/80">{silo.crop}</span>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-farm-outline-variant/20">
                  <div className="p-3 bg-farm-surface-container-low rounded-xl border border-farm-outline-variant/20">
                    <p className="text-[10px] font-bold text-farm-outline uppercase">Total Capacity</p>
                    <p className="text-xl font-bold font-mono text-farm-on-surface">Sufficient</p>
                  </div>
                  <div className="p-3 bg-farm-surface-container-low rounded-xl border border-farm-outline-variant/20">
                    <p className="text-[10px] font-bold text-farm-outline uppercase">Available Air</p>
                    <p className="text-xl font-bold font-mono text-farm-primary">High</p>
                  </div>
                  <div className="p-3 bg-farm-surface-container-low rounded-xl border border-farm-outline-variant/20">
                    <p className="text-[10px] font-bold text-farm-outline uppercase">Active Transfers</p>
                    <p className="text-xl font-bold font-mono text-farm-on-surface">0 UNITS</p>
                  </div>
                </div>
              </section>

              {/* Quality Dashboard Sidebar */}
              <section className="col-span-12 lg:col-span-4 space-y-6">
                <div className="bg-white border border-farm-outline-variant/30 rounded-2xl p-6 shadow-sm space-y-6">
                  <h3 className="text-xs font-bold text-farm-outline uppercase tracking-wider border-b border-farm-outline-variant/20 pb-3">
                    Quality Metrics (Moisture %)
                  </h3>
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between text-xs font-bold mb-1">
                        <span>Stored Wheat</span>
                        <span className="font-mono text-farm-primary">12.4%</span>
                      </div>
                      <div className="h-3 w-full bg-farm-surface-container rounded-full overflow-hidden flex">
                        <div className="h-full bg-blue-400" style={{ width: '25%' }} />
                        <div className="h-full bg-emerald-500" style={{ width: '50%' }} />
                        <div className="h-full bg-amber-500" style={{ width: '25%' }} />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs font-bold mb-1">
                        <span>Yellow Corn #2</span>
                        <span className="font-mono text-amber-600">15.1%</span>
                      </div>
                      <div className="h-3 w-full bg-farm-surface-container rounded-full overflow-hidden flex">
                        <div className="h-full bg-blue-400" style={{ width: '33%' }} />
                        <div className="h-full bg-emerald-500" style={{ width: '33%' }} />
                        <div className="h-full bg-amber-500" style={{ width: '34%' }} />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-farm-outline-variant/30 rounded-2xl overflow-hidden shadow-sm">
                  <div className="p-4 bg-farm-surface-container-low border-b border-farm-outline-variant/20 flex justify-between items-center">
                    <h3 className="text-xs font-bold text-farm-on-surface uppercase tracking-wider">Quality Alert Log</h3>
                    <span className="bg-farm-error-container text-farm-on-error-container text-[10px] font-bold px-2 py-0.5 rounded-full">2 CRITICAL</span>
                  </div>
                  <div className="divide-y divide-farm-outline-variant/10 text-xs">
                    <div className="p-3 flex gap-3 hover:bg-farm-surface-container-low/40">
                      <span className="material-symbols-outlined text-farm-error text-xl">warning</span>
                      <div>
                        <p className="font-bold text-farm-on-surface">Lot #772-B Moisture Surge</p>
                        <p className="text-[10px] text-farm-outline font-mono">Silo S-05 | 16.2% DETECTED</p>
                      </div>
                    </div>
                    <div className="p-3 flex gap-3 hover:bg-farm-surface-container-low/40">
                      <span className="material-symbols-outlined text-amber-600 text-xl">info</span>
                      <div>
                        <p className="font-bold text-farm-on-surface">Cleaning required Silo S-09</p>
                        <p className="text-[10px] text-farm-outline font-mono">Scheduled after Dispatch 44</p>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </main>
        )}

        {/* View 3: Warehouse Map (2D Grid Inspector) */}
        {activeTab === 'warehouse-map' && (
          <main className="flex-1 flex overflow-hidden">
            <div className="flex-1 overflow-auto p-6 bg-farm-surface-container-low/30">
              <div className="flex justify-between items-center mb-4">
                <span className="text-xs font-mono font-bold text-farm-outline uppercase tracking-wider">
                  Floor Plan 01 // Sector Alpha (48 Storage Bins)
                </span>
                <div className="flex items-center gap-4 text-xs font-bold">
                  <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-farm-primary" /> Low Fill</div>
                  <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Moderate</div>
                  <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-farm-error" /> Critical (&gt;75%)</div>
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-8 gap-2">
                {floorBins.map((bin) => {
                  const isCrit = bin.fillPct > 75;
                  const isWarn = bin.fillPct > 30 && bin.fillPct <= 75;

                  return (
                    <div
                      key={bin.id}
                      onClick={() => setSelectedBin(bin)}
                      className={`p-3 rounded-xl border bg-white flex flex-col justify-between cursor-pointer transition-all hover:scale-105 hover:shadow-md ${
                        selectedBin.id === bin.id ? 'border-2 border-farm-primary shadow-lg ring-2 ring-farm-primary/20' : 'border-farm-outline-variant/30'
                      }`}
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-mono text-[10px] font-bold text-farm-outline">{bin.id}</span>
                        {isCrit && <span className="material-symbols-outlined text-xs text-farm-error animate-pulse">warning</span>}
                      </div>
                      <div className="text-center py-2">
                        <div className="text-[10px] font-bold uppercase text-farm-on-surface">{bin.crop}</div>
                        <div className="text-xl font-bold font-mono text-farm-on-surface">{bin.fillPct}%</div>
                      </div>
                      <div className="w-full h-1.5 bg-farm-surface-container rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${isCrit ? 'bg-farm-error' : isWarn ? 'bg-amber-500' : 'bg-farm-primary'}`}
                          style={{ width: `${bin.fillPct}%` }}
                        />
                      </div>
                      <div className="flex justify-between mt-1 text-[9px] font-mono text-farm-outline">
                        <span>Moist</span>
                        <span className="font-bold">{bin.moisture}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Side Detail Inspector */}
            <aside className="w-80 border-l border-farm-outline-variant/30 bg-white flex flex-col p-6 space-y-6 shrink-0 shadow-lg">
              <div className="border-b border-farm-outline-variant/20 pb-4">
                <span className="bg-farm-primary text-white px-2.5 py-1 rounded text-xs font-mono font-bold">{selectedBin.id}</span>
                <h3 className="text-xl font-bold text-farm-on-surface mt-2">{selectedBin.crop} Storage</h3>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-farm-surface-container-low rounded-xl border border-farm-outline-variant/20">
                  <span className="block text-[10px] font-bold text-farm-outline uppercase">Volume</span>
                  <span className="text-base font-bold font-mono text-farm-on-surface">{selectedBin.volumeBu}</span>
                </div>
                <div className="p-3 bg-farm-surface-container-low rounded-xl border border-farm-outline-variant/20">
                  <span className="block text-[10px] font-bold text-farm-outline uppercase">Moisture</span>
                  <span className="text-base font-bold font-mono text-farm-primary">{selectedBin.moisture}%</span>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-bold text-farm-outline uppercase tracking-wider">Moisture Equilibrium Gauge</h4>
                <div className="w-full bg-farm-surface-container h-3 rounded-full overflow-hidden flex relative">
                  <div className="h-full bg-amber-400" style={{ width: '30%' }} />
                  <div className="h-full bg-emerald-500" style={{ width: '40%' }} />
                  <div className="h-full bg-farm-error" style={{ width: '30%' }} />
                </div>
                <div className="flex justify-between text-[9px] font-mono text-farm-outline">
                  <span>Dry (&lt;10%)</span>
                  <span className="font-bold text-farm-primary">Optimal (12-14%)</span>
                  <span>Wet (&gt;16%)</span>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <h4 className="text-xs font-bold text-farm-outline uppercase tracking-wider">Recent Lot History</h4>
                <div className="space-y-2">
                  <div className="p-3 border border-farm-outline-variant/30 rounded-xl bg-farm-surface-container-low/40 space-y-1">
                    <div className="flex justify-between items-center text-xs font-mono font-bold">
                      <span>#LOT-A2984-Z</span>
                      <span className="text-farm-outline text-[10px]">Oct 12, 2023</span>
                    </div>
                    <p className="text-xs text-farm-on-surface font-medium">Primary Intake: East Gate Terminal</p>
                  </div>
                </div>
              </div>

              <button
                onClick={() => triggerToast(`Exported Warehouse Scale Ticket for ${selectedBin.id}.`)}
                className="w-full mt-auto bg-farm-on-background text-white py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 hover:bg-farm-on-background/90 shadow-md cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">print</span>
                Export Scale Ticket
              </button>
            </aside>
          </main>
        )}

        {/* View 4: Transaction Ledger (PO & Consumption Logs) */}
        {(activeTab === 'ledger' || activeTab === 'fuel' || activeTab === 'seeds' || activeTab === 'fertilizers' || activeTab === 'spares') && (
          <main className="p-8 space-y-6 flex-1 overflow-y-auto">
            <div className="flex justify-between items-center border-b border-farm-outline-variant/20 pb-4">
              <div>
                <h1 className="text-3xl font-extrabold text-farm-on-surface tracking-tight font-headline-lg">Transaction History & Ledger</h1>
                <p className="text-xs text-farm-outline font-medium mt-1">Audit and track all resource movements and purchase orders across the enterprise.</p>
              </div>
              <button
                onClick={handleExportCSV}
                className="px-4 py-2 bg-farm-surface-container text-farm-primary font-bold text-xs rounded-lg border border-farm-outline-variant/30 hover:bg-farm-surface-container-high transition-colors flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]">download</span>
                Export Ledger CSV
              </button>
            </div>

            {/* Summary Charts Bento Row */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Spending by Category */}
              <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-farm-outline-variant/30 shadow-sm space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-xs font-bold text-farm-outline uppercase tracking-wider">Spending by Category</h3>
                    <p className="text-2xl font-bold font-mono text-farm-primary mt-1">
                      $142,500.00 <span className="text-xs font-normal text-farm-on-surface-variant">+12% vs LY</span>
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-3 h-3 rounded-full bg-farm-primary" />
                    <span className="w-3 h-3 rounded-full bg-farm-secondary" />
                    <span className="w-3 h-3 rounded-full bg-farm-tertiary" />
                  </div>
                </div>

                <div className="h-44 flex items-end gap-4 px-2 pt-2">
                  {[
                    { cat: 'FUEL', pct: '80%', color: 'bg-farm-primary' },
                    { cat: 'SEEDS', pct: '60%', color: 'bg-farm-secondary' },
                    { cat: 'FERT', pct: '45%', color: 'bg-farm-tertiary' },
                    { cat: 'CHEM', pct: '30%', color: 'bg-farm-primary-fixed-dim' },
                    { cat: 'OTHER', pct: '20%', color: 'bg-farm-outline' },
                  ].map((bar) => (
                    <div key={bar.cat} className="flex-1 flex flex-col items-center gap-2">
                      <div className="w-full bg-farm-surface-container rounded-t-sm flex items-end justify-center h-32">
                        <div style={{ height: bar.pct }} className={`w-full ${bar.color} rounded-t-sm transition-all hover:brightness-110`} />
                      </div>
                      <span className="text-[10px] font-bold text-farm-outline">{bar.cat}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Consumption by Machine */}
              <div className="lg:col-span-5 bg-farm-primary text-white p-6 rounded-2xl shadow-lg flex flex-col justify-between space-y-4">
                <h3 className="text-xs font-bold text-farm-primary-fixed-dim uppercase tracking-wider">Consumption by Heavy Machinery</h3>
                <div className="space-y-4">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span>Powertrac 60 HP</span>
                      <span className="font-mono">4,200 L</span>
                    </div>
                    <div className="w-full bg-white/20 h-2 rounded-full overflow-hidden">
                      <div className="bg-white h-full rounded-full" style={{ width: '85%' }} />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span>Massey Ferguson 45 HP</span>
                      <span className="font-mono">2,850 L</span>
                    </div>
                    <div className="w-full bg-white/20 h-2 rounded-full overflow-hidden">
                      <div className="bg-white h-full rounded-full" style={{ width: '58%' }} />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span>Powertrac Orchard 28 HP</span>
                      <span className="font-mono">1,120 L</span>
                    </div>
                    <div className="w-full bg-white/20 h-2 rounded-full overflow-hidden">
                      <div className="bg-white h-full rounded-full" style={{ width: '24%' }} />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Dual Tab Content Section */}
            <section className="bg-white rounded-2xl border border-farm-outline-variant/30 shadow-sm flex flex-col overflow-hidden">
              <div className="flex border-b border-farm-outline-variant/20 px-6 pt-4 gap-8">
                <button
                  onClick={() => setLedgerSubTab('po')}
                  className={`pb-3 text-xs font-bold border-b-2 cursor-pointer transition-colors ${
                    ledgerSubTab === 'po' ? 'border-farm-primary text-farm-primary' : 'border-transparent text-farm-outline hover:text-farm-on-surface'
                  }`}
                >
                  PURCHASE ORDERS
                </button>
                <button
                  onClick={() => setLedgerSubTab('logs')}
                  className={`pb-3 text-xs font-bold border-b-2 cursor-pointer transition-colors ${
                    ledgerSubTab === 'logs' ? 'border-farm-primary text-farm-primary' : 'border-transparent text-farm-outline hover:text-farm-on-surface'
                  }`}
                >
                  CONSUMPTION LOGS
                </button>
              </div>

              {ledgerSubTab === 'po' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-farm-surface-container-low text-xs font-bold text-farm-outline uppercase tracking-wider">
                      <tr>
                        <th className="p-4">PO#</th>
                        <th className="p-4">Supplier</th>
                        <th className="p-4">Date</th>
                        <th className="p-4 text-right">Total Amount</th>
                        <th className="p-4 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-farm-outline-variant/10 text-xs font-medium">
                      {orders.map((po) => (
                        <tr key={po.poNumber} className="hover:bg-farm-surface-container-low/40 transition-colors">
                          <td className="p-4 font-mono font-bold text-farm-primary">{po.poNumber}</td>
                          <td className="p-4 font-bold text-farm-on-surface">{po.supplier}</td>
                          <td className="p-4 text-farm-outline">{po.date}</td>
                          <td className="p-4 text-right font-mono font-bold text-farm-on-surface">${po.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                          <td className="p-4 text-center">
                            <span
                              className={`px-3 py-1 rounded-full text-[10px] font-bold ${
                                po.status === 'RECEIVED'
                                  ? 'bg-green-100 text-green-800'
                                  : po.status === 'PENDING'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-farm-surface-container-highest text-farm-on-surface-variant'
                              }`}
                            >
                              {po.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center text-farm-outline text-xs font-medium">
                  Showing detailed consumption telemetry logs for active field operations.
                </div>
              )}
            </section>
          </main>
        )}

        {/* Modal: Order Supplies */}
        {showOrderModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-farm-outline-variant/30 space-y-4">
              <div className="flex justify-between items-center border-b border-farm-outline-variant/20 pb-3">
                <h3 className="text-lg font-bold text-farm-on-surface">Order Supplies / Create PO</h3>
                <button onClick={() => setShowOrderModal(false)} className="text-farm-secondary hover:text-farm-on-surface">
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              <form onSubmit={handleCreateOrder} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-farm-secondary uppercase mb-1">Item / SKU</label>
                  <input
                    type="text"
                    required
                    value={orderItemName}
                    onChange={(e) => setOrderItemName(e.target.value)}
                    className="w-full bg-farm-surface border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-farm-primary outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-farm-secondary uppercase mb-1">Quantity</label>
                    <input
                      type="number"
                      min={1}
                      value={orderQty}
                      onChange={(e) => setOrderQty(Number(e.target.value))}
                      className="w-full bg-farm-surface border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-farm-primary outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-farm-secondary uppercase mb-1">Supplier</label>
                    <select
                      value={orderSupplier}
                      onChange={(e) => setOrderSupplier(e.target.value)}
                      className="w-full bg-farm-surface border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-farm-primary outline-none"
                    >
                      <option value="BioSeed International">BioSeed International</option>
                      <option value="Global Agrico Solutions">Global Agrico Solutions</option>
                      <option value="PetroDynamics Fuel Corp">PetroDynamics Fuel Corp</option>
                      <option value="Titan Spare Parts Ltd">Titan Spare Parts Ltd</option>
                    </select>
                  </div>
                </div>

                <div className="pt-3 border-t border-farm-outline-variant/20 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowOrderModal(false)}
                    className="px-4 py-2 bg-farm-surface-container text-farm-on-surface text-xs font-semibold rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-farm-primary text-white text-xs font-bold rounded-lg shadow-md hover:bg-farm-primary/90"
                  >
                    Issue Purchase Order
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
