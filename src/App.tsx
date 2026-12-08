import { useEffect, useState } from 'react';
import { Menu, Settings, Bell, X } from 'lucide-react';
import type {
  AppSettings,
  BayanForumConfig,
  BayanItem,
  BayanPdfSummary,
  NoteItem,
  ReciterConfig,
  SectionId,
  TextLocationRef,
  VerseMarkers,
} from './types';
import {
  parseAndValidateQuranText,
  type QuranVerse,
  type QuranValidationSummary,
} from './utils/quranParser';
import {
  loadLocalBayan,
  loadLocalNotes,
  loadMarkers,
  loadOfflineQuran,
  loadReciters,
  loadSettings,
  saveLocalBayan,
  saveLocalNotes,
  saveMarkers,
  saveOfflineQuran,
  saveReciters,
  saveSettings,
} from './utils/offlineStore';
import { getSurahMeta } from './data/mushafMetadata';
import { toArabicDigits } from './utils/arabicText';
import { NAV_ITEMS, Sidebar } from './components/Sidebar';
import { HomeView } from './components/HomeView';
import { QuranView } from './components/QuranView';
import { BayanView } from './components/BayanView';
import { NotesView } from './components/NotesView';
import { AiAssistantView } from './components/AiAssistantView';
import { SmartSearchView } from './components/SmartSearchView';
import { SettingsModal } from './components/SettingsModal';
import { NoteEditorModal } from './components/NoteEditorModal';
import { AudioRecorderModal } from './components/AudioRecorderModal';

