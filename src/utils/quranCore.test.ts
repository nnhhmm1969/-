import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  SURAH_METADATA,
  JUZ_METADATA,
  HIZB_METADATA,
  getJuzForVerse,
  getHizbForVerse,
} from '../data/mushafMetadata';
import {
  stripDiacriticsForSearch,
  segmentArabicWordLetters,
  tokenizeAyahWords,
  parseVerseQueryReference,
  toArabicDigits,
} from './arabicText';
import {
  decodeQuranFileBytes,
  parseAndValidateQuranText,
  EXPECTED_SURAH_COUNT,
  EXPECTED_AYAH_COUNT,
} from './quranParser';
import { searchQuranExact, verifyRecommendedReferences } from './searchEngine';
import {
  buildSurahWordTimeline,
  findActiveWordAtTime,
  getSeekTimeForTarget,
} from './audioSync';
import {
  findQuotesForVerse,
  retrieveRelevantPdfPagesForQuery,
} from './bayanMatcher';
import { ISLAM_SOBHI_SURAH_AUDIO } from '../data/islamSobhiAudio';
import type { BayanPdfDocument } from '../types';

function buildStructuralFixture(): string {
  const lines = [
    '# Quran Uthmani Test Fixture',
    '# Copyright (C) 2007-2024 Tanzil Project',
    '# Source: https://tanzil.net',
  ];
  for (const s of SURAH_METADATA) {
    for (let a = 1; a <= s.ayahCount; a++) {
      // Synthetic non-Quran test tokens with Arabic diacritics & waqf mark on ayah 1
      const token = a === 1 ? `نَصُّ ٱللَّهِ قِيَاسِيٌّ ۖ ${s.number}_${a}` : `سِجِلٌّ تَجْرِيبِيٌّ ${s.number}_${a}`;
      lines.push(`${s.number}|${a}|${token}`);
    }
  }
  return lines.join('\n');
}

test('Mushaf metadata covers 114 surahs totaling 6236 ayahs, 30 ajza, and 60 ahzab', () => {
  assert.equal(SURAH_METADATA.length, 114);
  const totalAyahs = SURAH_METADATA.reduce((sum, s) => sum + s.ayahCount, 0);
  assert.equal(totalAyahs, 6236);

  assert.equal(JUZ_METADATA.length, 30);
  for (let i = 1; i < JUZ_METADATA.length; i++) {
    const prev = JUZ_METADATA[i - 1];
    const curr = JUZ_METADATA[i];
    assert.ok(
      curr.startSurah > prev.startSurah ||
        (curr.startSurah === prev.startSurah && curr.startAyah > prev.startAyah),
      `Juz ${curr.juz} must follow Juz ${prev.juz}`
    );
  }

  assert.equal(HIZB_METADATA.length, 60);
  for (let i = 1; i < HIZB_METADATA.length; i++) {
    const prev = HIZB_METADATA[i - 1];
    const curr = HIZB_METADATA[i];
    assert.ok(
      curr.startSurah > prev.startSurah ||
        (curr.startSurah === prev.startSurah && curr.startAyah > prev.startAyah),
      `Hizb ${curr.hizb} must follow Hizb ${prev.hizb}`
    );
  }

  assert.equal(getJuzForVerse(1, 1), 1);
  assert.equal(getJuzForVerse(2, 142), 2);
  assert.equal(getJuzForVerse(78, 1), 30);
  assert.equal(getHizbForVerse(2, 75), 2);
});

