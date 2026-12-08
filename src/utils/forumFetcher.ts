import type { ForumBayanPost } from '../types';
import { fromArabicDigits, stripDiacriticsForSearch } from './arabicText';

export const FIXED_ENCYCLOPEDIA_URL = 'https://nasser-alyamani.org/forumdisplay.php?f=33';
export const FIXED_ENCYCLOPEDIA_TITLE =
  'موسوعة البيان الحق للقرآن — منتدى الإمام ناصر محمد اليماني';

const ALLOWED_FORUM_HOSTS = new Set(['nasser-alyamani.org', 'www.nasser-alyamani.org']);

export interface ParsedForumThreadSummary {
  threadId: string;
  title: string;
  url: string;
}

/**
 * Validates that a link is safe for rendering (`http:` / `https:` only, no `javascript:` or `data:`).
 */
export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Validates and canonicalizes a forum URL for server-side fetching against strict SSRF allowlist.
 * Only allows https://nasser-alyamani.org (and www.nasser-alyamani.org).
 */
export function validateAllowedForumFetchUrl(rawUrl: string): URL | null {
  try {
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_FORUM_HOSTS.has(host)) return null;
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    parsed.protocol = 'https:';
    return parsed;
  } catch {
    return null;
  }
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

export function stripHtmlToText(html: string): string {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const withBreaks = withoutScripts
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, '\n');
  const plain = decodeHtmlEntities(withBreaks.replace(/<[^>]+>/g, ' '));
  return plain
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

export function normalizeForumText(text: string): string {
  return stripDiacriticsForSearch(fromArabicDigits(text))
    .replace(/[^\u0621-\u064Aa-zA-Z0-9:\/\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts ordered unique thread summaries from vBulletin `forumdisplay.php?f=33` HTML.
 */
export function parseForumThreadListHtml(html: string): ParsedForumThreadSummary[] {
  const seen = new Set<string>();
  const results: ParsedForumThreadSummary[] = [];

  // Primary vBulletin thread title links: id="thread_title_<id>"
  const titleRegex = /<a[^>]+href="([^"]*showthread\.php\?[^"]*t=(\d+)[^"]*)"[^>]*id="thread_title_\2"[^>]*>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(titleRegex)) {
    const threadId = match[2];
    const title = stripHtmlToText(match[3]).replace(/\s+/g, ' ').trim();
    if (!threadId || !title || title.length < 3 || seen.has(threadId)) continue;
    seen.add(threadId);
    results.push({
      threadId,
      title,
      url: `https://nasser-alyamani.org/showthread.php?t=${threadId}`,
    });
  }

  // Fallback for any other showthread.php?t=<id> title links (e.g. sticky or different attribute order)
  const genericRegex = /<a[^>]+id="thread_title_(\d+)"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(genericRegex)) {
    const threadId = match[1];
    const title = stripHtmlToText(match[3]).replace(/\s+/g, ' ').trim();
    if (!threadId || !title || title.length < 3 || seen.has(threadId)) continue;
    seen.add(threadId);
    results.push({
      threadId,
      title,
      url: `https://nasser-alyamani.org/showthread.php?t=${threadId}`,
    });
  }

  return results;
}

/**
 * Extracts the main Bayan post body from a vBulletin `showthread.php?t=...` HTML page.
 */
export function parseThreadFirstPostHtml(html: string): { title?: string; bodyText: string } {
  let title: string | undefined;
  const h1Match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (h1Match) {
    title = stripHtmlToText(h1Match[1]).replace(/\s*-\s*منتديات.*$/, '').trim() || undefined;
  }

  const postMatch = html.match(
    /<div[^>]+id="post_message_\d+"[^>]*>([\s\S]*?)<\/div>(?:\s*<!--\s*\/ message|[\s\S]*?<\/td>)/i
  );
  if (postMatch) {
    return { title, bodyText: stripHtmlToText(postMatch[1]) };
  }

  // Fallback: looser post_message_ block match up to next </div
  const looseMatch = html.match(/id="post_message_\d+"[^>]*>([\s\S]{40,24000}?)(?:<\/td>|<div[^>]+class="[^"]*signature)/i);
  if (looseMatch) {
    return { title, bodyText: stripHtmlToText(looseMatch[1]) };
  }

  return { title, bodyText: '' };
}

async function fetchHtmlSafely(url: URL, timeoutMs = 8000): Promise<string | null> {
  try {
    const res = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': 'QuranBayanReader/1.0 (+https://nasser-alyamani.org)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ar,en;q=0.8',
      },
    });
    if (!res.ok) return null;
    // Ensure final URL after redirects still belongs to allowed host
    if (!validateAllowedForumFetchUrl(res.url || url.toString())) return null;
    return await res.text();
  } catch {
    return null;
  }
}

/**
 * Fetches latest forum threads from `forumdisplay.php?f=33` pages and pulls full text
 * for new/un-cached threads up to `maxThreadFetches`.
 */
