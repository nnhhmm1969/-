export interface SurahMeta {
  number: number;
  name: string;
  revelationType: 'مكية' | 'مدنية';
  ayahCount: number;
}

export interface JuzMeta {
  juz: number;
  name: string;
  startSurah: number;
  startAyah: number;
}

export interface HizbMeta {
  hizb: number;
  juz: number;
  startSurah: number;
  startAyah: number;
}

export const SURAH_METADATA: SurahMeta[] = [
  { number: 1, name: 'الفاتحة', revelationType: 'مكية', ayahCount: 7 },
  { number: 2, name: 'البقرة', revelationType: 'مدنية', ayahCount: 286 },
  { number: 3, name: 'آل عمران', revelationType: 'مدنية', ayahCount: 200 },
  { number: 4, name: 'النساء', revelationType: 'مدنية', ayahCount: 176 },
  { number: 5, name: 'المائدة', revelationType: 'مدنية', ayahCount: 120 },
  { number: 6, name: 'الأنعام', revelationType: 'مكية', ayahCount: 165 },
  { number: 7, name: 'الأعراف', revelationType: 'مكية', ayahCount: 206 },
  { number: 8, name: 'الأنفال', revelationType: 'مدنية', ayahCount: 75 },
  { number: 9, name: 'التوبة', revelationType: 'مدنية', ayahCount: 129 },
  { number: 10, name: 'يونس', revelationType: 'مكية', ayahCount: 109 },
  { number: 11, name: 'هود', revelationType: 'مكية', ayahCount: 123 },
  { number: 12, name: 'يوسف', revelationType: 'مكية', ayahCount: 111 },
  { number: 13, name: 'الرعد', revelationType: 'مدنية', ayahCount: 43 },
  { number: 14, name: 'إبراهيم', revelationType: 'مكية', ayahCount: 52 },
  { number: 15, name: 'الحجر', revelationType: 'مكية', ayahCount: 99 },
  { number: 16, name: 'النحل', revelationType: 'مكية', ayahCount: 128 },
  { number: 17, name: 'الإسراء', revelationType: 'مكية', ayahCount: 111 },
  { number: 18, name: 'الكهف', revelationType: 'مكية', ayahCount: 110 },
  { number: 19, name: 'مريم', revelationType: 'مكية', ayahCount: 98 },
  { number: 20, name: 'طه', revelationType: 'مكية', ayahCount: 135 },
  { number: 21, name: 'الأنبياء', revelationType: 'مكية', ayahCount: 112 },
  { number: 22, name: 'الحج', revelationType: 'مدنية', ayahCount: 78 },
  { number: 23, name: 'المؤمنون', revelationType: 'مكية', ayahCount: 118 },
  { number: 24, name: 'النور', revelationType: 'مدنية', ayahCount: 64 },
  { number: 25, name: 'الفرقان', revelationType: 'مكية', ayahCount: 77 },
  { number: 26, name: 'الشعراء', revelationType: 'مكية', ayahCount: 227 },
  { number: 27, name: 'النمل', revelationType: 'مكية', ayahCount: 93 },
  { number: 28, name: 'القصص', revelationType: 'مكية', ayahCount: 88 },
  { number: 29, name: 'العنكبوت', revelationType: 'مكية', ayahCount: 69 },
  { number: 30, name: 'الروم', revelationType: 'مكية', ayahCount: 60 },
  { number: 31, name: 'لقمان', revelationType: 'مكية', ayahCount: 34 },
  { number: 32, name: 'السجدة', revelationType: 'مكية', ayahCount: 30 },
  { number: 33, name: 'الأحزاب', revelationType: 'مدنية', ayahCount: 73 },
  { number: 34, name: 'سبأ', revelationType: 'مكية', ayahCount: 54 },
  { number: 35, name: 'فاطر', revelationType: 'مكية', ayahCount: 45 },
  { number: 36, name: 'يس', revelationType: 'مكية', ayahCount: 83 },
  { number: 37, name: 'الصافات', revelationType: 'مكية', ayahCount: 182 },
  { number: 38, name: 'ص', revelationType: 'مكية', ayahCount: 88 },
  { number: 39, name: 'الزمر', revelationType: 'مكية', ayahCount: 75 },
  { number: 40, name: 'غافر', revelationType: 'مكية', ayahCount: 85 },
  { number: 41, name: 'فصلت', revelationType: 'مكية', ayahCount: 54 },
  { number: 42, name: 'الشورى', revelationType: 'مكية', ayahCount: 53 },
  { number: 43, name: 'الزخرف', revelationType: 'مكية', ayahCount: 89 },
  { number: 44, name: 'الدخان', revelationType: 'مكية', ayahCount: 59 },
  { number: 45, name: 'الجاثية', revelationType: 'مكية', ayahCount: 37 },
  { number: 46, name: 'الأحقاف', revelationType: 'مكية', ayahCount: 35 },
  { number: 47, name: 'محمد', revelationType: 'مدنية', ayahCount: 38 },
  { number: 48, name: 'الفتح', revelationType: 'مدنية', ayahCount: 29 },
  { number: 49, name: 'الحجرات', revelationType: 'مدنية', ayahCount: 18 },
  { number: 50, name: 'ق', revelationType: 'مكية', ayahCount: 45 },
  { number: 51, name: 'الذاريات', revelationType: 'مكية', ayahCount: 60 },
  { number: 52, name: 'الطور', revelationType: 'مكية', ayahCount: 49 },
  { number: 53, name: 'النجم', revelationType: 'مكية', ayahCount: 62 },
  { number: 54, name: 'القمر', revelationType: 'مكية', ayahCount: 55 },
  { number: 55, name: 'الرحمن', revelationType: 'مدنية', ayahCount: 78 },
  { number: 56, name: 'الواقعة', revelationType: 'مكية', ayahCount: 96 },
  { number: 57, name: 'الحديد', revelationType: 'مدنية', ayahCount: 29 },
  { number: 58, name: 'المجادلة', revelationType: 'مدنية', ayahCount: 22 },
  { number: 59, name: 'الحشر', revelationType: 'مدنية', ayahCount: 24 },
  { number: 60, name: 'الممتحنة', revelationType: 'مدنية', ayahCount: 13 },
  { number: 61, name: 'الصف', revelationType: 'مدنية', ayahCount: 14 },
  { number: 62, name: 'الجمعة', revelationType: 'مدنية', ayahCount: 11 },
  { number: 63, name: 'المنافقون', revelationType: 'مدنية', ayahCount: 11 },
  { number: 64, name: 'التغابن', revelationType: 'مدنية', ayahCount: 18 },
  { number: 65, name: 'الطلاق', revelationType: 'مدنية', ayahCount: 12 },
  { number: 66, name: 'التحريم', revelationType: 'مدنية', ayahCount: 12 },
  { number: 67, name: 'الملك', revelationType: 'مكية', ayahCount: 30 },
  { number: 68, name: 'القلم', revelationType: 'مكية', ayahCount: 52 },
  { number: 69, name: 'الحاقة', revelationType: 'مكية', ayahCount: 52 },
  { number: 70, name: 'المعارج', revelationType: 'مكية', ayahCount: 44 },
  { number: 71, name: 'نوح', revelationType: 'مكية', ayahCount: 28 },
  { number: 72, name: 'الجن', revelationType: 'مكية', ayahCount: 28 },
  { number: 73, name: 'المزمل', revelationType: 'مكية', ayahCount: 20 },
  { number: 74, name: 'المدثر', revelationType: 'مكية', ayahCount: 56 },
  { number: 75, name: 'القيامة', revelationType: 'مكية', ayahCount: 40 },
  { number: 76, name: 'الإنسان', revelationType: 'مدنية', ayahCount: 31 },
  { number: 77, name: 'المرسلات', revelationType: 'مكية', ayahCount: 50 },
  { number: 78, name: 'النبأ', revelationType: 'مكية', ayahCount: 40 },
  { number: 79, name: 'النازعات', revelationType: 'مكية', ayahCount: 46 },
  { number: 80, name: 'عبس', revelationType: 'مكية', ayahCount: 42 },
  { number: 81, name: 'التكوير', revelationType: 'مكية', ayahCount: 29 },
  { number: 82, name: 'الانفطار', revelationType: 'مكية', ayahCount: 19 },
  { number: 83, name: 'المطففين', revelationType: 'مكية', ayahCount: 36 },
  { number: 84, name: 'الانشقاق', revelationType: 'مكية', ayahCount: 25 },
  { number: 85, name: 'البروج', revelationType: 'مكية', ayahCount: 22 },
  { number: 86, name: 'الطارق', revelationType: 'مكية', ayahCount: 17 },
  { number: 87, name: 'الأعلى', revelationType: 'مكية', ayahCount: 19 },
  { number: 88, name: 'الغاشية', revelationType: 'مكية', ayahCount: 26 },
  { number: 89, name: 'الفجر', revelationType: 'مكية', ayahCount: 30 },
  { number: 90, name: 'البلد', revelationType: 'مكية', ayahCount: 20 },
  { number: 91, name: 'الشمس', revelationType: 'مكية', ayahCount: 15 },
  { number: 92, name: 'الليل', revelationType: 'مكية', ayahCount: 21 },
  { number: 93, name: 'الضحى', revelationType: 'مكية', ayahCount: 11 },
  { number: 94, name: 'الشرح', revelationType: 'مكية', ayahCount: 8 },
  { number: 95, name: 'التين', revelationType: 'مكية', ayahCount: 8 },
  { number: 96, name: 'العلق', revelationType: 'مكية', ayahCount: 19 },
  { number: 97, name: 'القدر', revelationType: 'مكية', ayahCount: 5 },
  { number: 98, name: 'البينة', revelationType: 'مدنية', ayahCount: 8 },
  { number: 99, name: 'الزلزلة', revelationType: 'مدنية', ayahCount: 8 },
  { number: 100, name: 'العاديات', revelationType: 'مكية', ayahCount: 11 },
  { number: 101, name: 'القارعة', revelationType: 'مكية', ayahCount: 11 },
  { number: 102, name: 'التكاثر', revelationType: 'مكية', ayahCount: 8 },
  { number: 103, name: 'العصر', revelationType: 'مكية', ayahCount: 3 },
  { number: 104, name: 'الهمزة', revelationType: 'مكية', ayahCount: 9 },
  { number: 105, name: 'الفيل', revelationType: 'مكية', ayahCount: 5 },
  { number: 106, name: 'قريش', revelationType: 'مكية', ayahCount: 4 },
  { number: 107, name: 'الماعون', revelationType: 'مكية', ayahCount: 7 },
  { number: 108, name: 'الكوثر', revelationType: 'مكية', ayahCount: 3 },
  { number: 109, name: 'الكافرون', revelationType: 'مكية', ayahCount: 6 },
  { number: 110, name: 'النصر', revelationType: 'مدنية', ayahCount: 3 },
  { number: 111, name: 'المسد', revelationType: 'مكية', ayahCount: 5 },
  { number: 112, name: 'الإخلاص', revelationType: 'مكية', ayahCount: 4 },
  { number: 113, name: 'الفلق', revelationType: 'مكية', ayahCount: 5 },
  { number: 114, name: 'الناس', revelationType: 'مكية', ayahCount: 6 },
];

