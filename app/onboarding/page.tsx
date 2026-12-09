'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createOrganizationAction } from '@/lib/actions';
import { LanguageChoice, useAdoptionLanguage } from '@/lib/adoption-language';
import { seasonTypeLabels } from '@/lib/constants';
import type { SeasonType } from '@/lib/types';
import { Button, Field, Input, Select, useAction } from '@/components/kit';
import { onboardingCopy, seasonHindi, states } from './copy';

/** Kharif Jun–Oct, Rabi Nov–Mar, Zaid Apr–May. */
function guessSeason(): SeasonType {
  const month = new Date().getMonth() + 1;
  if (month >= 6 && month <= 10) return 'kharif';
  if (month >= 11 || month <= 3) return 'rabi';
  return 'zaid';
}

export default function OnboardingPage() {
  const router = useRouter();
  const [run, isPending] = useAction();
  const language = useAdoptionLanguage();
  const t = onboardingCopy[language];
  const [formError, setFormError] = useState<'farmRequired' | 'signIn' | 'failed'>();
  const [farmName, setFarmName] = useState('');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('');
  const [state, setState] = useState('');
  const [totalAcres, setTotalAcres] = useState('');
  const [seasonType, setSeasonType] = useState<SeasonType>(guessSeason);
  const [seedStarterData, setSeedStarterData] = useState(true);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(undefined);
    if (!farmName.trim()) {
      setFormError('farmRequired');
      return;
    }

    run(
      () => createOrganizationAction({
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
        onError: (message) => setFormError(message === 'Please sign in first.' ? 'signIn' : 'failed'),
      }
    );
  }

  return (
    <main lang={language} className="min-h-screen bg-farm-background flex items-center justify-center p-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-3 flex justify-end"><LanguageChoice language={language} /></div>
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 shrink-0 rounded-xl bg-farm-primary flex items-center justify-center text-white">
            <span aria-hidden="true" className="material-symbols-outlined">agriculture</span>
          </div>
          <div>
            <h1 className="text-2xl font-bold text-farm-on-surface">{t.heading}</h1>
            <p className="text-sm text-farm-on-surface-variant">{t.intro}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} aria-busy={isPending}
          className="bg-white rounded-2xl border border-farm-outline-variant/30 shadow-sm p-4 sm:p-6 space-y-5">
          <Field label={t.farm} required>
            <Input required value={farmName} aria-describedby="farm-name-hint"
              onChange={(event) => setFarmName(event.target.value)} />
          </Field>
          <p id="farm-name-hint" className="text-xs text-farm-on-surface-variant">{t.farmHint}</p>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label={t.village}>
              <Input value={village} onChange={(event) => setVillage(event.target.value)} />
            </Field>
            <Field label={t.district}>
              <Input value={district} onChange={(event) => setDistrict(event.target.value)} />
            </Field>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label={t.state}>
              <Select value={state} onChange={(event) => setState(event.target.value)}>
                <option value="">{t.select}</option>
                {states.map(([name, hindi]) => (
                  <option key={name} value={name}>{language === 'hi' ? hindi : name}</option>
                ))}
              </Select>
            </Field>
            <div>
              <Field label={t.acres}>
                <Input type="number" min="0" step="any" inputMode="decimal" value={totalAcres}
                  aria-describedby="land-area-hint" onChange={(event) => setTotalAcres(event.target.value)} />
              </Field>
              <p id="land-area-hint" className="text-xs text-farm-on-surface-variant mt-1">{t.acresHint}</p>
            </div>
          </div>

          <div>
            <Field label={t.season}>
              <Select value={seasonType} aria-describedby="season-hint"
                onChange={(event) => setSeasonType(event.target.value as SeasonType)}>
                {(Object.keys(seasonTypeLabels) as SeasonType[]).map((value) => (
                  <option key={value} value={value}>
                    {language === 'hi' ? seasonHindi[value] : seasonTypeLabels[value]}
                  </option>
                ))}
              </Select>
            </Field>
            <p id="season-hint" className="text-xs text-farm-on-surface-variant mt-1">{t.seasonHint}</p>
          </div>

          <label className="flex items-start gap-3 p-3 bg-farm-surface-container-low rounded-lg cursor-pointer">
            <input type="checkbox" checked={seedStarterData}
              onChange={(event) => setSeedStarterData(event.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-farm-primary" />
            <span className="text-sm">
              <span className="font-bold block text-farm-on-surface">{t.seed}</span>
              <span className="text-farm-on-surface-variant text-xs">{t.seedHint}</span>
            </span>
          </label>

          <div role="alert" className={formError ? 'text-sm font-medium text-red-800' : 'sr-only'}>
            {formError && t[formError]}
          </div>
          <Button type="submit" loading={isPending} className="w-full">
            {isPending ? t.pending : t.submit}
          </Button>
        </form>
      </div>
    </main>
  );
}
