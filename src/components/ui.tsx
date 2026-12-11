import React, { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, type LinkProps } from 'react-router-dom';
import { Icon } from './Icons';
import { initials } from '../lib/format';

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ');
}

const inertCounts = new WeakMap<HTMLElement, number>();

export function acquireElementInert(el: HTMLElement | null) {
  if (!el) return () => {};
  const count = (inertCounts.get(el) ?? 0) + 1;
  inertCounts.set(el, count);
  if (count === 1) {
    el.setAttribute('inert', '');
    el.setAttribute('aria-hidden', 'true');
  }
  return () => {
    const cur = (inertCounts.get(el) ?? 1) - 1;
    if (cur <= 0) {
      inertCounts.delete(el);
      el.removeAttribute('inert');
      el.removeAttribute('aria-hidden');
    } else {
      inertCounts.set(el, cur);
    }
  };
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Shared accessible dialog behavior: focuses dialog content, traps Tab focus, isolates background with inert, handles Escape, and restores focus on close. */
export function useDialogA11y(
  open: boolean,
  onClose: () => void,
  containerRef: React.RefObject<HTMLElement | null>,
  inertTarget?: 'root' | React.RefObject<HTMLElement | null>,
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const renderedOpenRef = useRef(false);
  const committedOpenRef = useRef(false);

  // Capture triggering element synchronously before React commits any child `autoFocus`.
  if (open && !renderedOpenRef.current) {
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    prevFocusRef.current = active instanceof HTMLElement ? active : null;
    renderedOpenRef.current = true;
  } else if (!open && renderedOpenRef.current) {
    renderedOpenRef.current = false;
  }

  useEffect(() => {
    if (open) {
      committedOpenRef.current = true;
      return;
    }
    if (committedOpenRef.current) {
      committedOpenRef.current = false;
      const target = prevFocusRef.current;
      prevFocusRef.current = null;
      if (target && target.isConnected) {
        target.focus();
      }
    }
  }, [open]);

  // Also restore focus when a conditionally-rendered dialog component unmounts cleanly.
  useEffect(() => () => {
    const target = prevFocusRef.current;
    if (!target) return;
    queueMicrotask(() => {
      if (!containerRef.current && target.isConnected) {
        target.focus();
        prevFocusRef.current = null;
      }
    });
  }, [containerRef]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const backgroundEl =
      inertTarget === 'root'
        ? document.getElementById('root')
        : inertTarget
          ? inertTarget.current
          : null;
    const releaseInert = acquireElementInert(backgroundEl);

    const getFocusables = (root: HTMLElement) =>
      Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => !el.closest('[hidden],[aria-hidden="true"],[inert]') && getComputedStyle(el).visibility !== 'hidden' && el.getClientRects().length > 0,
      );

    const frame = requestAnimationFrame(() => {
      const root = containerRef.current;
      if (!root) return;
      const auto = root.querySelector<HTMLElement>('[autofocus]');
      const focusables = getFocusables(root);
      const target = auto ?? focusables[0] ?? root;
      if (target && !root.contains(document.activeElement)) {
        target.focus();
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const root = containerRef.current;
      if (!root) return;
      const focusables = getFocusables(root);
      if (focusables.length === 0) {
        e.preventDefault();
        root.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !root.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !root.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleKeyDown, true);
      releaseInert();
      document.body.style.overflow = prevOverflow;
    };
  }, [open, containerRef, inertTarget]);
}

/* ---------------------------------- button ---------------------------------- */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent-ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export function buttonClasses({
  variant = 'secondary',
  size = 'md',
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-md transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed select-none whitespace-nowrap';
  const sizes: Record<ButtonSize, string> = { sm: 'h-8 px-2.5 text-[13px]', md: 'h-9 px-3.5 text-[13.5px]', lg: 'h-11 px-5 text-[15px]' };
  const variants: Record<ButtonVariant, string> = {
    primary: 'bg-ink text-white hover:bg-ink-hover active:bg-ink-active shadow-xs',
    secondary: 'bg-surface border border-line text-ink hover:bg-hover active:bg-subtle shadow-xs',
    ghost: 'text-ink hover:bg-hover',
    danger: 'bg-surface border border-danger/30 text-danger-ink hover:bg-dangersoft',
    'accent-ghost': 'bg-accentsoft text-accent border border-accent/25 hover:bg-accent/15',
  };
  return cx(base, sizes[size], variants[variant], className);
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
};

export function Button({ type = 'button', variant = 'secondary', size = 'md', loading, icon, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button type={type} className={buttonClasses({ variant, size, className })} disabled={disabled || loading} {...rest}>
      {loading ? <Spinner size={size === 'sm' ? 13 : 15} /> : icon}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant = 'secondary',
  size = 'md',
  icon,
  className,
  children,
  ...rest
}: LinkProps & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
}) {
  return (
    <Link className={buttonClasses({ variant, size, className })} {...rest}>
      {icon}
      {children}
    </Link>
  );
}

export function AnchorButton({
  variant = 'secondary',
  size = 'md',
  icon,
  className,
  children,
  ...rest
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
}) {
  return (
    <a className={buttonClasses({ variant, size, className })} {...rest}>
      {icon}
      {children}
    </a>
  );
}

export function IconButton({ type = 'button', label, className, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cx('inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink transition-colors', className)}
      {...rest}
    >
      {children}
    </button>
  );
}

