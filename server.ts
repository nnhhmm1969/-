import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import {
  decodeQuranFileBytes,
  parseAndValidateQuranText,
  QuranImportResult,
  QuranVerse,
  TANZIL_DOWNLOAD_URL,
  TANZIL_URL,
} from './src/utils/quranParser';
import { SURAH_METADATA } from './src/data/mushafMetadata';
import { verifyRecommendedReferences } from './src/utils/searchEngine';
import { parseVerseQueryReference, stripDiacriticsForSearch } from './src/utils/arabicText';
import {
  extractSearchKeywords,
  findQuotesForVerse,
  getVerseIdsWithBayanInSurah,
  normalizeArabicLoose,
  retrieveRelevantForumPostsForQuery,
  retrieveRelevantPdfPagesForQuery,
} from './src/utils/bayanMatcher';
import {
  extractBayanVolumeMetadata,
  extractCleanPageTextFromOps,
} from './src/utils/pdfArabicFixer';
import {
  FIXED_ENCYCLOPEDIA_TITLE,
  FIXED_ENCYCLOPEDIA_URL,
  hydrateMatchingForumPostsOnDemand,
  syncLiveForumEncyclopedia,
  validateAllowedForumFetchUrl,
} from './src/utils/forumFetcher';
import type {
  BayanForumConfig,
  BayanItem,
  BayanPdfDocument,
  BayanPdfSummary,
  ForumBayanPost,
  ForumCitationRef,
  NoteItem,
  PdfCitationRef,
  PdfPageRecord,
} from './src/types';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const PRIMARY_QURAN_FILE = path.join(DATA_DIR, 'quran-active.txt');
const BAYAN_FILE = path.join(DATA_DIR, 'bayan.json');
const BAYAN_PDFS_FILE = path.join(DATA_DIR, 'bayan-pdfs.json');
const BAYAN_PDFS_DIR = path.join(DATA_DIR, 'bayan-pdfs');
const BAYAN_INDEX_DIR = path.join(DATA_DIR, 'bayan-index');
const BAYAN_CONFIG_FILE = path.join(DATA_DIR, 'bayan-config.json');
const BAYAN_FORUM_CACHE_FILE = path.join(DATA_DIR, 'bayan-forum-cache.json');
const NOTES_FILE = path.join(DATA_DIR, 'notes.json');

const CANDIDATE_QURAN_PATHS = [
  path.join(process.cwd(), 'data', 'quran-active.txt'),
  path.join(process.cwd(), 'public', 'data', 'quran-active.txt'),
  path.join(process.cwd(), 'data', 'quran-text.txt'),
];

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(BAYAN_PDFS_DIR)) {
    fs.mkdirSync(BAYAN_PDFS_DIR, { recursive: true });
  }
  if (!fs.existsSync(BAYAN_INDEX_DIR)) {
    fs.mkdirSync(BAYAN_INDEX_DIR, { recursive: true });
  }
}

function readJsonObject<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) };
  } catch {
    return fallback;
  }
}

function writeJsonObject<T>(filePath: string, data: T) {
  ensureDataDir();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

async function extractPdfPagesFromBuffer(pdfBytes: Uint8Array): Promise<PdfPageRecord[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = pdfjs.getDocument({
    data: pdfBytes,
    useSystemFonts: true,
    verbosity: 0,
  });
  const doc = await loadingTask.promise;
  const pages: PdfPageRecord[] = [];

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum);
    let text = '';

    try {
      const ops = await page.getOperatorList();
      text = extractCleanPageTextFromOps(
        ops as { fnArray: number[]; argsArray: unknown[] },
        pdfjs.OPS as unknown as Record<string, number>
      );
    } catch {
      text = '';
    }

    if (!text.trim()) {
      const content = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';

      for (const item of content.items as Array<{ str?: string; hasEOL?: boolean }>) {
        const str = typeof item.str === 'string' ? item.str : '';
        if (str) {
          currentLine += (currentLine && !currentLine.endsWith(' ') && !str.startsWith(' ') ? ' ' : '') + str;
        }
        if (item.hasEOL) {
          const cleaned = currentLine.replace(/\s+/g, ' ').trim();
          if (cleaned) lines.push(cleaned);
          currentLine = '';
        }
      }
      const lastCleaned = currentLine.replace(/\s+/g, ' ').trim();
      if (lastCleaned) lines.push(lastCleaned);
      text = lines.join('\n').trim();
    }

    page.cleanup();
    pages.push({
      pageNumber: pageNum,
      text,
      normalizedText: normalizeArabicLoose(text),
    });
  }

  return pages;
}