export default function App() {
  const [activeSection, setActiveSection] = useState<SectionId>('home');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [markers, setMarkers] = useState<VerseMarkers>(() => loadMarkers());
  const [reciters, setReciters] = useState<ReciterConfig[]>(() => loadReciters());
  const [bayanItems, setBayanItems] = useState<BayanItem[]>(() => loadLocalBayan());
  const [bayanPdfs, setBayanPdfs] = useState<BayanPdfSummary[]>([]);
  const [bayanForumConfig, setBayanForumConfig] = useState<BayanForumConfig>({
    forumUrl: '',
    forumTitle: 'موسوعة البيان — رابط مشاركاتي في المنتدى',
  });
  const [notes, setNotes] = useState<NoteItem[]>(() => loadLocalNotes());

  // Quran dataset state
  const [quranStatus, setQuranStatus] = useState<'loading' | 'valid' | 'missing' | 'invalid'>('loading');
  const [verses, setVerses] = useState<QuranVerse[]>([]);
  const [copyrightNotice, setCopyrightNotice] = useState<string[]>([]);
  const [validationSummary, setValidationSummary] = useState<QuranValidationSummary | undefined>();
  const [importError, setImportError] = useState<string | null>(null);
  const [downloadingOffline, setDownloadingOffline] = useState(false);

  // Navigation position inside Mushaf & Bayan PDF reader
  const [currentSurah, setCurrentSurah] = useState(1);
  const [focusedAyah, setFocusedAyah] = useState<number | null>(null);
  const [bayanFocusLocation, setBayanFocusLocation] = useState<TextLocationRef | null>(null);
  const [focusedPdfTarget, setFocusedPdfTarget] = useState<{ pdfId: string; pageNumber: number } | null>(null);

  // Modals triggered from Quran or Notes
  const [noteModalState, setNoteModalState] = useState<{
    open: boolean;
    editingNote: NoteItem | null;
    location: TextLocationRef;
    verseText?: string;
  }>({
    open: false,
    editingNote: null,
    location: { scope: 'ayah', surah: 1, ayah: 1 },
  });

  const [recordingModalState, setRecordingModalState] = useState<{
    open: boolean;
    location: TextLocationRef;
  }>({
    open: false,
    location: { scope: 'ayah', surah: 1, ayah: 1 },
  });

  const [activeReminderBanner, setActiveReminderBanner] = useState<NoteItem | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.darkMode);
  }, [settings.darkMode]);

  // Initial load of Quran, Bayan, and Notes (with offline fallback)
  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      // Load Quran
      try {
        if (settings.offlineEnabled) {
          const cached = await loadOfflineQuran();
          if (cached && cached.verses.length === 6236 && !cancelled) {
            setVerses(cached.verses);
            setCopyrightNotice(cached.copyrightNotice);
            setQuranStatus('valid');
          }
        }

        const res = await fetch('/api/quran');
        const data = await res.json();
        if (cancelled) return;

        if (data.status === 'valid') {
          setVerses(data.verses);
          setCopyrightNotice(data.copyrightNotice ?? []);
          setValidationSummary(data.validation);
          setQuranStatus('valid');
        } else if (data.status === 'invalid') {
          setValidationSummary(data.validation);
          setCopyrightNotice(data.copyrightNotice ?? []);
          setQuranStatus('invalid');
        } else {
          // Check offline IndexedDB cache before declaring missing
          const cached = await loadOfflineQuran();
          if (cached && cached.verses.length === 6236) {
            setVerses(cached.verses);
            setCopyrightNotice(cached.copyrightNotice);
            setQuranStatus('valid');
          } else {
            setQuranStatus('missing');
          }
        }
      } catch {
        const cached = await loadOfflineQuran();
        if (!cancelled) {
          if (cached && cached.verses.length === 6236) {
            setVerses(cached.verses);
            setCopyrightNotice(cached.copyrightNotice);
            setQuranStatus('valid');
          } else {
            setQuranStatus('missing');
          }
        }
      }

      // Sync Bayan items, indexed PDFs, and Forum config from server
      try {
        const [bayanRes, pdfsRes, cfgRes] = await Promise.all([
          fetch('/api/bayan'),
          fetch('/api/bayan/pdfs'),
          fetch('/api/bayan/config'),
        ]);
        if (bayanRes.ok) {
          const data = await bayanRes.json();
          if (!cancelled && Array.isArray(data.items)) {
            setBayanItems(data.items);
            saveLocalBayan(data.items);
          }
        }
        if (pdfsRes.ok) {
          const data = await pdfsRes.json();
          if (!cancelled && Array.isArray(data.pdfs)) {
            setBayanPdfs(data.pdfs);
          }
        }
        if (cfgRes.ok) {
          const data = await cfgRes.json();
          if (!cancelled && data.config) {
            setBayanForumConfig(data.config);
          }
        }
      } catch {
        // Keep localStorage copy offline
      }

      // Sync Notes from server
      try {
        const res = await fetch('/api/notes');
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && Array.isArray(data.items) && data.items.length > 0) {
            setNotes(data.items);
            saveLocalNotes(data.items);
          }
        }
      } catch {
        // Keep localStorage copy offline
      }
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  // Periodic Reminder Checker
  useEffect(() => {
    const checkReminders = () => {
      const now = Date.now();
      const due = notes.find(
        (n) =>
          n.reminderAt &&
          !n.reminderFired &&
          !Number.isNaN(new Date(n.reminderAt).getTime()) &&
          new Date(n.reminderAt).getTime() <= now
      );
      if (!due) return;

      setActiveReminderBanner(due);
      const updated = notes.map((n) => (n.id === due.id ? { ...n, reminderFired: true } : n));
      setNotes(updated);
      saveLocalNotes(updated);

      if (due.notifyBrowser && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const sName = getSurahMeta(due.location.surah)?.name ?? `سورة ${due.location.surah}`;
        new Notification(due.title || `تذكير: سورة ${sName}`, {
          body: due.text,
        });
      }
    };

    const id = window.setInterval(checkReminders, 15000);
    checkReminders();
    return () => window.clearInterval(id);
  }, [notes]);

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  };

  const handleImportQuranFile = async (rawText: string) => {
    setImportError(null);
    const localResult = parseAndValidateQuranText(rawText);
    if (localResult.status !== 'valid') {
      setValidationSummary(localResult.validation);
      setImportError('الملف المختار لم يجتز فحص ١١٤ سورة و٦٢٣٦ آية بمعرّفات فريدة؛ تم الإبقاء على النص الحالي.');
      return;
    }

    try {
      const res = await fetch('/api/quran/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImportError(data.message || 'فشل استيراد الملف على الخادم.');
        return;
      }
      setVerses(data.verses);
      setCopyrightNotice(data.copyrightNotice ?? []);
      setValidationSummary(data.validation);
      setQuranStatus('valid');
      if (settings.offlineEnabled) {
        await saveOfflineQuran({
          verses: data.verses,
          copyrightNotice: data.copyrightNotice ?? [],
          tanzilUrl: data.tanzilUrl ?? 'https://tanzil.net',
          downloadedAt: new Date().toISOString(),
        });
      }
    } catch {
      // Fallback: save locally in IndexedDB if server is unreachable
      setVerses(localResult.verses);
      setCopyrightNotice(localResult.copyrightNotice);
      setValidationSummary(localResult.validation);
      setQuranStatus('valid');
      await saveOfflineQuran({
        verses: localResult.verses,
        copyrightNotice: localResult.copyrightNotice,
        tanzilUrl: localResult.tanzilUrl,
        downloadedAt: new Date().toISOString(),
      });
    }
  };

  const handleDownloadOfflineContent = async () => {
    if (verses.length !== 6236) return;
    setDownloadingOffline(true);
    try {
      const downloadedAt = new Date().toISOString();
      await saveOfflineQuran({
        verses,
        copyrightNotice,
        tanzilUrl: 'https://tanzil.net',
        downloadedAt,
      });
      handleUpdateSettings({
        offlineDownloadedAt: downloadedAt,
        offlineEnabled: true,
      });
    } finally {
      setDownloadingOffline(false);
    }
  };

  const handleToggleMarker = (type: keyof VerseMarkers, verseId: string) => {
    setMarkers((prev) => {
      const exists = prev[type].includes(verseId);
      const nextList = exists
        ? prev[type].filter((id) => id !== verseId)
        : [...prev[type], verseId];
      const next = { ...prev, [type]: nextList };
      saveMarkers(next);
      return next;
    });
  };

  const handleAddReciter = (reciter: Omit<ReciterConfig, 'id'>) => {
    const newRec: ReciterConfig = {
      ...reciter,
      id: `rec_${Date.now()}`,
    };
    const next = [...reciters, newRec];
    setReciters(next);
    saveReciters(next);
    handleUpdateSettings({ selectedReciterId: newRec.id });
  };

  const handleSaveNote = async (note: NoteItem) => {
    const exists = notes.some((n) => n.id === note.id);
    const next = exists
      ? notes.map((n) => (n.id === note.id ? note : n))
      : [note, ...notes];
    setNotes(next);
    saveLocalNotes(next);
    setNoteModalState((prev) => ({ ...prev, open: false }));

    try {
      await fetch(exists ? `/api/notes/${note.id}` : '/api/notes', {
        method: exists ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(note),
      });
    } catch {
      // Offline localStorage copy already updated
    }
  };

  const handleDeleteNote = async (id: string) => {
    const next = notes.filter((n) => n.id !== id);
    setNotes(next);
    saveLocalNotes(next);
    setNoteModalState((prev) => ({ ...prev, open: false }));
    try {
      await fetch(`/api/notes/${id}`, { method: 'DELETE' });
    } catch {
      // ignore offline
    }
  };

  const handleSaveRecording = async (payload: {
    audioDataUrl: string;
    durationSec: number;
    title: string;
    text: string;
  }) => {
    const now = new Date().toISOString();
    const recNote: NoteItem = {
      id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      kind: 'recording',
      title: payload.title,
      text: payload.text,
      audioDataUrl: payload.audioDataUrl,
      audioDurationSec: payload.durationSec,
      location: recordingModalState.location,
      createdAt: now,
      updatedAt: now,
    };
    await handleSaveNote(recNote);
    setRecordingModalState((prev) => ({ ...prev, open: false }));
  };

  const handleAddBayan = async (payload: {
    title: string;
    text: string;
    sourceUrl: string;
    location: TextLocationRef;
  }) => {
    const res = await fetch('/api/bayan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed');
    const data = await res.json();
    const next = [data.item as BayanItem, ...bayanItems];
    setBayanItems(next);
    saveLocalBayan(next);
  };

  const handleDeleteBayan = async (id: string) => {
    const next = bayanItems.filter((b) => b.id !== id);
    setBayanItems(next);
    saveLocalBayan(next);
    try {
      await fetch(`/api/bayan/${id}`, { method: 'DELETE' });
    } catch {
      // ignore offline
    }
  };

  const refreshBayanPdfsList = async () => {
    const pdfsRes = await fetch('/api/bayan/pdfs');
    if (pdfsRes.ok) {
      const data = await pdfsRes.json();
      if (Array.isArray(data.pdfs)) {
        setBayanPdfs(data.pdfs);
      }
    }
  };

  const handleUploadPdf = async (
    file: File,
    customTitle?: string,
    isFixedBase = false
  ): Promise<BayanPdfSummary> => {
    const base64Data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('تعذّر قراءة ملف PDF.'));
      reader.readAsDataURL(file);
    });

    const res = await fetch('/api/bayan/pdfs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        title: customTitle || '',
        base64Data,
        isFixedBase,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'تعذّر رفع وفهرسة ملف PDF.');
    }
    const created = data.pdf as BayanPdfSummary;
    await refreshBayanPdfsList();
    return created;
  };

  const handleToggleFixedPdf = async (id: string, isFixedBase: boolean) => {
    const res = await fetch(`/api/bayan/pdfs/${id}/fixed`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isFixedBase }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'تعذّر تحديث حالة تثبيت الملف.');
    }
    await refreshBayanPdfsList();
  };

  const handleDeletePdf = async (id: string) => {
    const res = await fetch(`/api/bayan/pdfs/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'تعذّر حذف الملف.');
    }
    setBayanPdfs((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSaveForumConfig = async (config: BayanForumConfig) => {
    setBayanForumConfig(config);
    try {
      const res = await fetch('/api/bayan/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.config) setBayanForumConfig(data.config);
      }
    } catch {
      // ignore offline
    }
  };

  const openPdfPageInBayan = (pdfId: string, pageNumber: number) => {
    setFocusedPdfTarget({ pdfId, pageNumber });
    setBayanFocusLocation(null);
    setActiveSection('bayan');
  };

  const navigateToMushaf = (surah: number, ayah?: number | null) => {
    setCurrentSurah(surah);
    setFocusedAyah(ayah ?? 1);
    setActiveSection('quran');
  };

  const activeNavTitle =
    NAV_ITEMS.find((n) => n.id === activeSection)?.label ?? 'القرآن الكريم';

  return (
    <div className="min-h-screen flex bg-[#F6EFE0] dark:bg-[#0D1A1C] text-[#1A292B] dark:text-[#F1EAE0] transition-colors">
      {/* Right-Side Sidebar (RTL) */}
      <Sidebar
        activeSection={activeSection}
        onSelectSection={(sec) => {
          if (sec !== 'bayan') setBayanFocusLocation(null);
          setActiveSection(sec);
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar with Mobile Menu Button & Settings Gear OUTSIDE Sidebar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 bg-[#FBF6E8]/90 dark:bg-[#102124]/90 backdrop-blur-md border-b border-[#C8A24E]/55 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="فتح القائمة"
              className="lg:hidden w-11 h-11 rounded-xl bg-[#EFE4CA] dark:bg-[#183034] border border-[#C8A24E]/70 flex items-center justify-center text-[#135D66] dark:text-[#68C7D2] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display-ar font-bold text-lg sm:text-xl text-[#132B2E] dark:text-[#F4EBD6] truncate">
              {activeNavTitle}
            </span>
          </div>

          {/* Settings Gear Outside Sidebar in Top Header */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="الإعدادات"
            className="w-11 h-11 rounded-xl bg-[#EFE4CA] dark:bg-[#183034] border border-[#C8A24E]/75 hover:bg-[#E5D6B3] dark:hover:bg-[#204046] flex items-center justify-center text-[#135D66] dark:text-[#68C7D2] transition-colors cursor-pointer shrink-0"
          >
            <Settings className="w-5 h-5" />
          </button>
        </header>

        {/* Due Reminder Alert Banner */}
        {activeReminderBanner && (
          <div
            role="alert"
            className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-2xl bg-[#FFF7DF] dark:bg-[#2B2412] border-2 border-[#C8A24E] flex items-center justify-between gap-3 shadow-sm"
          >
            <div className="flex items-center gap-2.5 text-sm">
              <Bell className="w-5 h-5 text-[#A66A14] dark:text-[#E7BA62] shrink-0" />
              <div>
                <span className="font-bold">تذكير: </span>
                <span>{activeReminderBanner.title || activeReminderBanner.text}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  navigateToMushaf(
                    activeReminderBanner.location.surah,
                    activeReminderBanner.location.ayah
                  );
                  setActiveReminderBanner(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#135D66] text-white text-xs font-semibold cursor-pointer"
              >
                فتح الموضع
              </button>
              <button
                type="button"
                onClick={() => setActiveReminderBanner(null)}
                aria-label="إغلاق التنبيه"
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-black/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {activeSection === 'home' && (
            <HomeView onStartReading={() => setActiveSection('quran')} />
          )}

          {activeSection === 'quran' && (
            <QuranView
              quranStatus={quranStatus}
              verses={verses}
              copyrightNotice={copyrightNotice}
              validationSummary={validationSummary}
              importError={importError}
              onImportQuranFile={handleImportQuranFile}
              currentSurah={currentSurah}
              focusedAyah={focusedAyah}
              onChangePosition={(s, a) => {
                setCurrentSurah(s);
                setFocusedAyah(a ?? null);
              }}
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              markers={markers}
              onToggleMarker={handleToggleMarker}
              bayanItems={bayanItems}
              bayanPdfCount={bayanPdfs.length}
              reciters={reciters}
              onOpenNoteModal={(loc, verseText) =>
                setNoteModalState({
                  open: true,
                  editingNote: null,
                  location: loc,
                  verseText,
                })
              }
              onOpenRecordingModal={(loc) =>
                setRecordingModalState({
                  open: true,
                  location: loc,
                })
              }
              onOpenPdfPage={openPdfPageInBayan}
              onGoToBayanSection={() => setActiveSection('bayan')}
            />
          )}

          {activeSection === 'bayan' && (
            <BayanView
              items={bayanItems}
              pdfs={bayanPdfs}
              forumConfig={bayanForumConfig}
              focusedLocation={bayanFocusLocation}
              focusedPdfTarget={focusedPdfTarget}
              onClearFocus={() => setBayanFocusLocation(null)}
              onAddItem={handleAddBayan}
              onDeleteItem={handleDeleteBayan}
              onUploadPdf={handleUploadPdf}
              onToggleFixedPdf={handleToggleFixedPdf}
              onDeletePdf={handleDeletePdf}
              onSaveForumConfig={handleSaveForumConfig}
              onGoToMushaf={(s, a) => navigateToMushaf(s, a)}
            />
          )}

          {activeSection === 'notes' && (
            <NotesView
              notes={notes}
              onAddNote={() =>
                setNoteModalState({
                  open: true,
                  editingNote: null,
                  location: { scope: 'ayah', surah: currentSurah, ayah: focusedAyah ?? 1 },
                })
              }
              onAddRecording={() =>
                setRecordingModalState({
                  open: true,
                  location: { scope: 'ayah', surah: currentSurah, ayah: focusedAyah ?? 1 },
                })
              }
              onEditNote={(note) => {
                const verseText = note.location.ayah
                  ? verses.find((v) => v.id === `${note.location.surah}:${note.location.ayah}`)?.text
                  : undefined;
                setNoteModalState({
                  open: true,
                  editingNote: note,
                  location: note.location,
                  verseText,
                });
              }}
              onDeleteNote={handleDeleteNote}
              onGoToLocation={(loc) => navigateToMushaf(loc.surah, loc.ayah)}
            />
          )}

          {activeSection === 'ai' && (
            <AiAssistantView
              quranLoaded={quranStatus === 'valid'}
              fixedPdfCount={bayanPdfs.filter((p) => p.isFixedBase).length}
              addedPdfCount={bayanPdfs.filter((p) => !p.isFixedBase).length}
              totalIndexedPages={bayanPdfs.reduce((sum, p) => sum + p.totalPages, 0)}
              notes={notes}
              onGoToVerse={(s, a) => navigateToMushaf(s, a)}
              onOpenPdfPage={openPdfPageInBayan}
            />
          )}

          {activeSection === 'search' && (
            <SmartSearchView
              quranLoaded={quranStatus === 'valid'}
              verses={verses}
              onGoToVerse={(s, a) => navigateToMushaf(s, a)}
            />
          )}
        </main>
      </div>

      {/* Global Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        quranLoaded={quranStatus === 'valid'}
        offlineDownloadedAt={settings.offlineDownloadedAt}
        downloadingOffline={downloadingOffline}
        onDownloadOfflineContent={handleDownloadOfflineContent}
        reciters={reciters}
        onAddReciter={handleAddReciter}
      />

      {/* Note & Reminder Editor Modal */}
      <NoteEditorModal
        open={noteModalState.open}
        initialNote={noteModalState.editingNote}
        initialLocation={noteModalState.location}
        verseText={noteModalState.verseText}
        onSave={handleSaveNote}
        onDelete={handleDeleteNote}
        onCancel={() => setNoteModalState((prev) => ({ ...prev, open: false }))}
      />

      {/* Audio Recorder Modal */}
      <AudioRecorderModal
        open={recordingModalState.open}
        location={recordingModalState.location}
        onSave={handleSaveRecording}
        onCancel={() => setRecordingModalState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
