import React from 'react';
import { FileText, Image as ImageIcon } from 'lucide-react';
import { Attachment } from '../types';

interface UserMessageProps {
  content: string;
  timestamp: string;
  attachments?: Attachment[];
}

export const UserMessage: React.FC<UserMessageProps> = ({
  content,
  timestamp,
  attachments = [],
}) => {
  return (
    <div className="flex flex-col items-end my-4 select-text">
      {/* Attached file chips above text */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap justify-end gap-1.5 mb-2 max-w-[80%]">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-mono border border-[var(--cc-border)] bg-[var(--cc-card)] text-[var(--cc-muted)]"
            >
              {att.type === 'image' ? (
                <ImageIcon size={12} className="text-[var(--cc-accent)]" />
              ) : (
                <FileText size={12} className="text-[var(--cc-accent)]" />
              )}
              <span className="text-[var(--cc-text)] truncate max-w-[160px]">{att.name}</span>
              {att.size && <span className="opacity-60 text-[10px]">({att.size})</span>}
            </div>
          ))}
        </div>
      )}

      {/* Bubble in card color, 12px radius, max-width 80% */}
      <div
        className="max-w-[80%] px-4 py-3 rounded-[12px] shadow-xs text-[14px] leading-[1.6] whitespace-pre-wrap break-words border border-[var(--cc-border)]"
        style={{
          backgroundColor: 'var(--cc-card)',
          color: 'var(--cc-text)',
        }}
      >
        {content}
      </div>

      <span className="text-[11px] text-[var(--cc-muted)] mt-1 px-1">
        {timestamp}
      </span>
    </div>
  );
};
