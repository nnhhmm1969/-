import { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  ExternalLink,
  Plus,
  Trash2,
  BookOpen,
  X,
  FileUp,
  FileText,
  ChevronRight,
  ChevronLeft,
  Globe,
  Check,
  Search,
  Lock,
  Unlock,
  ShieldCheck,
} from 'lucide-react';
import type {
  BayanForumConfig,
  BayanItem,
  BayanPdfSummary,
  TextLocationRef,
} from '../types';
import { SURAH_METADATA, getSurahMeta } from '../data/mushafMetadata';
import { toArabicDigits } from '../utils/arabicText';

interface BayanViewProps {
  items: BayanItem[];
  pdfs: BayanPdfSummary[];
  forumConfig: BayanForumConfig;
  focusedLocation: TextLocationRef | null;
  focusedPdfTarget: { pdfId: string; pageNumber: number } | null;
  onClearFocus: () => void;
  onAddItem: (payload: {
    title: string;
    text: string;
    sourceUrl: string;
    location: TextLocationRef;
  }) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onUploadPdf: (file: File, customTitle?: string, isFixedBase?: boolean) => Promise<BayanPdfSummary>;
  onToggleFixedPdf: (id: string, isFixedBase: boolean) => Promise<void>;
  onDeletePdf: (id: string) => Promise<void>;
  onSaveForumConfig: (config: BayanForumConfig) => Promise<void>;
  onGoToMushaf: (surah: number, ayah?: number) => void;
}