export function IconAnchor({ label, className, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { label: string }) {
  return (
    <a
      aria-label={label}
      title={label}
      className={cx('inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink transition-colors', className)}
      {...rest}
    >
      {children}
    </a>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="animate-spin motion-reduce:animate-none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" fill="none" opacity="0.2" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/* ---------------------------------- inputs ---------------------------------- */

const FieldCtx = createContext<{ controlId: string; describedBy?: string; hasError: boolean } | null>(null);

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  ({ className, invalid, id, 'aria-describedby': ariaDescribedBy, 'aria-invalid': ariaInvalid, ...rest }, ref) => {
    const field = useContext(FieldCtx);
    const mergedDescribedBy = [ariaDescribedBy, field?.describedBy].filter(Boolean).join(' ') || undefined;
    const isInvalid = Boolean(invalid || field?.hasError);
    return (
      <input
        ref={ref}
        id={id ?? field?.controlId}
        aria-describedby={mergedDescribedBy}
        aria-invalid={ariaInvalid ?? (isInvalid ? true : undefined)}
        className={cx(
          'w-full h-9 px-3 rounded-md border bg-surface text-[14px] placeholder:text-muted transition-colors',
          isInvalid ? 'border-danger focus:border-danger' : 'border-line focus:border-accent/60',
          'focus:outline-none focus:ring-2 focus:ring-accent/15 disabled:bg-hover disabled:text-muted',
          className,
        )}
        {...rest}
      />
    );
  },
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(
  ({ className, invalid, id, 'aria-describedby': ariaDescribedBy, 'aria-invalid': ariaInvalid, ...rest }, ref) => {
    const field = useContext(FieldCtx);
    const mergedDescribedBy = [ariaDescribedBy, field?.describedBy].filter(Boolean).join(' ') || undefined;
    const isInvalid = Boolean(invalid || field?.hasError);
    return (
      <textarea
        ref={ref}
        id={id ?? field?.controlId}
        aria-describedby={mergedDescribedBy}
        aria-invalid={ariaInvalid ?? (isInvalid ? true : undefined)}
        className={cx(
          'w-full px-3 py-2.5 rounded-md border bg-surface text-[14px] leading-6 placeholder:text-muted transition-colors',
          isInvalid ? 'border-danger focus:border-danger' : 'border-line focus:border-accent/60',
          'focus:outline-none focus:ring-2 focus:ring-accent/15 resize-y disabled:bg-hover disabled:text-muted',
          className,
        )}
        {...rest}
      />
    );
  },
);
Textarea.displayName = 'Textarea';

export function Select({ className, children, id, 'aria-describedby': ariaDescribedBy, 'aria-invalid': ariaInvalid, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const field = useContext(FieldCtx);
  const mergedDescribedBy = [ariaDescribedBy, field?.describedBy].filter(Boolean).join(' ') || undefined;
  return (
    <div className="relative">
      <select
        id={id ?? field?.controlId}
        aria-describedby={mergedDescribedBy}
        aria-invalid={ariaInvalid ?? (field?.hasError ? true : undefined)}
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
  const controlId = useId();
  const hintId = `${controlId}-hint`;
  const errorId = `${controlId}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;
  return (
    <div className="block">
      {label && (
        <label htmlFor={controlId} className="block text-[12.5px] font-medium text-ink mb-1.5">
          {label}
          {required && (
            <>
              {' '}<span className="text-accent" aria-hidden="true">*</span>
              <span className="sr-only"> (required)</span>
            </>
          )}
        </label>
      )}
      <FieldCtx.Provider value={{ controlId, describedBy, hasError: Boolean(error) }}>
        {children}
      </FieldCtx.Provider>
      {error ? (
        <span id={errorId} role="alert" className="mt-1 block text-[12px] text-danger-ink">{error}</span>
      ) : hint ? (
        <span id={hintId} className="mt-1 block text-[12px] text-muted">{hint}</span>
      ) : null}
    </div>
  );
}

export function Switch({ checked, onChange, label, id }: { checked: boolean; onChange: (v: boolean) => void; label?: string; id?: string }) {
  const field = useContext(FieldCtx);
  return (
    <button
      id={id ?? field?.controlId}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={field?.describedBy}
      onClick={() => onChange(!checked)}
      className={cx('relative h-5 w-9 rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1', checked ? 'bg-accent' : 'bg-control')}
    >
      <span aria-hidden="true" className={cx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-[left] duration-150 ease-out motion-reduce:transition-none', checked ? 'left-[18px]' : 'left-0.5')} />
    </button>
  );
}

/* ---------------------------------- display ---------------------------------- */

export function Badge({ children, tone = 'neutral', className }: { children: React.ReactNode; tone?: 'neutral' | 'accent' | 'success' | 'danger' | 'warn' | 'info' | 'custom'; className?: string }) {
  const tones = {
    neutral: 'bg-hover text-muted border-line',
    accent: 'bg-accentsoft text-accent border-accent/20',
    success: 'bg-successsoft text-success-ink border-success/20',
    danger: 'bg-dangersoft text-danger-ink border-danger/20',
    warn: 'bg-warnsoft text-warn-ink border-warn/20',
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
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12px] text-muted mb-2">
          {breadcrumbs.map((b, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 && <Icon.chevronRight size={12} className="text-muted" />}
              {b.href ? <Link className="hover:text-ink transition-colors" to={b.href}>{b.label}</Link> : <span className="text-ink" aria-current="page">{b.label}</span>}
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
  return <div className={cx('skeleton rounded-md', className)} aria-hidden="true" />;
}

export function EmptyState({ icon, title, description, action, className, headingLevel = 'h2' }: { icon?: React.ReactNode; title: string; description?: string; action?: React.ReactNode; className?: string; headingLevel?: 'h1' | 'h2' | 'h3' }) {
  const Heading = headingLevel;
  return (
    <div className={cx('flex flex-col items-center justify-center text-center py-14 px-6', className)}>
      {icon && <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface text-muted" aria-hidden="true">{icon}</div>}
      <Heading className="text-[14.5px] font-semibold">{title}</Heading>
      {description && <p className="text-[13px] text-muted mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Progress({ value, className, tone = 'accent', indeterminate, label }: { value: number; className?: string; tone?: 'accent' | 'success' | 'danger'; indeterminate?: boolean; label?: string }) {
  const tones = { accent: 'bg-accent', success: 'bg-success', danger: 'bg-danger' };
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : Math.round(clamped)}
      className={cx('h-1.5 w-full overflow-hidden rounded-full bg-subtle', className)}
    >
      <div
        className={cx('h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none', tones[tone], indeterminate && 'animate-pulse motion-reduce:animate-none')}
        style={{ width: clamped === 0 ? '0%' : `${Math.max(2, clamped)}%` }}
      />
    </div>
  );
}

export function Avatar({ name, color, size = 32 }: { name: string; color?: string; size?: number }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded-full text-white font-semibold"
      style={{ width: size, height: size, background: color ?? '#6244C5', fontSize: size * 0.38 }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label = 'Section tabs',
  idPrefix,
}: {
  tabs: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  label?: string;
  idPrefix?: string;
}) {
  const autoId = useId();
  const prefix = idPrefix ?? autoId;
  const tablistRef = useRef<HTMLDivElement>(null);
  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const buttons = tablistRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons?.[nextIdx]?.focus();
    onChange(tabs[nextIdx].id);
  };
  return (
    <div ref={tablistRef} className="flex items-center gap-1 overflow-x-auto border-b border-line scroll-thin" role="tablist" aria-label={label}>
      {tabs.map((t, idx) => {
        const selected = value === t.id;
        return (
          <button
            key={t.id}
            id={`${prefix}-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${prefix}-panel-${t.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={cx(
              'relative shrink-0 px-3 py-2 text-[13px] font-medium transition-colors -mb-px border-b-2',
              selected ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {t.label}
            {typeof t.count === 'number' && <span className="ml-1.5 text-[11.5px] text-muted">{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({
  idPrefix,
  tabId,
  activeTab,
  className,
  children,
}: {
  idPrefix: string;
  tabId: string;
  activeTab: string;
  className?: string;
  children: React.ReactNode;
}) {
  if (tabId !== activeTab) return null;
  return (
    <div
      id={`${idPrefix}-panel-${tabId}`}
      role="tabpanel"
      aria-labelledby={`${idPrefix}-tab-${tabId}`}
      tabIndex={0}
      className={cx('focus:outline-none', className)}
    >
      {children}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, size = 'md', label = 'Options' }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; size?: 'sm' | 'md'; label?: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex items-center rounded-md border border-line bg-sidebar p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cx(
            'rounded-sm font-medium transition-[background-color,color,box-shadow] duration-150 motion-reduce:transition-none',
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
    warn: 'border-warn/25 bg-warnsoft text-warn-ink',
    danger: 'border-danger/25 bg-dangersoft text-danger-ink',
    success: 'border-success/25 bg-successsoft text-success-ink',
  };
  const icons = { info: <Icon.info size={15} />, warn: <Icon.alert size={15} />, danger: <Icon.alert size={15} />, success: <Icon.check size={15} /> };
  return (
    <div role={tone === 'danger' || tone === 'warn' ? 'alert' : 'status'} className={cx('rounded-md border px-3.5 py-2.5 text-[13px] flex gap-2.5', tones[tone])}>
      <span className="mt-0.5 shrink-0" aria-hidden="true">{icons[tone]}</span>
      <div className="flex-1">
        {title && <div className="font-medium text-ink">{title}</div>}
        <div className={cx(title && 'mt-0.5', 'text-ink/90 leading-5')}>{children}</div>
      </div>
      {action}
    </div>
  );
}

/* ---------------------------------- overlays ---------------------------------- */

export function Modal({ open, onClose, title, description, children, footer, width = 'max-w-lg' }: { open: boolean; onClose: () => void; title: string; description?: string; children?: React.ReactNode; footer?: React.ReactNode; width?: string }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  useDialogA11y(open, onClose, dialogRef, 'root');
  if (!open) return null;
  const content = (
    <div className="fixed inset-0 z-modal flex items-start justify-center overflow-y-auto p-4 sm:p-8">
      <div aria-hidden="true" className="fixed inset-0 bg-ink/25 backdrop-blur-[1px]" onClick={onClose} />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className={cx('relative w-full animate-fadeIn rounded-xl border border-line bg-surface shadow-lg focus:outline-none', width)}
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-3 border-b border-line">
          <div>
            <h2 id={titleId} className="text-[15.5px] font-semibold">{title}</h2>
            {description && <p id={descId} className="text-[13px] text-muted mt-0.5">{description}</p>}
          </div>
          <IconButton label="Close" onClick={onClose}><Icon.x size={16} /></IconButton>
        </div>
        <div className="px-5 py-4 max-h-[70vh] overflow-y-auto">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-line bg-bg/60 rounded-b-xl">{footer}</div>}
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

export function Dropdown({ trigger, items, align = 'right', side = 'bottom' }: { trigger: React.ReactNode; items: { label: string; icon?: React.ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }[]; align?: 'left' | 'right'; side?: 'top' | 'bottom' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const toggleMenu = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    setOpen((v) => !v);
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      ref.current?.querySelector<HTMLElement>('button,[href]')?.focus();
      return;
    }
    const menuItems = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? []);
    if (!menuItems.length) return;
    const currentIdx = menuItems.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      menuItems[(currentIdx + 1) % menuItems.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      menuItems[(currentIdx - 1 + menuItems.length) % menuItems.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      menuItems[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      menuItems[menuItems.length - 1]?.focus();
    }
  };

  const renderedTrigger = React.isValidElement(trigger)
    ? React.cloneElement(trigger as React.ReactElement<any>, {
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        'aria-controls': open ? menuId : undefined,
        onClick: (e: React.MouseEvent) => {
          (trigger.props as any)?.onClick?.(e);
          toggleMenu(e);
        },
      })
    : (
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined} onClick={toggleMenu}>
        {trigger}
      </button>
    );

  return (
    <div
      className="relative"
      ref={ref}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      {renderedTrigger}
      {open && (
        <div
          id={menuId}
          ref={menuRef}
          role="menu"
          onKeyDown={handleMenuKeyDown}
          className={cx('absolute z-popover min-w-[190px] animate-fadeIn rounded-lg border border-line bg-surface p-1 shadow-md', side === 'top' ? 'bottom-full mb-2' : 'top-full mt-1', align === 'right' ? 'right-0' : 'left-0')}
        >
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              disabled={it.disabled}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                it.onClick();
              }}
              className={cx(
                'flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-[13px] transition-colors disabled:opacity-40',
                it.danger ? 'text-danger-ink hover:bg-dangersoft' : 'text-ink hover:bg-hover',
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
      <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-popover mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-sm bg-ink px-2 py-1 text-[11.5px] text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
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
      <div role="region" aria-label="Notifications" aria-live="polite" className="fixed bottom-4 right-4 z-toast flex w-[330px] max-w-[calc(100vw-2rem)] flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} role={t.tone === 'error' ? 'alert' : 'status'} className="animate-slideIn rounded-lg border border-line bg-surface p-3 shadow-md">
            <div className="flex items-start gap-2.5">
              <span aria-hidden="true" className={cx('mt-0.5', t.tone === 'success' ? 'text-success-ink' : t.tone === 'error' ? 'text-danger-ink' : 'text-info')}>
                {t.tone === 'success' ? <Icon.check size={15} /> : t.tone === 'error' ? <Icon.alert size={15} /> : <Icon.info size={15} />}
              </span>
              <div className="flex-1">
                <div className="text-[13px] font-medium">{t.title}</div>
                {t.description && <div className="text-[12.5px] text-muted mt-0.5 leading-5">{t.description}</div>}
              </div>
              <button type="button" onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))} className="text-muted hover:text-ink" aria-label="Dismiss notification">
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
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="block text-[12.5px] text-muted">{label}</span>
          <div className="mt-1.5 truncate text-[24px] font-semibold tracking-[-0.02em]">{value}</div>
        </div>
        {icon && (
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-bg text-muted"
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
      </div>
      {hint && <div className="mt-2 text-[12px] text-muted">{hint}</div>}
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
    <tr
      onClick={onClick}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      } : undefined}
      className={cx(
        'border-b border-line/70 last:border-0',
        onClick && 'cursor-pointer hover:bg-hover/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent',
        className,
      )}
    >
      {children}
    </tr>
  );
}

export function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={cx('px-3 py-2.5 align-middle first:pl-4 last:pr-4', className)}>{children}</td>;
}
