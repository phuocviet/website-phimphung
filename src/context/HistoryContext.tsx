import { createContext, useContext, useState, useCallback, useMemo, type ReactNode } from 'react';
import type { WatchHistoryItem } from '../types/movie';
import { getCookie, setCookie, deleteCookie } from '../utils/cookies';

export type HistoryConsentStatus = 'pending' | 'granted' | 'denied';

const CONSENT_COOKIE = 'phem_history_consent';
const HISTORY_COOKIE = 'phem_history';
const MAX_HISTORY_ITEMS = 12;
const COOKIE_DAYS = 180;

// Compact keys keep JSON smaller inside the 4KB browser cookie limit
interface CompactHistoryEntry {
  s: string; // slug
  n: string; // name
  on: string; // original_name
  p: string; // poster_url
  t: string; // thumb_url
  es: string; // episodeSlug
  en: string; // episodeName
  w: number; // watchedAt
}

function readConsentFromCookie(): HistoryConsentStatus {
  const value = getCookie(CONSENT_COOKIE);
  if (value === 'granted' || value === 'denied') return value;
  return 'pending';
}

function toCompact(item: WatchHistoryItem): CompactHistoryEntry {
  return {
    s: item.slug,
    n: item.name,
    on: item.original_name || '',
    p: item.poster_url || '',
    t: item.thumb_url || '',
    es: item.episodeSlug,
    en: item.episodeName,
    w: item.watchedAt,
  };
}

function fromCompact(entry: CompactHistoryEntry): WatchHistoryItem {
  return {
    slug: entry.s,
    name: entry.n,
    original_name: entry.on,
    poster_url: entry.p,
    thumb_url: entry.t,
    episodeSlug: entry.es,
    episodeName: entry.en,
    watchedAt: entry.w,
  };
}

function readHistoryFromCookie(): WatchHistoryItem[] {
  const raw = getCookie(HISTORY_COOKIE);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as CompactHistoryEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map(fromCompact).filter((i) => Boolean(i.slug && i.name));
  } catch {
    return [];
  }
}

function writeHistoryToCookie(items: WatchHistoryItem[]): void {
  const list = items.slice(0, MAX_HISTORY_ITEMS).map(toCompact);
  // Trim oldest items if serialized cookie approaches the 4KB limit
  while (list.length > 0) {
    const ok = setCookie(HISTORY_COOKIE, JSON.stringify(list), COOKIE_DAYS);
    if (ok) return;
    list.pop();
  }
  deleteCookie(HISTORY_COOKIE);
}

interface HistoryContextValue {
  consent: HistoryConsentStatus;
  history: WatchHistoryItem[];
  grantConsent: () => void;
  denyConsent: () => void;
  saveWatchHistory: (item: Omit<WatchHistoryItem, 'watchedAt'>) => void;
  removeFromHistory: (slug: string) => void;
  clearHistory: () => void;
}

const HistoryContext = createContext<HistoryContextValue | null>(null);

export function HistoryProvider({ children }: { children: ReactNode }) {
  const [consent, setConsent] = useState<HistoryConsentStatus>(() => readConsentFromCookie());
  const [history, setHistory] = useState<WatchHistoryItem[]>(() => {
    const initialConsent = readConsentFromCookie();
    if (initialConsent !== 'granted') return [];
    return readHistoryFromCookie();
  });

  const grantConsent = useCallback(() => {
    setCookie(CONSENT_COOKIE, 'granted', COOKIE_DAYS);
    setConsent('granted');
    const existing = readHistoryFromCookie();
    setHistory(existing);
  }, []);

  const denyConsent = useCallback(() => {
    setCookie(CONSENT_COOKIE, 'denied', COOKIE_DAYS);
    deleteCookie(HISTORY_COOKIE);
    setConsent('denied');
    setHistory([]);
  }, []);

  const saveWatchHistory = useCallback(
    (item: Omit<WatchHistoryItem, 'watchedAt'>) => {
      if (consent !== 'granted') return;
      setHistory((prev) => {
        const filtered = prev.filter((i) => i.slug !== item.slug);
        const newEntry: WatchHistoryItem = {
          ...item,
          watchedAt: Date.now(),
        };
        const next = [newEntry, ...filtered].slice(0, MAX_HISTORY_ITEMS);
        writeHistoryToCookie(next);
        return next;
      });
    },
    [consent],
  );

  const removeFromHistory = useCallback(
    (slug: string) => {
      setHistory((prev) => {
        const next = prev.filter((item) => item.slug !== slug);
        if (consent === 'granted') {
          writeHistoryToCookie(next);
        }
        return next;
      });
    },
    [consent],
  );

  const clearHistory = useCallback(() => {
    deleteCookie(HISTORY_COOKIE);
    setHistory([]);
  }, []);

  const value = useMemo<HistoryContextValue>(
    () => ({
      consent,
      history,
      grantConsent,
      denyConsent,
      saveWatchHistory,
      removeFromHistory,
      clearHistory,
    }),
    [consent, history, grantConsent, denyConsent, saveWatchHistory, removeFromHistory, clearHistory],
  );

  return <HistoryContext.Provider value={value}>{children}</HistoryContext.Provider>;
}

export function useHistoryContext(): HistoryContextValue {
  const ctx = useContext(HistoryContext);
  if (!ctx) {
    throw new Error('useHistory must be used within a HistoryProvider');
  }
  return ctx;
}
