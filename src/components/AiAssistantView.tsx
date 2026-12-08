import { useState } from 'react';
import {
  Sparkles,
  Send,
  BookOpen,
  ExternalLink,
  ShieldCheck,
  ShieldOff,
  AlertCircle,
  FileText,
} from 'lucide-react';
import type { BayanItem, NoteItem, PdfCitationRef } from '../types';
import { toArabicDigits } from '../utils/arabicText';
import { getSurahMeta } from '../data/mushafMetadata';

interface VerifiedVerseCard {
  id: string;
  surah: number;
  ayah: number;
  surahName: string;
  text: string;
  note?: string;
}

interface AssistantMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  verses?: VerifiedVerseCard[];
  bayanItems?: BayanItem[];
  pdfCitations?: PdfCitationRef[];
  missingBayanRefs?: Array<{ surah: number; ayah: number; surahName: string }>;
  quranLoaded?: boolean;
}

interface AiAssistantViewProps {
  quranLoaded: boolean;
  fixedPdfCount: number;
  addedPdfCount: number;
  totalIndexedPages: number;
  notes: NoteItem[];
  onGoToVerse: (surah: number, ayah: number) => void;
  onOpenPdfPage: (pdfId: string, pageNumber: number) => void;
}

const STARTER_PROMPTS = [
  'ما بيان القرآن الحق في موضوع الشفاعة من قاعدة البيان؟',
  'أورد لي بيان الآية: سورة البقرة آية ٢٥٥ من ملفات البيان',
  'ما البيان المستنبط حول هلال شهر رمضان وبدايات الشهور؟',
];