function readJsonArray<T>(filePath: string): T[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonArray<T>(filePath: string, data: T[]) {
  ensureDataDir();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

let cachedQuran: { mtimeMs: number; filePath: string; result: QuranImportResult } | null = null;

function loadProjectQuran(): {
  status: 'valid' | 'invalid' | 'missing';
  sourceFile?: string;
  result?: QuranImportResult;
} {
  for (const candidate of CANDIDATE_QURAN_PATHS) {
    if (fs.existsSync(candidate)) {
      const stat = fs.statSync(candidate);
      if (cachedQuran && cachedQuran.filePath === candidate && cachedQuran.mtimeMs === stat.mtimeMs) {
        return {
          status: cachedQuran.result.status,
          sourceFile: path.relative(process.cwd(), candidate),
          result: cachedQuran.result,
        };
      }
      const raw = fs.readFileSync(candidate, 'utf-8');
      const result = parseAndValidateQuranText(raw);
      cachedQuran = { mtimeMs: stat.mtimeMs, filePath: candidate, result };
      return {
        status: result.status,
        sourceFile: path.relative(process.cwd(), candidate),
        result,
      };
    }
  }
  return { status: 'missing' };
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const pdfDocCache = new Map<string, BayanPdfDocument>();
const surahBayanCache = new Map<number, string[]>();
let forumPostCache: ForumBayanPost[] = [];
let forumLastSyncedAt = '';

function readForumConfig(): BayanForumConfig {
  const raw = readJsonObject<Partial<BayanForumConfig>>(BAYAN_CONFIG_FILE, {});
  const forumUrl =
    typeof raw.forumUrl === 'string' && validateAllowedForumFetchUrl(raw.forumUrl)
      ? raw.forumUrl.trim()
      : FIXED_ENCYCLOPEDIA_URL;
  const forumTitle =
    typeof raw.forumTitle === 'string' && raw.forumTitle.trim()
      ? raw.forumTitle.trim()
      : FIXED_ENCYCLOPEDIA_TITLE;
  const forumEnabled = typeof raw.forumEnabled === 'boolean' ? raw.forumEnabled : true;
  return {
    forumUrl,
    forumTitle,
    forumEnabled,
    lastSyncedAt: raw.lastSyncedAt || forumLastSyncedAt || undefined,
    cachedPostCount: forumPostCache.length,
  };
}

function saveForumCacheToDisk(posts: ForumBayanPost[], syncedAt: string) {
  ensureDataDir();
  forumPostCache = posts;
  forumLastSyncedAt = syncedAt;
  fs.writeFileSync(
    BAYAN_FORUM_CACHE_FILE,
    JSON.stringify({ lastSyncedAt: syncedAt, posts }),
    'utf-8'
  );
  const cfg = readForumConfig();
  writeJsonObject(BAYAN_CONFIG_FILE, {
    ...cfg,
    lastSyncedAt: syncedAt,
    cachedPostCount: posts.length,
  });
  surahBayanCache.clear();
}

async function performLiveForumSync(maxListPages = 3, maxThreadFetches = 16) {
  const cfg = readForumConfig();
  const result = await syncLiveForumEncyclopedia(cfg.forumUrl, forumPostCache, {
    maxListPages,
    maxThreadFetches,
  });
  if (result.reachable) {
    const syncedAt = new Date().toISOString();
    saveForumCacheToDisk(result.posts, syncedAt);
  }
  return result;
}

function toPdfSummary(doc: BayanPdfSummary): BayanPdfSummary {
  return {
    id: doc.id,
    title: doc.title,
    fileName: doc.fileName,
    totalPages: doc.totalPages,
    uploadedAt: doc.uploadedAt,
    isFixedBase: Boolean(doc.isFixedBase),
    year: doc.year,
    statementCount: doc.statementCount,
  };
}

function sortPdfSummaries(list: BayanPdfSummary[]): BayanPdfSummary[] {
  return [...list].sort((a, b) => {
    const aFixed = Boolean(a.isFixedBase);
    const bFixed = Boolean(b.isFixedBase);
    if (aFixed !== bFixed) return aFixed ? -1 : 1;
    if (aFixed && bFixed && a.year && b.year && a.year !== b.year) {
      return a.year - b.year;
    }
    return b.uploadedAt.localeCompare(a.uploadedAt);
  });
}

function saveManifestFromCache() {
  const summaries = sortPdfSummaries(Array.from(pdfDocCache.values()).map(toPdfSummary));
  writeJsonArray(BAYAN_PDFS_FILE, summaries);
  surahBayanCache.clear();
}

function persistSinglePdfDoc(doc: BayanPdfDocument) {
  ensureDataDir();
  const safeId = doc.id.replace(/[^a-zA-Z0-9_-]/g, '');
  fs.writeFileSync(path.join(BAYAN_INDEX_DIR, `${safeId}.json`), JSON.stringify(doc), 'utf-8');
  pdfDocCache.set(doc.id, doc);
  saveManifestFromCache();
}

async function reconcileBayanStoreOnStartup() {
  ensureDataDir();
  const manifestRaw = readJsonArray<BayanPdfDocument | BayanPdfSummary>(BAYAN_PDFS_FILE);
  const manifestMap = new Map<string, BayanPdfSummary>();

  // 1. Migrate legacy inline pages or load summaries from manifest
  for (const entry of manifestRaw) {
    if (!entry || !entry.id) continue;
    const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const indexPath = path.join(BAYAN_INDEX_DIR, `${safeId}.json`);
    if ('pages' in entry && Array.isArray(entry.pages) && entry.pages.length > 0 && !fs.existsSync(indexPath)) {
      const migrated: BayanPdfDocument = { ...entry, isFixedBase: entry.isFixedBase ?? true };
      fs.writeFileSync(indexPath, JSON.stringify(migrated), 'utf-8');
      pdfDocCache.set(migrated.id, migrated);
    }
    manifestMap.set(entry.id, toPdfSummary(entry));
  }

  // 2. Load all existing per-book index JSON files into memory
  if (fs.existsSync(BAYAN_INDEX_DIR)) {
    for (const fname of fs.readdirSync(BAYAN_INDEX_DIR)) {
      if (!fname.endsWith('.json')) continue;
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(BAYAN_INDEX_DIR, fname), 'utf-8')) as BayanPdfDocument;
        if (parsed && parsed.id && Array.isArray(parsed.pages)) {
          const fromManifest = manifestMap.get(parsed.id);
          if (fromManifest) {
            parsed.isFixedBase = fromManifest.isFixedBase;
            parsed.title = fromManifest.title;
            parsed.year = fromManifest.year ?? parsed.year;
            parsed.statementCount = fromManifest.statementCount ?? parsed.statementCount;
          }
          pdfDocCache.set(parsed.id, parsed);
        }
      } catch {
        // Skip malformed index file and allow PDF re-extraction below
      }
    }
  }

  // 3. Reconcile any raw PDFs on disk in data/bayan-pdfs/ missing from index
  let indexedNew = false;
  if (fs.existsSync(BAYAN_PDFS_DIR)) {
    const pdfFiles = fs.readdirSync(BAYAN_PDFS_DIR).filter((f) => f.toLowerCase().endsWith('.pdf')).sort();
    for (const fname of pdfFiles) {
      const id = fname.replace(/\.pdf$/i, '');
      if (pdfDocCache.has(id)) continue;
      try {
        const fullPath = path.join(BAYAN_PDFS_DIR, fname);
        const buffer = new Uint8Array(fs.readFileSync(fullPath));
        const pages = await extractPdfPagesFromBuffer(buffer);
        if (pages.length > 0) {
          const meta = extractBayanVolumeMetadata(pages[0]?.text ?? '', fname);
          const fromManifest = manifestMap.get(id);
          const doc: BayanPdfDocument = {
            id,
            title: fromManifest?.title || meta.title,
            fileName: fromManifest?.fileName || fname,
            totalPages: pages.length,
            uploadedAt: fromManifest?.uploadedAt || new Date().toISOString(),
            isFixedBase: fromManifest?.isFixedBase ?? true,
            year: fromManifest?.year ?? meta.year,
            statementCount: fromManifest?.statementCount ?? meta.statementCount,
            pages,
          };
          fs.writeFileSync(path.join(BAYAN_INDEX_DIR, `${id.replace(/[^a-zA-Z0-9_-]/g, '')}.json`), JSON.stringify(doc), 'utf-8');
          pdfDocCache.set(doc.id, doc);
          indexedNew = true;
        }
      } catch (err) {
        console.error(`Failed startup PDF extraction for ${fname}:`, err);
      }
    }
  }

  if (indexedNew || manifestRaw.some((e) => 'pages' in e) || (pdfDocCache.size > 0 && manifestRaw.length !== pdfDocCache.size)) {
    saveManifestFromCache();
  }

  // 4. Load persisted live forum encyclopedia cache and trigger non-blocking refresh if enabled
  try {
    if (fs.existsSync(BAYAN_FORUM_CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BAYAN_FORUM_CACHE_FILE, 'utf-8')) as {
        lastSyncedAt?: string;
        posts?: ForumBayanPost[];
      };
      if (Array.isArray(parsed.posts)) {
        forumPostCache = parsed.posts;
      }
      if (typeof parsed.lastSyncedAt === 'string') {
        forumLastSyncedAt = parsed.lastSyncedAt;
      }
    }
  } catch {
    forumPostCache = [];
  }

  const initialCfg = readForumConfig();
  if (!fs.existsSync(BAYAN_CONFIG_FILE)) {
    writeJsonObject(BAYAN_CONFIG_FILE, initialCfg);
  }
  if (initialCfg.forumEnabled && forumPostCache.length === 0) {
    void performLiveForumSync(2, 10).catch(() => {});
  }
}

