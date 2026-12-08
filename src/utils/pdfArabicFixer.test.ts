import test from 'node:test';
import assert from 'node:assert/strict';
import {
  expandPuaAndNormalizeArabic,
  extractBayanVolumeMetadata,
  extractCleanPageTextFromOps,
  fixVisualArabicLine,
} from './pdfArabicFixer';

test('fixVisualArabicLine converts visual-LTR mPDF PUA Arabic into clean logical RTL', () => {
  // Visual-LTR representation of: "الإمام ناصر محمد اليماني"
  // Logical: ا ل إ م ا م   ن ا ص ر   م ح م د   ا ل ي م ا ن ي
  // With PUA ligatures: صر = E0E9, مح = E03D, لي = E0F6, ني = E052
  const visual = '\uE052\uFE8E\uFEE4\uE0F6\uFE8E \uFEAA\uFEE3\uE03D \uE0E9\uFE8E\uFEE7 \uFEE1\uFE8E\uFEE3\uFE87\uFEDF\uFE8D';
  const fixed = fixVisualArabicLine(visual);
  assert.equal(fixed, 'الإمام ناصر محمد اليماني');
});

test('fixVisualArabicLine preserves multi-digit Arabic-Indic and ASCII numbers while flipping verse medallions', () => {
  // Visual-LTR for "قال تعالى ﴿٥٠﴾" -> ﴿ + ٥٠ + ﴾ reversed segments
  const visual = '\uFD3F\u0665\u0660\uFD3E \uE09C\uFE8E\uFECB\uFE98 \uFEDD\uFE8E\uFED7';
  const fixed = fixVisualArabicLine(visual);
  assert.equal(fixed, 'قال تعالى ﴿٥٠﴾');
});

test('expandPuaAndNormalizeArabic avoids double-alef on Allah ligature and converts double ornate brackets', () => {
  assert.equal(expandPuaAndNormalizeArabic('ا\uFDF2 الرحمن'), 'الله الرحمن');
  assert.equal(expandPuaAndNormalizeArabic('\uFD3F٢٥\uFD3F'), '\uFD3F٢٥\uFD3E');
});

test('fixVisualArabicLine keeps already-logical Unicode Arabic intact', () => {
  const logical = 'بسم الله الرحمن الرحيم — سورة البقرة آية ٢٥٥';
  assert.equal(fixVisualArabicLine(logical), logical);
});

test('extractCleanPageTextFromOps groups runs by baseline y and merges close fragments without splitting words', () => {
  const OPS = {
    save: 1,
    restore: 2,
    transform: 3,
    beginText: 4,
    setFont: 5,
    setLeading: 6,
    setTextMatrix: 7,
    moveText: 8,
    setLeadingMoveText: 9,
    nextLine: 10,
    showText: 11,
    showSpacedText: 12,
    nextLineShowText: 13,
  };

  // Emit two words visually LTR on y=700, split with a 0.5pt kerning gap inside a word and a 10pt word gap
  const ops = {
    fnArray: [
      OPS.beginText,
      OPS.setFont,
      OPS.setTextMatrix,
      OPS.showText, // "دم" at x=100
      OPS.setTextMatrix,
      OPS.showText, // PUA "مح" (E03D) at x=120.5 (sub-word gap after 20pt width!)
      OPS.setTextMatrix,
      OPS.showText, // "رصان" at x=150 (word gap > 2.2pt)
    ],
    argsArray: [
      [],
      ['F2', 14],
      [1, 0, 0, 1, 100, 700],
      [[{ unicode: '\uFEAA\uFEE3', width: 1428 }]], // width = 1.428 * 14 = ~20pt -> endX = 120
      [1, 0, 0, 1, 120.5, 700],
      [[{ unicode: '\uE03D', width: 1000 }]], // endX = 134.5
      [1, 0, 0, 1, 150, 700],
      [[{ unicode: '\uE0E9\uFE8E\uFEE7', width: 1400 }]],
    ],
  };

  const text = extractCleanPageTextFromOps(ops, OPS);
  assert.equal(text, 'ناصر محمد');
});

test('extractBayanVolumeMetadata parses series title, year, and statement count from page 1', () => {
  const page1 = 'سلسلة بيانات عام ٢٠٢٦ م\nعدد البيانات في هذا الكتاب : ٤٣ بيان\nتاريخ طباعة الكتاب : 26-10-01';
  const meta = extractBayanVolumeMetadata(page1, 'book.pdf');
  assert.equal(meta.year, 2026);
  assert.equal(meta.statementCount, 43);
  assert.ok(meta.title.includes('سلسلة بيانات عام ٢٠٢٦ م'));
});
