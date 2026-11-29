import {ArrowUp, Globe, Lock} from 'lucide-react';
import {SITE_INFO, buildGmailComposeUrl} from '../data/siteContent';
import {useLanguage} from '../i18n/LanguageContext';
import {KhatamMedallion} from './IslamicPattern';

export function Footer({
  onOpenAdmin,
  adminShortcutLabel,
  publicNameOverride,
}: {
  onOpenAdmin?: () => void;
  adminShortcutLabel?: string;
  publicNameOverride?: string;
}) {
  const {t, language, openLanguageGate} = useLanguage();
  const year = new Date().getFullYear();

  const scrollToTop = () => {
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  return (
    <footer className="bg-[#050505]/80 backdrop-blur-md border-t border-white/10 pt-14 pb-10">
      <div className="max-w-7xl mx-auto px-6 sm:px-8 space-y-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 items-start">
          {/* Brand Summary */}
          <div className="md:col-span-5 space-y-3">
            <div className="inline-flex items-center gap-2.5 font-display text-base font-bold tracking-[0.08em] uppercase text-[#F5F2EA]">
              <KhatamMedallion className="w-4 h-4 text-[#D4AF37]" />
              <span>{publicNameOverride || t.hero.name}</span>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-zinc-400 max-w-sm">
              {t.footer.tagline}
            </p>
          </div>

          {/* Navigation Column */}
          <div className="md:col-span-2 space-y-3">
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
              {t.footer.navigationLabel}
            </div>
            <ul className="space-y-2 text-xs text-zinc-300">
              <li>
                <a href="#home" className="hover:text-[#D4AF37] transition-colors">
                  {t.nav.home}
                </a>
              </li>
              <li>
                <a href="#about" className="hover:text-[#D4AF37] transition-colors">
                  {t.nav.about}
                </a>
              </li>
              <li>
                <a href="#mission" className="hover:text-[#D4AF37] transition-colors">
                  {t.nav.mission}
                </a>
              </li>
              <li>
                <a href="#videos" className="hover:text-[#D4AF37] transition-colors">
                  {t.nav.videos}
                </a>
              </li>
              <li>
                <a href="#contact" className="hover:text-[#D4AF37] transition-colors">
                  {t.nav.contact}
                </a>
              </li>
            </ul>
          </div>

          {/* Connect Column */}
          <div className="md:col-span-3 space-y-3">
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
              {t.footer.connectLabel}
            </div>
            <ul className="space-y-2 text-xs text-zinc-300">
              <li>
                <a
                  href={SITE_INFO.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#D4AF37] transition-colors"
                >
                  {t.social.youtubeName} ({SITE_INFO.youtubeHandle})
                </a>
              </li>
              <li>
                <a
                  href={SITE_INFO.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#D4AF37] transition-colors"
                >
                  {t.social.instagramName} ({SITE_INFO.instagramHandle})
                </a>
              </li>
              <li>
                <a
                  href={buildGmailComposeUrl({to: SITE_INFO.email})}
                  target="_blank"
                  rel="noopener noreferrer"
                  dir="ltr"
                  className="hover:text-[#D4AF37] transition-colors"
                >
                  {SITE_INFO.email}
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openLanguageGate}
                  className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-[#D4AF37] transition-colors cursor-pointer"
                >
                  <Globe className="w-3 h-3 text-[#D4AF37]" />
                  <span>
                    {t.footer.changeLanguage} ({language.nativeName})
                  </span>
                </button>
              </li>
              {onOpenAdmin && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    title={`Open Admin Portal (${adminShortcutLabel || 'Ctrl + Shift + F'})`}
                    className="inline-flex items-center gap-1.5 text-zinc-500 hover:text-[#D4AF37] transition-colors cursor-pointer"
                  >
                    <Lock className="w-3 h-3" />
                    <span>{t.footer.adminPortal}</span>
                  </button>
                </li>
              )}
            </ul>
          </div>

          {/* Return to Top Action */}
          <div className="md:col-span-2 flex md:justify-end">
            <button
              type="button"
              onClick={scrollToTop}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-zinc-300 hover:text-[#D4AF37] bg-white/[0.03] border border-white/12 hover:border-[#D4AF37]/50 rounded-full transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{t.footer.returnToTop}</span>
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="tabular-nums">
            © {year} {publicNameOverride || t.hero.name}. {t.footer.rightsReserved}
          </div>
          <div>{t.hero.location}</div>
        </div>
      </div>
    </footer>
  );
}
