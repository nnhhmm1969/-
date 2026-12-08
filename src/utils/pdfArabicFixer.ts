import { fromArabicDigits, stripDiacriticsForSearch } from './arabicText';

/**
 * Complete mPDF (KFGQPCUthmanTahaNaskh & XBRiyaz) Private Use Area (PUA) glyph map.
 * Verified against embedded TTF post/cmap tables, visual glyph sheet renders, and Bayan corpora.
 */
export const MPDF_PUA_MAP: Record<number, string> = {
  // Shadda / combining marks & special ligatures (E007..E015)
  0xe007: '\u0651', // shadda
  0xe008: '\u0651\u064d', // shadda + kasratan
  0xe009: '\u0651\u064c', // shadda + dammatan
  0xe00a: '\u0651', // shadda
  0xe00b: '\u0651\u064f', // shadda + damma
  0xe00c: '\u0651\u0670', // shadda + superscript alef
  0xe00d: '\u0651\u0650', // shadda + kasra
  0xe00e: '\u0670\u0653', // superscript alef + maddah
  0xe00f: '\u0628\u0650\u0633\u0652\u0645\u0650', // بِسْمِ
  0xe010: '\u0627\u0644\u0644\u0651\u064e\u0647\u064f\u0645\u0651\u064e', // اللَّهُمَّ
  0xe011: '\u0625\u0644\u0670\u0647', // إلٰه
  0xe012: '\u062c', // جـ
  0xe013: '\u062d', // حـ
  0xe014: '\u062e', // خـ
  0xe015: '\u0647\u0640', // هـ (Hijri symbol)

  // Initial + Jeem/Hah/Khah family (E017..E03E)
  0xe017: 'بج',
  0xe018: 'پج',
  0xe019: 'تج',
  0xe01a: 'ٹج',
  0xe01b: 'ثج',
  0xe01c: 'نج',
  0xe01d: 'يج',
  0xe01e: 'ئج',
  0xe01f: 'بچ',
  0xe020: 'پچ',
  0xe021: 'تچ',
  0xe022: 'ٹچ',
  0xe023: 'ثچ',
  0xe024: 'نچ',
  0xe025: 'يچ',
  0xe026: 'ئچ',
  0xe027: 'بح',
  0xe028: 'پح',
  0xe029: 'تح',
  0xe02a: 'ٹح',
  0xe02b: 'ثح',
  0xe02c: 'نح',
  0xe02d: 'يح',
  0xe02e: 'ئح',
  0xe02f: 'بخ',
  0xe030: 'پخ',
  0xe031: 'تخ',
  0xe032: 'ٹخ',
  0xe033: 'ثخ',
  0xe034: 'نخ',
  0xe035: 'يخ',
  0xe036: 'ئخ',
  0xe037: 'لج',
  0xe038: 'لچ',
  0xe039: 'لح',
  0xe03a: 'لخ',
  0xe03b: 'مج',
  0xe03c: 'مچ',
  0xe03d: 'مح',
  0xe03e: 'مخ',

  // Meem / Heh ligatures (E03F..E045)
  0xe03f: 'جم',
  0xe040: 'چم',
  0xe041: 'حم',
  0xe042: 'خم',
  0xe043: 'لم',
  0xe044: 'مم',
  0xe045: 'له',

  // Alef Maqsura / Yeh ligatures (E047..E0A7)
  0xe047: 'بى',
  0xe048: 'پى',
  0xe049: 'تى',
  0xe04a: 'ثى',
  0xe04b: 'بى',
  0xe04c: 'نى',
  0xe04d: 'يى',
  0xe04e: 'ئى',
  0xe04f: 'ئى',
  0xe050: 'تي',
  0xe051: 'ثي',
  0xe052: 'ني',
  0xe053: 'يي',
  0xe054: 'ئي',
  0xe055: 'بى',
  0xe056: 'بى',
  0xe057: 'ثى',
  0xe058: 'تى',
  0xe059: 'پى',
  0xe05a: 'ثى',
  0xe05b: 'نى',
  0xe05c: 'يي',
  0xe05d: 'ئى',
  0xe05e: 'بي',
  0xe05f: 'تي',
  0xe060: 'ثي',
  0xe061: 'ني',
  0xe062: 'يي',
  0xe063: 'ئي',
  0xe064: 'جى',
  0xe065: 'چى',
  0xe066: 'حى',
  0xe067: 'خى',
  0xe068: 'جي',
  0xe069: 'حي',
  0xe06a: 'خي',
  0xe06b: 'جي',
  0xe06c: 'حى',
  0xe06d: 'حى',
  0xe06e: 'خى',
  0xe06f: 'جي',
  0xe070: 'حي',
  0xe071: 'خي',
  0xe072: 'سى',
  0xe073: 'شي',
  0xe074: 'سي',
  0xe075: 'شي',
  0xe076: 'سى',
  0xe077: 'شى',
  0xe078: 'سي',
  0xe079: 'شي',
  0xe07a: 'صى',
  0xe07b: 'ضى',
  0xe07c: 'صي',
  0xe07d: 'ضي',
  0xe07e: 'صى',
  0xe07f: 'ضى',
  0xe080: 'صي',
  0xe081: 'ضي',
  0xe082: 'طى',
  0xe083: 'ظى',
  0xe084: 'طي',
  0xe085: 'ظي',
  0xe086: 'عى',
  0xe087: 'غى',
  0xe088: 'عي',
  0xe089: 'غي',
  0xe08a: 'عى',
  0xe08b: 'غى',
  0xe08c: 'عي',
  0xe08d: 'غي',
  0xe08e: 'فى',
  0xe08f: 'في',
  0xe090: 'قى',
  0xe091: 'قي',
  0xe092: 'فى',
  0xe093: 'في',
  0xe094: 'قى',
  0xe095: 'قي',
  0xe096: 'كى',
  0xe097: 'كي',
  0xe098: 'گى',
  0xe099: 'كي',
  0xe09a: 'كي',
  0xe09b: 'گي',
  0xe09c: 'لى',
  0xe09d: 'لي',
  0xe09e: 'لى',
  0xe09f: 'لي',
  0xe0a0: 'مى',
  0xe0a1: 'مي',
  0xe0a2: 'مى',
  0xe0a3: 'مي',
  0xe0a4: 'هى',
  0xe0a5: 'هي',
  0xe0a6: 'هي',
  0xe0a7: 'هي',

  // Reh / Zain / Noon / Seen / Kaf / Lam ligatures (E0A9..E0FE)
  0xe0a9: 'بر',
  0xe0aa: 'پر',
  0xe0ab: 'تر',
  0xe0ac: 'ٹر',
  0xe0ad: 'ثر',
  0xe0ae: 'نر',
  0xe0af: 'ير',
  0xe0b0: 'ئر',
  0xe0b1: 'بڑ',
  0xe0b2: 'پڑ',
  0xe0b3: 'تڑ',
  0xe0b4: 'ٹڑ',
  0xe0b5: 'ثڑ',
  0xe0b6: 'نڑ',
  0xe0b7: 'يڑ',
  0xe0b8: 'ئڑ',
  0xe0b9: 'بز',
  0xe0ba: 'پز',
  0xe0bb: 'تز',
  0xe0bc: 'ٹز',
  0xe0bd: 'ثز',
  0xe0be: 'نز',
  0xe0bf: 'يز',
  0xe0c0: 'ئز',
  0xe0c2: 'بن',
  0xe0c3: 'پن',
  0xe0c4: 'تن',
  0xe0c5: 'ٹن',
  0xe0c6: 'ثن',
  0xe0c7: 'نن',
  0xe0c8: 'ين',
  0xe0c9: 'ئن',
  0xe0ca: 'يں',
  0xe0cb: 'كا',
  0xe0cc: 'كا',
  0xe0cd: 'كل',
  0xe0ce: 'كل',
  0xe0cf: 'كل',
  0xe0d0: 'كل',
  0xe0d1: 'كلا',
  0xe0d2: 'كلا',
  0xe0d3: 'كلى',
  0xe0d4: 'كلي',
  0xe0d5: 'كلي',
  0xe0d6: 'كلي',
  0xe0d7: 'گا',
  0xe0d8: 'گا',
  0xe0d9: 'گل',
  0xe0da: 'گل',
  0xe0db: 'گل',
  0xe0dc: 'گل',
  0xe0dd: 'گلا',
  0xe0de: 'گلا',
  0xe0df: 'گلى',
  0xe0e0: 'گلى',
  0xe0e1: 'سر',
  0xe0e2: 'شر',
  0xe0e3: 'سز',
  0xe0e4: 'شز',
  0xe0e5: 'سر',
  0xe0e6: 'شر',
  0xe0e7: 'سز',
  0xe0e8: 'شز',
  0xe0e9: 'صر',
  0xe0ea: 'ضر',
  0xe0eb: 'صز',
  0xe0ec: 'ضز',
  0xe0ed: 'صر',
  0xe0ee: 'ضر',
  0xe0ef: 'صز',
  0xe0f0: 'ضز',
  0xe0f1: 'كج',
  0xe0f2: 'لب',
  0xe0f3: 'لت',
  0xe0f4: 'لث',
  0xe0f5: 'لن',
  0xe0f6: 'لي',
  0xe0f7: 'كح',
  0xe0f8: 'عا',
  0xe0f9: 'غا',
  0xe0fa: 'على',
  0xe0fb: 'غلى',
  0xe0fc: 'له',
  0xe0fd: 'لد',
  0xe0fe: 'لذ',
  0xe0ff: 'لمد',

  // Contextual alternates & Allah/Lillah forms (E100..E151)
  0xe100: 'لذ',
  0xe101: 'جئ',
  0xe102: 'ي',
  0xe103: 'خأ',
  0xe104: 'بي',
  0xe105: 'تى',
  0xe106: 'ك',
  0xe107: 'نى',
  0xe108: 'ب',
  0xe109: 'ي',
  0xe10a: 'بي',
  0xe10b: 'تي',
  0xe10c: 'ثي',
  0xe10d: 'ني',
  0xe10e: 'بي',
  0xe10f: 'ئي',
  0xe110: 'فى',
  0xe111: 'في',
  0xe112: 'قى',
  0xe113: 'قي',
  0xe114: 'كي',
  0xe115: 'ك',
  0xe116: 'لى',
  0xe117: 'لي',
  0xe118: 'ك',
  0xe119: 'كا',
  0xe11a: 'كل',
  0xe11b: 'كل',
  0xe11c: 'كلا',
  0xe11d: 'لله',
  0xe11e: 'ت',
  0xe11f: 'ئ',
  0xe120: 'ب',
  0xe121: 'ت',
  0xe122: 'ث',
  0xe123: 'ن',
  0xe124: 'ي',
  0xe125: 'ع',
  0xe126: 'غ',
  0xe127: 'ف',
  0xe128: 'ق',
  0xe129: 'ك',
  0xe12a: 'ك',
  0xe12b: 'ب',
  0xe12c: 'ٹ',
  0xe12d: 'د',
  0xe12e: 'ئ',
  0xe12f: 'ب',
  0xe130: 'ت',
  0xe131: 'ث',
  0xe132: 'ن',
  0xe133: 'ي',
  0xe134: 'پ',
  0xe135: 'ٹ',
  0xe136: 'د',
  0xe137: 'ئ',
  0xe138: 'ب',
  0xe139: 'ت',
  0xe13a: 'ث',
  0xe13b: 'ن',
  0xe13c: 'ي',
  0xe13d: 'ا',
  0xe13e: 'أ',
  0xe13f: 'أ',
  0xe140: 'ك',
  0xe141: 'إ',
  0xe142: 'ب',
  0xe143: 'ي',
  0xe144: 'ل',
  0xe145: 'م',
  0xe146: 'ل',
  0xe147: 'م',
  0xe148: 'ه',
  0xe149: 'ه',
  0xe14a: 'ه',
  0xe14b: 'ه',
  0xe14c: 'علي',
  0xe14d: 'غلي',
  0xe14e: 'لله',
  0xe14f: 'فلله',
  0xe150: 'كلّا',
  0xe151: 'كلّا',

  // MPDFAA+XBRiyaz PUA codes used in title/header pages
  0xe915: 'ي',
  0xe940: 'ك',
};

