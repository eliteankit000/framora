import React from 'react';
import { CheckCircle2, Circle, Clapperboard, Loader2 } from 'lucide-react';
import { TodoCardData } from '../types';

interface TodoCardProps {
  data: TodoCardData;
  onToggleItem?: (id: string) => void;
}

export const TodoCard: React.FC<TodoCardProps> = ({ data, onToggleItem }) => {
  const completedCount = data.items.filter((i) => i.status === 'completed').length;
  const progressPercent = Math.round((completedCount / (data.items.length || 1)) * 100);

  return (
    <div className="my-3.5 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-card)] p-3.5 shadow-xs select-none">
      {/* Header with Title and Progress */}
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2">
          <Clapperboard size={14} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />
          <span className="text-[13px] font-semibold text-[var(--cc-text)]">
            {data.title || 'Video Storyboard'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-[var(--cc-muted)]">
            {completedCount}/{data.items.length} scenes ready ({progressPercent}%)
          </span>
        </div>
      </div>

      {/* Smooth Animated Progress Bar */}
      <div className="h-1.5 w-full bg-[var(--cc-page)] rounded-full overflow-hidden mb-3">
        <div
          className="h-full rounded-full transition-all duration-500 ease-out"
          style={{
            width: `${progressPercent}%`,
            backgroundColor: 'var(--cc-accent)',
          }}
        />
      </div>

      {/* Storyboard Scene items */}
      <div className="space-y-1.5">
        {data.items.map((item) => {
          const isDone = item.status === 'completed';
          const isInProgress = item.status === 'in_progress';

          return (
            <div
              key={item.id}
              onClick={() => onToggleItem && onToggleItem(item.id)}
              className={`flex items-start gap-2.5 px-2 py-1.5 rounded-lg transition-all duration-200 cursor-pointer ${
                isDone
                  ? 'text-[var(--cc-muted)] line-through'
                  : 'text-[var(--cc-text)] hover:bg-[var(--cc-page)] hover:translate-x-0.5'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {isDone ? (
                  <CheckCircle2 size={15} strokeWidth={2} className="text-emerald-500 animate-fadeIn" />
                ) : isInProgress ? (
                  <Loader2
                    size={15}
                    strokeWidth={2}
                    className="animate-spin"
                    style={{ color: 'var(--cc-accent)' }}
                  />
                ) : (
                  <Circle size={15} strokeWidth={1.75} className="text-[var(--cc-muted)] opacity-40" />
                )}
              </div>

              <div className="text-[13px] leading-snug flex-1">
                <span>{item.text}</span>
                {isInProgress && (
                  <span
                    className="ml-2 text-[10px] uppercase font-mono px-1.5 py-0.2 rounded font-semibold"
                    style={{
                      backgroundColor: 'var(--cc-accent-subtle)',
                      color: 'var(--cc-accent)',
                    }}
                  >
                    directing
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
