import type {
  BayanItem,
  BayanPdfDocument,
  ForumBayanPost,
  ForumCitationRef,
  MatchedBayanQuote,
  PdfCitationRef,
} from '../types';
import { SURAH_METADATA } from '../data/mushafMetadata';
import { fromArabicDigits, stripDiacriticsForSearch } from './arabicText';
import type { QuranVerse } from './quranParser';

const STOP_WORDS = new Set([
  'من', 'في', 'على', 'الي', 'إلى', 'عن', 'ان', 'أن', 'إن', 'ما', 'لا', 'لم', 'لن',
  'هو', 'هي', 'هم', 'هذا', 'هذه', 'ذلك', 'تلك', 'الذي', 'التي', 'الذين', 'و', 'او', 'أو',
  'ثم', 'قد', 'كان', 'يكون', 'كل', 'بين', 'مع', 'عند', 'بعد', 'قبل', 'حتي', 'حتى',
  'سوره', 'سورة', 'ايه', 'آية', 'الاية', 'الآية', 'قال', 'تعالي', 'تعالى', 'الله',
]);

export function normalizeArabicLoose(text: string): string {
  return stripDiacriticsForSearch(fromArabicDigits(text))
    .replace(/[^\u0621-\u064Aa-zA-Z0-9:\/\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractContextQuote(pageText: string, anchorNeedle: string): { quoteText: string; snippet: string } {
  const cleanPage = pageText.replace(/\s+/g, ' ').trim();
  if (!cleanPage) return { quoteText: '', snippet: '' };

  // Find approximate position using normalized mapping
  const needleWords = normalizeArabicLoose(anchorNeedle).split(' ').filter((w) => w.length >= 2);
  let matchIndex = -1;

  if (needleWords.length > 0) {
    const rawWords = cleanPage.split(/\s+/);
    const normRawWords = rawWords.map((w) => normalizeArabicLoose(w));
    for (let i = 0; i < normRawWords.length; i++) {
      if (normRawWords[i].includes(needleWords[0])) {
        // Check if nearby window matches more words if multi-word
        const windowSlice = normRawWords.slice(i, i + Math.max(6, needleWords.length + 2)).join(' ');
        const hits = needleWords.filter((nw) => windowSlice.includes(nw)).length;
        if (hits >= Math.min(2, needleWords.length)) {
          const prefix = rawWords.slice(0, i).join(' ');
          matchIndex = prefix.length;
          break;
        }
      }
    }
  }

  if (matchIndex === -1) {
    const quoteText = cleanPage.slice(0, 750);
    return {
      quoteText,
      snippet: quoteText.slice(0, 170) + (quoteText.length > 170 ? '...' : ''),
    };
  }

  // Expand cleanly to paragraph / sentence bounds around matchIndex
  const startRaw = Math.max(0, matchIndex - 260);
  const endRaw = Math.min(cleanPage.length, matchIndex + 520);

  let start = startRaw;
  if (start > 0) {
    const spaceIdx = cleanPage.indexOf(' ', start);
    if (spaceIdx !== -1 && spaceIdx - start < 30) start = spaceIdx + 1;
  }

  let end = endRaw;
  if (end < cleanPage.length) {
    const spaceIdx = cleanPage.lastIndexOf(' ', end);
    if (spaceIdx > start + 120) end = spaceIdx;
  }

  const quoteText =
    (start > 0 ? '...' : '') + cleanPage.slice(start, end).trim() + (end < cleanPage.length ? '...' : '');
  const snippetCenter = Math.max(0, matchIndex - 45);
  const snippetSlice = cleanPage.slice(snippetCenter, Math.min(cleanPage.length, snippetCenter + 175)).trim();
  const snippet = (snippetCenter > 0 ? '...' : '') + snippetSlice + (snippetCenter + 175 < cleanPage.length ? '...' : '');

  return { quoteText, snippet };
}

interface CompiledVerseMatcher {
  verse: QuranVerse;
  verseNorm: string;
  verseWords: string[];
  distinctiveWords: string[];
  phraseCandidates: Array<{ phrase: string; wordCount: number }>;
  explicitPatterns: RegExp[];
  explicitGlobalPatterns: RegExp[];
  surahName: string;
  surahShortNorm: string;
  surahColonAyah: string;
  ayahNumStr: string;
}

function compileVerseMatcher(verse: QuranVerse): CompiledVerseMatcher {
  const surahMeta = SURAH_METADATA.find((s) => s.number === verse.surah);
  const surahNameNorm = surahMeta ? normalizeArabicLoose(surahMeta.name) : '';
  const surahShortNorm = surahNameNorm.startsWith('ال') ? surahNameNorm.slice(2) : surahNameNorm;

  const verseNorm = normalizeArabicLoose(verse.searchText || verse.text);
  const verseWords = verseNorm.split(' ').filter(Boolean);
  const ayahNumStr = String(verse.ayah);
  const surahNumStr = String(verse.surah);

  const explicitPatterns: RegExp[] = [];
  if (surahNameNorm) {
    const escapedFull = escapeRegex(surahNameNorm);
    const escapedShort = escapeRegex(surahShortNorm);
    explicitPatterns.push(
      new RegExp(`(?:سوره|سورة)?\\s*(?:${escapedFull}|${escapedShort})\\s*(?:[:/\\-\\(\\[]|\\s)*(?:ايه|آية)?\\s*\\(?\\s*${ayahNumStr}\\s*\\)?(?:\\b|\\s|$)`),
    );
  }
  explicitPatterns.push(new RegExp(`(?:^|\\s|\\(|\\[)${surahNumStr}\\s*:\\s*${ayahNumStr}(?:\\s|\\)|\\]|$)`));
  const explicitGlobalPatterns = explicitPatterns.map((re) => new RegExp(re.source, 'g'));

  const phraseCandidates: Array<{ phrase: string; wordCount: number }> = [];
  if (verseWords.length >= 2 && verseWords.length <= 5) {
    phraseCandidates.push({ phrase: verseWords.join(' '), wordCount: verseWords.length });
  }
  if (verseWords.length >= 4) {
    const windowSize = Math.min(6, verseWords.length);
    for (let i = 0; i <= verseWords.length - 4; i += 2) {
      const slice = verseWords.slice(i, i + windowSize);
      if (slice.length >= 4) {
        phraseCandidates.push({ phrase: slice.join(' '), wordCount: slice.length });
      }
      if (i + 4 <= verseWords.length) {
        const sub4 = verseWords.slice(i, i + 4);
        phraseCandidates.push({ phrase: sub4.join(' '), wordCount: 4 });
      }
    }
  }

  return {
    verse,
    verseNorm,
    verseWords,
    distinctiveWords: verseWords.filter((w) => w.length >= 4 && !STOP_WORDS.has(w)),
    phraseCandidates,
    explicitPatterns,
    explicitGlobalPatterns,
    surahName: surahMeta?.name ?? '',
    surahShortNorm,
    surahColonAyah: `${surahNumStr}:${ayahNumStr}`,
    ayahNumStr,
  };
}

function fastCheckVerseOnPage(pageNorm: string, m: CompiledVerseMatcher): boolean {
  if (m.verseNorm.length >= 10 && pageNorm.includes(m.verseNorm)) return true;

  for (let i = 0; i < m.phraseCandidates.length; i++) {
    const cand = m.phraseCandidates[i];
    if (cand.phrase.length >= 12 && pageNorm.includes(cand.phrase)) {
      return true;
    }
  }

  if (pageNorm.includes(m.ayahNumStr)) {
    const hasSurahHint =
      (m.surahShortNorm && pageNorm.includes(m.surahShortNorm)) ||
      pageNorm.includes(m.surahColonAyah);
    if (hasSurahHint) {
      for (let i = 0; i < m.explicitPatterns.length; i++) {
        if (m.explicitPatterns[i].test(pageNorm)) return true;
      }
    }
  }
  return false;
}

function scorePageForVerse(pageNorm: string, m: CompiledVerseMatcher): { score: number; anchor: string } {
  let score = 0;
  let anchor = '';

  if (m.verseNorm.length >= 10 && pageNorm.includes(m.verseNorm)) {
    score += 120;
    anchor = m.verseNorm;
  } else {
    let bestPhraseMatch = '';
    let bestPhraseWords = 0;
    for (const cand of m.phraseCandidates) {
      if (cand.phrase.length >= 12 && pageNorm.includes(cand.phrase)) {
        if (cand.wordCount > bestPhraseWords) {
          bestPhraseWords = cand.wordCount;
          bestPhraseMatch = cand.phrase;
        }
      }
    }
    if (bestPhraseWords > 0) {
      score += 55 + bestPhraseWords * 8;
      anchor = bestPhraseMatch;
    }
  }

  if (pageNorm.includes(m.ayahNumStr)) {
    let explicitHits = 0;
    for (const globalRe of m.explicitGlobalPatterns) {
      globalRe.lastIndex = 0;
      const matches = pageNorm.match(globalRe);
      if (matches && matches.length > 0) {
        explicitHits += matches.length;
      }
    }
    if (explicitHits > 0) {
      score += 75 + Math.min(20, (explicitHits - 1) * 10);
      if (!anchor && m.surahName) {
        anchor = `${m.surahName} ${m.verse.ayah}`;
      }
    }
  }

  if (score === 0) return { score: 0, anchor: '' };

  const keywordHits = m.distinctiveWords.filter((w) => pageNorm.includes(w)).length;
  score += Math.min(25, keywordHits * 4);
  return { score, anchor };
}

/**
 * Matches all PDF pages, optional live forum encyclopedia posts, and owner manual Bayan items
 * that cite or quote a specific verse, strictly ordered by highest relevance (`الأكثر صلة`).
 */
export function findQuotesForVerse(
  verse: QuranVerse,
  pdfDocs: BayanPdfDocument[],
  manualItems: BayanItem[],
  forumPosts: ForumBayanPost[] = []
): MatchedBayanQuote[] {
  const results: MatchedBayanQuote[] = [];
  const matcher = compileVerseMatcher(verse);
  const seenDedupKeys = new Set<string>();

  for (const doc of pdfDocs) {
    for (const page of doc.pages) {
      const pageNorm = page.normalizedText
        ? fromArabicDigits(page.normalizedText)
        : normalizeArabicLoose(page.text);
      if (!pageNorm) continue;

      const { score, anchor } = scorePageForVerse(pageNorm, matcher);
      if (score === 0) continue;

      const { quoteText, snippet } = extractContextQuote(page.text, anchor || matcher.verseNorm);
      const dedupKey = `pdf::${doc.title}::${page.pageNumber}::${snippet.slice(0, 60)}`;
      if (seenDedupKeys.has(dedupKey)) continue;
      seenDedupKeys.add(dedupKey);

      results.push({
        id: `pdf_${doc.id}_p${page.pageNumber}`,
        rank: 0,
        sourceType: 'pdf',
        pdfId: doc.id,
        title: doc.title,
        pageNumber: page.pageNumber,
        quoteText: quoteText || page.text.slice(0, 600),
        snippet: snippet || page.text.slice(0, 160),
        relevanceScore: score,
      });
    }
  }

  // Include live encyclopedia forum posts when provided (i.e. when forumEnabled === true)
  for (const post of forumPosts) {
    const postNorm = post.normalizedText || normalizeArabicLoose(`${post.title}\n${post.text}`);
    if (!postNorm) continue;
    const { score, anchor } = scorePageForVerse(postNorm, matcher);
    if (score === 0) continue;

    const { quoteText, snippet } = extractContextQuote(post.text, anchor || matcher.verseNorm);
    results.push({
      id: `forum_${post.threadId}`,
      rank: 0,
      sourceType: 'forum',
      threadId: post.threadId,
      title: `موسوعة البيان الحية: ${post.title}`,
      quoteText: quoteText || post.text.slice(0, 750),
      snippet: snippet || post.text.slice(0, 170),
      relevanceScore: score + 5,
      sourceUrl: post.url,
    });
  }

  // Include owner-authored manual Bayan items matched to this verse
  for (const item of manualItems) {
    if (
      item.location.surah === verse.surah &&
      (!item.location.ayah || item.location.ayah === verse.ayah)
    ) {
      const exactAyahBonus = item.location.ayah === verse.ayah ? 115 : 85;
      results.push({
        id: `manual_${item.id}`,
        rank: 0,
        sourceType: 'manual',
        title: item.title,
        quoteText: item.text,
        snippet: item.text.slice(0, 170) + (item.text.length > 170 ? '...' : ''),
        relevanceScore: exactAyahBonus,
        sourceUrl: item.sourceUrl,
      });
    }
  }

  // Sort strictly descending by relevanceScore ("الأكثر صلة")
  results.sort((a, b) => {
    if (b.relevanceScore !== a.relevanceScore) return b.relevanceScore - a.relevanceScore;
    if ((a.pageNumber ?? 0) !== (b.pageNumber ?? 0)) return (a.pageNumber ?? 0) - (b.pageNumber ?? 0);
    return a.title.localeCompare(b.title, 'ar');
  });

  // Assign sequential rank numbers 1, 2, 3...
  return results.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

/**
 * Computes which verse IDs ("surah:ayah") within a given surah have at least one matching PDF, forum, or manual quote.
 * Uses fast boolean pre-checks across 13k+ pages.
 */
export function getVerseIdsWithBayanInSurah(
  surahVerses: QuranVerse[],
  pdfDocs: BayanPdfDocument[],
  manualItems: BayanItem[],
  forumPosts: ForumBayanPost[] = []
): Set<string> {
  const matchedIds = new Set<string>();
  if (surahVerses.length === 0) return matchedIds;

  for (const item of manualItems) {
    if (item.location.surah === surahVerses[0].surah) {
      if (item.location.ayah) {
        matchedIds.add(`${item.location.surah}:${item.location.ayah}`);
      } else {
        for (const v of surahVerses) matchedIds.add(v.id);
      }
    }
  }

  const remaining = surahVerses.filter((v) => !matchedIds.has(v.id)).map(compileVerseMatcher);
  if (remaining.length === 0) return matchedIds;

  // Check forum posts first (small set)
  for (const post of forumPosts) {
    const postNorm = post.normalizedText || normalizeArabicLoose(`${post.title}\n${post.text}`);
    if (!postNorm) continue;
    for (let i = remaining.length - 1; i >= 0; i--) {
      if (fastCheckVerseOnPage(postNorm, remaining[i])) {
        matchedIds.add(remaining[i].verse.id);
        remaining.splice(i, 1);
      }
    }
    if (remaining.length === 0) return matchedIds;
  }

  if (pdfDocs.length === 0) return matchedIds;

  const seenDocSignatures = new Set<string>();
  for (const doc of pdfDocs) {
    // Skip scanning identical duplicate volume copies in fast indicator check
    const docSig = `${doc.title}::${doc.totalPages}`;
    if (seenDocSignatures.has(docSig)) continue;
    seenDocSignatures.add(docSig);

    for (const page of doc.pages) {
      const pageNorm = page.normalizedText
        ? fromArabicDigits(page.normalizedText)
        : normalizeArabicLoose(page.text);
      if (!pageNorm) continue;

      for (let i = remaining.length - 1; i >= 0; i--) {
        if (fastCheckVerseOnPage(pageNorm, remaining[i])) {
          matchedIds.add(remaining[i].verse.id);
          remaining.splice(i, 1);
        }
      }
      if (remaining.length === 0) return matchedIds;
    }
  }

  return matchedIds;
}

function extractCenteredExcerpt(pageText: string, queryTerms: string[], maxLen = 1400): string {
  const cleanText = pageText.replace(/\s+/g, ' ').trim();
  if (cleanText.length <= maxLen) return cleanText;
  if (queryTerms.length === 0) return cleanText.slice(0, maxLen);

  const rawWords = cleanText.split(/\s+/);
  let bestPos = 0;
  let bestHits = -1;

  for (let i = 0; i < rawWords.length; i += 12) {
    const windowNorm = normalizeArabicLoose(rawWords.slice(i, i + 45).join(' '));
    let hits = 0;
    for (const term of queryTerms) {
      if (windowNorm.includes(term)) hits++;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestPos = rawWords.slice(0, i).join(' ').length;
    }
  }

  const start = Math.max(0, bestPos - 250);
  const end = Math.min(cleanText.length, start + maxLen);
  return (start > 0 ? '...' : '') + cleanText.slice(start, end).trim() + (end < cleanText.length ? '...' : '');
}

/**
 * Retrieves the top relevant indexed PDF pages for the AI Assistant based on a user query (deduplicating identical pages).
 */
export function retrieveRelevantPdfPagesForQuery(
  query: string,
  pdfDocs: BayanPdfDocument[],
  maxResults = 10
): PdfCitationRef[] {
  if (pdfDocs.length === 0 || !query.trim()) return [];
  const normQuery = normalizeArabicLoose(query);
  const queryTerms = Array.from(
    new Set(normQuery.split(' ').filter((w) => w.length >= 2 && !STOP_WORDS.has(w)))
  );

  const scored: Array<{ ref: PdfCitationRef; score: number }> = [];
  const seenDocPage = new Set<string>();

  for (const doc of pdfDocs) {
    for (const page of doc.pages) {
      const pageNorm = page.normalizedText
        ? fromArabicDigits(page.normalizedText)
        : normalizeArabicLoose(page.text);
      if (!pageNorm) continue;

      let score = 0;
      if (normQuery.length >= 6 && pageNorm.includes(normQuery)) {
        score += 90;
      }
      let distinctHits = 0;
      for (const term of queryTerms) {
        if (pageNorm.includes(term)) {
          distinctHits++;
          score += term.length >= 5 ? 18 : 11;
        }
      }
      if (queryTerms.length >= 2 && distinctHits === queryTerms.length) {
        score += 30;
      }

      if (score > 0) {
        const key = `${doc.title}::${page.pageNumber}`;
        if (seenDocPage.has(key)) continue;
        seenDocPage.add(key);

        scored.push({
          score,
          ref: {
            pdfId: doc.id,
            title: doc.title,
            pageNumber: page.pageNumber,
            excerpt: extractCenteredExcerpt(page.text, queryTerms, 1350),
          },
        });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxResults).map((s) => s.ref);
}

/**
 * Extracts normalized query keywords suitable for both PDF & live forum search.
 */
export function extractSearchKeywords(query: string): string[] {
  const normQuery = normalizeArabicLoose(query);
  return Array.from(
    new Set(normQuery.split(' ').filter((w) => w.length >= 2 && !STOP_WORDS.has(w)))
  );
}

/**
 * Retrieves top relevant live forum encyclopedia posts for the AI Assistant when `forumEnabled === true`.
 */
export function retrieveRelevantForumPostsForQuery(
  query: string,
  forumPosts: ForumBayanPost[],
  maxResults = 6
): ForumCitationRef[] {
  if (forumPosts.length === 0 || !query.trim()) return [];
  const normQuery = normalizeArabicLoose(query);
  const queryTerms = extractSearchKeywords(query);
  const scored: Array<{ ref: ForumCitationRef; score: number }> = [];

  for (const post of forumPosts) {
    const postNorm = post.normalizedText || normalizeArabicLoose(`${post.title}\n${post.text}`);
    if (!postNorm) continue;

    let score = 0;
    if (normQuery.length >= 6 && postNorm.includes(normQuery)) {
      score += 95;
    }
    const titleNorm = normalizeArabicLoose(post.title);
    let distinctHits = 0;
    for (const term of queryTerms) {
      if (titleNorm.includes(term)) {
        score += 22;
      }
      if (postNorm.includes(term)) {
        distinctHits++;
        score += term.length >= 5 ? 16 : 10;
      }
    }
    if (queryTerms.length >= 2 && distinctHits === queryTerms.length) {
      score += 32;
    }

    if (score > 0) {
      scored.push({
        score,
        ref: {
          threadId: post.threadId,
          title: post.title,
          url: post.url,
          excerpt: extractCenteredExcerpt(post.text, queryTerms, 1350),
        },
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxResults).map((s) => s.ref);
}

