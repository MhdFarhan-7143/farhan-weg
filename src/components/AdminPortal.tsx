import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ExternalLink,
  FileText,
  Inbox,
  KeyRound,
  Keyboard,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  MailOpen,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings,
  Trash2,
  Upload,
  User,
  Video,
} from 'lucide-react';
import {
  DEFAULT_ADMIN_SHORTCUT,
  DEFAULT_VIDEO_SLOTS,
  SITE_INFO,
  buildGmailComposeUrl,
  extractYouTubeId,
  formatAdminShortcut,
  getYouTubeThumbnail,
  normalizeAdminShortcut,
  sanitizeMediaUrl,
  type AdminShortcutConfig,
  type VideoCategory,
  type VideoSlot,
} from '../data/siteContent';
import {KhatamMedallion} from './IslamicPattern';
import {ResilientImage} from './ResilientImage';

export interface SiteOverrides {
  videoSlots: VideoSlot[];
  heroIntro: string;
  missionStatement: string;
  aboutParagraphs: string[];
  publicName: string;
  profilePortrait: string;
  adminShortcut: AdminShortcutConfig;
}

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

type PortalTab = 'overview' | 'videos' | 'content' | 'inquiries' | 'settings';

const SLOT_CATEGORIES: Exclude<VideoCategory, 'All'>[] = [
  "Qur'anic Excerpts",
  'Hadith Excerpts',
  'Islamic Reminders',
  'YouTube Shorts',
];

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
  const [statusLoading, setStatusLoading] = useState(true);

  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<PortalTab>('overview');
  const [draftVideos, setDraftVideos] = useState<VideoSlot[]>(currentSite.videoSlots);
  const [draftHeroIntro, setDraftHeroIntro] = useState(currentSite.heroIntro);
  const [draftMission, setDraftMission] = useState(currentSite.missionStatement);
  const [draftAbout, setDraftAbout] = useState<string>(currentSite.aboutParagraphs.join('\n\n'));
  const [draftPublicName, setDraftPublicName] = useState(currentSite.publicName);
  const [draftProfilePortrait, setDraftProfilePortrait] = useState(currentSite.profilePortrait);
  const [uploadingPortrait, setUploadingPortrait] = useState(false);
  const [portraitFeedback, setPortraitFeedback] = useState('');
  const portraitInputRef = useRef<HTMLInputElement | null>(null);
  const [draftShortcut, setDraftShortcut] = useState<AdminShortcutConfig>(
    normalizeAdminShortcut(currentSite.adminShortcut),
  );
  const [recordingShortcut, setRecordingShortcut] = useState(false);
  const [shortcutFeedback, setShortcutFeedback] = useState('');
  const [saveFeedback, setSaveFeedback] = useState('');
  const [saving, setSaving] = useState(false);

  const [inquiries, setInquiries] = useState<InquiryRecord[]>([]);
  const [inquiriesLoading, setInquiriesLoading] = useState(false);
  const [inquirySearch, setInquirySearch] = useState('');

  // Change passcode state
  const [currentPassInput, setCurrentPassInput] = useState('');
  const [newPassInput, setNewPassInput] = useState('');
  const [passChangeMsg, setPassChangeMsg] = useState('');

  useEffect(() => {
    setDraftVideos(currentSite.videoSlots);
    setDraftHeroIntro(currentSite.heroIntro);
    setDraftMission(currentSite.missionStatement);
    setDraftAbout(currentSite.aboutParagraphs.join('\n\n'));
    setDraftPublicName(currentSite.publicName);
    setDraftProfilePortrait(currentSite.profilePortrait);
    setDraftShortcut(normalizeAdminShortcut(currentSite.adminShortcut));
  }, [currentSite]);

  useEffect(() => {
    let cancelled = false;
    setStatusLoading(true);
    fetch('/api/admin/status', {
      headers: token ? {Authorization: `Bearer ${token}`} : undefined,
    })
      .then(async (res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          throw new Error('Server status unavailable');
        }
        return (await res.json()) as {
          envConfigured?: boolean;
          needsSetup?: boolean;
          authenticated?: boolean;
          emailConfigured?: boolean;
        };
      })
      .then((data) => {
        if (cancelled) return;
        setAuthError('');
        setEnvConfigured(Boolean(data.envConfigured));
        setNeedsSetup(Boolean(data.needsSetup));
        setEmailConfigured(Boolean(data.emailConfigured));
        if (!data.authenticated && token) {
          setToken(null);
        }
      })
      .catch(() => {
        if (!cancelled) setAuthError('Unable to reach server admin status.');
      })
      .finally(() => {
        if (!cancelled) setStatusLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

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
      const data = (await res.json()) as {token?: string; error?: string};
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Could not save passcode.');
        return;
      }
      setToken(data.token);
      setNeedsSetup(false);
      setPasscode('');
      setConfirmPasscode('');
    } catch {
      setAuthError('Network error while configuring admin passcode.');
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
      const data = (await res.json()) as {token?: string; error?: string};
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Incorrect passcode.');
        return;
      }
      setToken(data.token);
      setPasscode('');
    } catch {
      setAuthError('Network error during sign in.');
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

  const handleSaveSite = async () => {
    if (!token) return;
    setSaving(true);
    setSaveFeedback('');
    const paragraphs = draftAbout
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    try {
      const normalizedShortcut = normalizeAdminShortcut(draftShortcut);
      const cleanedName = draftPublicName.trim().replace(/\s+/g, ' ') || SITE_INFO.publicName;
      const safePortrait =
        sanitizeMediaUrl(draftProfilePortrait) || SITE_INFO.images.profilePortrait;

      const res = await fetch('/api/admin/site-data', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          videoSlots: draftVideos,
          heroIntro: draftHeroIntro,
          missionStatement: draftMission,
          aboutParagraphs: paragraphs.length > 0 ? paragraphs : SITE_INFO.aboutParagraphs,
          publicName: cleanedName,
          profilePortrait: safePortrait,
          adminShortcut: normalizedShortcut,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        setSaveFeedback(err.error || 'Could not save changes. Please sign in again.');
        return;
      }
      setDraftPublicName(cleanedName);
      setDraftProfilePortrait(safePortrait);
      onSiteUpdated({
        videoSlots: draftVideos,
        heroIntro: draftHeroIntro,
        missionStatement: draftMission,
        aboutParagraphs: paragraphs.length > 0 ? paragraphs : SITE_INFO.aboutParagraphs,
        publicName: cleanedName,
        profilePortrait: safePortrait,
        adminShortcut: normalizedShortcut,
      });
      setSaveFeedback('Changes saved to live website.');
      window.setTimeout(() => setSaveFeedback(''), 2500);
    } catch {
      setSaveFeedback('Network error saving changes.');
    } finally {
      setSaving(false);
    }
  };

  const handlePortraitFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !token) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setPortraitFeedback('Please choose a PNG, JPG, or WebP image file.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setPortraitFeedback('Photo must be smaller than 4 MB.');
      return;
    }

    setUploadingPortrait(true);
    setPortraitFeedback('Uploading new profile photo...');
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
          setPortraitFeedback(uploadData.error || 'Upload failed.');
          return;
        }

        const saveRes = await fetch('/api/admin/site-data', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({profilePortrait: uploadData.url}),
        });
        if (saveRes.ok) {
          setDraftProfilePortrait(uploadData.url);
          onSiteUpdated({
            ...currentSite,
            profilePortrait: uploadData.url,
          });
          setPortraitFeedback('Profile photo uploaded and published live.');
          window.setTimeout(() => setPortraitFeedback(''), 3000);
        } else {
          setDraftProfilePortrait(uploadData.url);
          setPortraitFeedback('Photo uploaded — click Save & Publish to apply.');
        }
      } catch {
        setPortraitFeedback('Network error uploading photo.');
      } finally {
        setUploadingPortrait(false);
      }
    };
    reader.onerror = () => {
      setUploadingPortrait(false);
      setPortraitFeedback('Could not read selected image file.');
    };
    reader.readAsDataURL(file);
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
    setShortcutFeedback(`Captured ${formatAdminShortcut(captured)} — click Save Quick Access to apply.`);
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
        missionStatement: SITE_INFO.missionStatement,
        aboutParagraphs: SITE_INFO.aboutParagraphs,
        publicName: SITE_INFO.publicName,
        profilePortrait: SITE_INFO.images.profilePortrait,
        adminShortcut: DEFAULT_ADMIN_SHORTCUT,
      };
      setDraftVideos(defaults.videoSlots);
      setDraftHeroIntro(defaults.heroIntro);
      setDraftMission(defaults.missionStatement);
      setDraftAbout(defaults.aboutParagraphs.join('\n\n'));
      setDraftPublicName(defaults.publicName);
      setDraftProfilePortrait(defaults.profilePortrait);
      setDraftShortcut(defaults.adminShortcut);
      onSiteUpdated(defaults);
      setSaveFeedback('Restored default site content.');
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

  // Unauthenticated Gate View
  if (!token) {
    return (
      <div className="min-h-screen bg-[#050505] text-[#F5F2EA] flex flex-col">
        <header className="luxury-header h-16 px-6 sm:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <KhatamMedallion className="w-5 h-5 text-[#D4AF37]" />
            <span className="font-display text-lg font-semibold">
              {SITE_INFO.publicName} · Admin Portal
            </span>
          </div>

          <button
            type="button"
            onClick={onExitPortal}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#F5F2EA] bg-[#121212] border border-[#D4AF37]/25 hover:border-[#D4AF37] rounded-lg transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Website</span>
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md luxury-surface rounded-2xl p-8">
            {statusLoading ? (
              <p className="text-center text-sm text-[#B5AFA2]">
                Verifying portal status...
              </p>
            ) : needsSetup ? (
              <form onSubmit={handleBootstrap} className="space-y-5">
                <div className="flex items-center gap-2 text-[#D4AF37] text-xs font-medium">
                  <KeyRound className="w-4 h-4" />
                  <span>Initial Portal Setup</span>
                </div>
                <h1 className="font-display text-3xl font-semibold text-[#F5F2EA]">
                  Claim Your Admin Portal
                </h1>
                <p className="text-sm text-[#B5AFA2] leading-relaxed">
                  Create a private passcode (stored securely with scrypt hashing) to manage videos, site copy, and inquiries.
                </p>
                <div>
                  <label htmlFor="portal-new-pass" className="block text-xs font-medium text-[#D5CFC2] mb-1.5">
                    New Passcode (min 6 characters)
                  </label>
                  <input
                    id="portal-new-pass"
                    type="password"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    autoFocus
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-[#D4AF37]/30 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                  />
                </div>
                <div>
                  <label htmlFor="portal-confirm-pass" className="block text-xs font-medium text-[#D5CFC2] mb-1.5">
                    Confirm Passcode
                  </label>
                  <input
                    id="portal-confirm-pass"
                    type="password"
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-[#D4AF37]/30 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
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
                <div className="flex items-center gap-2 text-[#D4AF37] text-xs font-medium">
                  <Lock className="w-4 h-4" />
                  <span>Protected Workspace</span>
                </div>
                <h1 className="font-display text-3xl font-semibold text-[#F5F2EA]">
                  Admin Portal Sign In
                </h1>
                <p className="text-sm text-[#B5AFA2] leading-relaxed">
                  {envConfigured
                    ? 'Enter your configured ADMIN_PASSCODE secret to manage your website.'
                    : 'Enter your private Admin Portal passcode to continue.'}
                </p>
                <div>
                  <label htmlFor="portal-login-pass" className="block text-xs font-medium text-[#D5CFC2] mb-1.5">
                    Passcode
                  </label>
                  <input
                    id="portal-login-pass"
                    type="password"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    autoFocus
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-[#D4AF37]/30 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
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

  const navItems: {id: PortalTab; label: string; icon: typeof LayoutDashboard; count?: number}[] = [
    {id: 'overview', label: 'Overview', icon: LayoutDashboard},
    {id: 'videos', label: 'Videos Manager', icon: Video, count: draftVideos.length},
    {id: 'content', label: 'Profile & Copy', icon: FileText},
    {id: 'inquiries', label: 'Inquiries Inbox', icon: Inbox, count: unreadCount || inquiries.length},
    {id: 'settings', label: 'Quick Access & Security', icon: Settings},
  ];

  return (
    <div className="min-h-screen bg-[#050505] text-[#F5F2EA] flex flex-col">
      {/* Top Portal Header */}
      <header className="sticky top-0 z-30 luxury-header h-16 px-6 sm:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <KhatamMedallion className="w-5 h-5 text-[#D4AF37] shrink-0" />
          <span className="font-display text-lg font-semibold truncate">
            {currentSite.publicName} · Admin Portal
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {(activeTab === 'videos' || activeTab === 'content') && (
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
            onClick={onExitPortal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#F5F2EA] bg-[#121212] border border-[#D4AF37]/25 hover:border-[#D4AF37] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>View Site</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#B5AFA2] hover:text-[#F5F2EA] bg-[#121212] border border-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <div className="flex-1 max-w-7xl w-full mx-auto px-6 sm:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Sidebar Navigation */}
        <aside className="lg:col-span-3 space-y-2">
          <nav aria-label="Admin Portal Sections" className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0">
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
                      ? 'bg-[#D4AF37] text-[#080808] font-semibold'
                      : 'text-[#B5AFA2] hover:text-[#F5F2EA] hover:bg-[#121212]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        active ? 'text-[#080808]' : 'text-[#D4AF37]'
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
            <div className="mt-4 p-3 rounded-xl bg-[#121212] border border-[#D4AF37]/35 text-xs text-[#D4AF37] flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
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
                <h1 className="font-display text-3xl font-semibold text-[#F5F2EA]">
                  Portal Overview
                </h1>
                <p className="mt-1 text-sm text-[#B5AFA2]">
                  Manage your name, profile photo, YouTube video slots, copy, and incoming messages for {currentSite.publicName}.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="luxury-surface rounded-2xl p-5">
                  <div className="text-xs text-[#B5AFA2]">Linked Videos</div>
                  <div className="mt-2 font-display text-3xl font-semibold text-[#F5F2EA] tabular-nums">
                    {configuredVideoCount} / {draftVideos.length}
                  </div>
                </div>

                <div className="luxury-surface rounded-2xl p-5">
                  <div className="text-xs text-[#B5AFA2]">Unread Inquiries</div>
                  <div className="mt-2 font-display text-3xl font-semibold text-[#D4AF37] tabular-nums">
                    {unreadCount}
                  </div>
                </div>

                <div className="luxury-surface rounded-2xl p-5">
                  <div className="text-xs text-[#B5AFA2]">Total Inquiries</div>
                  <div className="mt-2 font-display text-3xl font-semibold text-[#F5F2EA] tabular-nums">
                    {inquiries.length}
                  </div>
                </div>

                <div className="luxury-surface rounded-2xl p-5">
                  <div className="text-xs text-[#B5AFA2]">Outbound Mail</div>
                  <div className="mt-2 font-display text-2xl font-semibold text-[#F5F2EA]">
                    {emailConfigured ? 'Active' : 'Inbox Only'}
                  </div>
                </div>
              </div>

              <div className="luxury-surface rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#F5F2EA]">
                    Quick Actions
                  </h2>
                  <p className="mt-1 text-sm text-[#B5AFA2]">
                    Toggle this portal using your private Quick Access shortcut, or customize it under Quick Access &amp; Security.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('content')}
                    className="px-4 py-2 text-xs font-semibold rounded-lg gold-button cursor-pointer"
                  >
                    Edit Name &amp; Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('videos')}
                    className="px-4 py-2 text-xs font-medium text-[#F5F2EA] bg-[#121212] border border-[#D4AF37]/30 hover:border-[#D4AF37] rounded-lg cursor-pointer"
                  >
                    Add YouTube Videos
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="px-4 py-2 text-xs font-medium text-[#F5F2EA] bg-[#121212] border border-[#D4AF37]/30 hover:border-[#D4AF37] rounded-lg cursor-pointer"
                  >
                    Edit Quick Access
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('inquiries')}
                    className="px-4 py-2 text-xs font-medium text-[#F5F2EA] bg-[#121212] border border-[#D4AF37]/30 hover:border-[#D4AF37] rounded-lg cursor-pointer"
                  >
                    Open Inbox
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
                  <h1 className="font-display text-3xl font-semibold text-[#F5F2EA]">
                    Videos Manager
                  </h1>
                  <p className="mt-1 text-sm text-[#B5AFA2]">
                    Paste real YouTube or Shorts URLs from {SITE_INFO.youtubeHandle}. Thumbnails preview automatically.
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
                      {/* Thumbnail Preview */}
                      <div className="md:col-span-4 aspect-video rounded-xl overflow-hidden bg-[#121212] border border-[#D4AF37]/20">
                        <ResilientImage
                          src={previewThumb || SITE_INFO.images.videoStudio}
                          alt={slot.title || slot.slotLabel}
                          title={slot.title || slot.slotLabel}
                          containerClassName="w-full h-full"
                          className={validId ? 'opacity-95' : 'opacity-40'}
                        />
                      </div>

                      {/* Form Controls */}
                      <div className="md:col-span-8 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-mono text-[#D4AF37] tabular-nums">
                            #{idx + 1} · {validId ? `YouTube ID: ${validId}` : 'Awaiting YouTube URL'}
                          </span>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => moveVideoSlot(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Move slot up"
                              className="p-1.5 text-[#B5AFA2] hover:text-[#F5F2EA] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveVideoSlot(idx, 1)}
                              disabled={idx === draftVideos.length - 1}
                              aria-label="Move slot down"
                              className="p-1.5 text-[#B5AFA2] hover:text-[#F5F2EA] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            {draftVideos.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftVideos((prev) => prev.filter((item) => item.id !== slot.id))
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
                            className="px-3 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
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
                            className="px-3 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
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
                                  item.id === slot.id ? {...item, youtubeUrl: e.target.value} : item,
                                ),
                              )
                            }
                            placeholder="https://www.youtube.com/watch?v=..."
                            className="px-3 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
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
                            className="px-3 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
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
                          className="w-full px-3 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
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

          {/* PROFILE & SITE CONTENT TAB */}
          {activeTab === 'content' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-semibold text-[#F5F2EA]">
                    Profile &amp; Site Copy
                  </h1>
                  <p className="mt-1 text-sm text-[#B5AFA2]">
                    Edit your public name, profile picture, introduction, biography, and mission statement live.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleResetDefaults}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#B5AFA2] hover:text-[#F5F2EA] bg-[#121212] border border-white/10 rounded-lg cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset All to Defaults</span>
                </button>
              </div>

              {/* Name & Profile Picture Editor */}
              <div className="luxury-surface rounded-2xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                <div className="md:col-span-4">
                  <div className="aspect-[4/4] w-full max-w-[230px] mx-auto rounded-2xl overflow-hidden border border-[#D4AF37]/35 bg-[#080808]">
                    <ResilientImage
                      src={draftProfilePortrait}
                      alt={draftPublicName || SITE_INFO.publicName}
                      title={draftPublicName || SITE_INFO.publicName}
                      containerClassName="w-full h-full"
                      className="object-cover object-top"
                    />
                  </div>
                </div>

                <div className="md:col-span-8 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#D4AF37]">
                    <User className="w-4 h-4" />
                    <span>Public Identity</span>
                  </div>

                  <div>
                    <label htmlFor="portal-public-name" className="block text-xs font-medium text-[#D5CFC2] mb-1.5">
                      Display Name (shown in Header, Hero, Mission &amp; Footer)
                    </label>
                    <input
                      id="portal-public-name"
                      type="text"
                      maxLength={80}
                      value={draftPublicName}
                      onChange={(e) => setDraftPublicName(e.target.value)}
                      placeholder={SITE_INFO.publicName}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-[#D4AF37]/25 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                    />
                  </div>

                  <div>
                    <label htmlFor="portal-portrait-url" className="block text-xs font-medium text-[#D5CFC2] mb-1.5">
                      Profile Picture (upload a photo or paste an image URL)
                    </label>
                    <div className="flex flex-wrap items-center gap-2.5 mb-2.5">
                      <input
                        ref={portraitInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handlePortraitFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingPortrait}
                        onClick={() => portraitInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg gold-button cursor-pointer disabled:opacity-60"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingPortrait ? 'Uploading...' : 'Upload New Photo'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDraftProfilePortrait(SITE_INFO.images.profilePortrait);
                          setPortraitFeedback('Restored default photo — click Save & Publish to apply.');
                        }}
                        className="px-3.5 py-2 text-xs font-medium text-[#B5AFA2] hover:text-[#F5F2EA] bg-[#121212] border border-white/10 rounded-lg cursor-pointer"
                      >
                        Use Default Photo
                      </button>
                    </div>

                    <input
                      id="portal-portrait-url"
                      type="text"
                      value={draftProfilePortrait}
                      onChange={(e) => setDraftProfilePortrait(e.target.value)}
                      placeholder="https://... or /assets/..."
                      className="w-full px-3.5 py-2 text-xs font-mono bg-[#080808] border border-white/15 rounded-lg text-zinc-300 focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                    />
                    {portraitFeedback && (
                      <p className="mt-2 text-xs text-[#D4AF37]">{portraitFeedback}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="luxury-surface rounded-2xl p-6 sm:p-8 space-y-5">
                <div>
                  <label htmlFor="portal-hero-intro" className="block text-xs font-medium text-[#D5CFC2] mb-1.5">
                    Home Hero Introduction
                  </label>
                  <textarea
                    id="portal-hero-intro"
                    rows={3}
                    value={draftHeroIntro}
                    onChange={(e) => setDraftHeroIntro(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-[#D4AF37]/25 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                  />
                </div>

                <div>
                  <label htmlFor="portal-about" className="block text-xs font-medium text-[#D5CFC2] mb-1.5">
                    About Me Paragraphs (separate paragraphs with a blank line)
                  </label>
                  <textarea
                    id="portal-about"
                    rows={7}
                    value={draftAbout}
                    onChange={(e) => setDraftAbout(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-[#D4AF37]/25 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                  />
                </div>

                <div>
                  <label htmlFor="portal-mission" className="block text-xs font-medium text-[#D5CFC2] mb-1.5">
                    Mission Statement
                  </label>
                  <textarea
                    id="portal-mission"
                    rows={3}
                    value={draftMission}
                    onChange={(e) => setDraftMission(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080808] border border-[#D4AF37]/25 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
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
                    <span>{saving ? 'Saving...' : 'Save & Publish Profile & Copy'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* INQUIRIES INBOX TAB */}
          {activeTab === 'inquiries' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-semibold text-[#F5F2EA]">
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
                    className="w-full pl-9 pr-3 py-2 text-xs bg-[#121212] border border-[#D4AF37]/25 rounded-lg text-[#F5F2EA] placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                  />
                </div>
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
                        item.read ? 'opacity-80' : 'border-[#D4AF37]/45'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="font-display text-xl font-semibold text-[#F5F2EA]">
                            {item.subject}
                          </span>
                          {!item.read && (
                            <span className="text-xs font-medium text-[#D4AF37]">· Unread</span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-xs text-[#B5AFA2] font-mono tabular-nums">
                          <span>{new Date(item.createdAt).toLocaleString()}</span>
                          <button
                            type="button"
                            onClick={() => handleToggleRead(item)}
                            className="inline-flex items-center gap-1 text-[#D4AF37] hover:underline cursor-pointer font-sans"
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

                      <div className="text-xs text-[#D4AF37]">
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
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D4AF37] hover:underline"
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

          {/* SECURITY & SEO TAB */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-3xl font-semibold text-[#F5F2EA]">
                  Quick Access, Security &amp; SEO
                </h1>
                <p className="mt-1 text-sm text-[#B5AFA2]">
                  Customize your Admin Portal quick-access shortcut, manage passcode security, and verify deployment indexing assets.
                </p>
              </div>

              {/* Quick Access Shortcut Customizer */}
              <div className="luxury-surface rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Keyboard className="w-5 h-5 text-[#D4AF37]" />
                    <div>
                      <h2 className="font-display text-xl font-semibold text-[#F5F2EA]">
                        Quick Access Shortcut
                      </h2>
                      <p className="text-xs text-[#B5AFA2]">
                        Choose the key combination that opens or exits your Admin Portal from anywhere on the site.
                      </p>
                    </div>
                  </div>
                  <div className="font-mono text-xs px-3 py-1.5 rounded-lg bg-[#080808] border border-[#D4AF37]/40 text-[#D4AF37]">
                    Active: {formatAdminShortcut(currentSite.adminShortcut)}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  {/* Press-to-record box */}
                  <div className="md:col-span-5 space-y-1.5">
                    <span className="block text-xs text-[#D5CFC2]">Record From Keyboard</span>
                    <button
                      type="button"
                      data-shortcut-recorder="true"
                      onClick={() => {
                        setRecordingShortcut(true);
                        setShortcutFeedback('Press your key combination now (e.g. Ctrl + Shift + K)...');
                      }}
                      onBlur={() => setRecordingShortcut(false)}
                      onKeyDown={handleShortcutRecorderKeyDown}
                      className={`w-full px-4 py-2.5 text-xs font-mono rounded-lg border text-left transition-colors cursor-pointer ${
                        recordingShortcut
                          ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#F5F2EA] ring-2 ring-[#D4AF37]/50'
                          : 'bg-[#080808] border-white/15 hover:border-[#D4AF37]/60 text-zinc-300'
                      }`}
                    >
                      {recordingShortcut
                        ? 'Listening... press Ctrl/Alt + Key (Esc to cancel)'
                        : `Click here & press keys (${formatAdminShortcut(draftShortcut)})`}
                    </button>
                  </div>

                  {/* Manual Modifier Toggles */}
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
                                ? 'bg-[#D4AF37] text-[#080808] border-[#D4AF37] font-semibold'
                                : 'bg-[#080808] text-zinc-400 border-white/15 hover:border-white/30'
                            }`}
                          >
                            {mod.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Single Key Input */}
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
                      className="w-full px-3 py-2 text-sm font-mono uppercase text-center bg-[#080808] border border-white/15 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                    />
                  </div>
                </div>

                {shortcutFeedback && (
                  <p className="text-xs text-[#D4AF37]">{shortcutFeedback}</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                  <span className="font-mono text-xs text-zinc-400">
                    New shortcut preview:{' '}
                    <span className="text-[#F5F2EA] font-semibold">
                      {formatAdminShortcut(draftShortcut)}
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSaveShortcut(DEFAULT_ADMIN_SHORTCUT)}
                      disabled={saving}
                      className="px-3.5 py-2 text-xs font-medium text-[#B5AFA2] hover:text-[#F5F2EA] bg-[#121212] border border-white/10 rounded-lg cursor-pointer"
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
                  <h2 className="font-display text-xl font-semibold text-[#F5F2EA]">
                    Portal Passcode
                  </h2>
                  {envConfigured ? (
                    <p className="text-sm text-[#B5AFA2]">
                      Passcode is currently managed by the <span className="font-mono text-[#F5F2EA]">ADMIN_PASSCODE</span> environment secret.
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
                          className="w-full px-3 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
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
                          className="w-full px-3 py-2 text-sm bg-[#080808] border border-white/15 rounded-lg text-[#F5F2EA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                        />
                      </div>
                      {passChangeMsg && (
                        <p className="text-xs text-[#D4AF37]">{passChangeMsg}</p>
                      )}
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
                  <h2 className="font-display text-xl font-semibold text-[#F5F2EA]">
                    SEO &amp; Delivery Checklist
                  </h2>
                  <ul className="space-y-2.5 text-sm text-[#D5CFC2]">
                    <li className="flex items-center justify-between">
                      <span>Canonical Domain</span>
                      <span className="font-mono text-xs text-[#D4AF37]">hfzfarhangdr.vercel.app</span>
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Outbound Mail Service</span>
                      <span className="font-mono text-xs text-[#D4AF37]">
                        {emailConfigured ? 'Configured' : 'Set RESEND_API_KEY'}
                      </span>
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Sitemap XML</span>
                      <a
                        href="/sitemap.xml"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-[#D4AF37] hover:underline"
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
                        className="inline-flex items-center gap-1 text-xs text-[#D4AF37] hover:underline"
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
