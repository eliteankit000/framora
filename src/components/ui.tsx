import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './Icons';
import { initials } from '../lib/format';

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ');
}

/* ---------------------------------- button ---------------------------------- */

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent-ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
};

export function Button({ variant = 'secondary', size = 'md', loading, icon, className, children, disabled, ...rest }: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-md transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed select-none whitespace-nowrap';
  const sizes = { sm: 'h-8 px-2.5 text-[13px]', md: 'h-9 px-3.5 text-[13.5px]', lg: 'h-11 px-5 text-[15px]' };
  const variants = {
    primary: 'bg-ink text-white hover:bg-[#3a3a37] active:bg-[#2f2f2c] shadow-xs',
    secondary: 'bg-surface border border-line text-ink hover:bg-hover active:bg-[#eae8e3] shadow-xs',
    ghost: 'text-ink hover:bg-hover',
    danger: 'bg-surface border border-danger/30 text-danger hover:bg-dangersoft',
    'accent-ghost': 'bg-accentsoft text-accent border border-accent/25 hover:bg-[#f8e5db]',
  };
  return (
    <button className={cx(base, sizes[size], variants[variant], className)} disabled={disabled || loading} {...rest}>
      {loading ? <Spinner size={size === 'sm' ? 13 : 15} /> : icon}
      {children}
    </button>
  );
}

export function IconButton({ label, className, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cx('inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink transition-colors', className)}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="animate-spin" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" fill="none" opacity="0.2" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/* ---------------------------------- inputs ---------------------------------- */

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  ({ className, invalid, ...rest }, ref) => (
    <input
      ref={ref}
      className={cx(
        'w-full h-9 px-3 rounded-md border bg-surface text-[14px] placeholder:text-muted/70 transition-colors',
        invalid ? 'border-danger focus:border-danger' : 'border-line focus:border-accent/60',
        'focus:outline-none focus:ring-2 focus:ring-accent/15 disabled:bg-hover disabled:text-muted',
        className,
      )}
      {...rest}
    />
  ),
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...rest }, ref) => (
  <textarea
    ref={ref}
    className={cx(
      'w-full px-3 py-2.5 rounded-md border border-line bg-surface text-[14px] leading-6 placeholder:text-muted/70 transition-colors',
      'focus:outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent/15 resize-y',
      className,
    )}
    {...rest}
  />
));
Textarea.displayName = 'Textarea';

export function Select({ className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select
        className={cx(
          'w-full h-9 pl-3 pr-8 rounded-md border border-line bg-surface text-[14px] appearance-none transition-colors',
          'focus:outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent/15',
          className,
        )}
        {...rest}
      >
        {children}
      </select>
      <Icon.chevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted" />
    </div>
  );
}

export function Field({ label, hint, error, children, required }: { label?: string; hint?: string; error?: string; children: React.ReactNode; required?: boolean }) {
  return (
    <label className="block">
      {label && (
        <span className="block text-[12.5px] font-medium text-ink mb-1.5">
          {label} {required && <span className="text-accent">*</span>}
        </span>
      )}
      {children}
      {error ? <span className="mt-1 block text-[12px] text-danger">{error}</span> : hint ? <span className="mt-1 block text-[12px] text-muted">{hint}</span> : null}
    </label>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx('relative h-5 w-9 rounded-full transition-colors', checked ? 'bg-accent' : 'bg-[#d8d5ce]')}
    >
      <span className={cx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-all', checked ? 'left-[18px]' : 'left-0.5')} />
    </button>
  );
}

/* ---------------------------------- display ---------------------------------- */

export function Badge({ children, tone = 'neutral', className }: { children: React.ReactNode; tone?: 'neutral' | 'accent' | 'success' | 'danger' | 'warn' | 'info' | 'custom'; className?: string }) {
  const tones = {
    neutral: 'bg-hover text-muted border-line',
    accent: 'bg-accentsoft text-accent border-accent/20',
    success: 'bg-successsoft text-success border-success/20',
    danger: 'bg-dangersoft text-danger border-danger/20',
    warn: 'bg-warnsoft text-warn border-warn/20',
    info: 'bg-infosoft text-info border-info/20',
    custom: '',
  };
  return <span className={cx('inline-flex items-center gap-1 rounded-xs border px-1.5 h-5 text-[11.5px] font-medium whitespace-nowrap', tones[tone], className)}>{children}</span>;
}

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('card', className)} {...rest}>{children}</div>;
}

