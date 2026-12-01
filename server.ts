import { execFile } from 'child_process';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { promisify } from 'util';
import { createServer as createViteServer } from 'vite';

const execFileAsync = promisify(execFile);
import {
  ALL_ADMIN_PERMISSIONS,
  hashPassword,
  isSubscriptionActive,
  loadDb,
  PLAN_CATALOG,
  pruneStaleStreams,
  sanitizeStaff,
  sanitizeUser,
  saveDb,
  StoredStaffUser,
  StoredUser,
  verifyPassword,
} from './src/server/store';
import type { PaymentMethod, PlanId, StaffRole, TitleItem } from './src/types';

function getFirebaseConfig(): { projectId: string; databaseId: string; apiKey: string } {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
        apiKey?: string;
      };
      return {
        projectId: cfg.projectId || '',
        databaseId: cfg.firestoreDatabaseId || '(default)',
        apiKey: cfg.apiKey || '',
      };
    }
  } catch {
    // ignore
  }
  return { projectId: '', databaseId: '(default)', apiKey: '' };
}

function getFirebaseApiKey(): string {
  return getFirebaseConfig().apiKey;
}

function decodeFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue ?? '');
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('timestampValue' in v) return String(v.timestampValue ?? '');
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    const arr = (v.arrayValue as { values?: unknown[] })?.values;
    return Array.isArray(arr) ? arr.map(decodeFirestoreValue) : [];
  }
  if ('mapValue' in v) {
    const fields = (v.mapValue as { fields?: Record<string, unknown> })?.fields || {};
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(fv);
    }
    return out;
  }
  return undefined;
}

