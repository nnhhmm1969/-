import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  List,
  CheckCircle2,
  RotateCcw,
  Star,
  Volume2,
  Copy,
  NotebookPen,
  Mic,
  BookMarked,
  X,
  Upload,
  ExternalLink,
  AlertTriangle,
  Square,
  Play,
  Pause,
  RefreshCw,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import {
  decodeQuranFileBytes,
  type QuranVerse,
  type QuranValidationSummary,
  TANZIL_DOWNLOAD_URL,
  TANZIL_URL,
} from '../utils/quranParser';
import {
  JUZ_METADATA,
  SURAH_METADATA,
  getJuzForVerse,
  getSurahMeta,
} from '../data/mushafMetadata';
import {
  ISLAM_SOBHI_SOURCE_URL,
  ISLAM_SOBHI_SURAH_AUDIO,
} from '../data/islamSobhiAudio';
import {
  segmentArabicWordLetters,
  toArabicDigits,
  tokenizeAyahWords,
} from '../utils/arabicText';
import {
  buildSurahWordTimeline,
  findActiveWordAtTime,
  getDefaultSurahIntroOffset,
  getSeekTimeForTarget,
} from '../utils/audioSync';
import {
  findQuotesForVerse,
  getVerseIdsWithBayanInSurah,
} from '../utils/bayanMatcher';
import type {
  AppSettings,
  BayanItem,
  MatchedBayanQuote,
  ReciterConfig,
  SelectionScope,
  TextLocationRef,
  VerseMarkers,
} from '../types';
import { AyahMedallion } from './AyahMedallion';
import { QuranIndexDrawer } from './QuranIndexDrawer';

interface QuranViewProps {
  quranStatus: 'loading' | 'valid' | 'missing' | 'invalid';
  verses: QuranVerse[];
  copyrightNotice: string[];
  validationSummary?: QuranValidationSummary;
  importError?: string | null;
  onImportQuranFile: (rawText: string) => Promise<void>;
  currentSurah: number;
  focusedAyah?: number | null;
  onChangePosition: (surah: number, ayah?: number | null) => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  markers: VerseMarkers;
  onToggleMarker: (type: keyof VerseMarkers, verseId: string) => void;
  bayanItems: BayanItem[];
  bayanPdfCount: number;
  reciters: ReciterConfig[];
  onOpenNoteModal: (loc: TextLocationRef, verseText: string) => void;
  onOpenRecordingModal: (loc: TextLocationRef) => void;
  onOpenPdfPage: (pdfId: string, pageNumber: number) => void;
  onGoToBayanSection: () => void;
}

interface AyahMenuTarget {
  verse: QuranVerse;
  wordIndex?: number;
  wordText?: string;
  letterIndex?: number;
  letterText?: string;
  x: number;
  y: number;
}

function formatAudioClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '٠:٠٠';
  const total = Math.floor(sec);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => toArabicDigits(String(n).padStart(2, '0'));
  if (hrs > 0) {
    return `${toArabicDigits(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${toArabicDigits(mins)}:${pad(secs)}`;
}

function getDynamicQuoteModalSize(quoteLength: number): string {
  if (quoteLength <= 180) return 'max-w-md';
  if (quoteLength <= 550) return 'max-w-xl';
  if (quoteLength <= 1100) return 'max-w-3xl';
  return 'max-w-4xl';
}

