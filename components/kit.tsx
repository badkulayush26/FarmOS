'use client';

import { useEffect, useState, useTransition, type ReactNode } from 'react';
import { useUiText } from '@/lib/ui-language';

/*
  The few primitives every page needs, in the app's own visual language.
  Deliberately small: the previous shadcn install shipped 49 components and
  not one of them was imported.
*/

// ── Toast ───────────────────────────────────────────────────

export function Toast({
  message,
  tone = 'success',
  onDone,
}: {
  message: string | null;
  tone?: 'success' | 'error';
  onDone: () => void;
}) {
  const t = useUiText();
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, 3500);
    return () => clearTimeout(t);
  }, [message, onDone]);

  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-6 right-6 z-[100] px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-white/10 animate-slide-up text-white ${
        tone === 'error' ? 'bg-red-800' : 'bg-farm-on-background'
      }`}
    >
      <span className="material-symbols-outlined text-[20px]">
        {tone === 'error' ? 'error' : 'check_circle'}
      </span>
      <span className="text-sm font-semibold max-w-xs">{t(message)}</span>
    </div>
  );
}

/** Toast state + the submit wrapper almost every form on this app needs. */
export function useToast() {
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(
    null
  );
  return {
    toast,
    clear: () => setToast(null),
    success: (message: string) => setToast({ message, tone: 'success' }),
    error: (message: string) => setToast({ message, tone: 'error' }),
  };
}

// ── Modal ───────────────────────────────────────────────────

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  wide = false,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const t = useUiText();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
      <button
        aria-label={t('Close')}
        onClick={onClose}
        className="absolute inset-0 bg-farm-on-background/50 backdrop-blur-sm cursor-default"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(title)}
        className={`relative bg-white rounded-2xl shadow-2xl w-full ${
          wide ? 'max-w-2xl' : 'max-w-md'
        } max-h-[calc(100dvh-2rem)] overflow-y-auto animate-slide-up`}
      >
        <div className="sticky top-0 z-10 bg-white px-4 sm:px-6 py-4 border-b border-farm-outline-variant/30 flex items-start justify-between gap-4 rounded-t-2xl">
          <div>
            <h3 className="text-lg font-bold text-farm-on-surface">{t(title)}</h3>
            {description && (
              <p className="text-xs text-farm-outline mt-0.5">{t(description)}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="text-farm-outline hover:text-farm-on-surface shrink-0"
            aria-label={t('Close dialog')}
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div className="p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

// ── Form fields ─────────────────────────────────────────────

export function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  const t = useUiText();
  return (
    <label className="block space-y-1">
      <span className="block text-[11px] font-bold text-farm-outline uppercase tracking-wider">
        {t(label)}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </span>
      {children}
      {hint && <span className="block text-[11px] text-farm-outline">{t(hint)}</span>}
    </label>
  );
}

const inputClass =
  'w-full h-11 px-3 bg-white border border-farm-outline-variant/40 rounded-lg text-sm ' +
  'font-medium text-farm-on-surface focus:ring-2 focus:ring-farm-primary/40 ' +
  'focus:border-farm-primary outline-none transition-shadow disabled:bg-farm-surface-container ' +
  'disabled:text-farm-outline';

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const t = useUiText();
  return <input {...props} placeholder={props.placeholder && t(props.placeholder)} className={`${inputClass} ${props.className ?? ''}`} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${inputClass} ${props.className ?? ''}`} />;
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const t = useUiText();
  return (
    <textarea
      {...props}
      placeholder={props.placeholder && t(props.placeholder)}
      className={`${inputClass} h-auto py-2 ${props.className ?? ''}`}
    />
  );
}

// ── Buttons ─────────────────────────────────────────────────

