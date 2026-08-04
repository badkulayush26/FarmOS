'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';

export type AuthMode = 'login' | 'forgot-password' | 'reset-password';

export default function AuthPage() {
  const router = useRouter();
  const supabase = createSupabaseBrowserClient();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);

  // Forgot password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  // Reset password state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error'>('success');

  const triggerToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToastType(type);
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  // Listen for Caps Lock
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      setCapsLockOn(e.getModifierState('CapsLock'));
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // ── Real Supabase Login with Demo Fallback ──
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      triggerToast('Please enter both email and password.', 'error');
      return;
    }

    setIsSubmitting(true);

    const isDemoCreds = email === 'owner@hukumsfarm.com' && password === 'Hukum@Farm2026';

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (!error) {
        setIsSubmitting(false);
        setLoginSuccess(true);
        triggerToast('Authentication Successful! Redirecting to Dashboard...');
        setTimeout(() => {
          router.push('/');
          router.refresh();
        }, 1200);
        return;
      }

      if (isDemoCreds) {
        document.cookie = 'farmos_demo_session=true; path=/; max-age=86400';
        setIsSubmitting(false);
        setLoginSuccess(true);
        triggerToast('Demo Authentication Successful! Redirecting to Dashboard...');
        setTimeout(() => {
          router.push('/');
          router.refresh();
        }, 1200);
        return;
      }

      setIsSubmitting(false);
      triggerToast(error.message || 'Login failed. Check your credentials.', 'error');
    } catch (err) {
      if (isDemoCreds) {
        document.cookie = 'farmos_demo_session=true; path=/; max-age=86400';
        setIsSubmitting(false);
        setLoginSuccess(true);
        triggerToast('Demo Authentication Successful! Redirecting to Dashboard...');
        setTimeout(() => {
          router.push('/');
          router.refresh();
        }, 1200);
        return;
      }
      setIsSubmitting(false);
      triggerToast('Network error connecting to auth server.', 'error');
    }
  };

  // ── Forgot Password ──
  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail) return;
    setIsSubmitting(true);

    const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail, {
      redirectTo: `${window.location.origin}/auth?mode=reset-password`,
    });

    setIsSubmitting(false);
    if (error) {
      triggerToast(error.message, 'error');
    } else {
      setResetSent(true);
    }
  };

  // ── Reset Password ──
  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      triggerToast('Passwords do not match.', 'error');
      return;
    }
    setIsSubmitting(true);

    const { error } = await supabase.auth.updateUser({ password: newPassword });

    setIsSubmitting(false);
    if (error) {
      triggerToast(error.message, 'error');
    } else {
      triggerToast('Password updated successfully! Redirecting to Sign In...');
      setTimeout(() => {
        setMode('login');
        setNewPassword('');
        setConfirmPassword('');
      }, 1500);
    }
  };

  // Password strength calculation
  const hasMinLength = newPassword.length >= 12;
  const hasSpecial = /[0-9!@#$%^&*(),.?":{}|<>]/.test(newPassword);
  const isMatch = newPassword.length > 0 && newPassword === confirmPassword;

  let strengthScore = 0;
  if (newPassword.length > 0) strengthScore = 1;
  if (newPassword.length >= 8) strengthScore = 2;
  if (newPassword.length >= 12 && hasSpecial) strengthScore = 3;
  if (newPassword.length >= 14 && hasSpecial && /[A-Z]/.test(newPassword)) strengthScore = 4;

  const strengthLabels = ['None', 'Weak', 'Fair', 'Strong', 'Unbreakable'];
  const strengthColors = ['#dae2fd', '#ef4444', '#f59e0b', '#10b981', '#059669'];

  return (
    <div className="min-h-screen bg-farm-background text-farm-on-surface flex flex-col relative overflow-hidden font-body-md">
      {/* Toast Alert */}
      {toastMsg && (
        <div className={`fixed bottom-6 right-6 z-50 ${toastType === 'error' ? 'bg-red-900' : 'bg-farm-on-background'} text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-white/10 animate-slide-up`}>
          <span className={`material-symbols-outlined ${toastType === 'error' ? 'text-red-300' : 'text-farm-primary-fixed-dim'} text-[20px]`}>
            {toastType === 'error' ? 'error' : 'check_circle'}
          </span>
          <span className="text-sm font-semibold">{toastMsg}</span>
        </div>
      )}

      {/* Header Bar */}
      <header className="w-full bg-white/80 backdrop-blur-md border-b border-farm-outline-variant/30 px-8 py-3 flex justify-between items-center z-40 sticky top-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-farm-primary flex items-center justify-center text-white font-bold shadow-md shadow-farm-primary/20">
            <span className="material-symbols-outlined text-[20px]">agriculture</span>
          </div>
          <div>
            <h1 className="font-bold text-farm-on-surface text-base">FarmOS Enterprise</h1>
            <p className="text-[10px] font-bold text-farm-primary uppercase tracking-widest">Secure Access</p>
          </div>
        </div>

        <nav className="flex gap-2 bg-farm-surface-container rounded-lg p-1">
          {[
            { id: 'login', label: 'Sign In' },
            { id: 'forgot-password', label: 'Forgot Password' },
            { id: 'reset-password', label: 'Reset Password' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setMode(tab.id as AuthMode)}
              className={`px-3 py-1 text-xs font-bold rounded cursor-pointer transition-all ${
                mode === tab.id
                  ? 'bg-white text-farm-primary shadow-sm font-bold'
                  : 'text-farm-outline hover:text-farm-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content Layout */}
      <main className="flex-1 flex flex-col md:flex-row w-full z-10">
        {/* Left Section: Branding & Imagery */}
        <section className="hidden md:flex flex-1 items-center justify-center p-12 relative overflow-hidden bg-farm-on-background">
          <div
            className="absolute inset-0 opacity-25 bg-cover bg-center transition-all duration-700"
            style={{
              backgroundImage:
                "url('https://lh3.googleusercontent.com/aida-public/AB6AXuAhxCzUHdvh6mtbqxtdYh8K5VXL4Fw2dDxm8cgLw9Lnv17bJYqRfeajeUXCIdnRn0phix2WHi4X5AGq6c-MpgcFbx68U56fBw5RVx4bGaJlaf8pKsezoBAk4QGs2Qg9rsdrO9BhEvHItmoWkkFupTXE_vb4GkIi1YDtwmZM0aS5YwbeBuYouCX8Qk5hcQusXCFJvUKxUTCZHidWpXoAbuPTJzVkpL94Bc2Ngo37gHpYSMpvwnQiVdVS')",
            }}
          />
          <div className="relative z-20 max-w-md text-white space-y-4">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-farm-primary-fixed-dim text-[40px]">shield_lock</span>
              <h2 className="text-3xl font-extrabold tracking-tight font-headline-lg">FarmOS Enterprise</h2>
            </div>
            <h3 className="text-4xl font-extrabold leading-tight text-white">Secure your agricultural ecosystem.</h3>
            <p className="text-sm text-farm-secondary-fixed-dim leading-relaxed opacity-90">
              Farm operations start with clear daily visibility. Access Hukum&apos;s Farm planning, field records, machinery, inventory, and reports securely.
            </p>
            <div className="pt-4 flex gap-3">
              <div className="p-3 bg-white/10 backdrop-blur-md rounded-xl flex items-center gap-2 text-xs font-bold">
                <span className="material-symbols-outlined text-farm-primary-fixed-dim text-[18px]">verified_user</span>
                Supabase Auth
              </div>
              <div className="p-3 bg-white/10 backdrop-blur-md rounded-xl flex items-center gap-2 text-xs font-bold">
                <span className="material-symbols-outlined text-farm-primary-fixed-dim text-[18px]">lock</span>
                AES-256 Encrypted
              </div>
            </div>
          </div>
        </section>

        {/* Right Section: Interactive Auth Form */}
        <section className="flex-1 flex items-center justify-center p-8 bg-farm-surface-container-lowest">
          <div className="w-full max-w-md space-y-6">
            {/* View 1: Login Form */}
            {mode === 'login' && (
              <div className="space-y-6">
                {!loginSuccess ? (
                  <>
                    <div>
                      <h2 className="text-2xl font-bold text-farm-on-surface">Sign In to FarmOS</h2>
                      <p className="text-xs text-farm-outline mt-1">Enter your enterprise credentials to access your hub.</p>
                    </div>

                    <form onSubmit={handleLoginSubmit} className="space-y-4">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-farm-outline uppercase tracking-wider">Email Address</label>
                        <div className="relative">
                          <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="owner@hukumsfarm.com"
                            className="w-full h-11 px-3 bg-white border border-farm-outline-variant/40 rounded-lg text-xs font-semibold text-farm-on-surface focus:ring-1 focus:ring-farm-primary outline-none"
                          />
                          <span className="material-symbols-outlined absolute right-3 top-2.5 text-farm-outline text-[18px]">mail</span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between items-center">
                          <label className="block text-[10px] font-bold text-farm-outline uppercase tracking-wider">Password</label>
                          <button
                            type="button"
                            onClick={() => setMode('forgot-password')}
                            className="text-[11px] font-bold text-farm-primary hover:underline cursor-pointer"
                          >
                            Forgot Password?
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••••••"
                            className="w-full h-11 px-3 bg-white border border-farm-outline-variant/40 rounded-lg text-xs font-semibold text-farm-on-surface focus:ring-1 focus:ring-farm-primary outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-2.5 text-farm-outline hover:text-farm-on-surface"
                          >
                            <span className="material-symbols-outlined text-[18px]">{showPassword ? 'visibility_off' : 'visibility'}</span>
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full h-12 bg-farm-primary text-white font-bold rounded-lg text-xs hover:bg-farm-primary/90 transition-all shadow-md shadow-farm-primary/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {isSubmitting ? (
                          <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                          <>
                            <span>Sign In</span>
                            <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                          </>
                        )}
                      </button>
                    </form>

                    {/* Demo credentials hint */}
                    <div className="bg-farm-surface-container rounded-xl p-4 space-y-2">
                      <p className="text-[11px] font-bold text-farm-outline uppercase tracking-wider">Demo Credentials</p>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <p className="text-farm-outline">Email</p>
                          <p className="font-bold text-farm-on-surface font-mono">owner@hukumsfarm.com</p>
                        </div>
                        <div>
                          <p className="text-farm-outline">Password</p>
                          <p className="font-bold text-farm-on-surface font-mono">Hukum@Farm2026</p>
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="text-center space-y-4 py-8 animate-fade-in">
                    <div className="w-16 h-16 bg-farm-primary/10 text-farm-primary rounded-full flex items-center justify-center mx-auto">
                      <span className="material-symbols-outlined text-4xl">check_circle</span>
                    </div>
                    <h3 className="text-2xl font-bold text-farm-on-surface">Authentication Successful</h3>
                    <p className="text-xs text-farm-outline">Redirecting to Enterprise Dashboard...</p>
                    <div className="w-full bg-farm-surface-container h-1 rounded-full overflow-hidden">
                      <div className="h-full bg-farm-primary animate-pulse w-full" />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* View 2: Forgot Password */}
            {mode === 'forgot-password' && (
              <div className="space-y-6">
                {!resetSent ? (
                  <>
                    <div>
                      <button
                        onClick={() => setMode('login')}
                        className="flex items-center gap-1 text-xs font-bold text-farm-primary mb-4 hover:underline cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                        Back to Sign In
                      </button>
                      <h2 className="text-2xl font-bold text-farm-on-surface">Forgot Your Password?</h2>
                      <p className="text-xs text-farm-outline mt-1">Enter the email address linked to your FarmOS account. We&apos;ll send a reset link.</p>
                    </div>
                    <form onSubmit={handleForgotSubmit} className="space-y-4">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-farm-outline uppercase tracking-wider">Registered Email</label>
                        <div className="relative">
                          <input
                            type="email"
                            required
                            value={forgotEmail}
                            onChange={(e) => setForgotEmail(e.target.value)}
                            placeholder="name@enterprise.farm"
                            className="w-full h-11 px-3 bg-white border border-farm-outline-variant/40 rounded-lg text-xs font-semibold text-farm-on-surface focus:ring-1 focus:ring-farm-primary outline-none"
                          />
                          <span className="material-symbols-outlined absolute right-3 top-2.5 text-farm-outline text-[18px]">mail</span>
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full h-12 bg-farm-primary text-white font-bold rounded-lg text-xs hover:bg-farm-primary/90 transition-all shadow-md shadow-farm-primary/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {isSubmitting ? (
                          <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                          <>
                            <span className="material-symbols-outlined text-[18px]">send</span>
                            <span>Send Reset Link</span>
                          </>
                        )}
                      </button>
                    </form>
                  </>
                ) : (
                  <div className="text-center space-y-4 py-8">
                    <div className="w-16 h-16 bg-farm-primary/10 text-farm-primary rounded-full flex items-center justify-center mx-auto">
                      <span className="material-symbols-outlined text-4xl">mark_email_read</span>
                    </div>
                    <h3 className="text-2xl font-bold text-farm-on-surface">Check Your Inbox</h3>
                    <p className="text-sm text-farm-outline">
                      A password reset link has been sent to <br />
                      <strong className="text-farm-on-surface">{forgotEmail}</strong>
                    </p>
                    <button
                      onClick={() => {
                        setMode('login');
                        setResetSent(false);
                        setForgotEmail('');
                      }}
                      className="text-sm font-bold text-farm-primary hover:underline cursor-pointer"
                    >
                      Return to Sign In
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* View 3: Reset Password */}
            {mode === 'reset-password' && (
              <div className="space-y-6">
                <div>
                  <button
                    onClick={() => setMode('login')}
                    className="flex items-center gap-1 text-xs font-bold text-farm-primary mb-4 hover:underline cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                    Back to Sign In
                  </button>
                  <h2 className="text-2xl font-bold text-farm-on-surface">Create New Password</h2>
                  <p className="text-xs text-farm-outline mt-1">Set a strong, unique password for your FarmOS account.</p>
                </div>

                {/* Strength Meter */}
                {newPassword.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex gap-1">
                      {[1, 2, 3, 4].map((level) => (
                        <div
                          key={level}
                          className="flex-1 h-1.5 rounded-full transition-colors"
                          style={{ backgroundColor: level <= strengthScore ? strengthColors[strengthScore] : '#e2e8f0' }}
                        />
                      ))}
                    </div>
                    <p className="text-[11px] font-bold" style={{ color: strengthColors[strengthScore] }}>
                      {strengthLabels[strengthScore]}
                    </p>
                  </div>
                )}

                <form onSubmit={handleResetSubmit} className="space-y-4">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-farm-outline uppercase tracking-wider">New Password</label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        onKeyDown={(e) => setCapsLockOn(e.getModifierState('CapsLock'))}
                        placeholder="At least 12 characters"
                        className="w-full h-11 px-3 bg-white border border-farm-outline-variant/40 rounded-lg text-xs font-semibold text-farm-on-surface focus:ring-1 focus:ring-farm-primary outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-3 top-2.5 text-farm-outline hover:text-farm-on-surface"
                      >
                        <span className="material-symbols-outlined text-[18px]">{showNewPassword ? 'visibility_off' : 'visibility'}</span>
                      </button>
                    </div>
                    {capsLockOn && (
                      <p className="text-[11px] text-amber-600 font-bold flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">warning</span> Caps Lock is ON
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-farm-outline uppercase tracking-wider">Confirm Password</label>
                    <div className="relative">
                      <input
                        type="password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className="w-full h-11 px-3 bg-white border border-farm-outline-variant/40 rounded-lg text-xs font-semibold text-farm-on-surface focus:ring-1 focus:ring-farm-primary outline-none"
                      />
                      <span className={`material-symbols-outlined absolute right-3 top-2.5 text-[18px] ${isMatch ? 'text-farm-primary' : 'text-farm-outline'}`}>
                        {isMatch ? 'check_circle' : 'lock'}
                      </span>
                    </div>
                  </div>

                  {/* Requirements Checklist */}
                  <div className="space-y-1 text-xs">
                    {[
                      { met: hasMinLength, label: 'At least 12 characters' },
                      { met: hasSpecial, label: 'Includes a number or special character' },
                      { met: isMatch, label: 'Passwords match' },
                    ].map((req) => (
                      <div key={req.label} className={`flex items-center gap-2 ${req.met ? 'text-farm-primary' : 'text-farm-outline'}`}>
                        <span className="material-symbols-outlined text-[14px]">{req.met ? 'check_circle' : 'circle'}</span>
                        <span className="font-semibold">{req.label}</span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || !hasMinLength || !hasSpecial || !isMatch}
                    className="w-full h-12 bg-farm-primary text-white font-bold rounded-lg text-xs hover:bg-farm-primary/90 transition-all shadow-md shadow-farm-primary/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        <span className="material-symbols-outlined text-[18px]">lock_reset</span>
                        <span>Update Password</span>
                      </>
                    )}
                  </button>
                </form>
              </div>
            )}

            {/* Footer */}
            <div className="flex items-center justify-center gap-2 text-[10px] text-farm-outline mt-6">
              <span className="material-symbols-outlined text-[14px]">shield</span>
              <span>Enterprise security powered by Supabase Auth</span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
