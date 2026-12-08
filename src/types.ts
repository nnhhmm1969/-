export type SectionId = 'home' | 'quran' | 'bayan' | 'notes' | 'ai' | 'search';

export type SelectionScope = 'letter' | 'word' | 'ayah' | 'surah' | 'juz';

export interface TextLocationRef {
  scope: SelectionScope;
  surah: number;
  ayah?: number;
  juz?: number;
  wordIndex?: number;
  wordText?: string;
  letterIndex?: number;
  letterText?: string;
  excerpt?: string;
}

export interface BayanItem {
  id: string;
  title: string;
  text: string;
  sourceUrl: string;
  location: TextLocationRef;
  createdAt: string;
  updatedAt: string;
}

export interface NoteItem {
  id: string;
  kind: 'note' | 'recording' | 'reminder';
  title?: string;
  text: string;
  audioDataUrl?: string;
  audioDurationSec?: number;
  reminderAt?: string; // ISO string for datetime-local
  notifyBrowser?: boolean;
  notifySound?: boolean;
  reminderFired?: boolean;
  location: TextLocationRef;
  createdAt: string;
  updatedAt: string;
}

export interface VerseMarkers {
  memorized: string[]; // "surah:ayah"
  review: string[];    // "surah:ayah"
  favorite: string[];  // "surah:ayah"
}

export interface ReciterConfig {
  id: string;
  name: string;
  isDefault?: boolean;
  // Optional ayah-level URL template using {surah3} and {ayah3}, e.g. https://everyayah.com/data/.../{surah3}{ayah3}.mp3
  audioUrlTemplate?: string;
  surahAudioUrlTemplate?: string;
}

export interface AppSettings {
  fontSize: number;
  fontColor: string;
  darkMode: boolean;
  offlineEnabled: boolean;
  offlineDownloadedAt?: string;
  highlightWaqf: boolean;
  selectedReciterId: string;
}

export interface PdfPageRecord {
  pageNumber: number;
  text: string;
  normalizedText: string;
}

export interface BayanPdfSummary {
  id: string;
  title: string;
  fileName: string;
  totalPages: number;
  uploadedAt: string;
  isFixedBase?: boolean;
  year?: number;
  statementCount?: number;
}

export interface BayanPdfDocument extends BayanPdfSummary {
  pages: PdfPageRecord[];
}

export interface MatchedBayanQuote {
  id: string;
  rank: number;
  sourceType: 'pdf' | 'manual' | 'forum';
  pdfId?: string;
  threadId?: string;
  title: string;
  pageNumber?: number;
  quoteText: string;
  snippet: string;
  relevanceScore: number;
  sourceUrl?: string;
}

export interface ForumBayanPost {
  threadId: string;
  title: string;
  url: string;
  text: string;
  normalizedText: string;
  fetchedAt: string;
}

export interface BayanForumConfig {
  forumUrl: string;
  forumTitle: string;
  forumEnabled: boolean;
  lastSyncedAt?: string;
  cachedPostCount?: number;
}

export interface PdfCitationRef {
  pdfId: string;
  title: string;
  pageNumber: number;
  excerpt: string;
}

export interface ForumCitationRef {
  threadId: string;
  title: string;
  url: string;
  excerpt: string;
}
