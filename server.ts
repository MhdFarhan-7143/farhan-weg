import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {fileURLToPath} from 'url';

const currentModulePath =
  typeof import.meta !== 'undefined' && typeof import.meta.url === 'string'
    ? path.resolve(fileURLToPath(import.meta.url))
    : '';
const serverDir = currentModulePath ? path.dirname(currentModulePath) : process.cwd();
const PORT = 3000;
const IS_VERCEL = Boolean(process.env.VERCEL);
const DEFAULT_RECIPIENT_EMAILS = ['farhanart282@gmail.com', 'farhanworkonly282@gmail.com'];

const DATA_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'farhan-portal-data')
  : path.resolve(serverDir, '.data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const AUTH_FILE = resolveDataFile('admin-auth.json');
const SITE_FILE = resolveDataFile('site-data.json');
const INQUIRIES_FILE = resolveDataFile('inquiries.json');

function resolveDataFile(fileName: string): string {
  const resolved = path.resolve(DATA_DIR, fileName);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid data file path');
  }
  return resolved;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, {recursive: true});
  }
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath: string, data: unknown): void {
  ensureDataDir();
  const tempPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, filePath);
}

// Rate limit buckets (per IP)
const contactRateBuckets = new Map<string, {count: number; resetAt: number}>();
const authRateBuckets = new Map<string, {count: number; resetAt: number}>();
const translateRateBuckets = new Map<string, {count: number; resetAt: number}>();

function isRateLimited(
  buckets: Map<string, {count: number; resetAt: number}>,
  ip: string,
  maxRequests: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const existing = buckets.get(ip);
  if (!existing || now > existing.resetAt) {
    buckets.set(ip, {count: 1, resetAt: now + windowMs});
    return false;
  }
  if (existing.count >= maxRequests) {
    return true;
  }
  existing.count += 1;
  return false;
}

// Stateless HMAC-SHA256 admin session tokens (works across both Node server & Vercel serverless)
const SESSION_TTL_MS = 4 * 60 * 60 * 1000;
const runtimeSessionSecret = crypto.randomBytes(32).toString('hex');
const revokedTokenIds = new Set<string>();

function getSessionSigningKey(): string {
  const explicit = process.env.ADMIN_SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return crypto.createHmac('sha256', 'farhan-session-key-v1').update(envPass).digest('hex');
  }
  const storedAuth = readJsonFile<StoredAuthRecord | null>(AUTH_FILE, null);
  if (storedAuth?.hash) {
    return crypto.createHmac('sha256', 'farhan-session-key-v1').update(storedAuth.hash).digest('hex');
  }
  return runtimeSessionSecret;
}

function createSessionToken(): string {
  const payload = {
    exp: Date.now() + SESSION_TTL_MS,
    jti: crypto.randomBytes(16).toString('hex'),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifyBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(payloadB64)
    .digest('base64url');

  const actualBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      exp?: number;
      jti?: string;
    };
    if (typeof parsed.exp !== 'number' || typeof parsed.jti !== 'string') return null;
    if (Date.now() > parsed.exp) return null;
    if (revokedTokenIds.has(parsed.jti)) return null;
    return parsed.jti;
  } catch {
    return null;
  }
}

interface StoredAuthRecord {
  salt: string;
  hash: string;
  createdAt: string;
}

function hashPasscode(passcode: string, salt?: string): {salt: string; hash: string} {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, usedSalt, 64).toString('hex');
  return {salt: usedSalt, hash: derived};
}

function verifyEnvPasscode(input: string, envPasscode: string): boolean {
  const inputDigest = crypto.createHash('sha256').update(input).digest();
  const envDigest = crypto.createHash('sha256').update(envPasscode).digest();
  return crypto.timingSafeEqual(inputDigest, envDigest);
}

function verifyStoredPasscode(input: string, record: StoredAuthRecord): boolean {
  const {hash} = hashPasscode(input, record.salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(record.hash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

function sanitizeHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid URL
  }
  return '';
}

function sanitizeMediaUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    (trimmed.startsWith('/assets/') ||
      trimmed.startsWith('/api/uploads/') ||
      trimmed.startsWith('/src/assets/')) &&
    !trimmed.includes('..')
  ) {
    return trimmed.slice(0, 320);
  }
  return sanitizeHttpUrl(trimmed);
}

const PORTRAIT_MIME_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
};

function detectImageExtension(buf: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buf.length < 12) return null;
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'png';
  }
  // JPEG signature: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  // WebP signature: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

