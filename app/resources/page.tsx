'use client';

import { AppShell } from '@/components/layout/app-shell';
import { machinery, workers } from '@/lib/farmos-data';

const resourceGroups = [
  { label: 'Tractors', value: '3', note: '60 HP, 45 HP, orchard 28 HP', icon: 'agriculture' },
  { label: 'Implements', value: '8', note: 'Cultivators, drills, leveller, plough', icon: 'construction' },
  { label: 'Motors', value: '4-5', note: '5 HP to 10 HP irrigation motors', icon: 'water_pump' },
  { label: 'Core Team', value: '2', note: 'Bheekam and Vicky', icon: 'groups' },
];

export default function ResourcesPage() {
  return (
    <AppShell searchPlaceholder="Search machinery, implements, motors, or workers...">
      <div className="p-8 flex-1 min-h-[calc(100vh-64px)] bg-farm-surface-bright">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4">
          <div>
            <p className="text-xs font-bold text-farm-primary uppercase tracking-widest mb-2">
              Resource Control
            </p>
            <h2 className="text-headline-lg font-bold text-farm-on-surface tracking-tight">
              Machinery, Implements & Labour
            </h2>
            <p className="text-farm-on-surface-variant text-body-md mt-1">
              See what is available before planning tomorrow&apos;s farm work.
            </p>
          </div>
          <button className="px-4 py-2.5 bg-farm-primary text-white font-label-md text-xs font-semibold rounded-lg hover:bg-farm-primary/90 transition-all flex items-center gap-2 active:scale-95">
            <span className="material-symbols-outlined text-[18px]">add</span>
            Add Resource
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 mb-8">
          {resourceGroups.map((group) => (
            <div key={group.label} className="bg-white rounded-xl border border-farm-outline-variant/20 p-6 shadow-sm">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs text-farm-on-surface-variant font-medium uppercase tracking-wider">
                    {group.label}
                  </p>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-4xl font-bold text-farm-on-surface">{group.value}</span>
                    <span className="text-sm text-farm-on-surface-variant">available</span>
                  </div>
                </div>
                <div className="h-11 w-11 rounded-xl bg-farm-primary/10 text-farm-primary flex items-center justify-center">
                  <span className="material-symbols-outlined">{group.icon}</span>
                </div>
              </div>
              <p className="text-sm text-farm-on-surface-variant mt-4">{group.note}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
          <section className="xl:col-span-2 bg-white rounded-xl border border-farm-outline-variant/20 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-farm-outline-variant/20 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-farm-on-surface">Resource Directory</h3>
                <p className="text-sm text-farm-on-surface-variant mt-1">
                  Operational assets currently tracked in FarmOS.
                </p>
              </div>
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-farm-surface-container text-farm-on-surface-variant">
                {machinery.length} records
              </span>
            </div>

            <div className="divide-y divide-farm-outline-variant/20">
              {machinery.map((item) => (
                <div key={item.name} className="p-5 flex flex-col md:flex-row md:items-center gap-4 hover:bg-farm-surface-container-low transition-colors">
                  <div className="h-12 w-12 rounded-xl bg-farm-surface-container text-farm-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined">
                      {item.category === 'Irrigation' ? 'water_drop' : item.category === 'Implement' ? 'construction' : 'agriculture'}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-bold text-farm-on-surface">{item.name}</h4>
                      <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-farm-primary/10 text-farm-primary">
                        {item.category}
                      </span>
                    </div>
                    <p className="text-sm text-farm-on-surface-variant mt-1">{item.metric}</p>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm min-w-[300px]">
                    <div>
                      <p className="text-xs uppercase tracking-wider text-farm-outline">Status</p>
                      <p className="font-semibold text-farm-on-surface">{item.status}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wider text-farm-outline">Location</p>
                      <p className="font-semibold text-farm-on-surface">{item.location}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wider text-farm-outline">Owner</p>
                      <p className="font-semibold text-farm-on-surface">{item.operator}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-xl border border-farm-outline-variant/20 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-farm-outline-variant/20">
              <h3 className="text-xl font-bold text-farm-on-surface">Workforce Snapshot</h3>
              <p className="text-sm text-farm-on-surface-variant mt-1">
                Permanent team plus daily contract labour.
              </p>
            </div>
            <div className="p-5 space-y-4">
              {workers.map((worker) => (
                <div key={worker.name} className="rounded-xl border border-farm-outline-variant/20 p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h4 className="font-bold text-farm-on-surface">{worker.name}</h4>
                      <p className="text-sm text-farm-on-surface-variant mt-1">{worker.role}</p>
                    </div>
                    <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-1 rounded-full bg-farm-surface-container text-farm-on-surface-variant">
                      {worker.type}
                    </span>
                  </div>
                  <div className="mt-4 flex items-center gap-2 text-sm">
                    <span className="h-2 w-2 rounded-full bg-farm-primary" />
                    <span className="font-semibold text-farm-on-surface">{worker.status}</span>
                  </div>
                  <p className="text-xs text-farm-on-surface-variant mt-2">{worker.currentTask}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
