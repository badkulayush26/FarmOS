'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { farmProfile, fieldNames } from '@/lib/farmos-data';

type FieldStatus = 'cultivated' | 'fallow' | 'needs-attention';

type FarmField = {
  id: string;
  name: string;
  code: string;
  area: number;
  status: FieldStatus;
  crop: string;
  supervisor: string;
  lastActivity: string;
  moisture: string;
};

const acreages = [72.9, 20.4, 33.3, 13.9, 8.7, 5.9, 20.5, 3.8, 1.0, 6.0, 1.7, 2.3, 6.9];
const fallowFields = new Set(['Bheekam 2', 'Tukdi 1', 'Tukdi 2']);

const fields: FarmField[] = fieldNames.map((name, index) => ({
  id: `field-${index + 1}`,
  name,
  code: `HF-${String(index + 1).padStart(2, '0')}`,
  area: acreages[index] ?? 0,
  status: fallowFields.has(name) ? 'fallow' : index % 5 === 0 ? 'needs-attention' : 'cultivated',
  crop: fallowFields.has(name) ? 'Uncultivated' : farmProfile.currentCrop,
  supervisor: 'Bheekam',
  lastActivity: fallowFields.has(name) ? 'Marked uncultivated this season' : 'Soybean monitoring logged',
  moisture: fallowFields.has(name) ? 'N/A' : `${18 + (index % 8)}%`,
}));

const statusStyles: Record<FieldStatus, string> = {
  cultivated: 'bg-farm-primary/10 text-farm-primary',
  fallow: 'bg-farm-outline-variant/30 text-farm-on-surface-variant',
  'needs-attention': 'bg-amber-100 text-amber-800',
};

export default function FieldsPage() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | FieldStatus>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return fields.filter((field) => {
      if (status !== 'all' && field.status !== status) return false;
      if (!q) return true;
      return [field.name, field.code, field.crop, field.supervisor].some((value) =>
        value.toLowerCase().includes(q)
      );
    });
  }, [query, status]);

  const cultivatedArea = fields.filter((field) => field.status !== 'fallow').reduce((sum, field) => sum + field.area, 0);
  const fallowArea = fields.filter((field) => field.status === 'fallow').reduce((sum, field) => sum + field.area, 0);

  return (
    <AppShell searchPlaceholder="Search fields, crops, or IDs..." onSearchChange={setQuery}>
      <div className="p-8 flex-1 min-h-[calc(100vh-64px)] bg-farm-surface-bright">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-bold text-farm-primary uppercase tracking-widest mb-2">Fields</p>
            <h2 className="text-headline-lg font-bold text-farm-on-surface tracking-tight">Field Workspaces</h2>
            <p className="text-farm-on-surface-variant text-body-md mt-1">
              {farmProfile.mappedFields} mapped fields from Google Earth KML across {farmProfile.shortLocation}.
            </p>
          </div>
          <button className="px-4 py-2.5 bg-farm-primary text-white text-xs font-semibold rounded-lg flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">add_location</span>
            Add Field
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-5 mb-8">
          <div className="bg-white rounded-xl border border-farm-outline-variant/20 p-5 shadow-sm">
            <p className="text-xs uppercase tracking-wider text-farm-outline font-bold">Total Farm</p>
            <p className="text-3xl font-bold text-farm-on-surface mt-2">{farmProfile.totalAcreage}</p>
            <p className="text-sm text-farm-on-surface-variant">acres</p>
          </div>
          <div className="bg-white rounded-xl border border-farm-outline-variant/20 p-5 shadow-sm">
            <p className="text-xs uppercase tracking-wider text-farm-outline font-bold">Mapped</p>
            <p className="text-3xl font-bold text-farm-primary mt-2">{farmProfile.mappedAcreage}</p>
            <p className="text-sm text-farm-on-surface-variant">acres in this KML</p>
          </div>
          <div className="bg-white rounded-xl border border-farm-outline-variant/20 p-5 shadow-sm">
            <p className="text-xs uppercase tracking-wider text-farm-outline font-bold">Cultivated</p>
            <p className="text-3xl font-bold text-farm-on-surface mt-2">{cultivatedArea.toFixed(1)}</p>
            <p className="text-sm text-farm-on-surface-variant">acres currently active</p>
          </div>
          <div className="bg-white rounded-xl border border-farm-outline-variant/20 p-5 shadow-sm">
            <p className="text-xs uppercase tracking-wider text-farm-outline font-bold">Fallow</p>
            <p className="text-3xl font-bold text-farm-on-surface mt-2">{fallowArea.toFixed(1)}</p>
            <p className="text-sm text-farm-on-surface-variant">acres uncultivated</p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-farm-outline-variant/20 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-farm-outline-variant/20 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(['all', 'cultivated', 'needs-attention', 'fallow'] as const).map((option) => (
                <button
                  key={option}
                  onClick={() => setStatus(option)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    status === option ? 'bg-farm-primary text-white' : 'bg-farm-surface-container text-farm-on-surface-variant hover:bg-farm-surface-container-high'
                  }`}
                >
                  {option === 'all' ? 'All' : option.replace('-', ' ')}
                </button>
              ))}
            </div>
            <span className="text-xs text-farm-on-surface-variant">{filtered.length} fields shown</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 p-5">
            {filtered.map((field) => (
              <button
                key={field.id}
                onClick={() => router.push(`/fields/${field.id}`)}
                className="text-left rounded-xl border border-farm-outline-variant/20 bg-farm-surface-container-lowest p-5 hover:shadow-md hover:border-farm-primary/30 transition-all"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-farm-on-surface">{field.name}</h3>
                    <p className="text-xs text-farm-outline font-mono mt-1">{field.code}</p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold capitalize ${statusStyles[field.status]}`}>
                    {field.status.replace('-', ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 mt-5 text-sm">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-farm-outline">Area</p>
                    <p className="font-bold text-farm-on-surface">{field.area.toFixed(1)} acres</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-farm-outline">Crop</p>
                    <p className="font-bold text-farm-on-surface">{field.crop}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-farm-outline">Supervisor</p>
                    <p className="font-bold text-farm-on-surface">{field.supervisor}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-farm-outline">Moisture</p>
                    <p className="font-bold text-farm-on-surface">{field.moisture}</p>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-farm-outline-variant/20 flex items-center justify-between gap-3">
                  <p className="text-xs text-farm-on-surface-variant truncate">{field.lastActivity}</p>
                  <span className="material-symbols-outlined text-farm-primary text-[18px]">chevron_right</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
