'use client';

import { AppShell } from '@/components/layout/app-shell';
import { farmProfile } from '@/lib/farmos-data';

const reportCards = [
  {
    title: 'Daily Work Summary',
    description: 'Activities completed, pending work, labour count, machinery used, and diesel movement.',
    icon: 'today',
    cadence: 'Daily',
  },
  {
    title: 'Field Activity History',
    description: 'Field-wise timeline covering sowing, spraying, irrigation, repairs, photos, and notes.',
    icon: 'timeline',
    cadence: 'Per field',
  },
  {
    title: 'Machine Utilization',
    description: 'Tractor usage, implement allocation, maintenance events, and fuel consumption.',
    icon: 'agriculture',
    cadence: 'Weekly',
  },
  {
    title: 'Inventory Movement',
    description: 'Diesel, seed, fertilizer, chemicals, spare parts, purchases, consumption, and alerts.',
    icon: 'inventory_2',
    cadence: 'Weekly',
  },
  {
    title: 'Season Finance',
    description: 'Costs by field, crop, activity, machine, labour, and warehouse movement.',
    icon: 'payments',
    cadence: 'Season',
  },
  {
    title: 'Owner Transparency Pack',
    description: 'A concise PDF-ready view for evening review with Bheekam and Vicky.',
    icon: 'picture_as_pdf',
    cadence: 'On demand',
  },
];

export default function ReportsPage() {
  return (
    <AppShell searchPlaceholder="Search reports, fields, activities, or costs...">
      <div className="p-8 flex-1 min-h-[calc(100vh-64px)] bg-farm-surface-bright">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4">
          <div>
            <p className="text-xs font-bold text-farm-primary uppercase tracking-widest mb-2">
              Reports
            </p>
            <h2 className="text-headline-lg font-bold text-farm-on-surface tracking-tight">
              Operational Intelligence
            </h2>
            <p className="text-farm-on-surface-variant text-body-md mt-1">
              Convert daily activity logs into owner-ready summaries for {farmProfile.farmName}.
            </p>
          </div>
          <button className="px-4 py-2.5 bg-farm-primary text-white font-label-md text-xs font-semibold rounded-lg hover:bg-farm-primary/90 transition-all flex items-center gap-2 active:scale-95">
            <span className="material-symbols-outlined text-[18px]">file_download</span>
            Export PDF
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          <div className="bg-white p-6 rounded-xl border border-farm-outline-variant/20 shadow-sm">
            <p className="text-xs text-farm-on-surface-variant font-medium uppercase tracking-wider">Farm</p>
            <h3 className="text-2xl font-bold text-farm-on-surface mt-2">{farmProfile.farmName}</h3>
            <p className="text-sm text-farm-on-surface-variant mt-1">{farmProfile.location}</p>
          </div>
          <div className="bg-white p-6 rounded-xl border border-farm-outline-variant/20 shadow-sm">
            <p className="text-xs text-farm-on-surface-variant font-medium uppercase tracking-wider">Mapped Coverage</p>
            <h3 className="text-2xl font-bold text-farm-on-surface mt-2">
              {farmProfile.mappedAcreage} / {farmProfile.totalAcreage} acres
            </h3>
            <p className="text-sm text-farm-on-surface-variant mt-1">{farmProfile.mappedFields} fields from current KML</p>
          </div>
          <div className="bg-white p-6 rounded-xl border border-farm-outline-variant/20 shadow-sm">
            <p className="text-xs text-farm-on-surface-variant font-medium uppercase tracking-wider">Season</p>
            <h3 className="text-2xl font-bold text-farm-on-surface mt-2">{farmProfile.currentSeason}</h3>
            <p className="text-sm text-farm-on-surface-variant mt-1">Current crop: {farmProfile.currentCrop}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {reportCards.map((report) => (
            <article key={report.title} className="bg-white rounded-xl border border-farm-outline-variant/20 p-6 shadow-sm hover:shadow-md transition-all">
              <div className="flex items-start justify-between gap-4">
                <div className="h-12 w-12 rounded-xl bg-farm-primary/10 text-farm-primary flex items-center justify-center">
                  <span className="material-symbols-outlined">{report.icon}</span>
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-1 rounded-full bg-farm-surface-container text-farm-on-surface-variant">
                  {report.cadence}
                </span>
              </div>
              <h3 className="text-lg font-bold text-farm-on-surface mt-5">{report.title}</h3>
              <p className="text-sm text-farm-on-surface-variant mt-2 leading-6">{report.description}</p>
              <button className="mt-5 text-sm font-bold text-farm-primary hover:underline">
                Open report
              </button>
            </article>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
