'use client';

import { useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { farmProfile, fieldNames, machinery, workers } from '@/lib/farmos-data';

const acreages = [72.9, 20.4, 33.3, 13.9, 8.7, 5.9, 20.5, 3.8, 1.0, 6.0, 1.7, 2.3, 6.9];
const fallowFields = new Set(['Bheekam 2', 'Tukdi 1', 'Tukdi 2']);

const timeline = [
  { time: '07:45 AM', title: 'Morning plan reviewed', detail: 'Owner/father priorities discussed with Bheekam.' },
  { time: '09:20 AM', title: 'Field condition update', detail: 'Crop and moisture status logged for evening transparency.' },
  { time: '05:30 PM', title: 'Evening report pending', detail: 'Supervisor update will close the daily activity loop.' },
];

export default function FieldDetailPage() {
  const params = useParams();
  const router = useRouter();
  const field = useMemo(() => {
    const rawId = typeof params.id === 'string' ? params.id : '';
    const index = Number(rawId.replace('field-', '')) - 1;
    const name = fieldNames[index];
    if (!name) return null;
    const isFallow = fallowFields.has(name);
    return {
      id: rawId,
      name,
      code: `HF-${String(index + 1).padStart(2, '0')}`,
      area: acreages[index] ?? 0,
      crop: isFallow ? 'Uncultivated' : farmProfile.currentCrop,
      status: isFallow ? 'Fallow' : 'Active',
      supervisor: 'Bheekam',
      assistant: 'Vicky',
      soil: 'To be updated',
      irrigation: 'To be logged',
      note: isFallow ? 'No active crop this season.' : 'Kharif soybean season; variety not pre-decided.',
    };
  }, [params.id]);

  if (!field) {
    return (
      <AppShell searchPlaceholder="Search fields...">
        <div className="p-8 flex flex-col items-center justify-center min-h-[calc(100vh-64px)]">
          <span className="material-symbols-outlined text-5xl text-farm-error mb-3">error</span>
          <h2 className="text-xl font-bold text-farm-on-surface">Field not found</h2>
          <button onClick={() => router.push('/fields')} className="mt-4 px-4 py-2 rounded-lg bg-farm-primary text-white text-sm font-bold">
            Back to Fields
          </button>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell searchPlaceholder="Search fields, activities, or notes...">
      <div className="p-8 flex-1 min-h-[calc(100vh-64px)] bg-farm-surface-bright">
        <nav className="flex items-center gap-2 text-xs text-farm-outline uppercase tracking-widest mb-5">
          <button onClick={() => router.push('/fields')} className="hover:text-farm-primary">Fields</button>
          <span className="material-symbols-outlined text-[14px]">chevron_right</span>
          <span className="text-farm-on-surface font-bold">{field.name}</span>
        </nav>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8">
          <div>
            <p className="text-xs font-bold text-farm-primary uppercase tracking-widest mb-2">Field Workspace</p>
            <h2 className="text-headline-lg font-bold text-farm-on-surface tracking-tight">{field.name}</h2>
            <p className="text-farm-on-surface-variant mt-1">
              {field.code} • {field.area.toFixed(1)} acres • {field.crop}
            </p>
          </div>
          <div className="flex gap-3">
            <button className="px-4 py-2.5 bg-white border border-farm-outline-variant/30 rounded-lg text-xs font-bold flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">photo_camera</span>
              Upload Photo
            </button>
            <button className="px-4 py-2.5 bg-farm-primary text-white rounded-lg text-xs font-bold flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">add</span>
              Log Activity
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-5 mb-8">
          {[
            ['Status', field.status],
            ['Supervisor', field.supervisor],
            ['Assistant', field.assistant],
            ['Irrigation', field.irrigation],
          ].map(([label, value]) => (
            <div key={label} className="bg-white rounded-xl border border-farm-outline-variant/20 p-5 shadow-sm">
              <p className="text-xs uppercase tracking-wider text-farm-outline font-bold">{label}</p>
              <p className="text-xl font-bold text-farm-on-surface mt-2">{value}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
          <section className="xl:col-span-2 bg-white rounded-xl border border-farm-outline-variant/20 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-farm-outline-variant/20">
              <h3 className="text-xl font-bold text-farm-on-surface">Activity Timeline</h3>
              <p className="text-sm text-farm-on-surface-variant mt-1">Everything done in this field should be logged here.</p>
            </div>
            <div className="p-5 space-y-5">
              {timeline.map((event) => (
                <div key={event.time} className="flex gap-4">
                  <div className="w-24 text-xs font-mono text-farm-outline pt-1">{event.time}</div>
                  <div className="relative flex-1 pb-5 border-l border-farm-outline-variant/30 pl-5 last:pb-0">
                    <span className="absolute -left-1.5 top-1 h-3 w-3 rounded-full bg-farm-primary ring-4 ring-white" />
                    <h4 className="font-bold text-farm-on-surface">{event.title}</h4>
                    <p className="text-sm text-farm-on-surface-variant mt-1">{event.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <aside className="space-y-6">
            <div className="bg-white rounded-xl border border-farm-outline-variant/20 p-5 shadow-sm">
              <h3 className="text-lg font-bold text-farm-on-surface">Field Notes</h3>
              <p className="text-sm text-farm-on-surface-variant leading-6 mt-3">{field.note}</p>
            </div>
            <div className="bg-white rounded-xl border border-farm-outline-variant/20 p-5 shadow-sm">
              <h3 className="text-lg font-bold text-farm-on-surface">Assigned Resources</h3>
              <div className="mt-4 space-y-3">
                {[machinery[0], machinery[1], machinery[6]].map((item) => (
                  <div key={item.name} className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-semibold text-farm-on-surface">{item.name}</span>
                    <span className="text-farm-on-surface-variant">{item.status}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-farm-outline-variant/20 p-5 shadow-sm">
              <h3 className="text-lg font-bold text-farm-on-surface">People</h3>
              <div className="mt-4 space-y-3">
                {workers.map((worker) => (
                  <div key={worker.name} className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-semibold text-farm-on-surface">{worker.name}</span>
                    <span className="text-farm-on-surface-variant">{worker.type}</span>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
