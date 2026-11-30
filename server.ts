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
  hashPassword,
  isSubscriptionActive,
  loadDb,
  PLAN_CATALOG,
  pruneStaleStreams,
  sanitizeUser,
  saveDb,
  StoredUser,
  verifyPassword,
} from './src/server/store';
import type { PaymentMethod, PlanId, TitleItem } from './src/types';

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

  // Public catalog + settings
  app.get('/api/catalog', (_req, res) => {
    const db = loadDb();
    const published = db.titles.filter((t) => t.status === 'published');
    res.json({
      titles: published,
      settings: db.settings,
    });
  });

  // Customer Auth: Register
  app.post('/api/auth/register', (req, res) => {
    const { email, password, fullName, phone, language } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.includes('@') || password.length < 6) {
      return res.status(400).json({ error: 'Valid email and password (min 6 characters) are required.' });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const db = loadDb();
    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      email: normalizedEmail,
      fullName: typeof fullName === 'string' && fullName.trim() ? fullName.trim() : normalizedEmail.split('@')[0],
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
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: normalizedEmail,
      action: 'Customer registered',
      target: newUser.id,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    const token = signToken({ sub: newUser.id, role: 'user' });
    res.status(201).json({
      token,
      user: sanitizeUser(newUser),
      saveAccountNotice: true,
    });
  });

  // Customer Auth: Login
  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const db = loadDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const token = signToken({ sub: user.id, role: 'user' });
    res.json({ token, user: sanitizeUser(user) });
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

  // Subscriptions & Checkout (Mobile Money, Airtel Money, Card)
  app.post('/api/subscriptions/checkout', requireUser, (req: AuthedRequest, res) => {
    const { planId, paymentMethod, phoneOrLast4, autoRenew } = req.body || {};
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
      amountUsd: plan.amountUsd,
      amountLocal: plan.amountUgx,
      currency: 'UGX',
      paymentMethod: paymentMethod as PaymentMethod,
      phoneOrLast4: phoneOrLast4.trim(),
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
      action: `Subscription activated (${plan.label})`,
      target: txRef,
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

  // Playback Concurrency Lease (Max 5 simultaneous online streams)
  app.post('/api/playback/authorize', (req, res) => {
    const { titleId, deviceName, platform, sessionId } = req.body || {};
    const db = loadDb();
    const title = db.titles.find((t) => t.id === titleId);
    if (!title) return res.status(404).json({ error: 'Title not found' });

    const payload = verifyToken(extractBearer(req));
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

  // Offline Download Ledger (10 Movies + 10 Series Seasons per cycle)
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

  // Live Online Support Chat
  app.get('/api/chat', (req, res) => {
    const db = loadDb();
    const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : '';
    const payload = verifyToken(extractBearer(req));
    if (payload?.role === 'admin') {
      return res.json({ messages: db.chatMessages });
    }
    const messages = db.chatMessages.filter(
      (m) => m.sessionId === 'public-support' || (sessionId && m.sessionId === sessionId)
    );
    res.json({ messages });
  });

  app.post('/api/chat', (req, res) => {
    const { sessionId, text, senderName, senderEmail, asAdmin } = req.body || {};
    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Message text required' });
    }
    const db = loadDb();
    const payload = verifyToken(extractBearer(req));
    const isAdminSender = Boolean(asAdmin && payload?.role === 'admin');

    const msg = {
      id: `chat-${crypto.randomUUID().slice(0, 8)}`,
      sessionId: typeof sessionId === 'string' && sessionId ? sessionId : 'public-support',
      senderRole: isAdminSender ? ('admin' as const) : ('customer' as const),
      senderName: isAdminSender
        ? 'StreamFlix Admin'
        : typeof senderName === 'string' && senderName.trim()
        ? senderName.trim()
        : 'Customer',
      senderEmail: typeof senderEmail === 'string' ? senderEmail.trim() : undefined,
      text: text.trim().slice(0, 1000),
      createdAt: new Date().toISOString(),
    };
    db.chatMessages.push(msg);
    db.chatMessages = db.chatMessages.slice(-200);
    saveDb(db);
    res.status(201).json({ message: msg });
  });

  // ==================== ADMIN AUTH & CONTROLS ====================
  app.get('/api/admin/auth/status', (_req, res) => {
    const envPass = process.env.ADMIN_PASSWORD;
    if (envPass && envPass.trim().length > 0) {
      return res.json({ needsSetup: false, usingEnv: true });
    }
    const db = loadDb();
    res.json({ needsSetup: !db.adminCredentials, usingEnv: false });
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
    db.adminCredentials = {
      username: username.trim(),
      passwordHash: hashPassword(password),
      updatedAt: new Date().toISOString(),
    };
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: username.trim(),
      action: 'Initial admin credentials claimed',
      target: 'Admin Console',
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    const token = signToken({ sub: username.trim(), role: 'admin' });
    res.status(201).json({ token, username: username.trim() });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Username and password required.' });
    }
    const envPass = process.env.ADMIN_PASSWORD;
    const envUser = process.env.ADMIN_USERNAME || 'admin';
    if (envPass && envPass.trim().length > 0) {
      if (username.trim() === envUser && password === envPass) {
        const token = signToken({ sub: envUser, role: 'admin' });
        return res.json({ token, username: envUser });
      }
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    const db = loadDb();
    if (!db.adminCredentials) {
      return res.status(400).json({ error: 'Admin setup required first.' });
    }
    if (
      username.trim() !== db.adminCredentials.username ||
      !verifyPassword(password, db.adminCredentials.passwordHash)
    ) {
      return res.status(401).json({ error: 'Invalid admin username or password.' });
    }
    const token = signToken({ sub: db.adminCredentials.username, role: 'admin' });
    res.json({ token, username: db.adminCredentials.username });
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
      topTitles: [...db.titles]
        .sort((a, b) => b.views - a.views)
        .slice(0, 6)
        .map((t) => ({ id: t.id, title: t.title, vjName: t.vjName, views: t.views, type: t.type })),
      deviceMix: Array.from(deviceMap.entries()).map(([platform, count]) => ({ platform, count })),
      auditLogs: db.auditLogs.slice(0, 30),
    });
  });

  app.get('/api/admin/catalog', requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json({ titles: db.titles });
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

  // Admin: Broadcast Notification
  app.post('/api/admin/notifications', requireAdmin, (req: AuthedRequest, res) => {
    const { title, titleFr, message, messageFr, type } = req.body || {};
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
      createdAt: new Date().toISOString(),
    };
    db.notifications.unshift(item);
    db.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      actor: req.auth!.sub,
      action: `Broadcast notification: ${item.title}`,
      target: item.id,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.status(201).json({ notification: item });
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
        const patched = mod.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled */'
        );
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