test('Quran parser rejects incomplete or duplicate files and validates complete 114/6236 files', () => {
  const incomplete = parseAndValidateQuranText('# Tanzil\n1|1|نص اختبار\n1|2|نص آخر');
  assert.equal(incomplete.status, 'invalid');
  assert.equal(incomplete.validation.valid, false);
  assert.ok(incomplete.validation.errors.length > 0);

  const validRaw = buildStructuralFixture();
  const valid = parseAndValidateQuranText(validRaw);
  assert.equal(valid.status, 'valid');
  assert.equal(valid.validation.valid, true);
  assert.equal(valid.validation.surahCount, EXPECTED_SURAH_COUNT);
  assert.equal(valid.validation.ayahCount, EXPECTED_AYAH_COUNT);
  assert.equal(valid.validation.uniqueIdCount, EXPECTED_AYAH_COUNT);
  assert.ok(valid.copyrightNotice.some((c) => c.includes('Tanzil Project')));
  // Verbatim diacritics & waqf mark preserved on text, while searchText has no diacritics
  assert.ok(valid.verses[0].text.includes('ۖ'));
  assert.ok(!valid.verses[0].searchText.includes('ۖ'));

  // Duplicate ID rejection
  const duplicateRaw = validRaw + '\n1|1|مكرر';
  const dup = parseAndValidateQuranText(duplicateRaw);
  assert.equal(dup.status, 'invalid');
  assert.equal(dup.validation.valid, false);
});

test('Arabic text utilities preserve letter+diacritic units and whole-word divine name detection', () => {
  assert.equal(stripDiacriticsForSearch('بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ'), 'بسم الله الرحمن');

  const letters = segmentArabicWordLetters('ذَٰلِكَ');
  assert.equal(letters.length, 3);
  assert.equal(letters[0], 'ذَٰ');
  assert.equal(letters[1], 'لِ');
  assert.equal(letters[2], 'كَ');

  const tokens = tokenizeAyahWords('قَالَ ٱللَّهُ ۖ لِلَّهِ');
  assert.equal(tokens[0].isDivineName, false);
  assert.equal(tokens[1].isDivineName, true);
  assert.equal(tokens[1].word, 'ٱللَّهُ'); // intact word preserved
  assert.equal(tokens[2].isStandaloneWaqf, true);
  assert.equal(tokens[3].isDivineName, true);

  assert.deepEqual(parseVerseQueryReference('البقرة 255', SURAH_METADATA), { surah: 2, ayah: 255 });
  assert.deepEqual(parseVerseQueryReference('2:255', SURAH_METADATA), { surah: 2, ayah: 255 });
  assert.deepEqual(parseVerseQueryReference('سورة الفاتحة آية ١', SURAH_METADATA), { surah: 1, ayah: 1 });
  assert.equal(toArabicDigits(255), '٢٥٥');
});

test('Search engine matches un-diacritized queries and filters unverified references', () => {
  const parsed = parseAndValidateQuranText(buildStructuralFixture());
  assert.equal(parsed.status, 'valid');

  const exactByRef = searchQuranExact(parsed.verses, 'البقرة 1', SURAH_METADATA);
  assert.equal(exactByRef.length, 1);
  assert.equal(exactByRef[0].surah, 2);
  assert.equal(exactByRef[0].ayah, 1);

  const exactByText = searchQuranExact(parsed.verses, 'قياسي', SURAH_METADATA);
  assert.equal(exactByText.length, 114);
  assert.ok(exactByText[0].text.includes('قِيَاسِيٌّ')); // verbatim diacritics returned

  const verseMap = new Map(parsed.verses.map((v) => [v.id, v]));
  const verified = verifyRecommendedReferences(
    [
      { surah: 1, ayah: 1, reason: 'مرجع صحيح' },
      { surah: 1, ayah: 999, reason: 'مرجع غير موجود' },
      { surah: 115, ayah: 1, reason: 'سورة غير موجودة' },
    ],
    verseMap,
    SURAH_METADATA
  );
  assert.equal(verified.length, 1);
  assert.equal(verified[0].id, '1:1');
  assert.equal(verified[0].kind, 'related');
});

