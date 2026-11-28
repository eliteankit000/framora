import React, { useState } from 'react';
import {
  Film,
  Scissors,
  Music,
  Type,
  Wand2,
  ChevronDown,
  ChevronRight,
  Check,
  AlertCircle,
  Loader2,
  Video,
} from 'lucide-react';
import { ToolCall } from '../types';

interface ToolCallBlockProps {
  toolCall: ToolCall;
}

export const ToolCallBlock: React.FC<ToolCallBlockProps> = ({ toolCall }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  // Map to video creator icons
  const getIcon = () => {
    const summary = toolCall.summary.toLowerCase();
    if (summary.includes('audio') || summary.includes('wav') || summary.includes('music')) {
      return <Music size={13} strokeWidth={1.75} className="text-amber-400 group-hover:text-[var(--cc-accent)] transition-colors" />;
    }
    if (summary.includes('stock') || summary.includes('footage') || summary.includes('search')) {
      return <Video size={13} strokeWidth={1.75} className="text-purple-400 group-hover:text-[var(--cc-accent)] transition-colors" />;
    }
    if (summary.includes('text') || summary.includes('typography') || summary.includes('caption')) {
      return <Type size={13} strokeWidth={1.75} className="text-cyan-400 group-hover:text-[var(--cc-accent)] transition-colors" />;
    }
    if (summary.includes('scene') || summary.includes('render') || toolCall.type === 'terminal') {
      return <Film size={13} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />;
    }
    if (toolCall.type === 'edit') {
      return <Scissors size={13} strokeWidth={1.75} className="text-rose-400 group-hover:text-[var(--cc-accent)] transition-colors" />;
    }
    return <Wand2 size={13} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />;
  };

  const getStatusIndicator = () => {
    switch (toolCall.status) {
      case 'running':
        return <Loader2 size={12} strokeWidth={2} className="animate-spin" style={{ color: 'var(--cc-accent)' }} />;
      case 'done':
        return <Check size={12} strokeWidth={2} className="text-emerald-500" />;
      case 'error':
        return <AlertCircle size={12} strokeWidth={2} className="text-rose-500" />;
    }
  };

  return (
    <div className="my-2 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-card)]/50 overflow-hidden text-[13px] transition-all group">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[var(--cc-card)] transition-colors select-none"
      >
        <div className="flex items-center gap-2.5 min-w-0 pr-2">
          {getIcon()}
          <span className="font-mono text-[12px] truncate text-[var(--cc-text)]">
            {toolCall.summary}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-[var(--cc-muted)]">
          {getStatusIndicator()}
          {isExpanded ? <ChevronDown size={13} strokeWidth={1.75} /> : <ChevronRight size={13} strokeWidth={1.75} />}
        </div>
      </button>

      {isExpanded && (
        <div className="px-3 py-2.5 claude-hairline-t bg-[var(--cc-code-bg)] text-[12px] font-mono overflow-x-auto max-h-64 claude-scroll space-y-2">
          {toolCall.commandOrPath && (
            <div className="text-[var(--cc-muted)] flex items-start gap-2">
              <span className="select-none text-[var(--cc-accent)]">▸</span>
              <span className="text-[var(--cc-text)] break-all">{toolCall.commandOrPath}</span>
            </div>
          )}
          {toolCall.output && (
            <pre className="text-[var(--cc-muted)] whitespace-pre-wrap leading-relaxed text-[11.5px]">
              {toolCall.output}
            </pre>
          )}
        </div>
      )}
    </div>
  );
};