const BRACKET_MIRROR: Record<string, string> = {
  '(': ')',
  ')': '(',
  '[': ']',
  ']': '[',
  '{': '}',
  '}': '{',
  '<': '>',
  '>': '<',
  '«': '»',
  '»': '«',
  '\uFD3E': '\uFD3F',
  '\uFD3F': '\uFD3E',
};

function isPuaCode(cp: number): boolean {
  return cp >= 0xe000 && cp <= 0xf8ff;
}

function isArabicOrPresentationOrPua(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  return (
    (cp >= 0x0600 && cp <= 0x06ff) ||
    (cp >= 0x0750 && cp <= 0x077f) ||
    (cp >= 0x08a0 && cp <= 0x08ff) ||
    (cp >= 0xfb50 && cp <= 0xfdff) ||
    (cp >= 0xfe70 && cp <= 0xfeff) ||
    isPuaCode(cp)
  );
}

function isDigitChar(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  return (cp >= 0x30 && cp <= 0x39) || (cp >= 0x0660 && cp <= 0x0669) || (cp >= 0x06f0 && cp <= 0x06f9);
}

function isLatinWordChar(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  return (cp >= 0x41 && cp <= 0x5a) || (cp >= 0x61 && cp <= 0x7a);
}

export function hasVisualArabicOrPua(text: string): boolean {
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if ((cp >= 0xfb50 && cp <= 0xfdff && cp !== 0xfd3e && cp !== 0xfd3f) || (cp >= 0xfe70 && cp <= 0xfeff) || isPuaCode(cp)) {
      return true;
    }
  }
  return false;
}

