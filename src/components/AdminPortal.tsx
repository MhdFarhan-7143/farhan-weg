import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Image as ImageIcon,
  Inbox,
  KeyRound,
  Keyboard,
  LayoutDashboard,
  Link2,
  Lock,
  LogOut,
  Mail,
  MailOpen,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Trash2,
  Unlock,
  Upload,
  User,
  Video,
} from 'lucide-react';
import {
  DEFAULT_ADMIN_SHORTCUT,
  DEFAULT_SITE_FEATURES,
  DEFAULT_SITE_LOCK,
  DEFAULT_VIDEO_SLOTS,
  SITE_INFO,
  SITE_THEMES,
  VALID_CUSTOM_LINK_ICONS,
  applyThemeToDocument,
  buildGmailComposeUrl,
  extractYouTubeId,
  formatAdminShortcut,
  getYouTubeThumbnail,
  normalizeAdminShortcut,
  normalizeCustomLinks,
  normalizeSiteFeatures,
  normalizeSiteLock,
  normalizeThemeId,
  safeExternalUrl,
  sanitizeMediaUrl,
  type AdminShortcutConfig,
  type CustomLinkIcon,
  type CustomLinkItem,
  type SiteFeatureToggles,
  type SiteLockConfig,
  type SiteOverrides,
  type SiteThemeId,
  type VideoCategory,
  type VideoSlot,
} from '../data/siteContent';
import {KhatamMedallion} from './IslamicPattern';
import {ResilientImage} from './ResilientImage';

export type {SiteOverrides};

interface InquiryRecord {
  id: string;
  fullName: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
  emailDelivered: boolean;
  read?: boolean;
}

interface AdminPortalProps {
  currentSite: SiteOverrides;
  onSiteUpdated: (next: SiteOverrides) => void;
  onExitPortal: () => void;
}

type PortalTab =
  | 'overview'
  | 'appearance'
  | 'links'
  | 'content'
  | 'videos'
  | 'inquiries'
  | 'settings';

const SLOT_CATEGORIES: Exclude<VideoCategory, 'All'>[] = [
  "Qur'anic Excerpts",
  'Hadith Excerpts',
  'Islamic Reminders',
  'YouTube Shorts',
];

const LINK_ICON_LABELS: Record<CustomLinkIcon, string> = {
  globe: 'Website / Globe',
  youtube: 'YouTube',
  instagram: 'Instagram',
  send: 'Telegram / Channel',
  message: 'WhatsApp / Community',
  book: 'Book / Articles',
  share: 'Social / Share',
  link: 'External Link',
};

const FEATURE_CONTROLS: Array<{
  key: keyof SiteFeatureToggles;
  label: string;
  description: string;
}> = [
  {
    key: 'startupIntro',
    label: 'Startup Animation Intro',
    description: 'Cinematic golden/metallic emblem & light sweep when visitors arrive.',
  },
  {
    key: 'languageGate',
    label: 'Language Selector Gate & Switcher',
    description: 'Allows visitors to choose from 14+ built-in and live-translated languages.',
  },
  {
    key: 'mouseEffects',
    label: 'Interactive Cursor & Glow Effects',
    description: 'Subtle ambient radial cursor highlight and surface sheen across cards.',
  },
  {
    key: 'showAbout',
    label: 'About Me Section',
    description: 'Displays your biography, academy education, and artwork photograph.',
  },
  {
    key: 'showMission',
    label: 'Mission Section',
    description: "Displays your Qur'an & Hadith mission statement and atmospheric backdrop.",
  },
  {
    key: 'showVideos',
    label: 'Videos & Excerpts Section',
    description: 'Displays your YouTube categories, playable modal cards, and channel links.',
  },
  {
    key: 'showContact',
    label: 'Contact Form Section',
    description: 'Displays your Get in Touch inquiry form and public email details.',
  },
  {
    key: 'showSocial',
    label: 'Social Media & Custom Links Section',
    description: 'Displays YouTube, Instagram, and all enabled custom link cards.',
  },
];

async function safeReadJson<T>(res: Response): Promise<{data: T | null; rawText: string}> {
  const rawText = await res.text().catch(() => '');
  if (!rawText) return {data: null, rawText: ''};
  try {
    return {data: JSON.parse(rawText) as T, rawText};
  } catch {
    return {data: null, rawText};
  }
}

