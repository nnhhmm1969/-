import { useState } from 'react';
import {
  Settings,
  X,
  Sun,
  Moon,
  Download,
  WifiOff,
  CheckCircle2,
  Plus,
  UserCheck,
  Palette,
} from 'lucide-react';
import type { AppSettings, ReciterConfig } from '../types';
import { ColorPickerModal } from './ColorPickerModal';
import { toArabicDigits } from '../utils/arabicText';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  quranLoaded: boolean;
  offlineDownloadedAt?: string;
  downloadingOffline: boolean;
  onDownloadOfflineContent: () => Promise<void>;
  reciters: ReciterConfig[];
  onAddReciter: (reciter: Omit<ReciterConfig, 'id'>) => void;
}

export function SettingsModal({
  open,
  onClose,
  settings,
  onUpdateSettings,
  quranLoaded,
  offlineDownloadedAt,
  downloadingOffline,
  onDownloadOfflineContent,
  reciters,
  onAddReciter,
}: SettingsModalProps) {
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [showAddReciter, setShowAddReciter] = useState(false);
  const [newReciterName, setNewReciterName] = useState('');
  const [newReciterTemplate, setNewReciterTemplate] = useState('');

  if (!open) return null;

  const handleCreateReciter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReciterName.trim()) return;
    onAddReciter({
      name: newReciterName.trim(),
      audioUrlTemplate: newReciterTemplate.trim() || undefined,
    });
    setNewReciterName('');
    setNewReciterTemplate('');
    setShowAddReciter(false);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        role="dialog"
        aria-modal="true"
        aria-label="الإعدادات"
      >
        <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-[#F7F1E2] dark:bg-[#132427] border-2 border-[#C8A24E] shadow-2xl p-5 text-[#1A292B] dark:text-[#F1EAE0]">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 mb-5 border-b border-[#C8A24E]/40">
            <div className="flex items-center gap-2.5">
              <Settings className="w-5 h-5 text-[#135D66] dark:text-[#57B8C4]" />
              <h2 className="text-xl font-bold font-display-ar">الإعدادات</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق الإعدادات"
              className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-5">
            {/* 1. Font Size */}
            <div className="p-4 rounded-xl bg-white/55 dark:bg-[#0D1A1C]/70 border border-[#C8A24E]/40">
              <div className="flex items-center justify-between mb-3">
                <span className="font-semibold">حجم خط القرآن</span>
                <span className="text-sm text-[#5A6B6D] dark:text-[#A3B8BA] tabular-nums-ar">
                  {toArabicDigits(settings.fontSize)} بكسل
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ fontSize: Math.max(18, settings.fontSize - 2) })
                  }
                  aria-label="تصغير الخط"
                  dir="ltr"
                  className="w-11 h-11 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/60 font-bold text-sm hover:bg-[#DFD2B4] dark:hover:bg-[#254045] cursor-pointer shrink-0"
                >
                  A-
                </button>
                <input
                  type="range"
                  min={18}
                  max={48}
                  value={settings.fontSize}
                  onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
                  aria-label="شريط حجم الخط"
                  className="flex-1 accent-[#135D66] cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ fontSize: Math.min(48, settings.fontSize + 2) })
                  }
                  aria-label="تكبير الخط"
                  dir="ltr"
                  className="w-11 h-11 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/60 font-bold text-sm hover:bg-[#DFD2B4] dark:hover:bg-[#254045] cursor-pointer shrink-0"
                >
                  A+
                </button>
              </div>
            </div>

            {/* 2. Font Color */}
            <div className="p-4 rounded-xl bg-white/55 dark:bg-[#0D1A1C]/70 border border-[#C8A24E]/40 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold">لون خط القرآن</div>
                <div className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA] mt-0.5 font-mono" dir="ltr">
                  {settings.fontColor}
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span
                  className="w-9 h-9 rounded-xl border border-[#C8A24E]"
                  style={{ backgroundColor: settings.fontColor }}
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => setColorPickerOpen(true)}
                  className="px-4 h-10 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/70 text-sm font-medium flex items-center gap-2 hover:bg-[#DFD2B4] dark:hover:bg-[#254045] transition-colors cursor-pointer"
                >
                  <Palette className="w-4 h-4 text-[#135D66] dark:text-[#57B8C4]" />
                  <span>اختيار لون</span>
                </button>
              </div>
            </div>

            {/* 3. Night Mode */}
            <div className="p-4 rounded-xl bg-white/55 dark:bg-[#0D1A1C]/70 border border-[#C8A24E]/40 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {settings.darkMode ? (
                  <Moon className="w-5 h-5 text-[#57B8C4]" />
                ) : (
                  <Sun className="w-5 h-5 text-[#B5892E]" />
                )}
                <span className="font-semibold">الوضع الليلي</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.darkMode}
                aria-label="تبديل الوضع الليلي"
                onClick={() => onUpdateSettings({ darkMode: !settings.darkMode })}
                className={`relative w-14 h-8 rounded-full transition-colors cursor-pointer ${
                  settings.darkMode ? 'bg-[#135D66]' : 'bg-[#D6CCB4]'
                }`}
              >
                <span
                  className={`absolute top-1 w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                    settings.darkMode ? 'left-1' : 'right-1'
                  }`}
                />
              </button>
            </div>

            {/* 4. Highlight Waqf Marks */}
            <div className="p-4 rounded-xl bg-white/55 dark:bg-[#0D1A1C]/70 border border-[#C8A24E]/40 flex items-center justify-between">
              <div>
                <div className="font-semibold">إبراز علامات الوقف</div>
                <div className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA]">
                  تمييز علامات الوقف في النص العثماني بلون واضح
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.highlightWaqf}
                aria-label="إبراز علامات الوقف"
                onClick={() => onUpdateSettings({ highlightWaqf: !settings.highlightWaqf })}
                className={`relative w-14 h-8 rounded-full transition-colors cursor-pointer shrink-0 ${
                  settings.highlightWaqf ? 'bg-[#135D66]' : 'bg-[#D6CCB4]'
                }`}
              >
                <span
                  className={`absolute top-1 w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                    settings.highlightWaqf ? 'left-1' : 'right-1'
                  }`}
                />
              </button>
            </div>

            {/* 5. Offline Reading after Downloading Content */}
            <div className="p-4 rounded-xl bg-white/55 dark:bg-[#0D1A1C]/70 border border-[#C8A24E]/40 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <WifiOff className="w-5 h-5 text-[#135D66] dark:text-[#57B8C4]" />
                  <span className="font-semibold">القراءة دون إنترنت</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.offlineEnabled}
                  disabled={!offlineDownloadedAt}
                  aria-label="تفعيل القراءة دون إنترنت"
                  onClick={() => onUpdateSettings({ offlineEnabled: !settings.offlineEnabled })}
                  className={`relative w-14 h-8 rounded-full transition-colors cursor-pointer disabled:opacity-45 ${
                    settings.offlineEnabled ? 'bg-[#135D66]' : 'bg-[#D6CCB4]'
                  }`}
                >
                  <span
                    className={`absolute top-1 w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                      settings.offlineEnabled ? 'left-1' : 'right-1'
                    }`}
                  />
                </button>
              </div>

              <p className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA] leading-relaxed">
                {offlineDownloadedAt
                  ? 'تم حفظ نص المصحف العثماني والفهرس محليًا للقراءة دون اتصال.'
                  : 'نزّل المحتوى أولًا لحفظ المصحف كاملًا في المتصفح وتفعيل القراءة دون إنترنت.'}
              </p>

              <button
                type="button"
                disabled={!quranLoaded || downloadingOffline}
                onClick={onDownloadOfflineContent}
                className="w-full h-11 rounded-xl bg-[#135D66] hover:bg-[#0F4C54] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {offlineDownloadedAt ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>
                  {downloadingOffline
                    ? 'جاري تنزيل المحتوى...'
                    : offlineDownloadedAt
                    ? 'تحديث المحتوى المحفوظ دون إنترنت'
                    : 'تنزيل المحتوى للقراءة دون إنترنت'}
                </span>
              </button>
            </div>

            {/* 6. Default Reciter & Add Reciters */}
            <div className="p-4 rounded-xl bg-white/55 dark:bg-[#0D1A1C]/70 border border-[#C8A24E]/40 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-[#135D66] dark:text-[#57B8C4]" />
                  <span className="font-semibold">القارئ الافتراضي</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddReciter((v) => !v)}
                  className="text-xs font-semibold text-[#135D66] dark:text-[#57B8C4] flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة قارئ</span>
                </button>
              </div>

              <select
                value={settings.selectedReciterId}
                onChange={(e) => onUpdateSettings({ selectedReciterId: e.target.value })}
                aria-label="اختيار القارئ"
                className="w-full h-11 px-3 rounded-xl bg-white/90 dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm focus:outline-none focus:ring-2 focus:ring-[#135D66]"
              >
                {reciters.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} {r.isDefault ? '(الافتراضي)' : ''}
                  </option>
                ))}
              </select>

              {showAddReciter && (
                <form onSubmit={handleCreateReciter} className="pt-2 space-y-2.5 border-t border-[#C8A24E]/30">
                  <input
                    type="text"
                    value={newReciterName}
                    onChange={(e) => setNewReciterName(e.target.value)}
                    placeholder="اسم القارئ (مثال: محمد صديق المنشاوي)"
                    required
                    className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm"
                  />
                  <input
                    type="url"
                    dir="ltr"
                    value={newReciterTemplate}
                    onChange={(e) => setNewReciterTemplate(e.target.value)}
                    placeholder="قالب رابط الصوت الاختياري: https://.../{surah3}{ayah3}.mp3"
                    className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-xs font-mono"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 h-9 rounded-lg bg-[#135D66] text-white text-xs font-semibold cursor-pointer"
                    >
                      حفظ القارئ
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddReciter(false)}
                      className="px-4 h-9 rounded-lg bg-[#EBE1CA] dark:bg-[#1C3236] text-xs font-medium cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>

      <ColorPickerModal
        open={colorPickerOpen}
        initialColor={settings.fontColor}
        onConfirm={(hex) => {
          onUpdateSettings({ fontColor: hex });
          setColorPickerOpen(false);
        }}
        onCancel={() => setColorPickerOpen(false)}
      />
    </>
  );
}
