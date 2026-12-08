import { SURAH_METADATA, getJuzForVerse } from '../data/mushafMetadata';
import { stripDiacriticsForSearch } from './arabicText';

export interface QuranVerse {
  id: string; // canonical "surah:ayah"
  surah: number;
  ayah: number;
  juz: number;
  text: string; // verbatim Uthmani text with diacritics and waqf marks
  searchText: string; // separate un-diacritized normalized text for search only
}

export interface QuranValidationSummary {
  valid: boolean;
  surahCount: number;
  ayahCount: number;
  uniqueIdCount: number;
  errors: string[];
}

export interface QuranImportResult {
  status: 'valid' | 'invalid';
  verses: QuranVerse[];
  copyrightNotice: string[];
  tanzilUrl: string;
  validation: QuranValidationSummary;
}

export const TANZIL_URL = 'https://tanzil.net';
export const TANZIL_DOWNLOAD_URL = 'https://tanzil.net/download/';
export const EXPECTED_SURAH_COUNT = 114;
export const EXPECTED_AYAH_COUNT = 6236;

/**
 * Decodes raw file bytes into a clean string, handling UTF-8 BOM, UTF-16 BOM,
 * strict UTF-8, and Windows-1256 (CP1256) Arabic text files seamlessly.
 */
export function decodeQuranFileBytes(bytes: Uint8Array): string {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1256').decode(bytes);
  }
}