/**
 * Expands any remaining PUA characters inside a string (already ordered logically RTL)
 * and applies Presentation Form NFKC normalization + Allah ligature deduping.
 */
export function expandPuaAndNormalizeArabic(input: string): string {
  if (!input) return '';
  let out = '';
  for (const ch of input) {
    const cp = ch.codePointAt(0) ?? 0;
    if (isPuaCode(cp)) {
      const mapped = MPDF_PUA_MAP[cp];
      if (mapped) {
        out += mapped;
      }
    } else {
      out += ch;
    }
  }

  // mPDF frequently emits explicit Alef + U+FDF2 (ﷲ), which NFKC turns into "االله"
  out = out.replace(/ا\uFDF2/g, 'الله').replace(/\uFDF2/g, 'الله');

  // Normalize Arabic Presentation Forms-A/B to canonical Unicode Arabic while preserving digits/punctuation
  out = out.normalize('NFKC');

  // Normalize double ornate left brackets produced by some mPDF verse medallions
  out = out.replace(/\uFD3F([0-9\u0660-\u0669]+)\uFD3F/g, '\uFD3F$1\uFD3E');
  out = out.replace(/\uFD3E([0-9\u0660-\u0669]+)\uFD3E/g, '\uFD3F$1\uFD3E');

  return out;
}

