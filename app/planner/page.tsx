'use client';

import { useState, useMemo } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { fieldNames, machinery, workers } from '@/lib/farmos-data';

export type ViewMode = 'calendar' | 'timeline' | 'kanban' | 'list';
export type OperationType = 'Cultivation' | 'Sowing' | 'Spraying' | 'Irrigation' | 'Harvesting' | 'Maintenance';
export type OperationStatus = 'backlog' | 'scheduled' | 'in_progress' | 'completed';

export interface PlannerOperation {
  id: string;
  title: string;
  type: OperationType;
  status: OperationStatus;
  dayNumber: number; // 1-30 for Sept 2024
  dateStr: string;
  startTime: string; // e.g. "08:00"
  endTime: string; // e.g. "15:00"
  startHour: number; // 6 to 22 for Gantt timeline grid
  durationHours: number; // 1 to 12
  fieldSector: string;
  assetName: string;
  assetCode: string;
  operatorName: string;
  operatorAvatar?: string;
  isCritical?: boolean;
}

const initialOperations: PlannerOperation[] = [
  {
    id: 'op-1',
    title: 'Irrigate Tala',
    type: 'Irrigation',
    status: 'in_progress',
    dayNumber: 1,
    dateStr: 'Today',
    startTime: '08:00',
    endTime: '14:00',
    startHour: 8,
    durationHours: 6,
    fieldSector: 'Tala',
    assetName: 'Motor 1',
    assetCode: '#MTR-01',
    operatorName: 'Bheekam',
    operatorAvatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAjkiI9nMWwkbIpDcME2M2RAaFkdmzv8eWXRKmiEuKrGkxI_UHFt4gx_uprr767VZSOs5IRLVI5fy2FsLh6qgGePEg_Nz1sw07XK-FLvzoToxSJLd1cT_bhRKbvh5JChzuSmZAEsZczzs4qhmZDofHrqDfL1XWgdhTEegPVVVDVOXwg1uZTiCPm2u76yffStU-ZXdAPpZp5OOlTxnwqs2xVdFcX4fhhviuVAvuGhzDVdTjO3U4bv1Hs',
  },
  {
    id: 'op-2',
    title: 'Soybean monitoring - DP Wala',
    type: 'Spraying',
    status: 'scheduled',
    dayNumber: 3,
    dateStr: 'Tomorrow',
    startTime: '07:00',
    endTime: '16:00',
    startHour: 7,
    durationHours: 9,
    fieldSector: 'DP Wala',
    assetName: 'Pump sprayer',
    assetCode: '#SPR-01',
    operatorName: 'Vicky',
    operatorAvatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuD_sz1fLMChI7MUGTz_ny99uYGmCar7dcL4rPHXmykGObENZkZPXpf0HhaGFS3t1_oShDOSB7ra-8RRbxUubKK6AugZIet8ytD0op7l4Y5D9Ec-f0X2tNEov7QDjciZo_QTCajIIOr-WzVKYWfuX0joD1jBTRurgqRU8K0tlQDCVCLfpf_kXDolnLwlnNc43_2ApnQAEU0URtYX03OIN8IvKP3k8L7q119J0UFoKszwE6tt8Gzd5GZD',
  },
  {
    id: 'op-3',
    title: 'Cultivate Gulliya patch',
    type: 'Cultivation',
    status: 'completed',
    dayNumber: 5,
    dateStr: 'This week',
    startTime: '09:00',
    endTime: '12:00',
    startHour: 9,
    durationHours: 3,
    fieldSector: 'Gulliya',
    assetName: 'Powertrac 60 HP',
    assetCode: '#TRC-60',
    operatorName: 'Bheekam',
  },
  {
    id: 'op-4',
    title: 'Repair Motor 2',
    type: 'Maintenance',
    status: 'in_progress',
    dayNumber: 5,
    dateStr: 'This week',
    startTime: '08:00',
    endTime: '17:00',
    startHour: 8,
    durationHours: 9,
    fieldSector: 'Irrigation line',
    assetName: 'Motor 2',
    assetCode: '#MTR-02',
    operatorName: 'Vicky',
    operatorAvatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDaMWNVmUzUVryujNPMFTBtIy2okwhD4mv6u9SoKSap5hIQH7VWk82URbtEyik7iqQ5mu3Y9kCJNp0Eq3QuqTGs-zC4V_Sk4BIzstAUKZM67ebbXANR9zPc8FInBQMdaXAH4eqohtNMTKLV8LXjhTBLW8uxDESalgfH1XFTwHmBptF8GuddQ9NvZtXpYLHmN5FjR3mN-flJj2oINXBToN3zW3KnkgJDMrzBuITrzkbE-5u6EgqvZqh0',
  },
  {
    id: 'op-5',
    title: 'Diesel refill and tank check',
    type: 'Maintenance',
    status: 'backlog',
    dayNumber: 6,
    dateStr: 'Sept 6, 2024',
    startTime: '06:00',
    endTime: '12:00',
    startHour: 6,
    durationHours: 6,
    fieldSector: 'Diesel storage',
    assetName: '220 L tanks',
    assetCode: '#DSL',
    operatorName: 'Bheekam',
    isCritical: true,
  },
  {
    id: 'op-6',
    title: 'Prepare normal seed drill',
    type: 'Sowing',
    status: 'scheduled',
    dayNumber: 12,
    dateStr: 'This week',
    startTime: '10:00',
    endTime: '15:00',
    startHour: 10,
    durationHours: 5,
    fieldSector: 'Main yard',
    assetName: 'Normal seed drill',
    assetCode: '#SD-01',
    operatorName: 'Vicky',
  },
  {
    id: 'op-7',
    title: 'Winter crop planning',
    type: 'Sowing',
    status: 'scheduled',
    dayNumber: 18,
    dateStr: 'Next season',
    startTime: '08:00',
    endTime: '13:00',
    startHour: 8,
    durationHours: 5,
    fieldSector: 'All cultivated fields',
    assetName: 'Seed drills',
    assetCode: '#SD',
    operatorName: 'Bheekam',
  },
];

