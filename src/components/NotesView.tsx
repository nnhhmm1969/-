import { useState } from 'react';
import {
  NotebookPen,
  Mic,
  Bell,
  Plus,
  Pencil,
  Trash2,
  BookOpen,
  CalendarPlus,
} from 'lucide-react';
import type { NoteItem, TextLocationRef } from '../types';
import { getSurahMeta } from '../data/mushafMetadata';
import { toArabicDigits } from '../utils/arabicText';

interface NotesViewProps {
  notes: NoteItem[];
  onAddNote: () => void;
  onAddRecording: () => void;
  onEditNote: (note: NoteItem) => void;
  onDeleteNote: (id: string) => Promise<void>;
  onGoToLocation: (loc: TextLocationRef) => void;
}

function downloadIcsReminder(note: NoteItem) {
  if (!note.reminderAt) return;
  const start = new Date(note.reminderAt);
  if (Number.isNaN(start.getTime())) return;
  const end = new Date(start.getTime() + 30 * 60000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const surahName = getSurahMeta(note.location.surah)?.name ?? `سورة ${note.location.surah}`;
  const summary = note.title || `تذكير: سورة ${surahName}`;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Al-Quran Al-Kareem//AR',
    'BEGIN:VEVENT',
    `UID:${note.id}@quran-app`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${note.text.replace(/\n/g, '\\n')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `reminder-${note.id}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

export function NotesView({
  notes,
  onAddNote,
  onAddRecording,
  onEditNote,
  onDeleteNote,
  onGoToLocation,
}: NotesViewProps) {
  const [filter, setFilter] = useState<'all' | 'note' | 'recording' | 'reminder'>('all');

  const writtenNotes = notes.filter((n) => n.kind === 'note');
  const recordings = notes.filter((n) => n.kind === 'recording' || Boolean(n.audioDataUrl));
  const reminders = notes.filter((n) => n.kind === 'reminder' || Boolean(n.reminderAt));

  const renderLocationLabel = (loc: TextLocationRef) => {
    const sName = getSurahMeta(loc.surah)?.name ?? `سورة ${loc.surah}`;
    if (loc.scope === 'juz' && loc.juz) return `الجزء ${toArabicDigits(loc.juz)}`;
    if (loc.scope === 'surah') return `سورة ${sName}`;
    const base = `سورة ${sName} · الآية ${toArabicDigits(loc.ayah ?? 1)}`;
    if (loc.scope === 'word' && loc.wordText) return `${base} · كلمة «${loc.wordText}»`;
    if (loc.scope === 'letter' && loc.letterText) return `${base} · حرف «${loc.letterText}»`;
    return base;
  };

  const renderNoteCard = (item: NoteItem) => (
    <article
      key={item.id}
      className="rounded-2xl parchment-surface border border-[#C8A24E]/75 p-4 space-y-2.5 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            {item.audioDataUrl ? (
              <Mic className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
            ) : item.reminderAt ? (
              <Bell className="w-4 h-4 text-[#A66A14] dark:text-[#E7BA62]" />
            ) : (
              <NotebookPen className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
            )}
            <h4 className="font-bold text-base">
              {item.title || renderLocationLabel(item.location)}
            </h4>
          </div>
          <p className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA] mt-0.5">
            {renderLocationLabel(item.location)}
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEditNote(item)}
            aria-label="تعديل الملاحظة"
            className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <Pencil className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteNote(item.id)}
            aria-label="حذف الملاحظة"
            className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <Trash2 className="w-4 h-4 text-[#9E2A2B] dark:text-[#F28B82]" />
          </button>
        </div>
      </div>

      {item.text && <p className="text-sm leading-relaxed whitespace-pre-line">{item.text}</p>}

      {item.audioDataUrl && (
        <div className="pt-1">
          <audio controls src={item.audioDataUrl} className="w-full h-10" />
        </div>
      )}

      {item.reminderAt && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/60 dark:bg-[#0D1A1C]/70 border border-[#C8A24E]/40 text-xs">
          <span>
            موعد التذكير:{' '}
            <strong dir="ltr" className="font-mono">
              {new Date(item.reminderAt).toLocaleString('ar-EG')}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => downloadIcsReminder(item)}
            className="inline-flex items-center gap-1 text-[#135D66] dark:text-[#68C7D2] font-semibold hover:underline cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            <span>حفظ في التقويم (.ics)</span>
          </button>
        </div>
      )}

      <div className="pt-1">
        <button
          type="button"
          onClick={() => onGoToLocation(item.location)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/60 text-xs font-semibold hover:bg-[#E1D3B3] cursor-pointer"
        >
          <BookOpen className="w-3.5 h-3.5 text-[#135D66] dark:text-[#68C7D2]" />
          <span>العودة إلى الموضع في المصحف</span>
        </button>
      </div>
    </article>
  );

  return (
    <section aria-label="الملاحظات والتسجيلات والتذكيرات" className="space-y-5">
      <div className="rounded-2xl bg-[#FAF3E1] dark:bg-[#132427] border-2 border-[#C8A24E]/80 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display-ar font-bold text-2xl flex items-center gap-2.5">
            <NotebookPen className="w-6 h-6 text-[#135D66] dark:text-[#57B8C4]" />
            <span>الملاحظات</span>
          </h2>
          <p className="text-sm text-[#4F6264] dark:text-[#A3B8BA] mt-1">
            الملاحظات المكتوبة والتسجيلات الصوتية والتذكيرات في صفحة واحدة.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onAddNote}
            className="min-h-[44px] px-4 rounded-xl bg-[#135D66] hover:bg-[#0F4C54] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة ملاحظة أو تذكرة</span>
          </button>
          <button
            type="button"
            onClick={onAddRecording}
            className="min-h-[44px] px-4 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E] text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Mic className="w-4 h-4 text-[#A3262A] dark:text-[#F28B82]" />
            <span>تسجيل صوتي جديد</span>
          </button>
        </div>
      </div>

      {/* Section Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: `الكل (${toArabicDigits(notes.length)})` },
            { id: 'note', label: `الملاحظات المكتوبة (${toArabicDigits(writtenNotes.length)})` },
            { id: 'recording', label: `التسجيلات الصوتية (${toArabicDigits(recordings.length)})` },
            { id: 'reminder', label: `التذكيرات (${toArabicDigits(reminders.length)})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            className={`px-3.5 py-2 rounded-xl text-sm font-medium border transition-colors cursor-pointer ${
              filter === t.id
                ? 'bg-[#D7ECEE] dark:bg-[#17484F] text-[#0E4A52] dark:text-[#EAF9FA] border-[#4AA1AC]'
                : 'bg-white/75 dark:bg-[#132427] border-[#C8A24E]/50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Unified Single-Page Display of Written Notes, Voice Recordings & Reminders */}
      {notes.length === 0 ? (
        <div className="rounded-2xl parchment-surface border border-[#C8A24E]/60 p-8 text-center space-y-2">
          <NotebookPen className="w-8 h-8 mx-auto text-[#135D66]/60 dark:text-[#57B8C4]/60" />
          <p className="font-display-ar text-lg font-semibold">لا توجد ملاحظات أو تسجيلات محفوظة بعد</p>
          <p className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA]">
            يمكنك إضافة ملاحظة أو تسجيل صوتي أو تذكير هنا أو بالضغط المستمر ثانيتين على أي موضع في القرآن.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {(filter === 'all' || filter === 'note') && (
            <div className="space-y-3">
              <h3 className="font-display-ar font-bold text-lg flex items-center gap-2">
                <NotebookPen className="w-5 h-5 text-[#135D66] dark:text-[#68C7D2]" />
                <span>الملاحظات المكتوبة</span>
              </h3>
              {writtenNotes.length === 0 ? (
                <p className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA]">لا توجد ملاحظات مكتوبة.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {writtenNotes.map(renderNoteCard)}
                </div>
              )}
            </div>
          )}

          {(filter === 'all' || filter === 'recording') && (
            <div className="space-y-3">
              <h3 className="font-display-ar font-bold text-lg flex items-center gap-2">
                <Mic className="w-5 h-5 text-[#A3262A] dark:text-[#F28B82]" />
                <span>التسجيلات الصوتية</span>
              </h3>
              {recordings.length === 0 ? (
                <p className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA]">لا توجد تسجيلات صوتية.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {recordings.map(renderNoteCard)}
                </div>
              )}
            </div>
          )}

          {(filter === 'all' || filter === 'reminder') && (
            <div className="space-y-3">
              <h3 className="font-display-ar font-bold text-lg flex items-center gap-2">
                <Bell className="w-5 h-5 text-[#A66A14] dark:text-[#E7BA62]" />
                <span>التذكيرات</span>
              </h3>
              {reminders.length === 0 ? (
                <p className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA]">لا توجد تذكيرات مجدولة.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {reminders.map(renderNoteCard)}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
