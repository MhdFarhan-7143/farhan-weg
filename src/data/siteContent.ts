export type VideoCategory =
  | 'All'
  | "Qur'anic Excerpts"
  | 'Hadith Excerpts'
  | 'Islamic Reminders'
  | 'YouTube Shorts';

export interface VideoSlot {
  id: string;
  slotLabel: string;
  category: Exclude<VideoCategory, 'All'>;
  title: string;
  youtubeUrl: string;
  customThumbnail?: string;
  description: string;
}

export const SITE_INFO = {
  publicName: 'Hafiz Muhamed Farhan',
  handle: 'HfzFarhanGDR',
  websiteUrl: 'https://hfzfarhangdr.vercel.app',
  heroHeading: "Assalamu Alaikum, I'm Hafiz Muhamed Farhan",
  heroSubtitle: 'Islamic Content Creator | Hafiz | Creative Artist',
  location: 'Gudalur, The Nilgiris, Tamil Nadu, India',
  heroIntro:
    "Welcome to my personal space. Having memorised the Holy Qur'an at GIFT Islamic Academy, Gudalur, and currently learning at Islamic Da'wa Academy, Akode, I share heartfelt reflections, authentic reminders, Arabic calligraphy, and creative artwork.",
  aboutHeading: 'A Little About Me',
  aboutParagraphs: [
    "My name is Hafiz Muhamed Farhan, and I hail from the serene hills of Gudalur in The Nilgiris, Tamil Nadu, India. By the grace of Allah, I memorised the entire Holy Qur'an at GIFT Islamic Academy, Gudalur—a foundational journey that continues to shape my character, perspective, and daily rhythm.",
    "Currently, I am continuing my Islamic studies at Islamic Da'wa Academy, Akode, deepening my connection to the Qur'an and authentic Hadith while preparing meaningful lessons to share with people.",
    'Alongside my studies and Islamic content creation, I have a deep appreciation for Arabic calligraphy, drawing, and creative visual expression. I enjoy bringing traditional artistic forms and thoughtful digital storytelling together.',
  ],
  education: {
    memorisedAt: 'GIFT Islamic Academy, Gudalur',
    studyingAt: "Islamic Da'wa Academy, Akode",
  },
  missionHeading: 'My Mission',
  missionStatement:
    "To share the messages and lessons I have learned from the Qur'an and authentic Hadith with people, inspiring hearts and encouraging everyone to follow the guidance of Islam.",
  email: 'farhanart282@gmail.com',
  youtubeUrl: 'https://www.youtube.com/@depthsofislam',
  youtubeHandle: '@depthsofislam',
  instagramUrl: 'https://www.instagram.com/farha_n_7143/',
  instagramHandle: '@farha_n_7143',
  images: {
    profilePortrait: '/assets/aistudio/image_cc584880.png',
    aboutArt: '/src/assets/images/hfz_work_calligraphy_1795795539759.jpg',
    missionQuran: '/src/assets/images/mission_quran_atmosphere_1795796531213.jpg',
    videoStudio: '/src/assets/images/hfz_work_youtube_studio_1795795540160.jpg',
  },
};

/**
 * Easy-to-edit Video Slots:
 * Paste any real YouTube link (e.g. https://www.youtube.com/watch?v=VIDEO_ID or Shorts link),
 * set its real title and optional customThumbnail, and it will render and play automatically.
 */
export const DEFAULT_VIDEO_SLOTS: VideoSlot[] = [
  {
    id: 'slot-quran-excerpts',
    slotLabel: "Slot 01 · Qur'anic Excerpts",
    category: "Qur'anic Excerpts",
    title: '',
    youtubeUrl: '',
    description:
      "Ready for your Qur'anic excerpt or recitation video link from @depthsofislam.",
  },
  {
    id: 'slot-hadith-excerpts',
    slotLabel: 'Slot 02 · Hadith Excerpts',
    category: 'Hadith Excerpts',
    title: '',
    youtubeUrl: '',
    description:
      'Ready for your authentic Hadith reflection video link from @depthsofislam.',
  },
  {
    id: 'slot-islamic-reminders',
    slotLabel: 'Slot 03 · Islamic Reminders',
    category: 'Islamic Reminders',
    title: '',
    youtubeUrl: '',
    description:
      'Ready for your Islamic reminder video link from @depthsofislam.',
  },
  {
    id: 'slot-youtube-shorts',
    slotLabel: 'Slot 04 · YouTube Shorts',
    category: 'YouTube Shorts',
    title: '',
    youtubeUrl: '',
    description:
      'Ready for your short-form vertical reflection link from @depthsofislam.',
  },
];

