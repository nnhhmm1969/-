import { BookOpen } from 'lucide-react';

interface HomeViewProps {
  onStartReading: () => void;
}

export function HomeView({ onStartReading }: HomeViewProps) {
  return (
    <section
      aria-label="الصفحة الرئيسية"
      className="relative rounded-3xl overflow-hidden parchment-surface border-2 border-[#C8A24E]/80 shadow-md"
    >
      {/* Decorative Turquoise & Gold Corner Border Strips inspired by reference */}
      <div className="h-3 w-full bg-gradient-to-l from-[#135D66] via-[#24818D] to-[#C8A24E]" />

      {/* Circular Miniature Portrait in the Upper-Left (الجهة العليا من الجهة اليسار) */}
      <div className="absolute top-6 left-5 sm:top-7 sm:left-7 z-20">
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full p-[3px] bg-gradient-to-br from-[#C8A24E] via-[#E8C974] to-[#135D66] shadow-lg overflow-hidden">
          <div className="w-full h-full rounded-full overflow-hidden bg-[#132B2E]">
            <img
              src="/assets/aistudio/Screenshot_________________Gallery_0812a60d.jpg"
              alt="الصورة الشخصية"
              className="w-full h-full object-cover scale-[1.12]"
            />
          </div>
        </div>
      </div>

      <div className="p-6 sm:p-8 lg:p-12 pt-24 sm:pt-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Right Column (in RTL): Ornate Title, Subtitle, Primary Start Reading CTA */}
          <div className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-right space-y-5">
            <h1 className="font-display-ar font-bold text-4xl sm:text-5xl lg:text-6xl text-[#132B2E] dark:text-[#F6EDD9] leading-tight">
              القرآن الكريم
            </h1>
            <p className="font-display-ar text-xl sm:text-2xl text-[#3A4F52] dark:text-[#C9D8D9]">
              نور الهدى وهداية للناس
            </p>

            <div className="w-full max-w-xs pt-2">
              <button
                type="button"
                onClick={onStartReading}
                className="w-full min-h-[54px] px-7 py-3.5 rounded-2xl bg-[#135D66] hover:bg-[#0E4A52] text-white font-semibold text-lg border border-[#C8A24E]/80 shadow-md flex items-center justify-center gap-3 transition-transform active:scale-[0.98] cursor-pointer"
              >
                <BookOpen className="w-5 h-5 text-[#F2D98D]" />
                <span>ابدأ القراءة</span>
              </button>
            </div>
          </div>

          {/* Left Column (in RTL): Framed Mushaf on Wooden Rehal in front of Mosque + Circular Mosque Inset + Quote Panel */}
          <div className="lg:col-span-7 flex flex-col items-center space-y-5">
            <div className="relative w-full p-2.5 rounded-3xl bg-gradient-to-br from-[#176C77] via-[#228592] to-[#C8A24E] shadow-xl">
              <div className="relative rounded-2xl overflow-hidden border border-[#F3DC99]/70 bg-[#EADEC4]">
                <img
                  src="/src/assets/images/home_mushaf_mosque_1796735016064.jpg"
                  alt="مصحف مفتوح على رحل خشبي أمام مسجد بقباب ومآذن"
                  referrerPolicy="no-referrer"
                  className="w-full h-64 sm:h-80 lg:h-[360px] object-cover"
                />

                {/* Small Circular Mosque Inset */}
                <div className="absolute bottom-3 right-3 w-20 h-20 sm:w-24 sm:h-24 rounded-full p-1 bg-gradient-to-br from-[#C8A24E] to-[#176C77] shadow-lg">
                  <img
                    src="/src/assets/images/mosque_emblem_1796735014726.jpg"
                    alt="صورة مسجد دائرية"
                    referrerPolicy="no-referrer"
                    className="w-full h-full rounded-full object-cover border border-[#FAF2DD]"
                  />
                </div>
              </div>
            </div>

            {/* Beige Panel with Thin Gold Border */}
            <div className="w-full max-w-xl px-6 py-4 rounded-2xl bg-[#FBF6E8] dark:bg-[#172B2E] border-2 border-[#C8A24E]/85 shadow-sm text-center">
              <p className="font-display-ar text-lg sm:text-xl text-[#223638] dark:text-[#EFE4CA]">
                اقرأ… تأمّل… وكن قريبًا من كلام الله
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="h-2.5 w-full bg-gradient-to-l from-[#C8A24E] via-[#24818D] to-[#135D66]" />
    </section>
  );
}
