import { useEffect, useRef, useState } from 'react';
import { Check, X, Palette } from 'lucide-react';

interface ColorPickerModalProps {
  open: boolean;
  initialColor: string;
  onConfirm: (hex: string) => void;
  onCancel: () => void;
}

function hsvToHex(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    const val = v - v * s * Math.max(Math.min(k, 4 - k, 1), 0);
    return Math.round(val * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(5)}${f(3)}${f(1)}`.toUpperCase();
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { h: 190, s: 0.4, v: 0.2 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

const PRESET_COLORS = [
  '#1A292B',
  '#1B3F8B',
  '#135D66',
  '#2D4A22',
  '#5B3A1B',
  '#F1EAE0',
];

export function ColorPickerModal({
  open,
  initialColor,
  onConfirm,
  onCancel,
}: ColorPickerModalProps) {
  const [hsv, setHsv] = useState(() => hexToHsv(initialColor));
  const [hexInput, setHexInput] = useState(initialColor.toUpperCase());
  const svRef = useRef<HTMLDivElement | null>(null);
  const draggingSv = useRef(false);

  useEffect(() => {
    if (open) {
      setHsv(hexToHsv(initialColor));
      setHexInput(initialColor.toUpperCase());
    }
  }, [open, initialColor]);

  if (!open) return null;

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const el = svRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    const next = { ...hsv, s, v };
    setHsv(next);
    setHexInput(hsvToHex(next.h, next.s, next.v));
  };

  const handleHueChange = (newH: number) => {
    const next = { ...hsv, h: newH };
    setHsv(next);
    setHexInput(hsvToHex(next.h, next.s, next.v));
  };

  const handleHexChange = (val: string) => {
    setHexInput(val.toUpperCase());
    if (/^#[0-9a-fA-F]{6}$/.test(val)) {
      setHsv(hexToHsv(val));
    }
  };

  const hueColor = hsvToHex(hsv.h, 1, 1);
  const currentHex = /^#[0-9a-fA-F]{6}$/.test(hexInput)
    ? hexInput
    : hsvToHex(hsv.h, hsv.s, hsv.v);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="لون خط القرآن"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#F7F1E2] dark:bg-[#142629] border-2 border-[#C8A24E] shadow-2xl p-5 text-[#1A292B] dark:text-[#F1EAE0]">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#C8A24E]/40">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-[#135D66] dark:text-[#57B8C4]" />
            <h3 className="text-lg font-bold font-display-ar">لون خط القرآن</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="إغلاق لوحة الألوان"
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2D Saturation / Value Canvas */}
        <div
          ref={svRef}
          onPointerDown={(e) => {
            draggingSv.current = true;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            updateSvFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (draggingSv.current) updateSvFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            draggingSv.current = false;
          }}
          className="relative w-full h-44 rounded-xl border border-[#C8A24E]/60 cursor-crosshair overflow-hidden select-none touch-none"
          style={{
            backgroundColor: hueColor,
            backgroundImage:
              'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)',
          }}
        >
          <span
            className="absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md pointer-events-none"
            style={{
              left: `${hsv.s * 100}%`,
              top: `${(1 - hsv.v) * 100}%`,
            }}
          />
        </div>

        {/* Hue Slider */}
        <div className="mt-4">
          <label htmlFor="hue-range" className="sr-only">
            تدرج اللون
          </label>
          <input
            id="hue-range"
            type="range"
            min={0}
            max={359}
            value={Math.round(hsv.h)}
            onChange={(e) => handleHueChange(Number(e.target.value))}
            className="w-full h-3 rounded-lg appearance-none cursor-pointer"
            style={{
              background:
                'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
            }}
          />
        </div>

        {/* Hex Input + Swatch */}
        <div className="mt-4 flex items-center gap-3">
          <div
            className="w-11 h-11 rounded-xl border border-[#C8A24E] shrink-0"
            style={{ backgroundColor: currentHex }}
            aria-label="معاينة اللون المختار"
          />
          <input
            type="text"
            dir="ltr"
            value={hexInput}
            onChange={(e) => handleHexChange(e.target.value)}
            aria-label="رمز اللون السداسي"
            className="flex-1 h-11 px-3 rounded-xl bg-white/80 dark:bg-[#0D1A1C] border border-[#C8A24E]/60 text-center font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#135D66]"
          />
        </div>

        {/* Quick Presets */}
        <div className="mt-3 flex items-center justify-between gap-2">
          {PRESET_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => handleHexChange(c)}
              aria-label={`اختيار اللون ${c}`}
              className="w-8 h-8 rounded-full border-2 border-[#C8A24E]/70 transition-transform hover:scale-110"
              style={{ backgroundColor: c }}
            />
          ))}
        </div>

        {/* Actions */}
        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => onConfirm(currentHex)}
            className="flex-1 h-11 rounded-xl bg-[#135D66] hover:bg-[#0F4C54] text-white font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>اعتماد</span>
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 h-11 rounded-xl bg-[#EBE1CA] dark:bg-[#1E363A] hover:bg-[#DFD2B4] dark:hover:bg-[#274449] border border-[#C8A24E]/60 font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>إلغاء</span>
          </button>
        </div>
      </div>
    </div>
  );
}