const VALID_CATEGORIES = new Set([
  "Qur'anic Excerpts",
  'Hadith Excerpts',
  'Islamic Reminders',
  'YouTube Shorts',
]);

const VALID_THEMES = new Set([
  'gold-obsidian',
  'silver-black',
  'emerald-obsidian',
  'bronze-obsidian',
]);

const VALID_LINK_ICONS = new Set([
  'globe',
  'youtube',
  'instagram',
  'send',
  'message',
  'book',
  'share',
  'link',
]);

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

interface StoredSiteLock {
  enabled: boolean;
  title: string;
  message: string;
  passcodeHash?: string;
  passcodeSalt?: string;
}

interface StoredCustomLink {
  id: string;
  title: string;
  subtitle: string;
  handle: string;
  url: string;
  description: string;
  actionLabel: string;
  icon: string;
  enabled: boolean;
}

interface StoredSiteFeatures {
  startupIntro: boolean;
  languageGate: boolean;
  mouseEffects: boolean;
  showAbout: boolean;
  showMission: boolean;
  showVideos: boolean;
  showContact: boolean;
  showSocial: boolean;
}

interface StoredSiteOverrides {
  videoSlots?: Array<{
    id: string;
    slotLabel: string;
    category: string;
    title: string;
    youtubeUrl: string;
    customThumbnail?: string;
    description: string;
  }>;
  heroIntro?: string;
  heroSubtitle?: string;
  locationText?: string;
  publicEmail?: string;
  missionStatement?: string;
  aboutParagraphs?: string[];
  publicName?: string;
  profilePortrait?: string;
  aboutArtImage?: string;
  missionQuranImage?: string;
  youtubeUrl?: string;
  youtubeHandle?: string;
  instagramUrl?: string;
  instagramHandle?: string;
  customLinks?: StoredCustomLink[];
  themeId?: string;
  siteLock?: StoredSiteLock;
  features?: StoredSiteFeatures;
  adminShortcut?: {
    ctrl: boolean;
    shift: boolean;
    alt: boolean;
    key: string;
  };
}

function toPublicSiteData(stored: StoredSiteOverrides) {
  const {siteLock, ...rest} = stored;
  return {
    ...rest,
    siteLock: siteLock
      ? {
          enabled: Boolean(siteLock.enabled),
          title: siteLock.title,
          message: siteLock.message,
          hasPasscode: Boolean(siteLock.passcodeHash && siteLock.passcodeSalt),
        }
      : undefined,
  };
}

function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): void {
  const token = verifyBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({error: 'Admin authentication required.'});
    return;
  }
  next();
}