/**
 * Converts a visual-LTR Arabic line (as emitted directly by mPDF `OPS.showText`)
 * into clean logical RTL Unicode Arabic.
 * Reverses RTL segments character-by-character BEFORE PUA ligature expansion so
 * 2-char PUA glyphs (`مح`, `صر`, `لم`, etc.) land in exact logical syllable order,
 * while keeping multi-digit numbers and Latin words in their forward LTR order.
 */
export function fixVisualArabicLine(rawVisualLine: string): string {
  const trimmed = rawVisualLine.trim();
  if (!trimmed) return '';

  // If the line doesn't use Arabic Presentation Forms or PUA glyphs, assume already logical Unicode
  if (!hasVisualArabicOrPua(trimmed)) {
    return trimmed.normalize('NFKC').replace(/\s+/g, ' ').trim();
  }

  const chars = Array.from(trimmed);
  type Segment = { kind: 'rtl' | 'ltr'; text: string };
  const segments: Segment[] = [];

  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    if (isLatinWordChar(ch) || isDigitChar(ch)) {
      let buf = ch;
      i++;
      while (i < chars.length) {
        const next = chars[i];
        // Include internal separators like '-', '.', '/', ':' inside numbers/dates/URLs
        if (
          isLatinWordChar(next) ||
          isDigitChar(next) ||
          ((next === '-' || next === '/' || next === '.' || next === ':') &&
            i + 1 < chars.length &&
            (isLatinWordChar(chars[i + 1]) || isDigitChar(chars[i + 1])))
        ) {
          buf += next;
          i++;
        } else {
          break;
        }
      }
      segments.push({ kind: 'ltr', text: buf });
    } else {
      let buf = ch;
      i++;
      while (i < chars.length && !isLatinWordChar(chars[i]) && !isDigitChar(chars[i])) {
        buf += chars[i];
        i++;
      }
      segments.push({ kind: 'rtl', text: buf });
    }
  }

  // Reverse visual-LTR segments order to logical-RTL reading order
  const reversedSegments = segments.reverse();
  let assembled = '';
  for (const seg of reversedSegments) {
    if (seg.kind === 'ltr') {
      assembled += seg.text;
    } else {
      const segChars = Array.from(seg.text).reverse();
      for (const sc of segChars) {
        assembled += BRACKET_MIRROR[sc] ?? sc;
      }
    }
  }

  return expandPuaAndNormalizeArabic(assembled)
    .replace(/\s+/g, ' ')
    .replace(/\s+([،؛؟.!:,])/g, '$1')
    .trim();
}

