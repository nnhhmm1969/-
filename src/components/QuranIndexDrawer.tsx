import { useState } from 'react';
import { X, BookOpen, Layers, Bookmark, Star, CheckCircle2, RotateCcw } from 'lucide-react';
import {
  SURAH_METADATA,
  JUZ_METADATA,
  HIZB_METADATA,
  getSurahMeta,
} from '../data/mushafMetadata';
import { toArabicDigits } from '../utils/arabicText';
import type { VerseMarkers } from '../types';

interface QuranIndexDrawerProps {
  open: boolean;
  onClose: () => void;
  currentSurah: number;
  markers: VerseMarkers;
  onNavigate: (surah: number, ayah: number) => void;
}

type IndexTab = 'surahs' | 'ajza' | 'ahzab' | 'marks';

export function QuranIndexDrawer({
  open,
  onClose,
  currentSurah,
  markers,
  onNavigate,
}: QuranIndexDrawerProps) {
  const [tab, setTab] = useState<IndexTab>('surahs');
  const [filterText, setFilterText] = useState('');

  if (!open) return null;

  const filteredSurahs = filterText.trim()
    ? SURAH_METADATA.filter(
        (s) =>
          s.name.includes(filterText.trim()) ||
          String(s.number) === filterText.trim() ||
          toArabicDigits(s.number) === filterText.trim()
      )
    : SURAH_METADATA;

  const parseMarkerId = (id: string) => {
    const [s, a] = id.split(':').map(Number);
    return { surah: s, ayah: a, surahName: getSurahMeta(s)?.name ?? `سورة ${s}` };
  };

  return (
    <div
      className="rounded-2xl bg-[#FAF4E6] dark:bg-[#122427] border-2 border-[#C8A24E] shadow-xl p-4 sm:p-5 mb-5"
      role="region"
      aria-label="فهرس المصحف الشريف"
    >
      <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#C8A24E]/40">
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[#135D66] dark:text-[#57B8C4]" />
          <h3 className="text-lg font-bold font-display-ar">فهرس المصحف الشريف</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق الفهرس"
          className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-4">
        <button
          type="button"
          onClick={() => setTab('surahs')}
          className={`px-3.5 py-2 rounded-xl text-sm font-medium border transition-colors cursor-pointer flex items-center gap-1.5 ${
            tab === 'surahs'
              ? 'bg-[#D7ECEE] dark:bg-[#17484F] text-[#0E4A52] dark:text-[#EAF9FA] border-[#4AA1AC]'
              : 'bg-white/70 dark:bg-[#0D1A1C] border-[#C8A24E]/45'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>السور ({toArabicDigits(114)})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('ajza')}
          className={`px-3.5 py-2 rounded-xl text-sm font-medium border transition-colors cursor-pointer flex items-center gap-1.5 ${
            tab === 'ajza'
              ? 'bg-[#D7ECEE] dark:bg-[#17484F] text-[#0E4A52] dark:text-[#EAF9FA] border-[#4AA1AC]'
              : 'bg-white/70 dark:bg-[#0D1A1C] border-[#C8A24E]/45'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>الأجزاء ({toArabicDigits(30)})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('ahzab')}
          className={`px-3.5 py-2 rounded-xl text-sm font-medium border transition-colors cursor-pointer flex items-center gap-1.5 ${
            tab === 'ahzab'
              ? 'bg-[#D7ECEE] dark:bg-[#17484F] text-[#0E4A52] dark:text-[#EAF9FA] border-[#4AA1AC]'
              : 'bg-white/70 dark:bg-[#0D1A1C] border-[#C8A24E]/45'
          }`}
        >
          <Bookmark className="w-4 h-4" />
          <span>الأحزاب ({toArabicDigits(60)})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('marks')}
          className={`px-3.5 py-2 rounded-xl text-sm font-medium border transition-colors cursor-pointer flex items-center gap-1.5 ${
            tab === 'marks'
              ? 'bg-[#D7ECEE] dark:bg-[#17484F] text-[#0E4A52] dark:text-[#EAF9FA] border-[#4AA1AC]'
              : 'bg-white/70 dark:bg-[#0D1A1C] border-[#C8A24E]/45'
          }`}
        >
          <Star className="w-4 h-4" />
          <span>العلامات</span>
        </button>
      </div>

      {/* Tab Content */}
      {tab === 'surahs' && (
        <div className="space-y-3">
          <input
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="تصفية باسم السورة أو رقمها..."
            className="w-full h-10 px-3.5 rounded-xl bg-white/90 dark:bg-[#0D1A1C] border border-[#C8A24E]/55 text-sm"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-80 overflow-y-auto pl-1">
            {filteredSurahs.map((s) => (
              <button
                key={s.number}
                type="button"
                onClick={() => {
                  onNavigate(s.number, 1);
                  onClose();
                }}
                className={`p-3 rounded-xl border text-right flex items-center justify-between transition-colors cursor-pointer ${
                  currentSurah === s.number
                    ? 'bg-[#D7ECEE] dark:bg-[#17484F] border-[#4AA1AC]'
                    : 'bg-white/75 dark:bg-[#0D1A1C]/80 border-[#C8A24E]/40 hover:bg-[#EFE4CA] dark:hover:bg-[#1A3539]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-full bg-[#135D66]/10 dark:bg-[#57B8C4]/15 border border-[#C8A24E]/60 flex items-center justify-center text-xs font-bold tabular-nums-ar">
                    {toArabicDigits(s.number)}
                  </span>
                  <div>
                    <div className="font-display-ar font-bold text-base">سورة {s.name}</div>
                    <div className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA]">
                      {s.revelationType} · {toArabicDigits(s.ayahCount)} آية
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'ajza' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-80 overflow-y-auto pl-1">
          {JUZ_METADATA.map((j) => {
            const sMeta = getSurahMeta(j.startSurah);
            return (
              <button
                key={j.juz}
                type="button"
                onClick={() => {
                  onNavigate(j.startSurah, j.startAyah);
                  onClose();
                }}
                className="p-3 rounded-xl bg-white/75 dark:bg-[#0D1A1C]/80 border border-[#C8A24E]/45 hover:bg-[#EFE4CA] dark:hover:bg-[#1A3539] text-right transition-colors cursor-pointer"
              >
                <div className="font-bold text-sm text-[#135D66] dark:text-[#68C7D2]">{j.name}</div>
                <div className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA] mt-0.5">
                  يبدأ من سورة {sMeta?.name} · الآية {toArabicDigits(j.startAyah)}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'ahzab' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-80 overflow-y-auto pl-1">
          {HIZB_METADATA.map((h) => {
            const sMeta = getSurahMeta(h.startSurah);
            return (
              <button
                key={h.hizb}
                type="button"
                onClick={() => {
                  onNavigate(h.startSurah, h.startAyah);
                  onClose();
                }}
                className="p-3 rounded-xl bg-white/75 dark:bg-[#0D1A1C]/80 border border-[#C8A24E]/45 hover:bg-[#EFE4CA] dark:hover:bg-[#1A3539] text-right transition-colors cursor-pointer"
              >
                <div className="font-bold text-sm text-[#135D66] dark:text-[#68C7D2]">
                  الحزب {toArabicDigits(h.hizb)} · الجزء {toArabicDigits(h.juz)}
                </div>
                <div className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA] mt-0.5">
                  سورة {sMeta?.name} · الآية {toArabicDigits(h.startAyah)}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'marks' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 max-h-80 overflow-y-auto">
          {[
            { title: 'مواضع الحفظ', list: markers.memorized, icon: CheckCircle2 },
            { title: 'مواضع المراجعة', list: markers.review, icon: RotateCcw },
            { title: 'المفضلة', list: markers.favorite, icon: Star },
          ].map((group) => {
            const Icon = group.icon;
            return (
              <div
                key={group.title}
                className="p-3 rounded-xl bg-white/70 dark:bg-[#0D1A1C]/75 border border-[#C8A24E]/40"
              >
                <div className="flex items-center gap-1.5 font-bold text-sm mb-2">
                  <Icon className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
                  <span>{group.title}</span>
                </div>
                {group.list.length === 0 ? (
                  <p className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA]">لا توجد علامات محفوظة.</p>
                ) : (
                  <div className="space-y-1.5">
                    {group.list.map((id) => {
                      const parsed = parseMarkerId(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            onNavigate(parsed.surah, parsed.ayah);
                            onClose();
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-[#F4ECD8] dark:bg-[#173034] hover:bg-[#E7DAB9] text-right text-xs font-medium cursor-pointer"
                        >
                          سورة {parsed.surahName} · آية {toArabicDigits(parsed.ayah)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
