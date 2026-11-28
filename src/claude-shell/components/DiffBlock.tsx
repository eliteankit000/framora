import React from 'react';
import { SplitSquareHorizontal, ArrowUpRight } from 'lucide-react';
import { FileDiffSummary } from '../types';

interface DiffBlockProps {
  diff: FileDiffSummary;
  onOpenDiff: (diff: FileDiffSummary) => void;
}

export const DiffBlock: React.FC<DiffBlockProps> = ({ diff, onOpenDiff }) => {
  return (
    <div
      onClick={() => onOpenDiff(diff)}
      className="my-3 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-card)] overflow-hidden cursor-pointer hover:border-[var(--cc-accent)] transition-all group select-none shadow-xs"
    >
      {/* Header bar in video creator language */}
      <div className="px-3 py-2 flex items-center justify-between claude-hairline-b bg-[var(--cc-card-hover)]/40">
        <div className="flex items-center gap-2 min-w-0">
          <SplitSquareHorizontal size={14} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />
          <span className="font-mono text-[12.5px] font-medium truncate text-[var(--cc-text)]">
            Before / After: {diff.filename}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono shrink-0">
          <span className="text-[var(--cc-accent)] font-semibold">
            {diff.additions} scene updates
          </span>
          <ArrowUpRight
            size={13}
            strokeWidth={1.75}
            className="text-[var(--cc-muted)] group-hover:text-[var(--cc-accent)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          />
        </div>
      </div>

      {/* Mini before/after preview lines */}
      <div className="py-1 px-1 bg-[var(--cc-code-bg)] font-mono text-[11px] leading-snug overflow-hidden">
        {diff.previewLines.slice(0, 5).map((line, idx) => {
          let lineBg = 'transparent';
          let textColor = 'var(--cc-muted)';
          let prefix = ' ';

          if (line.type === 'add') {
            lineBg = 'var(--cc-diff-add-bg)';
            textColor = 'var(--cc-diff-add-text)';
            prefix = '+';
          } else if (line.type === 'del') {
            lineBg = 'var(--cc-diff-del-bg)';
            textColor = 'var(--cc-diff-del-text)';
            prefix = '-';
          }

          return (
            <div
              key={idx}
              className="flex items-center px-2 py-0.5 rounded truncate"
              style={{ backgroundColor: lineBg, color: textColor }}
            >
              <span className="w-4 select-none opacity-50 shrink-0 font-bold">{prefix}</span>
              <span className="truncate">{line.text.replace(/^[+-]\s*/, '')}</span>
            </div>
          );
        })}
      </div>

      {/* Footer prompt in creator language */}
      <div className="px-3 py-1.5 text-[11px] text-[var(--cc-muted)] flex items-center justify-between bg-[var(--cc-card)]/50 claude-hairline-t">
        <span>Click to compare scene timeline in Changes panel</span>
        <span className="text-[var(--cc-accent)] font-medium">Compare Scenes →</span>
      </div>
    </div>
  );
};