export const JUZ_METADATA: JuzMeta[] = [
  { juz: 1, name: 'الجزء الأول', startSurah: 1, startAyah: 1 },
  { juz: 2, name: 'الجزء الثاني', startSurah: 2, startAyah: 142 },
  { juz: 3, name: 'الجزء الثالث', startSurah: 2, startAyah: 253 },
  { juz: 4, name: 'الجزء الرابع', startSurah: 3, startAyah: 93 },
  { juz: 5, name: 'الجزء الخامس', startSurah: 4, startAyah: 24 },
  { juz: 6, name: 'الجزء السادس', startSurah: 4, startAyah: 148 },
  { juz: 7, name: 'الجزء السابع', startSurah: 5, startAyah: 82 },
  { juz: 8, name: 'الجزء الثامن', startSurah: 6, startAyah: 111 },
  { juz: 9, name: 'الجزء التاسع', startSurah: 7, startAyah: 88 },
  { juz: 10, name: 'الجزء العاشر', startSurah: 8, startAyah: 41 },
  { juz: 11, name: 'الجزء الحادي عشر', startSurah: 9, startAyah: 93 },
  { juz: 12, name: 'الجزء الثاني عشر', startSurah: 11, startAyah: 6 },
  { juz: 13, name: 'الجزء الثالث عشر', startSurah: 12, startAyah: 53 },
  { juz: 14, name: 'الجزء الرابع عشر', startSurah: 15, startAyah: 1 },
  { juz: 15, name: 'الجزء الخامس عشر', startSurah: 17, startAyah: 1 },
  { juz: 16, name: 'الجزء السادس عشر', startSurah: 18, startAyah: 75 },
  { juz: 17, name: 'الجزء السابع عشر', startSurah: 21, startAyah: 1 },
  { juz: 18, name: 'الجزء الثامن عشر', startSurah: 23, startAyah: 1 },
  { juz: 19, name: 'الجزء التاسع عشر', startSurah: 25, startAyah: 21 },
  { juz: 20, name: 'الجزء العشرون', startSurah: 27, startAyah: 56 },
  { juz: 21, name: 'الجزء الحادي والعشرون', startSurah: 29, startAyah: 46 },
  { juz: 22, name: 'الجزء الثاني والعشرون', startSurah: 33, startAyah: 31 },
  { juz: 23, name: 'الجزء الثالث والعشرون', startSurah: 36, startAyah: 28 },
  { juz: 24, name: 'الجزء الرابع والعشرون', startSurah: 39, startAyah: 32 },
  { juz: 25, name: 'الجزء الخامس والعشرون', startSurah: 41, startAyah: 47 },
  { juz: 26, name: 'الجزء السادس والعشرون', startSurah: 46, startAyah: 1 },
  { juz: 27, name: 'الجزء السابع والعشرون', startSurah: 51, startAyah: 31 },
  { juz: 28, name: 'الجزء الثامن والعشرون', startSurah: 58, startAyah: 1 },
  { juz: 29, name: 'الجزء التاسع والعشرون', startSurah: 67, startAyah: 1 },
  { juz: 30, name: 'الجزء الثلاثون', startSurah: 78, startAyah: 1 },
];

