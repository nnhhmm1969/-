import { SurahMeta } from '../data/mushafMetadata';
import { parseVerseQueryReference, stripDiacriticsForSearch } from './arabicText';
import { QuranVerse } from './quranParser';

export interface SearchMatchItem {
  id: string;
  surah: number;
  ayah: number;
  surahName: string;
  text: string;
  kind: 'exact' | 'related';
  reason?: string;
}

export function searchQuranExact(
  verses: QuranVerse[],
  query: string,
  surahs: SurahMeta[]
): SearchMatchItem[] {
  const trimmed = query.trim();
  if (!trimmed || verses.length === 0) return [];

  const surahNameMap = new Map(surahs.map((s) => [s.number, s.name]));
  const results: SearchMatchItem[] = [];
  const seen = new Set<string>();

  // 1. Check direct Surah + Ayah reference (e.g. "البقرة 255", "2:255")
  const ref = parseVerseQueryReference(trimmed, surahs);
  if (ref) {
    if (ref.ayah) {
      const found = verses.find((v) => v.surah === ref.surah && v.ayah === ref.ayah);
      if (found) {
        seen.add(found.id);
        results.push({
          id: found.id,
          surah: found.surah,
          ayah: found.ayah,
          surahName: surahNameMap.get(found.surah) ?? `سورة ${found.surah}`,
          text: found.text,
          kind: 'exact',
        });
      }
    } else {
      for (const v of verses) {
        if (v.surah === ref.surah && !seen.has(v.id)) {
          seen.add(v.id);
          results.push({
            id: v.id,
            surah: v.surah,
            ayah: v.ayah,
            surahName: surahNameMap.get(v.surah) ?? `سورة ${v.surah}`,
            text: v.text,
            kind: 'exact',
          });
        }
      }
    }
  }

  // 2. Literal match across all surahs using the separate un-diacritized search index
  const normalizedQuery = stripDiacriticsForSearch(trimmed);
  if (normalizedQuery.length >= 2) {
    for (const v of verses) {
      if (seen.has(v.id)) continue;
      if (v.searchText.includes(normalizedQuery)) {
        seen.add(v.id);
        results.push({
          id: v.id,
          surah: v.surah,
          ayah: v.ayah,
          surahName: surahNameMap.get(v.surah) ?? `سورة ${v.surah}`,
          text: v.text, // verbatim Uthmani text from file
          kind: 'exact',
        });
      }
    }
  }

  return results;
}

export function verifyRecommendedReferences(
  refs: Array<{ surah: number; ayah: number; reason?: string }>,
  verseMap: Map<string, QuranVerse>,
  surahs: SurahMeta[],
  excludeIds?: Set<string>
): SearchMatchItem[] {
  const surahNameMap = new Map(surahs.map((s) => [s.number, s.name]));
  const verified: SearchMatchItem[] = [];
  const seen = new Set<string>(excludeIds ?? []);

  for (const r of refs) {
    const id = `${r.surah}:${r.ayah}`;
    if (seen.has(id)) continue;
    const verse = verseMap.get(id);
    if (!verse) continue; // Discard any reference not present in the imported file
    seen.add(id);
    verified.push({
      id: verse.id,
      surah: verse.surah,
      ayah: verse.ayah,
      surahName: surahNameMap.get(verse.surah) ?? `سورة ${verse.surah}`,
      text: verse.text, // verbatim Uthmani text from file
      kind: 'related',
      reason: r.reason,
    });
  }

  return verified;
}
