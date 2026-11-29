import {useCallback, useEffect, useState} from 'react';
import {AboutSection} from './components/AboutSection';
import {AdminPortal, type SiteOverrides} from './components/AdminPortal';
import {ContactSection} from './components/ContactSection';
import {Footer} from './components/Footer';
import {Header} from './components/Header';
import {HeroSection} from './components/HeroSection';
import {LanguageGate} from './components/LanguageGate';
import {MissionSection} from './components/MissionSection';
import {MouseExperience} from './components/MouseExperience';
import {ParticleBandSection} from './components/ParticleBandSection';
import {ParticleConstellation} from './components/ParticleConstellation';
import {SocialSection} from './components/SocialSection';
import {StartupIntro} from './components/StartupIntro';
import {VideosSection} from './components/VideosSection';
import {
  DEFAULT_ADMIN_SHORTCUT,
  DEFAULT_VIDEO_SLOTS,
  SITE_INFO,
  formatAdminShortcut,
  matchesAdminShortcut,
  normalizeAdminShortcut,
  sanitizeMediaUrl,
} from './data/siteContent';
import {LanguageProvider, useLanguage} from './i18n/LanguageContext';

const DEFAULT_SITE_DATA: SiteOverrides = {
  videoSlots: DEFAULT_VIDEO_SLOTS,
  heroIntro: SITE_INFO.heroIntro,
  missionStatement: SITE_INFO.missionStatement,
  aboutParagraphs: SITE_INFO.aboutParagraphs,
  publicName: SITE_INFO.publicName,
  profilePortrait: SITE_INFO.images.profilePortrait,
  adminShortcut: DEFAULT_ADMIN_SHORTCUT,
};

function isAdminPath(): boolean {
  return window.location.pathname.replace(/\/+$/, '') === '/admin';
}