export function QuranView({
  quranStatus,
  verses,
  copyrightNotice,
  validationSummary,
  importError,
  onImportQuranFile,
  currentSurah,
  focusedAyah,
  onChangePosition,
  settings,
  onUpdateSettings,
  markers,
  onToggleMarker,
  bayanItems,
  bayanPdfCount,
  reciters,
  onOpenNoteModal,
  onOpenRecordingModal,
  onOpenPdfPage,
  onGoToBayanSection,
}: QuranViewProps) {
  const [indexOpen, setIndexOpen] = useState(false);
  const [replaceDrawerOpen, setReplaceDrawerOpen] = useState(false);
  const [replaceSuccess, setReplaceSuccess] = useState<string | null>(null);
  const [selectedAyahId, setSelectedAyahId] = useState<string | null>(null);
  const [scopeChoice, setScopeChoice] = useState<SelectionScope>('ayah');
  const [selectedWord, setSelectedWord] = useState<{
    verseId: string;
    wordIndex: number;
    wordText: string;
  } | null>(null);
  const [selectedLetter, setSelectedLetter] = useState<{
    verseId: string;
    wordIndex: number;
    letterIndex: number;
    letterText: string;
  } | null>(null);

  const [contextMenu, setContextMenu] = useState<AyahMenuTarget | null>(null);
  const [bayanPopoverOpen, setBayanPopoverOpen] = useState(false);
  const [activeQuoteModal, setActiveQuoteModal] = useState<MatchedBayanQuote | null>(null);

  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Synchronized Audio Playback State
  const [audioVisible, setAudioVisible] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [introOffsetSec, setIntroOffsetSec] = useState(() =>
    getDefaultSurahIntroOffset(currentSurah)
  );
  const [playingSurah, setPlayingSurah] = useState<number | null>(null);

  const longPressTimerRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const verseRefs = useRef<Record<string, HTMLElement | null>>({});

  const surahVerses = useMemo(
    () => verses.filter((v) => v.surah === currentSurah),
    [verses, currentSurah]
  );

  const surahMeta = getSurahMeta(currentSurah);
  const activeAyahNumber = focusedAyah ?? surahVerses[0]?.ayah ?? 1;
  const currentJuz = getJuzForVerse(currentSurah, activeAyahNumber);

  const activeSurahAudioMeta = ISLAM_SOBHI_SURAH_AUDIO[currentSurah];

  const effectiveDuration =
    playingSurah === currentSurah && audioDuration > 0
      ? audioDuration
      : activeSurahAudioMeta?.durationSec ?? 0;

  const wordTimeline = useMemo(
    () =>
      buildSurahWordTimeline(
        surahVerses,
        effectiveDuration,
        introOffsetSec
      ),
    [surahVerses, effectiveDuration, introOffsetSec]
  );

  const activeSyncedWord = useMemo(() => {
    if (!audioVisible || playingSurah !== currentSurah) return null;
    if (!audioPlaying && audioCurrentTime <= 0) return null;
    return findActiveWordAtTime(wordTimeline, audioCurrentTime);
  }, [audioVisible, playingSurah, currentSurah, audioPlaying, audioCurrentTime, wordTimeline]);

  // Verse IDs in current surah that have PDF or manual Bayan matches (fetched from server)
  const [verseIdsWithBayan, setVerseIdsWithBayan] = useState<Set<string>>(() => new Set());
  const [contextBayanQuotes, setContextBayanQuotes] = useState<MatchedBayanQuote[]>([]);
  const [loadingContextQuotes, setLoadingContextQuotes] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (surahVerses.length === 0) {
      setVerseIdsWithBayan(new Set());
      return;
    }
    const localSet = getVerseIdsWithBayanInSurah(surahVerses, [], bayanItems);
    setVerseIdsWithBayan(localSet);

    fetch(`/api/bayan/surah/${currentSurah}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.verseIds)) {
          setVerseIdsWithBayan(new Set(data.verseIds as string[]));
        }
      })
      .catch(() => {
        // Keep local manual items fallback
      });

    return () => {
      cancelled = true;
    };
  }, [currentSurah, surahVerses, bayanPdfCount, bayanItems]);

  useEffect(() => {
    let cancelled = false;
    if (!contextMenu) {
      setContextBayanQuotes([]);
      setLoadingContextQuotes(false);
      return;
    }

    const v = contextMenu.verse;
    setLoadingContextQuotes(true);
    setContextBayanQuotes(findQuotesForVerse(v, [], bayanItems));

    fetch(`/api/bayan/verse/${v.surah}/${v.ayah}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.quotes)) {
          setContextBayanQuotes(data.quotes as MatchedBayanQuote[]);
        }
      })
      .catch(() => {
        // Keep local fallback
      })
      .finally(() => {
        if (!cancelled) setLoadingContextQuotes(false);
      });

    return () => {
      cancelled = true;
    };
  }, [contextMenu, bayanPdfCount, bayanItems]);

  // Reset intro offset default when surah changes
  useEffect(() => {
    setIntroOffsetSec(getDefaultSurahIntroOffset(currentSurah));
  }, [currentSurah]);

  // Scroll to focused ayah when navigated from Index, Search, Notes, or AI
  useEffect(() => {
    if (!focusedAyah) return;
    const id = `${currentSurah}:${focusedAyah}`;
    setSelectedAyahId(id);
    const el = verseRefs.current[id];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [currentSurah, focusedAyah, surahVerses.length]);

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  useEffect(() => {
    const handleScroll = () => cancelLongPress();
    const handleSelectionChange = () => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
        cancelLongPress();
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('selectionchange', handleSelectionChange);
      cancelLongPress();
    };
  }, []);

  // Poll smooth word-sync timer while playing
  useEffect(() => {
    if (!audioPlaying) return;
    const id = window.setInterval(() => {
      if (audioRef.current) {
        setAudioCurrentTime(audioRef.current.currentTime);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [audioPlaying]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    setReplaceSuccess(null);
    try {
      const buf = await file.arrayBuffer();
      const decodedText = decodeQuranFileBytes(new Uint8Array(buf));
      await onImportQuranFile(decodedText);
      setReplaceDrawerOpen(false);
      setReplaceSuccess('تم استبدال النص القرآني بالكامل بنجاح بعد التحقق من جميع السور والآيات.');
      setTimeout(() => setReplaceSuccess(null), 4000);
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const startOrSeekSurahAudio = (targetSurah: number, seekSeconds = 0) => {
    const reciter = reciters.find((r) => r.id === settings.selectedReciterId) ?? reciters[0];

    if (settings.offlineEnabled && !navigator.onLine) {
      setAudioError('تشغيل التلاوة الصوتية يتطلب اتصالًا بالإنترنت أو مصدرًا صوتيًا محليًا.');
      setAudioVisible(true);
      setAudioPlaying(false);
      return;
    }

    // Use Islam Sobhi way2quran surah MP3s for default reciter or fallback
    const entry = ISLAM_SOBHI_SURAH_AUDIO[targetSurah];
    if (!entry && !reciter?.audioUrlTemplate) {
      setAudioError(`لا يوجد مصدر صوتي متاح للسورة المختارة بصوت ${reciter?.name ?? 'القارئ'}.`);
      setAudioVisible(true);
      return;
    }

    const audioUrl = entry?.url;
    if (!audioUrl) return;

    setAudioError(null);
    setAudioVisible(true);

    const isSameLoaded =
      audioRef.current &&
      playingSurah === targetSurah &&
      audioRef.current.src === audioUrl;

    if (isSameLoaded && audioRef.current) {
      try {
        audioRef.current.currentTime = Math.max(0, seekSeconds);
      } catch {
        // wait until seekable
      }
      setAudioCurrentTime(seekSeconds);
      audioRef.current.playbackRate = playbackRate;
      audioRef.current
        .play()
        .then(() => {
          setAudioPlaying(true);
          setAudioLoading(false);
        })
        .catch(() => {
          setAudioError(`تعذّر بدء التشغيل الصوتي بصوت ${reciter?.name ?? 'إسلام صبحي'}.`);
          setAudioPlaying(false);
          setAudioLoading(false);
        });
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    const audio = new Audio(audioUrl);
    audio.preload = 'metadata';
    audio.playbackRate = playbackRate;
    audioRef.current = audio;
    setPlayingSurah(targetSurah);
    setAudioLoading(true);
    setAudioDuration(entry.durationSec);
    setAudioCurrentTime(seekSeconds);

    let appliedInitialSeek = false;
    const applyInitialSeek = () => {
      if (appliedInitialSeek || seekSeconds <= 0) return;
      if (audio.readyState >= 1) {
        try {
          audio.currentTime = Math.min(seekSeconds, audio.duration || seekSeconds);
          appliedInitialSeek = true;
        } catch {
          // ignore
        }
      }
    };

    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setAudioDuration(audio.duration);
      }
      applyInitialSeek();
      setAudioLoading(false);
    };

    audio.oncanplay = () => {
      applyInitialSeek();
      setAudioLoading(false);
    };

    audio.ontimeupdate = () => {
      setAudioCurrentTime(audio.currentTime);
    };

    audio.onended = () => {
      setAudioPlaying(false);
      setAudioCurrentTime(0);
    };

    audio.onerror = () => {
      setAudioPlaying(false);
      setAudioLoading(false);
      setAudioError(`تعذّر تحميل التلاوة الصوتية لسورة ${getSurahMeta(targetSurah)?.name ?? targetSurah}.`);
    };

    audio
      .play()
      .then(() => {
        applyInitialSeek();
        setAudioPlaying(true);
        setAudioLoading(false);
      })
      .catch(() => {
        setAudioPlaying(false);
        setAudioLoading(false);
        setAudioError(`تعذّر تشغيل الصوت تلقائيًا. اضغط زر التشغيل للمتابعة.`);
      });
  };

  const togglePlayPause = () => {
    if (!audioRef.current || playingSurah !== currentSurah) {
      startOrSeekSurahAudio(currentSurah, 0);
      return;
    }
    if (audioPlaying) {
      audioRef.current.pause();
      setAudioPlaying(false);
    } else {
      audioRef.current
        .play()
        .then(() => setAudioPlaying(true))
        .catch(() => setAudioError('تعذّر استئناف التلاوة.'));
    }
  };

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setAudioPlaying(false);
    setAudioVisible(false);
    setAudioCurrentTime(0);
    setPlayingSurah(null);
    setAudioError(null);
  };

  // Missing or Invalid File State
  if (quranStatus === 'loading') {
    return (
      <div className="rounded-3xl parchment-surface border-2 border-[#C8A24E]/70 p-10 text-center space-y-3">
        <div className="w-10 h-10 mx-auto rounded-full border-3 border-[#135D66] border-t-transparent animate-spin" />
        <p className="font-display-ar text-xl">جاري فحص واستيراد النص القرآني...</p>
      </div>
    );
  }

  if (quranStatus !== 'valid') {
    return (
      <section
        aria-label="حالة ملف القرآن الكريم"
        className="rounded-3xl parchment-surface border-2 border-[#C8A24E] p-6 sm:p-8 shadow-md max-w-3xl mx-auto space-y-5"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-7 h-7 text-[#9E2A2B] dark:text-[#F28B82] shrink-0 mt-0.5" />
          <div className="space-y-2">
            <h2 className="font-display-ar text-2xl font-bold">
              {quranStatus === 'missing'
                ? 'ملف القرآن الكريم غير موجود داخل المشروع'
                : 'فشل التحقق من سلامة ملف القرآن الكريم'}
            </h2>
            <p className="text-sm leading-relaxed text-[#435557] dark:text-[#BFD0D2]">
              يلزم وجود ملف نصي كامل يحتوي على القرآن الكريم كاملًا (١١٤ سورة و٦٢٣٦ آية بمعرّفات فريدة). لا يولّد التطبيق أي نص قرآني بديل عند غياب الملف أو عدم اكتماله.
            </p>
          </div>
        </div>

        {validationSummary && validationSummary.errors.length > 0 && (
          <div className="p-4 rounded-2xl bg-[#FCEAE8]/80 dark:bg-[#3A181A]/60 border border-[#C95C5C]/50 space-y-1.5">
            <div className="text-sm font-bold text-[#8B1E24] dark:text-[#F5A8A8]">
              نتائج فحص الملف ({toArabicDigits(validationSummary.surahCount)} سورة · {toArabicDigits(validationSummary.ayahCount)} آية):
            </div>
            <ul className="list-disc list-inside text-xs space-y-1 text-[#6C1D22] dark:text-[#F5C7C7]">
              {validationSummary.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {importError && (
          <div className="p-3.5 rounded-xl bg-[#FCEAE8] dark:bg-[#3A181A] border border-[#C95C5C]/60 text-xs text-[#8B1E24] dark:text-[#F5A8A8]">
            {importError}
          </div>
        )}

        <div className="p-4 rounded-2xl bg-white/65 dark:bg-[#0D1A1C]/75 border border-[#C8A24E]/55 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="min-h-[46px] px-5 rounded-xl bg-[#135D66] hover:bg-[#0F4C54] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors">
              <Upload className="w-4 h-4" />
              <span>{uploadingFile ? 'جاري التحقق والاستيراد...' : 'استيراد نص قرآني كامل'}</span>
              <input
                type="file"
                accept=".txt,.xml,.tsv,.csv"
                onChange={handleFileUpload}
                disabled={uploadingFile}
                className="sr-only"
              />
            </label>

            <a
              href={TANZIL_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[46px] px-5 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E] text-sm font-semibold flex items-center gap-2 hover:bg-[#E1D3B3] dark:hover:bg-[#244046] transition-colors"
            >
              <ExternalLink className="w-4 h-4 text-[#135D66] dark:text-[#57B8C4]" />
              <span>تنزيل من مشروع تنزيل (Tanzil)</span>
            </a>
          </div>
        </div>
      </section>
    );
  }

  const openOptionsMenu = (target: AyahMenuTarget, scope: SelectionScope) => {
    setSelectedAyahId(target.verse.id);
    setContextMenu(target);
    setBayanPopoverOpen(false);
    setScopeChoice(scope);
  };

  const startLongPress = (
    e: React.PointerEvent,
    verse: QuranVerse,
    wordIndex?: number,
    wordText?: string,
    letterIndex?: number,
    letterText?: string
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    cancelLongPress();
    pressOriginRef.current = { x: e.clientX, y: e.clientY };
    const targetSnapshot: AyahMenuTarget = {
      verse,
      wordIndex,
      wordText,
      letterIndex,
      letterText,
      x: e.clientX,
      y: e.clientY,
    };
    longPressTimerRef.current = window.setTimeout(() => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
        return;
      }
      openOptionsMenu(
        targetSnapshot,
        letterText !== undefined ? 'letter' : wordText !== undefined ? 'word' : 'ayah'
      );
    }, 2000);
  };

  const handlePointerMoveCheck = (e: React.PointerEvent) => {
    if (!pressOriginRef.current) return;
    const dx = Math.abs(e.clientX - pressOriginRef.current.x);
    const dy = Math.abs(e.clientY - pressOriginRef.current.y);
    if (dx > 8 || dy > 8) {
      cancelLongPress();
    }
  };

  const buildLocationFromTarget = (
    target: AyahMenuTarget,
    scope: SelectionScope
  ): TextLocationRef => ({
    scope,
    surah: target.verse.surah,
    ayah: scope === 'surah' || scope === 'juz' ? undefined : target.verse.ayah,
    juz: getJuzForVerse(target.verse.surah, target.verse.ayah),
    wordIndex: scope === 'word' || scope === 'letter' ? target.wordIndex : undefined,
    wordText: scope === 'word' || scope === 'letter' ? target.wordText : undefined,
    letterIndex: scope === 'letter' ? target.letterIndex : undefined,
    letterText: scope === 'letter' ? target.letterText : undefined,
    excerpt: target.verse.text,
  });

  const handleCopyFromMenu = async (target: AyahMenuTarget) => {
    let textToCopy = target.verse.text;
    if (scopeChoice === 'letter' && target.letterText) {
      textToCopy = target.letterText;
    } else if (scopeChoice === 'word' && target.wordText) {
      textToCopy = target.wordText;
    } else if (scopeChoice === 'surah') {
      textToCopy = surahVerses.map((v) => `${v.text} (${v.ayah})`).join(' ');
    }
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopyFeedback('تم النسخ بنجاح');
    } catch {
      setCopyFeedback('تعذّر النسخ التلقائي؛ يمكنك التحديد والنسخ مباشرة');
    }
    setTimeout(() => setCopyFeedback(null), 2200);
    setContextMenu(null);
    setBayanPopoverOpen(false);
  };

  const handleListenFromMenu = (target: AyahMenuTarget) => {
    const targetSurah = target.verse.surah;
    const seekSec =
      scopeChoice === 'surah'
        ? 0
        : getSeekTimeForTarget(
            wordTimeline,
            target.verse.ayah,
            scopeChoice === 'word' || scopeChoice === 'letter' ? target.wordIndex : undefined
          );
    setContextMenu(null);
    setBayanPopoverOpen(false);
    startOrSeekSurahAudio(targetSurah, seekSec);
  };

  const focusedVerseObj =
    verses.find((v) => v.id === selectedAyahId) ?? surahVerses[0] ?? null;

  return (
    <section aria-label="قراءة القرآن الكريم" className="space-y-4">
      {/* Top Mushaf Control Bar */}
      <div className="rounded-2xl bg-[#FAF3E1] dark:bg-[#132427] border-2 border-[#C8A24E]/80 shadow-sm p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          {/* Surah Selector */}
          <div className="flex items-center gap-1.5">
            <label htmlFor="surah-select" className="sr-only">
              اختر السورة
            </label>
            <select
              id="surah-select"
              value={currentSurah}
              onChange={(e) => onChangePosition(Number(e.target.value), 1)}
              className="h-11 px-3.5 rounded-xl bg-white/90 dark:bg-[#0D1A1C] border border-[#C8A24E] font-display-ar font-bold text-base cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#135D66]"
            >
              {SURAH_METADATA.map((s) => (
                <option key={s.number} value={s.number}>
                  {toArabicDigits(s.number)}. سورة {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Juz Selector */}
          <div className="flex items-center gap-1.5">
            <label htmlFor="juz-select" className="sr-only">
              اختر الجزء
            </label>
            <select
              id="juz-select"
              value={currentJuz}
              onChange={(e) => {
                const jMeta = JUZ_METADATA.find((j) => j.juz === Number(e.target.value));
                if (jMeta) onChangePosition(jMeta.startSurah, jMeta.startAyah);
              }}
              className="h-11 px-3 rounded-xl bg-white/90 dark:bg-[#0D1A1C] border border-[#C8A24E] text-sm font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#135D66]"
            >
              {JUZ_METADATA.map((j) => (
                <option key={j.juz} value={j.juz}>
                  {j.name}
                </option>
              ))}
            </select>
          </div>

          {/* Index Button */}
          <button
            type="button"
            onClick={() => setIndexOpen((v) => !v)}
            aria-expanded={indexOpen}
            className={`h-11 px-4 rounded-xl border font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer ${
              indexOpen
                ? 'bg-[#D7ECEE] dark:bg-[#17484F] text-[#0E4A52] dark:text-[#EAF9FA] border-[#4AA1AC]'
                : 'bg-[#EBE1CA] dark:bg-[#1C3236] border-[#C8A24E] hover:bg-[#DFD2B4]'
            }`}
          >
            <List className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
            <span>الفهرس</span>
          </button>

          {/* Play Synchronized Surah Audio */}
          <button
            type="button"
            onClick={togglePlayPause}
            className={`h-11 px-4 rounded-xl border font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer ${
              audioPlaying && playingSurah === currentSurah
                ? 'bg-[#135D66] text-white border-[#135D66]'
                : 'bg-[#EBE1CA] dark:bg-[#1C3236] border-[#C8A24E] hover:bg-[#DFD2B4]'
            }`}
          >
            {audioPlaying && playingSurah === currentSurah ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
            )}
            <span>{audioPlaying && playingSurah === currentSurah ? 'إيقاف مؤقت' : 'استماع مزامن'}</span>
          </button>

          {/* Replace Complete Quran Text Button */}
          <button
            type="button"
            onClick={() => setReplaceDrawerOpen((v) => !v)}
            aria-expanded={replaceDrawerOpen}
            className={`h-11 px-3.5 rounded-xl border font-semibold text-xs sm:text-sm flex items-center gap-1.5 transition-colors cursor-pointer ${
              replaceDrawerOpen
                ? 'bg-[#D7ECEE] dark:bg-[#17484F] text-[#0E4A52] dark:text-[#EAF9FA] border-[#4AA1AC]'
                : 'bg-white/80 dark:bg-[#0D1A1C] border-[#C8A24E]/80 hover:bg-[#EFE4CA]'
            }`}
          >
            <RefreshCw className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
            <span>استبدال النص القرآني</span>
          </button>
        </div>

        {/* Font Size Tools */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ fontSize: Math.max(18, settings.fontSize - 2) })
            }
            aria-label="تصغير خط القرآن"
            dir="ltr"
            className="w-11 h-11 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E] font-bold text-sm hover:bg-[#DFD2B4] cursor-pointer"
          >
            A-
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ fontSize: Math.min(48, settings.fontSize + 2) })
            }
            aria-label="تكبير خط القرآن"
            dir="ltr"
            className="w-11 h-11 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E] font-bold text-sm hover:bg-[#DFD2B4] cursor-pointer"
          >
            A+
          </button>
        </div>
      </div>

      {/* Atomic Full Quran Replacement Drawer (Immutable per-ayah protection) */}
      {replaceDrawerOpen && (
        <div className="rounded-2xl bg-[#FFF9EC] dark:bg-[#15282B] border-2 border-[#C8A24E] p-4 sm:p-5 space-y-3 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h3 className="font-bold text-base flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#135D66] dark:text-[#57B8C4]" />
                <span>استبدال النص القرآني كاملًا بنص قرآني جديد</span>
              </h3>
              <p className="text-xs leading-relaxed text-[#435557] dark:text-[#B5C7C9]">
                حمايةً لكتاب الله، النص القرآني محمي تمامًا ولا يقبل أي تعديل أو تحريف جزئي. يُسمح فقط باستبداله بنص قرآني كامل سليم يتضمن ١١٤ سورة و٦٢٣٦ آية بمعرّفات فريدة.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReplaceDrawerOpen(false)}
              aria-label="إغلاق لوحة استبدال النص"
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-black/5 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {importError && (
            <div className="p-3 rounded-xl bg-[#FCEAE8] dark:bg-[#3A181A] border border-[#C95C5C]/60 text-xs text-[#8B1E24] dark:text-[#F5A8A8]">
              {importError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <label className="min-h-[44px] px-5 rounded-xl bg-[#135D66] hover:bg-[#0F4C54] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors">
              <Upload className="w-4 h-4" />
              <span>{uploadingFile ? 'جاري التحقق والاستبدال...' : 'رفع ملف القرآن الكامل الجديد (TXT / XML)'}</span>
              <input
                type="file"
                accept=".txt,.xml,.tsv,.csv"
                onChange={handleFileUpload}
                disabled={uploadingFile}
                className="sr-only"
              />
            </label>
            <span className="text-xs text-[#5A6B6D] dark:text-[#9BB0B2]">
              يدعم ترميز UTF-8 وWindows-1256 وصيغة السور والأرقام {'{ ١ }'} وصيغة تنزيل.
            </span>
          </div>
        </div>
      )}

      {(replaceSuccess || copyFeedback) && (
        <div
          role="status"
          className="rounded-xl px-4 py-2.5 border bg-[#D7ECEE] dark:bg-[#17484F] border-[#4AA1AC] text-[#0E4A52] dark:text-[#EAF9FA] text-sm flex items-center gap-2"
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{copyFeedback ?? replaceSuccess}</span>
        </div>
      )}

      {/* Synchronized Islam Sobhi Audio Player Bar */}
      {audioVisible && (
        <div
          role="region"
          aria-label="مشغل التلاوة المزامن مع الكلمات"
          className="rounded-2xl bg-[#FBF6E8] dark:bg-[#132629] border-2 border-[#4AA1AC] p-3.5 sm:p-4 shadow-sm space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={audioPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                className="w-10 h-10 rounded-xl bg-[#135D66] hover:bg-[#0E4A52] text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                {audioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#132B2E] dark:text-[#F4EBD6] truncate">
                  سورة {surahMeta?.name} · بصوت القارئ إسلام صبحي
                </div>
                <div className="text-xs text-[#4F6264] dark:text-[#9BB0B2] flex flex-wrap items-center gap-2">
                  {audioLoading ? (
                    <span>جاري تحميل التلاوة الصوتية...</span>
                  ) : activeSyncedWord ? (
                    <span>
                      الآية {toArabicDigits(activeSyncedWord.ayah)} · الكلمة المتزامنة:{' '}
                      <strong className="font-quran text-sm text-[#135D66] dark:text-[#68C7D2]">
                        {activeSyncedWord.word}
                      </strong>
                    </span>
                  ) : (
                    <span>انقر أي كلمة أو آية للمزامنة والاستماع</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Playback rate */}
              <div className="flex items-center gap-1 text-xs">
                {[0.75, 1, 1.25].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setPlaybackRate(r)}
                    className={`px-2 py-1 rounded-lg border cursor-pointer ${
                      playbackRate === r
                        ? 'bg-[#135D66] text-white border-[#135D66]'
                        : 'bg-white/75 dark:bg-[#0D1A1C] border-[#C8A24E]/50'
                    }`}
                  >
                    {toArabicDigits(r)}×
                  </button>
                ))}
              </div>

              {/* Sync Intro Offset Fine-tuner */}
              <div className="flex items-center gap-1 text-[11px] bg-white/70 dark:bg-[#0D1A1C] border border-[#C8A24E]/45 rounded-lg px-2 py-1">
                <span>ضبط التزامن:</span>
                <button
                  type="button"
                  onClick={() => setIntroOffsetSec((o) => Math.max(0, +(o - 0.5).toFixed(1)))}
                  className="px-1.5 rounded bg-[#EBE1CA] dark:bg-[#1C3236] cursor-pointer"
                  aria-label="تقديم المزامنة نصف ثانية"
                >
                  -
                </button>
                <span className="font-mono min-w-[36px] text-center" dir="ltr">
                  {introOffsetSec.toFixed(1)}s
                </span>
                <button
                  type="button"
                  onClick={() => setIntroOffsetSec((o) => Math.min(20, +(o + 0.5).toFixed(1)))}
                  className="px-1.5 rounded bg-[#EBE1CA] dark:bg-[#1C3236] cursor-pointer"
                  aria-label="تأخير المزامنة نصف ثانية"
                >
                  +
                </button>
              </div>

              <a
                href={ISLAM_SOBHI_SOURCE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/50 text-xs font-semibold flex items-center gap-1 hover:underline"
              >
                <ExternalLink className="w-3 h-3" />
                <span>المصدر</span>
              </a>

              <button
                type="button"
                onClick={stopAudio}
                className="px-2.5 py-1.5 rounded-lg bg-white/75 dark:bg-black/25 border border-[#C8A24E]/45 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>إغلاق</span>
              </button>
            </div>
          </div>

          {audioError && (
            <div className="text-xs text-[#8B1E24] dark:text-[#F5A8A8] bg-[#FCEAE8] dark:bg-[#3A181A] px-3 py-1.5 rounded-lg">
              {audioError}
            </div>
          )}

          {/* Scrubber */}
          <div className="flex items-center gap-3 text-xs" dir="ltr">
            <span className="tabular-nums-ar text-[#4F6264] dark:text-[#9BB0B2] w-14 text-right">
              {formatAudioClock(audioCurrentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(1, effectiveDuration)}
              step={0.1}
              value={Math.min(audioCurrentTime, Math.max(1, effectiveDuration))}
              onChange={(e) => {
                const sec = Number(e.target.value);
                setAudioCurrentTime(sec);
                if (audioRef.current) {
                  audioRef.current.currentTime = sec;
                }
              }}
              aria-label="شريط التقدم الصوتي"
              className="flex-1 accent-[#135D66] cursor-pointer"
            />
            <span className="tabular-nums-ar text-[#4F6264] dark:text-[#9BB0B2] w-14">
              {formatAudioClock(effectiveDuration)}
            </span>
          </div>
        </div>
      )}

      {/* Inline Index Drawer */}
      <QuranIndexDrawer
        open={indexOpen}
        onClose={() => setIndexOpen(false)}
        currentSurah={currentSurah}
        markers={markers}
        onNavigate={(s, a) => onChangePosition(s, a)}
      />

      {/* Active Verse Quick Marker Bar */}
      {focusedVerseObj && (
        <div className="rounded-xl bg-[#FAF3E1]/85 dark:bg-[#132427]/85 border border-[#C8A24E]/60 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-medium text-[#3D4E50] dark:text-[#C5D5D7]">
            الآية المحددة: سورة {surahMeta?.name} · الآية {toArabicDigits(focusedVerseObj.ayah)}
            <span className="hidden sm:inline text-[#66787A] dark:text-[#8FA5A8] mr-2">
              (اضغط على أي آية لعرض الخيارات واقتباسات البيان)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'memorized', label: 'حفظ', icon: CheckCircle2 },
                { key: 'review', label: 'مراجعة', icon: RotateCcw },
                { key: 'favorite', label: 'مفضلة', icon: Star },
              ] as const
            ).map(({ key, label, icon: Icon }) => {
              const active = markers[key].includes(focusedVerseObj.id);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onToggleMarker(key, focusedVerseObj.id)}
                  className={`px-3 py-1.5 rounded-lg border font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? key === 'review'
                        ? 'bg-[#8B1E24] text-white border-[#8B1E24]'
                        : 'bg-[#135D66] text-white border-[#135D66]'
                      : 'bg-white/75 dark:bg-[#0D1A1C] border-[#C8A24E]/50 hover:bg-[#EBE1CA]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mushaf Page Surface with Thin Turquoise & Gold Margins */}
      <div className="relative rounded-3xl overflow-hidden border-2 border-[#C8A24E] shadow-lg flex">
        <div className="w-3 sm:w-5 mushaf-margin-strip shrink-0 border-l border-[#C8A24E]/70" aria-hidden="true" />

        <div className="flex-1 parchment-surface p-5 sm:p-8 lg:p-10">
          {/* Surah Banner */}
          <div className="mb-8 py-4 px-6 rounded-2xl bg-gradient-to-l from-[#135D66]/10 via-[#C8A24E]/15 to-[#135D66]/10 border-2 border-[#C8A24E]/80 text-center">
            <h2 className="font-display-ar font-bold text-2xl sm:text-3xl text-[#132B2E] dark:text-[#F4EBD6]">
              سُورَةُ {surahMeta?.name}
            </h2>
            <p className="text-xs text-[#4F6264] dark:text-[#B5C7C9] mt-1">
              {surahMeta?.revelationType} · {toArabicDigits(surahMeta?.ayahCount ?? 0)} آية · {JUZ_METADATA.find((j) => j.juz === currentJuz)?.name}
            </p>
          </div>

          {/* Verses Flow */}
          <div
            className="font-quran leading-[2.35] text-justify select-text"
            style={{
              fontSize: `${settings.fontSize}px`,
              color:
                settings.darkMode && settings.fontColor === '#1A292B'
                  ? '#F3ECE0'
                  : settings.fontColor,
            }}
          >
            {surahVerses.map((verse) => {
              const isReviewed = markers.review.includes(verse.id);
              const isMemorized = markers.memorized.includes(verse.id);
              const isFavorite = markers.favorite.includes(verse.id);
              const isAudioActiveVerse = activeSyncedWord?.verseId === verse.id;
              const isSelected = selectedAyahId === verse.id;
              const hasBayan = verseIdsWithBayan.has(verse.id);
              const tokens = tokenizeAyahWords(verse.text);

              return (
                <span
                  key={verse.id}
                  ref={(el) => {
                    verseRefs.current[verse.id] = el;
                  }}
                  onClick={(e) => {
                    const sel = window.getSelection();
                    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
                      return;
                    }
                    openOptionsMenu(
                      {
                        verse,
                        x: e.clientX,
                        y: e.clientY,
                      },
                      'ayah'
                    );
                  }}
                  onPointerDown={(e) => startLongPress(e, verse)}
                  onPointerMove={handlePointerMoveCheck}
                  onPointerUp={cancelLongPress}
                  onPointerCancel={cancelLongPress}
                  className={`inline rounded-lg px-0.5 transition-colors cursor-pointer ${
                    isAudioActiveVerse
                      ? 'bg-[#C8A24E]/20 dark:bg-[#C8A24E]/20'
                      : isSelected
                      ? 'bg-[#D7ECEE]/60 dark:bg-[#17484F]/55'
                      : isMemorized
                      ? 'bg-[#E5F0E4]/45 dark:bg-[#193A28]/35'
                      : ''
                  }`}
                >
                  {tokens.map((tok, idx) => {
                    const isSyncedWord =
                      activeSyncedWord?.verseId === verse.id &&
                      activeSyncedWord?.wordIndex === tok.wordIndex;
                    const wordHighlighted =
                      selectedWord?.verseId === verse.id && selectedWord?.wordIndex === tok.wordIndex;
                    const divineStyle =
                      isReviewed && tok.isDivineName
                        ? { color: settings.darkMode ? '#EB787E' : '#8B1E24' }
                        : undefined;
                    const waqfClass =
                      settings.highlightWaqf && (tok.isStandaloneWaqf || tok.hasWaqfMark)
                        ? 'text-[#A66A14] dark:text-[#E7BA62]'
                        : '';

                    return (
                      <span key={idx}>
                        <span
                          onClick={(e) => {
                            const sel = window.getSelection();
                            if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
                              return;
                            }
                            e.stopPropagation();
                            setSelectedWord({
                              verseId: verse.id,
                              wordIndex: tok.wordIndex,
                              wordText: tok.word,
                            });
                            openOptionsMenu(
                              {
                                verse,
                                wordIndex: tok.wordIndex,
                                wordText: tok.word,
                                x: e.clientX,
                                y: e.clientY,
                              },
                              'word'
                            );
                          }}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setSelectedWord({
                              verseId: verse.id,
                              wordIndex: tok.wordIndex,
                              wordText: tok.word,
                            });
                            startLongPress(e, verse, tok.wordIndex, tok.word);
                          }}
                          onPointerMove={handlePointerMoveCheck}
                          onPointerUp={cancelLongPress}
                          onPointerCancel={cancelLongPress}
                          style={divineStyle}
                          className={`${waqfClass} transition-colors ${
                            isSyncedWord
                              ? 'bg-[#C8A24E]/45 dark:bg-[#C8A24E]/50 text-[#0E4A52] dark:text-[#FFF8E1] rounded-md px-1 shadow-xs'
                              : wordHighlighted
                              ? 'underline decoration-[#C8A24E] decoration-2 underline-offset-8'
                              : ''
                          }`}
                        >
                          {tok.word}
                        </span>{' '}
                      </span>
                    );
                  })}

                  <AyahMedallion ayahNumber={verse.ayah} />
                  {hasBayan && (
                    <span
                      className="inline-block w-1.5 h-1.5 rounded-full bg-[#135D66] dark:bg-[#68C7D2] align-middle mx-0.5"
                      title="يوجد اقتباس في البيان لهذه الآية"
                      aria-label="مرتبط بالبيان"
                    />
                  )}
                  {(isMemorized || isReviewed || isFavorite) && (
                    <span className="sr-only">
                      {isMemorized ? 'محفوظة' : ''} {isReviewed ? 'للمراجعة' : ''} {isFavorite ? 'مفضلة' : ''}
                    </span>
                  )}{' '}
                </span>
              );
            })}
          </div>

          {/* Selected Word -> Letter+Tashkeel Granular Bar */}
          {selectedWord && selectedWord.verseId.startsWith(`${currentSurah}:`) && (
            <div className="mt-6 p-3.5 rounded-xl bg-white/65 dark:bg-[#0D1A1C]/75 border border-[#C8A24E]/50 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">تحديد دقيق (الكلمة أو الحرف بتشكيله):</span>
                <span className="font-quran text-lg px-2 py-0.5 rounded bg-[#EBE1CA] dark:bg-[#1C3236]">
                  {selectedWord.wordText}
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {segmentArabicWordLetters(selectedWord.wordText).map((unit, idx) => {
                    const active =
                      selectedLetter?.verseId === selectedWord.verseId &&
                      selectedLetter?.wordIndex === selectedWord.wordIndex &&
                      selectedLetter?.letterIndex === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setSelectedLetter({
                            verseId: selectedWord.verseId,
                            wordIndex: selectedWord.wordIndex,
                            letterIndex: idx,
                            letterText: unit,
                          })
                        }
                        className={`min-w-[30px] h-8 px-1.5 rounded-lg font-quran text-lg border cursor-pointer ${
                          active
                            ? 'bg-[#135D66] text-white border-[#135D66]'
                            : 'bg-white dark:bg-[#132427] border-[#C8A24E]/45'
                        }`}
                      >
                        {unit}
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const verseObj = verses.find((v) => v.id === selectedWord.verseId);
                  if (!verseObj) return;
                  openOptionsMenu(
                    {
                      verse: verseObj,
                      wordIndex: selectedWord.wordIndex,
                      wordText: selectedWord.wordText,
                      letterIndex: selectedLetter?.letterIndex,
                      letterText: selectedLetter?.letterText,
                      x: window.innerWidth / 2,
                      y: window.innerHeight / 2,
                    },
                    selectedLetter ? 'letter' : 'word'
                  );
                }}
                className="px-3 py-1.5 rounded-lg bg-[#135D66] text-white font-semibold cursor-pointer"
              >
                أدوات الموضع المحدد
              </button>
            </div>
          )}

          {/* Preserved Source / Copyright Footer */}
          <footer className="mt-10 pt-5 border-t border-[#C8A24E]/45 text-xs text-[#4F6264] dark:text-[#9BB0B2] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">
                نص القرآن الكريم المعتمد ({toArabicDigits(verses.length)} آية · ١١٤ سورة)
              </span>
              <a
                href={ISLAM_SOBHI_SOURCE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#135D66] dark:text-[#68C7D2] font-semibold hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>تلاوات القارئ إسلام صبحي (Way2Quran)</span>
              </a>
            </div>
            {copyrightNotice.length > 0 && (
              <div className="p-3 rounded-xl bg-white/50 dark:bg-[#0D1A1C]/50 border border-[#C8A24E]/30 space-y-0.5 text-[11px] leading-relaxed">
                {copyrightNotice.map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </div>
            )}
          </footer>
        </div>

        <div className="w-3 sm:w-5 mushaf-margin-strip shrink-0 border-r border-[#C8A24E]/70" aria-hidden="true" />
      </div>

      {/* Ayah/Word Options Menu + Smaller Attached Bayan Popover ("نافذة أصغر ولاصقة للنافذة نفسها") */}
      {contextMenu && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-3 sm:p-4"
          onClick={() => {
            setContextMenu(null);
            setBayanPopoverOpen(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col sm:flex-row items-stretch justify-center max-w-full"
          >
            {/* Primary Options Menu Window */}
            <div
              role="dialog"
              aria-label="أدوات الموضع المختار"
              className={`w-[290px] sm:w-[300px] bg-[#F7F1E2] dark:bg-[#142629] border-2 border-[#C8A24E] shadow-2xl p-4 text-[#1A292B] dark:text-[#F1EAE0] ${
                bayanPopoverOpen
                  ? 'rounded-t-2xl sm:rounded-tr-2xl sm:rounded-br-2xl sm:rounded-tl-none sm:rounded-bl-none'
                  : 'rounded-2xl'
              }`}
            >
              <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#C8A24E]/45">
                <span className="text-xs font-bold text-[#135D66] dark:text-[#68C7D2]">
                  سورة {getSurahMeta(contextMenu.verse.surah)?.name} · الآية{' '}
                  {toArabicDigits(contextMenu.verse.ayah)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    setBayanPopoverOpen(false);
                  }}
                  aria-label="إغلاق قائمة الأدوات"
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scope switcher inside popup */}
              <div className="flex flex-wrap gap-1 mb-3">
                {(
                  [
                    { id: 'letter', label: 'حرف', disabled: !contextMenu.letterText },
                    { id: 'word', label: 'كلمة', disabled: !contextMenu.wordText },
                    { id: 'ayah', label: 'آية', disabled: false },
                    { id: 'surah', label: 'سورة', disabled: false },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={s.disabled}
                    onClick={() => setScopeChoice(s.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs border cursor-pointer disabled:opacity-35 ${
                      scopeChoice === s.id
                        ? 'bg-[#135D66] text-white border-[#135D66]'
                        : 'bg-white/70 dark:bg-[#0D1A1C] border-[#C8A24E]/50'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="divide-y divide-[#C8A24E]/35">
                <button
                  type="button"
                  onClick={() => handleListenFromMenu(contextMenu)}
                  className="w-full min-h-[44px] px-2 flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 rounded-lg transition-colors cursor-pointer"
                >
                  <span className="font-medium text-sm">استماع (إسلام صبحي)</span>
                  <Volume2 className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyFromMenu(contextMenu)}
                  className="w-full min-h-[44px] px-2 flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 rounded-lg transition-colors cursor-pointer"
                >
                  <span className="font-medium text-sm">نسخ</span>
                  <Copy className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const loc = buildLocationFromTarget(contextMenu, scopeChoice);
                    setContextMenu(null);
                    setBayanPopoverOpen(false);
                    onOpenNoteModal(loc, contextMenu.verse.text);
                  }}
                  className="w-full min-h-[44px] px-2 flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 rounded-lg transition-colors cursor-pointer"
                >
                  <span className="font-medium text-sm">ملاحظة أو تذكرة</span>
                  <NotebookPen className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const loc = buildLocationFromTarget(contextMenu, scopeChoice);
                    setContextMenu(null);
                    setBayanPopoverOpen(false);
                    onOpenRecordingModal(loc);
                  }}
                  className="w-full min-h-[44px] px-2 flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 rounded-lg transition-colors cursor-pointer"
                >
                  <span className="font-medium text-sm">تسجيل صوتي</span>
                  <Mic className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
                </button>

                {/* Bayan Option -> Toggles Smaller Attached Ranked Quotes Window */}
                <button
                  type="button"
                  onClick={() => setBayanPopoverOpen((prev) => !prev)}
                  aria-expanded={bayanPopoverOpen}
                  className={`w-full min-h-[44px] px-2 flex items-center justify-between rounded-lg transition-colors cursor-pointer ${
                    bayanPopoverOpen
                      ? 'bg-[#D7ECEE] dark:bg-[#17484F] text-[#0E4A52] dark:text-[#EAF9FA]'
                      : 'hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span className="font-medium text-sm flex items-center gap-2">
                    <span>البيان</span>
                    {contextBayanQuotes.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-[#135D66] text-white text-[11px] font-bold">
                        {toArabicDigits(contextBayanQuotes.length)}
                      </span>
                    )}
                  </span>
                  <BookMarked className="w-4 h-4 text-[#135D66] dark:text-[#68C7D2]" />
                </button>
              </div>
            </div>

            {/* Smaller Attached Popover Window Flush Beside the Options Menu */}
            {bayanPopoverOpen && (
              <div
                role="dialog"
                aria-label="اقتباسات البيان المرتبطة"
                className="w-[290px] sm:w-[260px] max-h-[340px] flex flex-col bg-[#FBF6E9] dark:bg-[#102023] border-2 border-t-0 sm:border-t-2 sm:border-r-0 border-[#C8A24E] rounded-b-2xl sm:rounded-b-none sm:rounded-tl-2xl sm:rounded-bl-2xl shadow-2xl p-3 text-[#1A292B] dark:text-[#F1EAE0]"
              >
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#C8A24E]/45">
                  <span className="text-xs font-bold text-[#135D66] dark:text-[#68C7D2]">
                    اقتباسات البيان (الأكثر صلة)
                  </span>
                  <button
                    type="button"
                    onClick={() => setBayanPopoverOpen(false)}
                    aria-label="إغلاق نافذة الاقتباسات"
                    className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {loadingContextQuotes && contextBayanQuotes.length === 0 ? (
                  <div className="py-6 px-2 text-center text-xs text-[#5A6B6D] dark:text-[#9BB0B2]">
                    جاري البحث عن الاقتباسات في قاعدة البيان...
                  </div>
                ) : contextBayanQuotes.length === 0 ? (
                  <div className="py-4 px-2 text-center space-y-2.5">
                    <p className="text-xs leading-relaxed text-[#5A6B6D] dark:text-[#9BB0B2]">
                      لم يُرصد اقتباس مرتبط بهذه الآية في ملفات PDF أو مواد البيان المرفوعة بعد.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        setBayanPopoverOpen(false);
                        onGoToBayanSection();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#135D66] text-white text-xs font-semibold cursor-pointer"
                    >
                      فتح قسم البيان ورفع PDF
                    </button>
                  </div>
                ) : (
                  <div className="overflow-y-auto space-y-2 pl-0.5 flex-1">
                    {contextBayanQuotes.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setActiveQuoteModal(q)}
                        className="w-full text-right p-2.5 rounded-xl bg-white/85 dark:bg-[#172B2E] border border-[#C8A24E]/55 hover:border-[#135D66] hover:bg-[#EDF6F7] dark:hover:bg-[#1D393D] transition-colors cursor-pointer space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#135D66] dark:text-[#68C7D2]">
                            <span className="w-5 h-5 rounded-full bg-[#135D66] text-white inline-flex items-center justify-center text-[10px]">
                              {toArabicDigits(q.rank)}
                            </span>
                            <span className="truncate max-w-[130px]">{q.title}</span>
                          </span>
                          {q.pageNumber && (
                            <span className="text-[#8B6A21] dark:text-[#E5C16A] font-semibold shrink-0">
                              ص {toArabicDigits(q.pageNumber)}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] leading-relaxed text-[#3A4C4E] dark:text-[#C5D5D7] line-clamp-2">
                          {q.snippet}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Separate Quote Modal Dynamically Sized to Quote Content */}
      {activeQuoteModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`اقتباس رقم ${toArabicDigits(activeQuoteModal.rank)}`}
          onClick={() => setActiveQuoteModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${getDynamicQuoteModalSize(
              activeQuoteModal.quoteText.length
            )} max-h-[85vh] flex flex-col rounded-2xl bg-[#FBF6E8] dark:bg-[#132427] border-2 border-[#C8A24E] shadow-2xl p-5 sm:p-6 text-[#1A292B] dark:text-[#F1EAE0]`}
          >
            <div className="flex items-start justify-between gap-3 pb-3 mb-4 border-b border-[#C8A24E]/45">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#135D66] text-white text-xs font-bold">
                    اقتباس رقم {toArabicDigits(activeQuoteModal.rank)}
                  </span>
                  {activeQuoteModal.pageNumber && (
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/60 text-xs font-semibold">
                      صفحة رقم {toArabicDigits(activeQuoteModal.pageNumber)}
                    </span>
                  )}
                </div>
                <h3 className="font-display-ar font-bold text-lg sm:text-xl">
                  {activeQuoteModal.title}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setActiveQuoteModal(null)}
                aria-label="إغلاق نافذة الاقتباس"
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 pr-1">
              <p className="text-base sm:text-lg leading-[2] whitespace-pre-line text-[#1E3133] dark:text-[#EFE4CA]">
                {activeQuoteModal.quoteText}
              </p>
            </div>

            <div className="pt-4 mt-4 border-t border-[#C8A24E]/40 flex flex-wrap items-center justify-between gap-2.5">
              {activeQuoteModal.sourceType === 'pdf' &&
              activeQuoteModal.pdfId &&
              activeQuoteModal.pageNumber ? (
                <button
                  type="button"
                  onClick={() => {
                    const pId = activeQuoteModal.pdfId!;
                    const pNum = activeQuoteModal.pageNumber!;
                    setActiveQuoteModal(null);
                    setContextMenu(null);
                    setBayanPopoverOpen(false);
                    onOpenPdfPage(pId, pNum);
                  }}
                  className="px-4 h-10 rounded-xl bg-[#135D66] hover:bg-[#0F4C54] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>فتح الصفحة رقم ({toArabicDigits(activeQuoteModal.pageNumber)}) للتحقق</span>
                </button>
              ) : activeQuoteModal.sourceUrl ? (
                <a
                  href={activeQuoteModal.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 h-10 rounded-xl bg-[#135D66] hover:bg-[#0F4C54] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>فتح المصدر الأصلي</span>
                </a>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => setActiveQuoteModal(null)}
                className="px-4 h-10 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/60 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
