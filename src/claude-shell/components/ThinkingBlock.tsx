import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Wand2 } from 'lucide-react';

interface ThinkingBlockProps {
  content: string;
  isShimmering?: boolean;
}

export const ThinkingBlock: React.FC<ThinkingBlockProps> = ({
  content,
  isShimmering = false,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="my-2.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-card)]/40 overflow-hidden text-[13px]">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[var(--cc-card)] transition-colors select-none"
      >
        <div className="flex items-center gap-2">
          <Wand2 size={13} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />
          <span
            className={`font-medium ${
              isShimmering ? 'claude-thinking-shimmer' : 'text-[var(--cc-muted)]'
            }`}
          >
            {isShimmering ? 'Directing your scene...' : 'Director reasoning'}
          </span>
        </div>
        <div className="flex items-center gap-1 text-[var(--cc-muted)]">
          <span className="text-[11px] opacity-75">{isExpanded ? 'Hide' : 'Show'}</span>
          {isExpanded ? <ChevronDown size={13} strokeWidth={1.75} /> : <ChevronRight size={13} strokeWidth={1.75} />}
        </div>
      </button>

      {isExpanded && (
        <div className="px-3.5 py-2.5 claude-hairline-t text-[12.5px] font-mono text-[var(--cc-muted)] leading-relaxed whitespace-pre-wrap bg-[var(--cc-code-bg)]/50">
          {content}
        </div>
      )}
    </div>
  );
};
