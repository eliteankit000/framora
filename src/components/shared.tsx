import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icons';
import { Badge, Button, Card, cx, Progress, Skeleton, useDialogA11y, useToast } from './ui';
import { JOB_STATE_LABEL } from '../lib/api';
import { api } from '../lib/api';

export function JobStateBadge({ status }: { status: string }) {
  const tone =
    status === 'completed' ? 'success'
      : status === 'failed' ? 'danger'
        : status === 'cancelled' ? 'neutral'
          : status === 'awaiting_review' ? 'accent'
            : 'info';
  const dot = !['completed', 'failed', 'cancelled'].includes(status);
  return (
    <Badge tone={tone as any}>
      {dot && <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-current motion-reduce:animate-none" />}
      {JOB_STATE_LABEL[status] ?? status}
    </Badge>
  );
}

export function ScoreRing({ score, size = 64 }: { score: number; size?: number }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score));
  const color = score >= 85 ? '#39845A' : score >= 70 ? '#6244C5' : '#B53D3D';
  return (
    <div className="relative" role="img" aria-label={`Score ${Math.round(score)} out of 100`} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="currentColor" className="text-subtle" strokeWidth="5" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth="5" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (pct / 100) * c} style={{ transition: 'stroke-dashoffset .6s ease' }} />
      </svg>
      <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-[15px] font-semibold" style={{ color }}>{Math.round(score)}</span>
    </div>
  );
}

export function MediaPlayer({ src, poster, className, label }: { src: string; poster?: string; className?: string; label?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState(0);
  const [current, setCurrent] = useState(0);
  const [total, setTotal] = useState(0);

  useEffect(() => { setFailed(false); setPlaying(false); setProgress(0); }, [src]);

  if (failed) {
    return (
      <div className={cx('flex flex-col items-center justify-center rounded-lg border border-line bg-sidebar p-6 text-center', className)}>
        <Icon.alert size={18} className="text-muted" />
        <p className="mt-2 text-[12.5px] text-muted">Preview could not be played in this browser.</p>
        <a href={src} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[12.5px] text-accent hover:underline">
          <Icon.external size={12} /> Open file directly
        </a>
      </div>
    );
  }

  return (
    <div className={cx('group relative overflow-hidden rounded-lg border border-line bg-media', className)}>
      <video
        ref={ref}
        src={src}
        poster={poster}
        playsInline
        preload="metadata"
        className="h-full w-full object-contain"
        onError={() => setFailed(true)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setCurrent(v.currentTime);
          setTotal(v.duration || 0);
          setProgress(v.duration ? (v.currentTime / v.duration) * 100 : 0);
        }}
        onClick={() => { const v = ref.current; if (!v) return; void (v.paused ? v.play() : v.pause()); }}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-2.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="pointer-events-auto text-white/90 hover:text-white"
            aria-label={playing ? 'Pause preview' : 'Play preview'}
            onClick={() => { const v = ref.current; if (!v) return; void (v.paused ? v.play() : v.pause()); }}
          >
            {playing ? <Icon.pause size={15} /> : <Icon.play size={15} />}
          </button>
          <input
            type="range"
            aria-label="Seek video timeline"
            min={0}
            max={total || 100}
            step={0.1}
            value={total ? current : progress}
            onChange={(e) => {
              const v = ref.current;
              if (!v || !v.duration) return;
              const nextTime = Number(e.target.value);
              v.currentTime = nextTime;
              setCurrent(nextTime);
              setProgress((nextTime / v.duration) * 100);
            }}
            className="pointer-events-auto h-1.5 flex-1 cursor-pointer accent-white"
          />
          <span className="font-mono text-[10.5px] text-white/80">
            {current.toFixed(1)}s{total ? ` / ${total.toFixed(1)}s` : ''}
          </span>
        </div>
      </div>
      {label && <span className="absolute left-2 top-2 rounded-xs bg-black/45 px-1.5 py-0.5 text-[10.5px] font-medium text-white/90">{label}</span>}
      {!playing && (
        <button
          type="button"
          onClick={() => { const v = ref.current; if (v) { void v.play(); } }}
          aria-label="Play preview"
          className="absolute inset-0 flex items-center justify-center"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-ink shadow-md transition-transform group-hover:scale-105">
            <Icon.play size={17} />
          </span>
        </button>
      )}
    </div>
  );
}