async function startServer() {
  await reconcileBayanStoreOnStartup();
  const app = express();
  app.use(express.json({ limit: '150mb' }));

  // 1. Quran Dataset Endpoint (Strict 114 Surahs + 6236 Ayahs check)
  app.get('/api/quran', (_req, res) => {
    const loaded = loadProjectQuran();
    if (loaded.status === 'missing') {
      return res.json({
        status: 'missing',
        tanzilUrl: TANZIL_URL,
        tanzilDownloadUrl: TANZIL_DOWNLOAD_URL,
        message: 'لم يتم العثور على ملف النص القرآني الكامل داخل المشروع.',
      });
    }
    if (loaded.status === 'invalid' || !loaded.result) {
      return res.json({
        status: 'invalid',
        sourceFile: loaded.sourceFile,
        tanzilUrl: TANZIL_URL,
        tanzilDownloadUrl: TANZIL_DOWNLOAD_URL,
        copyrightNotice: loaded.result?.copyrightNotice ?? [],
        validation: loaded.result?.validation,
        message: 'فشل فحص سلامة ملف النص القرآني.',
      });
    }
    return res.json({
      status: 'valid',
      sourceFile: loaded.sourceFile,
      verses: loaded.result.verses,
      copyrightNotice: loaded.result.copyrightNotice,
      tanzilUrl: TANZIL_URL,
      tanzilDownloadUrl: TANZIL_DOWNLOAD_URL,
      validation: loaded.result.validation,
    });
  });

  // Atomic Full Replacement of Complete Quran Text (immutable per-ayah; replaces whole text only after full validation)
  app.post('/api/quran/import', (req, res) => {
    let rawText = typeof req.body?.rawText === 'string' ? req.body.rawText : '';
    if (!rawText && typeof req.body?.base64Data === 'string') {
      const buf = Buffer.from(req.body.base64Data, 'base64');
      rawText = decodeQuranFileBytes(new Uint8Array(buf));
    }

    if (!rawText.trim()) {
      return res.status(400).json({
        status: 'invalid',
        message: 'الملف المرسل فارغ.',
      });
    }

    const result = parseAndValidateQuranText(rawText);
    if (result.status !== 'valid') {
      return res.status(400).json({
        status: 'invalid',
        tanzilUrl: TANZIL_URL,
        tanzilDownloadUrl: TANZIL_DOWNLOAD_URL,
        copyrightNotice: result.copyrightNotice,
        validation: result.validation,
        message: 'الملف لا يستوفي شروط ١١٤ سورة و٦٢٣٦ آية بمعرّفات فريدة؛ تم الإبقاء على النص الحالي دون تغيير.',
      });
    }

    ensureDataDir();
    const commentLines = result.copyrightNotice.map((c) => `# ${c}`);
    const serialized = [
      ...(commentLines.length > 0 ? commentLines : ['# نص القرآن الكريم الكامل (مستبدل ومعتمد UTF-8)']),
      ...result.verses.map((v) => `${v.surah}|${v.ayah}|${v.text}`),
    ].join('\n');

    fs.writeFileSync(PRIMARY_QURAN_FILE, serialized, 'utf-8');
    cachedQuran = null;

    return res.json({
      status: 'valid',
      sourceFile: path.relative(process.cwd(), PRIMARY_QURAN_FILE),
      verses: result.verses,
      copyrightNotice: result.copyrightNotice,
      tanzilUrl: TANZIL_URL,
      tanzilDownloadUrl: TANZIL_DOWNLOAD_URL,
      validation: result.validation,
    });
  });

  // 2. Owner-Added Bayan CRUD (starts empty, strictly owner-authored)
  app.get('/api/bayan', (_req, res) => {
    const items = readJsonArray<BayanItem>(BAYAN_FILE);
    res.json({ items });
  });

  app.post('/api/bayan', (req, res) => {
    const { title, text, sourceUrl, location } = req.body ?? {};
    if (!title?.trim() || !text?.trim() || !sourceUrl?.trim() || !location?.surah) {
      return res.status(400).json({ error: 'يرجى إدخال العنوان والنص ورابط المصدر الأصلي وتحديد الموضع.' });
    }
    const items = readJsonArray<BayanItem>(BAYAN_FILE);
    const now = new Date().toISOString();
    const newItem: BayanItem = {
      id: `bayan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: String(title).trim(),
      text: String(text).trim(),
      sourceUrl: String(sourceUrl).trim(),
      location,
      createdAt: now,
      updatedAt: now,
    };
    items.unshift(newItem);
    writeJsonArray(BAYAN_FILE, items);
    surahBayanCache.clear();
    res.json({ item: newItem });
  });

  app.put('/api/bayan/:id', (req, res) => {
    const items = readJsonArray<BayanItem>(BAYAN_FILE);
    const idx = items.findIndex((i) => i.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'المادة غير موجودة.' });
    const { title, text, sourceUrl, location } = req.body ?? {};
    items[idx] = {
      ...items[idx],
      title: title ? String(title).trim() : items[idx].title,
      text: text ? String(text).trim() : items[idx].text,
      sourceUrl: sourceUrl ? String(sourceUrl).trim() : items[idx].sourceUrl,
      location: location ?? items[idx].location,
      updatedAt: new Date().toISOString(),
    };
    writeJsonArray(BAYAN_FILE, items);
    surahBayanCache.clear();
    res.json({ item: items[idx] });
  });

  app.delete('/api/bayan/:id', (req, res) => {
    const items = readJsonArray<BayanItem>(BAYAN_FILE);
    const next = items.filter((i) => i.id !== req.params.id);
    writeJsonArray(BAYAN_FILE, next);
    surahBayanCache.clear();
    res.json({ ok: true });
  });

  // 2b. Bayan PDF Sources, Fixed Base & Paginated Indexing
  app.get('/api/bayan/pdfs', (_req, res) => {
    const pdfs = sortPdfSummaries(Array.from(pdfDocCache.values()).map(toPdfSummary));
    const fixedCount = pdfs.filter((p) => p.isFixedBase).length;
    const addedCount = pdfs.length - fixedCount;
    const totalPages = pdfs.reduce((acc, p) => acc + p.totalPages, 0);
    res.json({ pdfs, fixedCount, addedCount, totalPages });
  });

  app.get('/api/bayan/pdfs/:id/pages', (req, res) => {
    const doc = pdfDocCache.get(req.params.id);
    if (!doc) {
      return res.status(404).json({ error: 'الملف غير موجود في الفهرس.' });
    }
    const requestedPage = Math.max(1, Math.min(doc.totalPages, Number(req.query.page) || 1));
    const page = doc.pages.find((p) => p.pageNumber === requestedPage) ?? doc.pages[0] ?? null;

    const queryText = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    let matchingPages: number[] | null = null;
    if (queryText) {
      const norm = normalizeArabicLoose(queryText);
      if (norm) {
        matchingPages = doc.pages
          .filter((p) => (p.normalizedText || normalizeArabicLoose(p.text)).includes(norm))
          .map((p) => p.pageNumber);
      }
    }

    res.json({
      pdf: toPdfSummary(doc),
      pageNumber: requestedPage,
      totalPages: doc.totalPages,
      page: page ? { pageNumber: page.pageNumber, text: page.text } : null,
      matchingPages,
    });
  });

  app.post('/api/bayan/pdfs', async (req, res) => {
    try {
      const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : 'document.pdf';
      const customTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
      const isFixedBase = Boolean(req.body?.isFixedBase);

      if (!base64Data) {
        return res.status(400).json({ error: 'لم يتم استلام بيانات ملف PDF.' });
      }

      const rawBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const buffer = Buffer.from(rawBase64, 'base64');
      if (buffer.length < 16) {
        return res.status(400).json({ error: 'ملف PDF تالف أو فارغ.' });
      }

      const pages = await extractPdfPagesFromBuffer(new Uint8Array(buffer));
      if (pages.length === 0) {
        return res.status(400).json({ error: 'تعذّر قراءة صفحات من ملف PDF المرفق.' });
      }

      const meta = extractBayanVolumeMetadata(pages[0]?.text ?? '', fileName);
      const id = `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      ensureDataDir();
      fs.writeFileSync(path.join(BAYAN_PDFS_DIR, `${id}.pdf`), buffer);

      const newDoc: BayanPdfDocument = {
        id,
        title: customTitle || meta.title,
        fileName,
        totalPages: pages.length,
        uploadedAt: new Date().toISOString(),
        isFixedBase,
        year: meta.year,
        statementCount: meta.statementCount,
        pages,
      };

      persistSinglePdfDoc(newDoc);
      res.json({ pdf: toPdfSummary(newDoc) });
    } catch (err) {
      console.error('PDF parse/upload error:', err);
      res.status(500).json({ error: 'تعذّر قراءة ملف PDF وفهرسته. تأكد من صلاحية الملف.' });
    }
  });

  app.patch('/api/bayan/pdfs/:id/fixed', (req, res) => {
    const doc = pdfDocCache.get(req.params.id);
    if (!doc) {
      return res.status(404).json({ error: 'الملف غير موجود.' });
    }
    doc.isFixedBase = Boolean(req.body?.isFixedBase);
    persistSinglePdfDoc(doc);
    res.json({ pdf: toPdfSummary(doc) });
  });

  app.delete('/api/bayan/pdfs/:id', (req, res) => {
    const doc = pdfDocCache.get(req.params.id);
    if (doc?.isFixedBase) {
      return res.status(403).json({
        error: 'هذا الملف مثبّت ضمن القاعدة الثابتة المعتمدة ولا يمكن حذفه مباشرة.',
      });
    }
    pdfDocCache.delete(req.params.id);
    saveManifestFromCache();
    const safeId = req.params.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const pdfPath = path.join(BAYAN_PDFS_DIR, `${safeId}.pdf`);
    const indexPath = path.join(BAYAN_INDEX_DIR, `${safeId}.json`);
    if (fs.existsSync(pdfPath)) fs.unlinkSync(pdfPath);
    if (fs.existsSync(indexPath)) fs.unlinkSync(indexPath);
    res.json({ ok: true });
  });

  // 2c. Bayan Forum Config ("موسوعة البيان" - Fixed URL + Live Toggle)
  app.get('/api/bayan/config', (_req, res) => {
    const config = readForumConfig();
    res.json({
      config,
      latestPosts: forumPostCache.slice(0, 30).map((p) => ({
        threadId: p.threadId,
        title: p.title,
        url: p.url,
        fetchedAt: p.fetchedAt,
        hasBody: Boolean(p.fetchedAt),
      })),
    });
  });

  app.put('/api/bayan/config', async (req, res) => {
    const prev = readForumConfig();
    const rawUrl = typeof req.body?.forumUrl === 'string' ? req.body.forumUrl.trim() : prev.forumUrl;
    const validatedUrl = validateAllowedForumFetchUrl(rawUrl);
    if (!validatedUrl) {
      return res.status(400).json({
        error: 'يُسمح فقط بالربط المباشر مع نطاق موسوعة البيان المعتمد (nasser-alyamani.org).',
      });
    }

    const forumTitle =
      typeof req.body?.forumTitle === 'string' && req.body.forumTitle.trim()
        ? req.body.forumTitle.trim()
        : FIXED_ENCYCLOPEDIA_TITLE;
    const forumEnabled =
      typeof req.body?.forumEnabled === 'boolean' ? req.body.forumEnabled : prev.forumEnabled;

    const next: BayanForumConfig = {
      forumUrl: validatedUrl.toString(),
      forumTitle,
      forumEnabled,
      lastSyncedAt: prev.lastSyncedAt,
      cachedPostCount: forumPostCache.length,
    };
    writeJsonObject(BAYAN_CONFIG_FILE, next);
    surahBayanCache.clear();

    // If toggled ON and cache empty, sync latest posts right away
    if (forumEnabled && forumPostCache.length === 0) {
      await performLiveForumSync(2, 12).catch(() => {});
    }

    const refreshed = readForumConfig();
    res.json({
      config: refreshed,
      latestPosts: forumPostCache.slice(0, 30).map((p) => ({
        threadId: p.threadId,
        title: p.title,
        url: p.url,
        fetchedAt: p.fetchedAt,
        hasBody: Boolean(p.fetchedAt),
      })),
    });
  });

  app.post('/api/bayan/forum/sync', async (_req, res) => {
    const syncRes = await performLiveForumSync(3, 16);
    const config = readForumConfig();
    if (!syncRes.reachable) {
      return res.status(502).json({
        error: 'تعذّر الاتصال بموسوعة البيان حاليًا. يتم الاعتماد على النسخة المخزنة وملفات PDF الأساسية.',
        config,
      });
    }
    res.json({
      config,
      fetchedNewCount: syncRes.fetchedNewCount,
      discoveredThreadCount: syncRes.discoveredThreadCount,
      latestPosts: forumPostCache.slice(0, 30).map((p) => ({
        threadId: p.threadId,
        title: p.title,
        url: p.url,
        fetchedAt: p.fetchedAt,
        hasBody: Boolean(p.fetchedAt),
      })),
    });
  });

  // 2d. Surah Bayan Indicator & Verse Ranked Quotes Endpoints (Server-backed for 13k+ pages + Optional Live Forum)
  app.get('/api/bayan/surah/:surah', (req, res) => {
    const surah = Number(req.params.surah);
    if (!Number.isInteger(surah) || surah < 1 || surah > 114) {
      return res.json({ verseIds: [] });
    }
    const cached = surahBayanCache.get(surah);
    if (cached) {
      return res.json({ verseIds: cached });
    }

    const loaded = loadProjectQuran();
    if (loaded.status !== 'valid' || !loaded.result) {
      return res.json({ verseIds: [] });
    }
    const surahVerses = loaded.result.verses.filter((v) => v.surah === surah);
    const pdfDocs = Array.from(pdfDocCache.values());
    const manualItems = readJsonArray<BayanItem>(BAYAN_FILE);
    const cfg = readForumConfig();
    const activeForumPosts = cfg.forumEnabled ? forumPostCache : [];
    const ids = Array.from(
      getVerseIdsWithBayanInSurah(surahVerses, pdfDocs, manualItems, activeForumPosts)
    );
    surahBayanCache.set(surah, ids);
    res.json({ verseIds: ids });
  });

  app.get('/api/bayan/verse/:surah/:ayah', (req, res) => {
    const surah = Number(req.params.surah);
    const ayah = Number(req.params.ayah);
    const loaded = loadProjectQuran();
    if (loaded.status !== 'valid' || !loaded.result) {
      return res.json({ quotes: [], forumEnabled: readForumConfig().forumEnabled });
    }
    const verse = loaded.result.verses.find((v) => v.surah === surah && v.ayah === ayah);
    if (!verse) return res.json({ quotes: [], forumEnabled: readForumConfig().forumEnabled });

    const pdfDocs = Array.from(pdfDocCache.values());
    const manualItems = readJsonArray<BayanItem>(BAYAN_FILE);
    const cfg = readForumConfig();
    const activeForumPosts = cfg.forumEnabled ? forumPostCache : [];
    const quotes = findQuotesForVerse(verse, pdfDocs, manualItems, activeForumPosts);
    res.json({ quotes, forumEnabled: cfg.forumEnabled });
  });

  // 3. Notes, Voice Recordings & Reminders CRUD
  app.get('/api/notes', (_req, res) => {
    const items = readJsonArray<NoteItem>(NOTES_FILE);
    res.json({ items });
  });

  app.post('/api/notes', (req, res) => {
    const item = req.body as NoteItem;
    if (!item || !item.id || !item.location?.surah) {
      return res.status(400).json({ error: 'بيانات الملاحظة غير مكتملة.' });
    }
    const items = readJsonArray<NoteItem>(NOTES_FILE);
    items.unshift(item);
    writeJsonArray(NOTES_FILE, items);
    res.json({ item });
  });

  app.put('/api/notes/:id', (req, res) => {
    const items = readJsonArray<NoteItem>(NOTES_FILE);
    const idx = items.findIndex((n) => n.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'الملاحظة غير موجودة.' });
    items[idx] = { ...items[idx], ...req.body, id: req.params.id, updatedAt: new Date().toISOString() };
    writeJsonArray(NOTES_FILE, items);
    res.json({ item: items[idx] });
  });

  app.delete('/api/notes/:id', (req, res) => {
    const items = readJsonArray<NoteItem>(NOTES_FILE);
    const next = items.filter((n) => n.id !== req.params.id);
    writeJsonArray(NOTES_FILE, next);
    res.json({ ok: true });
  });

  // 4. Smart Semantic Search (Verified against imported Quran file)
  app.post('/api/search/semantic', async (req, res) => {
    try {
      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      if (!query) {
        return res.status(400).json({ error: 'يرجى كتابة موضوع أو عبارة للبحث.' });
      }

      const loaded = loadProjectQuran();
      if (loaded.status !== 'valid' || !loaded.result) {
        return res.status(400).json({
          error: 'لا يمكن إجراء البحث الموضوعي قبل استيراد ملف القرآن العثماني السليم والتحقق منه (١١٤ سورة و٦٢٣٦ آية).',
        });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(500).json({ error: 'مفتاح خدمة الذكاء غير مهيأ على الخادم.' });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `المستخدم يبحث في القرآن الكريم بصياغة طبيعية عن: "${query}". اقترح أرقام السور والآيات الأكثر صلة بهذا الموضوع (بحد أقصى ١٢ مرجعًا دقيقًا). لا تكتب نص الآيات؛ أعد فقط رقم السورة ورقم الآية وسبب الصلة باختصار.`,
        config: {
          systemInstruction:
            'أنت مساعد فهرسة قرآنية دقيق. أعد فقط أرقام السور (1..114) وأرقام الآيات الصحيحة ذات الصلة المباشرة باستعلام المستخدم مع سبب مختصر بالعربية.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              references: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    surah: { type: Type.INTEGER },
                    ayah: { type: Type.INTEGER },
                    reason: { type: Type.STRING },
                  },
                  required: ['surah', 'ayah', 'reason'],
                },
              },
            },
            required: ['references'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"references":[]}').trim()) as {
        references?: Array<{ surah: number; ayah: number; reason?: string }>;
      };

      const verseMap = new Map<string, QuranVerse>(loaded.result.verses.map((v) => [v.id, v]));
      const verified = verifyRecommendedReferences(
        parsed.references ?? [],
        verseMap,
        SURAH_METADATA
      );

      res.json({ results: verified });
    } catch (err) {
      console.error('Semantic search error:', err);
      res.status(500).json({ error: 'تعذّر إتمام البحث الموضوعي حاليًا. حاول مرة أخرى.' });
    }
  });

  // 5. AI Assistant (Strictly Grounded in Bayan PDF Base + Optional Live Forum Encyclopedia when toggled ON)
  app.post('/api/ai/assistant', async (req, res) => {
    try {
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const history = Array.isArray(req.body?.history) ? req.body.history : [];
      const includeNotes = Boolean(req.body?.includeNotes);
      const notesContext = includeNotes && Array.isArray(req.body?.notesContext) ? req.body.notesContext : [];

      if (!message) {
        return res.status(400).json({ error: 'يرجى كتابة سؤالك أو طلبك أولًا.' });
      }

      const loaded = loadProjectQuran();
      const quranLoaded = loaded.status === 'valid' && Boolean(loaded.result);
      const verseMap = quranLoaded && loaded.result
        ? new Map<string, QuranVerse>(loaded.result.verses.map((v) => [v.id, v]))
        : new Map<string, QuranVerse>();

      const bayanItems = readJsonArray<BayanItem>(BAYAN_FILE);
      const pdfDocs = Array.from(pdfDocCache.values());
      const forumConfig = readForumConfig();
      const forumEnabled = Boolean(forumConfig.forumEnabled);
      const activeSourceMode = forumEnabled ? 'pdf_and_forum' : 'pdf_only';

      // When Forum Encyclopedia is OFF, rely EXCLUSIVELY on Base PDFs (refuse if 0 PDFs)
      if (!forumEnabled && pdfDocs.length === 0) {
        return res.json({
          reply:
            'لا توجد ملفات PDF مرفوعة ومفهرسة في قاعدة «البيان» حاليًا، وزر «موسوعة البيان الحية» مغلق. يرجى رفع ملفات البيان أو تفعيل جلب الإجابات من موسوعة البيان.',
          verses: [],
          bayanItems: [],
          pdfCitations: [],
          forumCitations: [],
          missingBayanRefs: [],
          forumUrl: forumConfig.forumUrl,
          forumEnabled,
          activeSourceMode,
          quranLoaded,
          pdfCount: 0,
        });
      }

      // If Forum Encyclopedia is ON, optionally sync if empty & hydrate matching threads on demand
      let activeForumPosts: ForumBayanPost[] = [];
      if (forumEnabled) {
        if (forumPostCache.length === 0) {
          await performLiveForumSync(2, 10).catch(() => {});
        }
        const keywords = extractSearchKeywords(message);
        const hydrated = await hydrateMatchingForumPostsOnDemand(keywords, forumPostCache, 4).catch(
          () => ({ posts: forumPostCache, updated: false })
        );
        if (hydrated.updated) {
          saveForumCacheToDisk(hydrated.posts, new Date().toISOString());
        }
        activeForumPosts = forumPostCache;
      }

      if (pdfDocs.length === 0 && activeForumPosts.length === 0) {
        return res.json({
          reply:
            'لا توجد ملفات PDF مفهرسة ولا موضوعات متاحة حاليًا من موسوعة البيان. يرجى رفع ملفات البيان أو مزامنة موسوعة البيان أولًا.',
          verses: [],
          bayanItems: [],
          pdfCitations: [],
          forumCitations: [],
          missingBayanRefs: [],
          forumUrl: forumConfig.forumUrl,
          forumEnabled,
          activeSourceMode,
          quranLoaded,
          pdfCount: 0,
        });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(500).json({ error: 'مفتاح خدمة الذكاء غير مهيأ على الخادم.' });
      }

      // Retrieve relevant PDF pages for user query (and specific verse if referenced)
      const retrievedPdfPages = retrieveRelevantPdfPagesForQuery(message, pdfDocs, 10);
      const queryRef = parseVerseQueryReference(message, SURAH_METADATA);
      if (queryRef && queryRef.ayah && loaded.result) {
        const refVerse = verseMap.get(`${queryRef.surah}:${queryRef.ayah}`);
        if (refVerse) {
          const verseMatches = findQuotesForVerse(refVerse, pdfDocs, [], []);
          for (const q of verseMatches.slice(0, 6)) {
            if (q.pdfId && q.pageNumber) {
              const already = retrievedPdfPages.some(
                (p) => p.pdfId === q.pdfId && p.pageNumber === q.pageNumber
              );
              if (!already) {
                retrievedPdfPages.unshift({
                  pdfId: q.pdfId,
                  title: q.title,
                  pageNumber: q.pageNumber,
                  excerpt: q.quoteText,
                });
              }
            }
          }
        }
      }

      const topPdfExcerpts = retrievedPdfPages.slice(0, 8);
      const topForumExcerpts = forumEnabled
        ? retrieveRelevantForumPostsForQuery(message, activeForumPosts, 6)
        : [];

      // If no excerpts in active sources match the query, return honest sole-source refusal
      if (topPdfExcerpts.length === 0 && topForumExcerpts.length === 0) {
        return res.json({
          reply: forumEnabled
            ? 'لم يُعثر على نص مطابق أو بيان لهذا السؤال داخل ملفات البيان (PDF) ولا في البيانات المجلوبة من موسوعة البيان. التزامًا بأن قاعدة البيان هي المصدر الوحيد للإجابة، لا أستطيع الإجابة من خارجها؛ يمكنك إعادة صياغة السؤال بكلمات مفتاحية أو مزامنة موسوعة البيان.'
            : 'لم يُعثر على نص مطابق أو بيان لهذا السؤال داخل قاعدة ملفات البيان الأساسية (PDF). التزامًا بأن قاعدة البيان هي المصدر الوحيد للإجابة عند إغلاق الموسوعة الحية، لا أستطيع الإجابة من خارجها.',
          verses: [],
          bayanItems: [],
          pdfCitations: [],
          forumCitations: [],
          missingBayanRefs: [],
          forumUrl: forumConfig.forumUrl,
          forumEnabled,
          activeSourceMode,
          quranLoaded,
          pdfCount: pdfDocs.length,
        });
      }

      const pdfContextBlock =
        topPdfExcerpts.length > 0
          ? `\nمقتطفات من قاعدة ملفات البيان الأساسية (PDF):\n${topPdfExcerpts
              .map(
                (p, i) =>
                  `[مصدر PDF ${i + 1} | pdfId=${p.pdfId} | الملف=${p.title} | صفحة=${p.pageNumber}]\n${p.excerpt}`
              )
              .join('\n---\n')}`
          : '';

      const forumContextBlock =
        forumEnabled && topForumExcerpts.length > 0
          ? `\nمقتطفات من موسوعة البيان الحية (${forumConfig.forumUrl}):\n${topForumExcerpts
              .map(
                (f, i) =>
                  `[مصدر موسوعة ${i + 1} | threadId=${f.threadId} | العنوان=${f.title} | الرابط=${f.url}]\n${f.excerpt}`
              )
              .join('\n---\n')}`
          : '';

      const notesSummary =
        includeNotes && notesContext.length > 0
          ? `\nملاحظات المستخدم المصرّح بمشاركتها (للسياق الشخصي فقط دون الاعتماد عليها كمصدر فتوى أو تفسير):\n${JSON.stringify(notesContext.slice(0, 20))}`
          : '';

      const historyText = history
        .slice(-6)
        .map((h: { role: string; text: string }) => `${h.role === 'user' ? 'المستخدم' : 'المساعد'}: ${h.text}`)
        .join('\n');

      const sourceRuleDesc = forumEnabled
        ? '«القاعدة الثابتة للبيان الحق للقرآن (ملفات PDF وموسوعة البيان الحية على منتدى nasser-alyamani.org)»'
        : '«القاعدة الثابتة لملفات البيان الأساسية (PDF فقط — موسوعة المنتدى مغلقة حاليًا)»';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `${historyText ? `المحادثة السابقة:\n${historyText}\n\n` : ''}سؤال المستخدم الحالي: ${message}${pdfContextBlock}${forumContextBlock}${notesSummary}`,
        config: {
          systemInstruction: `أنت مساعد عربي متخصص يعمل حصريًا ضمن ${sourceRuleDesc}.
قواعد ملزمة لا يجوز خرقها أبدًا:
1. المقتطفات المرفقة هنا هي **المصدر الوحيد** لإجابتك في كل مسألة أو سؤال. يُمنع منعًا باتًا استخدام أي تفسير أو معلومات من خارج هذه المقتطفات أو من معرفتك المسبقة.
2. أجب مباشرة وبوضوح مستندًا فقط على المقتطفات المرفقة، واذكر اسم الملف ورقم الصفحة لمصادر PDF (في pdfCitations) وعنوان البيان ورقم الموضوع لمصادر الموسوعة (threadId في forumCitations إن استُخدمت).
3. إذا كانت المقتطفات المرسلة لا تحتوي على إجابة واضحة ومباشرة عن سؤال المستخدم، اعتذر بأمانة وقل: «لم أجد في المقتطفات المتاحة من قاعدة البيان نصًا يجيب عن هذا السؤال بالتحديد» ولا تُضِف أي شرح أو استنتاج من خارج المصادر.
4. لا تكتب نص أي آية قرآنية من ذاكرتك داخل حقل reply؛ بل أدرج أرقام السورة والآية في verseRefs وسيجلب النظام نصها حرفيًا من المصحف المعتمد في التطبيق.
5. أدرج أي آية ذُكرت وتحتاج مراجعة بيانها في bayanLookupRefs.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              verseRefs: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    surah: { type: Type.INTEGER },
                    ayah: { type: Type.INTEGER },
                    note: { type: Type.STRING },
                  },
                  required: ['surah', 'ayah'],
                },
              },
              bayanLookupRefs: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    surah: { type: Type.INTEGER },
                    ayah: { type: Type.INTEGER },
                  },
                  required: ['surah', 'ayah'],
                },
              },
              pdfCitations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    pdfId: { type: Type.STRING },
                    pageNumber: { type: Type.INTEGER },
                  },
                  required: ['pdfId', 'pageNumber'],
                },
              },
              forumCitations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    threadId: { type: Type.STRING },
                  },
                  required: ['threadId'],
                },
              },
            },
            required: ['reply', 'verseRefs', 'bayanLookupRefs', 'pdfCitations', 'forumCitations'],
          },
        },
      });

      const structured = JSON.parse(
        (response.text ?? '{"reply":"","verseRefs":[],"bayanLookupRefs":[],"pdfCitations":[],"forumCitations":[]}').trim()
      ) as {
        reply?: string;
        verseRefs?: Array<{ surah: number; ayah: number; note?: string }>;
        bayanLookupRefs?: Array<{ surah: number; ayah: number }>;
        pdfCitations?: Array<{ pdfId: string; pageNumber: number }>;
        forumCitations?: Array<{ threadId: string }>;
      };

      const surahNameMap = new Map(SURAH_METADATA.map((s) => [s.number, s.name]));

      // Hydrate verbatim verse text strictly from imported Quran file
      const verifiedVerses: Array<{
        id: string;
        surah: number;
        ayah: number;
        surahName: string;
        text: string;
        note?: string;
      }> = [];
      const seenVerseIds = new Set<string>();

      if (quranLoaded) {
        for (const ref of structured.verseRefs ?? []) {
          const id = `${ref.surah}:${ref.ayah}`;
          if (seenVerseIds.has(id)) continue;
          const v = verseMap.get(id);
          if (!v) continue;
          seenVerseIds.add(id);
          verifiedVerses.push({
            id: v.id,
            surah: v.surah,
            ayah: v.ayah,
            surahName: surahNameMap.get(v.surah) ?? `سورة ${v.surah}`,
            text: v.text,
            note: ref.note,
          });
        }
      }

      // Verify PDF citations strictly against stored pdfDocs
      const verifiedPdfCitations: PdfCitationRef[] = [];
      const seenPdfCite = new Set<string>();
      for (const cite of structured.pdfCitations ?? []) {
        const key = `${cite.pdfId}:${cite.pageNumber}`;
        if (seenPdfCite.has(key)) continue;
        const doc = pdfDocCache.get(cite.pdfId);
        const page = doc?.pages.find((p) => p.pageNumber === cite.pageNumber);
        if (!doc || !page) continue;
        seenPdfCite.add(key);
        verifiedPdfCitations.push({
          pdfId: doc.id,
          title: doc.title,
          pageNumber: page.pageNumber,
          excerpt: page.text.slice(0, 320),
        });
      }

      if (verifiedPdfCitations.length === 0 && topPdfExcerpts.length > 0) {
        for (const p of topPdfExcerpts.slice(0, 3)) {
          verifiedPdfCitations.push({
            pdfId: p.pdfId,
            title: p.title,
            pageNumber: p.pageNumber,
            excerpt: p.excerpt.slice(0, 320),
          });
        }
      }

      // Verify Forum citations strictly against cached live forum posts (ONLY when forumEnabled)
      const verifiedForumCitations: ForumCitationRef[] = [];
      if (forumEnabled) {
        const forumMap = new Map(activeForumPosts.map((p) => [p.threadId, p]));
        const seenForumIds = new Set<string>();
        for (const fcite of structured.forumCitations ?? []) {
          if (seenForumIds.has(fcite.threadId)) continue;
          const post = forumMap.get(fcite.threadId);
          if (!post) continue;
          seenForumIds.add(post.threadId);
          verifiedForumCitations.push({
            threadId: post.threadId,
            title: post.title,
            url: post.url,
            excerpt: post.text.slice(0, 320),
          });
        }
        if (verifiedForumCitations.length === 0 && topForumExcerpts.length > 0) {
          for (const f of topForumExcerpts.slice(0, 2)) {
            verifiedForumCitations.push({
              threadId: f.threadId,
              title: f.title,
              url: f.url,
              excerpt: f.excerpt.slice(0, 320),
            });
          }
        }
      }

      // Lookup manual + PDF + active forum Bayan items strictly
      const matchedBayan: BayanItem[] = [];
      const missingBayanRefs: Array<{ surah: number; ayah: number; surahName: string }> = [];
      const seenBayanIds = new Set<string>();

      for (const bref of structured.bayanLookupRefs ?? []) {
        const matches = bayanItems.filter(
          (b) => b.location.surah === bref.surah && (!b.location.ayah || b.location.ayah === bref.ayah)
        );
        const verseObj = verseMap.get(`${bref.surah}:${bref.ayah}`);
        const verseQuotes = verseObj ? findQuotesForVerse(verseObj, pdfDocs, [], activeForumPosts) : [];

        if (matches.length > 0) {
          for (const m of matches) {
            if (!seenBayanIds.has(m.id)) {
              seenBayanIds.add(m.id);
              matchedBayan.push(m);
            }
          }
        }
        for (const pq of verseQuotes.slice(0, 3)) {
          if (pq.pdfId && pq.pageNumber && !seenPdfCite.has(`${pq.pdfId}:${pq.pageNumber}`)) {
            seenPdfCite.add(`${pq.pdfId}:${pq.pageNumber}`);
            verifiedPdfCitations.push({
              pdfId: pq.pdfId,
              title: pq.title,
              pageNumber: pq.pageNumber,
              excerpt: pq.snippet,
            });
          }
        }
        if (matches.length === 0 && verseQuotes.length === 0) {
          missingBayanRefs.push({
            surah: bref.surah,
            ayah: bref.ayah,
            surahName: surahNameMap.get(bref.surah) ?? `سورة ${bref.surah}`,
          });
        }
      }

      res.json({
        reply: structured.reply ?? '',
        verses: verifiedVerses,
        bayanItems: matchedBayan,
        pdfCitations: verifiedPdfCitations,
        forumCitations: verifiedForumCitations,
        missingBayanRefs,
        forumUrl: forumConfig.forumUrl,
        forumEnabled,
        activeSourceMode,
        quranLoaded,
        pdfCount: pdfDocs.length,
      });
    } catch (err) {
      console.error('AI assistant error:', err);
      res.status(500).json({ error: 'تعذّر الاتصال بالمساعد حاليًا. حاول مرة أخرى.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