export async function syncLiveForumEncyclopedia(
  forumUrl: string,
  existingPosts: ForumBayanPost[],
  options: { maxListPages?: number; maxThreadFetches?: number } = {}
): Promise<{
  posts: ForumBayanPost[];
  fetchedNewCount: number;
  discoveredThreadCount: number;
  reachable: boolean;
}> {
  const safeBase = validateAllowedForumFetchUrl(forumUrl || FIXED_ENCYCLOPEDIA_URL);
  if (!safeBase) {
    return {
      posts: existingPosts,
      fetchedNewCount: 0,
      discoveredThreadCount: 0,
      reachable: false,
    };
  }

  const maxListPages = options.maxListPages ?? 3;
  const maxThreadFetches = options.maxThreadFetches ?? 16;

  const discovered: ParsedForumThreadSummary[] = [];
  const seenDiscovered = new Set<string>();
  let anyPageLoaded = false;

  for (let page = 1; page <= maxListPages; page++) {
    const listUrl = new URL(safeBase.toString());
    if (page > 1) {
      listUrl.searchParams.set('order', 'desc');
      listUrl.searchParams.set('page', String(page));
    }
    const html = await fetchHtmlSafely(listUrl, 8000);
    if (!html) continue;
    anyPageLoaded = true;
    const threads = parseForumThreadListHtml(html);
    for (const t of threads) {
      if (!seenDiscovered.has(t.threadId)) {
        seenDiscovered.add(t.threadId);
        discovered.push(t);
      }
    }
  }

  if (!anyPageLoaded) {
    return {
      posts: existingPosts,
      fetchedNewCount: 0,
      discoveredThreadCount: 0,
      reachable: false,
    };
  }

  const postMap = new Map<string, ForumBayanPost>(existingPosts.map((p) => [p.threadId, p]));
  const toFetch = discovered.filter((t) => !postMap.has(t.threadId)).slice(0, maxThreadFetches);

  let fetchedNewCount = 0;
  // Fetch in small batches of 4 for speed without overloading forum
  for (let i = 0; i < toFetch.length; i += 4) {
    const batch = toFetch.slice(i, i + 4);
    const batchResults = await Promise.all(
      batch.map(async (item) => {
        const tUrl = validateAllowedForumFetchUrl(item.url);
        if (!tUrl) return null;
        const tHtml = await fetchHtmlSafely(tUrl, 8000);
        if (!tHtml) return null;
        const parsed = parseThreadFirstPostHtml(tHtml);
        const combinedText = parsed.bodyText || item.title;
        const post: ForumBayanPost = {
          threadId: item.threadId,
          title: item.title,
          url: item.url,
          text: combinedText,
          normalizedText: normalizeForumText(`${item.title}\n${combinedText}`),
          fetchedAt: new Date().toISOString(),
        };
        return post;
      })
    );

    for (const p of batchResults) {
      if (p) {
        postMap.set(p.threadId, p);
        fetchedNewCount++;
      }
    }
  }

  // Also ensure any remaining discovered titles exist at least as title-indexed stubs if beyond maxThreadFetches
  for (const item of discovered) {
    if (!postMap.has(item.threadId)) {
      postMap.set(item.threadId, {
        threadId: item.threadId,
        title: item.title,
        url: item.url,
        text: item.title,
        normalizedText: normalizeForumText(item.title),
        fetchedAt: '',
      });
    }
  }

  const merged = Array.from(postMap.values()).sort((a, b) => Number(b.threadId) - Number(a.threadId));
  return {
    posts: merged,
    fetchedNewCount,
    discoveredThreadCount: discovered.length,
    reachable: true,
  };
}

/**
 * For a specific AI or Verse query when `forumEnabled` is ON, hydrates the full body of top
 * title-matched stub threads on demand so live encyclopedia answers include full post content.
 */
export async function hydrateMatchingForumPostsOnDemand(
  queryTerms: string[],
  posts: ForumBayanPost[],
  maxHydrate = 4
): Promise<{ posts: ForumBayanPost[]; updated: boolean }> {
  if (queryTerms.length === 0 || posts.length === 0) return { posts, updated: false };

  const candidates = posts
    .filter((p) => !p.fetchedAt) // stub only (body not yet fetched)
    .map((p) => {
      const titleNorm = normalizeForumText(p.title);
      let hits = 0;
      for (const term of queryTerms) {
        if (titleNorm.includes(term)) hits++;
      }
      return { post: p, hits };
    })
    .filter((c) => c.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, maxHydrate);

  if (candidates.length === 0) return { posts, updated: false };

  const map = new Map<string, ForumBayanPost>(posts.map((p) => [p.threadId, p]));
  let updated = false;

  await Promise.all(
    candidates.map(async ({ post }) => {
      const url = validateAllowedForumFetchUrl(post.url);
      if (!url) return;
      const html = await fetchHtmlSafely(url, 6000);
      if (!html) return;
      const parsed = parseThreadFirstPostHtml(html);
      if (parsed.bodyText) {
        map.set(post.threadId, {
          ...post,
          text: parsed.bodyText,
          normalizedText: normalizeForumText(`${post.title}\n${parsed.bodyText}`),
          fetchedAt: new Date().toISOString(),
        });
        updated = true;
      }
    })
  );

  return {
    posts: Array.from(map.values()).sort((a, b) => Number(b.threadId) - Number(a.threadId)),
    updated,
  };
}