export const HIZB_METADATA: HizbMeta[] = [
  { hizb: 1, juz: 1, startSurah: 1, startAyah: 1 },
  { hizb: 2, juz: 1, startSurah: 2, startAyah: 75 },
  { hizb: 3, juz: 2, startSurah: 2, startAyah: 142 },
  { hizb: 4, juz: 2, startSurah: 2, startAyah: 203 },
  { hizb: 5, juz: 3, startSurah: 2, startAyah: 253 },
  { hizb: 6, juz: 3, startSurah: 3, startAyah: 15 },
  { hizb: 7, juz: 4, startSurah: 3, startAyah: 93 },
  { hizb: 8, juz: 4, startSurah: 3, startAyah: 171 },
  { hizb: 9, juz: 5, startSurah: 4, startAyah: 24 },
  { hizb: 10, juz: 5, startSurah: 4, startAyah: 88 },
  { hizb: 11, juz: 6, startSurah: 4, startAyah: 148 },
  { hizb: 12, juz: 6, startSurah: 5, startAyah: 27 },
  { hizb: 13, juz: 7, startSurah: 5, startAyah: 82 },
  { hizb: 14, juz: 7, startSurah: 6, startAyah: 36 },
  { hizb: 15, juz: 8, startSurah: 6, startAyah: 111 },
  { hizb: 16, juz: 8, startSurah: 7, startAyah: 1 },
  { hizb: 17, juz: 9, startSurah: 7, startAyah: 88 },
  { hizb: 18, juz: 9, startSurah: 7, startAyah: 171 },
  { hizb: 19, juz: 10, startSurah: 8, startAyah: 41 },
  { hizb: 20, juz: 10, startSurah: 9, startAyah: 34 },
  { hizb: 21, juz: 11, startSurah: 9, startAyah: 93 },
  { hizb: 22, juz: 11, startSurah: 10, startAyah: 26 },
  { hizb: 23, juz: 12, startSurah: 11, startAyah: 6 },
  { hizb: 24, juz: 12, startSurah: 11, startAyah: 84 },
  { hizb: 25, juz: 13, startSurah: 12, startAyah: 53 },
  { hizb: 26, juz: 13, startSurah: 13, startAyah: 19 },
  { hizb: 27, juz: 14, startSurah: 15, startAyah: 1 },
  { hizb: 28, juz: 14, startSurah: 16, startAyah: 51 },
  { hizb: 29, juz: 15, startSurah: 17, startAyah: 1 },
  { hizb: 30, juz: 15, startSurah: 17, startAyah: 99 },
  { hizb: 31, juz: 16, startSurah: 18, startAyah: 75 },
  { hizb: 32, juz: 16, startSurah: 20, startAyah: 1 },
  { hizb: 33, juz: 17, startSurah: 21, startAyah: 1 },
  { hizb: 34, juz: 17, startSurah: 22, startAyah: 1 },
  { hizb: 35, juz: 18, startSurah: 23, startAyah: 1 },
  { hizb: 36, juz: 18, startSurah: 24, startAyah: 21 },
  { hizb: 37, juz: 19, startSurah: 25, startAyah: 21 },
  { hizb: 38, juz: 19, startSurah: 26, startAyah: 111 },
  { hizb: 39, juz: 20, startSurah: 27, startAyah: 56 },
  { hizb: 40, juz: 20, startSurah: 28, startAyah: 51 },
  { hizb: 41, juz: 21, startSurah: 29, startAyah: 46 },
  { hizb: 42, juz: 21, startSurah: 31, startAyah: 22 },
  { hizb: 43, juz: 22, startSurah: 33, startAyah: 31 },
  { hizb: 44, juz: 22, startSurah: 34, startAyah: 24 },
  { hizb: 45, juz: 23, startSurah: 36, startAyah: 28 },
  { hizb: 46, juz: 23, startSurah: 37, startAyah: 145 },
  { hizb: 47, juz: 24, startSurah: 39, startAyah: 32 },
  { hizb: 48, juz: 24, startSurah: 40, startAyah: 41 },
  { hizb: 49, juz: 25, startSurah: 41, startAyah: 47 },
  { hizb: 50, juz: 25, startSurah: 43, startAyah: 24 },
  { hizb: 51, juz: 26, startSurah: 46, startAyah: 1 },
  { hizb: 52, juz: 26, startSurah: 48, startAyah: 18 },
  { hizb: 53, juz: 27, startSurah: 51, startAyah: 31 },
  { hizb: 54, juz: 27, startSurah: 55, startAyah: 1 },
  { hizb: 55, juz: 28, startSurah: 58, startAyah: 1 },
  { hizb: 56, juz: 28, startSurah: 62, startAyah: 1 },
  { hizb: 57, juz: 29, startSurah: 67, startAyah: 1 },
  { hizb: 58, juz: 29, startSurah: 72, startAyah: 1 },
  { hizb: 59, juz: 30, startSurah: 78, startAyah: 1 },
  { hizb: 60, juz: 30, startSurah: 87, startAyah: 1 },
];

export function getJuzForVerse(surah: number, ayah: number): number {
  let result = 1;
  for (const j of JUZ_METADATA) {
    if (surah > j.startSurah || (surah === j.startSurah && ayah >= j.startAyah)) {
      result = j.juz;
    } else {
      break;
    }
  }
  return result;
}

export function getHizbForVerse(surah: number, ayah: number): number {
  let result = 1;
  for (const h of HIZB_METADATA) {
    if (surah > h.startSurah || (surah === h.startSurah && ayah >= h.startAyah)) {
      result = h.hizb;
    } else {
      break;
    }
  }
  return result;
}

export function getSurahMeta(surahNumber: number): SurahMeta | undefined {
  return SURAH_METADATA.find((s) => s.number === surahNumber);
}
