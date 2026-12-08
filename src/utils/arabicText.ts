import { SurahMeta } from '../data/mushafMetadata';

const ARABIC_INDIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toArabicDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => ARABIC_INDIC_DIGITS[Number(d)] ?? d);
}

export function fromArabicDigits(value: string): string {
  return value.replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC_DIGITS.indexOf(d)));
}

// Combining marks, tashkeel, small Quranic annotations & waqf marks
const COMBINING_MARK_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/;
const DIACRITICS_GLOBAL_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

export const WAQF_MARKS = new Set([
  '\u06D6', // ۖ
  '\u06D7', // ۗ
  '\u06D8', // ۘ
  '\u06D9', // ۙ
  '\u06DA', // ۚ
  '\u06DB', // ۛ
  '\u06DC', // ۜ
  '\u06DE', // ۞
  '\u06E9', // ۩
]);

export function stripDiacriticsForSearch(text: string): string {
  if (!text) return '';
  return text
    .replace(DIACRITICS_GLOBAL_RE, '')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Segments an Arabic word into units of [base character + its following diacritics/combining marks]
 * so a user can select a single letter with its tashkeel cleanly.
 */
export function segmentArabicWordLetters(word: string): string[] {
  const units: string[] = [];
  for (const ch of Array.from(word)) {
    if (COMBINING_MARK_RE.test(ch) && units.length > 0) {
      units[units.length - 1] += ch;
    } else if (!WAQF_MARKS.has(ch)) {
      units.push(ch);
    } else if (units.length > 0) {
      units[units.length - 1] += ch;
    } else {
      units.push(ch);
    }
  }
  return units;
}

const DIVINE_NAME_ROOTS = new Set([
  'الله',
  'لله',
  'بالله',
  'تالله',
  'والله',
  'فالله',
  'االله',
  'الرحمن',
  'رحمن',
  'الرحيم',
  'رحيم',
  'الملك',
  'القدوس',
  'السلام',
  'العزيز',
  'الحكيم',
  'الغفور',
  'غفور',
  'العليم',
  'عليم',
  'السميع',
  'سميع',
  'البصير',
  'بصير',
  'اللطيف',
  'لطيف',
  'الخبير',
  'خبير',
  'الحليم',
  'حليم',
  'العظيم',
  'عظيم',
  'الشكور',
  'شكور',
  'العلي',
  'الكبير',
  'الحفيظ',
  'المقيت',
  'الحسيب',
  'الجليل',
  'الكريم',
  'كريم',
  'الرقيب',
  'المجيب',
  'الواسع',
  'الودود',
  'المجيد',
  'الباعث',
  'الشهيد',
  'الحق',
  'الوكيل',
  'القوي',
  'المتين',
  'الولي',
  'الحميد',
  'حميد',
  'الحي',
  'القيوم',
  'الواحد',
  'الاحد',
  'الصمد',
  'القادر',
  'القدير',
  'قدير',
  'المقتدر',
  'التواب',
  'تواب',
  'العفو',
  'الرءوف',
  'رءوف',
  'الغني',
  'غني',
  'الخالق',
  'البارئ',
  'المصور',
  'الرزاق',
  'الفتاح',
  'الوهاب',
  'القهار',
  'القاهر',
  'الهادي',
  'رب',
  'الرب',
  'ربي',
  'ربنا',
  'ربكم',
  'ربهم',
  'اله',
  'الاله',
  'الهكم',
  'الهي',
  'فاطر',
]);

export function isDivineNameToken(wordToken: string): boolean {
  const normalized = stripDiacriticsForSearch(wordToken).replace(/[^\u0621-\u064A]/g, '');
  if (!normalized) return false;
  if (DIVINE_NAME_ROOTS.has(normalized)) return true;
  // Also match prefixed forms with conjunctions (و، ف، ل، ب) attached to الله or الرحمن
  for (const prefix of ['و', 'ف', 'ب', 'ل']) {
    if (normalized.startsWith(prefix) && DIVINE_NAME_ROOTS.has(normalized.slice(1))) {
      return true;
    }
  }
  return false;
}

export function containsWaqfMark(token: string): boolean {
  for (const ch of Array.from(token)) {
    if (WAQF_MARKS.has(ch)) return true;
  }
  return false;
}

export interface RenderedWordToken {
  word: string;
  wordIndex: number;
  isDivineName: boolean;
  hasWaqfMark: boolean;
  isStandaloneWaqf: boolean;
}

/**
 * Splits verse text into intact word tokens so Arabic joining & tashkeel inside
 * every word remain completely unbroken.
 */
export function tokenizeAyahWords(text: string): RenderedWordToken[] {
  const parts = text.split(/\s+/).filter(Boolean);
  return parts.map((word, wordIndex) => {
    const chars = Array.from(word);
    const isStandaloneWaqf = chars.length > 0 && chars.every((c) => WAQF_MARKS.has(c));
    return {
      word,
      wordIndex,
      isDivineName: !isStandaloneWaqf && isDivineNameToken(word),
      hasWaqfMark: containsWaqfMark(word),
      isStandaloneWaqf,
    };
  });
}

export function parseVerseQueryReference(
  rawQuery: string,
  surahs: SurahMeta[]
): { surah: number; ayah?: number } | null {
  const q = fromArabicDigits(rawQuery).trim();
  if (!q) return null;

  // Pattern 1: "2:255" or "2/255" or "2 255"
  const numericMatch = q.match(/^(\d{1,3})\s*[:/\-\s]\s*(\d{1,3})$/);
  if (numericMatch) {
    const surah = Number(numericMatch[1]);
    const ayah = Number(numericMatch[2]);
    if (surah >= 1 && surah <= 114 && ayah >= 1) {
      return { surah, ayah };
    }
  }

  // Pattern 2: "سورة البقرة آية 255" or "البقرة 255" or "البقرة"
  const clean = stripDiacriticsForSearch(q)
    .replace(/(?:^|\s)(سوره|سورة)(?=\s|$)/g, ' ')
    .replace(/(?:^|\s)(ايه|آية)(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const numInClean = clean.match(/(\d{1,3})\s*$/);
  const ayahNum = numInClean ? Number(numInClean[1]) : undefined;
  const namePart = numInClean ? clean.slice(0, numInClean.index).trim() : clean;

  if (!namePart) return null;

  for (const s of surahs) {
    const normalizedName = stripDiacriticsForSearch(s.name);
    if (normalizedName === namePart || normalizedName === `ال${namePart}` || `ال${normalizedName}` === namePart) {
      return ayahNum && ayahNum >= 1 ? { surah: s.number, ayah: ayahNum } : { surah: s.number };
    }
  }
  return null;
}