export function Button({
  variant = 'primary',
  loading,
  icon,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  icon?: string;
}) {
  const t = useUiText();
  const base =
    'inline-flex items-center justify-center gap-2 h-11 px-4 rounded-lg text-sm ' +
    'font-bold transition-all active:scale-95 disabled:opacity-50 ' +
    'disabled:cursor-not-allowed disabled:active:scale-100';
  const variants = {
    primary: 'bg-farm-primary text-white hover:brightness-110 shadow-sm',
    secondary:
      'bg-white border border-farm-outline-variant text-farm-on-surface hover:bg-farm-surface-container-low',
    ghost: 'text-farm-on-surface-variant hover:bg-farm-surface-container',
    danger: 'bg-red-600 text-white hover:bg-red-700',
  };

  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={`${base} ${variants[variant]} ${props.className ?? ''}`}
    >
      {loading ? (
        <span className="material-symbols-outlined animate-spin text-[18px]">
          progress_activity
        </span>
      ) : (
        icon && <span className="material-symbols-outlined text-[18px]">{icon}</span>
      )}
      {typeof children === 'string' ? t(children) : children}
    </button>
  );
}

/**
 * Wraps a server action so a page never has to hand-roll pending state or
 * error plumbing. Returns [run, isPending].
 */
export function useAction() {
  const [isPending, startTransition] = useTransition();

  function run<T>(
    action: () => Promise<{ ok: true; data?: T } | { ok: false; error: string }>,
    handlers: { onSuccess?: (data?: T) => void; onError?: (message: string) => void }
  ) {
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) handlers.onSuccess?.(result.data);
        else handlers.onError?.(result.error);
      } catch (e) {
        handlers.onError?.(
          e instanceof Error ? e.message : 'Could not reach the server. Check your internet.'
        );
      }
    });
  }

  return [run, isPending] as const;
}

// ── Page furniture ──────────────────────────────────────────

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  const t = useUiText();
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-xl">
      <div>
        {eyebrow && (
          <p className="text-xs font-bold text-farm-primary uppercase tracking-widest mb-xs">
            {t(eyebrow)}
          </p>
        )}
        <h2 className="text-3xl font-bold text-farm-on-surface tracking-tight">{t(title)}</h2>
        {subtitle && <p className="text-sm text-farm-on-surface-variant mt-1">{t(subtitle)}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-sm shrink-0">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const t = useUiText();
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 px-6 bg-white rounded-2xl border border-dashed border-farm-outline-variant/50">
      <span className="material-symbols-outlined text-[48px] text-farm-outline-variant mb-3">
        {icon}
      </span>
      <h3 className="text-base font-bold text-farm-on-surface">{t(title)}</h3>
      <p className="text-sm text-farm-outline mt-1 max-w-sm">{t(description)}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  unit,
  icon,
  footer,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  unit?: string;
  icon?: string;
  footer?: string;
  tone?: 'default' | 'warning' | 'danger' | 'success';
}) {
  const tones = {
    default: 'text-farm-on-surface',
    success: 'text-farm-primary',
    warning: 'text-amber-600',
    danger: 'text-red-600',
  };

  return (
    <div className="min-w-0 bg-white rounded-2xl p-3 sm:p-lg border border-farm-outline-variant/30 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-bold text-farm-outline uppercase tracking-wider">
          {label}
        </p>
        {icon && (
          <span className="material-symbols-outlined shrink-0 text-farm-outline-variant text-[20px]">
            {icon}
          </span>
        )}
      </div>
      <p className={`text-xl sm:text-2xl font-bold mt-2 [overflow-wrap:anywhere] ${tones[tone]}`}>
        {value}
        {unit && <span className="text-sm font-semibold text-farm-outline ml-1">{unit}</span>}
      </p>
      {footer && <p className="text-[11px] text-farm-outline mt-1 truncate">{footer}</p>}
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info';
}) {
  const tones = {
    neutral: 'bg-farm-surface-container text-farm-on-surface-variant',
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
    danger: 'bg-red-50 text-red-700 border-red-200',
    info: 'bg-blue-50 text-blue-700 border-blue-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border border-transparent ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: T; label: string }[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="flex gap-1 bg-farm-surface-container rounded-lg p-1 overflow-x-auto">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={`px-4 py-2 text-xs font-bold rounded transition-all whitespace-nowrap ${
            active === tab.id
              ? 'bg-white text-farm-primary shadow-sm'
              : 'text-farm-outline hover:text-farm-on-surface'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