export function AiAssistantView({
  quranLoaded,
  fixedPdfCount,
  addedPdfCount,
  totalIndexedPages,
  notes,
  onGoToVerse,
  onOpenPdfPage,
}: AiAssistantViewProps) {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Explicit user permission state before sharing notes/recordings with the assistant
  const [notesPermission, setNotesPermission] = useState<'unset' | 'granted' | 'denied'>('unset');
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);

  const sendMessage = async (promptText: string, includeNotesFlag: boolean) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setError(null);
    const userMsg: AssistantMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const notesContext = includeNotesFlag
        ? notes.map((n) => ({
            kind: n.kind,
            title: n.title,
            text: n.text,
            surah: getSurahMeta(n.location.surah)?.name ?? n.location.surah,
            ayah: n.location.ayah,
            hasAudioRecording: Boolean(n.audioDataUrl),
          }))
        : [];

      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: messages.map((m) => ({ role: m.role, text: m.text })),
          includeNotes: includeNotesFlag,
          notesContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذّر الاتصال بالمساعد.');
      }

      const modelMsg: AssistantMessage = {
        id: `m_${Date.now()}`,
        role: 'model',
        text: data.reply || '',
        verses: data.verses ?? [],
        bayanItems: data.bayanItems ?? [],
        pdfCitations: data.pdfCitations ?? [],
        missingBayanRefs: data.missingBayanRefs ?? [],
        quranLoaded: data.quranLoaded,
      };
      setMessages((prev) => [...prev, modelMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال بالمساعد.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestSubmit = (promptText: string) => {
    if (!promptText.trim()) return;
    // Ask permission explicitly if user has saved notes/recordings and hasn't decided yet
    if (notes.length > 0 && notesPermission === 'unset') {
      setPendingPrompt(promptText.trim());
      return;
    }
    sendMessage(promptText, notesPermission === 'granted');
  };

  const handlePermissionDecision = (allow: boolean) => {
    setNotesPermission(allow ? 'granted' : 'denied');
    const queued = pendingPrompt;
    setPendingPrompt(null);
    if (queued) {
      sendMessage(queued, allow);
    }
  };

  return (
    <section aria-label="الذكاء" className="space-y-4">
      <div className="rounded-2xl bg-[#FAF3E1] dark:bg-[#132427] border-2 border-[#C8A24E]/80 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display-ar font-bold text-2xl flex items-center gap-2.5">
              <Sparkles className="w-6 h-6 text-[#135D66] dark:text-[#57B8C4]" />
              <span>الذكاء</span>
            </h2>
            <p className="text-sm text-[#4F6264] dark:text-[#A3B8BA] mt-1">
              اسألني — يعتمد المساعد <strong>حصريًا</strong> على قاعدة ملفات البيان (PDF) كمصدر وحيد للإجابة مع التوثيق برقم الصفحة.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-semibold text-[#135D66] dark:text-[#68C7D2]">
              <span className="inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                {fixedPdfCount + addedPdfCount > 0 ? (
                  <span>
                    المصدر الوحيد: {toArabicDigits(fixedPdfCount)} مجلدًا بالقاعدة الثابتة
                    {addedPdfCount > 0 ? ` + ${toArabicDigits(addedPdfCount)} مضاف` : ''} (
                    {toArabicDigits(totalIndexedPages)} صفحة مفهرسة)
                  </span>
                ) : (
                  <span>لا توجد ملفات PDF مفهرسة بعد — ارفع ملفات البيان في قسم «البيان»</span>
                )}
              </span>
            </div>
          </div>

          {notes.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setNotesPermission((prev) => (prev === 'granted' ? 'denied' : 'granted'))
              }
              className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                notesPermission === 'granted'
                  ? 'bg-[#D7ECEE] dark:bg-[#17484F] text-[#0E4A52] dark:text-[#EAF9FA] border-[#4AA1AC]'
                  : 'bg-white/75 dark:bg-[#0D1A1C] border-[#C8A24E]/60'
              }`}
            >
              {notesPermission === 'granted' ? (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>إذن استخدام الملاحظات: مفعّل</span>
                </>
              ) : (
                <>
                  <ShieldOff className="w-4 h-4" />
                  <span>إذن استخدام الملاحظات: غير مفعّل</span>
                </>
              )}
            </button>
          )}
        </div>

        {!quranLoaded && (
          <div className="p-3 rounded-xl bg-[#FCEAE8]/85 dark:bg-[#3A181A]/65 border border-[#C95C5C]/50 text-xs flex items-center gap-2 text-[#8B1E24] dark:text-[#F5A8A8]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              ملف القرآن العثماني غير مستورد بعد؛ استورده من قسم «القرآن» ليتمكن المساعد من التحقق من مراجع الآيات وعرض نصها حرفيًا.
            </span>
          </div>
        )}
      </div>

      {/* Explicit Permission Modal/Prompt before sharing user notes/recordings */}
      {pendingPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إذن استخدام الملاحظات والتسجيلات"
          className="rounded-2xl bg-[#FFF9EB] dark:bg-[#162C30] border-2 border-[#C8A24E] p-5 shadow-md space-y-3"
        >
          <div className="flex items-center gap-2 font-bold text-base">
            <ShieldCheck className="w-5 h-5 text-[#135D66] dark:text-[#57B8C4]" />
            <span>إذن الاطلاع على ملاحظاتك وتسجيلاتك</span>
          </div>
          <p className="text-sm text-[#435557] dark:text-[#BFD0D2] leading-relaxed">
            لديك {toArabicDigits(notes.length)} من الملاحظات والتسجيلات المحفوظة. هل تأذن للمساعد بالاطلاع على ملاحظاتك للاستفادة منها في إجابات هذه الجلسة؟
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => handlePermissionDecision(true)}
              className="px-4 h-10 rounded-xl bg-[#135D66] text-white text-sm font-semibold cursor-pointer"
            >
              نعم، أسمح بالاطلاع
            </button>
            <button
              type="button"
              onClick={() => handlePermissionDecision(false)}
              className="px-4 h-10 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/60 text-sm font-medium cursor-pointer"
            >
              لا، المتابعة دون ملاحظاتي
            </button>
          </div>
        </div>
      )}

      {/* Conversation Thread */}
      <div className="rounded-2xl parchment-surface border-2 border-[#C8A24E]/75 p-4 sm:p-5 space-y-4 min-h-[340px] flex flex-col justify-between">
        <div className="space-y-4 overflow-y-auto max-h-[520px] pl-1">
          {messages.length === 0 ? (
            <div className="py-6 text-center space-y-4">
              <p className="font-display-ar text-lg text-[#3A4F52] dark:text-[#C5D5D7]">
                اسألني عن أي آية أو مسألة وسيُجيب المساعد حصريًا من قاعدة ملفات البيان (PDF) مع رابط الصفحة للتحقق.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {STARTER_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleRequestSubmit(p)}
                    className="px-3.5 py-2 rounded-xl bg-white/80 dark:bg-[#0D1A1C] border border-[#C8A24E]/60 hover:bg-[#EFE4CA] text-xs font-medium cursor-pointer"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-start' : 'items-stretch'
                }`}
              >
                <div
                  className={`rounded-2xl p-4 max-w-3xl ${
                    msg.role === 'user'
                      ? 'bg-[#D7ECEE] dark:bg-[#17484F] text-[#0E4A52] dark:text-[#EAF9FA] border border-[#4AA1AC]/60'
                      : 'bg-white/80 dark:bg-[#0D1A1C]/85 border border-[#C8A24E]/60'
                  }`}
                >
                  <p className="text-sm leading-relaxed whitespace-pre-line">{msg.text}</p>

                  {/* Grounded Verbatim Verses retrieved from the imported Quran file */}
                  {msg.verses && msg.verses.length > 0 && (
                    <div className="mt-4 space-y-2.5 border-t border-[#C8A24E]/35 pt-3">
                      {msg.verses.map((v) => (
                        <div
                          key={v.id}
                          className="p-3.5 rounded-xl bg-[#FAF4E6] dark:bg-[#142629] border border-[#C8A24E]/60 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-[#135D66] dark:text-[#68C7D2]">
                              سورة {v.surahName} · الآية {toArabicDigits(v.ayah)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onGoToVerse(v.surah, v.ayah)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#135D66] text-white font-semibold cursor-pointer"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>فتح الآية في المصحف</span>
                            </button>
                          </div>
                          <p className="font-quran text-2xl leading-loose">{v.text}</p>
                          {v.note && (
                            <p className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA]">{v.note}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Grounded PDF Citations with Page-Jump Verification */}
                  {msg.pdfCitations && msg.pdfCitations.length > 0 && (
                    <div className="mt-3 space-y-2 border-t border-[#C8A24E]/35 pt-3">
                      <div className="text-xs font-bold text-[#135D66] dark:text-[#68C7D2]">
                        المراجع المستند إليها من ملفات PDF:
                      </div>
                      {msg.pdfCitations.map((cite, cIdx) => (
                        <div
                          key={`${cite.pdfId}_${cite.pageNumber}_${cIdx}`}
                          className="p-3 rounded-xl bg-[#FAF4E6] dark:bg-[#142629] border border-[#C8A24E]/50 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold">
                              {cite.title} · صفحة رقم {toArabicDigits(cite.pageNumber)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenPdfPage(cite.pdfId, cite.pageNumber)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#135D66] text-white font-semibold cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>فتح الصفحة رقم ({toArabicDigits(cite.pageNumber)}) للتحقق</span>
                            </button>
                          </div>
                          <p className="text-xs leading-relaxed text-[#435557] dark:text-[#C5D5D7]">
                            {cite.excerpt}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Owner-Added Bayan Items */}
                  {msg.bayanItems && msg.bayanItems.length > 0 && (
                    <div className="mt-3 space-y-2 border-t border-[#C8A24E]/35 pt-3">
                      <div className="text-xs font-bold text-[#135D66] dark:text-[#68C7D2]">
                        البيان المرفق من صاحب التطبيق:
                      </div>
                      {msg.bayanItems.map((b) => (
                        <div
                          key={b.id}
                          className="p-3 rounded-xl bg-[#FAF4E6] dark:bg-[#142629] border border-[#C8A24E]/50 space-y-1.5"
                        >
                          <div className="font-bold text-sm">{b.title}</div>
                          <p className="text-xs leading-relaxed">{b.text}</p>
                          <a
                            href={b.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#135D66] dark:text-[#68C7D2] hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>فتح المصدر الأصلي</span>
                          </a>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Missing Bayan Notice */}
                  {msg.missingBayanRefs && msg.missingBayanRefs.length > 0 && (
                    <div className="mt-3 p-3 rounded-xl bg-[#F4ECD8] dark:bg-[#192F33] border border-[#C8A24E]/45 text-xs space-y-1">
                      {msg.missingBayanRefs.map((ref, idx) => (
                        <div key={idx}>
                          لم يُرفق بيان من صاحب التطبيق لسورة {ref.surahName} الآية {toArabicDigits(ref.ayah)}.
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="p-4 rounded-2xl bg-white/75 dark:bg-[#0D1A1C] border border-[#C8A24E]/50 text-sm text-[#4F6264] dark:text-[#A3B8BA]">
              جاري إعداد الإجابة والتحقق من المراجع...
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-[#FCEAE8] dark:bg-[#3A181A] border border-[#C95C5C]/60 text-xs text-[#8B1E24] dark:text-[#F5A8A8]">
              {error}
            </div>
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleRequestSubmit(input);
          }}
          className="pt-3 border-t border-[#C8A24E]/40 flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="اسألني من قاعدة البيان (مثال: ما بيان سورة البقرة ٢٥٥ أو موضوع الشفاعة)..."
            className="flex-1 h-12 px-4 rounded-xl bg-white/90 dark:bg-[#0D1A1C] border border-[#C8A24E]/70 text-sm focus:outline-none focus:ring-2 focus:ring-[#135D66]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-5 h-12 rounded-xl bg-[#135D66] hover:bg-[#0F4C54] disabled:opacity-45 text-white font-semibold text-sm flex items-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>إرسال</span>
          </button>
        </form>
      </div>
    </section>
  );
}