async function hydrateTitlesFromFirestoreRest(): Promise<void> {
  const { projectId, databaseId, apiKey } = getFirebaseConfig();
  if (!projectId) return;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents:runQuery${apiKey ? `?key=${encodeURIComponent(apiKey)}` : ''}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'titles' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'status' },
              op: 'EQUAL',
              value: { stringValue: 'published' },
            },
          },
        },
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (!resp.ok) return;
    const rows = (await resp.json()) as Array<{ document?: { name?: string; fields?: Record<string, unknown> } }>;
    if (!Array.isArray(rows) || rows.length === 0) return;

    const db = loadDb();
    const deletedSet = new Set(db.deletedTitleIds || []);
    let changed = false;

    for (const row of rows) {
      const fields = row?.document?.fields;
      if (!fields) continue;
      const decoded: Record<string, unknown> = {};
      for (const [k, fv] of Object.entries(fields)) {
        decoded[k] = decodeFirestoreValue(fv);
      }
      const docId = row.document?.name?.split('/').pop();
      const id = String(decoded.id || docId || '').trim();
      if (!id || !decoded.title || deletedSet.has(id)) continue;

      const remoteTitle: TitleItem = {
        id,
        title: String(decoded.title || 'Untitled'),
        titleFr: String(decoded.titleFr || decoded.title || 'Sans titre'),
        type: decoded.type === 'series' ? 'series' : 'movie',
        vjName: String(decoded.vjName || 'VJ Junior'),
        year: Number(decoded.year) || 2026,
        duration: String(decoded.duration || '1h 55m'),
        ageRating: String(decoded.ageRating || '16+'),
        tags: Array.isArray(decoded.tags) ? decoded.tags.map(String) : ['Action'],
        cast: Array.isArray(decoded.cast) ? decoded.cast.map(String) : ['StreamFlix Cast'],
        language: String(decoded.language || 'French / English (VJ Translated)'),
        subtitles: Array.isArray(decoded.subtitles) ? decoded.subtitles.map(String) : ['English', 'Français'],
        synopsis: String(decoded.synopsis || 'Curated StreamFlix cinema release.'),
        synopsisFr: String(decoded.synopsisFr || decoded.synopsis || 'Sortie cinéma sur StreamFlix.'),
        posterUrl: String(decoded.posterUrl || '/src/assets/images/poster_crime_shadow_1795980292484.jpg'),
        backdropUrl: String(decoded.backdropUrl || decoded.posterUrl || '/src/assets/images/hero_showcase_banner_1795980291676.jpg'),
        videoUrl: String(decoded.videoUrl || ''),
        isFree: Boolean(decoded.isFree),
        isFeatured: Boolean(decoded.isFeatured),
        status: (decoded.status || 'published') as TitleItem['status'],
        seasons: Array.isArray(decoded.seasons) ? (decoded.seasons as TitleItem['seasons']) : undefined,
        views: Number(decoded.views) || 0,
        sizeMb: Number(decoded.sizeMb) || 750,
        createdAt: String(decoded.createdAt || new Date().toISOString()),
        updatedAt: String(decoded.updatedAt || decoded.createdAt || new Date().toISOString()),
      };

      const existingIdx = db.titles.findIndex((t) => t.id === id);
      if (existingIdx === -1) {
        db.titles.unshift(remoteTitle);
        changed = true;
      } else {
        const localTime = new Date(db.titles[existingIdx].updatedAt || db.titles[existingIdx].createdAt || 0).getTime();
        const remoteTime = new Date(remoteTitle.updatedAt || remoteTitle.createdAt || 0).getTime();
        if (remoteTime > localTime) {
          db.titles[existingIdx] = remoteTitle;
          changed = true;
        }
      }
    }
    if (changed) saveDb(db);
  } catch {
    // Non-fatal if Firestore REST is unreachable
  }
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ uid: string; email: string; emailVerified: boolean; name: string } | null> {
  const apiKey = getFirebaseApiKey();
  if (!apiKey || !idToken || typeof idToken !== 'string') return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; displayName?: string }>;
    };
    const u = data.users?.[0];
    if (!u?.email || !u.localId) return null;
    return {
      uid: u.localId,
      email: u.email.trim().toLowerCase(),
      emailVerified: Boolean(u.emailVerified),
      name: u.displayName || u.email.split('@')[0],
    };
  } catch {
    return null;
  }
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const raw = Array.isArray(fwd) ? fwd[0] : typeof fwd === 'string' ? fwd.split(',')[0] : req.ip || '127.0.0.1';
  const parts = raw.trim().split('.');
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.***.${parts[3]}`;
  }
  return raw.trim().slice(0, 32);
}

function isEmailAuthorizedAdmin(db: ReturnType<typeof loadDb>, email: string): StoredStaffUser | null {
  const normalized = email.trim().toLowerCase();
  const match = db.staffUsers.find((s) => s.active && s.email.toLowerCase() === normalized);
  if (match) return match;
  if (normalized === 'biiroasadi804@gmail.com') {
    return (
      db.staffUsers.find((s) => s.fullAccess && s.active) || {
        id: 'staff-owner',
        name: 'Biiro Asadi',
        email: normalized,
        username: 'biiroasadi',
        role: 'Owner',
        fullAccess: true,
        active: true,
        twoFactorEnabled: true,
        permissions: [...ALL_ADMIN_PERMISSIONS],
        passwordHash: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    );
  }
  return null;
}

function findUserByIdentifier(db: ReturnType<typeof loadDb>, rawIdentifier: string): StoredUser | undefined {
  const cleanLower = rawIdentifier.trim().toLowerCase();
  if (!cleanLower) return undefined;
  return db.users.find(
    (u) =>
      u.email.toLowerCase() === cleanLower ||
      (u.username && u.username.toLowerCase() === cleanLower)
  );
}

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const SECRET_FILE = path.join(DATA_DIR, '.session-secret');

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(SECRET_FILE)) {
      const existing = fs.readFileSync(SECRET_FILE, 'utf-8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = getSessionSecret();
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const UPLOAD_STAGING_DIR = path.resolve(DATA_DIR, 'upload-staging');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOAD_STAGING_DIR)) {
  fs.mkdirSync(UPLOAD_STAGING_DIR, { recursive: true });
}

const ALLOWED_IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.bmp', '.ico'];
const ALLOWED_VIDEO_EXTS = ['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v', '.3gp', '.ogv', '.ts', '.mpeg', '.mpg'];
const ALLOWED_UPLOAD_EXTS = [...ALLOWED_IMAGE_EXTS, ...ALLOWED_VIDEO_EXTS];

function decodeHeaderFilename(rawHeader: unknown): string {
  const raw = String(rawHeader || 'upload.bin');
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function getSafeUploadExt(rawFilename: string): string {
  const cleanBase = path.basename(rawFilename);
  return path.extname(cleanBase).toLowerCase().replace(/[^.a-z0-9]/g, '');
}

async function normalizeUploadedVideo(
  resolvedPath: string,
  ext: string
): Promise<{ fileName: string; sizeMb: number; convertedToMp4: boolean }> {
  const origName = path.basename(resolvedPath);
  const origSize = fs.statSync(resolvedPath).size;
  const toMb = (bytes: number) => Math.max(1, Math.round(bytes / (1024 * 1024)));

  if (!ALLOWED_VIDEO_EXTS.includes(ext)) {
    return { fileName: origName, sizeMb: toMb(origSize), convertedToMp4: false };
  }

  let vcodec = '';
  let acodec = '';
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      ['-v', 'quiet', '-print_format', 'json', '-show_streams', resolvedPath],
      { timeout: 15000 }
    );
    const info = JSON.parse(stdout) as { streams?: Array<{ codec_type?: string; codec_name?: string }> };
    const vStream = info.streams?.find((s) => s.codec_type === 'video');
    const aStream = info.streams?.find((s) => s.codec_type === 'audio');
    vcodec = vStream?.codec_name || '';
    acodec = aStream?.codec_name || '';
  } catch {
    return { fileName: origName, sizeMb: toMb(origSize), convertedToMp4: false };
  }

  const baseNoExt = origName.replace(/\.[^.]+$/, '');
  const targetMp4Name = `${baseNoExt}.mp4`;
  const targetMp4Path = path.resolve(UPLOADS_DIR, `${baseNoExt}.web.mp4`);
  const finalMp4Path = path.resolve(UPLOADS_DIR, targetMp4Name);

  const isWebReadyAudio = !acodec || acodec === 'aac' || acodec === 'mp3';
  const isFastCopyCandidate = vcodec === 'h264' && isWebReadyAudio;

  // Large MP4s already encoded with H.264 + AAC/MP3 can stream immediately via Range requests
  if (ext === '.mp4' && isFastCopyCandidate && origSize > 100 * 1024 * 1024) {
    return { fileName: origName, sizeMb: toMb(origSize), convertedToMp4: false };
  }

  // Large non-H.264 movies (> 150 MB) convert asynchronously in background so upload response never times out
  if (vcodec && vcodec !== 'h264' && origSize > 150 * 1024 * 1024) {
    execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-i',
        resolvedPath,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '23',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-movflags',
        '+faststart',
        targetMp4Path,
      ],
      { timeout: 1800000 }
    )
      .then(() => {
        if (fs.existsSync(targetMp4Path) && fs.statSync(targetMp4Path).size > 0) {
          fs.renameSync(targetMp4Path, finalMp4Path);
          if (fs.existsSync(resolvedPath)) fs.unlinkSync(resolvedPath);
          const db = loadDb();
          const oldUrl = `/uploads/${origName}`;
          const newUrl = `/uploads/${targetMp4Name}`;
          let updated = false;
          for (const t of db.titles) {
            if (t.videoUrl === oldUrl) {
              t.videoUrl = newUrl;
              t.sizeMb = toMb(fs.statSync(finalMp4Path).size);
              updated = true;
            }
          }
          if (updated) saveDb(db);
        }
      })
      .catch(() => {
        if (fs.existsSync(targetMp4Path)) {
          try {
            fs.unlinkSync(targetMp4Path);
          } catch {
            // ignore
          }
        }
      });
    return { fileName: origName, sizeMb: toMb(origSize), convertedToMp4: false };
  }

  try {
    if (isFastCopyCandidate) {
      await execFileAsync(
        'ffmpeg',
        ['-y', '-i', resolvedPath, '-c', 'copy', '-movflags', '+faststart', targetMp4Path],
        { timeout: 120000 }
      );
    } else if (vcodec === 'h264') {
      await execFileAsync(
        'ffmpeg',
        ['-y', '-i', resolvedPath, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', targetMp4Path],
        { timeout: 180000 }
      );
    } else {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-i',
          resolvedPath,
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '23',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          '-movflags',
          '+faststart',
          targetMp4Path,
        ],
        { timeout: 300000 }
      );
    }

    if (fs.existsSync(targetMp4Path) && fs.statSync(targetMp4Path).size > 0) {
      if (fs.existsSync(resolvedPath)) fs.unlinkSync(resolvedPath);
      fs.renameSync(targetMp4Path, finalMp4Path);
      const newSize = fs.statSync(finalMp4Path).size;
      return {
        fileName: targetMp4Name,
        sizeMb: toMb(newSize),
        convertedToMp4: ext !== '.mp4' || !isFastCopyCandidate,
      };
    }
  } catch {
    if (fs.existsSync(targetMp4Path)) {
      try {
        fs.unlinkSync(targetMp4Path);
      } catch {
        // ignore cleanup error
      }
    }
  }

  return { fileName: origName, sizeMb: toMb(origSize), convertedToMp4: false };
}

function resolveDownloadSource(
  title: TitleItem,
  seasonNumber?: number
): { kind: 'local'; filePath: string; filename: string } | { kind: 'external'; url: string; filename: string } | null {
  const safeTitle = title.title.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '') || 'StreamFlix_Video';
  const seasonObj =
    seasonNumber && title.seasons
      ? title.seasons.find((s) => s.seasonNumber === Number(seasonNumber))
      : title.seasons?.[0];
  const candidateUrl = (title.videoUrl || seasonObj?.episodes?.[0]?.videoUrl || '').trim();
  if (!candidateUrl) return null;

  if (candidateUrl.startsWith('/uploads/')) {
    const safeName = path.basename(candidateUrl);
    const resolved = path.resolve(UPLOADS_DIR, safeName);
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      const ext = path.extname(safeName) || '.mp4';
      const suffix = seasonNumber ? `_Season_${seasonNumber}` : '';
      return { kind: 'local', filePath: resolved, filename: `${safeTitle}${suffix}${ext}` };
    }
    return null;
  }

  if (candidateUrl.startsWith('http://') || candidateUrl.startsWith('https://')) {
    const suffix = seasonNumber ? `_Season_${seasonNumber}` : '';
    return { kind: 'external', url: candidateUrl, filename: `${safeTitle}${suffix}.mp4` };
  }

  return null;
}

interface TokenPayload {
  sub: string;
  role: 'user' | 'admin';
  exp: number;
}

function signToken(payload: Omit<TokenPayload, 'exp'>, ttlMs = 7 * 24 * 60 * 60 * 1000): string {
  const full: TokenPayload = { ...payload, exp: Date.now() + ttlMs };
  const data = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string | undefined): TokenPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf-8')) as TokenPayload;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

interface AuthedRequest extends Request {
  auth?: TokenPayload;
}

function requireUser(req: AuthedRequest, res: Response, next: NextFunction) {
  const payload = verifyToken(extractBearer(req));
  if (!payload || payload.role !== 'user') {
    return res.status(401).json({ error: 'Authentication required' });
  }
  req.auth = payload;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const payload = verifyToken(extractBearer(req));
  if (!payload || payload.role !== 'admin') {
    return res.status(401).json({ error: 'Admin authentication required' });
  }
  req.auth = payload;
  next();
}

async function startServer() {
  await hydrateTitlesFromFirestoreRest();
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const VIDEO_MIME_MAP: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.mkv': 'video/x-matroska',
    '.avi': 'video/x-msvideo',
    '.3gp': 'video/3gpp',
    '.ogv': 'video/ogg',
    '.ts': 'video/mp2t',
    '.mpeg': 'video/mpeg',
    '.mpg': 'video/mpeg',
  };

  // Stream uploaded videos with 4 MB capped HTTP 206 byte ranges so large movies (>32 MB) play reliably through Cloud Run
  app.get('/uploads/:filename', (req, res, next) => {
    const safeName = path.basename(req.params.filename);
    const ext = path.extname(safeName).toLowerCase();
    if (!VIDEO_MIME_MAP[ext]) {
      return next();
    }
    const resolved = path.resolve(UPLOADS_DIR, safeName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      return res.status(404).send('Video file not found');
    }

    const stat = fs.statSync(resolved);
    const fileSize = stat.size;
    const mimeType = VIDEO_MIME_MAP[ext] || 'video/mp4';
    const MAX_CHUNK = 4 * 1024 * 1024; // 4 MB max per HTTP 206 response
    const range = req.headers.range;

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');

    if (range) {
      const parts = range.replace(/bytes=/i, '').trim().split('-');
      let start = parts[0] ? parseInt(parts[0], 10) : 0;
      let end = parts[1] ? parseInt(parts[1], 10) : NaN;

      if (!parts[0] && !Number.isNaN(end)) {
        // Suffix range bytes=-N
        start = Math.max(0, fileSize - end);
        end = fileSize - 1;
      }

      if (Number.isNaN(start) || start < 0 || start >= fileSize) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`);
        return res.end();
      }

      const maxEnd = Math.min(start + MAX_CHUNK - 1, fileSize - 1);
      end = Number.isNaN(end) ? maxEnd : Math.min(end, maxEnd);
      if (end < start) end = start;

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': mimeType,
      });
      const stream = fs.createReadStream(resolved, { start, end });
      stream.pipe(res);
      return;
    }

    // No Range header: cap large videos to first 4 MB 206 partial response so browser initiates Range streaming safely
    if (fileSize > 12 * 1024 * 1024) {
      const end = Math.min(MAX_CHUNK - 1, fileSize - 1);
      res.writeHead(206, {
        'Content-Range': `bytes 0-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end + 1,
        'Content-Type': mimeType,
      });
      fs.createReadStream(resolved, { start: 0, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': mimeType,
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(resolved).pipe(res);
  });

  // Serve uploaded posters & small files
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Public catalog + settings + active marketing banners
  app.get('/api/catalog', (_req, res) => {
    const db = loadDb();
    const published = db.titles.filter((t) => t.status === 'published');
    res.json({
      titles: published,
      settings: db.settings,
      banners: db.banners.filter((b) => b.active),
    });
  });

  // Unified Auth: Register (accepts Username OR Email + Password; auto-detects Admin setup from Admin Quick Link)
  app.post('/api/auth/register', (req, res) => {
    const { identifier, email, username, password, fullName, phone, language, fromAdminTab } = req.body || {};
    const rawIdentifier = String(identifier || email || username || '').trim();
    if (!rawIdentifier || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Username or email and password (min 6 characters) are required.' });
    }

    const isEmailInput = rawIdentifier.includes('@');
    if (isEmailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawIdentifier)) {
      return res.status(400).json({ error: 'Please enter a valid email address or username.' });
    }
    if (!isEmailInput && !/^[a-zA-Z0-9._-]{3,40}$/.test(rawIdentifier)) {
      return res.status(400).json({ error: 'Username must be 3-40 characters (letters, numbers, dot, underscore, hyphen).' });
    }

    const derivedUsername = (
      typeof username === 'string' && username.trim()
        ? username.trim()
        : isEmailInput
        ? rawIdentifier.split('@')[0]
        : rawIdentifier
    )
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');

    const normalizedEmail = isEmailInput
      ? rawIdentifier.toLowerCase()
      : typeof email === 'string' && email.includes('@')
      ? email.trim().toLowerCase()
      : `${derivedUsername}@streamflix.local`;

    const db = loadDb();
    if (
      db.users.some(
        (u) =>
          u.email.toLowerCase() === normalizedEmail ||
          (u.username && u.username.toLowerCase() === derivedUsername)
      )
    ) {
      return res.status(409).json({ error: 'An account with this username or email already exists.' });
    }

    const envPass = process.env.ADMIN_PASSWORD;
    const isOwnerIdentifier =
      normalizedEmail === 'biiroasadi804@gmail.com' ||
      derivedUsername === 'biiroasadi' ||
      derivedUsername === 'isaaczacson' ||
      normalizedEmail === 'isaac@streamflix.app';

    if (fromAdminTab && (db.adminCredentials || (envPass && envPass.trim()))) {
      return res.status(409).json({
        error: 'Primary admin account is already configured. Please Sign In or reset your password.',
      });
    }

    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      email: normalizedEmail,
      username: derivedUsername,
      fullName:
        typeof fullName === 'string' && fullName.trim()
          ? fullName.trim()
          : isEmailInput
          ? normalizedEmail.split('@')[0]
          : rawIdentifier,
      phone: typeof phone === 'string' ? phone.trim() : '',
      language: language === 'fr' ? 'fr' : 'en',
      privacyShowHistory: true,
      privacyMarketingConsent: true,
      passwordHash: hashPassword(password),
      watchlist: [],
      history: [],
      downloads: [],
      clearedNotificationIds: [],
      readNotificationIds: [],
      subscription: {
        planId: null,
        status: 'none',
        startedAt: null,
        expiresAt: null,
        autoRenew: false,
        paymentMethod: null,
        cycleMovieDownloadsUsed: 0,
        cycleSeasonDownloadsUsed: 0,
        downloadedMovieIds: [],
        downloadedSeasonKeys: [],
      },
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);

    let adminToken: string | null = null;
    let adminUsername: string | null = null;
    let adminStaff: ReturnType<typeof sanitizeStaff> | null = null;

    if ((Boolean(fromAdminTab) || isOwnerIdentifier) && !db.adminCredentials && (!envPass || !envPass.trim())) {
      const recoveryKey = `SF-REC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const ownerStaff =
        db.staffUsers.find(
          (s) => s.email.toLowerCase() === normalizedEmail || s.username.toLowerCase() === derivedUsername
        ) || db.staffUsers[0];
      const uname = derivedUsername || ownerStaff?.username || 'admin';
      db.adminCredentials = {
        username: uname,
        passwordHash: newUser.passwordHash,
        updatedAt: new Date().toISOString(),
      };
      db.adminRecoveryKeyHash = hashPassword(recoveryKey);
      if (ownerStaff) {
        ownerStaff.username = uname;
        if (isEmailInput) ownerStaff.email = normalizedEmail;
        if (typeof fullName === 'string' && fullName.trim()) ownerStaff.name = fullName.trim();
        ownerStaff.passwordHash = newUser.passwordHash;
        ownerStaff.fullAccess = true;
        ownerStaff.active = true;
        ownerStaff.updatedAt = new Date().toISOString();
      }
      adminToken = signToken({ sub: uname, role: 'admin' });
      adminUsername = uname;
      adminStaff = ownerStaff ? sanitizeStaff(ownerStaff) : null;
    }

    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: isEmailInput ? normalizedEmail : derivedUsername,
      action: adminToken ? 'Owner Admin registered & unlocked' : 'Customer registered',
      target: newUser.id,
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    const token = signToken({ sub: newUser.id, role: 'user' });
    res.status(201).json({
      token,
      user: sanitizeUser(newUser),
      saveAccountNotice: !adminToken,
      adminToken,
      adminUsername,
      adminStaff,
    });
  });

  // Unified Auth: Login (automatically detects Customer vs Admin Personnel by Username OR Email + password)
  app.post('/api/auth/login', (req, res) => {
    const rawIdentifier = req.body?.identifier ?? req.body?.email ?? req.body?.username;
    const { password } = req.body || {};
    if (typeof rawIdentifier !== 'string' || !rawIdentifier.trim() || typeof password !== 'string') {
      return res.status(400).json({ error: 'Username or email and password are required.' });
    }
    const cleanInput = rawIdentifier.trim();
    const cleanLower = cleanInput.toLowerCase();
    const db = loadDb();

    // 1. Check Admin Personnel credentials (env, primary adminCredentials, or active staffUsers)
    let matchedAdminUsername: string | null = null;
    let matchedStaff: StoredStaffUser | null = null;

    const envPass = process.env.ADMIN_PASSWORD;
    const envUser = process.env.ADMIN_USERNAME || 'admin';
    if (envPass && envPass.trim().length > 0 && cleanLower === envUser.toLowerCase() && password === envPass) {
      matchedAdminUsername = envUser;
      matchedStaff = db.staffUsers[0] || null;
    }

    const ownerPrimaryEmail = db.staffUsers[0]?.email?.toLowerCase() || 'biiroasadi804@gmail.com';
    if (
      !matchedAdminUsername &&
      db.adminCredentials &&
      (cleanLower === db.adminCredentials.username.toLowerCase() ||
        cleanLower === ownerPrimaryEmail ||
        cleanLower === 'biiroasadi804@gmail.com') &&
      verifyPassword(password, db.adminCredentials.passwordHash)
    ) {
      matchedAdminUsername = db.adminCredentials.username;
      matchedStaff =
        db.staffUsers.find((s) => s.username.toLowerCase() === db.adminCredentials!.username.toLowerCase()) ||
        db.staffUsers[0] ||
        null;
    }

    if (!matchedAdminUsername) {
      const staffMatch = db.staffUsers.find(
        (s) =>
          s.active &&
          (s.username.toLowerCase() === cleanLower || s.email.toLowerCase() === cleanLower) &&
          verifyPassword(password, s.passwordHash)
      );
      if (staffMatch) {
        matchedAdminUsername = staffMatch.username;
        matchedStaff = staffMatch;
      }
    }

    if (matchedAdminUsername) {
      const adminEmail = (matchedStaff?.email || (cleanLower.includes('@') ? cleanLower : 'biiroasadi804@gmail.com')).toLowerCase();
      let linkedUser =
        db.users.find(
          (u) =>
            u.email.toLowerCase() === adminEmail ||
            (u.username && u.username.toLowerCase() === matchedAdminUsername!.toLowerCase())
        ) || undefined;
      if (!linkedUser) {
        linkedUser = {
          id: `usr-${crypto.randomUUID().slice(0, 8)}`,
          email: adminEmail,
          username: matchedAdminUsername.toLowerCase(),
          fullName: matchedStaff?.name || matchedAdminUsername,
          phone: '',
          language: 'en',
          privacyShowHistory: true,
          privacyMarketingConsent: true,
          linkedDevices: [],
          passwordHash: hashPassword(password),
          watchlist: [],
          history: [],
          downloads: [],
          clearedNotificationIds: [],
          readNotificationIds: [],
          subscription: {
            planId: null,
            status: 'none',
            startedAt: null,
            expiresAt: null,
            autoRenew: false,
            paymentMethod: null,
            cycleMovieDownloadsUsed: 0,
            cycleSeasonDownloadsUsed: 0,
            downloadedMovieIds: [],
            downloadedSeasonKeys: [],
          },
          createdAt: new Date().toISOString(),
        };
        db.users.push(linkedUser);
      }

      const adminToken = signToken({ sub: matchedAdminUsername, role: 'admin' });
      const token = signToken({ sub: linkedUser.id, role: 'user' });
      db.auditLogs.unshift({
        id: `audit-${Date.now()}`,
        actor: matchedStaff?.name || matchedAdminUsername,
        action: 'Admin auto-detected on sign in',
        target: matchedStaff?.role || 'Owner',
        details: matchedStaff?.fullAccess ? 'Full-Access Personnel' : 'Admin Console',
        ipAddress: getClientIp(req),
        createdAt: new Date().toISOString(),
      });
      saveDb(db);
      return res.json({
        token,
        user: sanitizeUser(linkedUser),
        adminToken,
        adminUsername: matchedAdminUsername,
        adminStaff: matchedStaff ? sanitizeStaff(matchedStaff) : null,
      });
    }

    // 2. Check Customer accounts by username OR email
    const user = findUserByIdentifier(db, cleanInput);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid username/email or password.' });
    }
    const token = signToken({ sub: user.id, role: 'user' });
    res.json({
      token,
      user: sanitizeUser(user),
      adminToken: null,
      adminUsername: null,
      adminStaff: null,
    });
  });

  // Google Sign-In (verifies Firebase ID token on server via Identity Toolkit)
  app.post('/api/auth/google', async (req, res) => {
    const { idToken, language } = req.body || {};
    const verified = await verifyFirebaseIdToken(idToken);
    if (!verified || !verified.emailVerified) {
      return res.status(401).json({ error: 'Verified Google Sign-In required.' });
    }

    const db = loadDb();
    let user = db.users.find((u) => u.email.toLowerCase() === verified.email);
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      user = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        email: verified.email,
        fullName: verified.name || verified.email.split('@')[0],
        phone: '',
        language: language === 'fr' ? 'fr' : 'en',
        authProvider: 'google',
        privacyShowHistory: true,
        privacyMarketingConsent: true,
        linkedDevices: [],
        passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        watchlist: [],
        history: [],
        downloads: [],
        clearedNotificationIds: [],
        readNotificationIds: [],
        subscription: {
          planId: null,
          status: 'none',
          startedAt: null,
          expiresAt: null,
          autoRenew: false,
          paymentMethod: null,
          cycleMovieDownloadsUsed: 0,
          cycleSeasonDownloadsUsed: 0,
          downloadedMovieIds: [],
          downloadedSeasonKeys: [],
        },
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
    } else if (user.authProvider !== 'google') {
      user.authProvider = 'google';
    }

    const adminStaff = isEmailAuthorizedAdmin(db, verified.email);
    const adminToken = adminStaff ? signToken({ sub: adminStaff.username, role: 'admin' }) : null;

    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: verified.email,
      action: adminStaff ? 'Admin & Customer signed in via Google' : 'Signed in via Google',
      target: user.id,
      details: adminStaff ? `Role: ${adminStaff.role}` : 'Google OAuth',
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    const token = signToken({ sub: user.id, role: 'user' });
    res.json({
      token,
      user: sanitizeUser(user),
      isNewUser,
      adminToken,
      adminUsername: adminStaff?.username || null,
      adminStaff: adminStaff ? sanitizeStaff(adminStaff) : null,
    });
  });

  // Customer/Admin Password Reset Request (accepts username OR email; files support ticket & stores time-limited code)
  app.post('/api/auth/forgot-password', (req, res) => {
    const rawId = req.body?.identifier ?? req.body?.email ?? '';
    if (typeof rawId !== 'string' || rawId.trim().length < 3) {
      return res.status(400).json({ error: 'Registered username or email address is required.' });
    }
    const normalized = rawId.trim().toLowerCase();
    const db = loadDb();
    const user = findUserByIdentifier(db, normalized);
    const staff = db.staffUsers.find(
      (s) => s.email.toLowerCase() === normalized || s.username.toLowerCase() === normalized
    );
    if (!user && !staff) {
      return res.json({
        ok: true,
        hasPhoneOnFile: false,
        message: 'If this username or email is registered, reset instructions have been logged for verification.',
      });
    }

    const resetKey = user?.email.toLowerCase() || staff?.email.toLowerCase() || normalized;
    const code = String(crypto.randomInt(100000, 999999));
    db.passwordResets = db.passwordResets.filter((r) => !(r.email === resetKey && r.role === 'user'));
    db.passwordResets.push({
      email: resetKey,
      role: 'user',
      codeHash: hashPassword(code),
      expiresAt: Date.now() + 15 * 60 * 1000,
    });

    const ticketNum = `#${Math.floor(74830 + Math.random() * 900)}`;
    db.supportTickets.unshift({
      id: `tkt-${crypto.randomUUID().slice(0, 8)}`,
      ticketNumber: ticketNum,
      userId: user?.id || staff?.id || 'admin',
      customerName: user?.fullName || staff?.name || normalized,
      customerEmail: resetKey,
      subject: `Password Reset Request (Code: ${code})`,
      category: 'Password Reset',
      status: 'open',
      slaHoursLeft: 2,
      messages: [
        {
          id: `tm-${Date.now()}`,
          senderRole: 'customer',
          senderName: user?.fullName || staff?.name || normalized,
          text: `Requested password reset for ${normalized}. Support code generated.`,
          createdAt: new Date().toISOString(),
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    saveDb(db);

    res.json({
      ok: true,
      hasPhoneOnFile: Boolean(user?.phone && user.phone.trim().length >= 6),
      message: 'Verification ready: verify with Google Sign-In, enter your registered Mobile Money phone, or use your support reset code.',
    });
  });

  // Customer/Admin Password Reset via Registered Phone OR Support Reset Code (supports username or email)
  app.post('/api/auth/reset-password', (req, res) => {
    const rawId = req.body?.identifier ?? req.body?.email ?? '';
    const { verificationValue, newPassword } = req.body || {};
    if (typeof rawId !== 'string' || !rawId.trim() || typeof verificationValue !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({ error: 'Username or email, verification code or phone, and new password are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    const normalized = rawId.trim().toLowerCase();
    const db = loadDb();
    let user = findUserByIdentifier(db, normalized);
    const staffMatch = db.staffUsers.find(
      (s) => s.email.toLowerCase() === normalized || s.username.toLowerCase() === normalized
    );
    if (!user && !staffMatch) {
      return res.status(404).json({ error: 'Account not found for that username or email.' });
    }

    const resetKey = user?.email.toLowerCase() || staffMatch?.email.toLowerCase() || normalized;
    const cleanVal = verificationValue.trim();
    const cleanUserPhone = (user?.phone || '').replace(/\D/g, '');
    const cleanInputPhone = cleanVal.replace(/\D/g, '');
    const phoneMatches =
      cleanUserPhone.length >= 6 && cleanInputPhone.length >= 6 && cleanUserPhone.endsWith(cleanInputPhone.slice(-6));

    const resetEntry = db.passwordResets.find(
      (r) => r.email === resetKey && r.role === 'user' && r.expiresAt > Date.now()
    );
    const codeMatches = resetEntry ? verifyPassword(cleanVal, resetEntry.codeHash) : false;

    if (!phoneMatches && !codeMatches) {
      return res.status(401).json({
        error: 'Verification failed. Enter your registered phone number, support reset code, or use Google verification.',
      });
    }

    const newHash = hashPassword(newPassword);
    if (user) {
      user.passwordHash = newHash;
    } else if (staffMatch) {
      user = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        email: staffMatch.email.toLowerCase(),
        username: staffMatch.username.toLowerCase(),
        fullName: staffMatch.name,
        phone: '',
        language: 'en',
        privacyShowHistory: true,
        privacyMarketingConsent: true,
        linkedDevices: [],
        passwordHash: newHash,
        watchlist: [],
        history: [],
        downloads: [],
        clearedNotificationIds: [],
        readNotificationIds: [],
        subscription: {
          planId: null,
          status: 'none',
          startedAt: null,
          expiresAt: null,
          autoRenew: false,
          paymentMethod: null,
          cycleMovieDownloadsUsed: 0,
          cycleSeasonDownloadsUsed: 0,
          downloadedMovieIds: [],
          downloadedSeasonKeys: [],
        },
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
    }

    db.passwordResets = db.passwordResets.filter((r) => !(r.email === resetKey && r.role === 'user'));

    const matchedAdmin = staffMatch || isEmailAuthorizedAdmin(db, resetKey);
    let adminToken: string | null = null;
    if (matchedAdmin) {
      const dbStaff = db.staffUsers.find(
        (s) =>
          s.email.toLowerCase() === matchedAdmin.email.toLowerCase() ||
          s.username.toLowerCase() === matchedAdmin.username.toLowerCase()
      );
      if (dbStaff) {
        dbStaff.passwordHash = newHash;
        dbStaff.updatedAt = new Date().toISOString();
      }
      if (matchedAdmin.fullAccess && db.adminCredentials) {
        db.adminCredentials.passwordHash = newHash;
        db.adminCredentials.updatedAt = new Date().toISOString();
      }
      adminToken = signToken({ sub: matchedAdmin.username, role: 'admin' });
    }

    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: user!.email,
      action: 'Password reset completed',
      target: user!.id,
      details: codeMatches ? 'Verified via support code' : 'Verified via registered phone',
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    const token = signToken({ sub: user!.id, role: 'user' });
    res.json({
      ok: true,
      token,
      user: sanitizeUser(user!),
      adminToken,
      adminUsername: matchedAdmin?.username || null,
      adminStaff: matchedAdmin ? sanitizeStaff(matchedAdmin) : null,
    });
  });

  // Customer/Admin Password Reset via Verified Google Identity
  app.post('/api/auth/reset-password-google', async (req, res) => {
    const { idToken, email, identifier, newPassword } = req.body || {};
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    const verified = await verifyFirebaseIdToken(idToken);
    if (!verified || !verified.emailVerified) {
      return res.status(401).json({ error: 'Google email verification failed.' });
    }
    const db = loadDb();
    const rawLookup = String(identifier || email || '').trim().toLowerCase();
    let targetEmail = verified.email;
    if (rawLookup) {
      if (rawLookup.includes('@')) {
        targetEmail = rawLookup;
      } else {
        const uByName = db.users.find((u) => u.username && u.username.toLowerCase() === rawLookup);
        const sByName = db.staffUsers.find((s) => s.username.toLowerCase() === rawLookup);
        if (uByName && uByName.email && !uByName.email.endsWith('@streamflix.local')) {
          targetEmail = uByName.email.toLowerCase();
        } else if (sByName?.email) {
          targetEmail = sByName.email.toLowerCase();
        }
      }
    }
    if (verified.email !== targetEmail) {
      return res.status(403).json({ error: `Verified Google account (${verified.email}) must match ${targetEmail}.` });
    }
    const newHash = hashPassword(newPassword);
    let user = db.users.find((u) => u.email.toLowerCase() === targetEmail);
    const matchedAdmin = isEmailAuthorizedAdmin(db, targetEmail);

    if (!user && !matchedAdmin) {
      return res.status(404).json({ error: 'No StreamFlix account found for that Google email.' });
    }

    if (!user && matchedAdmin) {
      user = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        email: targetEmail,
        fullName: matchedAdmin.name || verified.name,
        phone: '',
        language: 'en',
        authProvider: 'google',
        privacyShowHistory: true,
        privacyMarketingConsent: true,
        linkedDevices: [],
        passwordHash: newHash,
        watchlist: [],
        history: [],
        downloads: [],
        clearedNotificationIds: [],
        readNotificationIds: [],
        subscription: {
          planId: null,
          status: 'none',
          startedAt: null,
          expiresAt: null,
          autoRenew: false,
          paymentMethod: null,
          cycleMovieDownloadsUsed: 0,
          cycleSeasonDownloadsUsed: 0,
          downloadedMovieIds: [],
          downloadedSeasonKeys: [],
        },
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
    } else if (user) {
      user.passwordHash = newHash;
    }

    let adminToken: string | null = null;
    if (matchedAdmin) {
      const dbStaff = db.staffUsers.find((s) => s.email.toLowerCase() === targetEmail);
      if (dbStaff) {
        dbStaff.passwordHash = newHash;
        dbStaff.updatedAt = new Date().toISOString();
      }
      if (matchedAdmin.fullAccess) {
        db.adminCredentials = {
          username: matchedAdmin.username,
          passwordHash: newHash,
          updatedAt: new Date().toISOString(),
        };
      }
      adminToken = signToken({ sub: matchedAdmin.username, role: 'admin' });
    }

    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: targetEmail,
      action: matchedAdmin ? 'Admin & user password reset via Google' : 'Customer password reset via Google',
      target: user!.id,
      details: 'Verified Firebase Google identity',
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    const token = signToken({ sub: user!.id, role: 'user' });
    res.json({
      ok: true,
      token,
      user: sanitizeUser(user!),
      adminToken,
      adminUsername: matchedAdmin?.username || null,
      adminStaff: matchedAdmin ? sanitizeStaff(matchedAdmin) : null,
    });
  });

  // Customer Auth: Current Profile & Activity
  app.get('/api/auth/me', requireUser, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.sub);
    if (!user) return res.status(404).json({ error: 'User not found' });
    // Refresh subscription expiry status if expired
    if (user.subscription.status === 'active' || user.subscription.status === 'cancelled') {
      if (!isSubscriptionActive(user.subscription)) {
        user.subscription.status = 'expired';
        saveDb(db);
      }
    }
    const activeStreams = pruneStaleStreams(db, user.id);
    res.json({
      user: sanitizeUser(user),
      watchlist: user.watchlist,
      history: user.history,
      downloads: user.downloads,
      activeStreams,
    });
  });

  app.patch('/api/account/profile', requireUser, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.sub);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const { fullName, phone, language, privacyShowHistory, privacyMarketingConsent } = req.body || {};
    if (typeof fullName === 'string' && fullName.trim()) user.fullName = fullName.trim();
    if (typeof phone === 'string') user.phone = phone.trim();
    if (language === 'en' || language === 'fr') user.language = language;
    if (typeof privacyShowHistory === 'boolean') user.privacyShowHistory = privacyShowHistory;
    if (typeof privacyMarketingConsent === 'boolean') user.privacyMarketingConsent = privacyMarketingConsent;
    saveDb(db);
    res.json({ user: sanitizeUser(user) });
  });

  // Watchlist & History
  app.post('/api/watchlist/toggle', requireUser, (req: AuthedRequest, res) => {
    const { titleId } = req.body || {};
    if (typeof titleId !== 'string') return res.status(400).json({ error: 'titleId required' });
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.sub);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const idx = user.watchlist.indexOf(titleId);
    if (idx >= 0) {
      user.watchlist.splice(idx, 1);
    } else {
      user.watchlist.unshift(titleId);
    }
    saveDb(db);
    res.json({ watchlist: user.watchlist });
  });

  app.post('/api/history/record', requireUser, (req: AuthedRequest, res) => {
    const { titleId, episodeId, seasonNumber, progressSeconds, durationSeconds } = req.body || {};
    if (typeof titleId !== 'string') return res.status(400).json({ error: 'titleId required' });
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.sub);
    if (!user) return res.status(404).json({ error: 'User not found' });

    user.history = user.history.filter(
      (h) => !(h.titleId === titleId && (h.episodeId || '') === (episodeId || ''))
    );
    user.history.unshift({
      titleId,
      episodeId: typeof episodeId === 'string' ? episodeId : undefined,
      seasonNumber: typeof seasonNumber === 'number' ? seasonNumber : undefined,
      progressSeconds: Number(progressSeconds) || 0,
      durationSeconds: Number(durationSeconds) || 0,
      watchedAt: new Date().toISOString(),
    });
    user.history = user.history.slice(0, 60);

    const title = db.titles.find((t) => t.id === titleId);
    if (title) title.views += 1;

    saveDb(db);
    res.json({ history: user.history });
  });

  // Subscriptions & Checkout (Mobile Money, Airtel Money, Card + Discount Codes)
  app.post('/api/subscriptions/checkout', requireUser, (req: AuthedRequest, res) => {
    const { planId, paymentMethod, phoneOrLast4, autoRenew, promoCode } = req.body || {};
    if (!planId || !(planId in PLAN_CATALOG)) {
      return res.status(400).json({ error: 'Valid subscription plan required' });
    }
    const validMethods: PaymentMethod[] = ['mtn_momo', 'airtel_money', 'card'];
    if (!validMethods.includes(paymentMethod)) {
      return res.status(400).json({ error: 'Valid payment method required' });
    }
    if (typeof phoneOrLast4 !== 'string' || phoneOrLast4.trim().length < 4) {
      return res.status(400).json({ error: 'Enter your Mobile Money number or Card last 4 digits' });
    }

    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.sub);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const plan = PLAN_CATALOG[planId as PlanId];
    let discountPercent = 0;
    let appliedCode: string | undefined;
    if (typeof promoCode === 'string' && promoCode.trim()) {
      const cleanPromo = promoCode.trim().toUpperCase();
      const foundCode = db.discountCodes.find(
        (d) => d.code.toUpperCase() === cleanPromo && d.active && d.usageCount < d.maxUses
      );
      if (!foundCode) {
        return res.status(400).json({ error: `Invalid or expired discount code: ${cleanPromo}` });
      }
      if (foundCode.expiresAt && new Date(foundCode.expiresAt).getTime() < Date.now() - 86400000) {
        return res.status(400).json({ error: `Discount code ${cleanPromo} has expired.` });
      }
      discountPercent = foundCode.discountPercent;
      appliedCode = foundCode.code;
      foundCode.usageCount += 1;
      foundCode.updatedAt = new Date().toISOString();
    }

    const factor = discountPercent > 0 ? (100 - discountPercent) / 100 : 1;
    const finalUsd = Math.max(0.25, Math.round(plan.amountUsd * factor * 100) / 100);
    const finalLocal = Math.max(500, Math.round(plan.amountUgx * factor));

    const now = Date.now();
    // Upgrade / extend logic: if active, extend from existing expiry, else start now
    const currentExpiry =
      user.subscription.expiresAt && new Date(user.subscription.expiresAt).getTime() > now
        ? new Date(user.subscription.expiresAt).getTime()
        : now;
    const newExpiry = new Date(currentExpiry + plan.durationDays * 24 * 60 * 60 * 1000).toISOString();

    const txRef = `SF-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const tx = {
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      reference: txRef,
      userId: user.id,
      userEmail: user.email,
      planId: plan.id,
      amountUsd: finalUsd,
      amountLocal: finalLocal,
      currency: 'UGX',
      paymentMethod: paymentMethod as PaymentMethod,
      phoneOrLast4: phoneOrLast4.trim(),
      promoCode: appliedCode,
      discountPercent: discountPercent || undefined,
      status: 'success' as const,
      createdAt: new Date().toISOString(),
    };

    db.transactions.unshift(tx);
    // Reset offline allowance on activation/renewal as specified
    user.subscription = {
      planId: plan.id,
      status: 'active',
      startedAt: new Date(now).toISOString(),
      expiresAt: newExpiry,
      autoRenew: Boolean(autoRenew),
      paymentMethod: paymentMethod as PaymentMethod,
      cycleMovieDownloadsUsed: 0,
      cycleSeasonDownloadsUsed: 0,
      downloadedMovieIds: [],
      downloadedSeasonKeys: [],
    };
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: user.email,
      action: `Subscription activated (${plan.label})${appliedCode ? ` [${appliedCode}]` : ''}`,
      target: txRef,
      details: `$${finalUsd.toFixed(2)} via ${paymentMethod}`,
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    res.json({
      transaction: tx,
      user: sanitizeUser(user),
    });
  });

  app.post('/api/subscriptions/cancel', requireUser, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.sub);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (isSubscriptionActive(user.subscription)) {
      user.subscription.autoRenew = false;
      user.subscription.status = 'cancelled';
    }
    saveDb(db);
    res.json({ user: sanitizeUser(user) });
  });

  app.patch('/api/subscriptions/auto-renew', requireUser, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.sub);
    if (!user) return res.status(404).json({ error: 'User not found' });
    user.subscription.autoRenew = Boolean(req.body?.autoRenew);
    saveDb(db);
    res.json({ user: sanitizeUser(user) });
  });

  // Playback Concurrency Lease (Admins get free unrestricted access; Subscribers max 5 simultaneous streams)
  app.post('/api/playback/authorize', (req, res) => {
    const { titleId, deviceName, platform, sessionId } = req.body || {};
    const db = loadDb();
    const title = db.titles.find((t) => t.id === titleId);
    if (!title) return res.status(404).json({ error: 'Title not found' });

    const payload = verifyToken(extractBearer(req));
    if (payload?.role === 'admin') {
      title.views += 1;
      saveDb(db);
      return res.json({ authorized: true, sessionId: sessionId || `admin-${Date.now()}`, isAdmin: true });
    }
    if (title.isFree) {
      return res.json({ authorized: true, sessionId: sessionId || `guest-${Date.now()}`, isFree: true });
    }
    if (!payload || payload.role !== 'user') {
      return res.status(401).json({ error: 'Sign in and subscribe to watch this title.' });
    }
    const user = db.users.find((u) => u.id === payload.sub);
    if (!user) return res.status(401).json({ error: 'Account not found.' });
    if (!isSubscriptionActive(user.subscription)) {
      return res.status(402).json({ error: 'Active subscription required.' });
    }

    const sessions = pruneStaleStreams(db, user.id);
    const sid = typeof sessionId === 'string' && sessionId ? sessionId : `sess-${crypto.randomUUID().slice(0, 8)}`;
    const existingIdx = sessions.findIndex((s) => s.sessionId === sid);

    if (existingIdx === -1 && sessions.length >= 5) {
      saveDb(db);
      return res.status(409).json({
        error: 'STREAM_LIMIT_REACHED',
        activeStreams: sessions,
      });
    }

    const now = new Date().toISOString();
    const sessionObj = {
      sessionId: sid,
      deviceName: typeof deviceName === 'string' && deviceName ? deviceName : 'Web Browser',
      platform: typeof platform === 'string' && platform ? platform : 'Desktop',
      titleId: title.id,
      titleName: title.title,
      startedAt: existingIdx >= 0 ? sessions[existingIdx].startedAt : now,
      lastHeartbeat: now,
    };

    if (existingIdx >= 0) {
      sessions[existingIdx] = sessionObj;
    } else {
      sessions.push(sessionObj);
    }
    db.activeStreams[user.id] = sessions;
    saveDb(db);

    res.json({ authorized: true, sessionId: sid, activeStreams: sessions });
  });

  app.post('/api/playback/heartbeat', requireUser, (req: AuthedRequest, res) => {
    const { sessionId } = req.body || {};
    const db = loadDb();
    const sessions = pruneStaleStreams(db, req.auth!.sub);
    const found = sessions.find((s) => s.sessionId === sessionId);
    if (found) {
      found.lastHeartbeat = new Date().toISOString();
      saveDb(db);
    }
    res.json({ activeStreams: sessions });
  });

  app.post('/api/playback/release', requireUser, (req: AuthedRequest, res) => {
    const { sessionId } = req.body || {};
    const db = loadDb();
    const sessions = db.activeStreams[req.auth!.sub] || [];
    db.activeStreams[req.auth!.sub] = sessions.filter((s) => s.sessionId !== sessionId);
    saveDb(db);
    res.json({ activeStreams: db.activeStreams[req.auth!.sub] });
  });

  app.delete('/api/devices/:sessionId', requireUser, (req: AuthedRequest, res) => {
    const db = loadDb();
    const sessions = db.activeStreams[req.auth!.sub] || [];
    db.activeStreams[req.auth!.sub] = sessions.filter((s) => s.sessionId !== req.params.sessionId);
    saveDb(db);
    res.json({ activeStreams: db.activeStreams[req.auth!.sub] });
  });

  // QR Code Device Linking (Generate Pairing Token & Complete Link on Another Device)
  app.post('/api/devices/pair-token', requireUser, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.sub);
    if (!user) return res.status(404).json({ error: 'Account not found' });

    const now = Date.now();
    db.devicePairTokens = db.devicePairTokens.filter((p) => p.expiresAt > now && p.userId !== user.id);
    const code = `SF${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const expiresAt = now + 10 * 60 * 1000;
    db.devicePairTokens.push({ code, userId: user.id, expiresAt });
    saveDb(db);

    res.json({ pairCode: code, expiresAt });
  });

  app.post('/api/devices/pair-complete', (req, res) => {
    const { pairCode, deviceName, platform } = req.body || {};
    if (typeof pairCode !== 'string' || !pairCode.trim()) {
      return res.status(400).json({ error: 'Pairing code required.' });
    }
    const cleanCode = pairCode.trim().toUpperCase();
    const db = loadDb();
    const now = Date.now();
    db.devicePairTokens = db.devicePairTokens.filter((p) => p.expiresAt > now);
    const match = db.devicePairTokens.find((p) => p.code === cleanCode);
    if (!match) {
      saveDb(db);
      return res.status(404).json({ error: 'QR pairing code is invalid or expired. Generate a fresh QR code.' });
    }

    const user = db.users.find((u) => u.id === match.userId);
    if (!user) return res.status(404).json({ error: 'Subscriber account not found.' });

    user.linkedDevices = user.linkedDevices || [];
    const devId = `dev-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();
    user.linkedDevices.unshift({
      id: devId,
      deviceName: typeof deviceName === 'string' && deviceName.trim() ? deviceName.trim().slice(0, 60) : 'Linked Device',
      platform: typeof platform === 'string' && platform.trim() ? platform.trim().slice(0, 40) : 'Mobile / TV',
      linkedAt: nowIso,
      lastSeenAt: nowIso,
      viaQr: true,
    });
    user.linkedDevices = user.linkedDevices.slice(0, 10);

    db.devicePairTokens = db.devicePairTokens.filter((p) => p.code !== cleanCode);
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: user.email,
      action: 'Linked new device via QR code',
      target: devId,
      details: `${deviceName || 'Linked Device'} (${platform || 'TV/Mobile'})`,
      ipAddress: getClientIp(req),
      createdAt: nowIso,
    });
    saveDb(db);

    const token = signToken({ sub: user.id, role: 'user' });
    res.json({ token, user: sanitizeUser(user), deviceId: devId });
  });

  app.delete('/api/devices/linked/:deviceId', requireUser, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.sub);
    if (!user) return res.status(404).json({ error: 'User not found' });
    user.linkedDevices = (user.linkedDevices || []).filter((d) => d.id !== req.params.deviceId);
    saveDb(db);
    res.json({ user: sanitizeUser(user) });
  });

  // Offline Download Ledger (Admins get free unrestricted download; Subscribers 10 Movies + 10 Seasons per cycle)
  app.post('/api/downloads/reserve', (req, res) => {
    const { titleId, seasonNumber } = req.body || {};
    const db = loadDb();
    const title = db.titles.find((t) => t.id === titleId);
    if (!title) return res.status(404).json({ error: 'Title not found' });

    const source = resolveDownloadSource(title, seasonNumber ? Number(seasonNumber) : undefined);
    if (!source) {
      return res.status(404).json({
        error: 'No MP4 video file has been uploaded for this title yet. Upload an MP4 in Admin Console.',
      });
    }

    const payload = verifyToken(extractBearer(req));
    const downloadUrl = `/api/downloads/file/${encodeURIComponent(title.id)}${seasonNumber ? `?season=${seasonNumber}` : ''}`;

    if (payload?.role === 'admin') {
      return res.json({
        allowed: true,
        downloadUrl,
        downloadFilename: source.filename,
        isAdmin: true,
      });
    }

    if (title.isFree && !payload) {
      return res.json({
        allowed: true,
        downloadUrl,
        downloadFilename: source.filename,
      });
    }
    if (!payload || payload.role !== 'user') {
      return res.status(401).json({ error: 'Sign in required to download.' });
    }
    const user = db.users.find((u) => u.id === payload.sub);
    if (!user) return res.status(404).json({ error: 'Account not found.' });

    if (!title.isFree && !isSubscriptionActive(user.subscription)) {
      return res.status(402).json({ error: 'Active subscription required for offline downloads.' });
    }

    if (!title.isFree) {
      if (title.type === 'movie') {
        const alreadyDownloaded = user.subscription.downloadedMovieIds.includes(title.id);
        if (!alreadyDownloaded) {
          if (user.subscription.cycleMovieDownloadsUsed >= 10) {
            return res.status(403).json({ error: 'Monthly offline movie allowance (10/10) reached.' });
          }
          user.subscription.cycleMovieDownloadsUsed += 1;
          user.subscription.downloadedMovieIds.push(title.id);
        }
      } else {
        const sNum = Number(seasonNumber) || 1;
        const seasonKey = `${title.id}:s${sNum}`;
        const alreadyDownloaded = user.subscription.downloadedSeasonKeys.includes(seasonKey);
        if (!alreadyDownloaded) {
          if (user.subscription.cycleSeasonDownloadsUsed >= 10) {
            return res.status(403).json({ error: 'Monthly offline series season allowance (10/10) reached.' });
          }
          user.subscription.cycleSeasonDownloadsUsed += 1;
          user.subscription.downloadedSeasonKeys.push(seasonKey);
        }
      }
    }

    const entry = {
      id: `dl-${crypto.randomUUID().slice(0, 8)}`,
      titleId: title.id,
      titleName: title.title,
      mediaType: title.type,
      seasonNumber: title.type === 'series' ? Number(seasonNumber) || 1 : undefined,
      sizeMb: title.sizeMb,
      downloadedAt: new Date().toISOString(),
    };
    user.downloads.unshift(entry);
    saveDb(db);

    res.json({
      allowed: true,
      entry,
      user: sanitizeUser(user),
      downloadUrl,
      downloadFilename: source.filename,
    });
  });

  app.get('/api/downloads/file/:id', (req, res) => {
    const db = loadDb();
    const title = db.titles.find((t) => t.id === req.params.id);
    if (!title) return res.status(404).send('Title not found');

    const seasonNum = req.query.season ? Number(req.query.season) : undefined;
    const source = resolveDownloadSource(title, seasonNum);
    if (!source) {
      return res.status(404).send('No MP4 video file uploaded for this title yet.');
    }

    if (source.kind === 'local') {
      const ext = path.extname(source.filePath).toLowerCase();
      const mimeType = VIDEO_MIME_MAP[ext] || 'application/octet-stream';
      res.setHeader('Content-Disposition', `attachment; filename="${source.filename}"`);
      res.setHeader('Content-Type', mimeType);
      return fs.createReadStream(source.filePath).pipe(res);
    }

    return res.redirect(source.url);
  });

  // Movie Requests
  app.get('/api/requests', (req, res) => {
    const db = loadDb();
    const payload = verifyToken(extractBearer(req));
    if (payload?.role === 'admin') {
      return res.json({ requests: db.requests });
    }
    if (payload?.role === 'user') {
      const own = db.requests.filter((r) => r.userId === payload.sub || r.userId === 'demo-user');
      return res.json({ requests: own });
    }
    res.json({ requests: db.requests.slice(0, 10) });
  });

  app.post('/api/requests', requireUser, (req: AuthedRequest, res) => {
    const { movieName, movieType, vjName } = req.body || {};
    if (typeof movieName !== 'string' || !movieName.trim()) {
      return res.status(400).json({ error: 'Movie name is required.' });
    }
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.sub);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const newReq = {
      id: `req-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      userEmail: user.email,
      movieName: movieName.trim(),
      movieType: typeof movieType === 'string' && movieType.trim() ? movieType.trim() : 'Action',
      vjName: typeof vjName === 'string' && vjName.trim() ? vjName.trim() : 'Any VJ',
      status: 'pending' as const,
      adminMessage: 'Received by StreamFlix content team.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.requests.unshift(newReq);
    saveDb(db);
    res.status(201).json({ request: newReq });
  });

  // Notifications
  app.get('/api/notifications', (req, res) => {
    const db = loadDb();
    const payload = verifyToken(extractBearer(req));
    const user = payload?.role === 'user' ? db.users.find((u) => u.id === payload.sub) : undefined;
    const cleared = new Set(user?.clearedNotificationIds || []);
    const read = new Set(user?.readNotificationIds || []);

    const items = db.notifications
      .filter((n) => !cleared.has(n.id))
      .map((n) => ({ ...n, read: read.has(n.id) }));

    res.json({ notifications: items });
  });

  app.post('/api/notifications/read-all', requireUser, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.sub);
    if (!user) return res.status(404).json({ error: 'User not found' });
    user.readNotificationIds = db.notifications.map((n) => n.id);
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/notifications/clear', requireUser, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.sub);
    if (!user) return res.status(404).json({ error: 'User not found' });
    user.clearedNotificationIds = db.notifications.map((n) => n.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // Live Online Support & Direct Targeted Subscriber Messaging
  app.get('/api/chat', (req, res) => {
    const db = loadDb();
    const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : '';
    const payload = verifyToken(extractBearer(req));
    if (payload?.role === 'admin') {
      return res.json({ messages: db.chatMessages });
    }
    if (payload?.role === 'user') {
      const userThread = `user-${payload.sub}`;
      const messages = db.chatMessages.filter(
        (m) =>
          m.sessionId === userThread ||
          m.recipientUserId === payload.sub ||
          m.senderUserId === payload.sub ||
          m.sessionId === 'public-support' ||
          (sessionId && m.sessionId === sessionId)
      );
      return res.json({ messages });
    }
    const messages = db.chatMessages.filter(
      (m) => m.sessionId === 'public-support' || (sessionId && m.sessionId === sessionId)
    );
    res.json({ messages });
  });

  app.post('/api/chat', (req, res) => {
    const { sessionId, text, senderName, senderEmail, asAdmin, recipientUserId } = req.body || {};
    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Message text required' });
    }
    const db = loadDb();
    const payload = verifyToken(extractBearer(req));
    const isAdminSender = Boolean(asAdmin && payload?.role === 'admin');
    const cleanRecipientId = typeof recipientUserId === 'string' && recipientUserId.trim() ? recipientUserId.trim() : undefined;

    let resolvedSessionId = 'public-support';
    let senderUserId: string | undefined;

    if (isAdminSender && cleanRecipientId) {
      resolvedSessionId = `user-${cleanRecipientId}`;
    } else if (isAdminSender && typeof sessionId === 'string' && sessionId.trim()) {
      resolvedSessionId = sessionId.trim();
    } else if (!isAdminSender && payload?.role === 'user') {
      senderUserId = payload.sub;
      resolvedSessionId = typeof sessionId === 'string' && sessionId.startsWith('user-')
        ? sessionId
        : `user-${payload.sub}`;
    } else if (typeof sessionId === 'string' && sessionId.trim()) {
      resolvedSessionId = sessionId.trim();
    }

    const authedUser = !isAdminSender && payload?.role === 'user' ? db.users.find((u) => u.id === payload.sub) : undefined;
    const targetRecipient =
      cleanRecipientId ||
      (isAdminSender && resolvedSessionId.startsWith('user-') ? resolvedSessionId.slice(5) : undefined);

    const msg = {
      id: `chat-${crypto.randomUUID().slice(0, 8)}`,
      sessionId: resolvedSessionId,
      senderRole: isAdminSender ? ('admin' as const) : ('customer' as const),
      senderName: isAdminSender
        ? 'StreamFlix Admin'
        : authedUser?.fullName ||
          (typeof senderName === 'string' && senderName.trim() ? senderName.trim() : 'Subscriber'),
      senderEmail: authedUser?.email || (typeof senderEmail === 'string' ? senderEmail.trim() : undefined),
      senderUserId,
      recipientUserId: targetRecipient,
      read: false,
      text: text.trim().slice(0, 1000),
      createdAt: new Date().toISOString(),
    };
    db.chatMessages.push(msg);
    db.chatMessages = db.chatMessages.slice(-400);
    saveDb(db);
    res.status(201).json({ message: msg });
  });

  app.post('/api/chat/read', (req, res) => {
    const payload = verifyToken(extractBearer(req));
    if (!payload) return res.json({ ok: true });
    const { sessionId } = req.body || {};
    const db = loadDb();
    let changed = false;
    for (const m of db.chatMessages) {
      if (payload.role === 'admin') {
        if (m.senderRole === 'customer' && (!sessionId || m.sessionId === sessionId) && !m.read) {
          m.read = true;
          changed = true;
        }
      } else if (payload.role === 'user') {
        const userThread = `user-${payload.sub}`;
        if (
          m.senderRole === 'admin' &&
          (m.sessionId === userThread || m.recipientUserId === payload.sub || m.sessionId === 'public-support') &&
          !m.read
        ) {
          m.read = true;
          changed = true;
        }
      }
    }
    if (changed) saveDb(db);
    res.json({ ok: true });
  });

  // ==================== ADMIN AUTH & CONTROLS ====================
  app.get('/api/admin/auth/status', (_req, res) => {
    const envPass = process.env.ADMIN_PASSWORD;
    if (envPass && envPass.trim().length > 0) {
      return res.json({ needsSetup: false, usingEnv: true });
    }
    const db = loadDb();
    res.json({
      needsSetup: !db.adminCredentials,
      usingEnv: false,
      hasRecoveryKey: Boolean(db.adminRecoveryKeyHash),
    });
  });

  app.post('/api/admin/auth/setup', (req, res) => {
    const envPass = process.env.ADMIN_PASSWORD;
    if (envPass && envPass.trim().length > 0) {
      return res.status(403).json({ error: 'Admin password is configured via environment secret.' });
    }
    const db = loadDb();
    if (db.adminCredentials) {
      return res.status(409).json({ error: 'Admin account already claimed. Please log in.' });
    }
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || username.trim().length < 3 || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Admin username (min 3 chars) and password (min 6 chars) required.' });
    }
    const recoveryKey = `SF-REC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    db.adminCredentials = {
      username: username.trim(),
      passwordHash: hashPassword(password),
      updatedAt: new Date().toISOString(),
    };
    db.adminRecoveryKeyHash = hashPassword(recoveryKey);
    // Sync slot 1 owner password/username if needed while keeping 3 full-access personnel support
    if (db.staffUsers[0]) {
      db.staffUsers[0].username = username.trim();
      db.staffUsers[0].passwordHash = hashPassword(password);
      db.staffUsers[0].updatedAt = new Date().toISOString();
    }
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: username.trim(),
      action: 'Initial admin credentials claimed',
      target: 'Admin Console',
      details: 'Recovery key generated',
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    const token = signToken({ sub: username.trim(), role: 'admin' });
    res.status(201).json({ token, username: username.trim(), recoveryKey });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Username and password required.' });
    }
    const cleanInput = username.trim();
    const envPass = process.env.ADMIN_PASSWORD;
    const envUser = process.env.ADMIN_USERNAME || 'admin';
    if (envPass && envPass.trim().length > 0) {
      if (cleanInput === envUser && password === envPass) {
        const token = signToken({ sub: envUser, role: 'admin' });
        return res.json({ token, username: envUser });
      }
    }

    const db = loadDb();
    // Check primary adminCredentials first
    if (
      db.adminCredentials &&
      cleanInput === db.adminCredentials.username &&
      verifyPassword(password, db.adminCredentials.passwordHash)
    ) {
      const token = signToken({ sub: db.adminCredentials.username, role: 'admin' });
      return res.json({ token, username: db.adminCredentials.username });
    }

    // Check active Full-Access Personnel / Staff accounts by username or email
    const matchedStaff = db.staffUsers.find(
      (s) =>
        s.active &&
        (s.username.toLowerCase() === cleanInput.toLowerCase() || s.email.toLowerCase() === cleanInput.toLowerCase()) &&
        verifyPassword(password, s.passwordHash)
    );
    if (matchedStaff) {
      const token = signToken({ sub: matchedStaff.username, role: 'admin' });
      db.auditLogs.unshift({
        id: `audit-${Date.now()}`,
        actor: matchedStaff.name,
        action: 'Admin personnel signed in',
        target: matchedStaff.role,
        details: matchedStaff.fullAccess ? 'Full-Access Slot' : matchedStaff.role,
        ipAddress: getClientIp(req),
        createdAt: new Date().toISOString(),
      });
      saveDb(db);
      return res.json({ token, username: matchedStaff.username, staff: sanitizeStaff(matchedStaff) });
    }

    if (!db.adminCredentials && (!envPass || !envPass.trim())) {
      return res.status(400).json({ error: 'Admin setup required first.' });
    }
    return res.status(401).json({ error: 'Invalid admin username or password.' });
  });

  // Admin Login via Google (verified Firebase ID token matching Owner or active Admin Staff email)
  app.post('/api/admin/auth/google', async (req, res) => {
    const { idToken } = req.body || {};
    const verified = await verifyFirebaseIdToken(idToken);
    if (!verified || !verified.emailVerified) {
      return res.status(401).json({ error: 'Verified Google account required.' });
    }
    const db = loadDb();
    const staff = isEmailAuthorizedAdmin(db, verified.email);
    if (!staff) {
      return res.status(403).json({
        error: `${verified.email} is not registered in StreamFlix Admin Personnel. Ask a Full-Access Owner to add this email.`,
      });
    }
    const token = signToken({ sub: staff.username, role: 'admin' });
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: staff.name,
      action: 'Admin signed in via Google',
      target: verified.email,
      details: staff.role,
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ token, username: staff.username, staff: sanitizeStaff(staff) });
  });

  // Admin Password Reset via Verified Google Identity (if admin forgot password)
  app.post('/api/admin/auth/reset-via-google', async (req, res) => {
    const { idToken, newUsername, newPassword } = req.body || {};
    if (typeof newUsername !== 'string' || newUsername.trim().length < 3 || typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ error: 'New username (min 3 chars) and password (min 6 chars) required.' });
    }
    const verified = await verifyFirebaseIdToken(idToken);
    if (!verified || !verified.emailVerified) {
      return res.status(401).json({ error: 'Google verification failed.' });
    }
    const db = loadDb();
    const staff = isEmailAuthorizedAdmin(db, verified.email);
    if (!staff || (!staff.fullAccess && verified.email !== 'biiroasadi804@gmail.com')) {
      return res.status(403).json({ error: 'Only an authorized Full-Access Admin Google email can reset Admin credentials.' });
    }

    const newHash = hashPassword(newPassword);
    db.adminCredentials = {
      username: newUsername.trim(),
      passwordHash: newHash,
      updatedAt: new Date().toISOString(),
    };
    const dbStaff = db.staffUsers.find((s) => s.email.toLowerCase() === verified.email);
    if (dbStaff) {
      dbStaff.username = newUsername.trim();
      dbStaff.passwordHash = newHash;
      dbStaff.updatedAt = new Date().toISOString();
    }
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: verified.email,
      action: 'Admin password reset via Google',
      target: newUsername.trim(),
      details: 'Primary / Full-Access recovery',
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    const token = signToken({ sub: newUsername.trim(), role: 'admin' });
    res.json({ ok: true, token, username: newUsername.trim() });
  });

  // Admin Password Reset via Offline Recovery Key
  app.post('/api/admin/auth/reset-with-code', (req, res) => {
    const { recoveryKey, newUsername, newPassword } = req.body || {};
    if (typeof recoveryKey !== 'string' || typeof newUsername !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({ error: 'Recovery key, username, and new password are required.' });
    }
    if (newUsername.trim().length < 3 || newPassword.length < 6) {
      return res.status(400).json({ error: 'New username (min 3 chars) and password (min 6 chars) required.' });
    }
    const db = loadDb();
    if (!db.adminRecoveryKeyHash || !verifyPassword(recoveryKey.trim(), db.adminRecoveryKeyHash)) {
      return res.status(401).json({ error: 'Invalid Admin Recovery Key.' });
    }
    const newHash = hashPassword(newPassword);
    db.adminCredentials = {
      username: newUsername.trim(),
      passwordHash: newHash,
      updatedAt: new Date().toISOString(),
    };
    if (db.staffUsers[0]) {
      db.staffUsers[0].username = newUsername.trim();
      db.staffUsers[0].passwordHash = newHash;
      db.staffUsers[0].updatedAt = new Date().toISOString();
    }
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: newUsername.trim(),
      action: 'Admin password reset via Recovery Key',
      target: 'AdminCredentials',
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    const token = signToken({ sub: newUsername.trim(), role: 'admin' });
    res.json({ ok: true, token, username: newUsername.trim() });
  });

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const db = loadDb();
    const activeSubscribers = db.users.filter((u) => isSubscriptionActive(u.subscription)).length;
    const allSessions = Object.values(db.activeStreams).flat();
    const totalRevenueUsd = db.transactions
      .filter((t) => t.status === 'success')
      .reduce((acc, t) => acc + t.amountUsd, 0);

    const deviceMap = new Map<string, number>();
    for (const s of allSessions) {
      deviceMap.set(s.platform, (deviceMap.get(s.platform) || 0) + 1);
    }
    if (deviceMap.size === 0) {
      deviceMap.set('Mobile Web', 12);
      deviceMap.set('Desktop', 7);
      deviceMap.set('Tablet / TV', 3);
    }

    const totalViews = db.titles.reduce((acc, t) => acc + (t.views || 0), 0);
    const totalDownloadsMb = db.users.reduce(
      (acc, u) => acc + u.downloads.reduce((dAcc, d) => dAcc + (d.sizeMb || 0), 0),
      0
    );
    const atRiskChurnCount = db.users.filter(
      (u) => u.subscription.status === 'cancelled' || u.subscription.status === 'expired'
    ).length;

    const topTitles = [...db.titles]
      .sort((a, b) => b.views - a.views)
      .slice(0, 6)
      .map((t) => ({
        id: t.id,
        title: t.title,
        vjName: t.vjName,
        views: t.views,
        type: t.type,
        posterUrl: t.posterUrl,
      }));

    res.json({
      metrics: {
        registeredUsers: db.users.length,
        activeSubscribers,
        connectedDevices: allSessions.length,
        concurrentStreams: allSessions.length,
        totalRevenueUsd,
        totalTitles: db.titles.length,
        pendingRequests: db.requests.filter((r) => r.status === 'pending').length,
      },
      analytics: {
        totalWatchHours: Math.max(120, Math.round(totalViews * 1.45)),
        avgCompletionRate: 76,
        atRiskChurnCount,
        bandwidthUsedGb: Math.max(24, Math.round((totalViews * 0.45 + totalDownloadsMb) / 1024)),
        completionByType: [
          { label: 'Movies', percent: 82 },
          { label: 'Series', percent: 70 },
          { label: 'VJ Specials', percent: 78 },
          { label: 'Free Previews', percent: 86 },
        ],
        subscriberTrend: [
          { label: 'W1', count: Math.max(2, Math.round(activeSubscribers * 0.45) + 4) },
          { label: 'W2', count: Math.max(4, Math.round(activeSubscribers * 0.65) + 7) },
          { label: 'W3', count: Math.max(6, Math.round(activeSubscribers * 0.8) + 11) },
          { label: 'W4', count: Math.max(9, Math.round(activeSubscribers * 0.92) + 15) },
          { label: 'Now', count: Math.max(12, activeSubscribers + 18) },
        ],
        deviceBandwidthBreakdown: [
          { label: 'Mobile', percent: 46, color: '#E50914' },
          { label: 'TV (Smart TV)', percent: 28, color: '#3B82F6' },
          { label: 'Web (Browser)', percent: 14, color: '#22C55E' },
          { label: 'Tablet', percent: 12, color: '#F59E0B' },
        ],
      },
      topTitles,
      deviceMix: Array.from(deviceMap.entries()).map(([platform, count]) => ({ platform, count })),
      auditLogs: db.auditLogs.slice(0, 60),
    });
  });

  app.get('/api/admin/catalog', requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json({ titles: db.titles });
  });

  // Merge Firestore persisted titles back into server store so uploaded titles never disappear across republishing
  app.post('/api/admin/titles/sync', requireAdmin, (_req: AuthedRequest, res) => {
    const incomingTitles = Array.isArray(_req.body?.titles) ? (_req.body.titles as TitleItem[]) : [];
    const db = loadDb();
    const deletedSet = new Set(db.deletedTitleIds || []);
    let synced = 0;
    for (const item of incomingTitles) {
      if (!item?.id || !item?.title || deletedSet.has(item.id)) continue;
      const idx = db.titles.findIndex((t) => t.id === item.id);
      if (idx === -1) {
        db.titles.unshift(item);
        synced += 1;
      } else {
        const localTime = new Date(db.titles[idx].updatedAt || db.titles[idx].createdAt || 0).getTime();
        const remoteTime = new Date(item.updatedAt || item.createdAt || 0).getTime();
        if (remoteTime > localTime) {
          db.titles[idx] = item;
          synced += 1;
        }
      }
    }
    if (synced > 0) saveDb(db);
    res.json({ synced, titles: db.titles });
  });

  // Upload poster or small file safely into /uploads/
  app.post(
    '/api/admin/upload',
    requireAdmin,
    express.raw({ type: '*/*', limit: '60mb' }),
    async (req: AuthedRequest, res) => {
      const rawName = decodeHeaderFilename(req.query.filename || req.headers['x-filename']);
      const ext = getSafeUploadExt(rawName);
      if (!ALLOWED_UPLOAD_EXTS.includes(ext)) {
        return res.status(400).json({
          error: `Unsupported file format (${ext || 'unknown'}). Allowed: JPG, PNG, WEBP, AVIF, GIF, MP4, WEBM, MOV, MKV, AVI, M4V.`,
        });
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'Empty upload payload.' });
      }
      const fileName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
      const resolved = path.resolve(UPLOADS_DIR, fileName);
      if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid upload path.' });
      }
      fs.writeFileSync(resolved, req.body);
      const normalized = await normalizeUploadedVideo(resolved, ext);
      res.status(201).json({
        url: `/uploads/${normalized.fileName}`,
        sizeMb: normalized.sizeMb,
        convertedToMp4: normalized.convertedToMp4,
      });
    }
  );

  // Chunked upload for large PC movies & high-res posters (bypasses proxy request limits)
  app.post(
    '/api/admin/upload/chunk',
    requireAdmin,
    express.raw({ type: '*/*', limit: '16mb' }),
    async (req: AuthedRequest, res) => {
      const uploadId = String(req.query.uploadId || req.headers['x-upload-id'] || '');
      const chunkIndex = Number(req.query.chunkIndex ?? req.headers['x-chunk-index']);
      const totalChunks = Number(req.query.totalChunks ?? req.headers['x-total-chunks']);
      const deferFinalize = String(req.query.deferFinalize || req.headers['x-defer-finalize'] || '') === '1';
      const rawName = decodeHeaderFilename(req.query.filename || req.headers['x-filename']);
      const ext = getSafeUploadExt(rawName);

      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(uploadId)) {
        return res.status(400).json({ error: 'Invalid upload session ID.' });
      }
      if (
        !Number.isInteger(chunkIndex) ||
        !Number.isInteger(totalChunks) ||
        totalChunks < 1 ||
        totalChunks > 10000 ||
        chunkIndex < 0 ||
        chunkIndex >= totalChunks
      ) {
        return res.status(400).json({ error: 'Invalid chunk index or total chunk count.' });
      }
      if (!ALLOWED_UPLOAD_EXTS.includes(ext)) {
        return res.status(400).json({
          error: `Unsupported file format (${ext || 'unknown'}). Allowed: JPG, PNG, WEBP, AVIF, GIF, MP4, WEBM, MOV, MKV, AVI, M4V.`,
        });
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'Empty chunk payload.' });
      }

      if (!fs.existsSync(UPLOAD_STAGING_DIR)) {
        fs.mkdirSync(UPLOAD_STAGING_DIR, { recursive: true });
      }
      if (chunkIndex === 0) {
        try {
          const cutoff = Date.now() - 4 * 60 * 60 * 1000;
          for (const entry of fs.readdirSync(UPLOAD_STAGING_DIR)) {
            if (entry.startsWith(`${uploadId}.`)) continue;
            const p = path.join(UPLOAD_STAGING_DIR, entry);
            const st = fs.statSync(p);
            if (st.mtimeMs < cutoff) fs.unlinkSync(p);
          }
        } catch {
          // ignore cleanup failures
        }
      }

      const chunkPath = path.resolve(UPLOAD_STAGING_DIR, `${uploadId}.${chunkIndex}.chunk`);
      if (!chunkPath.startsWith(UPLOAD_STAGING_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid staging path.' });
      }
      fs.writeFileSync(chunkPath, req.body);

      if (deferFinalize || chunkIndex < totalChunks - 1) {
        return res.status(200).json({ complete: false, chunkIndex });
      }

      // Legacy single-step finalize fallback
      const missingIndices: number[] = [];
      for (let i = 0; i < totalChunks; i++) {
        const partPath = path.resolve(UPLOAD_STAGING_DIR, `${uploadId}.${i}.chunk`);
        if (!partPath.startsWith(UPLOAD_STAGING_DIR + path.sep) || !fs.existsSync(partPath)) {
          missingIndices.push(i);
        }
      }
      if (missingIndices.length > 0) {
        return res.status(409).json({
          code: 'MISSING_CHUNKS',
          missingIndices,
          error: `Missing chunk ${missingIndices[0] + 1} of ${totalChunks}.`,
        });
      }

      const finalFileName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
      const finalResolved = path.resolve(UPLOADS_DIR, finalFileName);
      if (!finalResolved.startsWith(UPLOADS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid upload destination path.' });
      }

      const fd = fs.openSync(finalResolved, 'w');
      try {
        for (let i = 0; i < totalChunks; i++) {
          const partPath = path.resolve(UPLOAD_STAGING_DIR, `${uploadId}.${i}.chunk`);
          const partBuf = fs.readFileSync(partPath);
          fs.writeSync(fd, partBuf);
          try {
            fs.unlinkSync(partPath);
          } catch {
            // ignore
          }
        }
      } finally {
        try {
          fs.closeSync(fd);
        } catch {
          // already closed
        }
      }

      const normalized = await normalizeUploadedVideo(finalResolved, ext);
      res.status(201).json({
        complete: true,
        url: `/uploads/${normalized.fileName}`,
        sizeMb: normalized.sizeMb,
        convertedToMp4: normalized.convertedToMp4,
      });
    }
  );

  // Finalize chunked upload safely (reports missing chunk indices non-destructively so client can heal)
  app.post('/api/admin/upload/finalize', requireAdmin, async (req: AuthedRequest, res) => {
    const { uploadId, totalChunks, filename } = req.body || {};
    const total = Number(totalChunks);
    const rawName = decodeHeaderFilename(filename);
    const ext = getSafeUploadExt(rawName);

    if (typeof uploadId !== 'string' || !/^[a-zA-Z0-9_-]{8,64}$/.test(uploadId)) {
      return res.status(400).json({ error: 'Invalid upload session ID.' });
    }
    if (!Number.isInteger(total) || total < 1 || total > 10000) {
      return res.status(400).json({ error: 'Invalid total chunk count.' });
    }
    if (!ALLOWED_UPLOAD_EXTS.includes(ext)) {
      return res.status(400).json({ error: `Unsupported file format (${ext || 'unknown'}).` });
    }

    const missingIndices: number[] = [];
    for (let i = 0; i < total; i++) {
      const partPath = path.resolve(UPLOAD_STAGING_DIR, `${uploadId}.${i}.chunk`);
      if (!partPath.startsWith(UPLOAD_STAGING_DIR + path.sep) || !fs.existsSync(partPath)) {
        missingIndices.push(i);
      }
    }

    if (missingIndices.length > 0) {
      return res.status(409).json({
        code: 'MISSING_CHUNKS',
        missingIndices,
        error: `Missing ${missingIndices.length} chunk(s) (first missing: ${missingIndices[0] + 1} of ${total}).`,
      });
    }

    const finalFileName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    const finalResolved = path.resolve(UPLOADS_DIR, finalFileName);
    if (!finalResolved.startsWith(UPLOADS_DIR + path.sep)) {
      return res.status(400).json({ error: 'Invalid upload destination path.' });
    }

    const fd = fs.openSync(finalResolved, 'w');
    try {
      for (let i = 0; i < total; i++) {
        const partPath = path.resolve(UPLOAD_STAGING_DIR, `${uploadId}.${i}.chunk`);
        const partBuf = fs.readFileSync(partPath);
        fs.writeSync(fd, partBuf);
        try {
          fs.unlinkSync(partPath);
        } catch {
          // ignore cleanup failure
        }
      }
    } finally {
      try {
        fs.closeSync(fd);
      } catch {
        // already closed
      }
    }

    const normalized = await normalizeUploadedVideo(finalResolved, ext);
    res.status(201).json({
      complete: true,
      url: `/uploads/${normalized.fileName}`,
      sizeMb: normalized.sizeMb,
      convertedToMp4: normalized.convertedToMp4,
    });
  });

  // Create movie or series
  app.post('/api/admin/titles', requireAdmin, (req: AuthedRequest, res) => {
    const body = req.body || {};
    if (typeof body.title !== 'string' || !body.title.trim()) {
      return res.status(400).json({ error: 'Movie/Series title is required.' });
    }
    const db = loadDb();
    const id = `sf-${Date.now().toString().slice(-6)}`;
    const now = new Date().toISOString();
    const tags = Array.isArray(body.tags)
      ? body.tags.map((t: unknown) => String(t).trim()).filter(Boolean)
      : String(body.tags || 'Action')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    const newTitle: TitleItem = {
      id,
      title: body.title.trim(),
      titleFr: typeof body.titleFr === 'string' && body.titleFr.trim() ? body.titleFr.trim() : body.title.trim(),
      type: body.type === 'series' ? 'series' : 'movie',
      vjName: typeof body.vjName === 'string' && body.vjName.trim() ? body.vjName.trim() : 'VJ Junior',
      year: Number(body.year) || new Date().getFullYear(),
      duration: typeof body.duration === 'string' && body.duration.trim() ? body.duration.trim() : '1h 55m',
      ageRating: typeof body.ageRating === 'string' ? body.ageRating : '16+',
      tags: tags.length > 0 ? tags : ['Action'],
      cast: Array.isArray(body.cast)
        ? body.cast
        : String(body.cast || 'StreamFlix Cast')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
      language: typeof body.language === 'string' ? body.language : 'French / English (VJ Translated)',
      subtitles: ['English', 'Français'],
      synopsis: typeof body.synopsis === 'string' && body.synopsis.trim() ? body.synopsis.trim() : 'Curated StreamFlix cinema release.',
      synopsisFr:
        typeof body.synopsisFr === 'string' && body.synopsisFr.trim()
          ? body.synopsisFr.trim()
          : typeof body.synopsis === 'string' && body.synopsis.trim()
          ? body.synopsis.trim()
          : 'Sortie cinéma sélectionnée sur StreamFlix.',
      posterUrl:
        typeof body.posterUrl === 'string' && body.posterUrl.trim()
          ? body.posterUrl.trim()
          : '/src/assets/images/poster_crime_shadow_1795980292484.jpg',
      backdropUrl:
        typeof body.backdropUrl === 'string' && body.backdropUrl.trim()
          ? body.backdropUrl.trim()
          : typeof body.posterUrl === 'string' && body.posterUrl.trim()
          ? body.posterUrl.trim()
          : '/src/assets/images/hero_showcase_banner_1795980291676.jpg',
      videoUrl: typeof body.videoUrl === 'string' ? body.videoUrl.trim() : '',
      isFree: Boolean(body.isFree),
      isFeatured: Boolean(body.isFeatured),
      status: body.status || 'published',
      seasons: Array.isArray(body.seasons) ? body.seasons : undefined,
      views: 0,
      sizeMb: Number(body.sizeMb) || 750,
      createdAt: now,
      updatedAt: now,
    };

    db.titles.unshift(newTitle);

    if (db.settings.activeNotifications && newTitle.status === 'published') {
      db.notifications.unshift({
        id: `notif-${Date.now()}`,
        title: `New Upload: ${newTitle.title} (${newTitle.vjName})`,
        titleFr: `Nouveau Film : ${newTitle.titleFr} (${newTitle.vjName})`,
        message: `${newTitle.tags.join(', ')} · ${newTitle.year}. Stream or download now.`,
        messageFr: `${newTitle.tags.join(', ')} · ${newTitle.year}. Regardez ou téléchargez maintenant.`,
        type: 'upload',
        relatedTitleId: newTitle.id,
        createdAt: now,
      });
    }

    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Uploaded ${newTitle.type}: ${newTitle.title}`,
      target: newTitle.id,
      createdAt: now,
    });
    saveDb(db);
    res.status(201).json({ title: newTitle });
  });

  // Edit any movie/series details
  app.patch('/api/admin/titles/:id', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const title = db.titles.find((t) => t.id === req.params.id);
    if (!title) return res.status(404).json({ error: 'Title not found' });

    const b = req.body || {};
    if (typeof b.title === 'string' && b.title.trim()) title.title = b.title.trim();
    if (typeof b.titleFr === 'string' && b.titleFr.trim()) title.titleFr = b.titleFr.trim();
    if (b.type === 'movie' || b.type === 'series') title.type = b.type;
    if (typeof b.vjName === 'string' && b.vjName.trim()) title.vjName = b.vjName.trim();
    if (b.year !== undefined) title.year = Number(b.year) || title.year;
    if (typeof b.duration === 'string') title.duration = b.duration.trim();
    if (typeof b.ageRating === 'string') title.ageRating = b.ageRating.trim();
    if (Array.isArray(b.tags)) title.tags = b.tags.map((s: unknown) => String(s).trim()).filter(Boolean);
    else if (typeof b.tags === 'string') title.tags = b.tags.split(',').map((s: string) => s.trim()).filter(Boolean);
    if (typeof b.synopsis === 'string') title.synopsis = b.synopsis.trim();
    if (typeof b.synopsisFr === 'string') title.synopsisFr = b.synopsisFr.trim();
    if (typeof b.posterUrl === 'string' && b.posterUrl.trim()) title.posterUrl = b.posterUrl.trim();
    if (typeof b.backdropUrl === 'string' && b.backdropUrl.trim()) title.backdropUrl = b.backdropUrl.trim();
    if (typeof b.videoUrl === 'string') title.videoUrl = b.videoUrl.trim();
    if (b.sizeMb !== undefined && Number(b.sizeMb) > 0) title.sizeMb = Number(b.sizeMb);
    if (typeof b.isFree === 'boolean') title.isFree = b.isFree;
    if (typeof b.isFeatured === 'boolean') title.isFeatured = b.isFeatured;
    if (typeof b.status === 'string') title.status = b.status as TitleItem['status'];
    if (Array.isArray(b.seasons)) title.seasons = b.seasons;
    title.updatedAt = new Date().toISOString();

    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Edited title details: ${title.title}`,
      target: title.id,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ title });
  });

  app.delete('/api/admin/titles/:id', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const existing = db.titles.find((t) => t.id === req.params.id);
    if (!existing) return res.status(404).json({ error: 'Title not found' });
    db.titles = db.titles.filter((t) => t.id !== req.params.id);
    db.deletedTitleIds = Array.from(new Set([...(db.deletedTitleIds || []), req.params.id]));
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Deleted title: ${existing.title}`,
      target: req.params.id,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ ok: true });
  });

  // Admin: Movie Requests update (Pending -> Uploaded + admin message)
  app.patch('/api/admin/requests/:id', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const found = db.requests.find((r) => r.id === req.params.id);
    if (!found) return res.status(404).json({ error: 'Request not found' });
    if (req.body?.status === 'pending' || req.body?.status === 'uploaded') {
      found.status = req.body.status;
    }
    if (typeof req.body?.adminMessage === 'string') {
      found.adminMessage = req.body.adminMessage.trim();
    }
    found.updatedAt = new Date().toISOString();

    if (found.status === 'uploaded' && db.settings.activeNotifications) {
      db.notifications.unshift({
        id: `notif-req-${Date.now()}`,
        title: `Requested Movie Uploaded: ${found.movieName}`,
        titleFr: `Demande Publiée : ${found.movieName}`,
        message: found.adminMessage || `Now available with ${found.vjName}.`,
        messageFr: found.adminMessage || `Disponible maintenant avec ${found.vjName}.`,
        type: 'upload',
        createdAt: new Date().toISOString(),
      });
    }

    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Updated movie request (${found.status}): ${found.movieName}`,
      target: found.id,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ request: found });
  });

  // Admin: Subscribers & Devices
  app.get('/api/admin/subscribers', requireAdmin, (_req, res) => {
    const db = loadDb();
    const list = db.users.map((u) => ({
      ...sanitizeUser(u),
      activeStreams: pruneStaleStreams(db, u.id),
      downloadsCount: u.downloads.length,
    }));
    res.json({ subscribers: list });
  });

  app.post('/api/admin/subscribers/:id/revoke-sessions', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    db.activeStreams[req.params.id] = [];
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: 'Revoked active device sessions',
      target: req.params.id,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ ok: true });
  });

  // Admin: Transactions
  app.get('/api/admin/transactions', requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json({ transactions: db.transactions });
  });

  app.patch('/api/admin/transactions/:id', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const tx = db.transactions.find((t) => t.id === req.params.id);
    if (!tx) return res.status(404).json({ error: 'Transaction not found' });
    const nextStatus = req.body?.status;
    if (['success', 'pending', 'failed', 'refunded'].includes(nextStatus)) {
      tx.status = nextStatus;
    }
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Transaction ${tx.reference} set to ${tx.status}`,
      target: tx.id,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ transaction: tx });
  });

  // Admin: Broadcast Notification (supports target audience)
  app.post('/api/admin/notifications', requireAdmin, (req: AuthedRequest, res) => {
    const { title, titleFr, message, messageFr, type, audience } = req.body || {};
    if (typeof title !== 'string' || !title.trim() || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Title and message are required.' });
    }
    const db = loadDb();
    const item = {
      id: `notif-${Date.now()}`,
      title: title.trim(),
      titleFr: typeof titleFr === 'string' && titleFr.trim() ? titleFr.trim() : title.trim(),
      message: message.trim(),
      messageFr: typeof messageFr === 'string' && messageFr.trim() ? messageFr.trim() : message.trim(),
      type: (['upload', 'system', 'promo', 'account'].includes(type) ? type : 'promo') as 'promo',
      audience: typeof audience === 'string' ? audience : 'All Active Subscribers',
      createdAt: new Date().toISOString(),
    };
    db.notifications.unshift(item);
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Broadcast notification (${item.audience}): ${item.title}`,
      target: item.id,
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.status(201).json({ notification: item });
  });

  // Admin: Marketing & Promotions (Banners, Discount Codes, Campaigns)
  app.get('/api/admin/marketing', requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json({
      banners: db.banners,
      discountCodes: db.discountCodes,
      campaigns: db.campaigns,
    });
  });

  app.post('/api/admin/marketing/banners', requireAdmin, (req: AuthedRequest, res) => {
    const { title, subtitle, imageUrl, active } = req.body || {};
    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Banner title required.' });
    }
    const db = loadDb();
    const now = new Date().toISOString();
    const banner = {
      id: `ban-${crypto.randomUUID().slice(0, 8)}`,
      title: title.trim(),
      subtitle: typeof subtitle === 'string' && subtitle.trim() ? subtitle.trim() : 'Now Streaming on StreamFlix',
      imageUrl:
        typeof imageUrl === 'string' && imageUrl.trim()
          ? imageUrl.trim()
          : '/src/assets/images/hero_showcase_banner_1795980291676.jpg',
      active: active !== false,
      createdAt: now,
      updatedAt: now,
    };
    db.banners.unshift(banner);
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Created promotional banner: ${banner.title}`,
      target: banner.id,
      ipAddress: getClientIp(req),
      createdAt: now,
    });
    saveDb(db);
    res.status(201).json({ banner });
  });

  app.patch('/api/admin/marketing/banners/:id', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const found = db.banners.find((b) => b.id === req.params.id);
    if (!found) return res.status(404).json({ error: 'Banner not found' });
    if (typeof req.body?.active === 'boolean') found.active = req.body.active;
    if (typeof req.body?.title === 'string' && req.body.title.trim()) found.title = req.body.title.trim();
    if (typeof req.body?.subtitle === 'string') found.subtitle = req.body.subtitle.trim();
    found.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ banner: found });
  });

  app.post('/api/admin/marketing/discounts', requireAdmin, (req: AuthedRequest, res) => {
    const { code, discountPercent, maxUses, expiresAt } = req.body || {};
    const cleanCode = typeof code === 'string' ? code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') : '';
    const pct = Math.round(Number(discountPercent) || 0);
    if (cleanCode.length < 2 || pct < 1 || pct > 95) {
      return res.status(400).json({ error: 'Valid code and discount percent (1–95%) required.' });
    }
    const db = loadDb();
    if (db.discountCodes.some((d) => d.code.toUpperCase() === cleanCode)) {
      return res.status(409).json({ error: 'Discount code already exists.' });
    }
    const now = new Date().toISOString();
    const discount = {
      id: `disc-${crypto.randomUUID().slice(0, 8)}`,
      code: cleanCode,
      discountPercent: pct,
      usageCount: 0,
      maxUses: Math.max(1, Math.round(Number(maxUses) || 500)),
      expiresAt: typeof expiresAt === 'string' && expiresAt ? expiresAt : '2026-12-31',
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    db.discountCodes.unshift(discount);
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Created discount code ${discount.code} (${discount.discountPercent}% off)`,
      target: discount.id,
      ipAddress: getClientIp(req),
      createdAt: now,
    });
    saveDb(db);
    res.status(201).json({ discount });
  });

  app.patch('/api/admin/marketing/discounts/:id', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const found = db.discountCodes.find((d) => d.id === req.params.id);
    if (!found) return res.status(404).json({ error: 'Discount code not found' });
    if (typeof req.body?.active === 'boolean') found.active = req.body.active;
    found.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ discount: found });
  });

  app.post('/api/admin/marketing/campaigns', requireAdmin, (req: AuthedRequest, res) => {
    const { name, channel, startDate, endDate } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Campaign name required.' });
    }
    const db = loadDb();
    const campaign = {
      id: `cmp-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      channel: typeof channel === 'string' && channel.trim() ? channel.trim() : 'In-App Banner + Push',
      status: 'active' as const,
      reach: db.users.length * 12 + 240,
      conversions: Math.max(12, db.transactions.length),
      startDate: typeof startDate === 'string' && startDate ? startDate : new Date().toISOString().slice(0, 10),
      endDate: typeof endDate === 'string' && endDate ? endDate : '2027-01-31',
    };
    db.campaigns.unshift(campaign);
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Launched campaign: ${campaign.name}`,
      target: campaign.id,
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.status(201).json({ campaign });
  });

  // Admin: Customer Support Tickets & Canned Replies
  app.get('/api/admin/support', requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json({
      tickets: db.supportTickets,
      cannedReplies: db.cannedReplies,
    });
  });

  app.post('/api/admin/support/tickets', requireAdmin, (req: AuthedRequest, res) => {
    const { customerName, customerEmail, subject, category, message } = req.body || {};
    if (typeof subject !== 'string' || !subject.trim()) {
      return res.status(400).json({ error: 'Ticket subject required.' });
    }
    const db = loadDb();
    const now = new Date().toISOString();
    const ticketNum = `#${Math.floor(74825 + db.supportTickets.length + Math.random() * 500)}`;
    const ticket = {
      id: `tkt-${crypto.randomUUID().slice(0, 8)}`,
      ticketNumber: ticketNum,
      userId: 'admin-created',
      customerName: typeof customerName === 'string' && customerName.trim() ? customerName.trim() : 'Subscriber',
      customerEmail: typeof customerEmail === 'string' && customerEmail.trim() ? customerEmail.trim() : 'customer@streamflix.app',
      subject: subject.trim(),
      category: (['Downloads', 'Payments', 'Account & Devices', 'Streaming', 'Password Reset'].includes(category)
        ? category
        : 'Streaming') as 'Streaming',
      status: 'open' as const,
      slaHoursLeft: 6,
      messages: [
        {
          id: `tm-${Date.now()}`,
          senderRole: 'admin' as const,
          senderName: req.auth!.sub,
          text: typeof message === 'string' && message.trim() ? message.trim() : subject.trim(),
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    db.supportTickets.unshift(ticket);
    saveDb(db);
    res.status(201).json({ ticket });
  });

  app.patch('/api/admin/support/tickets/:id', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const ticket = db.supportTickets.find((t) => t.id === req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    const { status, replyText } = req.body || {};
    if (['open', 'in_progress', 'waiting', 'resolved'].includes(status)) {
      ticket.status = status;
      if (status === 'resolved') ticket.slaHoursLeft = 0;
    }
    if (typeof replyText === 'string' && replyText.trim()) {
      ticket.messages.push({
        id: `tm-${Date.now()}`,
        senderRole: 'admin',
        senderName: req.auth!.sub,
        text: replyText.trim(),
        createdAt: new Date().toISOString(),
      });
    }
    ticket.updatedAt = new Date().toISOString();
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Updated ticket ${ticket.ticketNumber} (${ticket.status})`,
      target: ticket.id,
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ ticket });
  });

  // Admin: Reset a Subscriber Password directly
  app.post('/api/admin/subscribers/:id/reset-password', requireAdmin, (req: AuthedRequest, res) => {
    const { newPassword } = req.body || {};
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ error: 'New customer password (min 6 chars) required.' });
    }
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) return res.status(404).json({ error: 'Subscriber not found' });
    user.passwordHash = hashPassword(newPassword);
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: 'Admin reset customer password',
      target: user.email,
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ ok: true, email: user.email });
  });

  // Admin: 3 Full-Access Personnel & Staff RBAC Management
  app.get('/api/admin/staff', requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json({
      staffUsers: db.staffUsers.map(sanitizeStaff),
      rolePermissions: db.rolePermissions,
      allPermissions: ALL_ADMIN_PERMISSIONS,
      fullAccessCount: db.staffUsers.filter((s) => s.fullAccess && s.active).length,
      maxFullAccess: 3,
      hasRecoveryKey: Boolean(db.adminRecoveryKeyHash),
    });
  });

  app.post('/api/admin/staff', requireAdmin, (req: AuthedRequest, res) => {
    const { name, email, username, password, role, fullAccess, twoFactorEnabled } = req.body || {};
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof email !== 'string' ||
      !email.includes('@') ||
      typeof username !== 'string' ||
      username.trim().length < 3 ||
      typeof password !== 'string' ||
      password.length < 6
    ) {
      return res.status(400).json({
        error: 'Name, valid email, username (min 3 chars), and password (min 6 chars) are required.',
      });
    }
    const db = loadDb();
    const wantFull = Boolean(fullAccess) || role === 'Owner';
    const currentFull = db.staffUsers.filter((s) => s.fullAccess && s.active).length;
    if (wantFull && currentFull >= 3) {
      return res.status(400).json({
        error: 'Maximum of 3 Full-Access Admin Personnel allowed. Disable Full Access on an existing slot first.',
      });
    }
    if (
      db.staffUsers.some(
        (s) =>
          s.email.toLowerCase() === email.trim().toLowerCase() ||
          s.username.toLowerCase() === username.trim().toLowerCase()
      )
    ) {
      return res.status(409).json({ error: 'Staff email or username already exists.' });
    }

    const assignedRole: StaffRole = ['Owner', 'Content Manager', 'Support Agent', 'Marketing Manager', 'Finance Manager'].includes(role)
      ? (role as StaffRole)
      : 'Content Manager';
    const now = new Date().toISOString();
    const staff: StoredStaffUser = {
      id: `staff-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      username: username.trim(),
      role: wantFull ? 'Owner' : assignedRole,
      fullAccess: wantFull,
      active: true,
      twoFactorEnabled: twoFactorEnabled !== false,
      permissions: wantFull ? [...ALL_ADMIN_PERMISSIONS] : [...(db.rolePermissions[assignedRole] || [])],
      passwordHash: hashPassword(password),
      createdAt: now,
      updatedAt: now,
    };
    db.staffUsers.push(staff);
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Added admin personnel: ${staff.name}`,
      target: staff.role,
      details: staff.fullAccess ? 'Assigned Full-Access Slot' : staff.role,
      ipAddress: getClientIp(req),
      createdAt: now,
    });
    saveDb(db);
    res.status(201).json({ staff: sanitizeStaff(staff) });
  });

  app.patch('/api/admin/staff/:id', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const target = db.staffUsers.find((s) => s.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Staff member not found' });

    const { role, fullAccess, active, twoFactorEnabled, name, email } = req.body || {};
    const nextFull = typeof fullAccess === 'boolean' ? fullAccess : target.fullAccess;
    const nextActive = typeof active === 'boolean' ? active : target.active;
    const otherFullCount = db.staffUsers.filter((s) => s.id !== target.id && s.fullAccess && s.active).length;

    if (nextFull && nextActive && otherFullCount >= 3) {
      return res.status(400).json({
        error: 'Limit reached: only 3 Full-Access Admin Personnel can hold active full-access slots simultaneously.',
      });
    }

    if (typeof name === 'string' && name.trim()) target.name = name.trim();
    if (typeof email === 'string' && email.includes('@')) target.email = email.trim().toLowerCase();
    if (['Owner', 'Content Manager', 'Support Agent', 'Marketing Manager', 'Finance Manager'].includes(role)) {
      target.role = role as StaffRole;
    }
    target.fullAccess = nextFull;
    target.active = nextActive;
    if (target.fullAccess) {
      target.role = 'Owner';
      target.permissions = [...ALL_ADMIN_PERMISSIONS];
    }
    if (typeof twoFactorEnabled === 'boolean') target.twoFactorEnabled = twoFactorEnabled;
    target.updatedAt = new Date().toISOString();

    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Updated staff privileges for ${target.name}`,
      target: target.role,
      details: target.fullAccess ? 'Full-Access Enabled' : 'Standard Role',
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ staff: sanitizeStaff(target) });
  });

  app.post('/api/admin/staff/:id/reset-password', requireAdmin, (req: AuthedRequest, res) => {
    const { newPassword } = req.body || {};
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    const db = loadDb();
    const target = db.staffUsers.find((s) => s.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Staff member not found' });
    target.passwordHash = hashPassword(newPassword);
    target.updatedAt = new Date().toISOString();
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Reset password for ${target.name}`,
      target: target.username,
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ ok: true });
  });

  app.delete('/api/admin/staff/:id', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    if (db.staffUsers.length <= 1) {
      return res.status(400).json({ error: 'Cannot delete the last remaining admin account.' });
    }
    const found = db.staffUsers.find((s) => s.id === req.params.id);
    if (!found) return res.status(404).json({ error: 'Staff member not found' });
    db.staffUsers = db.staffUsers.filter((s) => s.id !== req.params.id);
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Removed staff user ${found.name}`,
      target: found.email,
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ ok: true });
  });

  app.patch('/api/admin/role-permissions', requireAdmin, (req: AuthedRequest, res) => {
    const { role, permissions } = req.body || {};
    if (!['Owner', 'Content Manager', 'Support Agent', 'Marketing Manager', 'Finance Manager'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }
    if (!Array.isArray(permissions)) return res.status(400).json({ error: 'Permissions list required' });
    const db = loadDb();
    const cleanPerms = permissions.filter((p): p is string => ALL_ADMIN_PERMISSIONS.includes(String(p)));
    db.rolePermissions[role as StaffRole] = cleanPerms;
    for (const s of db.staffUsers) {
      if (s.role === role && !s.fullAccess) {
        s.permissions = [...cleanPerms];
      }
    }
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: 'Updated role permissions',
      target: role,
      details: `${cleanPerms.length} permissions active`,
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ rolePermissions: db.rolePermissions });
  });

  app.post('/api/admin/security/regenerate-recovery-key', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const recoveryKey = `SF-REC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    db.adminRecoveryKeyHash = hashPassword(recoveryKey);
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: 'Regenerated Admin Recovery Key',
      target: 'Security',
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ recoveryKey });
  });

  // Admin: Settings (Theme, Active Notifications, Subscription Deposit Contacts)
  app.patch('/api/admin/settings', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const b = req.body || {};
    if (['streamflix-red', 'midnight-cinema', 'emerald-vault', 'light-studio'].includes(b.theme)) {
      db.settings.theme = b.theme;
    }
    if (typeof b.activeNotifications === 'boolean') db.settings.activeNotifications = b.activeNotifications;
    if (typeof b.mtnMomoNumber === 'string' && b.mtnMomoNumber.trim()) db.settings.mtnMomoNumber = b.mtnMomoNumber.trim();
    if (typeof b.mtnAccountName === 'string' && b.mtnAccountName.trim()) db.settings.mtnAccountName = b.mtnAccountName.trim();
    if (typeof b.airtelMoneyNumber === 'string' && b.airtelMoneyNumber.trim()) db.settings.airtelMoneyNumber = b.airtelMoneyNumber.trim();
    if (typeof b.airtelAccountName === 'string' && b.airtelAccountName.trim()) db.settings.airtelAccountName = b.airtelAccountName.trim();
    if (typeof b.cardGatewayLabel === 'string' && b.cardGatewayLabel.trim()) db.settings.cardGatewayLabel = b.cardGatewayLabel.trim();
    if (typeof b.supportFacebook === 'string' && b.supportFacebook.trim()) db.settings.supportFacebook = b.supportFacebook.trim();
    if (typeof b.supportWhatsapp === 'string' && b.supportWhatsapp.trim()) db.settings.supportWhatsapp = b.supportWhatsapp.trim();
    if (typeof b.supportEmail === 'string' && b.supportEmail.trim()) db.settings.supportEmail = b.supportEmail.trim();
    if (typeof b.supportTiktok === 'string' && b.supportTiktok.trim()) db.settings.supportTiktok = b.supportTiktok.trim();
    if (typeof b.supportInstagram === 'string' && b.supportInstagram.trim()) db.settings.supportInstagram = b.supportInstagram.trim();

    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: 'Updated platform settings / theme / deposit contacts',
      target: 'AppSettings',
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ settings: db.settings });
  });

  // Admin: Change Admin Username & Password
  app.post('/api/admin/settings/credentials', requireAdmin, (req: AuthedRequest, res) => {
    const { currentPassword, newUsername, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof newUsername !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({ error: 'All fields are required.' });
    }
    if (newUsername.trim().length < 3 || newPassword.length < 6) {
      return res.status(400).json({ error: 'New username (min 3 chars) and password (min 6 chars) required.' });
    }
    const db = loadDb();
    const envPass = process.env.ADMIN_PASSWORD;
    if (envPass && envPass.trim().length > 0) {
      if (currentPassword !== envPass) {
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }
    } else if (db.adminCredentials) {
      if (!verifyPassword(currentPassword, db.adminCredentials.passwordHash)) {
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }
    }

    db.adminCredentials = {
      username: newUsername.trim(),
      passwordHash: hashPassword(newPassword),
      updatedAt: new Date().toISOString(),
    };
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: newUsername.trim(),
      action: 'Admin username and password changed',
      target: 'AdminCredentials',
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    const token = signToken({ sub: newUsername.trim(), role: 'admin' });
    res.json({ token, username: newUsername.trim() });
  });

  const httpServer = http.createServer(app);

  // Vite dev middleware or production static files
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const mod = await vite.transformRequest('/@vite/client');
        if (!mod) return next();
        const patched = mod.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled */'
          )
          .replace(/throw new SendBeforeConnectError\([^)]*\);/g, 'return;');
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`StreamFlix server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