export function extractYouTubeId(url: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
    /^([A-Za-z0-9_-]{11})$/,
  ];
  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function getYouTubeThumbnail(url: string, customThumbnail?: string): string | null {
  if (customThumbnail && customThumbnail.trim()) {
    const safeThumb = safeExternalUrl(customThumbnail.trim());
    if (safeThumb) return safeThumb;
  }
  const id = extractYouTubeId(url);
  if (!id) return null;
  return `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
}

export function safeExternalUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return null;
}

export function buildGmailComposeUrl(options: {
  to: string;
  subject?: string;
  body?: string;
}): string {
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: options.to,
  });
  if (options.subject) params.set('su', options.subject);
  if (options.body) params.set('body', options.body);
  return `https://mail.google.com/mail/?${params.toString()}`;
}

export interface AdminShortcutConfig {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  key: string;
}

export const DEFAULT_ADMIN_SHORTCUT: AdminShortcutConfig = {
  ctrl: true,
  shift: true,
  alt: false,
  key: 'F',
};

export function normalizeAdminShortcut(raw: unknown): AdminShortcutConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_ADMIN_SHORTCUT;
  const obj = raw as Record<string, unknown>;
  const ctrl = typeof obj.ctrl === 'boolean' ? obj.ctrl : DEFAULT_ADMIN_SHORTCUT.ctrl;
  const shift = typeof obj.shift === 'boolean' ? obj.shift : DEFAULT_ADMIN_SHORTCUT.shift;
  const alt = typeof obj.alt === 'boolean' ? obj.alt : DEFAULT_ADMIN_SHORTCUT.alt;
  const rawKey = typeof obj.key === 'string' ? obj.key.trim().toUpperCase() : '';
  const validKey = /^[A-Z0-9]$/.test(rawKey) ? rawKey : DEFAULT_ADMIN_SHORTCUT.key;

  // Require at least Ctrl or Alt so regular typing never triggers the portal
  if (!ctrl && !alt) {
    return {
      ctrl: true,
      shift,
      alt: false,
      key: validKey,
    };
  }

  return {ctrl, shift, alt, key: validKey};
}

export function formatAdminShortcut(shortcut?: AdminShortcutConfig): string {
  const cfg = normalizeAdminShortcut(shortcut);
  const parts: string[] = [];
  if (cfg.ctrl) parts.push('Ctrl');
  if (cfg.shift) parts.push('Shift');
  if (cfg.alt) parts.push('Alt');
  parts.push(cfg.key);
  return parts.join(' + ');
}

export function matchesAdminShortcut(
  e: KeyboardEvent,
  shortcut?: AdminShortcutConfig,
): boolean {
  const cfg = normalizeAdminShortcut(shortcut);
  const hasCtrlOrMeta = e.ctrlKey || e.metaKey;
  if (hasCtrlOrMeta !== cfg.ctrl) return false;
  if (e.shiftKey !== cfg.shift) return false;
  if (e.altKey !== cfg.alt) return false;

  const targetUpper = cfg.key.toUpperCase();
  const keyMatch = e.key.toUpperCase() === targetUpper;
  const codeMatch =
    e.code === `Key${targetUpper}` || e.code === `Digit${targetUpper}`;
  return keyMatch || codeMatch;
}

export function splitParticleNameLines(name: string): string[] {
  const cleaned = name.trim().replace(/\s+/g, ' ');
  if (!cleaned) return ['HAFIZ MUHAMED', 'FARHAN'];
  const words = cleaned.split(' ');
  if (words.length <= 1) return [cleaned.toUpperCase()];
  if (words.length === 2) return [words[0].toUpperCase(), words[1].toUpperCase()];
  const splitIdx = Math.ceil(words.length / 2);
  return [
    words.slice(0, splitIdx).join(' ').toUpperCase(),
    words.slice(splitIdx).join(' ').toUpperCase(),
  ];
}

export function sanitizeMediaUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    (trimmed.startsWith('/assets/') || trimmed.startsWith('/api/uploads/')) &&
    !trimmed.includes('..')
  ) {
    return trimmed;
  }
  return safeExternalUrl(trimmed) || '';
}
