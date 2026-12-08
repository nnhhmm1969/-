import { toArabicDigits } from '../utils/arabicText';

interface AyahMedallionProps {
  ayahNumber: number;
}

export function AyahMedallion({ ayahNumber }: AyahMedallionProps) {
  const arabicNum = toArabicDigits(ayahNumber);
  return (
    <span
      className="inline-flex items-center justify-center align-middle mx-1.5 select-none relative w-9 h-9"
      aria-label={`الآية ${arabicNum}`}
    >
      <svg
        viewBox="0 0 40 40"
        className="w-full h-full text-[#C59B38] dark:text-[#D8B45A]"
        aria-hidden="true"
      >
        <circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="20" cy="20" r="13.5" fill="none" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 1.5" />
        <path
          d="M20 1.5 L22.2 4.8 L20 7 L17.8 4.8 Z M20 38.5 L22.2 35.2 L20 33 L17.8 35.2 Z M1.5 20 L4.8 17.8 L7 20 L4.8 22.2 Z M38.5 20 L35.2 17.8 L33 20 L35.2 22.2 Z"
          fill="currentColor"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[13px] font-bold font-ui-ar text-[#5C4212] dark:text-[#F4E3B2] tabular-nums-ar">
        {arabicNum}
      </span>
    </span>
  );
}
