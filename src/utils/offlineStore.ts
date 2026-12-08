import type { QuranVerse } from './quranParser';
import type { AppSettings, BayanItem, NoteItem, ReciterConfig, VerseMarkers } from '../types';

const DB_NAME = 'quran_kareem_offline_v1';
const STORE_NAME = 'datasets';

export interface OfflineQuranPayload {
  verses: QuranVerse[];
  copyrightNotice: string[];
  tanzilUrl: string;
  downloadedAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveOfflineQuran(payload: OfflineQuranPayload): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(payload, 'quran');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadOfflineQuran(): Promise<OfflineQuranPayload | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get('quran');
      req.onsuccess = () => resolve((req.result as OfflineQuranPayload) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearOfflineQuran(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete('quran');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

const KEYS = {
  SETTINGS: 'qk_settings_v1',
  MARKERS: 'qk_markers_v1',
  NOTES: 'qk_notes_v1',
  BAYAN: 'qk_bayan_v1',
  RECITERS: 'qk_reciters_v1',
};

export const DEFAULT_RECITERS: ReciterConfig[] = [
  {
    id: 'islam_sobhi',
    name: 'إسلام صبحي',
    isDefault: true,
    surahAudioUrlTemplate: 'https://way2quran.com/ar/reciters/islam-sobhi',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  fontSize: 28,
  fontColor: '#1A292B',
  darkMode: false,
  offlineEnabled: false,
  highlightWaqf: true,
  selectedReciterId: 'islam_sobhi',
};

export const DEFAULT_MARKERS: VerseMarkers = {
  memorized: [],
  review: [],
  favorite: [],
};

export function loadLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveLocalJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...loadLocalJson<Partial<AppSettings>>(KEYS.SETTINGS, {}) };
}

export function saveSettings(settings: AppSettings): void {
  saveLocalJson(KEYS.SETTINGS, settings);
}

export function loadMarkers(): VerseMarkers {
  return { ...DEFAULT_MARKERS, ...loadLocalJson<Partial<VerseMarkers>>(KEYS.MARKERS, {}) };
}

export function saveMarkers(markers: VerseMarkers): void {
  saveLocalJson(KEYS.MARKERS, markers);
}

export function loadLocalNotes(): NoteItem[] {
  return loadLocalJson<NoteItem[]>(KEYS.NOTES, []);
}

export function saveLocalNotes(notes: NoteItem[]): void {
  saveLocalJson(KEYS.NOTES, notes);
}

export function loadLocalBayan(): BayanItem[] {
  return loadLocalJson<BayanItem[]>(KEYS.BAYAN, []);
}

export function saveLocalBayan(items: BayanItem[]): void {
  saveLocalJson(KEYS.BAYAN, items);
}

export function loadReciters(): ReciterConfig[] {
  const stored = loadLocalJson<ReciterConfig[]>(KEYS.RECITERS, []);
  if (!stored || stored.length === 0) return DEFAULT_RECITERS;
  const hasIslamSobhi = stored.some((r) => r.id === 'islam_sobhi');
  return hasIslamSobhi ? stored : [...DEFAULT_RECITERS, ...stored];
}

export function saveReciters(reciters: ReciterConfig[]): void {
  saveLocalJson(KEYS.RECITERS, reciters);
}
