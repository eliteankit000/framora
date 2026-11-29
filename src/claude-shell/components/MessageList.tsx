import React, { useRef, useEffect, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import { Message, FileDiffSummary } from '../types';
import { UserMessage } from './UserMessage';
import { AssistantMessage } from './AssistantMessage';

interface MessageListProps {
  messages: Message[];
  onOpenDiff: (diff: FileDiffSummary) => void;
  onPermissionRespond: (id: string, status: 'allowed' | 'always_allowed' | 'denied') => void;
  onRetry?: () => void;
  onTodoToggle?: (todoId: string) => void;
  onFeedback?: (messageId: string, feedback: 'up' | 'down' | null) => void;
  onActionCompleted?: (title: string, detail: string, responseData?: any) => void;
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  onOpenDiff,
  onPermissionRespond,
  onRetry,
  onTodoToggle,
  onFeedback,
  onActionCompleted,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  // Check scroll position to display "Jump to latest" floating pill
  const handleScroll = () => {
    if (!containerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
    const isScrolledUp = scrollHeight - scrollTop - clientHeight > 180;
    setShowScrollBottom(isScrolledUp);
  };

  const scrollToBottom = (smooth = true) => {
    bottomRef.current?.scrollIntoView({
      behavior: smooth ? 'smooth' : 'auto',
      block: 'end',
    });
  };

  useEffect(() => {
    // Auto-scroll on new messages or streaming changes
    if (!showScrollBottom) {
      scrollToBottom(true);
    }
  }, [messages, showScrollBottom]);

  return (
    <div className="relative flex-1 h-full min-h-0 flex flex-col">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 md:px-8 py-6 claude-scroll"
      >
        <div className="max-w-[768px] mx-auto w-full">
          {messages.map((message) => {
            if (message.role === 'user') {
              return (
                <UserMessage
                  key={message.id}
                  content={message.content}
                  timestamp={message.timestamp}
                  attachments={message.attachments}
                />
              );
            }
            return (
              <AssistantMessage
                key={message.id}
                message={message}
                onOpenDiff={onOpenDiff}
                onPermissionRespond={onPermissionRespond}
                onRetry={onRetry}
                onTodoToggle={onTodoToggle}
                onFeedback={onFeedback}
                onActionCompleted={onActionCompleted}
              />
            );
          })}
          <div ref={bottomRef} className="h-4" />
        </div>
      </div>

      {/* "Jump to latest" floating pill */}
      {showScrollBottom && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 animate-fadeIn">
          <button
            onClick={() => scrollToBottom(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium shadow-md transition-all hover:scale-105"
            style={{
              backgroundColor: 'var(--cc-card)',
              border: '1px solid var(--cc-border-strong)',
              color: 'var(--cc-text)',
            }}
          >
            <ArrowDown size={13} style={{ color: 'var(--cc-accent)' }} />
            <span>Jump to latest</span>
          </button>
        </div>
      )}
    </div>
  );
};