const typeBadgeMap: Record<OperationType, { bg: string; text: string; border: string; icon: string }> = {
  Cultivation: { bg: 'bg-farm-primary-container text-white', text: 'text-white', border: 'border-farm-primary', icon: 'agriculture' },
  Sowing: { bg: 'bg-farm-primary-container text-white', text: 'text-white', border: 'border-farm-primary', icon: 'grain' },
  Spraying: { bg: 'bg-amber-500/20 text-amber-900', text: 'text-amber-700', border: 'border-amber-500', icon: 'sprinkler' },
  Irrigation: { bg: 'bg-farm-tertiary-container/20 text-farm-on-tertiary-container', text: 'text-farm-tertiary', border: 'border-farm-tertiary', icon: 'water_drop' },
  Harvesting: { bg: 'bg-farm-primary-container text-white', text: 'text-white', border: 'border-farm-primary', icon: 'agriculture' },
  Maintenance: { bg: 'bg-farm-error-container/20 text-farm-on-error-container', text: 'text-farm-error', border: 'border-farm-error', icon: 'warning' },
};

export default function PlannerPage() {
  const [view, setView] = useState<ViewMode>('calendar');
  const [operations, setOperations] = useState<PlannerOperation[]>(initialOperations);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDay, setSelectedDay] = useState<number | null>(6); // Default highlight day 6
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [quickCreateDay, setQuickCreateDay] = useState(1);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Form State
  const [formType, setFormType] = useState<OperationType>('Cultivation');
  const [formSector, setFormSector] = useState(fieldNames[0]);
  const [formAsset, setFormAsset] = useState(machinery[0].name);
  const [formOperator, setFormOperator] = useState(workers[0].name);
  const [formStartTime, setFormStartTime] = useState('08:00');
  const [formEndTime, setFormEndTime] = useState('17:00');

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const filteredOps = useMemo(() => {
    if (!searchQuery.trim()) return operations;
    const q = searchQuery.toLowerCase();
    return operations.filter(
      (op) =>
        op.title.toLowerCase().includes(q) ||
        op.fieldSector.toLowerCase().includes(q) ||
        op.assetName.toLowerCase().includes(q) ||
        op.operatorName.toLowerCase().includes(q) ||
        op.type.toLowerCase().includes(q)
    );
  }, [operations, searchQuery]);

  const handleOpenQuickCreate = (dayNum: number) => {
    setQuickCreateDay(dayNum);
    setShowQuickCreate(true);
  };

  const handleSaveOperation = (e: React.FormEvent) => {
    e.preventDefault();
    const startH = parseInt(formStartTime.split(':')[0], 10) || 8;
    const endH = parseInt(formEndTime.split(':')[0], 10) || 17;
    const duration = Math.max(1, endH - startH);

    const newOp: PlannerOperation = {
      id: `op-custom-${Date.now()}`,
      title: `${formType} - ${formSector}`,
      type: formType,
      status: 'scheduled',
      dayNumber: quickCreateDay,
      dateStr: `Sept ${quickCreateDay}, 2024`,
      startTime: formStartTime,
      endTime: formEndTime,
      startHour: startH,
      durationHours: duration,
      fieldSector: formSector,
      assetName: formAsset,
      assetCode: `#ASSET-${Math.floor(100 + Math.random() * 900)}`,
      operatorName: formOperator,
    };

    setOperations((prev) => [...prev, newOp]);
    setShowQuickCreate(false);
    triggerToast(`Created operation: ${newOp.title} for Sept ${quickCreateDay}`);
  };

  const handleMoveStatus = (opId: string, newStatus: OperationStatus) => {
    setOperations((prev) =>
      prev.map((op) => (op.id === opId ? { ...op, status: newStatus } : op))
    );
    triggerToast('Operation status updated!');
  };

  return (
    <AppShell
      searchPlaceholder="Search operations, fields, machinery, or team..."
      onSearchChange={(val) => setSearchQuery(val)}
    >
      <div className="p-8 flex-1 min-h-[calc(100vh-64px)] flex flex-col gap-6 relative">
        {/* Toast Alert */}
        {toastMsg && (
          <div className="fixed bottom-6 right-6 z-50 bg-farm-on-background text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-white/10 animate-slide-up">
            <span className="material-symbols-outlined text-farm-primary-fixed-dim text-[20px]">check_circle</span>
            <span className="text-sm font-semibold">{toastMsg}</span>
          </div>
        )}

        {/* Top Header & View Switcher */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <nav className="flex items-center gap-1.5 text-farm-outline text-xs uppercase tracking-widest mb-1">
              <span>Operations</span>
              <span className="material-symbols-outlined text-[14px]">chevron_right</span>
              <span className="text-farm-primary font-bold">Daily Planner</span>
            </nav>
            <h2 className="text-headline-lg font-bold text-farm-on-surface tracking-tight" style={{ fontSize: '32px', lineHeight: '40px' }}>
              Daily Planner
            </h2>
            <p className="text-farm-on-surface-variant text-sm mt-1">
              Manage and schedule field operations for Central Region Hub.
            </p>
          </div>

          {/* View Switcher Pills */}
          <div className="flex items-center bg-farm-surface-container-low p-1 rounded-xl border border-farm-outline-variant/40 shadow-sm">
            {(['calendar', 'timeline', 'kanban', 'list'] as ViewMode[]).map((m) => (
              <button
                key={m}
                onClick={() => setView(m)}
                className={`px-4 py-2 font-label-md text-xs font-bold rounded-lg capitalize transition-all cursor-pointer ${
                  view === m
                    ? 'bg-white shadow-sm text-farm-primary font-bold'
                    : 'text-farm-on-surface-variant hover:text-farm-on-surface hover:bg-farm-surface-container-high/50'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* View Component Render */}
        {view === 'calendar' && (
          <CalendarView
            operations={filteredOps}
            onDateClick={handleOpenQuickCreate}
            selectedDay={selectedDay}
            setSelectedDay={setSelectedDay}
          />
        )}

        {view === 'timeline' && <TimelineView operations={filteredOps} />}

        {view === 'kanban' && (
          <KanbanView operations={filteredOps} onMoveStatus={handleMoveStatus} />
        )}

        {view === 'list' && (
          <ListView
            operations={filteredOps}
            onMoveStatus={handleMoveStatus}
            onQuickCreate={() => handleOpenQuickCreate(6)}
          />
        )}

        {/* Quick Create Modal / Popover */}
        {showQuickCreate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
            <div className="bg-white border border-farm-outline-variant/30 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
              <div className="flex justify-between items-center border-b border-farm-outline-variant/20 pb-3">
                <h4 className="text-lg font-bold text-farm-on-surface">
                  Quick Create Operation (Sept {quickCreateDay}, 2024)
                </h4>
                <button
                  onClick={() => setShowQuickCreate(false)}
                  className="text-farm-on-surface-variant hover:text-farm-on-surface p-1 rounded-lg"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>

              <form onSubmit={handleSaveOperation} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-farm-on-surface-variant uppercase tracking-wider mb-1">
                    Operation Type
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as OperationType)}
                    className="w-full bg-farm-surface-container-low border border-farm-outline-variant/40 rounded-lg text-sm py-2 px-3 focus:ring-1 focus:ring-farm-primary outline-none"
                  >
                    <option value="Cultivation">Cultivation</option>
                    <option value="Sowing">Sowing</option>
                    <option value="Spraying">Spraying</option>
                    <option value="Irrigation">Irrigation</option>
                    <option value="Harvesting">Harvesting</option>
                    <option value="Maintenance">Equipment Maintenance</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-farm-on-surface-variant uppercase tracking-wider mb-1">
                    Field / Sector
                  </label>
                  <select
                    value={formSector}
                    onChange={(e) => setFormSector(e.target.value)}
                    className="w-full bg-farm-surface-container-low border border-farm-outline-variant/40 rounded-lg text-sm py-2 px-3 focus:ring-1 focus:ring-farm-primary outline-none"
                  >
                    {fieldNames.slice(0, 8).map((field) => (
                      <option key={field} value={field}>{field}</option>
                    ))}
                    <option value="Main yard">Main yard</option>
                    <option value="Diesel storage">Diesel storage</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-farm-on-surface-variant uppercase tracking-wider mb-1">
                      Assigned Machinery
                    </label>
                    <select
                      value={formAsset}
                      onChange={(e) => setFormAsset(e.target.value)}
                      className="w-full bg-farm-surface-container-low border border-farm-outline-variant/40 rounded-lg text-sm py-2 px-3 focus:ring-1 focus:ring-farm-primary outline-none"
                    >
                      {machinery.map((item) => (
                        <option key={item.name} value={item.name}>{item.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-farm-on-surface-variant uppercase tracking-wider mb-1">
                      Lead Operator
                    </label>
                    <select
                      value={formOperator}
                      onChange={(e) => setFormOperator(e.target.value)}
                      className="w-full bg-farm-surface-container-low border border-farm-outline-variant/40 rounded-lg text-sm py-2 px-3 focus:ring-1 focus:ring-farm-primary outline-none"
                    >
                      {workers.map((worker) => (
                        <option key={worker.name} value={worker.name}>{worker.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-farm-on-surface-variant uppercase tracking-wider mb-1">
                      Start Time
                    </label>
                    <input
                      type="time"
                      value={formStartTime}
                      onChange={(e) => setFormStartTime(e.target.value)}
                      className="w-full bg-farm-surface-container-low border border-farm-outline-variant/40 rounded-lg text-sm py-2 px-3 focus:ring-1 focus:ring-farm-primary outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-farm-on-surface-variant uppercase tracking-wider mb-1">
                      End Time
                    </label>
                    <input
                      type="time"
                      value={formEndTime}
                      onChange={(e) => setFormEndTime(e.target.value)}
                      className="w-full bg-farm-surface-container-low border border-farm-outline-variant/40 rounded-lg text-sm py-2 px-3 focus:ring-1 focus:ring-farm-primary outline-none font-mono"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-farm-outline-variant/20 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowQuickCreate(false)}
                    className="px-4 py-2 bg-farm-surface-container text-farm-on-surface text-xs font-semibold rounded-lg hover:bg-farm-surface-container-high"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-farm-primary text-white text-xs font-bold rounded-lg hover:bg-farm-primary/90 shadow-md"
                  >
                    Save Operation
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

/* ==========================================================================
   Calendar View Component
   ========================================================================== */
function CalendarView({
  operations,
  onDateClick,
  selectedDay,
  setSelectedDay,
}: {
  operations: PlannerOperation[];
  onDateClick: (dayNum: number) => void;
  selectedDay: number | null;
  setSelectedDay: (day: number | null) => void;
}) {
  const daysHeader = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // Sept 2024 starts on Sunday (day 1)
  const daysInSept = 30;

  return (
    <div className="space-y-4">
      {/* Calendar Controls & Month Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <h3 className="text-2xl font-bold text-farm-on-surface tracking-tight">September 2024</h3>
          <div className="flex items-center gap-1">
            <button className="p-1.5 hover:bg-white rounded-lg border border-farm-outline-variant/40 transition-colors shadow-sm">
              <span className="material-symbols-outlined text-[20px]">chevron_left</span>
            </button>
            <button className="p-1.5 hover:bg-white rounded-lg border border-farm-outline-variant/40 transition-colors shadow-sm">
              <span className="material-symbols-outlined text-[20px]">chevron_right</span>
            </button>
          </div>
          <button
            onClick={() => setSelectedDay(6)}
            className="px-3 py-1.5 border border-farm-outline-variant/40 rounded-lg text-xs font-semibold hover:bg-white transition-colors bg-farm-surface"
          >
            Today
          </button>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3 px-3 py-1.5 bg-white border border-farm-outline-variant/30 rounded-xl shadow-sm">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-farm-primary-container" />
              <span className="text-xs font-medium text-farm-on-surface-variant">Harvesting</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-farm-tertiary-container" />
              <span className="text-xs font-medium text-farm-on-surface-variant">Irrigation</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-amber-500" />
              <span className="text-xs font-medium text-farm-on-surface-variant">Fertilization</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-farm-error" />
              <span className="text-xs font-medium text-farm-on-surface-variant">Maintenance</span>
            </div>
          </div>
        </div>
      </div>

      {/* Grid Container */}
      <div className="bg-white border border-farm-outline-variant/30 rounded-2xl overflow-hidden shadow-sm flex flex-col min-h-[680px]">
        {/* Days Header */}
        <div className="grid grid-cols-7 border-b border-farm-outline-variant/20 bg-farm-surface-container-low/50">
          {daysHeader.map((d) => (
            <div key={d} className="py-2.5 text-center text-xs font-bold text-farm-on-surface-variant uppercase tracking-wider border-r last:border-r-0 border-farm-outline-variant/20">
              {d}
            </div>
          ))}
        </div>

        {/* Dates Grid (7 columns x 5 rows) */}
        <div className="grid grid-cols-7 flex-1 auto-rows-fr">
          {/* Previous Month Padding Days */}
          {[28, 29, 30, 31].map((pDay) => (
            <div key={`prev-${pDay}`} className="p-3 border-r border-b border-farm-outline-variant/10 bg-farm-surface-bright/50 text-farm-outline-variant/40 select-none">
              <span className="text-xs font-mono">{pDay}</span>
            </div>
          ))}

          {/* Current Month Days (1..30) */}
          {Array.from({ length: daysInSept }).map((_, idx) => {
            const dayNum = idx + 1;
            const dayOps = operations.filter((op) => op.dayNumber === dayNum);
            const isToday = dayNum === 6;

            return (
              <div
                key={dayNum}
                onClick={() => onDateClick(dayNum)}
                className={`p-2.5 border-r border-b border-farm-outline-variant/20 relative cursor-pointer transition-all group hover:bg-farm-surface-container-low/40 ${
                  isToday ? 'bg-farm-surface-container-high/20' : ''
                }`}
              >
                <div className="flex justify-between items-center mb-1">
                  <span
                    className={`text-xs font-mono font-bold ${
                      isToday
                        ? 'text-farm-primary ring-2 ring-farm-primary-container px-1.5 py-0.5 rounded bg-white shadow-sm'
                        : 'text-farm-on-surface'
                    }`}
                  >
                    {dayNum}
                  </span>
                  {dayOps.some((o) => o.isCritical) && (
                    <span className="w-2 h-2 rounded-full bg-farm-error animate-pulse" title="Critical Alert" />
                  )}
                </div>

                {/* Operations Pills inside cell */}
                <div className="space-y-1 mt-1">
                  {dayOps.map((op) => {
                    const badge = typeBadgeMap[op.type];
                    return (
                      <div
                        key={op.id}
                        className={`px-2 py-1 rounded border text-[11px] font-medium flex items-center gap-1.5 truncate shadow-2xs ${badge.bg} ${badge.border}`}
                        title={`${op.title} (${op.startTime} - ${op.endTime})`}
                      >
                        <span className="material-symbols-outlined text-[12px] shrink-0">{badge.icon}</span>
                        <span className="truncate">{op.title}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   Timeline / Gantt View Component
   ========================================================================== */
function TimelineView({ operations }: { operations: PlannerOperation[] }) {
  const timeSlots = ['06:00', '07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00'];

  const assetsList = [
    { name: 'Powertrac 60 HP', code: 'Primary tractor', icon: 'agriculture' },
    { name: 'Massey Ferguson 45 HP', code: 'General tractor', icon: 'agriculture' },
    { name: 'Powertrac Orchard 28 HP', code: 'Orchard tractor', icon: 'agriculture' },
    { name: 'Motor 1', code: 'Irrigation motor', icon: 'water_drop' },
  ];

  return (
    <div className="space-y-6">
      {/* Sub Stats Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-farm-outline-variant/30 p-4 rounded-xl shadow-sm">
          <p className="text-xs text-farm-outline uppercase tracking-wider font-semibold">Active Units</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-farm-on-surface">18/24</span>
            <span className="text-xs text-farm-primary font-bold">+2 from yesterday</span>
          </div>
        </div>

        <div className="bg-white border border-farm-outline-variant/30 p-4 rounded-xl shadow-sm">
          <p className="text-xs text-farm-outline uppercase tracking-wider font-semibold">Critical Alerts</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-farm-error">03</span>
            <span className="text-xs text-farm-error font-medium">Maintenance required</span>
          </div>
        </div>

        <div className="bg-white border border-farm-outline-variant/30 p-4 rounded-xl shadow-sm">
          <p className="text-xs text-farm-outline uppercase tracking-wider font-semibold">Est. Completion</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-farm-on-surface">19:30</span>
            <span className="text-xs text-farm-outline font-medium">On track</span>
          </div>
        </div>

        <div className="bg-white border border-farm-outline-variant/30 p-4 rounded-xl shadow-sm">
          <p className="text-xs text-farm-outline uppercase tracking-wider font-semibold">Weather Window</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-farm-tertiary">Optimal</span>
            <span className="text-xs text-farm-outline font-medium">Wind 4mph NW</span>
          </div>
        </div>
      </div>

      {/* Gantt Chart Grid */}
      <div className="bg-white border border-farm-outline-variant/30 rounded-2xl overflow-hidden shadow-sm flex">
        {/* Left Asset List Column */}
        <div className="w-64 border-r border-farm-outline-variant/30 shrink-0 bg-white">
          <div className="h-12 border-b border-farm-outline-variant/30 flex items-center px-4 bg-farm-surface-container-low font-bold text-xs text-farm-outline uppercase tracking-wider">
            Resources & Ground Teams
          </div>
          <div className="divide-y divide-farm-outline-variant/10">
            {assetsList.map((asset) => (
              <div key={asset.name} className="h-20 flex items-center px-4 hover:bg-farm-surface-container-low/30 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-farm-primary/10 text-farm-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">{asset.icon}</span>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-farm-on-surface">{asset.name}</p>
                    <p className="text-xs text-farm-outline">{asset.code}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Timeline Horizontal Scrollable Columns */}
        <div className="flex-1 overflow-x-auto relative bg-farm-surface/40">
          {/* Hour Headers */}
          <div className="h-12 border-b border-farm-outline-variant/30 flex items-center bg-farm-surface-container-low" style={{ minWidth: '1700px' }}>
            {timeSlots.map((slot) => (
              <div key={slot} className="w-[100px] text-center border-r border-farm-outline-variant/20 text-xs font-bold text-farm-outline font-mono">
                {slot}
              </div>
            ))}
          </div>

          {/* Timeline Asset Tracks */}
          <div style={{ minWidth: '1700px' }} className="divide-y divide-farm-outline-variant/10">
            {assetsList.map((asset) => {
              const matchedOps = operations.filter((o) => o.assetName.includes(asset.name.split(' ')[0]));

              return (
                <div key={asset.name} className="h-20 relative flex items-center">
                  {/* Grid Lines */}
                  <div className="absolute inset-0 flex pointer-events-none">
                    {timeSlots.map((slot) => (
                      <div key={slot} className="w-[100px] border-r border-farm-outline-variant/10 h-full" />
                    ))}
                  </div>

                  {/* Operational Timeline Bars */}
                  {matchedOps.map((op) => {
                    const leftOffset = Math.max(0, (op.startHour - 6) * 100);
                    const widthPx = op.durationHours * 100;
                    const badge = typeBadgeMap[op.type];

                    return (
                      <div
                        key={op.id}
                        style={{ left: `${leftOffset}px`, width: `${widthPx}px` }}
                        className={`absolute h-12 rounded-xl p-3 shadow-md flex items-center justify-between border ${badge.bg} ${badge.border} cursor-pointer transition-all hover:scale-[1.01] hover:z-20`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span className="material-symbols-outlined text-[16px]">{badge.icon}</span>
                          <span className="text-xs font-bold truncate">{op.title}</span>
                        </div>
                        <span className="text-[10px] font-mono font-semibold shrink-0 opacity-80">{op.startTime} - {op.endTime}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   Kanban View Component
   ========================================================================== */
function KanbanView({
  operations,
  onMoveStatus,
}: {
  operations: PlannerOperation[];
  onMoveStatus: (id: string, newStatus: OperationStatus) => void;
}) {
  const columns: { status: OperationStatus; label: string; bg: string }[] = [
    { status: 'backlog', label: 'Backlog / Pending', bg: 'bg-amber-500/10 text-amber-700' },
    { status: 'scheduled', label: 'Scheduled', bg: 'bg-farm-tertiary-container/20 text-farm-tertiary' },
    { status: 'in_progress', label: 'In Progress', bg: 'bg-farm-primary-container/20 text-farm-primary' },
    { status: 'completed', label: 'Completed', bg: 'bg-emerald-500/20 text-emerald-800' },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
      {columns.map((col) => {
        const colOps = operations.filter((op) => op.status === col.status);

        return (
          <div key={col.status} className="bg-white border border-farm-outline-variant/30 rounded-2xl p-4 shadow-sm flex flex-col space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-farm-outline-variant/20">
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${col.bg}`}>{col.label}</span>
              <span className="text-xs font-mono font-bold text-farm-outline">{colOps.length}</span>
            </div>

            <div className="space-y-3 flex-1 overflow-y-auto">
              {colOps.map((op) => {
                const badge = typeBadgeMap[op.type];
                return (
                  <div
                    key={op.id}
                    className="p-4 rounded-xl border border-farm-outline-variant/20 bg-white shadow-sm hover:shadow-md transition-all space-y-3"
                  >
                    <div className="flex justify-between items-start">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${badge.bg}`}>{op.type}</span>
                      <span className="text-[11px] font-mono text-farm-outline">{op.startTime}</span>
                    </div>

                    <h4 className="text-sm font-bold text-farm-on-surface">{op.title}</h4>

                    <div className="text-xs text-farm-on-surface-variant space-y-1">
                      <p className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[14px]">map</span>
                        {op.fieldSector}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[14px]">agriculture</span>
                        {op.assetName}
                      </p>
                    </div>

                    {/* Move controls */}
                    <div className="pt-2 border-t border-farm-outline-variant/10 flex justify-between items-center text-[11px]">
                      <span className="text-farm-outline font-medium">{op.operatorName}</span>
                      <select
                        value={op.status}
                        onChange={(e) => onMoveStatus(op.id, e.target.value as OperationStatus)}
                        className="bg-farm-surface text-[10px] font-bold rounded border border-farm-outline-variant/30 py-0.5 px-1 focus:ring-1 focus:ring-farm-primary outline-none"
                      >
                        <option value="backlog">Backlog</option>
                        <option value="scheduled">Scheduled</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                  </div>
                );
              })}

              {colOps.length === 0 && (
                <div className="py-8 text-center border-2 border-dashed border-farm-outline-variant/20 rounded-xl">
                  <p className="text-xs text-farm-outline font-medium">No operations</p>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ==========================================================================
   List View Component
   ========================================================================== */
function ListView({
  operations,
  onMoveStatus,
  onQuickCreate,
}: {
  operations: PlannerOperation[];
  onMoveStatus: (id: string, newStatus: OperationStatus) => void;
  onQuickCreate: () => void;
}) {
  return (
    <div className="bg-white rounded-2xl border border-farm-outline-variant/30 overflow-hidden shadow-sm">
      <div className="p-4 bg-farm-surface-container-low flex justify-between items-center border-b border-farm-outline-variant/20">
        <h3 className="text-sm font-bold text-farm-on-surface uppercase tracking-wider">All Scheduled Operations ({operations.length})</h3>
        <button
          onClick={onQuickCreate}
          className="px-3 py-1.5 bg-farm-primary text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm"
        >
          <span className="material-symbols-outlined text-[16px]">add</span>
          Add Operation
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-farm-surface/60 border-b border-farm-outline-variant/20 text-xs font-bold text-farm-outline uppercase tracking-wider">
              <th className="p-4">Operation Title</th>
              <th className="p-4">Type</th>
              <th className="p-4">Status</th>
              <th className="p-4">Field / Location</th>
              <th className="p-4">Machinery Asset</th>
              <th className="p-4">Operator</th>
              <th className="p-4">Time Window</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-farm-outline-variant/10">
            {operations.map((op) => {
              const badge = typeBadgeMap[op.type];
              return (
                <tr key={op.id} className="hover:bg-farm-surface-container-low/40 transition-colors">
                  <td className="p-4 text-sm font-bold text-farm-on-surface">{op.title}</td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${badge.bg}`}>{op.type}</span>
                  </td>
                  <td className="p-4">
                    <select
                      value={op.status}
                      onChange={(e) => onMoveStatus(op.id, e.target.value as OperationStatus)}
                      className="bg-farm-surface text-xs font-semibold rounded-lg border border-farm-outline-variant/30 py-1 px-2 focus:ring-1 focus:ring-farm-primary outline-none capitalize"
                    >
                      <option value="backlog">Backlog</option>
                      <option value="scheduled">Scheduled</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                  </td>
                  <td className="p-4 text-xs font-medium text-farm-on-surface">{op.fieldSector}</td>
                  <td className="p-4 text-xs font-medium text-farm-on-surface">{op.assetName} ({op.assetCode})</td>
                  <td className="p-4 text-xs font-medium text-farm-on-surface">{op.operatorName}</td>
                  <td className="p-4 text-xs font-mono font-medium text-farm-outline">{op.dateStr} ({op.startTime} - {op.endTime})</td>
                  <td className="p-4 text-right">
                    <button className="p-1 hover:bg-farm-surface-container-high rounded text-farm-outline hover:text-farm-primary">
                      <span className="material-symbols-outlined text-[18px]">more_vert</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