function PortfolioShell() {
  const {isGateOpen} = useLanguage();
  const [siteData, setSiteData] = useState<SiteOverrides>(DEFAULT_SITE_DATA);
  const [hasCustomCopy, setHasCustomCopy] = useState({
    heroIntro: false,
    missionStatement: false,
    aboutParagraphs: false,
    publicName: false,
    profilePortrait: false,
  });
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => isAdminPath());
  const [showIntro, setShowIntro] = useState<boolean>(() => !isAdminPath());

  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  const openPortal = useCallback(() => {
    setIsAdminRoute(true);
    if (!isAdminPath()) {
      window.history.pushState({admin: true}, '', '/admin');
    }
  }, []);

  const exitPortal = useCallback(() => {
    setIsAdminRoute(false);
    if (isAdminPath()) {
      window.history.pushState({admin: false}, '', '/');
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setIsAdminRoute(isAdminPath());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Load persisted site overrides (videos & editable copy)
  useEffect(() => {
    let cancelled = false;
    fetch('/api/site-data')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<SiteOverrides> | null) => {
        if (cancelled || !data) return;
        const customHero =
          typeof data.heroIntro === 'string' &&
          Boolean(data.heroIntro.trim()) &&
          data.heroIntro.trim() !== SITE_INFO.heroIntro.trim();
        const customMission =
          typeof data.missionStatement === 'string' &&
          Boolean(data.missionStatement.trim()) &&
          data.missionStatement.trim() !== SITE_INFO.missionStatement.trim();
        const customAbout =
          Array.isArray(data.aboutParagraphs) &&
          data.aboutParagraphs.length > 0 &&
          data.aboutParagraphs.join('\n') !== SITE_INFO.aboutParagraphs.join('\n');
        const cleanedPublicName =
          typeof data.publicName === 'string' ? data.publicName.trim() : '';
        const customName =
          Boolean(cleanedPublicName) && cleanedPublicName !== SITE_INFO.publicName;
        const safePortrait = sanitizeMediaUrl(data.profilePortrait);
        const customPortrait =
          Boolean(safePortrait) && safePortrait !== SITE_INFO.images.profilePortrait;

        setHasCustomCopy({
          heroIntro: customHero,
          missionStatement: customMission,
          aboutParagraphs: customAbout,
          publicName: customName,
          profilePortrait: customPortrait,
        });

        setSiteData({
          videoSlots:
            Array.isArray(data.videoSlots) && data.videoSlots.length > 0
              ? data.videoSlots
              : DEFAULT_VIDEO_SLOTS,
          heroIntro: customHero ? data.heroIntro! : SITE_INFO.heroIntro,
          missionStatement: customMission ? data.missionStatement! : SITE_INFO.missionStatement,
          aboutParagraphs: customAbout ? data.aboutParagraphs! : SITE_INFO.aboutParagraphs,
          publicName: customName ? cleanedPublicName : SITE_INFO.publicName,
          profilePortrait: customPortrait ? safePortrait : SITE_INFO.images.profilePortrait,
          adminShortcut: normalizeAdminShortcut(data.adminShortcut),
        });
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  // Global customizable shortcut listener to toggle Admin Portal
  useEffect(() => {
    const togglePortal = () => {
      if (isAdminPath()) {
        exitPortal();
      } else {
        openPortal();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (document.activeElement?.closest('[data-shortcut-recorder="true"]')) {
        return;
      }

      if (matchesAdminShortcut(e, siteData.adminShortcut)) {
        e.preventDefault();
        e.stopPropagation();
        togglePortal();
      }
    };

    window.addEventListener('keydown', handleKeyDown, {capture: true});
    return () => {
      window.removeEventListener('keydown', handleKeyDown, {capture: true});
    };
  }, [openPortal, exitPortal, siteData.adminShortcut]);

  if (isAdminRoute) {
    return (
      <AdminPortal
        currentSite={siteData}
        onSiteUpdated={(next) => {
          setSiteData(next);
          setHasCustomCopy({
            heroIntro: next.heroIntro.trim() !== SITE_INFO.heroIntro.trim(),
            missionStatement: next.missionStatement.trim() !== SITE_INFO.missionStatement.trim(),
            aboutParagraphs: next.aboutParagraphs.join('\n') !== SITE_INFO.aboutParagraphs.join('\n'),
            publicName: next.publicName.trim() !== SITE_INFO.publicName,
            profilePortrait: next.profilePortrait.trim() !== SITE_INFO.images.profilePortrait,
          });
        }}
        onExitPortal={exitPortal}
      />
    );
  }

  return (
    <div className="relative min-h-screen flex flex-col bg-[#050505] text-[#F5F2EA]">
      <ParticleConstellation />
      <MouseExperience />

      {showIntro && (
        <StartupIntro
          publicName={hasCustomCopy.publicName ? siteData.publicName : undefined}
          onComplete={() => setShowIntro(false)}
        />
      )}

      {!showIntro && isGateOpen && (
        <LanguageGate
          publicNameOverride={hasCustomCopy.publicName ? siteData.publicName : undefined}
          onReplayIntro={() => setShowIntro(true)}
        />
      )}

      <div className="relative z-10 flex flex-col min-h-screen">
        <Header publicNameOverride={hasCustomCopy.publicName ? siteData.publicName : undefined} />

        <main className="flex-1">
          <HeroSection
            heroIntroOverride={hasCustomCopy.heroIntro ? siteData.heroIntro : undefined}
            publicNameOverride={hasCustomCopy.publicName ? siteData.publicName : undefined}
            profilePortraitOverride={
              hasCustomCopy.profilePortrait ? siteData.profilePortrait : undefined
            }
          />
          <ParticleBandSection />
          <AboutSection
            aboutParagraphsOverride={hasCustomCopy.aboutParagraphs ? siteData.aboutParagraphs : undefined}
          />
          <MissionSection
            missionStatementOverride={
              hasCustomCopy.missionStatement ? siteData.missionStatement : undefined
            }
            publicNameOverride={hasCustomCopy.publicName ? siteData.publicName : undefined}
          />
          <VideosSection slots={siteData.videoSlots} />
          <ContactSection />
          <SocialSection />
        </main>

        <Footer
          onOpenAdmin={openPortal}
          adminShortcutLabel={formatAdminShortcut(siteData.adminShortcut)}
          publicNameOverride={hasCustomCopy.publicName ? siteData.publicName : undefined}
        />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <PortfolioShell />
    </LanguageProvider>
  );
}
