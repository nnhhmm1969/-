import { useEffect, useState } from 'react';
import { NotebookPen, Bell, Check, Trash2, X } from 'lucide-react';
import type { NoteItem, SelectionScope, TextLocationRef } from '../types';
import { JUZ_METADATA, SURAH_METADATA, getJuzForVerse, getSurahMeta } from '../data/mushafMetadata';
import { segmentArabicWordLetters, toArabicDigits } from '../utils/arabicText';

interface NoteEditorModalProps {
  open: boolean;
  initialNote?: NoteItem | null;
  initialLocation: TextLocationRef;
  verseText?: string;
  onSave: (note: NoteItem) => Promise<void> | void;
  onDelete?: (id: string) => Promise<void> | void;
  onCancel: () => void;
}

export function NoteEditorModal({
  open,
  initialNote,
  initialLocation,
  verseText,
  onSave,
  onDelete,
  onCancel,
}: NoteEditorModalProps) {
  const [scope, setScope] = useState<SelectionScope>(initialLocation.scope);
  const [surah, setSurah] = useState<number>(initialLocation.surah);
  const [ayah, setAyah] = useState<number>(initialLocation.ayah ?? 1);
  const [juz, setJuz] = useState<number>(initialLocation.juz ?? getJuzForVerse(initialLocation.surah, initialLocation.ayah ?? 1));
  const [wordText, setWordText] = useState<string>(initialLocation.wordText ?? '');
  const [letterText, setLetterText] = useState<string>(initialLocation.letterText ?? '');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [hasReminder, setHasReminder] = useState(false);
  const [reminderAt, setReminderAt] = useState('');
  const [notifyBrowser, setNotifyBrowser] = useState(true);
  const [notifySound, setNotifySound] = useState(true);
  const [notifSupportMsg, setNotifSupportMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const loc = initialNote?.location ?? initialLocation;
    setScope(loc.scope);
    setSurah(loc.surah);
    setAyah(loc.ayah ?? 1);
    setJuz(loc.juz ?? getJuzForVerse(loc.surah, loc.ayah ?? 1));
    setWordText(loc.wordText ?? '');
    setLetterText(loc.letterText ?? '');
    setTitle(initialNote?.title ?? '');
    setText(initialNote?.text ?? '');
    setHasReminder(Boolean(initialNote?.reminderAt || initialNote?.kind === 'reminder'));
    setReminderAt(initialNote?.reminderAt ?? '');
    setNotifyBrowser(initialNote?.notifyBrowser ?? true);
    setNotifySound(initialNote?.notifySound ?? true);
    setNotifSupportMsg(null);
  }, [open, initialNote, initialLocation]);

  if (!open) return null;

  const surahMeta = getSurahMeta(surah);
  const words = verseText ? verseText.split(/\s+/).filter(Boolean) : [];
  const activeWordForLetters = wordText || words[0] || '';
  const letters = activeWordForLetters ? segmentArabicWordLetters(activeWordForLetters) : [];

  const handleEnableBrowserNotif = async (checked: boolean) => {
    setNotifyBrowser(checked);
    if (!checked) return;
    if (typeof Notification === 'undefined') {
      setNotifSupportMsg('هذا المتصفح لا يدعم إشعارات النظام؛ سيظهر التنبيه داخل التطبيق.');
      return;
    }
    if (Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          setNotifSupportMsg('لم يتم تفعيل إشعارات المتصفح؛ سيظهر التنبيه داخل التطبيق عند حلول الموعد.');
        }
      } catch {
        // ignore
      }
    } else if (Notification.permission === 'denied') {
      setNotifSupportMsg('إشعارات المتصفح محظورة في إعدادات المتصفح؛ سيظهر التنبيه داخل التطبيق.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !hasReminder) return;

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const location: TextLocationRef = {
        scope,
        surah,
        ayah: scope === 'surah' || scope === 'juz' ? undefined : ayah,
        juz: scope === 'juz' ? juz : getJuzForVerse(surah, ayah),
        wordText: scope === 'word' || scope === 'letter' ? wordText || undefined : undefined,
        letterText: scope === 'letter' ? letterText || undefined : undefined,
        excerpt: verseText,
      };

      const kind: NoteItem['kind'] =
        initialNote?.kind === 'recording'
          ? 'recording'
          : hasReminder && reminderAt
          ? 'reminder'
          : 'note';

      const note: NoteItem = {
        id: initialNote?.id ?? `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        kind,
        title: title.trim() || undefined,
        text: text.trim() || (hasReminder ? 'تذكير بالقراءة والمراجعة' : ''),
        audioDataUrl: initialNote?.audioDataUrl,
        audioDurationSec: initialNote?.audioDurationSec,
        reminderAt: hasReminder && reminderAt ? reminderAt : undefined,
        notifyBrowser: hasReminder ? notifyBrowser : undefined,
        notifySound: hasReminder ? notifySound : undefined,
        reminderFired: false,
        location,
        createdAt: initialNote?.createdAt ?? now,
        updatedAt: now,
      };
      await onSave(note);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label={initialNote ? 'تعديل الملاحظة' : 'ملاحظة أو تذكرة'}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#F7F1E2] dark:bg-[#132427] border-2 border-[#C8A24E] shadow-2xl p-5 text-[#1A292B] dark:text-[#F1EAE0]"
      >
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#C8A24E]/40">
          <div className="flex items-center gap-2">
            <NotebookPen className="w-5 h-5 text-[#135D66] dark:text-[#57B8C4]" />
            <h3 className="text-lg font-bold font-display-ar">
              {initialNote ? 'تعديل الملاحظة' : 'ملاحظة أو تذكرة'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="إغلاق نافذة الملاحظة"
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scope Selection (Letter with diacritics / Word / Ayah / Surah / Juz) */}
        <div className="mb-3">
          <span className="block text-xs font-semibold mb-1.5 text-[#495B5E] dark:text-[#A3B8BA]">
            نطاق الربط في المصحف
          </span>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'letter', label: 'حرف مع تشكيله' },
                { id: 'word', label: 'كلمة' },
                { id: 'ayah', label: 'آية' },
                { id: 'surah', label: 'سورة' },
                { id: 'juz', label: 'جزء' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScope(opt.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                  scope === opt.id
                    ? 'bg-[#135D66] text-white border-[#135D66]'
                    : 'bg-white/70 dark:bg-[#0D1A1C] border-[#C8A24E]/50 hover:bg-[#EBE1CA]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Surah / Ayah / Juz Selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
          {scope === 'juz' ? (
            <div className="sm:col-span-2">
              <label className="block text-xs mb-1">الجزء</label>
              <select
                value={juz}
                onChange={(e) => {
                  const nextJuz = Number(e.target.value);
                  setJuz(nextJuz);
                  const jMeta = JUZ_METADATA.find((j) => j.juz === nextJuz);
                  if (jMeta) {
                    setSurah(jMeta.startSurah);
                    setAyah(jMeta.startAyah);
                  }
                }}
                className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm"
              >
                {JUZ_METADATA.map((j) => (
                  <option key={j.juz} value={j.juz}>
                    {j.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs mb-1">السورة</label>
                <select
                  value={surah}
                  onChange={(e) => {
                    setSurah(Number(e.target.value));
                    setAyah(1);
                  }}
                  className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm"
                >
                  {SURAH_METADATA.map((s) => (
                    <option key={s.number} value={s.number}>
                      {toArabicDigits(s.number)}. سورة {s.name}
                    </option>
                  ))}
                </select>
              </div>
              {scope !== 'surah' && (
                <div>
                  <label className="block text-xs mb-1">رقم الآية</label>
                  <input
                    type="number"
                    min={1}
                    max={surahMeta?.ayahCount ?? 286}
                    value={ayah}
                    onChange={(e) => setAyah(Math.max(1, Number(e.target.value)))}
                    className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm"
                  />
                </div>
              )}
            </>
          )}
        </div>

        {/* Word or Letter+Tashkeel Picker when scope is word/letter */}
        {(scope === 'word' || scope === 'letter') && (
          <div className="mb-3 p-3 rounded-xl bg-white/55 dark:bg-[#0D1A1C]/70 border border-[#C8A24E]/40 space-y-2">
            {words.length > 0 ? (
              <div>
                <span className="block text-xs mb-1">اختر الكلمة:</span>
                <div className="flex flex-wrap gap-1.5">
                  {words.map((w, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setWordText(w);
                        if (scope === 'letter') {
                          const firstLetter = segmentArabicWordLetters(w)[0] ?? '';
                          setLetterText(firstLetter);
                        }
                      }}
                      className={`px-2.5 py-1 rounded-lg font-quran text-lg border cursor-pointer ${
                        wordText === w
                          ? 'bg-[#D7ECEE] dark:bg-[#17484F] border-[#135D66]'
                          : 'bg-white/80 dark:bg-[#132427] border-[#C8A24E]/40'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <input
                type="text"
                value={wordText}
                onChange={(e) => setWordText(e.target.value)}
                placeholder="اكتب الكلمة المربوطة..."
                className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#0D1A1C] border border-[#C8A24E]/50 text-sm"
              />
            )}

            {scope === 'letter' && letters.length > 0 && (
              <div>
                <span className="block text-xs mb-1">اختر الحرف بتشكيله:</span>
                <div className="flex flex-wrap gap-1.5">
                  {letters.map((l, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setLetterText(l)}
                      className={`min-w-[36px] h-9 px-2 rounded-lg font-quran text-xl border cursor-pointer ${
                        letterText === l
                          ? 'bg-[#135D66] text-white border-[#135D66]'
                          : 'bg-white/80 dark:bg-[#132427] border-[#C8A24E]/40'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Note Title & Body */}
        <div className="space-y-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="عنوان مختصر (اختياري)"
            className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm"
          />
          <textarea
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="تأمل في معنى هذه الآية العظيمة..."
            required={!hasReminder}
            className="w-full p-3 rounded-xl bg-white/85 dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#135D66]"
          />
        </div>

        {/* Reminder Date, Time & Device Notification Options */}
        <div className="mt-3 p-3.5 rounded-xl bg-white/55 dark:bg-[#0D1A1C]/70 border border-[#C8A24E]/45 space-y-3">
          <label className="flex items-center justify-between cursor-pointer">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <Bell className="w-4 h-4 text-[#135D66] dark:text-[#57B8C4]" />
              <span>إضافة تذكير بوقت محدد</span>
            </span>
            <input
              type="checkbox"
              checked={hasReminder}
              onChange={(e) => setHasReminder(e.target.checked)}
              className="w-4 h-4 accent-[#135D66]"
            />
          </label>

          {hasReminder && (
            <div className="space-y-2.5 pt-2 border-t border-[#C8A24E]/30">
              <div>
                <label htmlFor="reminder-datetime" className="block text-xs mb-1">
                  تاريخ التذكير ووقته
                </label>
                <input
                  id="reminder-datetime"
                  type="datetime-local"
                  value={reminderAt}
                  onChange={(e) => setReminderAt(e.target.value)}
                  required={hasReminder}
                  className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyBrowser}
                    onChange={(e) => handleEnableBrowserNotif(e.target.checked)}
                    className="accent-[#135D66]"
                  />
                  <span>إشعار المتصفح/الجهاز</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifySound}
                    onChange={(e) => setNotifySound(e.target.checked)}
                    className="accent-[#135D66]"
                  />
                  <span>تنبيه صوتي ومرئي داخل التطبيق</span>
                </label>
              </div>
              {notifSupportMsg && (
                <p className="text-xs text-[#7D5A12] dark:text-[#E7C675]">{notifSupportMsg}</p>
              )}
            </div>
          )}
        </div>

        {/* Footer Buttons */}
        <div className="mt-5 flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 h-11 rounded-xl bg-[#135D66] hover:bg-[#0F4C54] text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? 'جاري الحفظ...' : 'حفظ'}</span>
          </button>

          {initialNote && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(initialNote.id)}
              className="px-4 h-11 rounded-xl bg-[#FCEAE8] dark:bg-[#421B1D] border border-[#C95C5C]/60 text-[#9E2A2B] dark:text-[#F4A1A1] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>حذف</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
