import React, { useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Lock, ScanSearch, Scissors, Sparkles } from 'lucide-react';
import {
  ComposerMode,
  ComposerModeAccessState,
  ComposerModeOptionDescriptor,
  getComposerModeOptions,
} from '../types';
import { ComposerPortal } from './ComposerPortal';

export interface ComposerModeSelectorProps {
  mode: ComposerMode;
  onChangeMode: (nextMode: ComposerMode) => void;
  createAccess: ComposerModeAccessState;
  editAccess: ComposerModeAccessState;
  reverseEngineeringAccess?: ComposerModeAccessState;
  modesLoading?: boolean;
  disabled?: boolean;
}

function ModeIcon({
  mode,
  highlighted,
  size = 13,
}: {
  mode: ComposerMode;
  highlighted?: boolean;
  size?: number;
}) {
  if (mode === 'edit') {
    return (
      <Scissors
        size={size}
        strokeWidth={1.75}
        style={highlighted ? { color: 'var(--cc-accent)' } : undefined}
        className="shrink-0"
      />
    );
  }
  if (mode === 'reverse_engineering') {
    return (
      <ScanSearch
        size={size}
        strokeWidth={1.75}
        style={highlighted ? { color: 'var(--cc-accent)' } : undefined}
        className="shrink-0"
      />
    );
  }
  return (
    <Sparkles
      size={size}
      strokeWidth={1.75}
      style={highlighted ? { color: 'var(--cc-accent)' } : undefined}
      className="shrink-0"
    />
  );
}

/**
 * Left-anchored Composer bottom toolbar three-mode selector (Create | Edit | Reverse Engineering).
 * Chat is the shared interaction interface for all modes, never a mode option.
 */
