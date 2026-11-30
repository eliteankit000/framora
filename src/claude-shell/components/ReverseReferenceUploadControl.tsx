import React, { useRef } from 'react';
import { Film, Loader2, Play, Plus, RotateCw, ShieldCheck, X } from 'lucide-react';
import { Attachment } from '../types';

export type ReSourceRole =
  | 'overall'
  | 'pacing'
  | 'color'
  | 'typography'
  | 'transitions'
  | 'audio'
  | 'camera';

export interface ReStagedReference {
  attachment: Attachment;
  role: ReSourceRole;
}

const ROLE_OPTIONS: Array<{ value: ReSourceRole; label: string }> = [
  { value: 'overall', label: 'Overall style' },
  { value: 'pacing', label: 'Pacing & cuts' },
  { value: 'color', label: 'Color & grade' },
  { value: 'transitions', label: 'Transitions' },
  { value: 'audio', label: 'Audio & beat' },
  { value: 'typography', label: 'Captions zone' },
  { value: 'camera', label: 'Framing' },
];

export interface ReverseReferenceUploadControlProps {
  stagedRefs: ReStagedReference[];
  rightsConfirmed: boolean;
  onToggleRights: (next: boolean) => void;
  onAddFiles: (files: FileList) => void;
  onChangeRole: (id: string, role: ReSourceRole) => void;
  onRemoveRef: (id: string) => void;
  onRetryRef: (att: Attachment) => void;
  onStartAnalysis: () => void;
  analyzing: boolean;
  onOpenLabPanel?: () => void;
}

export const ReverseReferenceUploadControl: React.FC<ReverseReferenceUploadControlProps> = ({
  stagedRefs,
  rightsConfirmed,
  onToggleRights,
  onAddFiles,
  onChangeRole,
  onRemoveRef,
  onRetryRef,
  onStartAnalysis,
  analyzing,
  onOpenLabPanel,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const hasUploading = stagedRefs.some(
    (r) => r.attachment.status === 'uploading' || r.attachment.status === 'processing',
  );
  const readyCount = stagedRefs.filter((r) => r.attachment.status === 'ready').length;
  const canAnalyze = readyCount > 0 && rightsConfirmed && !hasUploading && !analyzing;

  return (
    <div
      data-testid="re-left-upload-dock"
      className="flex flex-col gap-1.5 pb-1.5 mb-1.5 border-b border-[var(--cc-border)]/70"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {/* Left-anchored compact multi-reference video uploader trigger */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="re-left-upload-trigger"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--cc-accent)]/50 bg-[var(--cc-accent)]/12 text-[11.5px] font-medium text-[var(--cc-text)] hover:bg-[var(--cc-accent)]/20 transition-colors cursor-pointer shrink-0"
            title="Upload one or more reference videos or images for style extraction"
          >
            <Plus size={12} strokeWidth={2.2} style={{ color: 'var(--cc-accent)' }} />
            <Film size={12} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />
            <span>
              {stagedRefs.length === 0 ? 'Add reference videos' : `References (${stagedRefs.length})`}
            </span>
          </button>

          <input
            ref={inputRef}
            data-testid="re-left-file-input"
            type="file"
            accept="video/*,image/*,.mp4,.mov,.webm,.jpg,.jpeg,.png,.webp"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onAddFiles(e.target.files);
              }
              e.target.value = '';
            }}
          />

          <span className="text-[11px] text-[var(--cc-muted)]">
            {stagedRefs.length === 0
              ? 'Select 1–8 clips to extract style rules & 10s 9:16 preview'
              : `${readyCount} ready${stagedRefs.length > 1 ? ' · multi-video provenance enabled' : ''}`}
          </span>
        </div>

        {onOpenLabPanel && (
          <button
            type="button"
            data-testid="open-re-lab-btn"
            onClick={onOpenLabPanel}
            className="text-[11px] font-medium px-2 py-0.5 rounded-md border border-[var(--cc-border-strong)] text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)] transition-colors shrink-0 cursor-pointer"
          >
            Open Style Lab
          </button>
        )}
      </div>

      {stagedRefs.length > 0 && (
        <div className="flex flex-col gap-1.5 pt-1">
          <div className="flex flex-wrap gap-1.5">
            {stagedRefs.map(({ attachment, role }) => (
              <div
                key={attachment.id}
                data-testid={`re-ref-chip-${attachment.name}`}
                className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] bg-[var(--cc-sidebar)] text-[var(--cc-text)] ${
                  attachment.status === 'error'
                    ? 'border-rose-500/50 bg-rose-500/10'
                    : 'border-[var(--cc-border)]'
                }`}
              >
                {attachment.status === 'uploading' || attachment.status === 'processing' ? (
                  <Loader2 size={11} className="animate-spin text-[var(--cc-accent)] shrink-0" />
                ) : (
                  <Film size={11} className="text-[var(--cc-accent)] shrink-0" />
                )}

                <span className="font-mono truncate max-w-[125px]" title={attachment.name}>
                  {attachment.name}
                </span>

                {attachment.status === 'uploading' && (
                  <span className="text-[10px] text-[var(--cc-muted)]">{attachment.progress ?? 0}%</span>
                )}
                {attachment.status === 'processing' && (
                  <span className="text-[10px] text-amber-400">Probing</span>
                )}
                {attachment.status === 'error' && (
                  <button
                    type="button"
                    onClick={() => onRetryRef(attachment)}
                    className="p-0.5 text-rose-400 hover:text-rose-300"
                    title={attachment.error || 'Retry upload'}
                  >
                    <RotateCw size={10} />
                  </button>
                )}

                {attachment.duration && (
                  <span className="text-[10px] font-mono text-[var(--cc-muted)]">
                    {attachment.duration}
                  </span>
                )}

                <select
                  value={role}
                  aria-label={`Reference focus role for ${attachment.name}`}
                  onChange={(e) => onChangeRole(attachment.id, e.target.value as ReSourceRole)}
                  className="bg-[var(--cc-card)] border border-[var(--cc-border)] rounded px-1 py-0.5 text-[10px] text-[var(--cc-text)] focus:outline-none"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => onRemoveRef(attachment.id)}
                  title="Remove reference"
                  className="p-0.5 text-[var(--cc-muted)] hover:text-rose-400 cursor-pointer"
                >
                  <X size={11} />
                </button>
              </div>
            ))}
          </div>

          {/* Per-batch rights attestation & Analyze trigger */}
          <div className="flex items-center justify-between gap-2 flex-wrap px-1 pt-0.5">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--cc-muted)] cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="re-rights-checkbox"
                checked={rightsConfirmed}
                onChange={(e) => onToggleRights(e.target.checked)}
                className="accent-[var(--cc-accent)] rounded"
              />
              <ShieldCheck size={12} className="text-emerald-400 shrink-0" />
              <span>I have rights to analyze these references (extract style structure only)</span>
            </label>

            <button
              type="button"
              data-testid="re-start-analysis-btn"
              disabled={!canAnalyze}
              onClick={onStartAnalysis}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11.5px] font-semibold text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              style={{ backgroundColor: 'var(--cc-accent)' }}
            >
              {analyzing ? <Loader2 size={12} className="animate-spin" /> : <Play size={11} fill="currentColor" />}
              <span>{analyzing ? 'Analyzing...' : 'Extract Style & Render 10s Demo'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
