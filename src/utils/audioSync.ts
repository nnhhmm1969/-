import type { QuranVerse } from './quranParser';
import { WAQF_MARKS, tokenizeAyahWords } from './arabicText';

export interface WordTimingEntry {
  verseId: string;
  surah: number;
  ayah: number;
  wordIndex: number;
  word: string;
  startSec: number;
  endSec: number;
  weight: number;
}

const MADD_CHARS = new Set(['ا', 'و', 'ي', 'آ', 'ى', 'ٱ', '\u0670', '\u0653']);
const SUKUN_OR_SHORT = /[\u064E-\u0650\u0652]/g;

/**
 * Estimates spoken recitation weight of an Arabic Quran word based on base letters,
 * madd vowels, shadda (doubled consonant), and trailing pause marks.
 */
export function estimateArabicWordWeight(word: string): number {
  const chars = Array.from(word);
  if (chars.length === 0) return 0;

  let weight = 0;
  let hasShadda = false;
  let hasWaqf = false;

  for (const ch of chars) {
    if (WAQF_MARKS.has(ch)) {
      hasWaqf = true;
      continue;
    }
    if (ch === '\u0651') {
      hasShadda = true;
      continue;
    }
    if (ch === '\u0653') {
      // Maddah (~4 counts prolongation)
      weight += 2.2;
      continue;
    }
    if (MADD_CHARS.has(ch)) {
      weight += 1.55;
      continue;
    }
    if (SUKUN_OR_SHORT.test(ch)) {
      weight += 0.15;
      continue;
    }
    if (/[\u0621-\u064A]/.test(ch)) {
      weight += 1.0;
    }
  }

  if (hasShadda) weight += 0.6;
  if (hasWaqf) weight += 0.7;

  return Math.max(weight, 0.8);
}

/**
 * Default lead-in offset (seconds) for surah MP3 recordings that recite
 * Isti'adha/Bismillah before Ayah 1 when Ayah 1 in text does not contain Bismillah.
 */
export function getDefaultSurahIntroOffset(surah: number): number {
  if (surah === 1 || surah === 9) return 0;
  return 4.5;
}

/**
 * Builds a deterministic word-level timestamp timeline for a complete surah MP3.
 */
export function buildSurahWordTimeline(
  surahVerses: QuranVerse[],
  totalDurationSec: number,
  introOffsetSec = 0
): WordTimingEntry[] {
  if (surahVerses.length === 0 || totalDurationSec <= 0) return [];

  const safeOffset = Math.max(0, Math.min(introOffsetSec, Math.max(0, totalDurationSec * 0.25)));
  const activeDuration = Math.max(1, totalDurationSec - safeOffset);

  const rawEntries: Array<{
    verseId: string;
    surah: number;
    ayah: number;
    wordIndex: number;
    word: string;
    weight: number;
    pauseAfter: number;
  }> = [];

  for (let vIdx = 0; vIdx < surahVerses.length; vIdx++) {
    const verse = surahVerses[vIdx];
    const tokens = tokenizeAyahWords(verse.text);
    const spokenTokens = tokens.filter((t) => !t.isStandaloneWaqf);
    const effective = spokenTokens.length > 0 ? spokenTokens : tokens;

    for (let tIdx = 0; tIdx < effective.length; tIdx++) {
      const tok = effective[tIdx];
      const isLastInAyah = tIdx === effective.length - 1;
      const pauseAfter = isLastInAyah && vIdx < surahVerses.length - 1 ? 1.15 : 0.12;
      rawEntries.push({
        verseId: verse.id,
        surah: verse.surah,
        ayah: verse.ayah,
        wordIndex: tok.wordIndex,
        word: tok.word,
        weight: estimateArabicWordWeight(tok.word),
        pauseAfter,
      });
    }
  }

  const totalWeight = rawEntries.reduce((acc, item) => acc + item.weight + item.pauseAfter, 0);
  if (totalWeight <= 0) return [];

  const timeline: WordTimingEntry[] = [];
  let cursor = safeOffset;

  for (let i = 0; i < rawEntries.length; i++) {
    const item = rawEntries[i];
    const wordSpan = ((item.weight + item.pauseAfter) / totalWeight) * activeDuration;
    const startSec = cursor;
    const endSec = i === rawEntries.length - 1 ? totalDurationSec : cursor + wordSpan;
    timeline.push({
      verseId: item.verseId,
      surah: item.surah,
      ayah: item.ayah,
      wordIndex: item.wordIndex,
      word: item.word,
      startSec,
      endSec,
      weight: item.weight,
    });
    cursor = endSec;
  }

  return timeline;
}

/**
 * Finds the active word entry at `currentTimeSec` using binary search (O(log N)).
 */
export function findActiveWordAtTime(
  timeline: WordTimingEntry[],
  currentTimeSec: number
): WordTimingEntry | null {
  if (timeline.length === 0) return null;
  if (currentTimeSec <= timeline[0].startSec) return timeline[0];
  if (currentTimeSec >= timeline[timeline.length - 1].endSec) {
    return timeline[timeline.length - 1];
  }

  let lo = 0;
  let hi = timeline.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const entry = timeline[mid];
    if (currentTimeSec < entry.startSec) {
      hi = mid - 1;
    } else if (currentTimeSec >= entry.endSec) {
      lo = mid + 1;
    } else {
      return entry;
    }
  }
  return timeline[Math.max(0, Math.min(timeline.length - 1, lo))];
}

/**
 * Returns the exact start timestamp (in seconds) for an ayah or a specific word inside an ayah.
 */
export function getSeekTimeForTarget(
  timeline: WordTimingEntry[],
  ayah: number,
  wordIndex?: number
): number {
  if (timeline.length === 0) return 0;
  if (wordIndex !== undefined) {
    const exactWord = timeline.find((e) => e.ayah === ayah && e.wordIndex === wordIndex);
    if (exactWord) return exactWord.startSec;
  }
  const firstInAyah = timeline.find((e) => e.ayah === ayah);
  return firstInAyah ? firstInAyah.startSec : 0;
}