export const ComposerModeSelector: React.FC<ComposerModeSelectorProps> = ({
  mode,
  onChangeMode,
  createAccess,
  editAccess,
  reverseEngineeringAccess = { authorized: false },
  modesLoading = false,
  disabled = false,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const options = useMemo<ComposerModeOptionDescriptor[]>(
    () =>
      getComposerModeOptions({
        create: createAccess,
        edit: editAccess,
        reverseEngineering: reverseEngineeringAccess,
        loading: modesLoading,
      }),
    [createAccess, editAccess, reverseEngineeringAccess, modesLoading],
  );

  const availableIndices = useMemo(
    () => options.reduce<number[]>((acc, opt, idx) => (opt.available ? [...acc, idx] : acc), []),
    [options],
  );

  const activeOption = options.find((opt) => opt.id === mode) ?? options[0];

  const closeMenu = (restoreFocus = false) => {
    setMenuOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  };

  const openMenu = () => {
    if (disabled) return;
    const currentIdx = options.findIndex((opt) => opt.id === activeOption.id && opt.available);
    setFocusedIdx(currentIdx >= 0 ? currentIdx : (availableIndices[0] ?? 0));
    setMenuOpen(true);
  };

  const handleSelectOption = (option: ComposerModeOptionDescriptor, restoreFocus = false) => {
    if (!option.available) return;
    if (option.id !== mode) {
      onChangeMode(option.id);
    }
    closeMenu(restoreFocus);
  };

  const moveFocus = (delta: 1 | -1) => {
    if (availableIndices.length === 0) return;
    const currentPos = availableIndices.indexOf(focusedIdx);
    const nextPos =
      currentPos === -1
        ? delta > 0
          ? 0
          : availableIndices.length - 1
        : (currentPos + delta + availableIndices.length) % availableIndices.length;
    setFocusedIdx(availableIndices[nextPos]);
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (menuOpen) {
        closeMenu(true);
      } else {
        openMenu();
      }
    }
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveFocus(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveFocus(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      if (availableIndices.length > 0) setFocusedIdx(availableIndices[0]);
    } else if (e.key === 'End') {
      e.preventDefault();
      if (availableIndices.length > 0) setFocusedIdx(availableIndices[availableIndices.length - 1]);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const targetOption = options[focusedIdx];
      if (targetOption?.available) {
        handleSelectOption(targetOption, true);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu(true);
    }
  };

  const triggerAvailable = activeOption.available;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        data-testid="composer-mode-selector"
        data-composer-mode={activeOption.id}
        data-modes-loading={modesLoading ? 'true' : 'false'}
        aria-label={`Mode: ${activeOption.label}. Switch between Create, Edit, and Reverse Engineering`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => (menuOpen ? closeMenu(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        title="Select Composer mode: Create, Edit, or Reverse Engineering"
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-colors focus:outline-none focus:ring-1 focus:ring-[var(--cc-border-strong)] shrink-0 ${
          triggerAvailable
            ? 'border-[var(--cc-accent)] bg-[var(--cc-accent)]/15 text-[var(--cc-text)] font-medium'
            : 'border-[var(--cc-border)] text-[var(--cc-muted)] hover:bg-[var(--cc-sidebar)]'
        } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
      >
        <ModeIcon mode={activeOption.id} highlighted={triggerAvailable} size={13} />
        <span className="text-[12px] font-medium whitespace-nowrap">{activeOption.label}</span>
        {!triggerAvailable && !modesLoading && (
          <Lock size={10} strokeWidth={2} className="opacity-70 shrink-0" />
        )}
        <ChevronDown size={11} strokeWidth={1.75} className="opacity-65 shrink-0" />
      </button>

      <ComposerPortal
        isOpen={menuOpen}
        onClose={() => closeMenu(false)}
        triggerRef={triggerRef}
        align="left"
        panelWidth={304}
        isBottomSheetOnMobile={true}
        ariaLabel="Select Composer mode"
        onKeyDown={handleMenuKeyDown}
        className="w-full sm:w-[304px] py-1.5 rounded-xl text-[12px] bg-[var(--cc-card)] border border-[var(--cc-border-strong)] shadow-xl overflow-hidden"
      >
        <div role="menu" aria-label="Composer modes" className="px-1">
          <div className="px-2.5 pt-1 pb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--cc-muted)]">
            Workspace mode
          </div>
          {options.map((opt, idx) => {
            const active = activeOption.id === opt.id;
            const focused = focusedIdx === idx && opt.available;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                data-testid={`composer-mode-option-${opt.id}`}
                aria-checked={active}
                aria-disabled={!opt.available}
                disabled={!opt.available}
                title={!opt.available ? opt.unavailableReason || opt.unavailableBadge : opt.description}
                onMouseEnter={() => {
                  if (opt.available) setFocusedIdx(idx);
                }}
                onClick={() => handleSelectOption(opt, false)}
                className={`w-full flex items-start justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                  !opt.available
                    ? 'opacity-55 cursor-not-allowed text-[var(--cc-muted)]'
                    : focused
                      ? 'bg-[var(--cc-sidebar)] text-[var(--cc-text)]'
                      : 'hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5 text-[var(--cc-text)] shrink-0">
                    <ModeIcon mode={opt.id} highlighted={opt.available} size={14} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12.5px] font-medium text-[var(--cc-text)] whitespace-nowrap">
                        {opt.label}
                      </span>
                      {!opt.available && opt.unavailableBadge && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium border border-[var(--cc-border)] bg-[var(--cc-sidebar)] text-[var(--cc-muted)] whitespace-nowrap">
                          <Lock size={9} strokeWidth={2} />
                          {opt.unavailableBadge}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--cc-muted)] leading-snug">{opt.description}</div>
                  </div>
                </div>
                {active && opt.available && (
                  <Check
                    size={14}
                    strokeWidth={2}
                    style={{ color: 'var(--cc-accent)' }}
                    className="shrink-0 mt-1"
                  />
                )}
              </button>
            );
          })}
        </div>
      </ComposerPortal>
    </>
  );
};
