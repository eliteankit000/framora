import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, IconButton, Skeleton, cx } from './ui';
import { Icon } from './Icons';
import { useApi } from '../lib/hooks';

type AnimationStyle = {
  id: string;
  name: string;
  category: string;
  description: string;
  ratios: string[];
  example_status: string;
  hasExamplePreview: boolean;
  hasThumbnail: boolean;
};

type PanelPosition = { left: number; bottom: number; width: number; maxHeight: number };

type Props = {
  selectedStyleId: string;
  onSelect: (styleId: string) => void | Promise<void>;
};

export function AnimationStylePicker({ selectedStyleId, onSelect }: Props) {
  const styles = useApi<{ styles: AnimationStyle[] }>('/api/animation-styles');
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [closing, setClosing] = useState(false);
  const [query, setQuery] = useState('');
  const [selectionError, setSelectionError] = useState('');
  const [savingStyleId, setSavingStyleId] = useState('');
  const [previewId, setPreviewId] = useState('');
  const [unavailablePreviews, setUnavailablePreviews] = useState<string[]>([]);
  const [unavailableThumbnails, setUnavailableThumbnails] = useState<string[]>([]);
  const [position, setPosition] = useState<PanelPosition | null>(null);
  const [reducedMotion, setReducedMotion] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  const selectedStyle = styles.data?.styles.find((style) => style.id === selectedStyleId);
  const filteredStyles = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return styles.data?.styles ?? [];
    return (styles.data?.styles ?? []).filter((style) => `${style.name} ${style.description} ${style.category}`.toLowerCase().includes(normalized));
  }, [styles.data, query]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => () => { if (closeTimer.current !== undefined) window.clearTimeout(closeTimer.current); }, []);

  useEffect(() => {
    if (!styles.loading && !styles.error && styles.data && selectedStyleId && !selectedStyle) onSelect('');
  }, [styles.loading, styles.error, styles.data, selectedStyle, selectedStyleId, onSelect]);

  useEffect(() => {
    if (!mounted) return;
    const onResize = () => setPosition(measurePanel());
    const onOutsidePointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) closePicker();
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        closePicker(true);
      }
    };
    document.addEventListener('pointerdown', onOutsidePointer);
    document.addEventListener('keydown', onEscape);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onOutsidePointer);
      document.removeEventListener('keydown', onEscape);
      window.removeEventListener('resize', onResize);
    };
    // The listeners intentionally use the latest open value when they are installed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, open]);

  function measurePanel(): PanelPosition {
    const anchor = rootRef.current?.closest<HTMLElement>('[data-animation-style-anchor]') ?? rootRef.current;
    const rect = anchor?.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.max(0, Math.min(640, viewportWidth - 32));
    const anchorTop = rect?.top ?? viewportHeight - 120;
    const left = Math.max(16, Math.min(rect?.left ?? 16, viewportWidth - width - 16));
    const maxHeight = Math.max(140, Math.min(560, viewportHeight * 0.72, anchorTop - 28));
    const bottom = anchorTop > maxHeight + 28 ? viewportHeight - anchorTop + 12 : viewportHeight - 16 - maxHeight;
    return { left, bottom, width, maxHeight };
  }

  function openPicker() {
    if (closeTimer.current !== undefined) window.clearTimeout(closeTimer.current);
    setClosing(false);
    setMounted(true);
    setOpen(true);
    setPosition(measurePanel());
    window.requestAnimationFrame(() => searchRef.current?.focus());
  }

  function closePicker(restoreFocus = false) {
    if (!mounted || closing) return;
    setOpen(false);
    setClosing(true);
    setPreviewId('');
    if (restoreFocus) rootRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    closeTimer.current = window.setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, 140);
  }

  function togglePicker() {
    if (open) closePicker();
    else openPicker();
  }

  function handlePanelKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const options = Array.from(panelRef.current?.querySelectorAll<HTMLButtonElement>('[data-style-option]') ?? []);
    if (!options.length) return;
    event.preventDefault();
    const current = options.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
      : event.key === 'ArrowDown' ? (current + 1 + options.length) % options.length
        : current < 0 ? options.length - 1 : (current - 1 + options.length) % options.length;
    options[next].focus();
  }

  function chooseStyle(styleId: string) {
    setSelectionError('');
    setSavingStyleId(styleId);
    void Promise.resolve(onSelect(styleId)).then(() => {
      setPreviewId('');
      closePicker();
    }).catch((error: unknown) => {
      const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' ? error.message : null;
      setSelectionError(message ?? 'Could not save this style selection. Try again.');
    }).finally(() => setSavingStyleId(''));
  }

  function markPreviewUnavailable(styleId: string) {
    setUnavailablePreviews((current) => current.includes(styleId) ? current : [...current, styleId]);
    setPreviewId('');
  }

  return (
    <div ref={rootRef} className="contents">
      <div className="flex min-w-0 items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant={selectedStyleId ? 'accent-ghost' : 'secondary'}
          aria-label="Choose animation style"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-pressed={Boolean(selectedStyleId)}
          title="Choose animation style"
          icon={<Icon.film size={15} />}
          className="!h-8 !w-8 !px-0"
          onClick={togglePicker}
        />
        {selectedStyle && (
          <span className="inline-flex max-w-[150px] items-center gap-1 rounded-full border border-accent/20 bg-accentsoft px-2 py-1 text-[10.5px] font-medium text-accent" title={`Selected style: ${selectedStyle.name}`}>
            <Icon.check size={11} />
            <span className="truncate">{selectedStyle.name}</span>
          </span>
        )}
      </div>

      {mounted && position && (
        <div
          ref={panelRef}
          role="dialog"
          aria-labelledby="animation-style-picker-title"
          aria-modal="false"
          aria-hidden={!open}
          inert={!open || closing ? true : undefined}
          onKeyDown={handlePanelKeyDown}
          className={cx('style-picker-panel fixed z-[70] flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-xl', closing && 'style-picker-panel-closing', !open && 'pointer-events-none')}
          style={{ left: position.left, bottom: position.bottom, width: position.width, maxHeight: position.maxHeight }}
        >
          <div className="shrink-0 border-b border-line px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="animation-style-picker-title" className="text-[14px] font-semibold">Choose animation style</h2>
                <p className="mt-0.5 text-[11.5px] text-muted">Select the visual style for your next video.</p>
                <p className="mt-1 flex items-center gap-1 text-[10.5px] text-muted" aria-live="polite">
                  <Icon.check size={11} className={selectedStyle ? 'text-accent' : 'text-muted'} />
                  {selectedStyle ? `Selected: ${selectedStyle.name}` : 'No style selected'}
                </p>
              </div>
              <IconButton label="Close animation style selector" onClick={() => closePicker(true)} className="-mr-1 -mt-1"><Icon.x size={15} /></IconButton>
            </div>
            <label className="relative mt-2 block">
              <span className="sr-only">Search animation styles</span>
              <Icon.search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
              <input ref={searchRef} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search styles…" className="h-8 w-full rounded-lg border border-line bg-bg pl-8 pr-3 text-[12px] outline-none transition focus:border-accent/50 focus:ring-2 focus:ring-accent/10" />
            </label>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3 scroll-thin">
            {selectionError && <p role="alert" className="mb-3 rounded-lg border border-danger/20 bg-dangersoft px-3 py-2 text-[11px] text-danger-ink">{selectionError}</p>}
            {styles.loading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Loading animation styles">
                {Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-[270px] rounded-xl" />)}
              </div>
            ) : styles.error ? (
              <div role="alert" className="rounded-xl border border-danger/20 bg-dangersoft p-4 text-center">
                <p className="text-[12px] font-medium text-danger-ink">Couldn’t load animation styles</p>
                <p className="mt-1 text-[11px] text-danger-ink">{styles.error}</p>
                <Button size="sm" className="mt-3" icon={<Icon.refresh size={12} />} onClick={() => { void styles.reload(); }}>Retry</Button>
              </div>
            ) : !styles.data?.styles.length ? (
              <div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-line px-4 text-center">
                <Icon.film size={20} className="text-muted" />
                <p className="mt-2 text-[12px] font-medium">No verified styles available yet</p>
                <p className="mt-1 max-w-sm text-[11px] leading-4 text-muted">Styles appear here after an administrator publishes them with isolated verification evidence.</p>
              </div>
            ) : !filteredStyles.length ? (
              <div className="flex min-h-32 flex-col items-center justify-center text-center">
                <Icon.search size={17} className="text-muted" />
                <p className="mt-2 text-[12px] font-medium">No styles found</p>
                <p className="mt-1 text-[11px] text-muted">Try a different name or category.</p>
              </div>
            ) : (
              <div role="radiogroup" aria-label="Available animation styles" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {filteredStyles.map((style) => {
                  const selected = style.id === selectedStyleId;
                  const canPreview = style.example_status === 'uploaded' && style.hasExamplePreview && !unavailablePreviews.includes(style.id);
                  const previewing = previewId === style.id;
                  return (
                    <article key={style.id} className={cx('min-w-0 rounded-xl border p-2 transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:shadow-md', selected ? 'border-accent bg-accentsoft/40 shadow-sm' : 'border-line bg-bg/60')}>
                      <div className="relative mx-auto aspect-[9/16] w-[108px] overflow-hidden rounded-lg bg-subtle">
                        {canPreview ? (
                          <>
                            {!previewing && style.hasThumbnail && !unavailableThumbnails.includes(style.id) && <img src={`/api/animation-styles/${style.id}/thumbnail`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" onError={() => setUnavailableThumbnails((current) => current.includes(style.id) ? current : [...current, style.id])} />}
                            {previewing && <video key={style.id} src={`/api/animation-styles/${style.id}/example`} poster={style.hasThumbnail && !unavailableThumbnails.includes(style.id) ? `/api/animation-styles/${style.id}/thumbnail` : undefined} muted loop playsInline preload="none" autoPlay={!reducedMotion} controls={reducedMotion} onError={() => markPreviewUnavailable(style.id)} className="absolute inset-0 h-full w-full object-cover" />}
                            {(!style.hasThumbnail || unavailableThumbnails.includes(style.id)) && !previewing && <div className="absolute inset-0 grid place-items-center text-muted"><Icon.film size={22} /></div>}
                            <button type="button" aria-label={previewing ? `Stop ${style.name} preview` : `Play ${style.name} preview`} aria-pressed={previewing} onClick={() => setPreviewId(previewing ? '' : style.id)} className={cx('grid place-items-center text-white transition-colors focus-visible:ring-2 focus-visible:ring-white/80', previewing ? 'absolute right-1.5 top-1.5 h-7 w-7 rounded-full bg-black/50 hover:bg-black/70' : 'absolute inset-0 bg-black/10 hover:bg-black/20')}>
                              <span className={cx('grid place-items-center shadow-sm', previewing ? '' : 'h-8 w-8 rounded-full border border-white/50 bg-black/40')}>{previewing ? <Icon.pause size={12} /> : <Icon.play size={14} />}</span>
                            </button>
                          </>
                        ) : (
                          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-hover to-subtle px-2 text-center text-muted">
                            <Icon.film size={22} />
                            <span className="text-[9.5px] leading-3">Preview unavailable</span>
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        data-style-option
                        disabled={Boolean(savingStyleId)}
                        onClick={() => chooseStyle(style.id)}
                        className="mt-2 flex w-full items-start gap-1.5 rounded-md p-1 text-left outline-none transition-colors hover:bg-hover focus-visible:ring-2 focus-visible:ring-accent/60"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[11.5px] font-semibold text-ink">{style.name}</span>
                          <span className="mt-0.5 block truncate text-[9.5px] text-muted">{style.category}</span>
                          <span className="mt-1 line-clamp-2 block min-h-7 text-[10px] leading-3.5 text-muted">{style.description || 'No description provided.'}</span>
                        </span>
                        <span className={cx('mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border', selected ? 'border-accent bg-accent text-white' : 'border-line bg-surface text-transparent')} aria-hidden="true"><Icon.check size={10} /></span>
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
          <div className="shrink-0 border-t border-line px-4 py-2 text-[10px] text-muted">Only published styles with isolated verification are available.</div>
        </div>
      )}
    </div>
  );
}
