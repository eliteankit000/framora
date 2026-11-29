import React, { useState } from 'react';
import {
  Copy,
  Check,
  RotateCcw,
  ThumbsUp,
  ThumbsDown,
  Terminal,
} from 'lucide-react';
import { Message, FileDiffSummary } from '../types';
import { ThinkingBlock } from './ThinkingBlock';
import { ToolCallBlock } from './ToolCallBlock';
import { DiffBlock } from './DiffBlock';
import { TodoCard } from './TodoCard';
import { PermissionCard } from './PermissionCard';
import { ComposerStructuredCard } from './ComposerStructuredCard';

interface AssistantMessageProps {
  message: Message;
  onOpenDiff: (diff: FileDiffSummary) => void;
  onPermissionRespond: (id: string, status: 'allowed' | 'always_allowed' | 'denied') => void;
  onRetry?: () => void;
  onTodoToggle?: (todoId: string) => void;
  onFeedback?: (messageId: string, feedback: 'up' | 'down' | null) => void;
  onActionCompleted?: (title: string, detail: string, responseData?: any) => void;
}

export const AssistantMessage: React.FC<AssistantMessageProps> = ({
  message,
  onOpenDiff,
  onPermissionRespond,
  onRetry,
  onTodoToggle,
  onFeedback,
  onActionCompleted,
}) => {
  const [copiedCodeIdx, setCopiedCodeIdx] = useState<number | null>(null);
  const [copiedFull, setCopiedFull] = useState(false);
  const [thumb, setThumb] = useState<'up' | 'down' | null>(message.feedback ?? null);

  const handleCopyCode = (code: string, idx: number) => {
    navigator.clipboard.writeText(code);
    setCopiedCodeIdx(idx);
    setTimeout(() => setCopiedCodeIdx(null), 2000);
  };

  const handleCopyFullMessage = () => {
    navigator.clipboard.writeText(message.content);
    setCopiedFull(true);
    setTimeout(() => setCopiedFull(false), 2000);
  };

  // Render markdown blocks: paragraphs, lists, tables, headers, code blocks
  const renderMarkdownContent = (text: string) => {
    const parts = text.split(/(```[\s\S]*?```)/g);
    let codeBlockCounter = 0;

    return parts.map((part, pIdx) => {
      // Fenced code block
      if (part.startsWith('```') && part.endsWith('```')) {
        const lines = part.slice(3, -3).trim().split('\n');
        const firstLine = lines[0]?.trim() || '';
        const hasLang = !firstLine.includes(' ') && firstLine.length > 0;
        const language = hasLang ? firstLine : 'text';
        const code = (hasLang ? lines.slice(1) : lines).join('\n');
        const currentIdx = codeBlockCounter++;

        return (
          <div
            key={pIdx}
            className="my-3.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-code-bg)] overflow-hidden shadow-xs"
          >
            {/* Header bar with language & copy button */}
            <div className="px-3.5 py-1.5 flex items-center justify-between claude-hairline-b bg-[var(--cc-card)]/70 text-[11px] font-mono text-[var(--cc-muted)]">
              <span className="capitalize">{language}</span>
              <button
                onClick={() => handleCopyCode(code, currentIdx)}
                className="flex items-center gap-1 hover:text-[var(--cc-text)] p-1 rounded transition-colors"
                title="Copy snippet"
              >
                {copiedCodeIdx === currentIdx ? (
                  <>
                    <Check size={12} className="text-emerald-500" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={12} />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            {/* Code container with line numbers */}
            <pre className="p-3.5 overflow-x-auto claude-scroll text-[12.5px] font-mono leading-relaxed text-[var(--cc-text)]">
              <code>{code}</code>
            </pre>
          </div>
        );
      }

      // Prose formatting: headers, lists, paragraphs, tables
      const lines = part.split('\n');
      return (
        <div key={pIdx} className="space-y-2">
          {lines.map((line, lIdx) => {
            const trimmed = line.trim();
            if (!trimmed) return <div key={lIdx} className="h-1.5" />;

            // Headings
            if (trimmed.startsWith('### ')) {
              return (
                <h4 key={lIdx} className="text-[15px] font-semibold text-[var(--cc-text)] mt-3 mb-1">
                  {trimmed.slice(4)}
                </h4>
              );
            }
            if (trimmed.startsWith('## ')) {
              return (
                <h3 key={lIdx} className="text-[16px] font-bold text-[var(--cc-text)] mt-4 mb-1.5">
                  {trimmed.slice(3)}
                </h3>
              );
            }
            if (trimmed.startsWith('# ')) {
              return (
                <h2 key={lIdx} className="text-[18px] font-bold text-[var(--cc-text)] mt-4 mb-2">
                  {trimmed.slice(2)}
                </h2>
              );
            }

            // Bullet points
            if (trimmed.startsWith('• ') || trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
              const textContent = trimmed.slice(2);
              return (
                <div key={lIdx} className="flex items-start gap-2 ml-1 text-[14px]">
                  <span className="select-none text-[var(--cc-accent)] mt-0.5">•</span>
                  <div className="flex-1">{renderInlineStyles(textContent)}</div>
                </div>
              );
            }

            // Numbered lists
            const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
            if (numMatch) {
              return (
                <div key={lIdx} className="flex items-start gap-2 ml-1 text-[14px]">
                  <span className="select-none font-mono text-[12px] text-[var(--cc-muted)] mt-0.5">
                    {numMatch[1]}.
                  </span>
                  <div className="flex-1">{renderInlineStyles(numMatch[2])}</div>
                </div>
              );
            }

            // Tables
            if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
              const cells = trimmed.split('|').filter(Boolean).map((c) => c.trim());
              const isDivider = cells.every((c) => /^:?-+:?$/.test(c));
              if (isDivider) return null;

              return (
                <div key={lIdx} className="overflow-x-auto my-1">
                  <div className="flex border-b border-[var(--cc-border)] py-1 text-[13px] font-mono">
                    {cells.map((cell, cIdx) => (
                      <div key={cIdx} className="flex-1 px-2 text-[var(--cc-text)]">
                        {renderInlineStyles(cell)}
                      </div>
                    ))}
                  </div>
                </div>
              );
            }

            // Standard paragraph line
            return (
              <p key={lIdx} className="text-[14px] leading-[1.6] text-[var(--cc-text)]">
                {renderInlineStyles(line)}
              </p>
            );
          })}
        </div>
      );
    });
  };

  // Helper for inline styles: bold, italic, code
  const renderInlineStyles = (raw: string) => {
    const inlineCodeParts = raw.split(/(`[^`]+`)/g);

    return inlineCodeParts.map((sub, sIdx) => {
      if (sub.startsWith('`') && sub.endsWith('`')) {
        return (
          <code
            key={sIdx}
            className="px-1.5 py-0.5 rounded text-[12.5px] font-mono bg-[var(--cc-code-bg)] border border-[var(--cc-border)] text-[var(--cc-accent)] mx-0.5"
          >
            {sub.slice(1, -1)}
          </code>
        );
      }

      // Bold match
      const boldParts = sub.split(/(\*\*[^*]+\*\*)/g);
      return boldParts.map((bSub, bIdx) => {
        if (bSub.startsWith('**') && bSub.endsWith('**')) {
          return (
            <strong key={bIdx} className="font-semibold text-[var(--cc-text)]">
              {bSub.slice(2, -2)}
            </strong>
          );
        }
        return bSub;
      });
    });
  };

  return (
    <div className="my-5 group relative select-text transition-all">
      {/* 1. Collapsible Thinking state (if present) */}
      {message.thinking && (
        <ThinkingBlock
          content={message.thinking.content}
          isShimmering={message.thinking.isShimmering || message.isStreaming}
        />
      )}

      {/* 2. Tool-call blocks inline */}
      {message.toolCalls && message.toolCalls.length > 0 && (
        <div className="space-y-1 my-2">
          {message.toolCalls.map((tc) => (
            <ToolCallBlock key={tc.id} toolCall={tc} />
          ))}
        </div>
      )}

      {/* 3. To-do / plan card */}
      {message.todoCard && (
        <TodoCard data={message.todoCard} onToggleItem={onTodoToggle} />
      )}

      {/* 4. Permission request cards */}
      {message.permissionRequest && (
        <PermissionCard
          permission={message.permissionRequest}
          onRespond={(status) => onPermissionRespond(message.permissionRequest!.id, status)}
        />
      )}

      {/* 5. Mini Diff Blocks */}
      {message.fileDiffs && message.fileDiffs.length > 0 && (
        <div className="space-y-2 my-3">
          {message.fileDiffs.map((diff) => (
            <DiffBlock key={diff.id} diff={diff} onOpenDiff={onOpenDiff} />
          ))}
        </div>
      )}

      {/* 6. Plain text flowing in the column with full markdown */}
      <div className="text-[14px] leading-[1.6] text-[var(--cc-text)]">
        {renderMarkdownContent(message.content)}
        {message.isStreaming && <span className="claude-cursor" />}
      </div>

      {/* 7. Structured Create/Edit results & inline workflow actions */}
      <ComposerStructuredCard
        structuredParts={message.structuredParts}
        onActionCompleted={onActionCompleted}
      />

      {/* Message Hover Actions */}
      <div className="flex items-center gap-1 mt-2.5 opacity-0 group-hover:opacity-100 transition-opacity text-[var(--cc-muted)]">
        <button
          onClick={handleCopyFullMessage}
          title="Copy response"
          className="p-1.5 rounded hover:bg-[var(--cc-card)] hover:text-[var(--cc-text)] transition-colors"
        >
          {copiedFull ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
        </button>

        {onRetry && (
          <button
            onClick={onRetry}
            title="Retry response"
            className="p-1.5 rounded hover:bg-[var(--cc-card)] hover:text-[var(--cc-text)] transition-colors"
          >
            <RotateCcw size={13} />
          </button>
        )}

        <div className="h-3 w-px bg-[var(--cc-border)] mx-1" />

        <button
          onClick={() => {
            const next = thumb === 'up' ? null : 'up';
            setThumb(next);
            onFeedback?.(message.id, next);
          }}
          title="Good response"
          className={`p-1.5 rounded hover:bg-[var(--cc-card)] transition-colors ${
            thumb === 'up' ? 'text-emerald-500 bg-[var(--cc-card)]' : 'hover:text-[var(--cc-text)]'
          }`}
        >
          <ThumbsUp size={13} />
        </button>

        <button
          onClick={() => {
            const next = thumb === 'down' ? null : 'down';
            setThumb(next);
            onFeedback?.(message.id, next);
          }}
          title="Bad response"
          className={`p-1.5 rounded hover:bg-[var(--cc-card)] transition-colors ${
            thumb === 'down' ? 'text-rose-500 bg-[var(--cc-card)]' : 'hover:text-[var(--cc-text)]'
          }`}
        >
          <ThumbsDown size={13} />
        </button>

        <span className="text-[11px] text-[var(--cc-muted)]/70 ml-2">
          {message.timestamp}
        </span>
      </div>
    </div>
  );
};