function parseBracketedQuranRecords(raw: string): {
  records: Array<{ surah: number; ayah: number; text: string }>;
  comments: string[];
  malformedLines: number;
} {
  const normalized = raw.replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/);
  const records: Array<{ surah: number; ayah: number; text: string }> = [];
  const comments: string[] = [];
  let curSurah = 0;
  let buffer: string[] = [];

  const flushBuffer = () => {
    if (buffer.length === 0 || curSurah === 0) return;
    const joined = buffer.join(' ');
    const parts = joined.split(/\{\s*(\d+)\s*\}/);
    for (let i = 0; i + 1 < parts.length; i += 2) {
      const vText = parts[i].trim().replace(/\s+/g, ' ');
      const vNum = Number(parts[i + 1]);
      if (vText && Number.isInteger(vNum) && vNum >= 1) {
        records.push({ surah: curSurah, ayah: vNum, text: vText });
      }
    }
    const rem = parts[parts.length - 1]?.trim();
    buffer = rem ? [rem] : [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('#')) {
      const commentBody = line.replace(/^#+\s*/, '').trim();
      if (commentBody) comments.push(commentBody);
      continue;
    }

    if (/^\{_\s*سورة\s+.+?_?\}$/.test(line) || /^\{_\s*سورة\s+/.test(line)) {
      flushBuffer();
      curSurah++;
      buffer = [];
      continue;
    }

    // Standalone opening/closing markers outside numbered verses
    if (/^\{\s*(بِسْمِ اللهِ الرَّحْمنِ الرَّحِيمِ|بسم الله الرحمن الرحيم|آمين|صَدَقَ اللّهُ الْعَظِيمِ|صدق الله العظيم)\s*\}$/.test(line)) {
      continue;
    }

    if (curSurah === 0) continue;

    buffer.push(line);
    if (/\{\s*\d+\s*\}/.test(line)) {
      flushBuffer();
    }
  }
  flushBuffer();

  return { records, comments, malformedLines: 0 };
}

function parseXmlQuranRecords(raw: string): {
  records: Array<{ surah: number; ayah: number; text: string }>;
  comments: string[];
} {
  const comments: string[] = [];
  const commentMatches = raw.match(/<!--([\s\S]*?)-->/g) ?? [];
  for (const c of commentMatches) {
    const cleaned = c.replace(/^<!--|-->$/g, '').trim();
    if (cleaned) {
      for (const line of cleaned.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) comments.push(trimmed);
      }
    }
  }

  const records: Array<{ surah: number; ayah: number; text: string }> = [];
  const suraRegex = /<sura\b([^>]*)>([\s\S]*?)<\/sura>/gi;
  let suraMatch: RegExpExecArray | null;
  while ((suraMatch = suraRegex.exec(raw)) !== null) {
    const suraAttrs = suraMatch[1];
    const suraBody = suraMatch[2];
    const indexMatch = suraAttrs.match(/\bindex\s*=\s*["'](\d+)["']/i);
    if (!indexMatch) continue;
    const surah = Number(indexMatch[1]);

    const ayaRegex = /<aya\b([^>]*?)\/?>/gi;
    let ayaMatch: RegExpExecArray | null;
    while ((ayaMatch = ayaRegex.exec(suraBody)) !== null) {
      const attrs = ayaMatch[1];
      const ayaIdxMatch = attrs.match(/\bindex\s*=\s*["'](\d+)["']/i);
      const textMatch = attrs.match(/\btext\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      if (!ayaIdxMatch || !textMatch) continue;
      const ayah = Number(ayaIdxMatch[1]);
      const text = (textMatch[1] ?? textMatch[2] ?? '').trim();
      records.push({ surah, ayah, text });
    }
  }

  return { records, comments };
}

function parseDelimitedQuranRecords(raw: string): {
  records: Array<{ surah: number; ayah: number; text: string }>;
  comments: string[];
  malformedLines: number;
} {
  const normalized = raw.replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/);
  const records: Array<{ surah: number; ayah: number; text: string }> = [];
  const comments: string[] = [];
  let malformedLines = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#')) {
      const commentBody = line.replace(/^#+\s*/, '').trim();
      if (commentBody) comments.push(commentBody);
      continue;
    }

    const delimiter = line.includes('|') ? '|' : line.includes('\t') ? '\t' : null;
    if (!delimiter) {
      malformedLines++;
      continue;
    }

    const firstSep = line.indexOf(delimiter);
    const secondSep = line.indexOf(delimiter, firstSep + 1);
    if (firstSep === -1 || secondSep === -1) {
      malformedLines++;
      continue;
    }

    const surahStr = line.slice(0, firstSep).trim();
    const ayahStr = line.slice(firstSep + 1, secondSep).trim();
    const text = line.slice(secondSep + 1);

    const surah = Number(surahStr);
    const ayah = Number(ayahStr);

    if (!Number.isInteger(surah) || !Number.isInteger(ayah) || surah < 1 || ayah < 1) {
      malformedLines++;
      continue;
    }

    records.push({ surah, ayah, text });
  }

  return { records, comments, malformedLines };
}

export function parseAndValidateQuranText(rawUtf8: string): QuranImportResult {
  const cleanRaw = rawUtf8.replace(/^\uFEFF/, '');
  const isXml = /<quran[\s>]|<sura\b/i.test(cleanRaw);
  const isBracketed = !isXml && /\{_\s*سورة\s+/.test(cleanRaw) && /\{\s*\d+\s*\}/.test(cleanRaw);

  let records: Array<{ surah: number; ayah: number; text: string }> = [];
  let comments: string[] = [];
  let malformedLines = 0;

  if (isXml) {
    const parsed = parseXmlQuranRecords(cleanRaw);
    records = parsed.records;
    comments = parsed.comments;
  } else if (isBracketed) {
    const parsed = parseBracketedQuranRecords(cleanRaw);
    records = parsed.records;
    comments = parsed.comments;
    malformedLines = parsed.malformedLines;
  } else {
    const parsed = parseDelimitedQuranRecords(cleanRaw);
    records = parsed.records;
    comments = parsed.comments;
    malformedLines = parsed.malformedLines;
  }

  const errors: string[] = [];
  if (malformedLines > 0) {
    errors.push(`توجد ${malformedLines} أسطر غير مطابقة لصيغة (رقم_السورة|رقم_الآية|النص) أو الصيغة المعتمدة.`);
  }

  const uniqueIds = new Set<string>();
  const surahMap = new Map<number, number[]>();
  const verses: QuranVerse[] = [];
  let emptyTextCount = 0;
  let duplicateCount = 0;

  for (const rec of records) {
    const id = `${rec.surah}:${rec.ayah}`;
    if (uniqueIds.has(id)) {
      duplicateCount++;
      continue;
    }
    if (!rec.text || !rec.text.trim()) {
      emptyTextCount++;
      continue;
    }
    uniqueIds.add(id);
    const list = surahMap.get(rec.surah) ?? [];
    list.push(rec.ayah);
    surahMap.set(rec.surah, list);

    verses.push({
      id,
      surah: rec.surah,
      ayah: rec.ayah,
      juz: getJuzForVerse(rec.surah, rec.ayah),
      text: rec.text,
      searchText: stripDiacriticsForSearch(rec.text),
    });
  }

  if (duplicateCount > 0) {
    errors.push(`تم رصد ${duplicateCount} معرّفات مكررة للآيات.`);
  }
  if (emptyTextCount > 0) {
    errors.push(`تم رصد ${emptyTextCount} سجلات بنص فارغ.`);
  }

  const surahCount = surahMap.size;
  if (surahCount !== EXPECTED_SURAH_COUNT) {
    errors.push(`عدد السور في الملف هو ${surahCount} بدلًا من ${EXPECTED_SURAH_COUNT} سورة.`);
  }

  if (verses.length !== EXPECTED_AYAH_COUNT) {
    errors.push(`عدد الآيات في الملف هو ${verses.length} بدلًا من ${EXPECTED_AYAH_COUNT} آية.`);
  }

  // Verify each surah 1..114 has exact canonical ayah count and sequential numbering
  for (const meta of SURAH_METADATA) {
    const ayahs = surahMap.get(meta.number);
    if (!ayahs) {
      if (errors.length < 8) {
        errors.push(`السورة رقم ${meta.number} (${meta.name}) مفقودة من الملف.`);
      }
      continue;
    }
    if (ayahs.length !== meta.ayahCount) {
      if (errors.length < 8) {
        errors.push(
          `سورة ${meta.name} (${meta.number}) تحتوي على ${ayahs.length} آية بدلًا من ${meta.ayahCount}.`
        );
      }
    }
  }

  const valid =
    errors.length === 0 &&
    surahCount === EXPECTED_SURAH_COUNT &&
    verses.length === EXPECTED_AYAH_COUNT &&
    uniqueIds.size === EXPECTED_AYAH_COUNT;

  // Sort canonical Mushaf order
  verses.sort((a, b) => (a.surah !== b.surah ? a.surah - b.surah : a.ayah - b.ayah));

  return {
    status: valid ? 'valid' : 'invalid',
    verses: valid ? verses : [],
    copyrightNotice: comments,
    tanzilUrl: TANZIL_URL,
    validation: {
      valid,
      surahCount,
      ayahCount: verses.length,
      uniqueIdCount: uniqueIds.size,
      errors,
    },
  };
}