export async function createApp(options: {attachFrontend?: boolean} = {attachFrontend: true}) {
  const app = express();
  app.set('trust proxy', true);

  // Handle pre-parsed serverless bodies (e.g. Vercel Node adapters) before express.json()
  app.use((req, _res, next) => {
    const reqWithFlag = req as express.Request & {_body?: boolean};
    if (req.body !== undefined && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      reqWithFlag._body = true;
    } else if (typeof req.body === 'string' && req.body.trim().startsWith('{')) {
      try {
        req.body = JSON.parse(req.body);
        reqWithFlag._body = true;
      } catch {
        // Leave for express.json to handle/reject
      }
    }
    next();
  });

  // Upload portrait photo (Admin only, mounted before global 64kb JSON parser)
  app.post(
    '/api/admin/upload-portrait',
    express.json({limit: '6mb'}),
    requireAdmin,
    (req, res) => {
      const body = req.body as Record<string, unknown> | undefined;
      const dataUrl = typeof body?.dataUrl === 'string' ? body.dataUrl.trim() : '';
      const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({error: 'Please upload a valid PNG, JPEG, or WebP image.'});
        return;
      }

      const buf = Buffer.from(match[2], 'base64');
      if (buf.length === 0 || buf.length > 4 * 1024 * 1024) {
        res.status(400).json({error: 'Image file must be under 4 MB.'});
        return;
      }

      const detectedExt = detectImageExtension(buf);
      if (!detectedExt) {
        res.status(400).json({error: 'Unrecognized image file header. Use PNG, JPEG, or WebP.'});
        return;
      }

      if (!fs.existsSync(UPLOADS_DIR)) {
        fs.mkdirSync(UPLOADS_DIR, {recursive: true});
      }

      const fileName = `portrait-${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${detectedExt}`;
      const targetPath = path.resolve(UPLOADS_DIR, fileName);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({error: 'Invalid upload destination.'});
        return;
      }

      const tempPath = `${targetPath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      fs.writeFileSync(tempPath, buf);
      fs.renameSync(tempPath, targetPath);

      res.json({url: `/api/uploads/${fileName}`});
    },
  );

  app.use(express.json({limit: '64kb'}));

  // Public site overrides (sanitized so private lock passcode hashes are never exposed)
  app.get('/api/site-data', (_req, res) => {
    const stored = readJsonFile<StoredSiteOverrides>(SITE_FILE, {});
    res.json(toPublicSiteData(stored));
  });

  // Verify visitor unlock passcode when Website Lock is enabled with a passcode
  app.post('/api/site-unlock', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(authRateBuckets, clientIp, 15, 10 * 60 * 1000)) {
      res.status(429).json({ok: false, error: 'Too many attempts. Please wait a few minutes.'});
      return;
    }

    const stored = readJsonFile<StoredSiteOverrides>(SITE_FILE, {});
    const lock = stored.siteLock;
    if (!lock?.enabled || !lock.passcodeHash || !lock.passcodeSalt) {
      res.status(400).json({ok: false, error: 'Visitor passcode unlock is not enabled.'});
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const passcode = typeof body?.passcode === 'string' ? body.passcode : '';
    if (!passcode) {
      res.status(400).json({ok: false, error: 'Please enter the access passcode.'});
      return;
    }

    const valid = verifyStoredPasscode(passcode, {
      salt: lock.passcodeSalt,
      hash: lock.passcodeHash,
      createdAt: '',
    });
    if (!valid) {
      res.status(401).json({ok: false, error: 'Incorrect access passcode.'});
      return;
    }

    res.json({ok: true});
  });

  // Serve uploaded portrait images with strict filename & directory confinement
  app.get('/api/uploads/:filename', (req, res) => {
    const filename = String(req.params.filename || '');
    const match = filename.match(/^portrait-\d+-[a-f0-9]{16}\.(png|jpg|webp)$/);
    if (!match) {
      res.status(404).end();
      return;
    }
    const ext = match[1];
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', PORTRAIT_MIME_TYPES[ext] || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved);
  });

  // On-demand world language translation (rate-limited & disk-cached)
  app.post('/api/translate', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(translateRateBuckets, clientIp, 20, 10 * 60 * 1000)) {
      res.status(429).json({ok: false, error: 'Too many translation requests. Please wait a moment.'});
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const rawLang = typeof body?.targetLang === 'string' ? body.targetLang.trim() : '';
    if (!/^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(rawLang) || rawLang === 'en') {
      res.status(400).json({ok: false, error: 'Invalid target language code.'});
      return;
    }

    const cacheDir = path.resolve(DATA_DIR, 'i18n-cache');
    const cacheFile = path.resolve(cacheDir, `${rawLang}.json`);
    if (!cacheFile.startsWith(cacheDir + path.sep)) {
      res.status(400).json({ok: false, error: 'Invalid cache path.'});
      return;
    }

    const rawStrings = body?.strings;
    if (!rawStrings || typeof rawStrings !== 'object' || Array.isArray(rawStrings)) {
      res.status(400).json({ok: false, error: 'Translation strings map required.'});
      return;
    }

    const entries = Object.entries(rawStrings as Record<string, unknown>)
      .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
      .slice(0, 220)
      .map(([k, v]) => [k, v.slice(0, 700)] as [string, string]);

    const cached = readJsonFile<Record<string, string> | null>(cacheFile, null);
    if (cached && entries.length > 0 && entries.every(([k]) => typeof cached[k] === 'string')) {
      res.json({ok: true, cached: true, translated: cached});
      return;
    }

    const protectTokens = (text: string): string =>
      text
        .replace(/farhanart282@gmail\.com/gi, '[EMAIL0]')
        .replace(/@depthsofislam/gi, '[YT0]')
        .replace(/@farha_n_7143/gi, '[IG0]');

    const restoreTokens = (text: string): string =>
      text
        .replace(/\[EMAIL0\]/gi, 'farhanart282@gmail.com')
        .replace(/\[YT0\]/gi, '@depthsofislam')
        .replace(/\[IG0\]/gi, '@farha_n_7143');

    const translated: Record<string, string> = {};
    let successes = 0;
    const concurrency = 6;

    const translateSingle = async (key: string, text: string) => {
      // Preserve short numeric indices or handles unchanged
      if (/^\d{2}\.?$/.test(text.trim()) || text.trim() === 'YouTube' || text.trim() === 'Instagram') {
        translated[key] = text;
        successes += 1;
        return;
      }

      try {
        const masked = protectTokens(text);
        const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(masked)}&langpair=en|${encodeURIComponent(rawLang)}`;
        const response = await fetch(url, {signal: AbortSignal.timeout(7000)});
        if (!response.ok) return;
        const payload = (await response.json()) as {
          responseStatus?: number;
          responseData?: {translatedText?: string};
        };
        const output = payload?.responseData?.translatedText;
        if (payload?.responseStatus === 200 && typeof output === 'string' && output.trim()) {
          translated[key] = restoreTokens(output.trim());
          successes += 1;
        }
      } catch {
        // Skip failed entry; threshold checked below
      }
    };

    for (let i = 0; i < entries.length; i += concurrency) {
      const batch = entries.slice(i, i + concurrency);
      await Promise.all(batch.map(([k, v]) => translateSingle(k, v)));
    }

    if (successes < Math.floor(entries.length * 0.6)) {
      res.status(502).json({
        ok: false,
        error: 'Live translation service is temporarily unreachable. Please try one of the 14 built-in languages.',
      });
      return;
    }

    if (!fs.existsSync(cacheDir)) {
      fs.mkdirSync(cacheDir, {recursive: true});
    }
    writeJsonFile(cacheFile, translated);
    res.json({ok: true, cached: false, translated});
  });

  // Admin auth & environment capability status (never leaks secret values)
  app.get('/api/admin/status', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim() || '';
    const storedAuth = readJsonFile<StoredAuthRecord | null>(AUTH_FILE, null);
    const authenticated = Boolean(verifyBearerToken(req.headers.authorization));
    const emailConfigured = Boolean(
      process.env.RESEND_API_KEY?.trim() || process.env.FORMSPREE_ENDPOINT?.trim(),
    );

    res.json({
      envConfigured: Boolean(envPasscode),
      needsSetup: !envPasscode && !storedAuth,
      authenticated,
      emailConfigured,
      vercelEphemeral: IS_VERCEL && !envPasscode,
    });
  });

  // First-run admin passcode setup (locked once claimed or if ADMIN_PASSCODE is set)
  app.post('/api/admin/bootstrap', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(authRateBuckets, clientIp, 10, 10 * 60 * 1000)) {
      res.status(429).json({error: 'Too many attempts. Please wait a few minutes.'});
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim() || '';
    const existing = readJsonFile<StoredAuthRecord | null>(AUTH_FILE, null);
    if (envPasscode || existing) {
      res.status(403).json({error: 'Admin passcode is already configured.'});
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const passcode = typeof body?.passcode === 'string' ? body.passcode : '';
    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({error: 'Passcode must be between 6 and 128 characters.'});
      return;
    }

    const {salt, hash} = hashPasscode(passcode);
    writeJsonFile(AUTH_FILE, {
      salt,
      hash,
      createdAt: new Date().toISOString(),
    });

    const token = createSessionToken();
    res.json({token});
  });

  // Admin sign-in
  app.post('/api/admin/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(authRateBuckets, clientIp, 10, 10 * 60 * 1000)) {
      res.status(429).json({error: 'Too many sign-in attempts. Please wait a few minutes.'});
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const passcode = typeof body?.passcode === 'string' ? body.passcode : '';
    if (!passcode) {
      res.status(400).json({error: 'Passcode is required.'});
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim() || '';
    if (envPasscode) {
      if (!verifyEnvPasscode(passcode, envPasscode)) {
        res.status(401).json({error: 'Incorrect admin passcode.'});
        return;
      }
      res.json({token: createSessionToken()});
      return;
    }

    const storedAuth = readJsonFile<StoredAuthRecord | null>(AUTH_FILE, null);
    if (!storedAuth) {
      res.status(409).json({error: 'Admin passcode has not been set up yet.'});
      return;
    }

    if (!verifyStoredPasscode(passcode, storedAuth)) {
      res.status(401).json({error: 'Incorrect admin passcode.'});
      return;
    }

    res.json({token: createSessionToken()});
  });

  // Change local passcode (only when ADMIN_PASSCODE env var is not set)
  app.post('/api/admin/change-passcode', requireAdmin, (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim() || '';
    if (envPasscode) {
      res.status(403).json({
        error: 'Passcode is managed by the ADMIN_PASSCODE environment secret.',
      });
      return;
    }

    const storedAuth = readJsonFile<StoredAuthRecord | null>(AUTH_FILE, null);
    if (!storedAuth) {
      res.status(409).json({error: 'No stored passcode found.'});
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const currentPasscode = typeof body?.currentPasscode === 'string' ? body.currentPasscode : '';
    const newPasscode = typeof body?.newPasscode === 'string' ? body.newPasscode : '';

    if (!verifyStoredPasscode(currentPasscode, storedAuth)) {
      res.status(401).json({error: 'Current passcode is incorrect.'});
      return;
    }
    if (newPasscode.length < 6 || newPasscode.length > 128) {
      res.status(400).json({error: 'New passcode must be 6–128 characters.'});
      return;
    }

    const {salt, hash} = hashPasscode(newPasscode);
    writeJsonFile(AUTH_FILE, {
      salt,
      hash,
      createdAt: new Date().toISOString(),
    });
    res.json({ok: true});
  });

  app.post('/api/admin/logout', (req, res) => {
    const tokenId = verifyBearerToken(req.headers.authorization);
    if (tokenId) {
      revokedTokenIds.add(tokenId);
    }
    res.json({ok: true});
  });

  // Save site videos & copy (Admin only)
  app.put('/api/admin/site-data', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    const current = readJsonFile<StoredSiteOverrides>(SITE_FILE, {});
    const updated: StoredSiteOverrides = {...current};

    if (Array.isArray(body?.videoSlots)) {
      const sanitizedSlots = body.videoSlots.slice(0, 24).map((raw, idx) => {
        const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        const category =
          typeof item.category === 'string' && VALID_CATEGORIES.has(item.category)
            ? item.category
            : "Qur'anic Excerpts";
        return {
          id:
            typeof item.id === 'string' && item.id.trim()
              ? item.id.trim().slice(0, 64)
              : `slot-${idx + 1}`,
          slotLabel:
            typeof item.slotLabel === 'string' && item.slotLabel.trim()
              ? item.slotLabel.trim().slice(0, 80)
              : `Slot ${String(idx + 1).padStart(2, '0')} · ${category}`,
          category,
          title: typeof item.title === 'string' ? item.title.trim().slice(0, 140) : '',
          youtubeUrl: sanitizeHttpUrl(item.youtubeUrl),
          customThumbnail: sanitizeHttpUrl(item.customThumbnail),
          description:
            typeof item.description === 'string' ? item.description.trim().slice(0, 320) : '',
        };
      });
      updated.videoSlots = sanitizedSlots;
    }

    if (typeof body?.heroIntro === 'string') {
      updated.heroIntro = body.heroIntro.trim().slice(0, 600);
    }
    if (typeof body?.heroSubtitle === 'string') {
      updated.heroSubtitle = body.heroSubtitle.trim().slice(0, 140);
    }
    if (typeof body?.locationText === 'string') {
      updated.locationText = body.locationText.trim().slice(0, 140);
    }
    if (typeof body?.publicEmail === 'string') {
      const cleanedEmail = body.publicEmail.trim().slice(0, 254);
      if (cleanedEmail && !isValidEmail(cleanedEmail)) {
        res.status(400).json({error: 'Please enter a valid public contact email address.'});
        return;
      }
      updated.publicEmail = cleanedEmail;
    }
    if (typeof body?.missionStatement === 'string') {
      updated.missionStatement = body.missionStatement.trim().slice(0, 600);
    }
    if (Array.isArray(body?.aboutParagraphs)) {
      updated.aboutParagraphs = body.aboutParagraphs
        .filter((p): p is string => typeof p === 'string' && Boolean(p.trim()))
        .slice(0, 5)
        .map((p) => p.trim().slice(0, 800));
    }
    if (typeof body?.publicName === 'string') {
      const cleanedName = body.publicName.trim().replace(/\s+/g, ' ').slice(0, 80);
      if (cleanedName.length >= 2) {
        updated.publicName = cleanedName;
      }
    }
    if (typeof body?.profilePortrait === 'string') {
      const safePortrait = sanitizeMediaUrl(body.profilePortrait);
      if (!safePortrait) {
        res.status(400).json({error: 'Please provide a valid profile photo URL or upload an image.'});
        return;
      }
      updated.profilePortrait = safePortrait;
    }
    if (typeof body?.aboutArtImage === 'string') {
      const safeAboutArt = sanitizeMediaUrl(body.aboutArtImage);
      if (!safeAboutArt) {
        res.status(400).json({error: 'Please provide a valid About Artwork photo URL or upload an image.'});
        return;
      }
      updated.aboutArtImage = safeAboutArt;
    }
    if (typeof body?.missionQuranImage === 'string') {
      const safeMissionImg = sanitizeMediaUrl(body.missionQuranImage);
      if (!safeMissionImg) {
        res.status(400).json({error: 'Please provide a valid Mission photo URL or upload an image.'});
        return;
      }
      updated.missionQuranImage = safeMissionImg;
    }
    if (typeof body?.youtubeUrl === 'string') {
      const safeYt = sanitizeHttpUrl(body.youtubeUrl);
      if (body.youtubeUrl.trim() && !safeYt) {
        res.status(400).json({error: 'Please enter a valid YouTube URL (https://...).'});
        return;
      }
      if (safeYt) updated.youtubeUrl = safeYt;
    }
    if (typeof body?.youtubeHandle === 'string') {
      updated.youtubeHandle = body.youtubeHandle.trim().slice(0, 80);
    }
    if (typeof body?.instagramUrl === 'string') {
      const safeIg = sanitizeHttpUrl(body.instagramUrl);
      if (body.instagramUrl.trim() && !safeIg) {
        res.status(400).json({error: 'Please enter a valid Instagram URL (https://...).'});
        return;
      }
      if (safeIg) updated.instagramUrl = safeIg;
    }
    if (typeof body?.instagramHandle === 'string') {
      updated.instagramHandle = body.instagramHandle.trim().slice(0, 80);
    }
    if (Array.isArray(body?.customLinks)) {
      const sanitizedLinks: StoredCustomLink[] = [];
      for (let i = 0; i < Math.min(body.customLinks.length, 16); i++) {
        const raw = body.customLinks[i];
        const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        const safeUrl = sanitizeHttpUrl(obj.url);
        if (!safeUrl) {
          res.status(400).json({
            error: `Custom link #${i + 1} needs a valid https:// or http:// URL.`,
          });
          return;
        }
        const rawIcon = typeof obj.icon === 'string' ? obj.icon.trim() : 'globe';
        sanitizedLinks.push({
          id:
            typeof obj.id === 'string' && obj.id.trim()
              ? obj.id.trim().slice(0, 64)
              : `link-${Date.now()}-${i}`,
          title:
            typeof obj.title === 'string' && obj.title.trim()
              ? obj.title.trim().slice(0, 80)
              : 'Custom Link',
          subtitle:
            typeof obj.subtitle === 'string' ? obj.subtitle.trim().slice(0, 60) : 'Official Link',
          handle: typeof obj.handle === 'string' ? obj.handle.trim().slice(0, 80) : '',
          url: safeUrl,
          description:
            typeof obj.description === 'string' ? obj.description.trim().slice(0, 260) : '',
          actionLabel:
            typeof obj.actionLabel === 'string' && obj.actionLabel.trim()
              ? obj.actionLabel.trim().slice(0, 48)
              : 'Visit Link',
          icon: VALID_LINK_ICONS.has(rawIcon) ? rawIcon : 'globe',
          enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
        });
      }
      updated.customLinks = sanitizedLinks;
    }
    if (typeof body?.themeId === 'string') {
      if (!VALID_THEMES.has(body.themeId)) {
        res.status(400).json({error: 'Unknown website color theme selected.'});
        return;
      }
      updated.themeId = body.themeId;
    }
    if (body?.features && typeof body.features === 'object' && !Array.isArray(body.features)) {
      const f = body.features as Record<string, unknown>;
      updated.features = {
        startupIntro: typeof f.startupIntro === 'boolean' ? f.startupIntro : true,
        languageGate: typeof f.languageGate === 'boolean' ? f.languageGate : true,
        mouseEffects: typeof f.mouseEffects === 'boolean' ? f.mouseEffects : true,
        showAbout: typeof f.showAbout === 'boolean' ? f.showAbout : true,
        showMission: typeof f.showMission === 'boolean' ? f.showMission : true,
        showVideos: typeof f.showVideos === 'boolean' ? f.showVideos : true,
        showContact: typeof f.showContact === 'boolean' ? f.showContact : true,
        showSocial: typeof f.showSocial === 'boolean' ? f.showSocial : true,
      };
    }
    if (body?.siteLock && typeof body.siteLock === 'object' && !Array.isArray(body.siteLock)) {
      const lockObj = body.siteLock as Record<string, unknown>;
      const prevLock = current.siteLock;
      const nextLock: StoredSiteLock = {
        enabled: Boolean(lockObj.enabled),
        title:
          typeof lockObj.title === 'string' && lockObj.title.trim()
            ? lockObj.title.trim().slice(0, 140)
            : 'Website Temporarily Locked',
        message:
          typeof lockObj.message === 'string' && lockObj.message.trim()
            ? lockObj.message.trim().slice(0, 600)
            : "Assalamu Alaikum. This website is currently paused for updates and will reopen soon, Insha'Allah.",
      };
      const newVisitorPass =
        typeof body.siteLockPasscode === 'string' ? body.siteLockPasscode : '';
      if (newVisitorPass.length > 0) {
        if (newVisitorPass.length < 4 || newVisitorPass.length > 128) {
          res.status(400).json({error: 'Visitor unlock passcode must be 4–128 characters.'});
          return;
        }
        const {salt, hash} = hashPasscode(newVisitorPass);
        nextLock.passcodeSalt = salt;
        nextLock.passcodeHash = hash;
      } else if (!body.clearSiteLockPasscode && prevLock?.passcodeHash && prevLock?.passcodeSalt) {
        nextLock.passcodeSalt = prevLock.passcodeSalt;
        nextLock.passcodeHash = prevLock.passcodeHash;
      }
      updated.siteLock = nextLock;
    }
    if (body?.adminShortcut && typeof body.adminShortcut === 'object' && !Array.isArray(body.adminShortcut)) {
      const sc = body.adminShortcut as Record<string, unknown>;
      const ctrl = Boolean(sc.ctrl);
      const shift = Boolean(sc.shift);
      const alt = Boolean(sc.alt);
      const rawKey = typeof sc.key === 'string' ? sc.key.trim().toUpperCase() : '';
      if (!/^[A-Z0-9]$/.test(rawKey) || (!ctrl && !alt)) {
        res.status(400).json({
          error: 'Quick access shortcut must include Ctrl or Alt plus a single letter or number key (A–Z, 0–9).',
        });
        return;
      }
      updated.adminShortcut = {ctrl, shift, alt, key: rawKey};
    }

    writeJsonFile(SITE_FILE, updated);
    res.json(toPublicSiteData(updated));
  });

  // Reset overrides (Admin only)
  app.delete('/api/admin/site-data', requireAdmin, (_req, res) => {
    if (fs.existsSync(SITE_FILE)) {
      fs.unlinkSync(SITE_FILE);
    }
    res.json({ok: true});
  });

  // Read submitted contact inquiries (Admin only)
  app.get('/api/admin/inquiries', requireAdmin, (_req, res) => {
    const inquiries = readJsonFile<InquiryRecord[]>(INQUIRIES_FILE, []);
    res.json({inquiries});
  });

  // Mark inquiry read/unread (Admin only)
  app.patch('/api/admin/inquiries/:id', requireAdmin, (req, res) => {
    const targetId = String(req.params.id || '');
    const body = req.body as Record<string, unknown> | undefined;
    const readFlag = Boolean(body?.read);
    const inquiries = readJsonFile<InquiryRecord[]>(INQUIRIES_FILE, []);
    const next = inquiries.map((item) =>
      item.id === targetId ? {...item, read: readFlag} : item,
    );
    writeJsonFile(INQUIRIES_FILE, next);
    res.json({inquiries: next});
  });

  app.delete('/api/admin/inquiries/:id', requireAdmin, (req, res) => {
    const targetId = String(req.params.id || '');
    const inquiries = readJsonFile<InquiryRecord[]>(INQUIRIES_FILE, []);
    const next = inquiries.filter((item) => item.id !== targetId);
    writeJsonFile(INQUIRIES_FILE, next);
    res.json({inquiries: next});
  });

  // Contact form submission
  app.post('/api/contact', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(contactRateBuckets, clientIp, 5, 10 * 60 * 1000)) {
      res.status(429).json({
        delivered: false,
        error: 'Too many requests. Please wait a few minutes before sending another message.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
    const message = typeof body?.message === 'string' ? body.message.trim() : '';

    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({delivered: false, error: 'Please enter your full name (2–100 characters).'});
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({delivered: false, error: 'Please enter a valid email address.'});
      return;
    }
    if (subject.length < 2 || subject.length > 150) {
      res.status(400).json({delivered: false, error: 'Please enter a subject (2–150 characters).'});
      return;
    }
    if (message.length < 10 || message.length > 3000) {
      res.status(400).json({delivered: false, error: 'Please write a message between 10 and 3000 characters.'});
      return;
    }

    const resendKey = process.env.RESEND_API_KEY?.trim();
    const formspreeUrl = process.env.FORMSPREE_ENDPOINT?.trim();
    const configuredRecipients = (process.env.CONTACT_RECIPIENT_EMAIL || '')
      .split(',')
      .map((item) => item.trim())
      .filter((item) => isValidEmail(item));
    const storedSite = readJsonFile<StoredSiteOverrides>(SITE_FILE, {});
    const customEmail =
      typeof storedSite.publicEmail === 'string' && isValidEmail(storedSite.publicEmail)
        ? storedSite.publicEmail
        : '';
    const recipientEmails =
      configuredRecipients.length > 0
        ? configuredRecipients
        : customEmail
          ? [customEmail]
          : DEFAULT_RECIPIENT_EMAILS;
    let emailDelivered = false;

    if (resendKey) {
      try {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'Portfolio Contact <onboarding@resend.dev>',
            to: recipientEmails,
            reply_to: email,
            subject: `[Website Inquiry] ${subject}`,
            text: `From: ${fullName} <${email}>\nSubject: ${subject}\n\n${message}`,
            html: `<p><strong>From:</strong> ${escapeHtml(fullName)} (${escapeHtml(email)})</p><p><strong>Subject:</strong> ${escapeHtml(subject)}</p><hr/><p>${escapeHtml(message).replace(/\n/g, '<br/>')}</p>`,
          }),
        });
        emailDelivered = response.ok;
      } catch {
        emailDelivered = false;
      }
    } else if (formspreeUrl) {
      try {
        const parsed = new URL(formspreeUrl);
        if (parsed.protocol === 'https:' && parsed.hostname === 'formspree.io') {
          const response = await fetch(parsed.toString(), {
            method: 'POST',
            headers: {'Content-Type': 'application/json', Accept: 'application/json'},
            body: JSON.stringify({name: fullName, email, subject, message}),
          });
          emailDelivered = response.ok;
        }
      } catch {
        emailDelivered = false;
      }
    }

    // Save inquiry securely to server-side Admin inbox
    const inquiries = readJsonFile<InquiryRecord[]>(INQUIRIES_FILE, []);
    inquiries.unshift({
      id: crypto.randomUUID(),
      fullName,
      email,
      subject,
      message,
      createdAt: new Date().toISOString(),
      emailDelivered,
      read: false,
    });
    writeJsonFile(INQUIRIES_FILE, inquiries.slice(0, 100));

    if (emailDelivered) {
      res.json({delivered: true, savedToAdmin: true, configured: true});
      return;
    }

    const configured = Boolean(resendKey || formspreeUrl);
    if (!configured) {
      res.status(200).json({
        delivered: false,
        savedToAdmin: true,
        configured: false,
        error:
          'Saved to the Admin Portal inbox, though direct outbound email delivery is not configured yet. You can also send directly via your email app below.',
      });
      return;
    }

    res.status(502).json({
      delivered: false,
      savedToAdmin: true,
      configured: true,
      error: 'Saved to Admin Portal inbox, but outbound email service returned an error. You may also send via your email app below.',
    });
  });

  // Ensure unknown /api/* routes and server errors always return JSON instead of HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({error: 'API route not found.'});
  });

  app.use(
    (
      err: Error & {status?: number; statusCode?: number; type?: string},
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      if (res.headersSent) return;
      const status =
        err.type === 'entity.too.large'
          ? 413
          : err.type === 'entity.parse.failed'
            ? 400
            : err.status || err.statusCode || 500;
      const message =
        err.type === 'entity.too.large'
          ? 'Uploaded payload is too large.'
          : err.type === 'entity.parse.failed'
            ? 'Invalid JSON request body.'
            : 'Internal server error.';
      res.status(status).json({error: message});
    },
  );

  if (options.attachFrontend !== false && !IS_VERCEL) {
    if (process.env.NODE_ENV !== 'production') {
      const vitePkg = 'vite';
      const {createServer: createViteServer} = (await import(
        /* @vite-ignore */ vitePkg
      )) as typeof import('vite');
      const vite = await createViteServer({
        server: {middlewareMode: true},
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(serverDir, 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        const indexFile = path.join(distDir, 'index.html');
        if (fs.existsSync(indexFile)) {
          res.sendFile(indexFile);
        } else {
          res.status(404).send('Build output not found.');
        }
      });
    }
  }

  return app;
}

async function startServer() {
  const app = await createApp({attachFrontend: true});
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

const isDirectEntry =
  !IS_VERCEL &&
  Boolean(process.argv[1]) &&
  Boolean(currentModulePath) &&
  path.resolve(process.argv[1]) === currentModulePath;

if (isDirectEntry) {
  startServer();
}