export interface PdfVisualRun {
  x: number;
  y: number;
  endX: number;
  text: string;
}

function multiplyMatrices(a: number[], b: number[]): number[] {
  return [
    a[0] * b[0] + a[1] * b[2],
    a[0] * b[1] + a[1] * b[3],
    a[2] * b[0] + a[3] * b[2],
    a[2] * b[1] + a[3] * b[3],
    a[4] * b[0] + a[5] * b[2] + b[4],
    a[4] * b[1] + a[5] * b[3] + b[5],
  ];
}

/**
 * Walks PDF.js operator list (`page.getOperatorList()`) tracking text & graphics matrices
 * so glyphs stay in exact visual `(x, y)` coordinates without `pdfjs` BiDi PUA scrambling.
 */
export function extractCleanPageTextFromOps(
  ops: { fnArray: number[]; argsArray: unknown[] },
  OPS: Record<string, number>
): string {
  const runs: PdfVisualRun[] = [];
  const stack: Array<{ ctm: number[]; leading: number; fontSize: number }> = [];

  let ctm = [1, 0, 0, 1, 0, 0];
  let tm = [1, 0, 0, 1, 0, 0];
  let tlm = [1, 0, 0, 1, 0, 0];
  let leading = 0;
  let fontSize = 12;

  const { fnArray, argsArray } = ops;
  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i];
    const args = (argsArray[i] as unknown[]) ?? [];

    if (fn === OPS.save) {
      stack.push({ ctm: [...ctm], leading, fontSize });
    } else if (fn === OPS.restore) {
      const prev = stack.pop();
      if (prev) {
        ctm = prev.ctm;
        leading = prev.leading;
        fontSize = prev.fontSize;
      }
    } else if (fn === OPS.transform && args.length >= 6) {
      ctm = multiplyMatrices(args.slice(0, 6) as number[], ctm);
    } else if (fn === OPS.beginText) {
      tm = [1, 0, 0, 1, 0, 0];
      tlm = [1, 0, 0, 1, 0, 0];
    } else if (fn === OPS.setFont) {
      const size = Number(args[1]);
      if (Number.isFinite(size) && size > 0) fontSize = size;
    } else if (fn === OPS.setLeading) {
      const l = Number(args[0]);
      if (Number.isFinite(l)) leading = l;
    } else if (fn === OPS.setTextMatrix && args.length >= 6) {
      tm = args.slice(0, 6) as number[];
      tlm = [...tm];
    } else if (fn === OPS.moveText && args.length >= 2) {
      const tx = Number(args[0]) || 0;
      const ty = Number(args[1]) || 0;
      tlm = multiplyMatrices([1, 0, 0, 1, tx, ty], tlm);
      tm = [...tlm];
    } else if (fn === OPS.setLeadingMoveText && args.length >= 2) {
      const tx = Number(args[0]) || 0;
      const ty = Number(args[1]) || 0;
      leading = -ty;
      tlm = multiplyMatrices([1, 0, 0, 1, tx, ty], tlm);
      tm = [...tlm];
    } else if (fn === OPS.nextLine) {
      tlm = multiplyMatrices([1, 0, 0, 1, 0, -leading], tlm);
      tm = [...tlm];
    } else if (fn === OPS.showText || fn === OPS.showSpacedText || fn === OPS.nextLineShowText) {
      if (fn === OPS.nextLineShowText) {
        tlm = multiplyMatrices([1, 0, 0, 1, 0, -leading], tlm);
        tm = [...tlm];
      }
      const glyphs = args[0];
      if (!Array.isArray(glyphs)) continue;

      const combined = multiplyMatrices(tm, ctm);
      const x = combined[4];
      const y = combined[5];
      const scaleX = Math.hypot(combined[0], combined[1]) || 1;
      const effectiveSize = fontSize * scaleX;

      let text = '';
      let widthUnits = 0;
      for (const g of glyphs) {
        if (typeof g === 'number') {
          widthUnits -= (g / 1000) * effectiveSize;
          if (g < -180 && text && !text.endsWith(' ')) {
            text += ' ';
          }
        } else if (g && typeof g === 'object') {
          const obj = g as { unicode?: string; width?: number };
          if (typeof obj.unicode === 'string') {
            text += obj.unicode;
          }
          if (typeof obj.width === 'number') {
            widthUnits += (obj.width / 1000) * effectiveSize;
          }
        }
      }

      if (text) {
        runs.push({ x, y, endX: x + Math.max(0, widthUnits), text });
        tm = multiplyMatrices([1, 0, 0, 1, Math.max(0, widthUnits) / scaleX, 0], tm);
      }
    }
  }

  if (runs.length === 0) return '';

  // Sort runs top-to-bottom (PDF y descending), then left-to-right (x ascending)
  runs.sort((a, b) => {
    if (Math.abs(b.y - a.y) > 4.5) return b.y - a.y;
    return a.x - b.x;
  });

  // Group into horizontal lines
  const lines: PdfVisualRun[][] = [];
  for (const r of runs) {
    const lastLine = lines[lines.length - 1];
    if (lastLine && Math.abs(lastLine[0].y - r.y) <= 4.5) {
      lastLine.push(r);
    } else {
      lines.push([r]);
    }
  }

  const fixedLines: string[] = [];
  for (const lineRuns of lines) {
    lineRuns.sort((a, b) => a.x - b.x);
    let visualLine = '';
    let prevEndX = lineRuns[0].x;
    for (let idx = 0; idx < lineRuns.length; idx++) {
      const r = lineRuns[idx];
      if (idx > 0) {
        const gap = r.x - prevEndX;
        if (gap > 2.2 && !visualLine.endsWith(' ') && !r.text.startsWith(' ')) {
          visualLine += ' ';
        }
      }
      visualLine += r.text;
      prevEndX = Math.max(prevEndX, r.endX);
    }
    const fixed = fixVisualArabicLine(visualLine);
    if (fixed) fixedLines.push(fixed);
  }

  return fixedLines.join('\n');
}

