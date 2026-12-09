import { useEffect, useState } from 'react';
import { ArrowDown, MessageCircle } from 'lucide-react';
import { REPAIR_CATALOG_CTA } from '../data/repairGuide';

const HERO_BRANDS = [
  { name: 'iPhone', style: { fontFamily: 'Georgia, serif', fontWeight: 700, letterSpacing: '-0.02em', fontSize: '15px' } },
  { name: 'MACBOOK', style: { fontFamily: 'Arial, sans-serif', fontWeight: 900, letterSpacing: '0.08em', fontSize: '13px', textTransform: 'uppercase' as const } },
  { name: 'iPad', style: { fontFamily: '"Trebuchet MS", sans-serif', fontWeight: 600, letterSpacing: '0.01em', fontSize: '15px', fontStyle: 'italic' as const } },
  { name: 'APPLE WATCH', style: { fontFamily: '"Courier New", monospace', fontWeight: 700, letterSpacing: '0.12em', fontSize: '13px', textTransform: 'uppercase' as const } },
  { name: 'AirPods', style: { fontFamily: 'Palatino, "Book Antiqua", serif', fontWeight: 400, letterSpacing: '-0.01em', fontSize: '16px' } },
  { name: 'iMac', style: { fontFamily: 'Impact, "Arial Narrow", sans-serif', fontWeight: 400, letterSpacing: '0.04em', fontSize: '14px' } },
  { name: 'Samsung', style: { fontFamily: 'Helvetica, Arial, sans-serif', fontWeight: 700, letterSpacing: '-0.01em', fontSize: '14px' } },
  { name: 'ANDROID', style: { fontFamily: 'Roboto, sans-serif', fontWeight: 600, letterSpacing: '0.02em', fontSize: '14px', textTransform: 'uppercase' as const } },
  { name: 'Laptop', style: { fontFamily: 'Inter, sans-serif', fontWeight: 500, letterSpacing: '0.01em', fontSize: '15px' } },
  { name: 'Xiaomi', style: { fontFamily: '"Segoe UI", sans-serif', fontWeight: 600, letterSpacing: '0.01em', fontSize: '15px' } },
  { name: 'Oppo', style: { fontFamily: '"Open Sans", sans-serif', fontWeight: 500, letterSpacing: '0.01em', fontSize: '15px' } },
  { name: 'Vivo', style: { fontFamily: '"Ubuntu", sans-serif', fontWeight: 500, letterSpacing: '0.02em', fontSize: '15px', fontStyle: 'italic' as const } },
];

export default function HeroSection() {
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const videoPath = `/remont/phone-disassembly-${isMobile ? 'mobile-' : ''}20261005`;

  return (
    <section className="relative h-screen w-full overflow-hidden bg-black">
      <video
        key={videoPath}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        poster={`${videoPath}.webp`}
        className="absolute inset-0 w-full h-full object-cover"
      >
        <source src={`${videoPath}.webm`} type='video/webm; codecs="av01.0.08M.08"' />
        <source src={`${videoPath}.mp4`} type="video/mp4" />
      </video>
      <div className="absolute inset-0 bg-black/40"></div>
      <div className="relative z-10 h-full flex flex-col justify-between p-6 md:p-12 pt-[108px] md:pt-[120px]">
        <div className="max-w-xl">
          <h1 className="text-4xl sm:text-5xl md:text-[64px] font-medium leading-[0.95] tracking-[-0.04em] mb-6 text-white">
            Ремонт iPhone,<br />MacBook и Android<br />в Алматы
          </h1>
          <p className="text-white/80 text-sm sm:text-base md:text-lg max-w-sm mb-8 md:mb-10 leading-relaxed" style={{ fontFamily: "'Inter', sans-serif" }}>
            Цены на замену экрана, аккумулятора, камеры и разъёма зарядки. Выберите модель, чтобы узнать стоимость и сроки.
          </p>
          <div className="flex items-center gap-3 flex-wrap">
            <a
              href="#devices"
              className="inline-flex min-h-12 max-w-full items-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-[#1d1d1f] transition-colors hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              {REPAIR_CATALOG_CTA} <ArrowDown size={16} aria-hidden="true" className="shrink-0" />
            </a>
            <a
              href="https://wa.me/77775181111?text=Здравствуйте%20пишу%20вам%20с%20сайта"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 w-max items-center gap-2 rounded-full border border-white/50 px-7 py-3.5 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              <MessageCircle className="w-5 h-5" />
              WhatsApp
            </a>
          </div>
        </div>

        <div className="w-full overflow-hidden">
          <div className="marquee-track">
            {[...HERO_BRANDS, ...HERO_BRANDS].map((brand, i) => (
              <div key={i} className="flex items-center mx-7 shrink-0 text-white/50 whitespace-nowrap" style={{ ...brand.style }}>
                {brand.name}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