test('Attached Windows-1256 Quran file decodes and validates 114 surahs and 6236 unique ayahs', () => {
  const rawBytes = new Uint8Array(
    fs.readFileSync('public/assets/aistudio/______________c95db30f.TXT')
  );
  const decoded = decodeQuranFileBytes(rawBytes);
  const parsed = parseAndValidateQuranText(decoded);
  assert.equal(parsed.status, 'valid');
  assert.equal(parsed.validation.surahCount, 114);
  assert.equal(parsed.validation.ayahCount, 6236);
  assert.equal(parsed.validation.uniqueIdCount, 6236);
});

test('Islam Sobhi audio catalog covers all 114 surahs and word-sync timeline maps monotonic timestamps', () => {
  for (let s = 1; s <= 114; s++) {
    assert.ok(ISLAM_SOBHI_SURAH_AUDIO[s]?.url.startsWith('https://media.way2quran.com/islam-sobhi/'));
    assert.ok(ISLAM_SOBHI_SURAH_AUDIO[s]?.durationSec > 0);
  }

  const parsed = parseAndValidateQuranText(buildStructuralFixture());
  const surah1 = parsed.verses.filter((v) => v.surah === 1);
  const timeline = buildSurahWordTimeline(surah1, 43, 0);
  assert.ok(timeline.length > 0);
  assert.equal(timeline[0].ayah, 1);
  assert.equal(timeline[0].startSec, 0);
  assert.equal(timeline[timeline.length - 1].endSec, 43);

  for (let i = 1; i < timeline.length; i++) {
    assert.ok(timeline[i].startSec >= timeline[i - 1].startSec);
  }

  const seekAyah3 = getSeekTimeForTarget(timeline, 3);
  const activeAtSeek = findActiveWordAtTime(timeline, seekAyah3 + 0.01);
  assert.equal(activeAtSeek?.ayah, 3);
});

test('PDF matcher ranks quotes by relevance and retrieves relevant pages for AI assistant', () => {
  const parsed = parseAndValidateQuranText(
    decodeQuranFileBytes(
      new Uint8Array(fs.readFileSync('public/assets/aistudio/______________c95db30f.TXT'))
    )
  );
  const verse2255 = parsed.verses.find((v) => v.id === '2:255')!;
  assert.ok(verse2255);

  const mockPdfs: BayanPdfDocument[] = [
    {
      id: 'pdf_1',
      title: 'بيان آية الكرسي',
      fileName: 'bayan.pdf',
      totalPages: 2,
      uploadedAt: '2026-12-08T00:00:00Z',
      pages: [
        {
          pageNumber: 1,
          text: 'في هذه الصفحة شرح عام حول سورة البقرة آية ٢٥٥ في التوحيد.',
          normalizedText: stripDiacriticsForSearch('في هذه الصفحة شرح عام حول سورة البقرة آية ٢٥٥ في التوحيد.'),
        },
        {
          pageNumber: 2,
          text: 'تفسير قوله تعالى: الله لا إله إلا هو الحي القيوم لا تأخذه سنة ولا نوم — البقرة ٢٥٥: هذا بيان عظيم في قيومية الله.',
          normalizedText: stripDiacriticsForSearch(
            'تفسير قوله تعالى: الله لا إله إلا هو الحي القيوم لا تأخذه سنة ولا نوم — البقرة ٢٥٥: هذا بيان عظيم في قيومية الله.'
          ),
        },
      ],
    },
  ];

  const quotes = findQuotesForVerse(verse2255, mockPdfs, []);
  assert.equal(quotes.length, 2);
  assert.equal(quotes[0].rank, 1);
  assert.equal(quotes[1].rank, 2);
  // Page 2 has both the verbatim verse text AND explicit reference -> highest relevance!
  assert.equal(quotes[0].pageNumber, 2);
  assert.ok(quotes[0].relevanceScore > quotes[1].relevanceScore);

  const aiRefs = retrieveRelevantPdfPagesForQuery('ما معنى الحي القيوم؟', mockPdfs);
  assert.equal(aiRefs.length, 1);
  assert.equal(aiRefs[0].pageNumber, 2);
});