export interface ExtractedVolumeMeta {
  title: string;
  year?: number;
  statementCount?: number;
}

/**
 * Extracts clean volume title, year, and statement count from page 1 of a Bayan PDF series.
 */
export function extractBayanVolumeMetadata(firstPageText: string, fileName: string): ExtractedVolumeMeta {
  const fallbackTitle = fileName.replace(/\.pdf$/i, '').trim() || 'ملف بيان';
  if (!firstPageText.trim()) return { title: fallbackTitle };

  const asciiText = fromArabicDigits(firstPageText);
  const yearMatch = asciiText.match(/(20\d{2})/);
  const year = yearMatch ? Number(yearMatch[1]) : undefined;

  const countMatch = asciiText.match(/عدد البيانات[^\d]{0,20}(\d+)/);
  const statementCount = countMatch ? Number(countMatch[1]) : undefined;

  const lines = firstPageText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const seriesLine = lines.find((l) => stripDiacriticsForSearch(l).includes('سلسله بيانات'));
  if (seriesLine) {
    return {
      title: seriesLine.replace(/\s+/g, ' ').trim(),
      year,
      statementCount,
    };
  }

  if (year) {
    return {
      title: `سلسلة بيانات عام ${year} م`,
      year,
      statementCount,
    };
  }

  return { title: fallbackTitle, year, statementCount };
}
