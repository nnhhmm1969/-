import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Play, Pause, Check, X, Upload } from 'lucide-react';
import type { TextLocationRef } from '../types';
import { getSurahMeta } from '../data/mushafMetadata';
import { toArabicDigits } from '../utils/arabicText';

interface AudioRecorderModalProps {
  open: boolean;
  location: TextLocationRef;
  onSave: (payload: {
    audioDataUrl: string;
    durationSec: number;
    title: string;
    text: string;
  }) => Promise<void> | void;
  onCancel: () => void;
}

export function AudioRecorderModal({
  open,
  location,
  onSave,
  onCancel,
}: AudioRecorderModalProps) {
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [playingPreview, setPlayingPreview] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!open) {
      stopAllMedia();
      setRecording(false);
      setElapsedSec(0);
      setAudioDataUrl(null);
      setPlayingPreview(false);
      setTitle('');
      setNotes('');
      setErrorMsg(null);
    }
  }, [open]);

  const stopAllMedia = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
  };

  if (!open) return null;

  const surahName = getSurahMeta(location.surah)?.name ?? `سورة ${location.surah}`;

  const handleStart = async () => {
    setErrorMsg(null);
    setAudioDataUrl(null);
    setPlayingPreview(false);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('المتصفح الحالي لا يدعم التسجيل المباشر بالميكروفون. يمكنك رفع ملف صوتي بدلًا من ذلك.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            setAudioDataUrl(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setElapsedSec(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    } catch {
      setErrorMsg('تعذّر الوصول إلى الميكروفون. تأكد من منح الإذن أو استخدم خيار رفع ملف صوتي.');
    }
  };

  const handleStop = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const handlePreview = () => {
    if (!audioDataUrl) return;
    if (playingPreview && audioElRef.current) {
      audioElRef.current.pause();
      setPlayingPreview(false);
      return;
    }
    const audio = new Audio(audioDataUrl);
    audioElRef.current = audio;
    audio.onended = () => setPlayingPreview(false);
    audio.play().then(() => setPlayingPreview(true)).catch(() => {
      setErrorMsg('تعذّر تشغيل المعاينة الصوتية.');
    });
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setAudioDataUrl(reader.result);
        setElapsedSec(0);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (!audioDataUrl) return;
    setSaving(true);
    try {
      await onSave({
        audioDataUrl,
        durationSec: elapsedSec,
        title: title.trim() || `تسجيل صوتي — سورة ${surahName}${location.ayah ? ` (${toArabicDigits(location.ayah)})` : ''}`,
        text: notes.trim() || location.excerpt || '',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="تسجيل صوتي"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#F7F1E2] dark:bg-[#132427] border-2 border-[#C8A24E] shadow-2xl p-5 text-[#1A292B] dark:text-[#F1EAE0]">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#C8A24E]/40">
          <div className="flex items-center gap-2">
            <Mic className="w-5 h-5 text-[#135D66] dark:text-[#57B8C4]" />
            <h3 className="text-lg font-bold font-display-ar">تسجيل صوتي</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="إغلاق نافذة التسجيل"
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-[#5A6B6D] dark:text-[#A3B8BA] mb-3">
          الموضع: سورة {surahName}
          {location.ayah ? ` · الآية ${toArabicDigits(location.ayah)}` : ''}
          {location.wordText ? ` · «${location.wordText}»` : ''}
          {location.letterText ? ` · حرف «${location.letterText}»` : ''}
        </p>

        {/* Waveform & Controls */}
        <div className="p-4 rounded-xl bg-white/60 dark:bg-[#0D1A1C]/75 border border-[#C8A24E]/45 flex flex-col items-center space-y-3">
          <div className="flex items-center justify-center gap-1 h-10" aria-hidden="true">
            {[16, 28, 38, 22, 34, 40, 26, 36, 18, 30, 22, 14].map((h, idx) => (
              <span
                key={idx}
                className={`w-1.5 rounded-full transition-all ${
                  recording
                    ? 'bg-[#B3261E] animate-pulse'
                    : audioDataUrl
                    ? 'bg-[#135D66] dark:bg-[#57B8C4]'
                    : 'bg-[#C8A24E]/45'
                }`}
                style={{ height: recording ? `${Math.max(10, (h + elapsedSec * 5) % 40)}px` : `${h * 0.65}px` }}
              />
            ))}
          </div>

          <div className="text-sm font-semibold tabular-nums-ar">
            {recording
              ? `جاري التسجيل... ${toArabicDigits(elapsedSec)} ث`
              : audioDataUrl
              ? `تم تجهيز المقطع الصوتي (${toArabicDigits(elapsedSec)} ث)`
              : 'اضغط «بدء» للتسجيل'}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
            {!recording ? (
              <button
                type="button"
                onClick={handleStart}
                className="min-h-[44px] px-5 rounded-xl bg-[#A3262A] hover:bg-[#891D21] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Mic className="w-4 h-4" />
                <span>بدء</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStop}
                className="min-h-[44px] px-5 rounded-xl bg-[#293739] hover:bg-[#1C2729] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>إيقاف</span>
              </button>
            )}

            <button
              type="button"
              disabled={!audioDataUrl || recording}
              onClick={handlePreview}
              className="min-h-[44px] px-4 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/70 disabled:opacity-45 text-sm font-semibold flex items-center gap-2 cursor-pointer"
            >
              {playingPreview ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{playingPreview ? 'إيقاف المعاينة' : 'معاينة'}</span>
            </button>

            <label className="min-h-[44px] px-3.5 rounded-xl bg-white/80 dark:bg-[#152B2E] border border-[#C8A24E]/60 text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-white dark:hover:bg-[#1D393D]">
              <Upload className="w-3.5 h-3.5 text-[#135D66] dark:text-[#57B8C4]" />
              <span>ملف صوتي</span>
              <input type="file" accept="audio/*" onChange={handleFileImport} className="sr-only" />
            </label>
          </div>

          {errorMsg && (
            <p className="text-xs text-[#9E2A2B] dark:text-[#F28B82] text-center">{errorMsg}</p>
          )}
        </div>

        {/* Optional Title & Note */}
        <div className="mt-4 space-y-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="عنوان التسجيل (اختياري)"
            className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm"
          />
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="وصف أو ملاحظة مرافقة للتسجيل (اختياري)..."
            className="w-full p-3 rounded-xl bg-white/85 dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-sm resize-none"
          />
        </div>

        {/* Save / Cancel */}
        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            disabled={!audioDataUrl || recording || saving}
            onClick={handleSave}
            className="flex-1 h-11 rounded-xl bg-[#135D66] hover:bg-[#0F4C54] disabled:opacity-45 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? 'جاري الحفظ...' : 'حفظ'}</span>
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 h-11 rounded-xl bg-[#EBE1CA] dark:bg-[#1C3236] border border-[#C8A24E]/60 font-medium flex items-center justify-center gap-2 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>إلغاء</span>
          </button>
        </div>
      </div>
    </div>
  );
}