export function BayanView({
  items,
  pdfs,
  forumConfig,
  focusedLocation,
  focusedPdfTarget,
  onClearFocus,
  onAddItem,
  onDeleteItem,
  onUploadPdf,
  onToggleFixedPdf,
  onDeletePdf,
  onSaveForumConfig,
  onGoToMushaf,
}: BayanViewProps) {
  // PDF Selection & Paginated Server Reader State
  const [selectedPdfId, setSelectedPdfId] = useState<string>('');
  const [currentPageNum, setCurrentPageNum] = useState<number>(1);
  const [pageJumpInput, setPageJumpInput] = useState<string>('1');
  const [pageContentText, setPageContentText] = useState<string>('');
  const [loadingPage, setLoadingPage] = useState<boolean>(false);
  const [matchingPageNumbers, setMatchingPageNumbers] = useState<number[] | null>(null);
  const [pdfPageSearch, setPdfPageSearch] = useState('');

  // Upload & Batch Progress State
  const [pdfTitleInput, setPdfTitleInput] = useState('');
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfSuccess, setPdfSuccess] = useState<string | null>(null);

  // Forum Link ("موسوعة البيان") State
  const [editingForum, setEditingForum] = useState(false);
  const [forumUrlInput, setForumUrlInput] = useState(forumConfig.forumUrl);
  const [forumTitleInput, setForumTitleInput] = useState(forumConfig.forumTitle);
  const [savingForum, setSavingForum] = useState(false);

  // Manual Bayan Item Form State
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [surah, setSurah] = useState(focusedLocation?.surah ?? 1);
  const [ayah, setAyah] = useState<string>(focusedLocation?.ayah ? String(focusedLocation.ayah) : '1');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setForumUrlInput(forumConfig.forumUrl);
    setForumTitleInput(forumConfig.forumTitle);
  }, [forumConfig]);

  // Split Fixed Base vs Added PDFs
  const fixedBasePdfs = useMemo(() => pdfs.filter((p) => p.isFixedBase), [pdfs]);
  const addedPdfs = useMemo(() => pdfs.filter((p) => !p.isFixedBase), [pdfs]);
  const totalIndexedPages = useMemo(
    () => pdfs.reduce((sum, p) => sum + p.totalPages, 0),
    [pdfs]
  );

  // Sync active PDF selection and focused page target (from Quran Quote Modal or AI Citation)
  useEffect(() => {
    if (focusedPdfTarget && pdfs.some((p) => p.id === focusedPdfTarget.pdfId)) {
      setSelectedPdfId(focusedPdfTarget.pdfId);
      setCurrentPageNum(focusedPdfTarget.pageNumber);
      setPageJumpInput(String(focusedPdfTarget.pageNumber));
      return;
    }
    if ((!selectedPdfId || !pdfs.some((p) => p.id === selectedPdfId)) && pdfs.length > 0) {
      setSelectedPdfId(pdfs[0].id);
      setCurrentPageNum(1);
      setPageJumpInput('1');
    }
  }, [pdfs, focusedPdfTarget, selectedPdfId]);

  const activePdf = useMemo(
    () => pdfs.find((p) => p.id === selectedPdfId) ?? pdfs[0] ?? null,
    [pdfs, selectedPdfId]
  );

  // Fetch active page text and optional in-book search hits from server
  useEffect(() => {
    let cancelled = false;
    if (!activePdf) {
      setPageContentText('');
      setMatchingPageNumbers(null);
      return;
    }

    setLoadingPage(true);
    const params = new URLSearchParams({ page: String(currentPageNum) });
    if (pdfPageSearch.trim()) {
      params.set('q', pdfPageSearch.trim());
    }

    fetch(`/api/bayan/pdfs/${activePdf.id}/pages?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setPageContentText(data.page?.text ?? '');
        setMatchingPageNumbers(Array.isArray(data.matchingPages) ? data.matchingPages : null);
      })
      .catch(() => {
        if (!cancelled) setPageContentText('');
      })
      .finally(() => {
        if (!cancelled) setLoadingPage(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activePdf, currentPageNum, pdfPageSearch]);

  // Sliding window of numbered page chips so 500+ page volumes stay fast and readable
  const visiblePageChips = useMemo(() => {
    if (!activePdf) return [];
    if (matchingPageNumbers !== null) {
      return matchingPageNumbers.slice(0, 80);
    }
    const total = activePdf.totalPages;
    const windowRadius = 10;
    const start = Math.max(1, currentPageNum - windowRadius);
    const end = Math.min(total, start + windowRadius * 2);
    const adjustedStart = Math.max(1, end - windowRadius * 2);
    const list: number[] = [];
    for (let p = adjustedStart; p <= end; p++) {
      list.push(p);
    }
    return list;
  }, [activePdf, currentPageNum, matchingPageNumbers]);

  const visibleItems = focusedLocation
    ? items.filter(
        (b) =>
          b.location.surah === focusedLocation.surah &&
          (!focusedLocation.ayah || !b.location.ayah || b.location.ayah === focusedLocation.ayah)
      )
    : items;

  const handleBatchPdfUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    asFixedBase: boolean
  ) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    setPdfError(null);
    setPdfSuccess(null);
    setUploadingPdf(true);

    let uploadedCount = 0;
    let lastCreated: BayanPdfSummary | null = null;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadProgressText(
          `جاري استخراج وفهرسة الملف ${toArabicDigits(i + 1)} من ${toArabicDigits(files.length)}: ${file.name}`
        );
        const titleOverride = files.length === 1 ? pdfTitleInput.trim() || undefined : undefined;
        lastCreated = await onUploadPdf(file, titleOverride, asFixedBase);
        uploadedCount++;
      }

      if (lastCreated) {
        setSelectedPdfId(lastCreated.id);
        setCurrentPageNum(1);
        setPageJumpInput('1');
      }
      setPdfTitleInput('');
      setPdfSuccess(
        asFixedBase
          ? `تم تثبيت وفهرسة ${toArabicDigits(uploadedCount)} ملف PDF ضمن القاعدة الثابتة المعتمدة وربطها بالآيات.`
          : `تمت إضافة وفهرسة ${toArabicDigits(uploadedCount)} ملف PDF جديد بنجاح.`
      );
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'تعذّر رفع وفهرسة ملف PDF.');
    } finally {
      setUploadingPdf(false);
      setUploadProgressText(null);
      e.target.value = '';
    }
  };

  const handleJumpToPage = (pageNum: number) => {
    if (!activePdf) return;
    const clamped = Math.max(1, Math.min(activePdf.totalPages, pageNum));
    setCurrentPageNum(clamped);
    setPageJumpInput(String(clamped));
  };

  const handleSaveForum = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingForum(true);
    try {
      await onSaveForumConfig({
        forumUrl: forumUrlInput.trim(),
        forumTitle: forumTitleInput.trim() || 'موسوعة البيان — رابط مشاركاتي في المنتدى',
      });
      setEditingForum(false);
    } finally {
      setSavingForum(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim() || !text.trim() || !sourceUrl.trim()) {
      setError('يرجى إدخال العنوان والنص ورابط المصدر الأصلي.');
      return;
    }
    setSaving(true);
    try {
      const ayahNum = ayah.trim() ? Number(ayah) : undefined;
      await onAddItem({
        title: title.trim(),
        text: text.trim(),
        sourceUrl: sourceUrl.trim(),
        location: {
          scope: ayahNum ? 'ayah' : 'surah',
          surah,
          ayah: ayahNum,
        },
      });
      setTitle('');
      setText('');
      setSourceUrl('');
      setShowForm(false);
    } catch {
      setError('تعذّر حفظ مادة البيان.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="البيان" className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#FAF3E1] dark:bg-[#132427] border-2 border-[#C8A24E]/80 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display-ar font-bold text-2xl flex items-center gap-2.5">
            <BookMarked className="w-6 h-6 text-[#135D66] dark:text-[#57B8C4]" />
            <span>البيان الحق للقرآن — القاعدة المعتمدة</span>
          </h2>
          <p className="text-sm text-[#4F6264] dark:text-[#A3B8BA] mt-1">
            ملفات PDF المثبّتة هي القاعدة الثابتة والمصدر الوحيد الذي يجيب منه مساعد الذكاء الاصطناعي، مع خيارات الإضافة أدناه.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <div className="px-3.5 py-2 rounded-xl bg-[#D7ECEE] dark:bg-[#17484F] text-[#0E4A52] dark:text-[#EAF9FA] border border-[#4AA1AC]">
            القاعدة الثابتة: {toArabicDigits(fixedBasePdfs.length)} ملف
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/70">
            مصادر مضافة: {toArabicDigits(addedPdfs.length)} · إجمالي الصفحات: {toArabicDigits(totalIndexedPages)}
          </div>
        </div>
      </div>

      {/* 1. القاعدة الثابتة المعتمدة (Fixed Base PDFs — Sole AI Source) */}
      <div className="rounded-2xl parchment-surface border-2 border-[#135D66]/65 dark:border-[#4AA1AC]/65 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#C8A24E]/35">
          <div>
            <h3 className="font-display-ar font-bold text-xl flex items-center gap-2 text-[#132B2E] dark:text-[#F4EBD6]">
              <ShieldCheck className="w-5 h-5 text-[#135D66] dark:text-[#57B8C4]" />
              <span>القاعدة الثابتة لملفات البيان (المصدر الوحيد للذكاء)</span>
            </h3>
            <p className="text-xs text-[#4F6264] dark:text-[#9BB0B2] mt-1">
              مجلدات البيان المثبّتة هنا محفوظة ومحمية من الحذف العرضي، ويُعاد تحميلها وفهرستها تلقائيًا. يمكنك تحديد جميع ملفات PDF دفعة واحدة لتثبيتها في القاعدة.
            </p>
          </div>

          <label className="min-h-[42px] px-4 rounded-xl bg-[#135D66] hover:bg-[#0F4C54] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors shrink-0">
            <Lock className="w-4 h-4" />
            <span>{uploadingPdf ? 'جاري الفهرسة...' : 'رفع وتثبيت في القاعدة الثابتة'}</span>
            <input
              type="file"
              accept=".pdf,application/pdf"
              multiple
              onChange={(e) => handleBatchPdfUpload(e, true)}
              disabled={uploadingPdf}
              className="sr-only"
            />
          </label>
        </div>

        {uploadProgressText && (
          <div className="p-3 rounded-xl bg-[#FFF7DF] dark:bg-[#2B2412] border border-[#C8A24E] text-xs font-semibold text-[#6F4E11] dark:text-[#F3DC99]">
            {uploadProgressText}
          </div>
        )}
        {pdfError && (
          <div className="p-3 rounded-xl bg-[#FCEAE8] dark:bg-[#3A181A] border border-[#C95C5C]/60 text-xs text-[#8B1E24] dark:text-[#F5A8A8]">
            {pdfError}
          </div>
        )}
        {pdfSuccess && (
          <div className="p-3 rounded-xl bg-[#D7ECEE] dark:bg-[#17484F] border border-[#4AA1AC] text-xs text-[#0E4A52] dark:text-[#EAF9FA]">
            {pdfSuccess}
          </div>
        )}

        {fixedBasePdfs.length === 0 ? (
          <div className="p-5 rounded-xl bg-white/60 dark:bg-[#0D1A1C]/60 border border-[#C8A24E]/45 text-center space-y-1.5">
            <p className="font-semibold text-sm">لا توجد مجلدات مثبّتة في القاعدة الثابتة بعد</p>
            <p className="text-xs text-[#5A6B6D] dark:text-[#9BB0B2]">
              اضغط «رفع وتثبيت في القاعدة الثابتة» واختر ملف أو جميع ملفات البيان (PDF) دفعة واحدة لبناء القاعدة الثابتة.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {fixedBasePdfs.map((doc) => {
              const isSelected = activePdf?.id === doc.id;
              return (
                <div
                  key={doc.id}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                    isSelected
                      ? 'bg-[#D7ECEE] dark:bg-[#17484F] border-[#135D66] dark:border-[#4AA1AC]'
                      : 'bg-white/80 dark:bg-[#0D1A1C]/80 border-[#C8A24E]/55 hover:border-[#135D66]/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPdfId(doc.id);
                      setCurrentPageNum(1);
                      setPageJumpInput('1');
                      setPdfPageSearch('');
                    }}
                    className="flex-1 text-right min-w-0 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#135D66] dark:text-[#68C7D2] shrink-0" />
                      <span className="font-bold text-sm truncate">{doc.title}</span>
                    </div>
                    <div className="text-[11px] text-[#5A6B6D] dark:text-[#9BB0B2] mt-0.5">
                      {toArabicDigits(doc.totalPages)} صفحة
                      {doc.statementCount ? ` · ${toArabicDigits(doc.statementCount)} بيان` : ''}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFixedPdf(doc.id, false)}
                    title="نقل إلى المصادر المضافة لفك التثبيت"
                    aria-label={`فك تثبيت ${doc.title}`}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5A6B6D] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. خيارات الإضافة إلى القاعدة (Add New PDF, Manual Text, Forum Link) */}
      <div className="rounded-2xl parchment-surface border-2 border-[#C8A24E]/80 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#C8A24E]/35">
          <div>
            <h3 className="font-display-ar font-bold text-xl flex items-center gap-2">
              <Plus className="w-5 h-5 text-[#135D66] dark:text-[#57B8C4]" />
              <span>خيارات إضافة مصادر جديدة إلى البيان</span>
            </h3>
            <p className="text-xs text-[#4F6264] dark:text-[#9BB0B2] mt-1">
              أضف ملفات PDF إضافية، أو مادة بيان نصية مرتبطة بسورة وآية، أو رابط موسوعة البيان في المنتدى.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (focusedLocation) {
                  setSurah(focusedLocation.surah);
                  setAyah(focusedLocation.ayah ? String(focusedLocation.ayah) : '1');
                }
                setShowForm((v) => !v);
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E] text-xs sm:text-sm font-semibold flex items-center gap-1.5 hover:bg-[#DFD2B4] cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
              <span>إضافة مادة نصية</span>
            </button>

            <button
              type="button"
              onClick={() => setEditingForum((v) => !v)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E] text-xs sm:text-sm font-semibold flex items-center gap-1.5 hover:bg-[#DFD2B4] cursor-pointer"
            >
              <Globe className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
              <span>{forumConfig.forumUrl ? 'تعديل رابط المنتدى' : 'إضافة رابط المنتدى'}</span>
            </button>
          </div>
        </div>

        {/* Add Extra PDF Files Control */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-white/65 dark:bg-[#0D1A1C]/65 border border-[#C8A24E]/50">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <input
              type="text"
              value={pdfTitleInput}
              onChange={(e) => setPdfTitleInput(e.target.value)}
              placeholder="عنوان مخصص لملف PDF الجديد (اختياري)"
              className="h-10 px-3 rounded-xl bg-white dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-xs sm:text-sm min-w-[220px] flex-1"
            />
            <label className="h-10 px-4 rounded-xl bg-[#135D66] hover:bg-[#0F4C54] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors shrink-0">
              <FileUp className="w-4 h-4" />
              <span>{uploadingPdf ? 'جاري الفهرسة...' : 'إضافة ملف PDF جديد'}</span>
              <input
                type="file"
                accept=".pdf,application/pdf"
                multiple
                onChange={(e) => handleBatchPdfUpload(e, false)}
                disabled={uploadingPdf}
                className="sr-only"
              />
            </label>
          </div>

          {forumConfig.forumUrl && (
            <a
              href={forumConfig.forumUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-4 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/75 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
              <span>فتح موسوعة البيان</span>
            </a>
          )}
        </div>

        {/* Added (Non-Fixed) PDFs List */}
        {addedPdfs.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#4F6264] dark:text-[#9BB0B2]">
              ملفات PDF المضافة ({toArabicDigits(addedPdfs.length)}):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {addedPdfs.map((doc) => {
                const isSelected = activePdf?.id === doc.id;
                return (
                  <div
                    key={doc.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-[#D7ECEE] dark:bg-[#17484F] border-[#4AA1AC]'
                        : 'bg-white/75 dark:bg-[#0D1A1C]/75 border-[#C8A24E]/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPdfId(doc.id);
                        setCurrentPageNum(1);
                        setPageJumpInput('1');
                        setPdfPageSearch('');
                      }}
                      className="flex-1 text-right min-w-0 cursor-pointer"
                    >
                      <div className="font-bold text-sm truncate">{doc.title}</div>
                      <div className="text-[11px] text-[#5A6B6D] dark:text-[#9BB0B2]">
                        {toArabicDigits(doc.totalPages)} صفحة مرتبة ومرقّمة
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleFixedPdf(doc.id, true)}
                      title="تثبيت في القاعدة الثابتة"
                      aria-label={`تثبيت ${doc.title} في القاعدة الثابتة`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[#135D66] dark:text-[#68C7D2] hover:bg-black/5 cursor-pointer shrink-0"
                    >
                      <Lock className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePdf(doc.id)}
                      aria-label={`حذف ${doc.title}`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[#9E2A2B] dark:text-[#F28B82] hover:bg-black/5 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Forum URL Edit Form */}
        {editingForum && (
          <form onSubmit={handleSaveForum} className="pt-3 border-t border-[#C8A24E]/35 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={forumTitleInput}
              onChange={(e) => setForumTitleInput(e.target.value)}
              placeholder="عنوان الرابط (مثال: موسوعة البيان — مشاركاتي)"
              className="sm:col-span-4 h-10 px-3 rounded-xl bg-white dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm"
            />
            <input
              type="url"
              dir="ltr"
              value={forumUrlInput}
              onChange={(e) => setForumUrlInput(e.target.value)}
              placeholder="https://..."
              required
              className="sm:col-span-6 h-10 px-3 rounded-xl bg-white dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm font-mono"
            />
            <button
              type="submit"
              disabled={savingForum}
              className="sm:col-span-2 h-10 px-4 rounded-xl bg-[#135D66] text-white text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{savingForum ? 'حفظ...' : 'حفظ'}</span>
            </button>
          </form>
        )}
      </div>

      {/* 3. Paginated Sequential PDF Reader (Loads Pages On Demand from Server) */}
      {activePdf && (
        <div className="rounded-2xl parchment-surface border-2 border-[#C8A24E]/80 p-5 space-y-3">
          {/* Page Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#C8A24E]/35">
            <div>
              <div className="font-bold text-base flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#135D66] dark:text-[#57B8C4]" />
                <span>{activePdf.title}</span>
                {activePdf.isFixedBase && (
                  <span className="px-2 py-0.5 rounded-md bg-[#D7ECEE] dark:bg-[#17484F] text-[#0E4A52] dark:text-[#EAF9FA] text-[11px] font-bold">
                    قاعدة ثابتة
                  </span>
                )}
              </div>
              <div className="text-xs text-[#135D66] dark:text-[#68C7D2] font-semibold mt-0.5">
                صفحة رقم {toArabicDigits(currentPageNum)} من {toArabicDigits(activePdf.totalPages)}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Search within pages */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#5A6B6D] absolute right-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pdfPageSearch}
                  onChange={(e) => setPdfPageSearch(e.target.value)}
                  placeholder="بحث داخل الصفحات..."
                  className="h-9 pr-8 pl-2.5 rounded-lg bg-[#FAF3E1] dark:bg-[#132427] border border-[#C8A24E]/50 text-xs w-44"
                />
              </div>

              {/* Direct Page Number Jump */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const num = Number(pageJumpInput);
                  if (Number.isFinite(num)) handleJumpToPage(num);
                }}
                className="flex items-center gap-1"
              >
                <input
                  type="number"
                  min={1}
                  max={activePdf.totalPages}
                  value={pageJumpInput}
                  onChange={(e) => setPageJumpInput(e.target.value)}
                  aria-label="رقم الصفحة"
                  className="w-16 h-9 px-2 rounded-lg bg-[#FAF3E1] dark:bg-[#132427] border border-[#C8A24E]/50 text-xs text-center"
                />
                <button
                  type="submit"
                  className="h-9 px-2.5 rounded-lg bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/60 text-xs font-semibold cursor-pointer"
                >
                  انتقال
                </button>
              </form>

              {/* Prev / Next sequential page buttons */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={currentPageNum <= 1}
                  onClick={() => handleJumpToPage(currentPageNum - 1)}
                  aria-label="الصفحة السابقة"
                  className="w-9 h-9 rounded-lg bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/60 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={currentPageNum >= activePdf.totalPages}
                  onClick={() => handleJumpToPage(currentPageNum + 1)}
                  aria-label="الصفحة التالية"
                  className="w-9 h-9 rounded-lg bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/60 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Ordered Sequential Page Number Index Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2">
            {matchingPageNumbers !== null && (
              <span className="text-xs font-semibold text-[#135D66] dark:text-[#68C7D2] shrink-0 ml-1">
                نتائج البحث ({toArabicDigits(matchingPageNumbers.length)}):
              </span>
            )}
            {visiblePageChips.map((pageNum) => {
              const isCurrent = pageNum === currentPageNum;
              const matchesSearch = matchingPageNumbers !== null;
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => handleJumpToPage(pageNum)}
                  className={`min-w-[36px] h-8 px-2 rounded-lg text-xs font-bold border shrink-0 transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-[#135D66] text-white border-[#135D66]'
                      : matchesSearch
                      ? 'bg-[#F3DC99] dark:bg-[#5E4917] border-[#C8A24E]'
                      : 'bg-[#FAF3E1] dark:bg-[#132427] border-[#C8A24E]/45 hover:bg-[#EBE1CA]'
                  }`}
                >
                  {toArabicDigits(pageNum)}
                </button>
              );
            })}
          </div>

          {/* Active Page Content */}
          <div className="p-4 rounded-xl bg-[#FBF6E8] dark:bg-[#132427] border border-[#C8A24E]/50 min-h-[240px] max-h-[460px] overflow-y-auto">
            {loadingPage ? (
              <p className="text-xs text-[#5A6B6D] dark:text-[#9BB0B2] text-center py-10">
                جاري تحميل محتوى الصفحة رقم {toArabicDigits(currentPageNum)}...
              </p>
            ) : pageContentText ? (
              <p className="text-sm sm:text-base leading-[2] whitespace-pre-line">
                {pageContentText}
              </p>
            ) : (
              <p className="text-xs text-[#5A6B6D] dark:text-[#9BB0B2] text-center py-10">
                هذه الصفحة فارغة أو لا تحتوي على نص قابل للاستخراج (قد تكون صفحة مصورة بدون طبقة نصية).
              </p>
            )}
          </div>
        </div>
      )}

      {/* Focused Location Filter Banner */}
      {focusedLocation && (
        <div className="rounded-xl bg-[#D7ECEE] dark:bg-[#17484F] border border-[#4AA1AC] px-4 py-2.5 flex items-center justify-between text-sm">
          <span>
            عرض البيان المرتبط بموضع: سورة {getSurahMeta(focusedLocation.surah)?.name}
            {focusedLocation.ayah ? ` · الآية ${toArabicDigits(focusedLocation.ayah)}` : ''}
          </span>
          <button
            type="button"
            onClick={onClearFocus}
            className="px-3 py-1 rounded-lg bg-white/75 dark:bg-black/25 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>عرض الكل</span>
          </button>
        </div>
      )}

      {/* Owner Add Bayan Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl parchment-surface border-2 border-[#C8A24E] p-5 space-y-3 shadow-sm"
        >
          <h3 className="font-bold text-base">إضافة مادة بيان نصية جديدة</h3>
          {error && <p className="text-xs text-[#9E2A2B] dark:text-[#F28B82]">{error}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1">السورة المرتبطة</label>
              <select
                value={surah}
                onChange={(e) => setSurah(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm"
              >
                {SURAH_METADATA.map((s) => (
                  <option key={s.number} value={s.number}>
                    {toArabicDigits(s.number)}. سورة {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs mb-1">رقم الآية (اتركه فارغًا لربط السورة)</label>
              <input
                type="number"
                min={1}
                max={getSurahMeta(surah)?.ayahCount ?? 286}
                value={ayah}
                onChange={(e) => setAyah(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm"
              />
            </div>
          </div>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="عنوان البيان"
            required
            className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm"
          />

          <textarea
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="نص البيان..."
            required
            className="w-full p-3 rounded-xl bg-white dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm leading-relaxed"
          />

          <input
            type="url"
            dir="ltr"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://example.com/source-article"
            required
            className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm font-mono"
          />

          <div className="flex gap-2.5 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="px-6 h-10 rounded-xl bg-[#135D66] text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'جاري الحفظ...' : 'حفظ البيان'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-5 h-10 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/60 text-sm cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </form>
      )}

      {/* Manual Bayan List (if any added) */}
      {visibleItems.length > 0 && (
        <div className="space-y-4">
          <h3 className="font-bold text-base px-1">المواد النصية المضافة ({toArabicDigits(visibleItems.length)})</h3>
          {visibleItems.map((item) => {
            const sMeta = getSurahMeta(item.location.surah);
            return (
              <article
                key={item.id}
                className="rounded-2xl parchment-surface border-2 border-[#C8A24E]/75 p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="font-display-ar font-bold text-xl text-[#132B2E] dark:text-[#F4EBD6]">
                      {item.title}
                    </h4>
                    <p className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA] mt-0.5">
                      سورة {sMeta?.name ?? item.location.surah}
                      {item.location.ayah ? ` · الآية ${toArabicDigits(item.location.ayah)}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    aria-label={`حذف ${item.title}`}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-[#9E2A2B] dark:text-[#F28B82] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-sm leading-relaxed whitespace-pre-line">{item.text}</p>

                <div className="pt-2 flex flex-wrap items-center gap-3 border-t border-[#C8A24E]/35">
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#135D66] hover:bg-[#0F4C54] text-white text-xs font-semibold transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>فتح المصدر الأصلي</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => onGoToMushaf(item.location.surah, item.location.ayah)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/60 text-xs font-semibold cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#135D66] dark:text-[#68C7D2]" />
                    <span>الانتقال إلى الموضع في المصحف</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
