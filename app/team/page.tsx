'use client';

import { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';

export type TeamSubTab = 'dashboard' | 'worker-profile' | 'assignments' | 'payments';

export interface Worker {
  id: string;
  name: string;
  role: string;
  department: string;
  status: 'Clocked In' | 'On Break' | 'Off';
  checkInTime: string;
  currentTask: string;
  avatar: string;
  phone: string;
  email: string;
  location: string;
  joinDate: string;
  type: 'PERMANENT' | 'CONTRACT' | 'SEASONAL';
  efficiency: number;
  attendanceStreak: number;
  activeTasksCount: number;
}

const initialWorkers: Worker[] = [
  {
    id: 'w-1',
    name: 'Bheekam',
    role: 'Supervisor / Farm Manager',
    department: 'Field Operations',
    status: 'Clocked In',
    checkInTime: '07:45 AM',
    currentTask: 'Supervising today&apos;s field operations and evening updates',
    avatar:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuAsUyzr6OhuAcNgZRvsCDJKTaPJLHertqLhpmnUHi1nqgb6i6wWknXQwOMdFp5Fq7pQnj6lHHf9o4f8cZCQ5TZaINzFkKQbQsttYLUUM1uoOOtpYteCF-NNwCfar3xR9gpYuzaWsjtpLNWD-5ywEnydOs-tiWYGjfFUwvziPW-DVbqYJwwdp_iwef82wLIY-Q1ChWsYMHcmTHBbK1F2EYN2EH5HjjJCd-wjS7EVMAXb-v8_SSBsCCvP',
    phone: '+91 98765-43210',
    email: 'bheekam@hukumsfarm.com',
    location: 'Hukum&apos;s Farm, Koha',
    joinDate: 'Permanent worker',
    type: 'PERMANENT',
    efficiency: 94.8,
    attendanceStreak: 42,
    activeTasksCount: 7,
  },
  {
    id: 'w-2',
    name: 'Vicky',
    role: 'Assistant Manager',
    department: 'Field Operations',
    status: 'Clocked In',
    checkInTime: '08:15 AM',
    currentTask: 'Coordinating physical work, photos, inventory, and labour',
    avatar:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBee7RgWLCuMGDRjoatfsIwRqsYaYYACWh4we4q436zZmrLSKm9wnjV447tavs46aqeuvRgxrt__udVukVApo2FpGly6CC_fQ8-uXrBo5pMu_5BMQI3Youor9rmzTLGAsFbg8u_FOyLFfTZvPDN44yVGzhg1QOMlbKXjdyKJro8bk9ktHIoO75X5emIeN4kHC36wM-PGtZy7opXikAIgwU_PhrwEODqA67_Xl3ino0T8YzTZzbYOkOd',
    phone: '+91 98123-45678',
    email: 'vicky@hukumsfarm.com',
    location: 'Warehouse and field rounds',
    joinDate: 'Permanent worker',
    type: 'PERMANENT',
    efficiency: 91.2,
    attendanceStreak: 18,
    activeTasksCount: 4,
  },
  {
    id: 'w-3',
    name: 'Contract Labour Group',
    role: 'Daily Labour',
    department: 'Field Operations',
    status: 'Clocked In',
    checkInTime: '07:55 AM',
    currentTask: '2-4 workers assigned daily by Bheekam or Vicky',
    avatar:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDq-lbbvJjV0ewPWK0AOf9O1DPWG9IN0QbjkFUGsQILCB0l_a4rtomuZKFmoIXJVJqd1qOUzWWXp9lCy8udx_rZ2IczJIlmGFLvCyBbF8-1anogBOyujGRUyshMNcsJjmd-Xc8bIkzHDCQmnwBkjfhRFGtrzQuZt5bYUpHBstoF1VMVJoOYXnwfCj7ErBNCZwRumzgRg954mRU7GEP-ldbRg5Fi6jjDDpDslVdY5WRggdUbgLTkyR7J',
    phone: '+91 97654-32109',
    email: 'contract@hukumsfarm.com',
    location: 'Assigned fields',
    joinDate: 'Daily basis',
    type: 'CONTRACT',
    efficiency: 96.5,
    attendanceStreak: 29,
    activeTasksCount: 5,
  },
  {
    id: 'w-4',
    name: 'Contract Sprayer',
    role: 'Tractor Sprayer Vendor',
    department: 'Spraying',
    status: 'Off',
    checkInTime: '-',
    currentTask: 'Used when tractor sprayer is hired externally',
    avatar:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBKg02q0s4T3JalN7eVP7_xP736jzeR_3D8kGC1o-WXtvGFRBMROBHK0wl9zEJH0LZsgk1MQ8cnIUarLC71bJOmWfVG8hi8E2eh1YaAEvrxjeNrOS79EeI_heP1SEsz_L-EHJetBeWqVrI2tprK5Gquf94bPENDjOwsjmdw2ljauebo6kn3Kr1ctlM_HnsrLQB2MjWWbCTzvl6LGmkIi22ZQI2abtidsfKiEa77FI_xcGljKtIS4-6O',
    phone: '+91 96543-21098',
    email: 'vendor@hukumsfarm.com',
    location: 'On call',
    joinDate: 'Contract basis',
    type: 'SEASONAL',
    efficiency: 88.0,
    attendanceStreak: 12,
    activeTasksCount: 0,
  },
];

export default function TeamPage() {
  const [activeTab, setActiveTab] = useState<TeamSubTab>('dashboard');
  const [workers, setWorkers] = useState<Worker[]>(initialWorkers);
  const [selectedWorker, setSelectedWorker] = useState<Worker>(initialWorkers[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // New Worker Form
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('Daily Labour');
  const [newDept, setNewDept] = useState('Field Operations');
  const [newEmail, setNewEmail] = useState('');

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleAddWorker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const newW: Worker = {
      id: `w-custom-${Date.now()}`,
      name: newName.trim(),
      role: newRole,
      department: newDept,
      status: 'Clocked In',
      checkInTime: '08:00 AM',
      currentTask: 'Initial Assignment',
      avatar:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuDdhTRHlXpSSUj7p4gPffDEHEK7jZodGywRFzD4xxATbAiWBfAqKzTFb2MYLT_JyWG_pPS5hvGok9NQbr-v9nKgfgnY5JcDoFv0iBEO-cHfmgoVK35e9w5y6PwozddsWOoxZLaf4lbsKUqUzLslzLLdMdxEMLiFv2zZByt37SzMUvBGPzPKErQDwF5qGL9MGPzbT3Zs69wGLFxubgSimgtDZq62WYe0rVaggvJ1NxrVFo0mBqbAmzfv',
      phone: '+91 99999-00000',
      email: newEmail.trim() || `${newName.toLowerCase().replace(/\s+/g, '.')}@farmos.io`,
      location: 'Main Facility',
      joinDate: 'Just now',
      type: 'PERMANENT',
      efficiency: 90.0,
      attendanceStreak: 1,
      activeTasksCount: 2,
    };

    setWorkers((prev) => [newW, ...prev]);
    setShowAddModal(false);
    setNewName('');
    setNewEmail('');
    triggerToast(`Added ${newW.name} to Workforce directory.`);
  };

  const filteredWorkers = workers.filter((w) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      w.name.toLowerCase().includes(q) ||
      w.role.toLowerCase().includes(q) ||
      w.department.toLowerCase().includes(q) ||
      w.currentTask.toLowerCase().includes(q)
    );
  });

  return (
    <AppShell
      searchPlaceholder="Search workers or tasks..."
      onSearchChange={(val) => setSearchQuery(val)}
    >
      <div className="flex-1 flex flex-col min-h-[calc(100vh-64px)] relative bg-farm-surface-bright">
        {/* Toast Notification */}
        {toastMsg && (
          <div className="fixed bottom-6 right-6 z-50 bg-farm-on-background text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-white/10 animate-slide-up">
            <span className="material-symbols-outlined text-farm-primary-fixed-dim text-[20px]">check_circle</span>
            <span className="text-sm font-semibold">{toastMsg}</span>
          </div>
        )}

        {/* Sub-Header Bar */}
        <header className="sticky top-0 z-30 w-full bg-white/80 backdrop-blur-md border-b border-farm-outline-variant/30 flex justify-between items-center h-16 px-8">
          <div className="flex items-center gap-6">
            <h2 className="text-xl font-bold text-farm-on-surface tracking-tight">Workforce Management</h2>
            <nav className="flex gap-4">
              {[
                { id: 'dashboard', label: 'Workforce Dashboard' },
                { id: 'worker-profile', label: `Profile: ${selectedWorker.name}` },
                { id: 'assignments', label: 'Task Assignments' },
                { id: 'payments', label: 'Payments & Ledger' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as TeamSubTab)}
                  className={`text-xs font-semibold py-1 transition-colors border-b-2 cursor-pointer ${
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
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 bg-farm-primary text-white font-bold text-xs rounded-xl shadow-md hover:bg-farm-primary/90 transition-all flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">person_add</span>
              Add Worker
            </button>
          </div>
        </header>

        {/* View 1: Workforce Dashboard */}
        {activeTab === 'dashboard' && (
          <div className="p-8 space-y-6 flex-1 overflow-y-auto">
            {/* KPI Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {/* Total Workforce */}
              <div className="glass-card bg-white/80 backdrop-blur-md p-6 rounded-2xl border border-farm-outline-variant/30 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-bold text-farm-outline uppercase tracking-widest">Total Workforce</span>
                  <div className="bg-farm-surface-container p-2 rounded-xl text-farm-primary">
                    <span className="material-symbols-outlined text-[20px]">group</span>
                  </div>
                </div>
                <div className="mt-4">
                  <h2 className="text-4xl font-bold font-mono text-farm-on-surface leading-none">{120 + workers.length}</h2>
                  <div className="flex items-center gap-1 mt-2 text-farm-primary font-bold text-xs">
                    <span className="material-symbols-outlined text-[14px]">trending_up</span>
                    <span>+4.2%</span>
                    <span className="text-farm-outline font-normal">from last month</span>
                  </div>
                </div>
              </div>

              {/* Active Today */}
              <div className="glass-card bg-white/80 backdrop-blur-md p-6 rounded-2xl border border-farm-outline-variant/30 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-bold text-farm-outline uppercase tracking-widest">Active Today</span>
                  <div className="bg-farm-primary-container/20 p-2 rounded-xl text-farm-primary">
                    <span className="material-symbols-outlined text-[20px]">bolt</span>
                  </div>
                </div>
                <div className="mt-4">
                  <h2 className="text-4xl font-bold font-mono text-farm-on-surface leading-none">98</h2>
                  <div className="flex items-center gap-1.5 mt-2 text-farm-primary font-bold text-xs">
                    <span className="w-2 h-2 rounded-full bg-farm-primary-fixed-dim animate-pulse" />
                    <span>Live tracking enabled</span>
                  </div>
                </div>
              </div>

              {/* Attendance Rate */}
              <div className="glass-card bg-white/80 backdrop-blur-md p-6 rounded-2xl border border-farm-outline-variant/30 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-bold text-farm-outline uppercase tracking-widest">Attendance Rate</span>
                  <div className="bg-farm-tertiary-fixed p-2 rounded-xl text-farm-tertiary">
                    <span className="material-symbols-outlined text-[20px]">how_to_reg</span>
                  </div>
                </div>
                <div className="mt-4">
                  <h2 className="text-4xl font-bold font-mono text-farm-on-surface leading-none">94.2%</h2>
                  <div className="flex items-center gap-1 mt-2 text-farm-error font-bold text-xs">
                    <span className="material-symbols-outlined text-[14px]">trending_down</span>
                    <span>-1.2%</span>
                    <span className="text-farm-outline font-normal">avg vs plan</span>
                  </div>
                </div>
              </div>

              {/* Daily Labour Cost */}
              <div className="glass-card bg-white/80 backdrop-blur-md p-6 rounded-2xl border-l-4 border-l-farm-primary-container border border-farm-outline-variant/30 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-bold text-farm-outline uppercase tracking-widest">Daily Labour Cost</span>
                  <div className="bg-farm-secondary-container p-2 rounded-xl text-farm-secondary">
                    <span className="material-symbols-outlined text-[20px]">payments</span>
                  </div>
                </div>
                <div className="mt-4">
                  <h2 className="text-4xl font-bold font-mono text-farm-on-surface leading-none">$2,410</h2>
                  <div className="flex items-center gap-1 mt-2 text-farm-primary font-bold text-xs">
                    <span className="material-symbols-outlined text-[14px]">check_circle</span>
                    <span>Within Budget</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Attendance Table & Progress Gauges */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Live Attendance Table */}
              <div className="lg:col-span-2 bg-white rounded-2xl border border-farm-outline-variant/30 shadow-sm flex flex-col overflow-hidden">
                <div className="px-6 py-4 border-b border-farm-outline-variant/20 flex justify-between items-center bg-white/50">
                  <h3 className="text-lg font-bold text-farm-on-surface">Live Attendance Feed</h3>
                  <div className="flex gap-2">
                    <button
                      onClick={() => triggerToast('Exported Attendance PDF Report.')}
                      className="px-3 py-1.5 rounded-lg bg-farm-primary text-white text-xs font-semibold shadow-sm hover:bg-farm-primary/90"
                    >
                      Export PDF
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-farm-surface-container-low border-b border-farm-outline-variant/20 text-xs font-bold text-farm-outline uppercase tracking-wider">
                      <tr>
                        <th className="px-6 py-3">Worker Name</th>
                        <th className="px-6 py-3">Role</th>
                        <th className="px-6 py-3">Status</th>
                        <th className="px-6 py-3">Check-in</th>
                        <th className="px-6 py-3">Current Task</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-farm-outline-variant/10">
                      {filteredWorkers.map((w) => (
                        <tr
                          key={w.id}
                          onClick={() => {
                            setSelectedWorker(w);
                            setActiveTab('worker-profile');
                          }}
                          className="hover:bg-farm-surface-container-low/40 transition-colors cursor-pointer group"
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <img className="w-9 h-9 rounded-full object-cover border border-farm-outline-variant/30" src={w.avatar} alt={w.name} />
                              <span className="text-sm font-bold text-farm-on-surface group-hover:text-farm-primary transition-colors">{w.name}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-xs font-medium text-farm-outline">{w.role}</td>
                          <td className="px-6 py-4">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                w.status === 'Clocked In'
                                  ? 'bg-farm-primary-container/20 text-farm-on-primary-container'
                                  : w.status === 'On Break'
                                  ? 'bg-farm-surface-container-highest text-farm-on-surface-variant'
                                  : 'bg-farm-error-container/30 text-farm-on-error-container'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${w.status === 'Clocked In' ? 'bg-farm-primary-container' : w.status === 'On Break' ? 'bg-farm-outline' : 'bg-farm-error'}`} />
                              {w.status}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-xs font-mono text-farm-on-surface-variant">{w.checkInTime}</td>
                          <td className="px-6 py-4 text-xs font-medium text-farm-on-surface">{w.currentTask}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Work Progress Radial Card */}
              <div className="bg-white rounded-2xl p-6 border border-farm-outline-variant/30 shadow-sm flex flex-col justify-between space-y-6">
                <h3 className="text-lg font-bold text-farm-on-surface">Daily Work Progress</h3>

                <div className="flex flex-col items-center justify-center relative py-4">
                  <svg className="w-40 h-40 transform -rotate-90">
                    <circle className="text-farm-surface-container-highest" cx="80" cy="80" fill="transparent" r="70" stroke="currentColor" strokeWidth="12" />
                    <circle
                      className="text-farm-primary transition-all duration-1000 ease-out"
                      cx="80"
                      cy="80"
                      fill="transparent"
                      r="70"
                      stroke="currentColor"
                      strokeDasharray="439.8"
                      strokeDashoffset="132"
                      strokeLinecap="round"
                      strokeWidth="12"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-3xl font-black font-mono text-farm-on-surface">70%</span>
                    <span className="text-[10px] font-bold text-farm-outline uppercase tracking-wider">Overall</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-farm-on-surface-variant">Pruning & Trimming</span>
                      <span className="font-bold text-farm-primary">85%</span>
                    </div>
                    <div className="w-full bg-farm-surface-container h-2 rounded-full overflow-hidden">
                      <div className="bg-farm-primary h-full rounded-full" style={{ width: '85%' }} />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-farm-on-surface-variant">Fertilizer Application</span>
                      <span className="font-bold text-farm-primary">45%</span>
                    </div>
                    <div className="w-full bg-farm-surface-container h-2 rounded-full overflow-hidden">
                      <div className="bg-farm-primary h-full rounded-full" style={{ width: '45%' }} />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-farm-on-surface-variant">Harvesting - Zone A</span>
                      <span className="font-bold text-farm-tertiary">100%</span>
                    </div>
                    <div className="w-full bg-farm-surface-container h-2 rounded-full overflow-hidden">
                      <div className="bg-farm-tertiary h-full rounded-full" style={{ width: '100%' }} />
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-farm-outline-variant/20 flex gap-4">
                  <div className="flex-1 text-center">
                    <p className="text-xl font-bold font-mono text-farm-on-surface">42</p>
                    <p className="text-[10px] text-farm-outline uppercase font-semibold">Completed</p>
                  </div>
                  <div className="w-px bg-farm-outline-variant/30" />
                  <div className="flex-1 text-center">
                    <p className="text-xl font-bold font-mono text-farm-on-surface">60</p>
                    <p className="text-[10px] text-farm-outline uppercase font-semibold">Planned</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Trend & AI Insight Row */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              {/* Trend Chart */}
              <div className="lg:col-span-3 bg-white rounded-2xl p-6 border border-farm-outline-variant/30 shadow-sm space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-lg font-bold text-farm-on-surface">Weekly Workforce Attendance Trend</h3>
                  <span className="text-xs font-semibold text-farm-outline">Last 7 Days</span>
                </div>
                <div className="h-44 w-full flex items-end justify-between gap-4 px-4 pb-2">
                  {[
                    { day: 'Mon', count: 82, height: '60%' },
                    { day: 'Tue', count: 104, height: '80%' },
                    { day: 'Wed', count: 98, height: '75%' },
                    { day: 'Thu', count: 118, height: '90%' },
                    { day: 'Fri (Today)', count: 124, height: '98%', active: true },
                    { day: 'Sat', count: 108, height: '85%' },
                    { day: 'Sun', count: 89, height: '70%' },
                  ].map((bar) => (
                    <div key={bar.day} className="flex-1 flex flex-col items-center gap-2 group">
                      <div className="w-full relative flex items-end justify-center">
                        <div
                          style={{ height: bar.height }}
                          className={`w-full rounded-t-lg transition-all duration-300 ${
                            bar.active ? 'bg-farm-primary-container hover:bg-farm-primary' : 'bg-farm-primary/20 hover:bg-farm-primary/40'
                          }`}
                        />
                        <div className="absolute -top-8 bg-farm-on-background text-white text-[10px] font-bold px-2 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                          {bar.count}
                        </div>
                      </div>
                      <span className={`text-xs font-semibold ${bar.active ? 'text-farm-primary font-bold' : 'text-farm-outline'}`}>{bar.day}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* AI Optimization Card */}
              <div className="bg-farm-primary text-white rounded-2xl p-6 shadow-lg relative overflow-hidden flex flex-col justify-between space-y-4">
                <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                <div className="space-y-3 relative z-10">
                  <span className="material-symbols-outlined text-4xl opacity-80">smart_toy</span>
                  <h4 className="text-lg font-bold leading-tight">Optimization Insight</h4>
                  <p className="text-xs text-white/90 leading-relaxed font-medium">
                    Weather forecast predicts heavy rain tomorrow. Consider rescheduling Sector 4 harvesting to tonight&apos;s shift.
                  </p>
                </div>
                <button
                  onClick={() => triggerToast('Tasks re-optimized based on weather intelligence.')}
                  className="w-full bg-white text-farm-primary font-bold py-2.5 rounded-xl hover:bg-farm-primary-fixed transition-colors text-xs cursor-pointer shadow-md"
                >
                  Re-optimize Tasks
                </button>
              </div>
            </div>
          </div>
        )}

        {/* View 2: Worker Profile (Bheekam / Selected Worker) */}
        {activeTab === 'worker-profile' && (
          <main className="p-8 flex flex-col lg:flex-row gap-6 flex-1 overflow-y-auto">
            {/* Left Profile Sidebar Card */}
            <div className="w-full lg:w-80 space-y-6 shrink-0">
              <section className="bg-white rounded-2xl p-6 flex flex-col items-center text-center shadow-sm border border-farm-outline-variant/30">
                <div className="relative mb-4">
                  <div className="w-32 h-32 rounded-2xl overflow-hidden border-4 border-white shadow-lg">
                    <img className="w-full h-full object-cover" src={selectedWorker.avatar} alt={selectedWorker.name} />
                  </div>
                  <div className="absolute -bottom-2 -right-2 bg-farm-primary text-white p-1 rounded-lg shadow-md flex items-center justify-center">
                    <span className="material-symbols-outlined text-[18px]">verified</span>
                  </div>
                </div>

                <h3 className="text-xl font-bold text-farm-on-surface">{selectedWorker.name}</h3>
                <p className="text-xs font-semibold text-farm-on-surface-variant mt-0.5">{selectedWorker.role}</p>

                <div className="mt-3 px-3 py-1 bg-farm-primary-container/20 text-farm-on-primary-container rounded-full text-xs font-bold uppercase tracking-wider">
                  {selectedWorker.type}
                </div>

                <div className="w-full mt-6 pt-6 border-t border-farm-outline-variant/20 space-y-3 text-left">
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-farm-primary text-[18px]">phone</span>
                    <span className="text-xs font-medium text-farm-on-surface">{selectedWorker.phone}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-farm-primary text-[18px]">mail</span>
                    <span className="text-xs font-medium text-farm-on-surface truncate">{selectedWorker.email}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-farm-primary text-[18px]">location_on</span>
                    <span className="text-xs font-medium text-farm-on-surface">{selectedWorker.location}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-farm-primary text-[18px]">calendar_today</span>
                    <span className="text-xs font-medium text-farm-on-surface">Joined: {selectedWorker.joinDate}</span>
                  </div>
                </div>

                <button
                  onClick={() => triggerToast(`Edit profile opened for ${selectedWorker.name}`)}
                  className="w-full mt-6 bg-farm-primary text-white py-2.5 rounded-xl text-xs font-bold tracking-wider hover:bg-farm-primary/90 transition-colors shadow-md cursor-pointer"
                >
                  EDIT PROFILE
                </button>
              </section>

              {/* Specializations Tags */}
              <section className="bg-white rounded-2xl p-5 shadow-sm border border-farm-outline-variant/30 space-y-3">
                <h4 className="text-xs font-bold text-farm-on-surface-variant uppercase tracking-wider">Specializations</h4>
                <div className="flex flex-wrap gap-2">
                  {['CROP MONITORING', 'IRRIGATION MGMT', 'TEAM LEAD', 'EQUIPMENT MAINTENANCE'].map((tag) => (
                    <span key={tag} className="bg-farm-surface-container-highest/60 px-2.5 py-1 rounded-md text-farm-on-surface text-[10px] font-bold">
                      {tag}
                    </span>
                  ))}
                </div>
              </section>
            </div>

            {/* Profile Main Content Area */}
            <div className="flex-1 flex flex-col gap-6">
              {/* Performance Bento Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white rounded-2xl p-6 shadow-sm border-l-4 border-l-farm-primary border border-farm-outline-variant/30 flex flex-col justify-between">
                  <span className="text-xs font-bold text-farm-on-surface-variant uppercase tracking-wider">Efficiency Score</span>
                  <div className="flex items-baseline gap-2 mt-3">
                    <span className="text-4xl font-bold font-mono text-farm-on-surface">{selectedWorker.efficiency}%</span>
                    <span className="text-farm-primary font-bold text-xs">&uarr; 2.4%</span>
                  </div>
                  <div className="w-full bg-farm-surface-container h-2 rounded-full mt-3 overflow-hidden">
                    <div className="bg-farm-primary h-full rounded-full" style={{ width: `${selectedWorker.efficiency}%` }} />
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-6 shadow-sm border border-farm-outline-variant/30 flex flex-col justify-between">
                  <span className="text-xs font-bold text-farm-on-surface-variant uppercase tracking-wider">Attendance Streak</span>
                  <div className="flex items-baseline gap-2 mt-3">
                    <span className="text-4xl font-bold font-mono text-farm-on-surface">{selectedWorker.attendanceStreak}</span>
                    <span className="text-xs font-medium text-farm-on-surface-variant">Days</span>
                  </div>
                  <div className="flex gap-1 mt-3">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="flex-1 h-5 bg-farm-primary rounded-sm opacity-80" />
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-6 shadow-sm border border-farm-outline-variant/30 flex flex-col justify-between">
                  <span className="text-xs font-bold text-farm-on-surface-variant uppercase tracking-wider">Active Tasks</span>
                  <div className="flex items-center gap-4 mt-3">
                    <div className="w-12 h-12 rounded-full border-4 border-farm-tertiary-container border-t-farm-tertiary flex items-center justify-center font-bold text-farm-tertiary">
                      0{selectedWorker.activeTasksCount}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-farm-on-surface">On Schedule</p>
                      <p className="text-[10px] text-farm-on-surface-variant font-medium">Due in next 4h</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* 24h Activity Timeline Gantt */}
              <section className="bg-white rounded-2xl p-6 shadow-sm border border-farm-outline-variant/30 space-y-4">
                <div className="flex justify-between items-center">
                  <h4 className="text-base font-bold text-farm-on-surface">24h Worker Activity Timeline</h4>
                  <div className="flex items-center gap-4 text-xs font-bold">
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 rounded-full bg-farm-primary" />
                      <span>WORK</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 rounded-full bg-farm-tertiary" />
                      <span>SUPERVISION</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex items-center gap-4">
                    <span className="w-28 text-xs font-bold text-farm-on-surface-variant shrink-0">Field Inspection</span>
                    <div className="flex-1 h-8 bg-farm-surface-container-low rounded-lg relative overflow-hidden">
                      <div className="absolute left-[0%] w-[40%] h-full bg-farm-primary/20 border-x-2 border-farm-primary flex items-center px-3">
                        <span className="text-[10px] font-bold text-farm-primary">Sector A-4 Inspection (06:00 - 10:00)</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="w-28 text-xs font-bold text-farm-on-surface-variant shrink-0">Supervision</span>
                    <div className="flex-1 h-8 bg-farm-surface-container-low rounded-lg relative overflow-hidden">
                      <div className="absolute left-[40%] w-[45%] h-full bg-farm-tertiary/20 border-x-2 border-farm-tertiary flex items-center px-3">
                        <span className="text-[10px] font-bold text-farm-tertiary">Worker Briefing & Deployment (10:00 - 15:00)</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="w-28 text-xs font-bold text-farm-on-surface-variant shrink-0">Maintenance</span>
                    <div className="flex-1 h-8 bg-farm-surface-container-low rounded-lg relative overflow-hidden">
                      <div className="absolute left-[85%] w-[15%] h-full bg-farm-primary/20 border-x-2 border-farm-primary flex items-center px-3">
                        <span className="text-[10px] font-bold text-farm-primary">Service</span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Payment History Table */}
              <section className="bg-white rounded-2xl border border-farm-outline-variant/30 overflow-hidden shadow-sm">
                <div className="p-4 bg-farm-surface-container-low flex justify-between items-center border-b border-farm-outline-variant/20">
                  <h4 className="text-sm font-bold text-farm-on-surface uppercase tracking-wider">Payment History & Earnings</h4>
                  <button
                    onClick={() => triggerToast('Exported Paystub PDF for Bheekam.')}
                    className="text-farm-primary text-xs font-bold flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">download</span> Export Paystubs
                  </button>
                </div>
                <table className="w-full text-left border-collapse">
                  <thead className="bg-farm-surface/60 border-b border-farm-outline-variant/20 text-xs font-bold text-farm-outline uppercase tracking-wider">
                    <tr>
                      <th className="p-4">Pay Period</th>
                      <th className="p-4">Status</th>
                      <th className="p-4">Base Pay</th>
                      <th className="p-4">Overtime</th>
                      <th className="p-4">Total Pay</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-farm-outline-variant/10 text-xs font-medium">
                    <tr>
                      <td className="p-4 font-bold text-farm-on-surface">Oct 1 - Oct 15, 2024</td>
                      <td className="p-4"><span className="px-2 py-0.5 rounded-full bg-farm-primary-container/20 text-farm-primary font-bold">PAID</span></td>
                      <td className="p-4 font-mono">$1,200.00</td>
                      <td className="p-4 font-mono">$150.00</td>
                      <td className="p-4 font-mono font-bold text-farm-on-surface">$1,350.00</td>
                    </tr>
                    <tr>
                      <td className="p-4 font-bold text-farm-on-surface">Sept 16 - Sept 30, 2024</td>
                      <td className="p-4"><span className="px-2 py-0.5 rounded-full bg-farm-primary-container/20 text-farm-primary font-bold">PAID</span></td>
                      <td className="p-4 font-mono">$1,200.00</td>
                      <td className="p-4 font-mono">$90.00</td>
                      <td className="p-4 font-mono font-bold text-farm-on-surface">$1,290.00</td>
                    </tr>
                  </tbody>
                </table>
              </section>
            </div>
          </main>
        )}

        {/* View 3: Task Assignments */}
        {activeTab === 'assignments' && (
          <div className="p-8 space-y-6 flex-1 overflow-y-auto">
            <h3 className="text-xl font-bold text-farm-on-surface">Active Task Assignments</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {workers.map((w) => (
                <div key={w.id} className="bg-white p-5 rounded-2xl border border-farm-outline-variant/30 shadow-sm flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <img src={w.avatar} alt={w.name} className="w-10 h-10 rounded-full object-cover" />
                    <div>
                      <h4 className="text-sm font-bold text-farm-on-surface">{w.name}</h4>
                      <p className="text-xs text-farm-secondary">{w.currentTask}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => triggerToast(`Reassigned task for ${w.name}.`)}
                    className="px-3 py-1.5 bg-farm-surface-container text-farm-primary text-xs font-bold rounded-lg hover:bg-farm-surface-container-high"
                  >
                    Reassign
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* View 4: Payments & Ledger */}
        {activeTab === 'payments' && (
          <div className="p-8 space-y-6 flex-1 overflow-y-auto">
            <h3 className="text-xl font-bold text-farm-on-surface">Labor Payments & Payroll Ledger</h3>
            <div className="bg-white rounded-2xl border border-farm-outline-variant/30 p-6 shadow-sm">
              <p className="text-xs text-farm-secondary font-bold uppercase mb-2">Total Monthly Payroll</p>
              <p className="text-4xl font-bold font-mono text-farm-on-surface">$72,300.00</p>
              <p className="text-xs text-farm-primary font-bold mt-2">100% On-time payment rate</p>
            </div>
          </div>
        )}

        {/* Modal: Add Worker */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-farm-outline-variant/30 space-y-4">
              <div className="flex justify-between items-center border-b border-farm-outline-variant/20 pb-3">
                <h3 className="text-lg font-bold text-farm-on-surface">Register New Worker</h3>
                <button onClick={() => setShowAddModal(false)} className="text-farm-secondary hover:text-farm-on-surface">
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              <form onSubmit={handleAddWorker} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-farm-secondary uppercase mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ramesh"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="w-full bg-farm-surface border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-farm-primary outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-farm-secondary uppercase mb-1">Role</label>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value)}
                      className="w-full bg-farm-surface border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-farm-primary outline-none"
                    >
                      <option value="Daily Labour">Daily Labour</option>
                      <option value="Supervisor">Supervisor</option>
                      <option value="Assistant Manager">Assistant Manager</option>
                      <option value="Tractor Driver">Tractor Driver</option>
                      <option value="Sprayer Vendor">Sprayer Vendor</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-farm-secondary uppercase mb-1">Department</label>
                    <select
                      value={newDept}
                      onChange={(e) => setNewDept(e.target.value)}
                      className="w-full bg-farm-surface border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-farm-primary outline-none font-medium"
                    >
                      <option value="Field Operations">Field Operations</option>
                      <option value="Labour">Labour</option>
                      <option value="Machinery">Machinery</option>
                      <option value="Cultivation">Cultivation</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-farm-secondary uppercase mb-1">Email Address</label>
                  <input
                    type="email"
                    placeholder="optional@hukumsfarm.com"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="w-full bg-farm-surface border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-farm-primary outline-none"
                  />
                </div>

                <div className="pt-3 border-t border-farm-outline-variant/20 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 bg-farm-surface-container text-farm-on-surface text-xs font-semibold rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-farm-primary text-white text-xs font-bold rounded-lg shadow-md hover:bg-farm-primary/90"
                  >
                    Register Worker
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