export function SectionHeader({ title, description, action, className }: { title: string; description?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cx('mb-4 flex flex-wrap items-start justify-between gap-2 sm:gap-4', className)}>
      <div>
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {description && <p className="text-[13px] text-muted mt-0.5 max-w-2xl">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, description, breadcrumbs, actions }: { title: string; description?: string; breadcrumbs?: { label: string; href?: string }[]; actions?: React.ReactNode }) {
  return (
    <div className="mb-6">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav className="flex items-center gap-1.5 text-[12px] text-muted mb-2">
          {breadcrumbs.map((b, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 && <Icon.chevronRight size={12} className="text-line" />}
              {b.href ? <Link className="hover:text-ink transition-colors" to={b.href}>{b.label}</Link> : <span className="text-ink">{b.label}</span>}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{title}</h1>
          {description && <p className="text-[13.5px] text-muted mt-1 max-w-3xl">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton rounded-md', className)} />;
}

export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: string; description?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center justify-center text-center py-14 px-6', className)}>
      {icon && <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface text-muted">{icon}</div>}
      <h3 className="text-[14.5px] font-semibold">{title}</h3>
      {description && <p className="text-[13px] text-muted mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Progress({ value, className, tone = 'accent', indeterminate }: { value: number; className?: string; tone?: 'accent' | 'success' | 'danger'; indeterminate?: boolean }) {
  const tones = { accent: 'bg-accent', success: 'bg-success', danger: 'bg-danger' };
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-[#ECE9E3]', className)}>
      <div
        className={cx('h-full rounded-full transition-[width] duration-500 ease-out', tones[tone], indeterminate && 'animate-pulse')}
        style={{ width: `${Math.max(2, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function Avatar({ name, color, size = 32 }: { name: string; color?: string; size?: number }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded-full text-white font-semibold"
      style={{ width: size, height: size, background: color ?? '#D97757', fontSize: size * 0.38 }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex items-center gap-1 border-b border-line" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            'relative px-3 py-2 text-[13px] font-medium transition-colors -mb-px border-b-2',
            value === t.id ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink',
          )}
        >
          {t.label}
          {typeof t.count === 'number' && <span className="ml-1.5 text-[11.5px] text-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, size = 'md' }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; size?: 'sm' | 'md' }) {
  return (
    <div className="inline-flex items-center rounded-md border border-line bg-sidebar p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          className={cx(
            'rounded-sm font-medium transition-all',
            size === 'sm' ? 'px-2 h-6 text-[12px]' : 'px-2.5 h-7 text-[12.5px]',
            value === o.id ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Alert({ tone = 'info', title, children, action }: { tone?: 'info' | 'warn' | 'danger' | 'success'; title?: string; children?: React.ReactNode; action?: React.ReactNode }) {
  const tones = {
    info: 'border-info/25 bg-infosoft text-info',
    warn: 'border-warn/25 bg-warnsoft text-warn',
    danger: 'border-danger/25 bg-dangersoft text-danger',
    success: 'border-success/25 bg-successsoft text-success',
  };
  const icons = { info: <Icon.info size={15} />, warn: <Icon.alert size={15} />, danger: <Icon.alert size={15} />, success: <Icon.check size={15} /> };
  return (
    <div className={cx('rounded-md border px-3.5 py-2.5 text-[13px] flex gap-2.5', tones[tone])}>
      <span className="mt-0.5 shrink-0">{icons[tone]}</span>
      <div className="flex-1">
        {title && <div className="font-medium text-ink">{title}</div>}
        <div className={cx(title && 'mt-0.5', 'text-ink/80 leading-5')}>{children}</div>
      </div>
      {action}
    </div>
  );
}

/* ---------------------------------- overlays ---------------------------------- */

export function Modal({ open, onClose, title, description, children, footer, width = 'max-w-lg' }: { open: boolean; onClose: () => void; title: string; description?: string; children?: React.ReactNode; footer?: React.ReactNode; width?: string }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:p-8">
      <div className="fixed inset-0 bg-[#262624]/25 backdrop-blur-[1px]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} className={cx('relative w-full animate-fadeIn rounded-xl border border-line bg-surface shadow-lg', width)}>
        <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-3 border-b border-line">
          <div>
            <h2 className="text-[15.5px] font-semibold">{title}</h2>
            {description && <p className="text-[13px] text-muted mt-0.5">{description}</p>}
          </div>
          <IconButton label="Close" onClick={onClose}><Icon.x size={16} /></IconButton>
        </div>
        <div className="px-5 py-4 max-h-[70vh] overflow-y-auto">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-line bg-bg/60 rounded-b-xl">{footer}</div>}
      </div>
    </div>
  );
}

export function Dropdown({ trigger, items, align = 'right', side = 'bottom' }: { trigger: React.ReactNode; items: { label: string; icon?: React.ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }[]; align?: 'left' | 'right'; side?: 'top' | 'bottom' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);
  return (
    <div className="relative" ref={ref} onKeyDown={(event) => { if (event.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus(); } }}>
      <div onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}>{trigger}</div>
      {open && (
        <div className={cx('absolute z-40 min-w-[190px] animate-fadeIn rounded-lg border border-line bg-surface p-1 shadow-md', side === 'top' ? 'bottom-full mb-2' : 'top-full mt-1', align === 'right' ? 'right-0' : 'left-0')}>
          {items.map((it) => (
            <button
              key={it.label}
              disabled={it.disabled}
              onClick={(e) => { e.stopPropagation(); setOpen(false); it.onClick(); }}
              className={cx(
                'flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-[13px] transition-colors disabled:opacity-40',
                it.danger ? 'text-danger hover:bg-dangersoft' : 'text-ink hover:bg-hover',
              )}
            >
              {it.icon}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Tooltip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="group relative inline-flex">
      {children}
      <span className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-sm bg-ink px-2 py-1 text-[11.5px] text-white opacity-0 transition-opacity group-hover:opacity-100">
        {label}
      </span>
    </span>
  );
}

/* ---------------------------------- toasts ---------------------------------- */

type Toast = { id: number; title: string; description?: string; tone: 'success' | 'error' | 'info' };
const ToastCtx = createContext<{ push: (t: Omit<Toast, 'id'>) => void }>({ push: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { ...t, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 4600);
  }, []);
  const value = useMemo(() => ({ push }), [push]);
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-[60] flex w-[330px] flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className="animate-slideIn rounded-lg border border-line bg-surface p-3 shadow-md">
            <div className="flex items-start gap-2.5">
              <span className={cx('mt-0.5', t.tone === 'success' ? 'text-success' : t.tone === 'error' ? 'text-danger' : 'text-info')}>
                {t.tone === 'success' ? <Icon.check size={15} /> : t.tone === 'error' ? <Icon.alert size={15} /> : <Icon.info size={15} />}
              </span>
              <div className="flex-1">
                <div className="text-[13px] font-medium">{t.title}</div>
                {t.description && <div className="text-[12.5px] text-muted mt-0.5 leading-5">{t.description}</div>}
              </div>
              <button onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))} className="text-muted hover:text-ink" aria-label="Dismiss">
                <Icon.x size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

/* ------------------------------ misc widgets ------------------------------ */

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const { push } = useToast();
  return (
    <Button
      size="sm"
      variant="ghost"
      icon={<Icon.copy size={13} />}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          push({ title: 'Copied to clipboard', tone: 'success' });
        } catch {
          push({ title: 'Clipboard unavailable', description: 'Select the text and copy manually.', tone: 'error' });
        }
      }}
    >
      {label}
    </Button>
  );
}

export function Stat({ label, value, hint, icon }: { label: string; value: React.ReactNode; hint?: string; icon?: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] text-muted">{label}</span>
        {icon && <span className="text-muted/70">{icon}</span>}
      </div>
      <div className="mt-1.5 text-[24px] font-semibold tracking-[-0.02em]">{value}</div>
      {hint && <div className="text-[12px] text-muted mt-0.5">{hint}</div>}
    </Card>
  );
}

export function Table({ head, children, className }: { head: React.ReactNode[]; children: React.ReactNode; className?: string }) {
  return (
    <div className={cx('overflow-x-auto', className)}>
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-line text-left text-[12px] text-muted">
            {head.map((h, i) => <th key={i} className="px-3 py-2 font-medium whitespace-nowrap first:pl-4 last:pr-4">{h}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Tr({ children, className, onClick }: { children: React.ReactNode; className?: string; onClick?: () => void }) {
  return (
    <tr onClick={onClick} className={cx('border-b border-line/70 last:border-0', onClick && 'cursor-pointer hover:bg-hover/60 transition-colors', className)}>
      {children}
    </tr>
  );
}

export function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={cx('px-3 py-2.5 align-middle first:pl-4 last:pr-4', className)}>{children}</td>;
}
