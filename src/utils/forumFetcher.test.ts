import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIXED_ENCYCLOPEDIA_URL,
  isSafeHttpUrl,
  parseForumThreadListHtml,
  parseThreadFirstPostHtml,
  validateAllowedForumFetchUrl,
} from './forumFetcher';

test('validateAllowedForumFetchUrl enforces allowlist and blocks SSRF/unsafe schemes', () => {
  const valid = validateAllowedForumFetchUrl(FIXED_ENCYCLOPEDIA_URL);
  assert.ok(valid);
  assert.equal(valid.hostname, 'nasser-alyamani.org');
  assert.equal(valid.protocol, 'https:');

  // Blocks arbitrary external/internal hosts and unsafe schemes
  assert.equal(validateAllowedForumFetchUrl('http://127.0.0.1:3000/secret'), null);
  assert.equal(validateAllowedForumFetchUrl('http://169.254.169.254/latest/meta-data/'), null);
  assert.equal(validateAllowedForumFetchUrl('https://evil.example.com/forumdisplay.php?f=33'), null);
  assert.equal(validateAllowedForumFetchUrl('javascript:alert(1)'), null);

  assert.equal(isSafeHttpUrl('https://nasser-alyamani.org/showthread.php?t=51597'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
});

test('parseForumThreadListHtml extracts clean Arabic thread titles and canonical links', () => {
  const mockHtml = `
    <html><body>
      <a href="showthread.php?t=52386&amp;s=abc" id="thread_title_52386">فارتَقِب إنَّهُم مُرتَقِبُون؛ <b>آية الدخان</b></a>
      <a id="thread_title_51597" href="showthread.php?t=51597">سوف تُدرِكُ الشَّمسُ القَمرَ &quot;بيان الحق&quot;</a>
      <a href="showthread.php?t=52386" id="thread_title_52386">مكرر</a>
    </body></html>
  `;

  const threads = parseForumThreadListHtml(mockHtml);
  assert.equal(threads.length, 2);
  assert.equal(threads[0].threadId, '52386');
  assert.equal(threads[0].url, 'https://nasser-alyamani.org/showthread.php?t=52386');
  assert.ok(threads[0].title.includes('فارتَقِب'));
  assert.equal(threads[1].threadId, '51597');
  assert.ok(threads[1].title.includes('"بيان الحق"'));
});

test('parseThreadFirstPostHtml extracts first post Arabic body and removes script/html tags', () => {
  const mockThreadHtml = `
    <html>
      <head><title>بيان آية الكرسي - منتديات البشرى</title></head>
      <body>
        <td class="alt1">
          <div id="post_message_470546">
            بسم الله الرحمن الرحيم<br />
            <script>alert('xss')</script>
            تفسير قوله تعالى &laquo;اللَّهُ لَا إِلَهَ إِلَّا هُوَ&raquo; [البقرة:255].
          </div>
        </td>
      </body>
    </html>
  `;

  const parsed = parseThreadFirstPostHtml(mockThreadHtml);
  assert.ok(parsed.bodyText.includes('بسم الله الرحمن الرحيم'));
  assert.ok(parsed.bodyText.includes('[البقرة:255]'));
  assert.ok(!parsed.bodyText.includes('alert'));
  assert.ok(!parsed.bodyText.includes('<script'));
});