export function AdminPortal({
  currentSite,
  onSiteUpdated,
  onExitPortal,
}: AdminPortalProps) {
  // Bearer token stays strictly in React memory (never localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [vercelEphemeral, setVercelEphemeral] = useState(false);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState('');
  const [statusRetryCount, setStatusRetryCount] = useState(0);

  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<PortalTab>('overview');

  // Content & Profile drafts
  const [draftVideos, setDraftVideos] = useState<VideoSlot[]>(currentSite.videoSlots);
  const [draftPublicName, setDraftPublicName] = useState(currentSite.publicName);
  const [draftHeroSubtitle, setDraftHeroSubtitle] = useState(currentSite.heroSubtitle);
  const [draftLocationText, setDraftLocationText] = useState(currentSite.locationText);
  const [draftPublicEmail, setDraftPublicEmail] = useState(currentSite.publicEmail);
  const [draftHeroIntro, setDraftHeroIntro] = useState(currentSite.heroIntro);
  const [draftMission, setDraftMission] = useState(currentSite.missionStatement);
  const [draftAbout, setDraftAbout] = useState<string>(currentSite.aboutParagraphs.join('\n\n'));

  // Image drafts & upload refs
  const [draftProfilePortrait, setDraftProfilePortrait] = useState(currentSite.profilePortrait);
  const [draftAboutArtImage, setDraftAboutArtImage] = useState(currentSite.aboutArtImage);
  const [draftMissionQuranImage, setDraftMissionQuranImage] = useState(currentSite.missionQuranImage);
  const [uploadingField, setUploadingField] = useState<
    null | 'profilePortrait' | 'aboutArtImage' | 'missionQuranImage'
  >(null);
  const [imageFeedback, setImageFeedback] = useState('');
  const portraitInputRef = useRef<HTMLInputElement | null>(null);
  const aboutArtInputRef = useRef<HTMLInputElement | null>(null);
  const missionImgInputRef = useRef<HTMLInputElement | null>(null);

  // Links & Channels drafts
  const [draftYoutubeUrl, setDraftYoutubeUrl] = useState(currentSite.youtubeUrl);
  const [draftYoutubeHandle, setDraftYoutubeHandle] = useState(currentSite.youtubeHandle);
  const [draftInstagramUrl, setDraftInstagramUrl] = useState(currentSite.instagramUrl);
  const [draftInstagramHandle, setDraftInstagramHandle] = useState(currentSite.instagramHandle);
  const [draftCustomLinks, setDraftCustomLinks] = useState<CustomLinkItem[]>(
    normalizeCustomLinks(currentSite.customLinks),
  );

  // Theme, Lock & Feature Toggles drafts
  const [draftThemeId, setDraftThemeId] = useState<SiteThemeId>(
    normalizeThemeId(currentSite.themeId),
  );
  const [draftSiteLock, setDraftSiteLock] = useState<SiteLockConfig>(
    normalizeSiteLock(currentSite.siteLock),
  );
  const [draftVisitorPasscode, setDraftVisitorPasscode] = useState('');
  const [clearVisitorPasscode, setClearVisitorPasscode] = useState(false);
  const [draftFeatures, setDraftFeatures] = useState<SiteFeatureToggles>(
    normalizeSiteFeatures(currentSite.features),
  );

  // Quick Access shortcut draft
  const [draftShortcut, setDraftShortcut] = useState<AdminShortcutConfig>(
    normalizeAdminShortcut(currentSite.adminShortcut),
  );
  const [recordingShortcut, setRecordingShortcut] = useState(false);
  const [shortcutFeedback, setShortcutFeedback] = useState('');

  const [saveFeedback, setSaveFeedback] = useState('');
  const [saveIsError, setSaveIsError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [gmailSaving, setGmailSaving] = useState(false);
  const [gmailFeedback, setGmailFeedback] = useState('');
  const [gmailIsError, setGmailIsError] = useState(false);

  const [inquiries, setInquiries] = useState<InquiryRecord[]>([]);
  const [inquiriesLoading, setInquiriesLoading] = useState(false);
  const [inquirySearch, setInquirySearch] = useState('');

  // Change admin passcode state
  const [currentPassInput, setCurrentPassInput] = useState('');
  const [newPassInput, setNewPassInput] = useState('');
  const [passChangeMsg, setPassChangeMsg] = useState('');

  useEffect(() => {
    setDraftVideos(currentSite.videoSlots);
    setDraftPublicName(currentSite.publicName);
    setDraftHeroSubtitle(currentSite.heroSubtitle);
    setDraftLocationText(currentSite.locationText);
    setDraftPublicEmail(currentSite.publicEmail);
    setDraftHeroIntro(currentSite.heroIntro);
    setDraftMission(currentSite.missionStatement);
    setDraftAbout(currentSite.aboutParagraphs.join('\n\n'));
    setDraftProfilePortrait(currentSite.profilePortrait);
    setDraftAboutArtImage(currentSite.aboutArtImage);
    setDraftMissionQuranImage(currentSite.missionQuranImage);
    setDraftYoutubeUrl(currentSite.youtubeUrl);
    setDraftYoutubeHandle(currentSite.youtubeHandle);
    setDraftInstagramUrl(currentSite.instagramUrl);
    setDraftInstagramHandle(currentSite.instagramHandle);
    setDraftCustomLinks(normalizeCustomLinks(currentSite.customLinks));
    setDraftThemeId(normalizeThemeId(currentSite.themeId));
    setDraftSiteLock(normalizeSiteLock(currentSite.siteLock));
    setDraftFeatures(normalizeSiteFeatures(currentSite.features));
    setDraftShortcut(normalizeAdminShortcut(currentSite.adminShortcut));
  }, [currentSite]);

  useEffect(() => {
    let cancelled = false;
    setStatusLoading(true);
    setStatusError('');
    fetch('/api/admin/status', {
      headers: token ? {Authorization: `Bearer ${token}`} : undefined,
      cache: 'no-store',
    })
      .then(async (res) => {
        const {data} = await safeReadJson<{
          envConfigured?: boolean;
          needsSetup?: boolean;
          authenticated?: boolean;
          emailConfigured?: boolean;
          vercelEphemeral?: boolean;
          error?: string;
        }>(res);
        if (!res.ok || !data) {
          throw new Error(data?.error || `Server returned HTTP ${res.status}`);
        }
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setAuthError('');
        setStatusError('');
        setEnvConfigured(Boolean(data.envConfigured));
        setNeedsSetup(Boolean(data.needsSetup));
        setEmailConfigured(Boolean(data.emailConfigured));
        setVercelEphemeral(Boolean(data.vercelEphemeral));
        if (!data.authenticated && token) {
          setToken(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const msg =
            err instanceof Error && err.message
              ? err.message
              : 'Unable to reach server admin status.';
          setStatusError(msg);
        }
      })
      .finally(() => {
        if (!cancelled) setStatusLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, statusRetryCount]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setInquiriesLoading(true);
    fetch('/api/admin/inquiries', {
      headers: {Authorization: `Bearer ${token}`},
    })
      .then((res) => {
        if (!res.ok) throw new Error('Unauthorized');
        return res.json();
      })
      .then((data: {inquiries?: InquiryRecord[]}) => {
        if (!cancelled && Array.isArray(data.inquiries)) {
          setInquiries(data.inquiries);
        }
      })
      .catch(() => {
        if (!cancelled) setInquiries([]);
      })
      .finally(() => {
        if (!cancelled) setInquiriesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const configuredVideoCount = useMemo(
    () =>
      draftVideos.filter((v) => Boolean(extractYouTubeId(v.youtubeUrl) && v.title.trim())).length,
    [draftVideos],
  );

  const enabledCustomLinkCount = useMemo(
    () => draftCustomLinks.filter((l) => l.enabled && Boolean(safeExternalUrl(l.url))).length,
    [draftCustomLinks],
  );

  const unreadCount = useMemo(
    () => inquiries.filter((item) => !item.read).length,
    [inquiries],
  );

  const filteredInquiries = useMemo(() => {
    const q = inquirySearch.trim().toLowerCase();
    if (!q) return inquiries;
    return inquiries.filter(
      (item) =>
        item.fullName.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q),
    );
  }, [inquiries, inquirySearch]);

  const handleExit = () => {
    applyThemeToDocument(currentSite.themeId);
    onExitPortal();
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passcode.length < 6) {
      setAuthError('Passcode must be at least 6 characters.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setAuthError('Passcodes do not match.');
      return;
    }
    setAuthSubmitting(true);
    setAuthError('');
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({passcode}),
      });
      const {data} = await safeReadJson<{token?: string; error?: string}>(res);
      if (!res.ok || !data?.token) {
        setAuthError(
          data?.error ||
            (res.ok
              ? 'Server returned an unexpected response.'
              : `Setup failed (HTTP ${res.status}).`),
        );
        return;
      }
      setToken(data.token);
      setNeedsSetup(false);
      setPasscode('');
      setConfirmPasscode('');
    } catch {
      setAuthError('Could not connect to the admin server. Please check your connection and retry.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode) {
      setAuthError('Please enter your admin passcode.');
      return;
    }
    setAuthSubmitting(true);
    setAuthError('');
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({passcode}),
      });
      const {data} = await safeReadJson<{token?: string; error?: string}>(res);
      if (!res.ok || !data?.token) {
        if (res.status === 409) {
          setNeedsSetup(true);
          setStatusRetryCount((c) => c + 1);
        }
        setAuthError(
          data?.error ||
            (res.ok
              ? 'Server returned an unexpected response.'
              : `Sign in failed (HTTP ${res.status}).`),
        );
        return;
      }
      setToken(data.token);
      setPasscode('');
    } catch {
      setAuthError('Could not reach the admin server. Please check your connection and retry.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: {Authorization: `Bearer ${token}`},
      }).catch(() => undefined);
    }
    setToken(null);
  };

  const showFeedback = (message: string, isError = false) => {
    setSaveFeedback(message);
    setSaveIsError(isError);
    if (!isError) {
      window.setTimeout(() => setSaveFeedback(''), 3000);
    }
  };

  const handleSaveSite = async () => {
    if (!token) return;
    setSaveFeedback('');
    setSaveIsError(false);

    const paragraphs = draftAbout
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    const cleanedEmail = draftPublicEmail.trim() || SITE_INFO.email;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanedEmail)) {
      showFeedback('Please enter a valid public contact email address.', true);
      return;
    }

    const safeYtUrl = safeExternalUrl(draftYoutubeUrl);
    if (!safeYtUrl) {
      showFeedback('Please enter a valid YouTube channel URL starting with https://', true);
      return;
    }

    const safeIgUrl = safeExternalUrl(draftInstagramUrl);
    if (!safeIgUrl) {
      showFeedback('Please enter a valid Instagram URL starting with https://', true);
      return;
    }

    const validatedLinks: CustomLinkItem[] = [];
    for (let i = 0; i < draftCustomLinks.length; i++) {
      const link = draftCustomLinks[i];
      const safeUrl = safeExternalUrl(link.url);
      if (!safeUrl) {
        showFeedback(
          `Custom link #${i + 1} (${link.title || 'Untitled'}) needs a valid https:// or http:// URL.`,
          true,
        );
        return;
      }
      validatedLinks.push({
        ...link,
        title: link.title.trim() || 'Custom Link',
        subtitle: link.subtitle.trim() || 'Official Link',
        handle: link.handle.trim(),
        url: safeUrl,
        description: link.description.trim(),
        actionLabel: link.actionLabel.trim() || 'Visit Link',
      });
    }

    if (
      draftVisitorPasscode &&
      (draftVisitorPasscode.length < 4 || draftVisitorPasscode.length > 128)
    ) {
      showFeedback('Visitor unlock passcode must be between 4 and 128 characters.', true);
      return;
    }

    setSaving(true);
    try {
      const normalizedShortcut = normalizeAdminShortcut(draftShortcut);
      const cleanedName = draftPublicName.trim().replace(/\s+/g, ' ') || SITE_INFO.publicName;
      const cleanedSubtitle = draftHeroSubtitle.trim() || SITE_INFO.heroSubtitle;
      const cleanedLocation = draftLocationText.trim() || SITE_INFO.location;
      const cleanedYtHandle = draftYoutubeHandle.trim() || SITE_INFO.youtubeHandle;
      const cleanedIgHandle = draftInstagramHandle.trim() || SITE_INFO.instagramHandle;

      const safePortrait =
        sanitizeMediaUrl(draftProfilePortrait) || SITE_INFO.images.profilePortrait;
      const safeAboutArt = sanitizeMediaUrl(draftAboutArtImage) || SITE_INFO.images.aboutArt;
      const safeMissionImg =
        sanitizeMediaUrl(draftMissionQuranImage) || SITE_INFO.images.missionQuran;

      const lockPayload = {
        enabled: Boolean(draftSiteLock.enabled),
        title: draftSiteLock.title.trim() || DEFAULT_SITE_LOCK.title,
        message: draftSiteLock.message.trim() || DEFAULT_SITE_LOCK.message,
      };

      const res = await fetch('/api/admin/site-data', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          videoSlots: draftVideos,
          heroIntro: draftHeroIntro,
          heroSubtitle: cleanedSubtitle,
          locationText: cleanedLocation,
          publicEmail: cleanedEmail,
          missionStatement: draftMission,
          aboutParagraphs: paragraphs.length > 0 ? paragraphs : SITE_INFO.aboutParagraphs,
          publicName: cleanedName,
          profilePortrait: safePortrait,
          aboutArtImage: safeAboutArt,
          missionQuranImage: safeMissionImg,
          youtubeUrl: safeYtUrl,
          youtubeHandle: cleanedYtHandle,
          instagramUrl: safeIgUrl,
          instagramHandle: cleanedIgHandle,
          customLinks: validatedLinks,
          themeId: draftThemeId,
          siteLock: lockPayload,
          ...(draftVisitorPasscode ? {siteLockPasscode: draftVisitorPasscode} : {}),
          ...(clearVisitorPasscode ? {clearSiteLockPasscode: true} : {}),
          features: draftFeatures,
          adminShortcut: normalizedShortcut,
        }),
      });

      const responseData = (await res.json().catch(() => ({}))) as Partial<SiteOverrides> & {
        error?: string;
      };
      if (!res.ok) {
        showFeedback(responseData.error || 'Could not save changes. Please sign in again.', true);
        return;
      }

      const nextLock = normalizeSiteLock(
        responseData.siteLock || {
          ...lockPayload,
          hasPasscode: draftVisitorPasscode
            ? true
            : clearVisitorPasscode
              ? false
              : draftSiteLock.hasPasscode,
        },
      );

      const nextSite: SiteOverrides = {
        videoSlots: draftVideos,
        heroIntro: draftHeroIntro,
        heroSubtitle: cleanedSubtitle,
        locationText: cleanedLocation,
        publicEmail: cleanedEmail,
        missionStatement: draftMission,
        aboutParagraphs: paragraphs.length > 0 ? paragraphs : SITE_INFO.aboutParagraphs,
        publicName: cleanedName,
        profilePortrait: safePortrait,
        aboutArtImage: safeAboutArt,
        missionQuranImage: safeMissionImg,
        youtubeUrl: safeYtUrl,
        youtubeHandle: cleanedYtHandle,
        instagramUrl: safeIgUrl,
        instagramHandle: cleanedIgHandle,
        customLinks: validatedLinks,
        themeId: draftThemeId,
        siteLock: nextLock,
        features: draftFeatures,
        adminShortcut: normalizedShortcut,
      };

      setDraftPublicName(cleanedName);
      setDraftHeroSubtitle(cleanedSubtitle);
      setDraftLocationText(cleanedLocation);
      setDraftPublicEmail(cleanedEmail);
      setDraftProfilePortrait(safePortrait);
      setDraftAboutArtImage(safeAboutArt);
      setDraftMissionQuranImage(safeMissionImg);
      setDraftCustomLinks(validatedLinks);
      setDraftSiteLock(nextLock);
      setDraftVisitorPasscode('');
      setClearVisitorPasscode(false);
      applyThemeToDocument(draftThemeId);
      onSiteUpdated(nextSite);
      showFeedback('Changes published to live website.');
    } catch {
      showFeedback('Network error saving changes.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleImageFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'profilePortrait' | 'aboutArtImage' | 'missionQuranImage',
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !token) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setImageFeedback('Please choose a PNG, JPG, or WebP image file.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setImageFeedback('Image must be smaller than 4 MB.');
      return;
    }

    setUploadingField(field);
    setImageFeedback('Uploading image...');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        const uploadRes = await fetch('/api/admin/upload-portrait', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({dataUrl}),
        });
        const uploadData = (await uploadRes.json()) as {url?: string; error?: string};
        if (!uploadRes.ok || !uploadData.url) {
          setImageFeedback(uploadData.error || 'Upload failed.');
          return;
        }

        if (field === 'profilePortrait') setDraftProfilePortrait(uploadData.url);
        if (field === 'aboutArtImage') setDraftAboutArtImage(uploadData.url);
        if (field === 'missionQuranImage') setDraftMissionQuranImage(uploadData.url);

        const saveRes = await fetch('/api/admin/site-data', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({[field]: uploadData.url}),
        });
        if (saveRes.ok) {
          onSiteUpdated({
            ...currentSite,
            [field]: uploadData.url,
          });
          setImageFeedback('Image uploaded and published live.');
          window.setTimeout(() => setImageFeedback(''), 3000);
        } else {
          setImageFeedback('Image uploaded — click Publish Changes to apply.');
        }
      } catch {
        setImageFeedback('Network error uploading image.');
      } finally {
        setUploadingField(null);
      }
    };
    reader.onerror = () => {
      setUploadingField(null);
      setImageFeedback('Could not read selected image file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSelectTheme = (nextTheme: SiteThemeId) => {
    setDraftThemeId(nextTheme);
    applyThemeToDocument(nextTheme);
  };

  const handleSaveContactGmail = async () => {
    if (!token) return;
    const cleanedEmail = draftPublicEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanedEmail) || cleanedEmail.length > 254) {
      setGmailIsError(true);
      setGmailFeedback('Please enter a valid Contact Gmail address.');
      return;
    }

    setGmailSaving(true);
    setGmailFeedback('');
    setGmailIsError(false);
    try {
      const res = await fetch('/api/admin/site-data', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({publicEmail: cleanedEmail}),
      });
      const {data} = await safeReadJson<{error?: string}>(res);
      if (!res.ok) {
        setGmailIsError(true);
        setGmailFeedback(data?.error || 'Could not update Contact Gmail. Please try again.');
        return;
      }

      setDraftPublicEmail(cleanedEmail);
      onSiteUpdated({
        ...currentSite,
        publicEmail: cleanedEmail,
      });
      setGmailIsError(false);
      setGmailFeedback(`Contact Gmail updated to ${cleanedEmail}.`);
      window.setTimeout(() => setGmailFeedback(''), 3500);
    } catch {
      setGmailIsError(true);
      setGmailFeedback('Network error updating Contact Gmail.');
    } finally {
      setGmailSaving(false);
    }
  };

  const handleSaveShortcut = async (nextShortcut: AdminShortcutConfig) => {
    if (!token) return;
    const normalized = normalizeAdminShortcut(nextShortcut);
    setSaving(true);
    setShortcutFeedback('');
    try {
      const res = await fetch('/api/admin/site-data', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({adminShortcut: normalized}),
      });
      const data = (await res.json()) as {error?: string};
      if (!res.ok) {
        setShortcutFeedback(data.error || 'Could not update shortcut.');
        return;
      }
      setDraftShortcut(normalized);
      onSiteUpdated({
        ...currentSite,
        adminShortcut: normalized,
      });
      setShortcutFeedback(`Quick access updated to ${formatAdminShortcut(normalized)}.`);
      window.setTimeout(() => setShortcutFeedback(''), 3000);
    } catch {
      setShortcutFeedback('Network error saving quick access shortcut.');
    } finally {
      setSaving(false);
    }
  };

  const handleShortcutRecorderKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      setRecordingShortcut(false);
      e.currentTarget.blur();
      return;
    }
    const rawKey = e.key.toUpperCase();
    const isAlphaNum = /^[A-Z0-9]$/.test(rawKey);
    if (!isAlphaNum) return;

    const hasCtrlOrMeta = e.ctrlKey || e.metaKey;
    if (!hasCtrlOrMeta && !e.altKey) {
      setShortcutFeedback('Hold Ctrl (or Cmd) or Alt together with your chosen letter/number.');
      return;
    }

    const captured: AdminShortcutConfig = {
      ctrl: hasCtrlOrMeta,
      shift: e.shiftKey,
      alt: e.altKey,
      key: rawKey,
    };
    setDraftShortcut(captured);
    setRecordingShortcut(false);
    setShortcutFeedback(
      `Captured ${formatAdminShortcut(captured)} — click Save Quick Access to apply.`,
    );
  };

  const handleResetDefaults = async () => {
    if (!token) return;
    setSaving(true);
    try {
      await fetch('/api/admin/site-data', {
        method: 'DELETE',
        headers: {Authorization: `Bearer ${token}`},
      });
      const defaults: SiteOverrides = {
        videoSlots: DEFAULT_VIDEO_SLOTS,
        heroIntro: SITE_INFO.heroIntro,
        heroSubtitle: SITE_INFO.heroSubtitle,
        locationText: SITE_INFO.location,
        publicEmail: SITE_INFO.email,
        missionStatement: SITE_INFO.missionStatement,
        aboutParagraphs: SITE_INFO.aboutParagraphs,
        publicName: SITE_INFO.publicName,
        profilePortrait: SITE_INFO.images.profilePortrait,
        aboutArtImage: SITE_INFO.images.aboutArt,
        missionQuranImage: SITE_INFO.images.missionQuran,
        youtubeUrl: SITE_INFO.youtubeUrl,
        youtubeHandle: SITE_INFO.youtubeHandle,
        instagramUrl: SITE_INFO.instagramUrl,
        instagramHandle: SITE_INFO.instagramHandle,
        customLinks: [],
        themeId: 'gold-obsidian',
        siteLock: DEFAULT_SITE_LOCK,
        features: DEFAULT_SITE_FEATURES,
        adminShortcut: DEFAULT_ADMIN_SHORTCUT,
      };
      setDraftVideos(defaults.videoSlots);
      setDraftPublicName(defaults.publicName);
      setDraftHeroSubtitle(defaults.heroSubtitle);
      setDraftLocationText(defaults.locationText);
      setDraftPublicEmail(defaults.publicEmail);
      setDraftHeroIntro(defaults.heroIntro);
      setDraftMission(defaults.missionStatement);
      setDraftAbout(defaults.aboutParagraphs.join('\n\n'));
      setDraftProfilePortrait(defaults.profilePortrait);
      setDraftAboutArtImage(defaults.aboutArtImage);
      setDraftMissionQuranImage(defaults.missionQuranImage);
      setDraftYoutubeUrl(defaults.youtubeUrl);
      setDraftYoutubeHandle(defaults.youtubeHandle);
      setDraftInstagramUrl(defaults.instagramUrl);
      setDraftInstagramHandle(defaults.instagramHandle);
      setDraftCustomLinks([]);
      setDraftThemeId('gold-obsidian');
      setDraftSiteLock(DEFAULT_SITE_LOCK);
      setDraftVisitorPasscode('');
      setClearVisitorPasscode(false);
      setDraftFeatures(DEFAULT_SITE_FEATURES);
      setDraftShortcut(DEFAULT_ADMIN_SHORTCUT);
      setGmailFeedback('');
      setGmailIsError(false);
      applyThemeToDocument('gold-obsidian');
      onSiteUpdated(defaults);
      showFeedback('Restored all website settings and content to defaults.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRead = async (item: InquiryRecord) => {
    if (!token) return;
    const res = await fetch(`/api/admin/inquiries/${encodeURIComponent(item.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({read: !item.read}),
    });
    if (res.ok) {
      const data = (await res.json()) as {inquiries?: InquiryRecord[]};
      if (Array.isArray(data.inquiries)) setInquiries(data.inquiries);
    }
  };

  const handleDeleteInquiry = async (id: string) => {
    if (!token) return;
    const res = await fetch(`/api/admin/inquiries/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {Authorization: `Bearer ${token}`},
    });
    if (res.ok) {
      const data = (await res.json()) as {inquiries?: InquiryRecord[]};
      if (Array.isArray(data.inquiries)) setInquiries(data.inquiries);
    }
  };

  const handleChangePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setPassChangeMsg('');
    const res = await fetch('/api/admin/change-passcode', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        currentPasscode: currentPassInput,
        newPasscode: newPassInput,
      }),
    });
    const data = (await res.json()) as {ok?: boolean; error?: string};
    if (!res.ok) {
      setPassChangeMsg(data.error || 'Could not update passcode.');
      return;
    }
    setCurrentPassInput('');
    setNewPassInput('');
    setPassChangeMsg('Passcode updated successfully.');
  };

  const moveVideoSlot = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= draftVideos.length) return;
    setDraftVideos((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIndex, 0, moved);
      return copy;
    });
  };

  const addVideoSlot = () => {
    const nextIdx = draftVideos.length + 1;
    setDraftVideos((prev) => [
      ...prev,
      {
        id: `slot-${Date.now()}`,
        slotLabel: `Slot ${String(nextIdx).padStart(2, '0')} · Islamic Reminders`,
        category: 'Islamic Reminders',
        title: '',
        youtubeUrl: '',
        customThumbnail: '',
        description: 'Ready for your YouTube video link from @depthsofislam.',
      },
    ]);
  };

  const addCustomLink = () => {
    setDraftCustomLinks((prev) => [
      ...prev,
      {
        id: `link-${Date.now()}`,
        title: '',
        subtitle: 'Featured Link',
        handle: '',
        url: '',
        description: '',
        actionLabel: 'Visit Link',
        icon: 'globe',
        enabled: true,
      },
    ]);
  };

  const moveCustomLink = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= draftCustomLinks.length) return;
    setDraftCustomLinks((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIndex, 0, moved);
      return copy;
    });
  };

  // Unauthenticated Gate View (No shortcut hint shown)
  if (!token) {
    return (
      <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-page)] flex flex-col">
        <header className="luxury-header h-16 px-6 sm:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <KhatamMedallion className="w-5 h-5 text-accent" />
            <span className="font-display text-lg font-semibold">
              {currentSite.publicName || SITE_INFO.publicName} · Admin Portal
            </span>
          </div>

          <button
            type="button"
            onClick={handleExit}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[var(--text-page)] bg-[#121212] border border-accent/25 hover:border-accent rounded-lg transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Website</span>
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md luxury-surface rounded-2xl p-8">
            {statusLoading ? (
              <p className="text-center text-sm text-[#B5AFA2]">Verifying portal status...</p>
            ) : statusError ? (
              <div className="space-y-4 text-center">
                <div className="inline-flex items-center gap-2 text-red-400 text-xs font-medium">
                  <Lock className="w-4 h-4" />
                  <span>Admin API Unavailable</span>
                </div>
                <h1 className="font-display text-2xl font-semibold text-[var(--text-page)]">
                  Unable to Reach Admin Server
                </h1>
                <p className="text-xs text-[#B5AFA2] leading-relaxed">{statusError}</p>
                <button
                  type="button"
                  onClick={() => setStatusRetryCount((c) => c + 1)}
                  className="w-full py-2.5 text-sm font-semibold rounded-lg gold-button cursor-pointer"
                >
                  Retry Connection
                </button>
              </div>
            ) : needsSetup ? (
              <form onSubmit={handleBootstrap} className="space-y-5">
                <div className="flex items-center gap-2 text-accent text-xs font-medium">
                  <KeyRound className="w-4 h-4" />
                  <span>Initial Portal Setup</span>
                </div>
                <h1 className="font-display text-3xl font-semibold text-[var(--text-page)]">
                  Claim Your Admin Portal
                </h1>
                <p className="text-sm text-[#B5AFA2] leading-relaxed">
                  Create a private passcode (stored securely with scrypt hashing) to manage your
                  theme, links, profile, site lock, videos, and inquiries.
                </p>
                <div>
                  <label
                    htmlFor="portal-new-pass"
                    className="block text-xs font-medium text-[#D5CFC2] mb-1.5"
                  >
                    New Passcode (min 6 characters)
                  </label>
                  <input
                    id="portal-new-pass"
                    type="password"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    autoFocus
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-accent/30 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>
                <div>
                  <label
                    htmlFor="portal-confirm-pass"
                    className="block text-xs font-medium text-[#D5CFC2] mb-1.5"
                  >
                    Confirm Passcode
                  </label>
                  <input
                    id="portal-confirm-pass"
                    type="password"
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-accent/30 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>
                {authError && <p className="text-xs text-red-400">{authError}</p>}
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full py-2.5 text-sm font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60"
                >
                  {authSubmitting ? 'Setting Up...' : 'Create Passcode & Open Portal'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-5">
                <div className="flex items-center gap-2 text-accent text-xs font-medium">
                  <Lock className="w-4 h-4" />
                  <span>Protected Workspace</span>
                </div>
                <h1 className="font-display text-3xl font-semibold text-[var(--text-page)]">
                  Admin Portal Sign In
                </h1>
                <p className="text-sm text-[#B5AFA2] leading-relaxed">
                  {envConfigured
                    ? 'Enter your configured ADMIN_PASSCODE secret to manage your website.'
                    : 'Enter your private Admin Portal passcode to continue.'}
                </p>
                <div>
                  <label
                    htmlFor="portal-login-pass"
                    className="block text-xs font-medium text-[#D5CFC2] mb-1.5"
                  >
                    Passcode
                  </label>
                  <input
                    id="portal-login-pass"
                    type="password"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    autoFocus
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-accent/30 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>
                {authError && <p className="text-xs text-red-400">{authError}</p>}
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full py-2.5 text-sm font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60"
                >
                  {authSubmitting ? 'Signing In...' : 'Enter Admin Portal'}
                </button>
              </form>
            )}
          </div>
        </main>
      </div>
    );
  }

  const navItems: {
    id: PortalTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }[] = [
    {id: 'overview', label: 'Overview', icon: LayoutDashboard},
    {id: 'appearance', label: 'Theme, Lock & Controls', icon: Palette},
    {id: 'links', label: 'Links & Channels', icon: Link2, count: enabledCustomLinkCount},
    {id: 'content', label: 'Profile, Photos & Copy', icon: FileText},
    {id: 'videos', label: 'Videos Manager', icon: Video, count: draftVideos.length},
    {
      id: 'inquiries',
      label: 'Inquiries Inbox',
      icon: Inbox,
      count: unreadCount || inquiries.length,
    },
    {id: 'settings', label: 'Quick Access & Security', icon: Settings},
  ];

  const showPublishButton =
    activeTab === 'videos' ||
    activeTab === 'content' ||
    activeTab === 'links' ||
    activeTab === 'appearance';

  const activeThemeDef = SITE_THEMES[draftThemeId];

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-page)] flex flex-col">
      {/* Top Portal Header */}
      <header className="sticky top-0 z-30 luxury-header h-16 px-6 sm:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <KhatamMedallion className="w-5 h-5 text-accent shrink-0" />
          <span className="font-display text-lg font-semibold truncate">
            {currentSite.publicName} · Admin Portal
          </span>
          {currentSite.siteLock.enabled && (
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium rounded-md bg-red-500/15 border border-red-400/35 text-red-300">
              <Lock className="w-3 h-3" />
              <span>Site Locked</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {showPublishButton && (
            <button
              type="button"
              onClick={handleSaveSite}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Publish Changes'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[var(--text-page)] bg-[#121212] border border-accent/25 hover:border-accent rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>View Site</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#B5AFA2] hover:text-[var(--text-page)] bg-[#121212] border border-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <div className="flex-1 max-w-7xl w-full mx-auto px-6 sm:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Sidebar Navigation */}
        <aside className="lg:col-span-3 space-y-2">
          <nav
            aria-label="Admin Portal Sections"
            className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center justify-between gap-3 px-4 py-2.5 text-sm font-medium rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-accent text-[#080808] font-semibold'
                      : 'text-[#B5AFA2] hover:text-[var(--text-page)] hover:bg-[#121212]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        active ? 'text-[#080808]' : 'text-accent'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {saveFeedback && (
            <div
              className={`mt-4 p-3 rounded-xl bg-[#121212] border text-xs flex items-start gap-2 ${
                saveIsError
                  ? 'border-red-400/40 text-red-300'
                  : 'border-accent/35 text-accent'
              }`}
            >
              <Check className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{saveFeedback}</span>
            </div>
          )}
        </aside>

        {/* Main Workspace */}
        <main className="lg:col-span-9 space-y-8">
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-8">
              <div>
                <h1 className="font-display text-3xl font-semibold text-[var(--text-page)]">
                  Portal Overview
                </h1>
                <p className="mt-1 text-sm text-[#B5AFA2]">
                  Full control over website theme colors, links, profile, photos, site lock,
                  sections, and incoming messages for {currentSite.publicName}.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="luxury-surface rounded-2xl p-5">
                  <div className="text-xs text-[#B5AFA2]">Website Status</div>
                  <div
                    className={`mt-2 font-display text-2xl font-semibold ${
                      currentSite.siteLock.enabled ? 'text-red-300' : 'text-accent'
                    }`}
                  >
                    {currentSite.siteLock.enabled ? 'Locked' : 'Live Public'}
                  </div>
                </div>

                <div className="luxury-surface rounded-2xl p-5">
                  <div className="text-xs text-[#B5AFA2]">Active Color Theme</div>
                  <div className="mt-2 font-display text-xl font-semibold text-[var(--text-page)] truncate">
                    {SITE_THEMES[normalizeThemeId(currentSite.themeId)].name}
                  </div>
                </div>

                <div className="luxury-surface rounded-2xl p-5">
                  <div className="text-xs text-[#B5AFA2]">Linked Videos / Custom Links</div>
                  <div className="mt-2 font-display text-2xl font-semibold text-[var(--text-page)] tabular-nums">
                    {configuredVideoCount} / {enabledCustomLinkCount}
                  </div>
                </div>

                <div className="luxury-surface rounded-2xl p-5">
                  <div className="text-xs text-[#B5AFA2]">Unread Inquiries</div>
                  <div className="mt-2 font-display text-2xl font-semibold text-accent tabular-nums">
                    {unreadCount} ({emailConfigured ? 'Mail Active' : 'Inbox'})
                  </div>
                </div>
              </div>

              <div className="luxury-surface rounded-2xl p-6 sm:p-8 space-y-5">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[var(--text-page)]">
                    Quick Controls
                  </h2>
                  <p className="mt-1 text-sm text-[#B5AFA2]">
                    Jump straight to editing any part of your live website.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('appearance')}
                    className="px-4 py-2 text-xs font-semibold rounded-lg gold-button cursor-pointer"
                  >
                    Change Theme &amp; Site Lock
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('links')}
                    className="px-4 py-2 text-xs font-medium text-[var(--text-page)] bg-[#121212] border border-accent/30 hover:border-accent rounded-lg cursor-pointer"
                  >
                    Add &amp; Edit Links
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('content')}
                    className="px-4 py-2 text-xs font-medium text-[var(--text-page)] bg-[#121212] border border-accent/30 hover:border-accent rounded-lg cursor-pointer"
                  >
                    Edit Profile, Photos &amp; Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('videos')}
                    className="px-4 py-2 text-xs font-medium text-[var(--text-page)] bg-[#121212] border border-accent/30 hover:border-accent rounded-lg cursor-pointer"
                  >
                    Manage YouTube Videos
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('inquiries')}
                    className="px-4 py-2 text-xs font-medium text-[var(--text-page)] bg-[#121212] border border-accent/30 hover:border-accent rounded-lg cursor-pointer"
                  >
                    Open Inbox &amp; Contact Gmail
                  </button>
                </div>

                <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-[#D5CFC2]">
                    <Mail className="w-4 h-4 text-accent shrink-0" />
                    <span>
                      Active Contact Gmail:{' '}
                      <strong className="text-[var(--text-page)] font-medium">
                        {currentSite.publicEmail}
                      </strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('links')}
                    className="text-xs font-medium text-accent hover:underline cursor-pointer"
                  >
                    Change Contact Gmail
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* THEME, LOCK & CONTROLS TAB */}
          {activeTab === 'appearance' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-semibold text-[var(--text-page)]">
                    Theme, Lock &amp; Site Controls
                  </h1>
                  <p className="mt-1 text-sm text-[#B5AFA2]">
                    Switch your website color palette (including Silver &amp; Black), lock public
                    access, or toggle website features and sections.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleSaveSite}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Publish Appearance & Lock'}</span>
                </button>
              </div>

              {/* Color Theme Selector */}
              <div className="luxury-surface rounded-2xl p-6 sm:p-8 space-y-5">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <Palette className="w-5 h-5 text-accent" />
                    <div>
                      <h2 className="font-display text-xl font-semibold text-[var(--text-page)]">
                        Website Color Theme
                      </h2>
                      <p className="text-xs text-[#B5AFA2]">
                        Click any palette for an instant live preview across buttons, accents, SVG
                        motifs, and particle animations.
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-accent">
                    Selected: {activeThemeDef.name}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(Object.keys(SITE_THEMES) as SiteThemeId[]).map((themeKey) => {
                    const theme = SITE_THEMES[themeKey];
                    const selected = draftThemeId === themeKey;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => handleSelectTheme(theme.id)}
                        className={`text-left p-5 rounded-xl border transition-all cursor-pointer ${
                          selected
                            ? 'bg-accent/15 border-accent ring-2 ring-accent/40'
                            : 'bg-[#080808] border-white/10 hover:border-white/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="font-display text-lg font-semibold text-[var(--text-page)]">
                              {theme.name}
                            </div>
                            <div className="text-xs text-[#B5AFA2] mt-0.5">{theme.subtitle}</div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className="w-6 h-6 rounded-full border border-white/25"
                              style={{backgroundColor: theme.bgHex}}
                              title="Background"
                            />
                            <span
                              className="w-6 h-6 rounded-full border border-white/25"
                              style={{backgroundColor: theme.accent}}
                              title="Primary Accent"
                            />
                            <span
                              className="w-6 h-6 rounded-full border border-white/25"
                              style={{backgroundColor: theme.accentLight}}
                              title="Highlight"
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Website Lock / Maintenance Mode */}
              <div className="luxury-surface rounded-2xl p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    {draftSiteLock.enabled ? (
                      <Lock className="w-5 h-5 text-red-400" />
                    ) : (
                      <Unlock className="w-5 h-5 text-accent" />
                    )}
                    <div>
                      <h2 className="font-display text-xl font-semibold text-[var(--text-page)]">
                        Website Lock Mode
                      </h2>
                      <p className="text-xs text-[#B5AFA2]">
                        Pause public visitor access with a custom notice and optional visitor
                        passcode. Your Admin Portal always remains accessible.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setDraftSiteLock((prev) => ({
                        ...prev,
                        enabled: !prev.enabled,
                      }))
                    }
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      draftSiteLock.enabled
                        ? 'bg-red-500/20 border-red-400/50 text-red-200 hover:bg-red-500/30'
                        : 'bg-[#080808] border-accent/35 text-accent hover:border-accent'
                    }`}
                  >
                    {draftSiteLock.enabled ? (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Website Locked (Click to Unlock)</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Website Live (Click to Lock)</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label
                      htmlFor="portal-lock-title"
                      className="block text-xs font-medium text-[#D5CFC2] mb-1.5"
                    >
                      Lock Screen Heading
                    </label>
                    <input
                      id="portal-lock-title"
                      type="text"
                      maxLength={140}
                      value={draftSiteLock.title}
                      onChange={(e) =>
                        setDraftSiteLock((prev) => ({...prev, title: e.target.value}))
                      }
                      placeholder={DEFAULT_SITE_LOCK.title}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="portal-lock-message"
                      className="block text-xs font-medium text-[#D5CFC2] mb-1.5"
                    >
                      Lock Screen Message
                    </label>
                    <textarea
                      id="portal-lock-message"
                      rows={3}
                      maxLength={600}
                      value={draftSiteLock.message}
                      onChange={(e) =>
                        setDraftSiteLock((prev) => ({...prev, message: e.target.value}))
                      }
                      placeholder={DEFAULT_SITE_LOCK.message}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>

                  <div className="p-4 rounded-xl bg-[#080808] border border-white/10 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-page)]">
                        <ShieldCheck className="w-4 h-4 text-accent" />
                        <span>Optional Visitor Unlock Passcode</span>
                      </div>
                      <span className="text-xs font-mono text-accent">
                        {draftVisitorPasscode
                          ? 'New passcode queued'
                          : clearVisitorPasscode
                            ? 'Passcode will be removed'
                            : draftSiteLock.hasPasscode
                              ? 'Visitor passcode active'
                              : 'No visitor passcode set'}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="password"
                        value={draftVisitorPasscode}
                        onChange={(e) => {
                          setDraftVisitorPasscode(e.target.value);
                          if (e.target.value) setClearVisitorPasscode(false);
                        }}
                        placeholder={
                          draftSiteLock.hasPasscode
                            ? 'Enter new passcode to replace existing (4+ chars)'
                            : 'Leave empty to lock without visitor passcode'
                        }
                        className="flex-1 px-3.5 py-2 text-sm bg-[#121212] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                      />
                      {(draftSiteLock.hasPasscode || draftVisitorPasscode) && (
                        <button
                          type="button"
                          onClick={() => {
                            setDraftVisitorPasscode('');
                            setClearVisitorPasscode(true);
                          }}
                          className="px-3.5 py-2 text-xs font-medium text-red-300 bg-red-500/10 border border-red-400/30 rounded-lg hover:bg-red-500/20 cursor-pointer whitespace-nowrap"
                        >
                          Remove Passcode
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Feature & Section Visibility Toggles */}
              <div className="luxury-surface rounded-2xl p-6 sm:p-8 space-y-5">
                <div className="flex items-center gap-2.5">
                  <Sliders className="w-5 h-5 text-accent" />
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[var(--text-page)]">
                      Website Features &amp; Sections
                    </h2>
                    <p className="text-xs text-[#B5AFA2]">
                      Enable or hide any section or interactive effect across your live portfolio.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {FEATURE_CONTROLS.map((ctrl) => {
                    const enabled = draftFeatures[ctrl.key];
                    return (
                      <button
                        key={ctrl.key}
                        type="button"
                        onClick={() =>
                          setDraftFeatures((prev) => ({
                            ...prev,
                            [ctrl.key]: !prev[ctrl.key],
                          }))
                        }
                        className={`text-left p-4 rounded-xl border transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                          enabled
                            ? 'bg-accent/10 border-accent/35'
                            : 'bg-[#080808] border-white/10 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="text-sm font-medium text-[var(--text-page)]">
                            {ctrl.label}
                          </div>
                          <div className="text-xs text-[#B5AFA2] leading-relaxed">
                            {ctrl.description}
                          </div>
                        </div>

                        <span
                          className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md ${
                            enabled
                              ? 'bg-accent text-[#080808]'
                              : 'bg-white/10 text-zinc-300'
                          }`}
                        >
                          {enabled ? (
                            <>
                              <Eye className="w-3 h-3" />
                              <span>On</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" />
                              <span>Hidden</span>
                            </>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={handleSaveSite}
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save & Publish Controls'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* LINKS & CHANNELS TAB */}
          {activeTab === 'links' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-semibold text-[var(--text-page)]">
                    Links &amp; Channels
                  </h1>
                  <p className="mt-1 text-sm text-[#B5AFA2]">
                    Update your YouTube &amp; Instagram links or add custom social/community links
                    to your website and footer.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={addCustomLink}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg gold-button cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Link</span>
                </button>
              </div>

              {/* Official Gmail & Social Channels */}
              <div className="luxury-surface rounded-2xl p-6 sm:p-8 space-y-5">
                <div className="flex items-center gap-2.5">
                  <Globe className="w-5 h-5 text-accent" />
                  <h2 className="font-display text-xl font-semibold text-[var(--text-page)]">
                    Official Gmail &amp; Social Channels
                  </h2>
                </div>

                <div className="p-4 rounded-xl bg-[#080808] border border-accent/25 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="portal-links-gmail"
                      className="flex items-center gap-2 text-xs font-semibold text-[var(--text-page)]"
                    >
                      <Mail className="w-3.5 h-3.5 text-accent" />
                      <span>Contact Gmail</span>
                    </label>
                    <span className="text-[11px] text-[#B5AFA2]">
                      Updates Contact section, Footer, Lock screen, and Gmail compose links
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id="portal-links-gmail"
                      type="email"
                      maxLength={254}
                      value={draftPublicEmail}
                      onChange={(e) => setDraftPublicEmail(e.target.value)}
                      placeholder={SITE_INFO.email}
                      className="flex-1 px-3.5 py-2 text-sm bg-[#121212] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveContactGmail()}
                      disabled={gmailSaving}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60 shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{gmailSaving ? 'Saving...' : 'Save Gmail'}</span>
                    </button>
                  </div>
                  {gmailFeedback && (
                    <p
                      className={`text-xs ${
                        gmailIsError ? 'text-red-400' : 'text-accent'
                      }`}
                    >
                      {gmailFeedback}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="portal-yt-handle"
                      className="block text-xs font-medium text-[#D5CFC2]"
                    >
                      YouTube Handle
                    </label>
                    <input
                      id="portal-yt-handle"
                      type="text"
                      maxLength={80}
                      value={draftYoutubeHandle}
                      onChange={(e) => setDraftYoutubeHandle(e.target.value)}
                      placeholder={SITE_INFO.youtubeHandle}
                      className="w-full px-3.5 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="portal-yt-url"
                      className="block text-xs font-medium text-[#D5CFC2]"
                    >
                      YouTube Channel URL
                    </label>
                    <input
                      id="portal-yt-url"
                      type="url"
                      value={draftYoutubeUrl}
                      onChange={(e) => setDraftYoutubeUrl(e.target.value)}
                      placeholder={SITE_INFO.youtubeUrl}
                      className="w-full px-3.5 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="portal-ig-handle"
                      className="block text-xs font-medium text-[#D5CFC2]"
                    >
                      Instagram Handle
                    </label>
                    <input
                      id="portal-ig-handle"
                      type="text"
                      maxLength={80}
                      value={draftInstagramHandle}
                      onChange={(e) => setDraftInstagramHandle(e.target.value)}
                      placeholder={SITE_INFO.instagramHandle}
                      className="w-full px-3.5 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="portal-ig-url"
                      className="block text-xs font-medium text-[#D5CFC2]"
                    >
                      Instagram URL
                    </label>
                    <input
                      id="portal-ig-url"
                      type="url"
                      value={draftInstagramUrl}
                      onChange={(e) => setDraftInstagramUrl(e.target.value)}
                      placeholder={SITE_INFO.instagramUrl}
                      className="w-full px-3.5 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>
                </div>
              </div>

              {/* Custom Links Manager */}
              <div className="luxury-surface rounded-2xl p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[var(--text-page)]">
                      Custom Links ({draftCustomLinks.length})
                    </h2>
                    <p className="text-xs text-[#B5AFA2]">
                      Enabled links appear in the Social Media &amp; Links section and Footer.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addCustomLink}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-accent bg-[#080808] border border-accent/35 hover:border-accent rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Link Card</span>
                  </button>
                </div>

                {draftCustomLinks.length === 0 ? (
                  <div className="p-8 rounded-xl bg-[#080808] border border-white/10 text-center space-y-3">
                    <p className="text-sm text-[#B5AFA2]">
                      No custom links added yet. Add Telegram, WhatsApp Channel, Linktree, Book,
                      or Website links anytime.
                    </p>
                    <button
                      type="button"
                      onClick={addCustomLink}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg gold-button cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create First Custom Link</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {draftCustomLinks.map((link, idx) => (
                      <div
                        key={link.id}
                        className="p-5 rounded-xl bg-[#080808] border border-white/10 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-mono text-accent tabular-nums">
                            Link #{idx + 1}
                          </span>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setDraftCustomLinks((prev) =>
                                  prev.map((item) =>
                                    item.id === link.id
                                      ? {...item, enabled: !item.enabled}
                                      : item,
                                  ),
                                )
                              }
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                                link.enabled
                                  ? 'bg-accent text-[#080808]'
                                  : 'bg-white/10 text-zinc-300'
                              }`}
                            >
                              {link.enabled ? 'Visible' : 'Hidden'}
                            </button>

                            <button
                              type="button"
                              onClick={() => moveCustomLink(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Move link up"
                              className="p-1.5 text-[#B5AFA2] hover:text-[var(--text-page)] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => moveCustomLink(idx, 1)}
                              disabled={idx === draftCustomLinks.length - 1}
                              aria-label="Move link down"
                              className="p-1.5 text-[#B5AFA2] hover:text-[var(--text-page)] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setDraftCustomLinks((prev) =>
                                  prev.filter((item) => item.id !== link.id),
                                )
                              }
                              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-red-400 cursor-pointer ml-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <input
                            type="text"
                            maxLength={80}
                            value={link.title}
                            onChange={(e) =>
                              setDraftCustomLinks((prev) =>
                                prev.map((item) =>
                                  item.id === link.id ? {...item, title: e.target.value} : item,
                                ),
                              )
                            }
                            placeholder="Title (e.g. Telegram Channel)"
                            className="px-3 py-2 text-sm bg-[#121212] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                          />

                          <input
                            type="text"
                            maxLength={60}
                            value={link.subtitle}
                            onChange={(e) =>
                              setDraftCustomLinks((prev) =>
                                prev.map((item) =>
                                  item.id === link.id
                                    ? {...item, subtitle: e.target.value}
                                    : item,
                                ),
                              )
                            }
                            placeholder="Subtitle badge (e.g. Daily Notes)"
                            className="px-3 py-2 text-sm bg-[#121212] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                          />

                          <select
                            value={link.icon}
                            onChange={(e) =>
                              setDraftCustomLinks((prev) =>
                                prev.map((item) =>
                                  item.id === link.id
                                    ? {...item, icon: e.target.value as CustomLinkIcon}
                                    : item,
                                ),
                              )
                            }
                            className="px-3 py-2 text-sm bg-[#121212] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                          >
                            {VALID_CUSTOM_LINK_ICONS.map((ic) => (
                              <option key={ic} value={ic}>
                                {LINK_ICON_LABELS[ic]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <input
                            type="url"
                            value={link.url}
                            onChange={(e) =>
                              setDraftCustomLinks((prev) =>
                                prev.map((item) =>
                                  item.id === link.id ? {...item, url: e.target.value} : item,
                                ),
                              )
                            }
                            placeholder="https://..."
                            className="sm:col-span-2 px-3 py-2 text-sm bg-[#121212] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                          />

                          <input
                            type="text"
                            maxLength={80}
                            value={link.handle}
                            onChange={(e) =>
                              setDraftCustomLinks((prev) =>
                                prev.map((item) =>
                                  item.id === link.id ? {...item, handle: e.target.value} : item,
                                ),
                              )
                            }
                            placeholder="@handle (optional)"
                            className="px-3 py-2 text-sm bg-[#121212] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <input
                            type="text"
                            maxLength={260}
                            value={link.description}
                            onChange={(e) =>
                              setDraftCustomLinks((prev) =>
                                prev.map((item) =>
                                  item.id === link.id
                                    ? {...item, description: e.target.value}
                                    : item,
                                ),
                              )
                            }
                            placeholder="Short description shown on link card"
                            className="sm:col-span-2 px-3 py-2 text-sm bg-[#121212] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                          />

                          <input
                            type="text"
                            maxLength={48}
                            value={link.actionLabel}
                            onChange={(e) =>
                              setDraftCustomLinks((prev) =>
                                prev.map((item) =>
                                  item.id === link.id
                                    ? {...item, actionLabel: e.target.value}
                                    : item,
                                ),
                              )
                            }
                            placeholder="Button text (Visit Link)"
                            className="px-3 py-2 text-sm bg-[#121212] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveSite}
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save & Publish Links'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PROFILE, PHOTOS & SITE CONTENT TAB */}
          {activeTab === 'content' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-semibold text-[var(--text-page)]">
                    Profile, Photos &amp; Copy
                  </h1>
                  <p className="mt-1 text-sm text-[#B5AFA2]">
                    Edit your display name, role subtitle, location, contact email, photos,
                    introduction, biography, and mission live.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleResetDefaults}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#B5AFA2] hover:text-[var(--text-page)] bg-[#121212] border border-white/10 rounded-lg cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset All to Defaults</span>
                </button>
              </div>

              {/* Public Identity & Contact Details */}
              <div className="luxury-surface rounded-2xl p-6 sm:p-8 space-y-5">
                <div className="flex items-center gap-2 text-xs font-medium text-accent">
                  <User className="w-4 h-4" />
                  <span>Public Identity &amp; Contact Info</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="portal-public-name"
                      className="block text-xs font-medium text-[#D5CFC2] mb-1.5"
                    >
                      Display Name
                    </label>
                    <input
                      id="portal-public-name"
                      type="text"
                      maxLength={80}
                      value={draftPublicName}
                      onChange={(e) => setDraftPublicName(e.target.value)}
                      placeholder={SITE_INFO.publicName}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-accent/25 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="portal-hero-subtitle"
                      className="block text-xs font-medium text-[#D5CFC2] mb-1.5"
                    >
                      Hero Role Subtitle
                    </label>
                    <input
                      id="portal-hero-subtitle"
                      type="text"
                      maxLength={140}
                      value={draftHeroSubtitle}
                      onChange={(e) => setDraftHeroSubtitle(e.target.value)}
                      placeholder={SITE_INFO.heroSubtitle}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-accent/25 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="portal-location"
                      className="block text-xs font-medium text-[#D5CFC2] mb-1.5"
                    >
                      Location Text
                    </label>
                    <input
                      id="portal-location"
                      type="text"
                      maxLength={140}
                      value={draftLocationText}
                      onChange={(e) => setDraftLocationText(e.target.value)}
                      placeholder={SITE_INFO.location}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-accent/25 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="portal-public-email"
                      className="block text-xs font-medium text-[#D5CFC2] mb-1.5"
                    >
                      Contact Gmail Address
                    </label>
                    <input
                      id="portal-public-email"
                      type="email"
                      maxLength={254}
                      value={draftPublicEmail}
                      onChange={(e) => setDraftPublicEmail(e.target.value)}
                      placeholder={SITE_INFO.email}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-accent/25 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                    <p className="mt-1.5 text-[11px] text-[#B5AFA2]">
                      Shown in your Contact section, Footer, Lock screen, and Gmail compose links.
                    </p>
                  </div>
                </div>
              </div>

              {/* Website Photos Manager (Profile, About Artwork, Mission Backdrop) */}
              <div className="luxury-surface rounded-2xl p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-accent">
                    <ImageIcon className="w-4 h-4" />
                    <span>Website Photos (Upload up to 4 MB or paste URL)</span>
                  </div>
                  {imageFeedback && (
                    <span className="text-xs text-accent font-medium">{imageFeedback}</span>
                  )}
                </div>

                {/* 1. Profile Portrait */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center p-4 rounded-xl bg-[#080808] border border-white/10">
                  <div className="md:col-span-3">
                    <div className="aspect-square w-full max-w-[160px] mx-auto rounded-xl overflow-hidden border border-accent/35 bg-[#121212]">
                      <ResilientImage
                        src={draftProfilePortrait}
                        alt={draftPublicName || SITE_INFO.publicName}
                        title={draftPublicName || SITE_INFO.publicName}
                        containerClassName="w-full h-full"
                        className="object-cover object-top"
                      />
                    </div>
                  </div>
                  <div className="md:col-span-9 space-y-2.5">
                    <div className="text-sm font-semibold text-[var(--text-page)]">
                      Profile Portrait (Hero Section)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        ref={portraitInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => handleImageFileUpload(e, 'profilePortrait')}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingField !== null}
                        onClick={() => portraitInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {uploadingField === 'profilePortrait'
                            ? 'Uploading...'
                            : 'Upload Portrait'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftProfilePortrait(SITE_INFO.images.profilePortrait)}
                        className="px-3 py-2 text-xs font-medium text-[#B5AFA2] hover:text-[var(--text-page)] bg-[#121212] border border-white/10 rounded-lg cursor-pointer"
                      >
                        Reset Default
                      </button>
                    </div>
                    <input
                      type="text"
                      value={draftProfilePortrait}
                      onChange={(e) => setDraftProfilePortrait(e.target.value)}
                      placeholder="/assets/... or https://..."
                      className="w-full px-3 py-2 text-xs font-mono bg-[#121212] border border-white/15 rounded-lg text-zinc-300 focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>
                </div>

                {/* 2. About Artwork Image */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center p-4 rounded-xl bg-[#080808] border border-white/10">
                  <div className="md:col-span-3">
                    <div className="aspect-[4/3] w-full max-w-[180px] mx-auto rounded-xl overflow-hidden border border-accent/35 bg-[#121212]">
                      <ResilientImage
                        src={draftAboutArtImage}
                        alt="About Calligraphy & Art"
                        title="About Calligraphy & Art"
                        containerClassName="w-full h-full"
                        className="object-cover"
                      />
                    </div>
                  </div>
                  <div className="md:col-span-9 space-y-2.5">
                    <div className="text-sm font-semibold text-[var(--text-page)]">
                      About Section Artwork Image
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        ref={aboutArtInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => handleImageFileUpload(e, 'aboutArtImage')}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingField !== null}
                        onClick={() => aboutArtInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {uploadingField === 'aboutArtImage' ? 'Uploading...' : 'Upload Art Photo'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftAboutArtImage(SITE_INFO.images.aboutArt)}
                        className="px-3 py-2 text-xs font-medium text-[#B5AFA2] hover:text-[var(--text-page)] bg-[#121212] border border-white/10 rounded-lg cursor-pointer"
                      >
                        Reset Default
                      </button>
                    </div>
                    <input
                      type="text"
                      value={draftAboutArtImage}
                      onChange={(e) => setDraftAboutArtImage(e.target.value)}
                      placeholder="/src/assets/... or https://..."
                      className="w-full px-3 py-2 text-xs font-mono bg-[#121212] border border-white/15 rounded-lg text-zinc-300 focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>
                </div>

                {/* 3. Mission Qur'an Atmospheric Image */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center p-4 rounded-xl bg-[#080808] border border-white/10">
                  <div className="md:col-span-3">
                    <div className="aspect-video w-full max-w-[180px] mx-auto rounded-xl overflow-hidden border border-accent/35 bg-[#121212]">
                      <ResilientImage
                        src={draftMissionQuranImage}
                        alt="Mission Backdrop"
                        title="Mission Backdrop"
                        containerClassName="w-full h-full"
                        className="object-cover"
                      />
                    </div>
                  </div>
                  <div className="md:col-span-9 space-y-2.5">
                    <div className="text-sm font-semibold text-[var(--text-page)]">
                      Mission Section Background Image
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        ref={missionImgInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => handleImageFileUpload(e, 'missionQuranImage')}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingField !== null}
                        onClick={() => missionImgInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {uploadingField === 'missionQuranImage'
                            ? 'Uploading...'
                            : 'Upload Mission Photo'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftMissionQuranImage(SITE_INFO.images.missionQuran)}
                        className="px-3 py-2 text-xs font-medium text-[#B5AFA2] hover:text-[var(--text-page)] bg-[#121212] border border-white/10 rounded-lg cursor-pointer"
                      >
                        Reset Default
                      </button>
                    </div>
                    <input
                      type="text"
                      value={draftMissionQuranImage}
                      onChange={(e) => setDraftMissionQuranImage(e.target.value)}
                      placeholder="/src/assets/... or https://..."
                      className="w-full px-3 py-2 text-xs font-mono bg-[#121212] border border-white/15 rounded-lg text-zinc-300 focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>
                </div>
              </div>

              {/* Site Copy Editor */}
              <div className="luxury-surface rounded-2xl p-6 sm:p-8 space-y-5">
                <div>
                  <label
                    htmlFor="portal-hero-intro"
                    className="block text-xs font-medium text-[#D5CFC2] mb-1.5"
                  >
                    Home Hero Introduction
                  </label>
                  <textarea
                    id="portal-hero-intro"
                    rows={3}
                    value={draftHeroIntro}
                    onChange={(e) => setDraftHeroIntro(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-accent/25 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>

                <div>
                  <label
                    htmlFor="portal-about"
                    className="block text-xs font-medium text-[#D5CFC2] mb-1.5"
                  >
                    About Me Paragraphs (separate paragraphs with a blank line)
                  </label>
                  <textarea
                    id="portal-about"
                    rows={7}
                    value={draftAbout}
                    onChange={(e) => setDraftAbout(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-accent/25 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>

                <div>
                  <label
                    htmlFor="portal-mission"
                    className="block text-xs font-medium text-[#D5CFC2] mb-1.5"
                  >
                    Mission Statement
                  </label>
                  <textarea
                    id="portal-mission"
                    rows={3}
                    value={draftMission}
                    onChange={(e) => setDraftMission(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-accent/25 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveSite}
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save & Publish Profile, Photos & Copy'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* VIDEOS MANAGER TAB */}
          {activeTab === 'videos' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-semibold text-[var(--text-page)]">
                    Videos Manager
                  </h1>
                  <p className="mt-1 text-sm text-[#B5AFA2]">
                    Paste real YouTube or Shorts URLs from {draftYoutubeHandle}. Thumbnails preview
                    automatically.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={addVideoSlot}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg gold-button cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Video Slot</span>
                </button>
              </div>

              <div className="space-y-5">
                {draftVideos.map((slot, idx) => {
                  const validId = extractYouTubeId(slot.youtubeUrl);
                  const previewThumb = getYouTubeThumbnail(slot.youtubeUrl, slot.customThumbnail);

                  return (
                    <div
                      key={slot.id}
                      className="luxury-surface rounded-2xl p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-start"
                    >
                      <div className="md:col-span-4 aspect-video rounded-xl overflow-hidden bg-[#121212] border border-accent/20">
                        <ResilientImage
                          src={previewThumb || SITE_INFO.images.videoStudio}
                          alt={slot.title || slot.slotLabel}
                          title={slot.title || slot.slotLabel}
                          containerClassName="w-full h-full"
                          className={validId ? 'opacity-95' : 'opacity-40'}
                        />
                      </div>

                      <div className="md:col-span-8 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-mono text-accent tabular-nums">
                            #{idx + 1} · {validId ? `YouTube ID: ${validId}` : 'Awaiting YouTube URL'}
                          </span>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => moveVideoSlot(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Move slot up"
                              className="p-1.5 text-[#B5AFA2] hover:text-[var(--text-page)] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveVideoSlot(idx, 1)}
                              disabled={idx === draftVideos.length - 1}
                              aria-label="Move slot down"
                              className="p-1.5 text-[#B5AFA2] hover:text-[var(--text-page)] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            {draftVideos.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftVideos((prev) =>
                                    prev.filter((item) => item.id !== slot.id),
                                  )
                                }
                                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-red-400 cursor-pointer ml-2"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            value={slot.title}
                            onChange={(e) =>
                              setDraftVideos((prev) =>
                                prev.map((item) =>
                                  item.id === slot.id ? {...item, title: e.target.value} : item,
                                ),
                              )
                            }
                            placeholder="Exact YouTube video title"
                            className="px-3 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                          />

                          <select
                            value={slot.category}
                            onChange={(e) =>
                              setDraftVideos((prev) =>
                                prev.map((item) =>
                                  item.id === slot.id
                                    ? {
                                        ...item,
                                        category: e.target.value as Exclude<VideoCategory, 'All'>,
                                      }
                                    : item,
                                ),
                              )
                            }
                            className="px-3 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                          >
                            {SLOT_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="url"
                            value={slot.youtubeUrl}
                            onChange={(e) =>
                              setDraftVideos((prev) =>
                                prev.map((item) =>
                                  item.id === slot.id
                                    ? {...item, youtubeUrl: e.target.value}
                                    : item,
                                ),
                              )
                            }
                            placeholder="https://www.youtube.com/watch?v=..."
                            className="px-3 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                          />

                          <input
                            type="url"
                            value={slot.customThumbnail || ''}
                            onChange={(e) =>
                              setDraftVideos((prev) =>
                                prev.map((item) =>
                                  item.id === slot.id
                                    ? {...item, customThumbnail: e.target.value}
                                    : item,
                                ),
                              )
                            }
                            placeholder="Custom thumbnail URL (optional)"
                            className="px-3 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                          />
                        </div>

                        <input
                          type="text"
                          value={slot.description}
                          onChange={(e) =>
                            setDraftVideos((prev) =>
                              prev.map((item) =>
                                item.id === slot.id ? {...item, description: e.target.value} : item,
                              ),
                            )
                          }
                          placeholder="Short description"
                          className="w-full px-3 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleSaveSite}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Save & Publish Video Slots'}</span>
                </button>
              </div>
            </div>
          )}

          {/* INQUIRIES INBOX TAB */}
          {activeTab === 'inquiries' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-semibold text-[var(--text-page)]">
                    Inquiries Inbox
                  </h1>
                  <p className="mt-1 text-sm text-[#B5AFA2]">
                    Messages submitted through your public Get in Touch form.
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[#B5AFA2] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={inquirySearch}
                    onChange={(e) => setInquirySearch(e.target.value)}
                    placeholder="Search inquiries..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-[#121212] border border-accent/25 rounded-lg text-[var(--text-page)] placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>
              </div>

              {/* Contact Gmail Quick Editor */}
              <div className="luxury-surface rounded-2xl p-5 sm:p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="portal-inbox-gmail"
                    className="flex items-center gap-2 text-sm font-semibold text-[var(--text-page)]"
                  >
                    <Mail className="w-4 h-4 text-accent" />
                    <span>Contact Gmail</span>
                  </label>
                  <span className="text-xs text-[#B5AFA2]">
                    Current public &amp; delivery Gmail:{' '}
                    <span className="text-[var(--text-page)] font-medium">
                      {currentSite.publicEmail}
                    </span>
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="portal-inbox-gmail"
                    type="email"
                    maxLength={254}
                    value={draftPublicEmail}
                    onChange={(e) => setDraftPublicEmail(e.target.value)}
                    placeholder={SITE_INFO.email}
                    className="flex-1 px-3.5 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveContactGmail()}
                    disabled={gmailSaving}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{gmailSaving ? 'Saving...' : 'Save Gmail'}</span>
                  </button>
                </div>
                {gmailFeedback && (
                  <p className={`text-xs ${gmailIsError ? 'text-red-400' : 'text-accent'}`}>
                    {gmailFeedback}
                  </p>
                )}
              </div>

              {inquiriesLoading ? (
                <div className="luxury-surface rounded-2xl p-8 text-center text-sm text-[#B5AFA2]">
                  Loading messages...
                </div>
              ) : filteredInquiries.length === 0 ? (
                <div className="luxury-surface rounded-2xl p-12 text-center text-sm text-[#B5AFA2]">
                  {inquirySearch ? 'No inquiries match your search.' : 'No contact inquiries yet.'}
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredInquiries.map((item) => (
                    <div
                      key={item.id}
                      className={`luxury-surface rounded-2xl p-6 space-y-3 ${
                        item.read ? 'opacity-80' : 'border-accent/45'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="font-display text-xl font-semibold text-[var(--text-page)]">
                            {item.subject}
                          </span>
                          {!item.read && (
                            <span className="text-xs font-medium text-accent">· Unread</span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-xs text-[#B5AFA2] font-mono tabular-nums">
                          <span>{new Date(item.createdAt).toLocaleString()}</span>
                          <button
                            type="button"
                            onClick={() => handleToggleRead(item)}
                            className="inline-flex items-center gap-1 text-accent hover:underline cursor-pointer font-sans"
                          >
                            <MailOpen className="w-3.5 h-3.5" />
                            <span>{item.read ? 'Mark Unread' : 'Mark Read'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteInquiry(item.id)}
                            className="text-zinc-400 hover:text-red-400 cursor-pointer font-sans"
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      <div className="text-xs text-accent">
                        From: {item.fullName} ({item.email}) ·{' '}
                        {item.emailDelivered ? 'Delivered via Email' : 'Saved in Portal Inbox'}
                      </div>

                      <p className="text-sm leading-relaxed text-[#D5CFC2] whitespace-pre-wrap">
                        {item.message}
                      </p>

                      <a
                        href={buildGmailComposeUrl({
                          to: item.email,
                          subject: `Re: ${item.subject}`,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Reply to {item.email}</span>
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* QUICK ACCESS, SECURITY & SEO TAB */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-3xl font-semibold text-[var(--text-page)]">
                  Quick Access, Security &amp; SEO
                </h1>
                <p className="mt-1 text-sm text-[#B5AFA2]">
                  Customize your Admin Portal quick-access shortcut, manage passcode security, and
                  verify deployment indexing assets.
                </p>
              </div>

              {/* Quick Access Shortcut Customizer */}
              <div className="luxury-surface rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Keyboard className="w-5 h-5 text-accent" />
                    <div>
                      <h2 className="font-display text-xl font-semibold text-[var(--text-page)]">
                        Quick Access Shortcut
                      </h2>
                      <p className="text-xs text-[#B5AFA2]">
                        Choose the key combination that opens or exits your Admin Portal from
                        anywhere on the site.
                      </p>
                    </div>
                  </div>
                  <div className="font-mono text-xs px-3 py-1.5 rounded-lg bg-[#080808] border border-accent/40 text-accent">
                    Active: {formatAdminShortcut(currentSite.adminShortcut)}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <div className="md:col-span-5 space-y-1.5">
                    <span className="block text-xs text-[#D5CFC2]">Record From Keyboard</span>
                    <button
                      type="button"
                      data-shortcut-recorder="true"
                      onClick={() => {
                        setRecordingShortcut(true);
                        setShortcutFeedback(
                          'Press your key combination now (e.g. Ctrl + Shift + K)...',
                        );
                      }}
                      onBlur={() => setRecordingShortcut(false)}
                      onKeyDown={handleShortcutRecorderKeyDown}
                      className={`w-full px-4 py-2.5 text-xs font-mono rounded-lg border text-left transition-colors cursor-pointer ${
                        recordingShortcut
                          ? 'bg-accent/15 border-accent text-[var(--text-page)] ring-2 ring-accent/50'
                          : 'bg-[#080808] border-white/15 hover:border-accent/60 text-zinc-300'
                      }`}
                    >
                      {recordingShortcut
                        ? 'Listening... press Ctrl/Alt + Key (Esc to cancel)'
                        : `Click here & press keys (${formatAdminShortcut(draftShortcut)})`}
                    </button>
                  </div>

                  <div className="md:col-span-4 space-y-1.5">
                    <span className="block text-xs text-[#D5CFC2]">Modifiers</span>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          {id: 'ctrl', label: 'Ctrl / Cmd'},
                          {id: 'shift', label: 'Shift'},
                          {id: 'alt', label: 'Alt'},
                        ] as const
                      ).map((mod) => {
                        const active = draftShortcut[mod.id];
                        return (
                          <button
                            key={mod.id}
                            type="button"
                            onClick={() => {
                              setDraftShortcut((prev) => {
                                const next = {...prev, [mod.id]: !prev[mod.id]};
                                if (!next.ctrl && !next.alt) {
                                  return prev;
                                }
                                return next;
                              });
                            }}
                            className={`px-3 py-2 text-xs font-mono rounded-lg border transition-colors cursor-pointer ${
                              active
                                ? 'bg-accent text-[#080808] border-accent font-semibold'
                                : 'bg-[#080808] text-zinc-400 border-white/15 hover:border-white/30'
                            }`}
                          >
                            {mod.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="md:col-span-3 space-y-1.5">
                    <label htmlFor="portal-shortcut-key" className="block text-xs text-[#D5CFC2]">
                      Key (A–Z / 0–9)
                    </label>
                    <input
                      id="portal-shortcut-key"
                      type="text"
                      maxLength={1}
                      value={draftShortcut.key}
                      onChange={(e) => {
                        const ch = e.target.value.trim().toUpperCase();
                        if (!ch || /^[A-Z0-9]$/.test(ch)) {
                          setDraftShortcut((prev) => ({
                            ...prev,
                            key: ch || prev.key,
                          }));
                        }
                      }}
                      className="w-full px-3 py-2 text-sm font-mono uppercase text-center bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>
                </div>

                {shortcutFeedback && <p className="text-xs text-accent">{shortcutFeedback}</p>}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                  <span className="font-mono text-xs text-zinc-400">
                    New shortcut preview:{' '}
                    <span className="text-[var(--text-page)] font-semibold">
                      {formatAdminShortcut(draftShortcut)}
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSaveShortcut(DEFAULT_ADMIN_SHORTCUT)}
                      disabled={saving}
                      className="px-3.5 py-2 text-xs font-medium text-[#B5AFA2] hover:text-[var(--text-page)] bg-[#121212] border border-white/10 rounded-lg cursor-pointer"
                    >
                      Reset Default
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveShortcut(draftShortcut)}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{saving ? 'Saving...' : 'Save Quick Access'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="luxury-surface rounded-2xl p-6 space-y-4">
                  <h2 className="font-display text-xl font-semibold text-[var(--text-page)]">
                    Portal Passcode
                  </h2>
                  {vercelEphemeral && (
                    <p className="text-xs text-accent bg-accent/10 border border-accent/30 rounded-lg p-3 leading-relaxed">
                      Tip for Vercel hosting: add <span className="font-mono">ADMIN_PASSCODE</span>{' '}
                      in your Vercel Project Environment Variables so your admin passcode stays
                      permanent across serverless restarts.
                    </p>
                  )}
                  {envConfigured ? (
                    <p className="text-sm text-[#B5AFA2]">
                      Passcode is currently managed by the{' '}
                      <span className="font-mono text-[var(--text-page)]">ADMIN_PASSCODE</span>{' '}
                      environment secret.
                    </p>
                  ) : (
                    <form onSubmit={handleChangePasscode} className="space-y-3">
                      <div>
                        <label htmlFor="cur-pass" className="block text-xs text-[#D5CFC2] mb-1">
                          Current Passcode
                        </label>
                        <input
                          id="cur-pass"
                          type="password"
                          value={currentPassInput}
                          onChange={(e) => setCurrentPassInput(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                        />
                      </div>
                      <div>
                        <label htmlFor="new-pass" className="block text-xs text-[#D5CFC2] mb-1">
                          New Passcode (min 6 characters)
                        </label>
                        <input
                          id="new-pass"
                          type="password"
                          value={newPassInput}
                          onChange={(e) => setNewPassInput(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[var(--text-page)] focus:outline-none focus:ring-2 focus:ring-accent"
                        />
                      </div>
                      {passChangeMsg && <p className="text-xs text-accent">{passChangeMsg}</p>}
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold rounded-lg gold-button cursor-pointer"
                      >
                        Update Passcode
                      </button>
                    </form>
                  )}
                </div>

                <div className="luxury-surface rounded-2xl p-6 space-y-4">
                  <h2 className="font-display text-xl font-semibold text-[var(--text-page)]">
                    SEO &amp; Delivery Checklist
                  </h2>
                  <ul className="space-y-2.5 text-sm text-[#D5CFC2]">
                    <li className="flex items-center justify-between">
                      <span>Canonical Domain</span>
                      <span className="font-mono text-xs text-accent">hfzfarhangdr.vercel.app</span>
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Outbound Mail Service</span>
                      <span className="font-mono text-xs text-accent">
                        {emailConfigured ? 'Configured' : 'Set RESEND_API_KEY'}
                      </span>
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Sitemap XML</span>
                      <a
                        href="/sitemap.xml"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
                      >
                        <span>/sitemap.xml</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Robots Policy</span>
                      <a
                        href="/robots.txt"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
                      >
                        <span>/robots.txt</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
