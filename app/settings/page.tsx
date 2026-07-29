'use client';

import { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { farmProfile } from '@/lib/farmos-data';

export type SettingsSubTab = 'general' | 'roles' | 'security' | 'billing';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: 'Owner' | 'Admin' | 'Financial Controller' | 'Field Supervisor' | 'Machinery Op' | 'Fleet Manager';
  status: 'Active' | 'Invited' | 'Suspended';
  lastActive: string;
  initials: string;
}

const initialUsers: UserRecord[] = [
  {
    id: 'u-1',
    name: 'Owner',
    email: 'owner@hukumsfarm.com',
    role: 'Owner',
    status: 'Active',
    lastActive: 'Today, 08:42 AM',
    initials: 'OW',
  },
  {
    id: 'u-2',
    name: 'Bheekam',
    email: 'bheekam@hukumsfarm.com',
    role: 'Field Supervisor',
    status: 'Active',
    lastActive: 'Today, 07:45 AM',
    initials: 'BH',
  },
  {
    id: 'u-3',
    name: 'Vicky',
    email: 'vicky@hukumsfarm.com',
    role: 'Field Supervisor',
    status: 'Invited',
    lastActive: 'Pending Invite',
    initials: 'VK',
  },
  {
    id: 'u-4',
    name: 'Contract Labour',
    email: 'contract-labour@hukumsfarm.com',
    role: 'Machinery Op',
    status: 'Active',
    lastActive: 'Added by supervisor',
    initials: 'CL',
  },
];

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsSubTab>('general');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Form State - General Settings
  const [legalName, setLegalName] = useState(farmProfile.farmName);
  const [businessType, setBusinessType] = useState('Family Farm');
  const [officeAddress, setOfficeAddress] = useState(farmProfile.location);
  const [contactEmail, setContactEmail] = useState('admin@hukumsfarm.com');
  const [totalAcreage, setTotalAcreage] = useState(String(farmProfile.totalAcreage));
  const [unitSystem, setUnitSystem] = useState<'Metric' | 'Imperial'>('Metric');

  // Form State - User Search & Roles
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('All Roles');
  const [statusFilter, setStatusFilter] = useState('Any Status');
  const [selectedRolePreview, setSelectedRolePreview] = useState('Field Supervisor');
  const [showInviteModal, setShowInviteModal] = useState(false);

  // Invite Form
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRecord['role']>('Field Supervisor');

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleSaveChanges = (e: React.FormEvent) => {
    e.preventDefault();
    triggerToast('Settings and profile changes saved successfully.');
  };

  const handleInviteUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName || !inviteEmail) return;

    setShowInviteModal(false);
    triggerToast(`Sent invite email to ${inviteEmail} for role ${inviteRole}.`);
    setInviteName('');
    setInviteEmail('');
  };

  const handleExportData = () => {
    triggerToast('Preparing archive of all farm data (CSV/JSON)... Download started.');
  };

  const filteredUsers = initialUsers.filter((u) => {
    if (roleFilter !== 'All Roles' && u.role !== roleFilter) return false;
    if (statusFilter !== 'Any Status' && u.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.role.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <AppShell
      searchPlaceholder="Search system settings..."
      onSearchChange={(val) => setSearchQuery(val)}
    >
      <div className="flex-1 flex flex-col min-h-[calc(100vh-64px)] relative bg-farm-surface-bright font-body-md">
        {/* Toast Notification */}
        {toastMsg && (
          <div className="fixed bottom-6 right-6 z-50 bg-farm-on-background text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-white/10 animate-slide-up">
            <span className="material-symbols-outlined text-farm-primary-fixed-dim text-[20px]">check_circle</span>
            <span className="text-sm font-semibold">{toastMsg}</span>
          </div>
        )}

        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 w-full bg-white/80 backdrop-blur-md border-b border-farm-outline-variant/30 flex justify-between items-center h-16 px-8">
          <div className="flex items-center gap-6">
            <h2 className="text-xl font-bold text-farm-on-surface tracking-tight font-headline-md">Enterprise Settings</h2>
            <nav className="flex gap-4">
              {[
                { id: 'general', label: 'General & Farm Profile' },
                { id: 'roles', label: 'User & Role Management' },
                { id: 'security', label: 'Security & API Keys' },
                { id: 'billing', label: 'Billing & Subscription' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as SettingsSubTab)}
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
              onClick={handleSaveChanges}
              className="bg-farm-primary text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-farm-primary/90 transition-all cursor-pointer shadow-sm"
            >
              <span className="material-symbols-outlined text-[16px]">save</span>
              Save Changes
            </button>
          </div>
        </header>

        {/* View 1: General Settings & Farm Profile */}
        {activeTab === 'general' && (
          <main className="p-8 space-y-6 flex-1 overflow-y-auto max-w-7xl mx-auto w-full">
            <div className="flex justify-between items-end mb-2">
              <div>
                <h2 className="text-3xl font-bold text-farm-on-surface tracking-tight">General Settings</h2>
                <p className="text-xs text-farm-outline font-medium mt-1">Manage your enterprise farm identity and system preferences.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Farm Profile Card (8 Spans) */}
              <section className="lg:col-span-8 bg-white rounded-2xl p-6 border border-farm-outline-variant/30 shadow-sm flex flex-col gap-6">
                <div className="flex items-center gap-3 border-b border-farm-outline-variant/20 pb-4">
                  <span className="material-symbols-outlined text-farm-primary text-[24px]">landscape</span>
                  <h3 className="text-lg font-bold text-farm-on-surface">Farm Profile</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-farm-outline uppercase tracking-wider">Legal Name</label>
                    <input
                      type="text"
                      value={legalName}
                      onChange={(e) => setLegalName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-farm-outline-variant/40 bg-white text-xs font-semibold text-farm-on-surface focus:ring-1 focus:ring-farm-primary outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-farm-outline uppercase tracking-wider">Business Type</label>
                    <select
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-farm-outline-variant/40 bg-white text-xs font-semibold text-farm-on-surface focus:ring-1 focus:ring-farm-primary outline-none"
                    >
                      <option>Limited Liability Company</option>
                      <option>Sole Proprietorship</option>
                      <option>Partnership</option>
                      <option>Cooperative</option>
                    </select>
                  </div>

                  <div className="space-y-1 md:col-span-2">
                    <label className="block text-[11px] font-bold text-farm-outline uppercase tracking-wider">Office Address</label>
                    <input
                      type="text"
                      value={officeAddress}
                      onChange={(e) => setOfficeAddress(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-farm-outline-variant/40 bg-white text-xs font-semibold text-farm-on-surface focus:ring-1 focus:ring-farm-primary outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-farm-outline uppercase tracking-wider">Primary Contact Email</label>
                    <div className="relative">
                      <span className="material-symbols-outlined absolute left-3 top-2 text-farm-outline text-[18px]">mail</span>
                      <input
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        className="w-full pl-10 pr-3 py-2 rounded-lg border border-farm-outline-variant/40 bg-white text-xs font-semibold text-farm-on-surface focus:ring-1 focus:ring-farm-primary outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-farm-outline uppercase tracking-wider">Total Acreage</label>
                    <div className="relative">
                      <span className="material-symbols-outlined absolute left-3 top-2 text-farm-outline text-[18px]">straighten</span>
                      <input
                        type="number"
                        value={totalAcreage}
                        onChange={(e) => setTotalAcreage(e.target.value)}
                        className="w-full pl-10 pr-16 py-2 rounded-lg border border-farm-outline-variant/40 bg-white text-xs font-semibold text-farm-on-surface focus:ring-1 focus:ring-farm-primary outline-none"
                      />
                      <span className="absolute right-3 top-2.5 text-[10px] font-mono font-bold text-farm-outline">ACRES</span>
                    </div>
                  </div>
                </div>

                {/* Farm Logo Box */}
                <div className="p-4 rounded-xl bg-farm-surface-container-low flex items-center gap-4">
                  <div className="h-16 w-16 rounded-xl border border-farm-outline-variant/40 flex-shrink-0 bg-white flex items-center justify-center p-2 shadow-sm">
                    <span className="material-symbols-outlined text-farm-primary text-3xl">agriculture</span>
                  </div>
                  <div className="flex-1">
                    <h4 className="text-xs font-bold text-farm-on-surface">Farm Logo Identity</h4>
                    <p className="text-[11px] text-farm-outline mt-0.5">Upload high-resolution PNG for automated invoices and PDF reports.</p>
                    <div className="mt-2 flex gap-3">
                      <button onClick={() => triggerToast('Logo upload dialog triggered.')} className="text-farm-primary text-xs font-bold hover:underline cursor-pointer">
                        Change Logo
                      </button>
                      <button onClick={() => triggerToast('Logo removed.')} className="text-farm-error text-xs font-bold hover:underline cursor-pointer">
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Sidebar Cards (4 Spans) */}
              <section className="lg:col-span-4 space-y-6">
                {/* Subscription Status */}
                <div className="bg-white rounded-2xl p-6 border-l-4 border-farm-primary border border-farm-outline-variant/30 shadow-sm space-y-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="px-2 py-0.5 rounded bg-farm-primary/10 text-farm-primary text-[10px] font-bold uppercase tracking-widest">Enterprise Tier</span>
                      <h3 className="text-base font-bold text-farm-on-surface mt-1">Active Subscription</h3>
                    </div>
                    <span className="material-symbols-outlined text-farm-primary">verified</span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between border-b border-farm-outline-variant/20 pb-2">
                      <span className="text-farm-outline">Billing Cycle</span>
                      <span className="font-bold text-farm-on-surface">Annual (Auto-renew)</span>
                    </div>
                    <div className="flex justify-between border-b border-farm-outline-variant/20 pb-2">
                      <span className="text-farm-outline">Next Payment</span>
                      <span className="font-bold text-farm-on-surface">Oct 12, 2024</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-farm-outline">Payment Method</span>
                      <div className="flex items-center gap-1 font-mono font-bold text-farm-on-surface">
                        <span className="material-symbols-outlined text-[16px]">credit_card</span>
                        <span>•••• 8821</span>
                      </div>
                    </div>
                  </div>
                  <button onClick={() => setActiveTab('billing')} className="w-full py-2 rounded-xl border border-farm-primary text-farm-primary text-xs font-bold hover:bg-farm-primary/5 transition-colors cursor-pointer">
                    Manage Billing
                  </button>
                </div>

                {/* Localization */}
                <div className="bg-white rounded-2xl p-6 border border-farm-outline-variant/30 shadow-sm space-y-3">
                  <div className="flex items-center gap-2 border-b border-farm-outline-variant/20 pb-3">
                    <span className="material-symbols-outlined text-farm-tertiary">language</span>
                    <h3 className="text-base font-bold text-farm-on-surface">Localization</h3>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block text-[10px] font-bold text-farm-outline uppercase tracking-wider mb-1">System Language</label>
                      <select className="w-full px-3 py-2 rounded-lg border border-farm-outline-variant/40 bg-white font-semibold text-farm-on-surface outline-none">
                        <option>English (US)</option>
                        <option>Hindi (भारत)</option>
                        <option>Spanish (ES)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-farm-outline uppercase tracking-wider mb-1">Currency</label>
                      <select className="w-full px-3 py-2 rounded-lg border border-farm-outline-variant/40 bg-white font-semibold text-farm-on-surface outline-none">
                        <option>INR (₹) - Indian Rupee</option>
                        <option>USD ($) - US Dollar</option>
                        <option>EUR (€) - Euro</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-farm-outline uppercase tracking-wider mb-1">Timezone</label>
                      <select className="w-full px-3 py-2 rounded-lg border border-farm-outline-variant/40 bg-white font-semibold text-farm-on-surface outline-none">
                        <option>(GMT +5:30) Mumbai, Kolkata</option>
                        <option>(GMT +0:00) UTC</option>
                        <option>(GMT -5:00) Eastern Time</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-farm-outline uppercase tracking-wider mb-1">Unit System</label>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setUnitSystem('Metric')}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-bold uppercase transition-all cursor-pointer ${
                            unitSystem === 'Metric' ? 'bg-farm-tertiary text-white shadow-sm' : 'border border-farm-outline-variant/40 text-farm-outline'
                          }`}
                        >
                          Metric
                        </button>
                        <button
                          type="button"
                          onClick={() => setUnitSystem('Imperial')}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-bold uppercase transition-all cursor-pointer ${
                            unitSystem === 'Imperial' ? 'bg-farm-tertiary text-white shadow-sm' : 'border border-farm-outline-variant/40 text-farm-outline'
                          }`}
                        >
                          Imperial
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* Danger Zone / Data Export */}
            <section className="bg-white rounded-2xl p-6 border border-farm-error/30 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <div className="flex items-center gap-2 text-farm-error mb-1">
                  <span className="material-symbols-outlined text-[20px]">warning</span>
                  <h4 className="text-sm font-bold">Advanced Data Archive</h4>
                </div>
                <p className="text-xs text-farm-outline">Download a comprehensive CSV/JSON archive of all fields, crop cycles, workforce, and financial records.</p>
              </div>
              <button
                onClick={handleExportData}
                className="px-5 py-2 rounded-xl border border-farm-outline-variant/40 text-farm-on-surface text-xs font-bold flex items-center gap-2 hover:bg-farm-surface-container transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">download</span>
                Export All Records
              </button>
            </section>
          </main>
        )}

        {/* View 2: User & Role Management */}
        {(activeTab === 'roles' || activeTab === 'security' || activeTab === 'billing') && (
          <main className="p-8 space-y-6 flex-1 overflow-y-auto max-w-7xl mx-auto w-full">
            {/* Header & Controls */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-farm-outline-variant/20 pb-4">
              <div>
                <h3 className="text-3xl font-extrabold text-farm-on-surface tracking-tight font-headline-lg">Workforce & Permissions</h3>
                <p className="text-xs text-farm-outline font-medium mt-1">Manage institutional roles, team access hierarchy, and 2FA compliance.</p>
              </div>
              <button
                onClick={() => setShowInviteModal(true)}
                className="bg-farm-primary text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-farm-primary/90 transition-all shadow-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">person_add</span>
                Invite User
              </button>
            </div>

            {/* Security Status Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="bg-white border border-farm-outline-variant/30 p-5 rounded-2xl flex items-center gap-4 shadow-sm">
                <div className="w-11 h-11 rounded-full bg-farm-primary/10 text-farm-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">verified_user</span>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-farm-outline uppercase tracking-wider">2FA Compliance</p>
                  <p className="text-2xl font-black text-farm-on-surface font-mono">92%</p>
                </div>
              </div>

              <div className="bg-white border border-farm-outline-variant/30 p-5 rounded-2xl flex items-center gap-4 shadow-sm">
                <div className="w-11 h-11 rounded-full bg-farm-tertiary-container/20 text-farm-tertiary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">key</span>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-farm-outline uppercase tracking-wider">API Keys Active</p>
                  <p className="text-2xl font-black text-farm-on-surface font-mono">14</p>
                </div>
              </div>

              <div className="bg-white border border-farm-outline-variant/30 p-5 rounded-2xl flex items-center gap-4 shadow-sm">
                <div className="w-11 h-11 rounded-full bg-farm-surface-container-high text-farm-on-surface-variant flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">history</span>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-farm-outline uppercase tracking-wider">Audit Logs (24h)</p>
                  <p className="text-2xl font-black text-farm-on-surface font-mono">248</p>
                </div>
              </div>

              <div className="bg-white border border-farm-outline-variant/30 p-5 rounded-2xl flex items-center gap-4 shadow-sm">
                <div className="w-11 h-11 rounded-full bg-farm-error-container/20 text-farm-error flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">gpp_maybe</span>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-farm-outline uppercase tracking-wider">Failed Logins</p>
                  <p className="text-2xl font-black text-farm-on-surface font-mono">3</p>
                </div>
              </div>
            </div>

            {/* Main Content Grid */}
            <div className="grid grid-cols-12 gap-6">
              {/* User Directory Table (8 Spans) */}
              <div className="col-span-12 lg:col-span-8 bg-white border border-farm-outline-variant/30 rounded-2xl overflow-hidden shadow-sm flex flex-col">
                <div className="p-4 bg-farm-surface-container-low border-b border-farm-outline-variant/20 flex justify-between items-center">
                  <h3 className="text-base font-bold text-farm-on-surface">User Directory</h3>
                  <span className="bg-farm-secondary-container text-farm-on-secondary-container px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">
                    {filteredUsers.length} Users Listed
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-farm-surface/50 border-b border-farm-outline-variant/20 text-xs font-bold text-farm-outline uppercase tracking-wider">
                      <tr>
                        <th className="p-4">User</th>
                        <th className="p-4">Role</th>
                        <th className="p-4">Status</th>
                        <th className="p-4">Last Active</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-farm-outline-variant/10 text-xs font-medium">
                      {filteredUsers.map((user) => (
                        <tr key={user.id} className="hover:bg-farm-surface-container-low/50 transition-colors">
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-farm-primary/10 text-farm-primary flex items-center justify-center font-bold font-mono">
                                {user.initials}
                              </div>
                              <div>
                                <p className="font-bold text-farm-on-surface text-sm">{user.name}</p>
                                <p className="text-[11px] text-farm-outline">{user.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="p-4">
                            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-farm-tertiary-fixed text-farm-on-tertiary-fixed border border-farm-tertiary-fixed-dim">
                              {user.role}
                            </span>
                          </td>
                          <td className="p-4">
                            <span className={`flex items-center gap-1.5 font-bold text-xs ${user.status === 'Active' ? 'text-farm-primary' : 'text-farm-outline'}`}>
                              <span className={`w-2 h-2 rounded-full ${user.status === 'Active' ? 'bg-farm-primary animate-pulse' : 'bg-farm-outline'}`} />
                              {user.status}
                            </span>
                          </td>
                          <td className="p-4 text-farm-outline font-mono text-[11px]">{user.lastActive}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Roles & Permissions Matrix Preview (4 Spans) */}
              <div className="col-span-12 lg:col-span-4 space-y-6">
                {/* Institutional Roles Card */}
                <div className="bg-white border border-farm-outline-variant/30 rounded-2xl p-5 shadow-sm space-y-3">
                  <div className="flex justify-between items-center border-b border-farm-outline-variant/20 pb-2">
                    <h3 className="text-sm font-bold text-farm-on-surface">Institutional Roles</h3>
                    <button onClick={() => triggerToast('New role wizard opened.')} className="text-xs font-bold text-farm-primary hover:underline">
                      New Role
                    </button>
                  </div>

                  <div className="space-y-2 text-xs">
                    {[
                      { name: 'Field Supervisor', users: '4 Users assigned' },
                      { name: 'Financial Controller', users: '1 User assigned' },
                      { name: 'Fleet Manager', users: '2 Users assigned' },
                    ].map((role) => (
                      <div
                        key={role.name}
                        onClick={() => setSelectedRolePreview(role.name)}
                        className={`p-3 rounded-xl border flex justify-between items-center cursor-pointer transition-all ${
                          selectedRolePreview === role.name ? 'border-farm-primary bg-farm-primary/5 shadow-sm' : 'border-farm-outline-variant/30 hover:bg-farm-surface-container-low'
                        }`}
                      >
                        <div>
                          <p className="font-bold text-farm-on-surface">{role.name}</p>
                          <p className="text-[10px] text-farm-outline">{role.users}</p>
                        </div>
                        <span className="material-symbols-outlined text-farm-primary text-[18px]">edit</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Permissions Matrix Preview */}
                <div className="bg-farm-on-background text-white rounded-2xl overflow-hidden shadow-md">
                  <div className="p-4 bg-farm-surface-variant/20 border-b border-white/10">
                    <h3 className="text-sm font-bold text-white">Permissions Matrix</h3>
                    <p className="text-[10px] text-white/70">Real-time access preview for &apos;{selectedRolePreview}&apos;</p>
                  </div>

                  <div className="p-4 grid grid-cols-2 gap-3 text-xs">
                    <div className="bg-white/10 p-3 rounded-xl border border-white/10">
                      <p className="text-[9px] uppercase tracking-widest text-white/60 mb-0.5">Finance</p>
                      <span className="text-farm-error font-bold text-[11px] flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">block</span> NO ACCESS
                      </span>
                    </div>

                    <div className="bg-white/10 p-3 rounded-xl border border-white/10">
                      <p className="text-[9px] uppercase tracking-widest text-white/60 mb-0.5">Machinery</p>
                      <span className="text-farm-primary-fixed-dim font-bold text-[11px] flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">check_circle</span> READ/WRITE
                      </span>
                    </div>

                    <div className="bg-white/10 p-3 rounded-xl border border-white/10">
                      <p className="text-[9px] uppercase tracking-widest text-white/60 mb-0.5">Inventory</p>
                      <span className="text-farm-primary-fixed-dim font-bold text-[11px] flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">visibility</span> READ ONLY
                      </span>
                    </div>

                    <div className="bg-white/10 p-3 rounded-xl border border-white/10">
                      <p className="text-[9px] uppercase tracking-widest text-white/60 mb-0.5">Reports</p>
                      <span className="text-farm-primary-fixed-dim font-bold text-[11px] flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">check_circle</span> FULL ACCESS
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </main>
        )}

        {/* Modal: Invite User */}
        {showInviteModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-farm-outline-variant/30 space-y-4">
              <div className="flex justify-between items-center border-b border-farm-outline-variant/20 pb-3">
                <h3 className="text-lg font-bold text-farm-on-surface">Invite Team Member</h3>
                <button onClick={() => setShowInviteModal(false)} className="text-farm-secondary hover:text-farm-on-surface">
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              <form onSubmit={handleInviteUser} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-farm-secondary uppercase mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Raul Vargas"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    className="w-full bg-farm-surface border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-farm-primary outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-farm-secondary uppercase mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    placeholder="r.vargas@farmos.enterprise"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    className="w-full bg-farm-surface border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-farm-primary outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-farm-secondary uppercase mb-1">Institutional Role</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as UserRecord['role'])}
                    className="w-full bg-farm-surface border border-farm-outline-variant/40 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-farm-primary outline-none"
                  >
                    <option value="Field Supervisor">Field Supervisor</option>
                    <option value="Financial Controller">Financial Controller</option>
                    <option value="Fleet Manager">Fleet Manager</option>
                    <option value="Machinery Op">Machinery Op</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>

                <div className="pt-3 border-t border-farm-outline-variant/20 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowInviteModal(false)}
                    className="px-4 py-2 bg-farm-surface-container text-farm-on-surface text-xs font-semibold rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-farm-primary text-white text-xs font-bold rounded-lg shadow-md hover:bg-farm-primary/90"
                  >
                    Send Invitation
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
