import React from 'react';
import { Sparkles, Film, Check, SkipForward } from 'lucide-react';
import { PermissionRequest } from '../types';

interface PermissionCardProps {
  permission: PermissionRequest;
  onRespond: (status: 'allowed' | 'always_allowed' | 'denied') => void;
}

export const PermissionCard: React.FC<PermissionCardProps> = ({ permission, onRespond }) => {
  const isResolved = permission.status !== 'pending';

  return (
    <div
      className={`my-3.5 rounded-xl border p-4 shadow-sm transition-all ${
        permission.status === 'denied'
          ? 'border-rose-500/30 bg-rose-500/5'
          : permission.status === 'allowed' || permission.status === 'always_allowed'
          ? 'border-emerald-500/30 bg-emerald-500/5'
          : 'border-[var(--cc-border-strong)] bg-[var(--cc-card)]'
      }`}
    >
      <div className="flex items-center gap-2 mb-2">
        <Sparkles
          size={16}
          strokeWidth={1.75}
          style={{
            color:
              permission.status === 'denied'
                ? '#f43f5e'
                : permission.status === 'allowed' || permission.status === 'always_allowed'
                ? '#10b981'
                : 'var(--cc-accent)',
          }}
        />
        <span className="font-semibold text-[13.5px] text-[var(--cc-text)]">
          {isResolved
            ? permission.status === 'denied'
              ? 'Render Skipped'
              : 'Scene Approved'
            : 'Approve this step?'}
        </span>
      </div>

      {permission.description && (
        <p className="text-[12.5px] text-[var(--cc-muted)] mb-2.5 leading-relaxed">
          {permission.description}
        </p>
      )}

      {/* Render specification card */}
      <div className="rounded-lg bg-[var(--cc-code-bg)] p-3 mb-3 border border-[var(--cc-border)] font-mono text-[12px] flex items-start gap-2.5 overflow-x-auto claude-scroll">
        <Film size={14} strokeWidth={1.75} className="text-[var(--cc-accent)] mt-0.5 shrink-0" />
        <span className="text-[var(--cc-text)] break-all">{permission.command}</span>
      </div>

      {/* Action buttons: Approve, Always approve, Skip */}
      {!isResolved ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            onClick={() => onRespond('allowed')}
            className="px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium text-white shadow-xs transition-all flex items-center gap-1.5 btn-primary-sheen"
            style={{ backgroundColor: 'var(--cc-accent)' }}
          >
            <Check size={13} strokeWidth={2} />
            Approve
          </button>

          <button
            onClick={() => onRespond('always_allowed')}
            className="px-3 py-1.5 rounded-lg text-[12.5px] font-medium border border-[var(--cc-border)] hover:bg-[var(--cc-page)] text-[var(--cc-text)] transition-colors"
          >
            Always approve
          </button>

          <button
            onClick={() => onRespond('denied')}
            className="px-3 py-1.5 rounded-lg text-[12.5px] font-medium border border-[var(--cc-border)] hover:bg-[var(--cc-page)] text-[var(--cc-muted)] hover:text-[var(--cc-text)] transition-colors flex items-center gap-1.5"
          >
            <SkipForward size={13} strokeWidth={1.75} />
            Skip
          </button>
        </div>
      ) : (
        <div className="text-[12px] text-[var(--cc-muted)] font-mono flex items-center gap-1.5">
          <span>Decision:</span>
          <span className="font-semibold uppercase text-[11px] px-1.5 py-0.5 rounded bg-[var(--cc-page)] border border-[var(--cc-border)]">
            {permission.status === 'denied' ? 'Skipped' : 'Approved'}
          </span>
        </div>
      )}
    </div>
  );
};
