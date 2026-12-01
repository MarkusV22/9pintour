// Querverweis auf die Schwester-App 9pinfantasy.at (gleiche Zielgruppe: Kegel-Community)
import { ArrowRight } from 'lucide-react';

export default function FantasyPromoCard() {
  return (
    <a
      href="https://9pinfantasy.at/?utm_source=9pintour&utm_medium=banner"
      target="_blank"
      rel="noopener noreferrer"
      className="group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-amber-400/30 p-4 text-white shadow-sm transition-all hover:shadow-md"
      style={{ background: 'linear-gradient(120deg, #12151a 0%, #1d2129 55%, #3a2f12 100%)' }}
    >
      <img src="https://9pinfantasy.at/icon-192.png" alt="" className="h-12 w-12 flex-shrink-0 rounded-xl" loading="lazy" />
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-widest text-amber-400">Auch von uns</p>
        <p className="font-semibold">9pinfantasy – Fantasy Manager der Superliga</p>
        <p className="mt-0.5 text-xs text-white/70">Stell dein Team aus den Superliga-Spielern auf, sammle Punkte an jedem Spieltag und spiel gegen deine Freunde in eigenen Ligen. Kostenlos.</p>
      </div>
      <span className="ml-auto hidden flex-shrink-0 items-center gap-1 rounded-lg bg-amber-400 px-3 py-2 text-sm font-semibold text-black sm:inline-flex">
        Mitspielen <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </span>
      <ArrowRight className="ml-auto h-5 w-5 flex-shrink-0 text-amber-400 sm:hidden" />
    </a>
  );
}
