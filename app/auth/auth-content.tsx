'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import { asciiDigits, normalizePhone } from '@/lib/adoption-phone';
import { LanguageChoice, useAdoptionLanguage } from '@/lib/adoption-language';
import { Button, Field, Input } from '@/components/kit';
import { authCopy } from './copy';

type Mode = 'login' | 'signup' | 'forgot' | 'reset';
type Feedback = { text: string; error?: boolean };

export function AuthContent({ phoneEnabled }: { phoneEnabled: boolean }) {
  const params = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get('type') === 'recovery' ? 'reset' : 'login');
  const [method, setMethod] = useState<'email' | 'sms'>('email');
  const [feedback, setFeedback] = useState<Feedback>();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const language = useAdoptionLanguage();
  const t = authCopy[language];
  const sms = phoneEnabled && mode === 'login' && method === 'sms';

  const requestedPath = params.get('next');
  const nextPath = requestedPath && /^\/(?!\/)[^\\\s]*$/.test(requestedPath) ? requestedPath : '/';

  function fail(text: string) {
    setFeedback({ text, error: true });
  }

  function changeMode(next: Mode) {
    setFeedback(undefined);
    setPassword('');
    setShowPassword(false);
    setMode(next);
    headingRef.current?.focus();
  }

  function changeMethod(next: 'email' | 'sms') {
    setMethod(next);
    setFeedback(undefined);
    setCode('');
    setSentTo('');
    setPassword('');
    setShowPassword(false);
  }

  async function run(action: (supabase: ReturnType<typeof createSupabaseBrowserClient>) => Promise<void>) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setFeedback(undefined);
    try {
      await action(createSupabaseBrowserClient());
    } catch {
      fail(t.network);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function sendCode() {
    const normalized = normalizePhone(phone);
    if (!normalized) {
      fail(t.invalidPhone);
      return;
    }

    void run(async (supabase) => {
      const { error } = await supabase.auth.signInWithOtp({
        phone: normalized,
        options: { channel: 'sms', shouldCreateUser: true, data: { phone: normalized } },
      });
      if (error) return fail(error.status === 429 ? t.waitRetry : t.smsUnavailable);

      setSentTo(normalized);
      setCode('');
      setFeedback({ text: t.sentCode + normalized });
      requestAnimationFrame(() => document.getElementById('sms-code')?.focus());
    });
  }

  function submitPhone(event: FormEvent) {
    event.preventDefault();
    if (!sentTo) {
      sendCode();
      return;
    }

    const token = asciiDigits(code.trim());
    if (!/^\d{6}$/.test(token)) return fail(t.invalidCode);
    void run(async (supabase) => {
      const { data, error } = await supabase.auth.verifyOtp({ phone: sentTo, token, type: 'sms' });
      if (error || !data.session) return fail(error?.status === 429 ? t.waitRetry : t.expiredCode);
      window.location.assign(nextPath);
    });
  }

  function submitEmail(event: FormEvent) {
    event.preventDefault();
    if ((mode === 'signup' || mode === 'reset') && password.length < 8) {
      return fail(t.passwordLength);
    }
    if (mode === 'signup' && !fullName.trim()) return fail(t.enterName);

    void run(async (supabase) => {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) {
          return fail(error.code === 'email_not_confirmed' ? t.unconfirmedEmail : t.invalidLogin);
        }
        window.location.assign(nextPath);
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim(), phone: contactPhone.trim() || null } },
        });
        if (error) {
          return fail(error.code === 'user_already_exists' ? t.registeredEmail : t.tryAgain);
        }
        if (data.session) {
          window.location.assign('/onboarding');
          return;
        }
        changeMode('login');
        setFeedback({ text: t.confirmEmail });
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth?type=recovery`,
        });
        if (error) return fail(error.status === 429 ? t.waitRetry : t.tryAgain);
        changeMode('login');
        setFeedback({ text: t.resetSent });
      } else {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) return fail(t.tryAgain);
        window.location.assign('/');
      }
    });
  }

  const intro = mode === 'login' ? (sms ? t.smsIntro : t.emailIntro)
    : mode === 'signup' ? t.signupIntro
    : mode === 'forgot' ? t.forgotIntro
    : t.resetIntro;
  const textButton = 'min-h-11 px-1 text-sm font-bold text-farm-primary hover:underline focus-visible:outline-farm-primary';

  return (
    <div lang={language} className="min-h-screen bg-farm-background text-farm-on-surface flex flex-col">
      <header className="w-full bg-white border-b border-farm-outline-variant/30 px-6 py-3 flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-farm-primary flex items-center justify-center text-white">
          <span aria-hidden="true" className="material-symbols-outlined text-[20px]">agriculture</span>
        </div>
        <div className="flex-1">
          <p lang="en" className="font-bold text-farm-on-surface text-base">FarmOS</p>
          <p className="text-xs font-semibold text-farm-primary">{t.tagline}</p>
        </div>
        <LanguageChoice language={language} />
      </header>

      <main className="flex-1 flex flex-col md:flex-row">
        <div className="hidden md:flex flex-1 items-center justify-center p-12 bg-farm-on-background text-white">
          <div className="max-w-md space-y-6">
            <p className="text-4xl font-extrabold leading-tight">{t.hero}</p>
            <p className="text-sm text-farm-secondary-fixed-dim leading-relaxed">{t.heroDetail}</p>
          </div>
        </div>

        <section aria-labelledby="auth-heading" className="flex-1 flex items-center justify-center p-6 md:p-8">
          <div className="w-full max-w-sm space-y-4">
            <div>
              <h1 id="auth-heading" ref={headingRef} tabIndex={-1} className="text-2xl font-bold">{t[mode]}</h1>
              <p className="text-sm text-farm-on-surface-variant mt-1">{intro}</p>
            </div>

            {phoneEnabled && mode === 'login' && (
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant={sms ? 'secondary' : 'primary'} aria-pressed={!sms} disabled={busy} onClick={() => changeMethod('email')}>
                  {t.emailMethod}
                </Button>
                <Button type="button" variant={sms ? 'primary' : 'secondary'} aria-pressed={sms} disabled={busy} onClick={() => changeMethod('sms')}>
                  {t.smsMethod}
                </Button>
              </div>
            )}
            <div role="status" className={feedback && !feedback.error ? 'text-sm text-farm-primary' : 'sr-only'}>
              {feedback && !feedback.error && feedback.text}
            </div>
            <div role="alert" className={feedback?.error ? 'text-sm font-medium text-red-800' : 'sr-only'}>
              {feedback?.error && feedback.text}
            </div>

            {sms ? (
              <form onSubmit={submitPhone} aria-busy={busy} className="space-y-4">
                {sentTo ? (
                  <>
                    <Field label={t.code} required>
                      <Input id="sms-code" type="text" inputMode="numeric" autoComplete="one-time-code" value={code}
                        required maxLength={6} onChange={(event) => setCode(event.target.value)} />
                    </Field>
                    <Button type="submit" loading={busy} className="w-full">{busy ? t.checking : t.verify}</Button>
                    <div className="flex flex-wrap justify-between gap-2">
                      <button className={textButton} type="button" disabled={busy} onClick={sendCode}>{t.resend}</button>
                      <button className={textButton} type="button" disabled={busy} onClick={() => {
                        setSentTo('');
                        setCode('');
                        setFeedback(undefined);
                        requestAnimationFrame(() => document.getElementById('sms-phone')?.focus());
                      }}>{t.changePhone}</button>
                    </div>
                  </>
                ) : (
                  <>
                    <Field label={t.phone} required>
                      <Input id="sms-phone" type="tel" autoComplete="tel" value={phone} required maxLength={28}
                        aria-describedby="phone-hint" onChange={(event) => setPhone(event.target.value)} />
                    </Field>
                    <p id="phone-hint" className="text-xs text-farm-on-surface-variant">{t.phoneHint}</p>
                    <Button type="submit" loading={busy} className="w-full">{busy ? t.sending : t.sendCode}</Button>
                  </>
                )}
              </form>
            ) : (
              <form onSubmit={submitEmail} aria-busy={busy} className="space-y-4">
                {mode === 'signup' && (
                  <Field label={t.name} required>
                    <Input required autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} />
                  </Field>
                )}
                {mode !== 'reset' && (
                  <Field label={t.email} required>
                    <Input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
                  </Field>
                )}
                {mode === 'signup' && (
                  <Field label={t.profilePhone} hint={t.profilePhoneHint}>
                    <Input type="tel" autoComplete="tel" value={contactPhone} onChange={(event) => setContactPhone(event.target.value)} />
                  </Field>
                )}
                {mode !== 'forgot' && (
                  <div className="flex items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <Field label={mode === 'reset' ? t.newPassword : t.password} required>
                        <Input type={showPassword ? 'text' : 'password'} required minLength={mode === 'login' ? undefined : 8}
                          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                          value={password} onChange={(event) => setPassword(event.target.value)} />
                      </Field>
                    </div>
                    <Button type="button" variant="secondary" aria-label={showPassword ? t.hidePassword : t.showPassword}
                      onClick={() => setShowPassword(!showPassword)}>
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px]">{showPassword ? 'visibility_off' : 'visibility'}</span>
                    </Button>
                  </div>
                )}
                <Button type="submit" loading={busy} className="w-full">
                  {mode === 'forgot' ? t.sendReset : mode === 'reset' ? t.savePassword : t[mode]}
                </Button>
                {mode === 'login' && (
                  <div className="flex flex-wrap justify-between gap-2">
                    <button type="button" className={textButton} disabled={busy} onClick={() => changeMode('forgot')}>{t.forgot}</button>
                    <button type="button" className={textButton} disabled={busy} onClick={() => changeMode('signup')}>{t.signup}</button>
                  </div>
                )}
                {(mode === 'signup' || mode === 'forgot') && (
                  <button type="button" className={`w-full ${textButton}`} disabled={busy} onClick={() => changeMode('login')}>{t.back}</button>
                )}
              </form>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
