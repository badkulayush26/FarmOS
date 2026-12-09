'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import { Button, Field, Input, Toast, useToast } from '@/components/kit';

type Mode = 'login' | 'signup' | 'forgot' | 'reset';

function AuthContent() {
  const params = useSearchParams();
  const supabase = createSupabaseBrowserClient();
  const { toast, clear, success, error } = useToast();

  // Supabase sends the user back here with type=recovery after a reset email.
  const initialMode: Mode = params.get('type') === 'recovery' ? 'reset' : 'login';
  const [mode, setMode] = useState<Mode>(initialMode);
  const [busy, setBusy] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const requestedPath = params.get('next');
  const nextPath = requestedPath && /^\/(?!\/)[^\\\s]*$/.test(requestedPath) ? requestedPath : '/';

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err) {
        error(
          err.message === 'Invalid login credentials'
            ? 'Email or password is wrong. Please try again.'
            : err.message
        );
        return;
      }
      success('Signed in. Taking you in…');
      window.location.href = nextPath;
    } catch {
      error('Could not reach the server. Check your internet connection.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      error('Password must be at least 8 characters.');
      return;
    }
    if (!fullName.trim()) {
      error('Please enter your name.');
      return;
    }

    setBusy(true);
    try {
      const { data, error: err } = await supabase.auth.signUp({
        email,
        password,
        options: {
          // Read by the handle_new_user() trigger to fill the profiles row.
          data: { full_name: fullName.trim(), phone: phone.trim() || null },
        },
      });
      if (err) {
        error(
          err.message.includes('already registered')
            ? 'This email already has an account. Please sign in.'
            : err.message
        );
        return;
      }

      // With email confirmation on, there is no session yet.
      if (!data.session) {
        success('Account made. Check your email to confirm, then sign in.');
        setMode('login');
        return;
      }

      success('Account made. Let us set up your farm.');
      window.location.href = '/onboarding';
    } catch {
      error('Could not reach the server. Check your internet connection.');
    } finally {
      setBusy(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth?type=recovery`,
      });
      if (err) {
        error(err.message);
        return;
      }
      success('If that email has an account, a reset link is on its way.');
      setMode('login');
    } catch {
      error('Could not reach the server. Check your internet connection.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      error('Password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) {
        error(err.message);
        return;
      }
      success('Password changed. Signing you in…');
      window.location.href = '/';
    } catch {
      error('Could not reach the server. Check your internet connection.');
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<Mode, { heading: string; sub: string }> = {
    login: { heading: 'Sign in', sub: 'Enter your email and password to open your farm.' },
    signup: { heading: 'Create your account', sub: 'Takes a minute. You need an email and a password.' },
    forgot: { heading: 'Forgot password', sub: 'We will email you a link to set a new one.' },
    reset: { heading: 'Set a new password', sub: 'Choose something you will remember.' },
  };

  return (
    <div className="min-h-screen bg-farm-background text-farm-on-surface flex flex-col">
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />

      <header className="w-full bg-white border-b border-farm-outline-variant/30 px-6 py-3 flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-farm-primary flex items-center justify-center text-white shadow-md shadow-farm-primary/20">
          <span className="material-symbols-outlined text-[20px]">agriculture</span>
        </div>
        <div>
          <h1 className="font-bold text-farm-on-surface text-base">FarmOS</h1>
          <p className="text-[10px] font-bold text-farm-primary uppercase tracking-widest">
            Farm records made simple
          </p>
        </div>
      </header>

      <main className="flex-1 flex flex-col md:flex-row">
        {/* Left: what the app actually does, in plain words. */}
        <section className="hidden md:flex flex-1 items-center justify-center p-12 bg-farm-on-background relative overflow-hidden">
          <div
            aria-hidden
            className="absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage:
                'radial-gradient(circle at 20% 30%, #fff 1px, transparent 1px), radial-gradient(circle at 70% 60%, #fff 1px, transparent 1px)',
              backgroundSize: '48px 48px, 32px 32px',
            }}
          />
          <div className="relative z-10 max-w-md text-white space-y-6">
            <h2 className="text-4xl font-extrabold leading-tight">
              Keep your farm&apos;s records in one place.
            </h2>
            <p className="text-sm text-farm-secondary-fixed-dim leading-relaxed">
              Which field was sown, who worked, what was spent, how much stock is
              left. Write it once, see it whenever you need it.
            </p>
            <ul className="space-y-3 pt-2">
              {[
                { icon: 'map', text: 'Your fields and what is growing in each' },
                { icon: 'groups', text: 'Workers, attendance and wages' },
                { icon: 'inventory_2', text: 'Seed, fertiliser and diesel stock' },
                { icon: 'currency_rupee', text: 'Every expense, per field and per season' },
              ].map((item) => (
                <li key={item.icon} className="flex items-center gap-3 text-sm">
                  <span className="material-symbols-outlined text-farm-primary-fixed-dim text-[22px]">
                    {item.icon}
                  </span>
                  {item.text}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Right: the form */}
        <section className="flex-1 flex items-center justify-center p-6 md:p-8">
          <div className="w-full max-w-sm space-y-6">
            <div>
              <h2 className="text-2xl font-bold">{titles[mode].heading}</h2>
              <p className="text-sm text-farm-outline mt-1">{titles[mode].sub}</p>
            </div>

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <Field label="Email" required>
                  <Input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </Field>
                <Field label="Password" required>
                  <div className="relative">
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-3 text-farm-outline hover:text-farm-on-surface"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {showPassword ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </Field>
                <Button type="submit" loading={busy} className="w-full">
                  Sign in
                </Button>
                <div className="flex justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => setMode('forgot')}
                    className="font-bold text-farm-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('signup')}
                    className="font-bold text-farm-primary hover:underline"
                  >
                    Create an account
                  </button>
                </div>
              </form>
            )}

            {mode === 'signup' && (
              <form onSubmit={handleSignup} className="space-y-4">
                <Field label="Your name" required>
                  <Input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ramesh Patel"
                  />
                </Field>
                <Field label="Email" required>
                  <Input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </Field>
                <Field label="Phone" hint="Optional. Useful if you forget your email.">
                  <Input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98765 43210"
                  />
                </Field>
                <Field label="Password" hint="At least 8 characters." required>
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </Field>
                <Button type="submit" loading={busy} className="w-full">
                  Create account
                </Button>
                <p className="text-xs text-center text-farm-outline">
                  Already have one?{' '}
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="font-bold text-farm-primary hover:underline"
                  >
                    Sign in
                  </button>
                </p>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={handleForgot} className="space-y-4">
                <Field label="Email" required>
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </Field>
                <Button type="submit" loading={busy} className="w-full">
                  Send reset link
                </Button>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full text-xs font-bold text-farm-primary hover:underline"
                >
                  Back to sign in
                </button>
              </form>
            )}

            {mode === 'reset' && (
              <form onSubmit={handleReset} className="space-y-4">
                <Field label="New password" hint="At least 8 characters." required>
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </Field>
                <Button type="submit" loading={busy} className="w-full">
                  Save new password
                </Button>
              </form>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-farm-background" />}>
      <AuthContent />
    </Suspense>
  );
}
