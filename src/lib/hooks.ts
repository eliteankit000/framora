import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

export function useApi<T>(url: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(Boolean(url));
  const [error, setError] = useState<string | null>(null);
  const urlRef = useRef(url);
  urlRef.current = url;

  const load = useCallback(async (silent = false) => {
    if (!urlRef.current) { setLoading(false); return; }
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await api.get<T>(urlRef.current);
      setData(res);
    } catch (err: any) {
      setError(err?.message ?? 'Could not load data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, deps);

  return { data, loading, error, reload: load, setData };
}

/** Polls while `active` is true. */
export function usePoll(fn: () => void | Promise<void>, active: boolean, intervalMs = 1600) {
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => { void fn(); }, intervalMs);
    return () => clearInterval(id);
  }, [active, fn, intervalMs]);
}

export function useDebounced<T>(value: T, delay = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return v;
}

export function useCopy() {
  const [copied, setCopied] = useState(false);
  return {
    copied,
    copy: async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
        return true;
      } catch {
        return false;
      }
    },
  };
}

/** Autosave with visible state, used by the script editor and profile editor. */
export function useAutosave<T>(value: T, save: (v: T) => Promise<void>, delay = 1200) {
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const first = useRef(true);
  const lastSaved = useRef<string>(JSON.stringify(value));
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const serialized = JSON.stringify(value);
    if (serialized === lastSaved.current) return;
    setState('saving');
    const id = setTimeout(async () => {
      try {
        await save(value);
        lastSaved.current = serialized;
        setState('saved');
      } catch {
        setState('error');
      }
    }, delay);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, delay]);
  return state;
}
