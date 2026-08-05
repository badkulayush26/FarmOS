'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createOrganizationAction } from '@/lib/actions';
import { seasonTypeLabels } from '@/lib/constants';
import type { SeasonType } from '@/lib/types';
import { Button, Field, Input, Select, Toast, useAction, useToast } from '@/components/kit';

/*
  First run. A farmer arrives here straight after signing up, with no
  organisation yet. Everything except the farm name is optional so they can
  reach a working app in one screen and fill the rest in later from Settings.
*/

const INDIAN_STATES = [
  'Andhra Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Odisha',
  'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

/** Kharif Jun–Oct, Rabi Nov–Mar, Zaid Apr–May. */
function guessSeason(): SeasonType {
  const month = new Date().getMonth() + 1;
  if (month >= 6 && month <= 10) return 'kharif';
  if (month >= 11 || month <= 3) return 'rabi';
  return 'zaid';
}

export default function OnboardingPage() {
  const router = useRouter();
  const { toast, clear, error } = useToast();
  const [run, isPending] = useAction();

  const [farmName, setFarmName] = useState('');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('');
  const [state, setState] = useState('');
  const [totalAcres, setTotalAcres] = useState('');
  const [seasonType, setSeasonType] = useState<SeasonType>(guessSeason());
  const [seedStarterData, setSeedStarterData] = useState(true);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!farmName.trim()) {
      error('Please enter your farm name.');
      return;
    }

    run(
      () =>
        createOrganizationAction({
          orgName: farmName.trim(),
          farmName: farmName.trim(),
          village: village.trim() || undefined,
          district: district.trim() || undefined,
          state: state || undefined,
          totalAcres: Number(totalAcres) || 0,
          seasonType,
          seedStarterData,
        }),
      {
        onSuccess: () => {
          router.push('/');
          router.refresh();
        },
        onError: error,
      }
    );
  }

  return (
    <div className="min-h-screen bg-farm-background flex items-center justify-center p-4 py-10">
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />

      <div className="w-full max-w-lg">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-farm-primary flex items-center justify-center text-white shadow-md shadow-farm-primary/20">
            <span className="material-symbols-outlined">agriculture</span>
          </div>
          <div>
            <h1 className="text-2xl font-bold text-farm-on-surface">Set up your farm</h1>
            <p className="text-sm text-farm-outline">
              Only the name is needed. You can add the rest later.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-farm-outline-variant/30 shadow-sm p-6 space-y-5"
        >
          <Field label="Farm name" required hint="Whatever you call it — your own name works too.">
            <Input
              required
              autoFocus
              value={farmName}
              onChange={(e) => setFarmName(e.target.value)}
              placeholder="Ramesh Patel Farm"
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Village">
              <Input
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                placeholder="Koha"
              />
            </Field>
            <Field label="District">
              <Input
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="Sagar"
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="State">
              <Select value={state} onChange={(e) => setState(e.target.value)}>
                <option value="">Select…</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Total land" hint="In acres. A rough number is fine.">
              <Input
                type="number"
                min="0"
                step="0.1"
                inputMode="decimal"
                value={totalAcres}
                onChange={(e) => setTotalAcres(e.target.value)}
                placeholder="12"
              />
            </Field>
          </div>

          <Field label="Current season" hint="Picked from today's date. Change if needed.">
            <Select
              value={seasonType}
              onChange={(e) => setSeasonType(e.target.value as SeasonType)}
            >
              {(Object.keys(seasonTypeLabels) as SeasonType[]).map((s) => (
                <option key={s} value={s}>
                  {seasonTypeLabels[s]}
                </option>
              ))}
            </Select>
          </Field>

          <label className="flex items-start gap-3 p-3 bg-farm-surface-container-low rounded-lg cursor-pointer">
            <input
              type="checkbox"
              checked={seedStarterData}
              onChange={(e) => setSeedStarterData(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-farm-primary"
            />
            <span className="text-sm">
              <span className="font-bold block text-farm-on-surface">
                Add common stock items to start
              </span>
              <span className="text-farm-outline text-xs">
                Urea, DAP, diesel, seed and one tractor. You can edit or delete them.
              </span>
            </span>
          </label>

          <Button type="submit" loading={isPending} className="w-full" icon="arrow_forward">
            Create my farm
          </Button>
        </form>
      </div>
    </div>
  );
}
