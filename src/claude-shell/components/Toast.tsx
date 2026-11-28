import React from 'react';
import { Check, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type?: 'success' | 'info' | 'error';
  title: string;
  description?: string;
}

interface ToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const Toast: React.FC<ToastProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full select-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-start justify-between p-3.5 rounded-xl shadow-xl border border-[var(--cc-border-strong)] animate-fadeIn text-[13px]"
          style={{ backgroundColor: 'var(--cc-card)' }}
        >
          <div className="flex items-start gap-2.5">
            {t.type === 'error' ? (
              <AlertCircle size={16} className="text-rose-500 shrink-0 mt-0.5" />
            ) : t.type === 'info' ? (
              <Info size={16} className="text-blue-400 shrink-0 mt-0.5" />
            ) : (
              <Check size={16} className="text-emerald-500 shrink-0 mt-0.5" />
            )}

            <div>
              <div className="font-semibold text-[var(--cc-text)]">{t.title}</div>
              {t.description && (
                <div className="text-[12px] text-[var(--cc-muted)] mt-0.5">
                  {t.description}
                </div>
              )}
            </div>
          </div>

          <button
            onClick={() => onDismiss(t.id)}
            className="p-1 rounded text-[var(--cc-muted)] hover:text-[var(--cc-text)] transition-colors"
          >
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
};