export function FileDrop({
  onFile,
  accept,
  label,
  hint,
  disabled,
  busy,
  progress,
}: {
  onFile: (file: File) => void;
  accept: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  busy?: boolean;
  progress?: number;
}) {
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (disabled) return;
        const f = e.dataTransfer.files?.[0];
        if (f) onFile(f);
      }}
      onClick={() => !disabled && inputRef.current?.click()}
      role="button"
      aria-label={busy ? 'Uploading file' : label}
      aria-disabled={disabled || busy || undefined}
      tabIndex={disabled ? -1 : 0}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      className={cx(
        'flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center transition-colors',
        over ? 'border-accent bg-accentsoft/60' : 'border-line bg-bg hover:border-line-strong hover:bg-hover/40',
        disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
        disabled={disabled}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.currentTarget.value = ''; }}
      />
      <span aria-hidden="true" className="mb-1.5 flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface text-muted">
        {busy ? <Spinner /> : <Icon.upload size={15} />}
      </span>
      <span className="text-[13px] font-medium">
        {busy ? (typeof progress === 'number' ? `Uploading (${Math.round(progress)}%)…` : 'Uploading…') : label}
      </span>
      {busy && typeof progress === 'number' && (
        <div className="mt-2 w-full max-w-[220px]" onClick={(e) => e.stopPropagation()}>
          <Progress value={progress} label="File upload progress" />
        </div>
      )}
      {hint && <span className="mt-0.5 text-[11.5px] text-muted">{hint}</span>}
    </div>
  );
}

export function Spinner() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" className="animate-spin motion-reduce:animate-none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" fill="none" opacity="0.2" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <Card key={i} className="flex items-center gap-3 p-4">
          <Skeleton className="h-9 w-9 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </Card>
      ))}
    </div>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel = 'Confirm', danger }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; description: string; confirmLabel?: string; danger?: boolean }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  useDialogA11y(open, onClose, dialogRef, 'root');
  if (!open) return null;
  const content = (
    <div className="fixed inset-0 z-modal flex items-center justify-center p-4">
      <div aria-hidden="true" className="fixed inset-0 bg-ink/25" onClick={onClose} />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="relative w-full max-w-md animate-fadeIn rounded-xl border border-line bg-surface p-5 shadow-lg focus:outline-none"
      >
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className={cx('flex h-9 w-9 items-center justify-center rounded-full', danger ? 'bg-dangersoft text-danger-ink' : 'bg-warnsoft text-warn-ink')}>
            <Icon.alert size={17} />
          </span>
          <div>
            <h3 id={titleId} className="text-[15px] font-semibold">{title}</h3>
            <p id={descId} className="mt-1 text-[13px] leading-6 text-muted">{description}</p>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="button" variant={danger ? 'danger' : 'primary'} onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

export function JobProgress({ status, progress }: { status: string; progress: number }) {
  const active = !['completed', 'failed', 'cancelled'].includes(status);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11.5px] text-muted">
        <span>{JOB_STATE_LABEL[status] ?? status}</span>
        <span className="font-mono">{progress}%</span>
      </div>
      <Progress label={JOB_STATE_LABEL[status] ?? status} value={progress} tone={status === 'failed' ? 'danger' : status === 'completed' ? 'success' : 'accent'} indeterminate={active && progress === 0} />
    </div>
  );
}

export function QACheckList({ checks }: { checks: { key: string; label: string; pass: boolean; detail: string }[] }) {
  return (
    <ul className="space-y-1.5">
      {checks.map((c) => (
        <li key={c.key} className="flex items-start gap-2 text-[12.5px]">
          <span aria-hidden="true" className={cx('mt-0.5', c.pass ? 'text-success-ink' : 'text-danger-ink')}>
            {c.pass ? <Icon.check size={13} /> : <Icon.x size={13} />}
          </span>
          <span className="flex-1">
            <span className="sr-only">{c.pass ? 'Pass: ' : 'Fail: '}</span>
            <span className="text-ink">{c.label}</span>
            <span className="ml-1.5 text-muted">{c.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function CountPolicyNote() {
  return (
    <details className="rounded-md border border-line bg-bg px-3 py-2 text-[12px] text-muted">
      <summary className="cursor-pointer select-none font-medium text-ink">Counting convention used by the validator</summary>
      <p className="mt-1.5 leading-5">
        A “word” is a maximal run of letters/digits, optionally joined by a single apostrophe (<code className="font-mono">don't</code>) or
        hyphen (<code className="font-mono">well-known</code>); surrounding punctuation is excluded; numbers count once; emoji are not words.
        “Characters” are Unicode code points with all whitespace removed. Every count is computed by code — the model's claim is never trusted.
      </p>
    </details>
  );
}

export function DownloadLink({ jobId, size }: { jobId: string; size?: number }) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="primary"
      loading={busy}
      icon={<Icon.download size={13} />}
      onClick={async () => {
        setBusy(true);
        try {
          const res = await fetch(`/api/render-jobs/${jobId}/output`, { credentials: 'same-origin' });
          if (!res.ok) throw new Error('Download failed');
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `framora-${jobId}.mp4`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          push({ title: 'Download started', description: size ? `${(size / 1024 / 1024).toFixed(1)} MiB MP4` : undefined, tone: 'success' });
        } catch (err: any) {
          push({ title: 'Could not download output', description: err?.message, tone: 'error' });
        } finally {
          setBusy(false);
        }
      }}
    >
      Download MP4
    </Button>
  );
}

export async function patchJob(jobId: string, action: 'approve' | 'cancel' | 'retry' | 'revise', body?: unknown) {
  return api.post(`/api/render-jobs/${jobId}/${action}`, body ?? {});
}
