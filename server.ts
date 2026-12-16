import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

type CrewStatus = 'ready' | 'not_ready';
type CrewAreaOption = 'Solo Raya' | 'Yogyakarta' | 'Solo Raya & Yogyakarta';

type StoredCrewAccount = {
  crewId: string;
  crewName: string;
  username: string;
  defaultArea: CrewAreaOption;
  active: boolean;
  passwordHash?: string;
  isCore?: boolean;
};

type StoredScheduleRecord = {
  id: string;
  date: string;
  crewId: string;
  crewName: string;
  status: CrewStatus;
  area: CrewAreaOption;
  note?: string;
  updatedAt: string;
  updatedBy: string;
};

type TarifChoice = 'A' | 'B';

type StoredPengajuanRecord = {
  id: string;
  namaLengkap: string;
  whatsapp: string;
  tanggalWisuda: string;
  hariWisuda: string;
  durasiJam: number;
  pilihanTarif: TarifChoice;
  pilihanTarifLabel: string;
  area?: string;
  crewPilihan?: string;
  catatan?: string;
  submittedDate: string;
  submittedTime: string;
  createdAt: string;
  syncedToSheet: boolean;
  syncedAt?: string;
  emailNotified: boolean;
  notifiedAt?: string;
};

type StoredFixBookingRecord = {
  id: string;
  namaPengisi: string;
  nomorPengisi: string;
  tanggalBooking: string;
  hariBooking: string;
  jamMulai: string;
  jamSelesai: string;
  pembayaranDp: number;
  crewPilihan?: string;
  area?: string;
  catatan?: string;
  tanggalInputOtomatis: string;
  jamInputOtomatis: string;
  createdAt: string;
  syncedToSheet: boolean;
  syncedAt?: string;
  emailNotified: boolean;
  notifiedAt?: string;
};

type StoredWorkspaceSettings = {
  spreadsheetId?: string;
  spreadsheetTitle?: string;
  spreadsheetUrl?: string;
  pengajuanSheetName?: string;
  fixBookingSheetName?: string;
  adminNotifyEmail?: string;
};

type StoredSettings = {
  tallyUrl: string;
  whatsappNumber: string;
};

type ServerStore = {
  adminPasswordHash?: string;
  crews: StoredCrewAccount[];
  schedules: Record<string, StoredScheduleRecord>;
  settings: StoredSettings;
  workspace: StoredWorkspaceSettings;
  bookings: {
    pengajuan: StoredPengajuanRecord[];
    fixBookings: StoredFixBookingRecord[];
  };
};

type SessionUser =
  | {
      role: 'admin';
      email: string;
      displayName: string;
    }
  | {
      role: 'crew';
      crewId: string;
      crewName: string;
      username: string;
    };

type AuthedRequest = Request & {
  sessionUser?: SessionUser;
};

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'riekedevif@gmail.com').trim().toLowerCase();
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function loadOAuthAppMeta(): {
  clientId: string | null;
  projectNumber: string | null;
  apiKey: string | null;
} {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return { clientId: null, projectNumber: null, apiKey: null };
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      oAuthClientId?: string;
      messagingSenderId?: string;
      apiKey?: string;
    };
    return {
      clientId:
        typeof raw.oAuthClientId === 'string' && raw.oAuthClientId.trim()
          ? raw.oAuthClientId.trim()
          : null,
      projectNumber:
        typeof raw.messagingSenderId === 'string' && raw.messagingSenderId.trim()
          ? raw.messagingSenderId.trim()
          : null,
      apiKey:
        typeof raw.apiKey === 'string' && raw.apiKey.trim()
          ? raw.apiKey.trim()
          : null,
    };
  } catch {
    return { clientId: null, projectNumber: null, apiKey: null };
  }
}

const OAUTH_APP_META = loadOAuthAppMeta();

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

const VALID_AREAS: CrewAreaOption[] = [
  'Solo Raya',
  'Yogyakarta',
  'Solo Raya & Yogyakarta',
];

function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildDefaultCrews(): StoredCrewAccount[] {
  return [
    {
      crewId: 'gm1',
      crewName: 'Crew GM 1',
      username: 'CrewGM1',
      defaultArea: 'Solo Raya & Yogyakarta',
      active: true,
      isCore: true,
    },
    {
      crewId: 'gm2',
      crewName: 'Crew GM 2',
      username: 'CrewGM2',
      defaultArea: 'Solo Raya & Yogyakarta',
      active: true,
      isCore: true,
    },
    {
      crewId: 'gm3',
      crewName: 'Crew GM 3',
      username: 'CrewGM3',
      defaultArea: 'Solo Raya & Yogyakarta',
      active: true,
      isCore: true,
    },
  ];
}

function buildDefaultSchedules(): Record<string, StoredScheduleRecord> {
  const today = new Date();
  const seed: Record<string, StoredScheduleRecord> = {};
  const nowIso = today.toISOString();

  const makeRecord = (
    offsetDays: number,
    crewId: string,
    crewName: string,
    status: CrewStatus,
    area: CrewAreaOption,
    note?: string,
  ) => {
    const d = new Date(today);
    d.setDate(today.getDate() + offsetDays);
    const dateKey = toDateKey(d);
    const id = `${dateKey}_${crewId}`;
    seed[id] = {
      id,
      date: dateKey,
      crewId,
      crewName,
      status,
      area,
      note,
      updatedAt: nowIso,
      updatedBy: 'system',
    };
  };

  makeRecord(1, 'gm1', 'Crew GM 1', 'ready', 'Solo Raya', 'Siap pagi - sore');
  makeRecord(1, 'gm2', 'Crew GM 2', 'ready', 'Yogyakarta', 'Area UGM / UNY / sekitar');
  makeRecord(1, 'gm3', 'Crew GM 3', 'not_ready', 'Solo Raya & Yogyakarta', 'Sudah terjadwal');

  makeRecord(2, 'gm1', 'Crew GM 1', 'ready', 'Solo Raya & Yogyakarta');
  makeRecord(2, 'gm2', 'Crew GM 2', 'not_ready', 'Yogyakarta', 'Libur pribadi');
  makeRecord(2, 'gm3', 'Crew GM 3', 'ready', 'Solo Raya', 'Siap area UNS / UMS');

  makeRecord(4, 'gm1', 'Crew GM 1', 'not_ready', 'Solo Raya', 'Booked');
  makeRecord(4, 'gm2', 'Crew GM 2', 'not_ready', 'Yogyakarta', 'Booked');
  makeRecord(4, 'gm3', 'Crew GM 3', 'ready', 'Solo Raya & Yogyakarta', '1 slot tersisa');

  makeRecord(6, 'gm1', 'Crew GM 1', 'ready', 'Solo Raya & Yogyakarta');
  makeRecord(6, 'gm2', 'Crew GM 2', 'ready', 'Yogyakarta');
  makeRecord(6, 'gm3', 'Crew GM 3', 'ready', 'Solo Raya');

  return seed;
}

function loadStore(): ServerStore {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const defaultWorkspace: StoredWorkspaceSettings = {
    adminNotifyEmail: ADMIN_EMAIL,
  };

  if (!fs.existsSync(STORE_PATH)) {
    const initial: ServerStore = {
      crews: buildDefaultCrews(),
      schedules: buildDefaultSchedules(),
      settings: {
        tallyUrl: 'https://tally.so/r/6DkeJA',
        whatsappNumber: '6285865702681',
      },
      workspace: defaultWorkspace,
      bookings: {
        pengajuan: [],
        fixBookings: [],
      },
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }

  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerStore>;
    return {
      adminPasswordHash: parsed.adminPasswordHash,
      crews: Array.isArray(parsed.crews) && parsed.crews.length > 0 ? parsed.crews : buildDefaultCrews(),
      schedules: parsed.schedules && typeof parsed.schedules === 'object' ? parsed.schedules : buildDefaultSchedules(),
      settings: {
        tallyUrl: parsed.settings?.tallyUrl || 'https://tally.so/r/6DkeJA',
        whatsappNumber: parsed.settings?.whatsappNumber || '6285865702681',
      },
      workspace: {
        adminNotifyEmail: parsed.workspace?.adminNotifyEmail || ADMIN_EMAIL,
        spreadsheetId: parsed.workspace?.spreadsheetId,
        spreadsheetTitle: parsed.workspace?.spreadsheetTitle,
        spreadsheetUrl: parsed.workspace?.spreadsheetUrl,
        pengajuanSheetName: parsed.workspace?.pengajuanSheetName,
        fixBookingSheetName: parsed.workspace?.fixBookingSheetName,
      },
      bookings: {
        pengajuan: Array.isArray(parsed.bookings?.pengajuan) ? parsed.bookings.pengajuan : [],
        fixBookings: Array.isArray(parsed.bookings?.fixBookings) ? parsed.bookings.fixBookings : [],
      },
    };
  } catch {
    return {
      crews: buildDefaultCrews(),
      schedules: buildDefaultSchedules(),
      settings: {
        tallyUrl: 'https://tally.so/r/6DkeJA',
        whatsappNumber: '6285865702681',
      },
      workspace: defaultWorkspace,
      bookings: {
        pengajuan: [],
        fixBookings: [],
      },
    };
  }
}

let store: ServerStore = loadStore();

function saveStore(nextStore: ServerStore): void {
  store = nextStore;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexKey] = parts;
  if (!salt || !hexKey) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const storedBuf = Buffer.from(hexKey, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function verifyPlainSecret(input: string, envSecret: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(envSecret).digest();
  return crypto.timingSafeEqual(a, b);
}

function getCrewEnvPassword(crewId: string): string | undefined {
  if (crewId === 'gm1') return process.env.CREW_GM1_PASSWORD;
  if (crewId === 'gm2') return process.env.CREW_GM2_PASSWORD;
  if (crewId === 'gm3') return process.env.CREW_GM3_PASSWORD;
  return undefined;
}

function signToken(user: SessionUser): string {
  const payload = {
    user,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifyToken(token: string): SessionUser | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      user?: SessionUser;
      exp?: number;
    };
    if (!decoded.exp || Date.now() > decoded.exp || !decoded.user) {
      return null;
    }
    return decoded.user;
  } catch {
    return null;
  }
}

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + 5 * 60 * 1000 });
    next();
    return;
  }
  if (entry.count >= 25) {
    res.status(429).json({ error: 'Terlalu banyak percobaan login. Coba lagi beberapa menit.' });
    return;
  }
  entry.count += 1;
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  const sessionUser = verifyToken(token);
  if (!sessionUser) {
    res.status(401).json({ error: 'Sesi login telah berakhir. Silakan login ulang.' });
    return;
  }

  if (sessionUser.role === 'crew') {
    const crew = store.crews.find((c) => c.crewId === sessionUser.crewId && c.active);
    if (!crew) {
      res.status(403).json({ error: 'Akun crew tidak aktif atau tidak ditemukan.' });
      return;
    }
  }

  req.sessionUser = sessionUser;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.sessionUser?.role !== 'admin') {
      res.status(403).json({ error: 'Hanya Admin yang memiliki akses penuh untuk aksi ini.' });
      return;
    }
    next();
  });
}

function isValidDateKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidTimeKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{2}:\d{2}$/.test(value);
}

function isValidArea(value: unknown): value is CrewAreaOption {
  return typeof value === 'string' && VALID_AREAS.includes(value as CrewAreaOption);
}

function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidEmail(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) && trimmed.length <= 160;
}

function extractSpreadsheetId(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,120})/);
  const candidate = urlMatch ? urlMatch[1] : trimmed;
  if (/^[a-zA-Z0-9_-]{10,120}$/.test(candidate)) {
    return candidate;
  }
  return null;
}

function quoteSheetRange(sheetName: string, range: string): string {
  const safeName = sheetName.replace(/'/g, "''");
  return `'${safeName}'!${range}`;
}

function getIndonesianDayName(dateKey: string): string {
  const parsed = new Date(`${dateKey}T00:00:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    timeZone: 'Asia/Jakarta',
  }).format(parsed);
}

function getNowJakartaParts() {
  const now = new Date();
  const dateDisplay = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(now);
  const timeDisplay =
    new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta',
    }).format(now) + ' WIB';
  return {
    iso: now.toISOString(),
    dateDisplay,
    timeDisplay,
  };
}

function sanitizeHeaderField(value: string): string {
  return value.replace(/[\r\n]/g, ' ').trim();
}

function encodeMimeSubject(subject: string): string {
  const clean = sanitizeHeaderField(subject);
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

const bookingSubmitAttempts = new Map<string, { count: number; resetAt: number }>();

function checkBookingRateLimit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const entry = bookingSubmitAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    bookingSubmitAttempts.set(key, { count: 1, resetAt: now + 10 * 60 * 1000 });
    next();
    return;
  }
  if (entry.count >= 30) {
    res.status(429).json({ error: 'Terlalu banyak pengiriman dalam waktu singkat. Coba lagi sebentar.' });
    return;
  }
  entry.count += 1;
  next();
}

type GoogleWorkspaceRequest = AuthedRequest & {
  googleToken?: string;
};

function requireAdminWithGoogleToken(
  req: GoogleWorkspaceRequest,
  res: Response,
  next: NextFunction,
) {
  const adminTokenHeader = req.headers['x-admin-token'];
  const adminToken = typeof adminTokenHeader === 'string' ? adminTokenHeader.trim() : '';
  if (!adminToken) {
    res.status(401).json({ error: 'Sesi admin diperlukan.' });
    return;
  }

  const sessionUser = verifyToken(adminToken);
  if (!sessionUser || sessionUser.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Admin yang dapat mengakses fitur Google Workspace.' });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Silakan masuk dengan Google Workspace terlebih dahulu.',
      googleAuthExpired: true,
    });
    return;
  }

  const googleToken = authHeader.slice('Bearer '.length).trim();
  if (!googleToken || /[\r\n\s]/.test(googleToken)) {
    res.status(401).json({
      error: 'Token Google tidak valid.',
      googleAuthExpired: true,
    });
    return;
  }

  req.sessionUser = sessionUser;
  req.googleToken = googleToken;
  next();
}

function sanitizePublicCrews(crews: StoredCrewAccount[]) {
  return crews
    .filter((c) => c.active)
    .map((c) => ({
      crewId: c.crewId,
      crewName: c.crewName,
      username: c.username,
      defaultArea: c.defaultArea,
      active: c.active,
    }));
}

function sanitizeAdminCrews(crews: StoredCrewAccount[]) {
  return crews.map((c) => ({
    crewId: c.crewId,
    crewName: c.crewName,
    username: c.username,
    defaultArea: c.defaultArea,
    active: c.active,
    isCore: Boolean(c.isCore),
    hasPassword: Boolean(getCrewEnvPassword(c.crewId) || c.passwordHash),
  }));
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/public/state', (_req, res) => {
    res.json({
      crews: sanitizePublicCrews(store.crews),
      schedules: store.schedules,
      settings: store.settings,
    });
  });

  app.get('/api/auth/status', (_req, res) => {
    const envAdminPassword = process.env.ADMIN_PASSWORD;
    const adminConfigured = Boolean(
      (envAdminPassword && envAdminPassword.length > 0) || store.adminPasswordHash,
    );
    res.json({
      adminConfigured,
    });
  });

  app.post('/api/auth/admin/bootstrap', checkRateLimit, (req, res) => {
    const envAdminPassword = process.env.ADMIN_PASSWORD;
    if ((envAdminPassword && envAdminPassword.length > 0) || store.adminPasswordHash) {
      res.status(403).json({ error: 'Password Admin sudah dikonfigurasi.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (email !== ADMIN_EMAIL) {
      res.status(403).json({ error: 'Email tidak diizinkan sebagai Admin.' });
      return;
    }

    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password Admin harus 6–128 karakter.' });
      return;
    }

    const hash = hashPassword(password);
    saveStore({
      ...store,
      adminPasswordHash: hash,
    });

    const user: SessionUser = {
      role: 'admin',
      email: ADMIN_EMAIL,
      displayName: 'Admin Gradsmate',
    };
    res.json({
      token: signToken(user),
      user,
    });
  });

  app.post('/api/auth/admin/google', checkRateLimit, async (req, res) => {
    const authHeader = req.headers.authorization;
    const bodyToken = typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    const googleToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : bodyToken;

    if (
      (!googleToken && !idToken) ||
      (googleToken && /[\r\n\s]/.test(googleToken)) ||
      (idToken && /[\r\n\s]/.test(idToken))
    ) {
      res.status(400).json({ error: 'Token Google tidak valid.' });
      return;
    }

    try {
      let verifiedEmail = '';
      let isEmailVerified = false;
      let tokenVerifiedForProject = false;

      if (idToken && OAUTH_APP_META.apiKey) {
        const lookupRes = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(OAUTH_APP_META.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken }),
          },
        );

        if (lookupRes.ok) {
          const lookupData = (await lookupRes.json().catch(() => ({}))) as {
            users?: Array<{ email?: string; emailVerified?: boolean }>;
          };
          const fbUser = lookupData.users?.[0];
          if (fbUser?.email) {
            verifiedEmail = fbUser.email.trim().toLowerCase();
            isEmailVerified = Boolean(fbUser.emailVerified);
            tokenVerifiedForProject = true;
          }
        }
      }

      if (!tokenVerifiedForProject && googleToken) {
        const verifyRes = await fetch('https://oauth2.googleapis.com/tokeninfo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ access_token: googleToken }).toString(),
        });

        const info = (await verifyRes.json().catch(() => ({}))) as {
          email?: string;
          email_verified?: string | boolean;
          aud?: string;
          azp?: string;
        };

        if (!verifyRes.ok) {
          res.status(401).json({ error: 'Verifikasi akun Google gagal. Silakan coba lagi.' });
          return;
        }

        const clientMatches =
          (!OAUTH_APP_META.clientId && !OAUTH_APP_META.projectNumber) ||
          (OAUTH_APP_META.clientId &&
            (info.aud === OAUTH_APP_META.clientId || info.azp === OAUTH_APP_META.clientId)) ||
          (OAUTH_APP_META.projectNumber &&
            (String(info.aud || '').startsWith(`${OAUTH_APP_META.projectNumber}-`) ||
              String(info.azp || '').startsWith(`${OAUTH_APP_META.projectNumber}-`)));

        if (!clientMatches) {
          res.status(403).json({ error: 'Akun Google tidak terverifikasi untuk aplikasi ini.' });
          return;
        }

        verifiedEmail = typeof info.email === 'string' ? info.email.trim().toLowerCase() : '';
        isEmailVerified = info.email_verified === 'true' || info.email_verified === true;

        if (!verifiedEmail) {
          const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${googleToken}` },
          });
          if (userInfoRes.ok) {
            const profile = (await userInfoRes.json().catch(() => ({}))) as {
              email?: string;
              email_verified?: boolean;
            };
            verifiedEmail = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : '';
            isEmailVerified = Boolean(profile.email_verified);
          }
        }

        tokenVerifiedForProject = true;
      }

      if (!tokenVerifiedForProject || !isEmailVerified || !verifiedEmail) {
        res.status(403).json({ error: 'Akun Google tidak terverifikasi untuk aplikasi ini.' });
        return;
      }

      if (verifiedEmail !== ADMIN_EMAIL) {
        res.status(403).json({
          error: `Email ${verifiedEmail} tidak terdaftar sebagai Admin penuh.`,
        });
        return;
      }

      const user: SessionUser = {
        role: 'admin',
        email: ADMIN_EMAIL,
        displayName: 'Admin Gradsmate',
      };
      res.json({
        token: signToken(user),
        user,
      });
    } catch {
      res.status(502).json({ error: 'Gagal memverifikasi login Google.' });
    }
  });

  app.post('/api/auth/admin/login', checkRateLimit, (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email dan password wajib diisi.' });
      return;
    }

    if (email !== ADMIN_EMAIL) {
      res.status(401).json({ error: 'Email Admin tidak terdaftar.' });
      return;
    }

    const envAdminPassword = process.env.ADMIN_PASSWORD;
    let valid = false;
    if (envAdminPassword && envAdminPassword.length > 0) {
      valid = verifyPlainSecret(password, envAdminPassword);
    } else if (store.adminPasswordHash) {
      valid = verifyPasswordHash(password, store.adminPasswordHash);
    } else {
      res.status(400).json({ error: 'Password Admin belum diatur. Silakan buat password Admin terlebih dahulu.' });
      return;
    }

    if (!valid) {
      res.status(401).json({ error: 'Password Admin salah.' });
      return;
    }

    const user: SessionUser = {
      role: 'admin',
      email: ADMIN_EMAIL,
      displayName: 'Admin Gradsmate',
    };
    res.json({
      token: signToken(user),
      user,
    });
  });

  app.post('/api/auth/crew/login', checkRateLimit, (req, res) => {
    const usernameInput =
      typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!usernameInput || !password) {
      res.status(400).json({ error: 'Username crew dan password wajib diisi.' });
      return;
    }

    const crew = store.crews.find(
      (c) =>
        c.active &&
        (c.username.toLowerCase() === usernameInput || c.crewId.toLowerCase() === usernameInput),
    );

    if (!crew) {
      res.status(401).json({ error: 'Username crew tidak ditemukan atau sedang nonaktif.' });
      return;
    }

    const envCrewPass = getCrewEnvPassword(crew.crewId);
    let valid = false;
    if (crew.passwordHash) {
      valid = verifyPasswordHash(password, crew.passwordHash);
    }
    if (!valid && envCrewPass && envCrewPass.length > 0) {
      valid = verifyPlainSecret(password, envCrewPass);
    }

    if (!crew.passwordHash && (!envCrewPass || envCrewPass.length === 0)) {
      res.status(400).json({
        error: `Password untuk ${crew.username} belum diatur oleh Admin.`,
      });
      return;
    }

    if (!valid) {
      res.status(401).json({ error: 'Username atau password crew salah.' });
      return;
    }

    const user: SessionUser = {
      role: 'crew',
      crewId: crew.crewId,
      crewName: crew.crewName,
      username: crew.username,
    };
    res.json({
      token: signToken(user),
      user,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.sessionUser });
  });

  app.put('/api/schedules', requireAuth, (req: AuthedRequest, res) => {
    const sessionUser = req.sessionUser;
    if (!sessionUser) {
      res.status(401).json({ error: 'Sesi tidak valid.' });
      return;
    }

    const date = req.body?.date;
    const crewId = typeof req.body?.crewId === 'string' ? req.body.crewId.trim() : '';
    const status = req.body?.status;
    const area = req.body?.area;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 160) : '';

    if (!isValidDateKey(date)) {
      res.status(400).json({ error: 'Format tanggal tidak valid.' });
      return;
    }

    const targetCrew = store.crews.find((c) => c.crewId === crewId && c.active);
    if (!targetCrew) {
      res.status(404).json({ error: 'Crew tidak ditemukan.' });
      return;
    }

    if (sessionUser.role === 'crew' && sessionUser.crewId !== targetCrew.crewId) {
      res.status(403).json({
        error: `Kamu hanya dapat mengubah jadwal milik ${sessionUser.crewName}.`,
      });
      return;
    }

    if (status !== 'ready' && status !== 'not_ready' && status !== 'unset') {
      res.status(400).json({ error: 'Status jadwal tidak valid.' });
      return;
    }

    if (!isValidArea(area)) {
      res.status(400).json({ error: 'Area tidak valid.' });
      return;
    }

    const nextSchedules = { ...store.schedules };
    const id = `${date}_${targetCrew.crewId}`;

    if (status === 'unset') {
      delete nextSchedules[id];
    } else {
      nextSchedules[id] = {
        id,
        date,
        crewId: targetCrew.crewId,
        crewName: targetCrew.crewName,
        status,
        area,
        note,
        updatedAt: new Date().toISOString(),
        updatedBy: sessionUser.role === 'admin' ? sessionUser.email : sessionUser.username,
      };
    }

    saveStore({
      ...store,
      schedules: nextSchedules,
    });

    res.json({ schedules: store.schedules });
  });

  app.post('/api/schedules/batch', requireAdmin, (req: AuthedRequest, res) => {
    const date = req.body?.date;
    const status = req.body?.status;

    if (!isValidDateKey(date)) {
      res.status(400).json({ error: 'Format tanggal tidak valid.' });
      return;
    }
    if (status !== 'ready' && status !== 'not_ready' && status !== 'unset') {
      res.status(400).json({ error: 'Status tidak valid.' });
      return;
    }

    const nextSchedules = { ...store.schedules };
    const actor = req.sessionUser?.role === 'admin' ? req.sessionUser.email : 'admin';

    store.crews
      .filter((c) => c.active)
      .forEach((crew) => {
        const id = `${date}_${crew.crewId}`;
        if (status === 'unset') {
          delete nextSchedules[id];
        } else {
          const existing = nextSchedules[id];
          nextSchedules[id] = {
            id,
            date,
            crewId: crew.crewId,
            crewName: crew.crewName,
            status,
            area: existing?.area ?? crew.defaultArea,
            note: existing?.note ?? '',
            updatedAt: new Date().toISOString(),
            updatedBy: actor,
          };
        }
      });

    saveStore({
      ...store,
      schedules: nextSchedules,
    });

    res.json({ schedules: store.schedules });
  });

  app.get('/api/admin/crews', requireAdmin, (_req, res) => {
    res.json({ crews: sanitizeAdminCrews(store.crews) });
  });

  app.post('/api/admin/crews', requireAdmin, (req, res) => {
    const crewName = typeof req.body?.crewName === 'string' ? req.body.crewName.trim() : '';
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const defaultArea = req.body?.defaultArea;

    if (crewName.length < 2 || crewName.length > 40) {
      res.status(400).json({ error: 'Nama crew harus 2–40 karakter.' });
      return;
    }
    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
      res.status(400).json({ error: 'Username harus 3–32 karakter (huruf, angka, _, ., -).' });
      return;
    }
    if (password.length < 4 || password.length > 128) {
      res.status(400).json({ error: 'Password crew minimal 4 karakter.' });
      return;
    }
    if (!isValidArea(defaultArea)) {
      res.status(400).json({ error: 'Area default tidak valid.' });
      return;
    }

    const exists = store.crews.some(
      (c) => c.username.toLowerCase() === username.toLowerCase(),
    );
    if (exists) {
      res.status(409).json({ error: 'Username crew sudah digunakan.' });
      return;
    }

    const baseId = username.toLowerCase().replace(/[^a-z0-9]/g, '');
    let crewId = baseId || `crew${store.crews.length + 1}`;
    let counter = 1;
    while (store.crews.some((c) => c.crewId === crewId)) {
      crewId = `${baseId}${counter}`;
      counter += 1;
    }

    const nextCrew: StoredCrewAccount = {
      crewId,
      crewName,
      username,
      defaultArea,
      active: true,
      passwordHash: hashPassword(password),
      isCore: false,
    };

    const nextCrews = [...store.crews, nextCrew];
    saveStore({
      ...store,
      crews: nextCrews,
    });

    res.status(201).json({
      crews: sanitizeAdminCrews(store.crews),
      publicCrews: sanitizePublicCrews(store.crews),
    });
  });

  app.patch('/api/admin/crews/:crewId', requireAdmin, (req, res) => {
    const crewId = req.params.crewId;
    const idx = store.crews.findIndex((c) => c.crewId === crewId);
    if (idx === -1) {
      res.status(404).json({ error: 'Crew tidak ditemukan.' });
      return;
    }

    const current = store.crews[idx];
    const nextCrew: StoredCrewAccount = { ...current };

    if (typeof req.body?.crewName === 'string') {
      const name = req.body.crewName.trim();
      if (name.length < 2 || name.length > 40) {
        res.status(400).json({ error: 'Nama crew harus 2–40 karakter.' });
        return;
      }
      nextCrew.crewName = name;
    }

    if (typeof req.body?.username === 'string') {
      const username = req.body.username.trim();
      if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
        res.status(400).json({ error: 'Username harus 3–32 karakter (huruf, angka, _, ., -).' });
        return;
      }
      const conflict = store.crews.some(
        (c) => c.crewId !== crewId && c.username.toLowerCase() === username.toLowerCase(),
      );
      if (conflict) {
        res.status(409).json({ error: 'Username sudah digunakan crew lain.' });
        return;
      }
      nextCrew.username = username;
    }

    if (req.body?.defaultArea !== undefined) {
      if (!isValidArea(req.body.defaultArea)) {
        res.status(400).json({ error: 'Area default tidak valid.' });
        return;
      }
      nextCrew.defaultArea = req.body.defaultArea;
    }

    if (typeof req.body?.active === 'boolean') {
      nextCrew.active = req.body.active;
    }

    if (typeof req.body?.password === 'string' && req.body.password.length > 0) {
      if (req.body.password.length < 4 || req.body.password.length > 128) {
        res.status(400).json({ error: 'Password crew minimal 4 karakter.' });
        return;
      }
      nextCrew.passwordHash = hashPassword(req.body.password);
    }

    const nextCrews = [...store.crews];
    nextCrews[idx] = nextCrew;

    // Keep crewName synchronized in existing schedule records
    const nextSchedules = { ...store.schedules };
    Object.keys(nextSchedules).forEach((key) => {
      if (nextSchedules[key].crewId === crewId) {
        nextSchedules[key] = {
          ...nextSchedules[key],
          crewName: nextCrew.crewName,
        };
      }
    });

    saveStore({
      ...store,
      crews: nextCrews,
      schedules: nextSchedules,
    });

    res.json({
      crews: sanitizeAdminCrews(store.crews),
      publicCrews: sanitizePublicCrews(store.crews),
      schedules: store.schedules,
    });
  });

  app.delete('/api/admin/crews/:crewId', requireAdmin, (req, res) => {
    const crewId = req.params.crewId;
    const target = store.crews.find((c) => c.crewId === crewId);
    if (!target) {
      res.status(404).json({ error: 'Crew tidak ditemukan.' });
      return;
    }
    if (target.isCore) {
      res.status(400).json({ error: 'Crew utama (GM 1–3) tidak bisa dihapus, gunakan status nonaktif jika perlu.' });
      return;
    }

    const nextCrews = store.crews.filter((c) => c.crewId !== crewId);
    const nextSchedules = { ...store.schedules };
    Object.keys(nextSchedules).forEach((key) => {
      if (nextSchedules[key].crewId === crewId) {
        delete nextSchedules[key];
      }
    });

    saveStore({
      ...store,
      crews: nextCrews,
      schedules: nextSchedules,
    });

    res.json({
      crews: sanitizeAdminCrews(store.crews),
      publicCrews: sanitizePublicCrews(store.crews),
      schedules: store.schedules,
    });
  });

  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const tallyUrl = req.body?.tallyUrl;
    const whatsappRaw = typeof req.body?.whatsappNumber === 'string' ? req.body.whatsappNumber : '';
    const cleanWa = whatsappRaw.replace(/\D/g, '');

    if (!isValidHttpUrl(tallyUrl)) {
      res.status(400).json({ error: 'Link Tally harus diawali dengan https:// atau http://.' });
      return;
    }
    if (cleanWa.length < 9 || cleanWa.length > 16) {
      res.status(400).json({ error: 'Nomor WhatsApp harus 9–16 digit.' });
      return;
    }

    saveStore({
      ...store,
      settings: {
        tallyUrl: tallyUrl.trim(),
        whatsappNumber: cleanWa,
      },
    });

    res.json({ settings: store.settings });
  });

  app.post('/api/admin/schedules/reset', requireAdmin, (_req, res) => {
    saveStore({
      ...store,
      schedules: buildDefaultSchedules(),
    });
    res.json({ schedules: store.schedules });
  });

  // Public booking submissions (Form Pengajuan & Form Fix Booking)
  app.post('/api/bookings/pengajuan', checkBookingRateLimit, (req, res) => {
    const namaLengkap = typeof req.body?.namaLengkap === 'string' ? req.body.namaLengkap.trim() : '';
    const whatsappRaw = typeof req.body?.whatsapp === 'string' ? req.body.whatsapp.trim() : '';
    const whatsappDigits = whatsappRaw.replace(/\D/g, '');
    const tanggalWisuda = req.body?.tanggalWisuda;
    const durasiNum = Number(req.body?.durasiJam);
    const pilihanTarif = req.body?.pilihanTarif;
    const area = typeof req.body?.area === 'string' ? req.body.area.trim().slice(0, 60) : '';
    const crewPilihan =
      typeof req.body?.crewPilihan === 'string' ? req.body.crewPilihan.trim().slice(0, 60) : '';
    const catatan = typeof req.body?.catatan === 'string' ? req.body.catatan.trim().slice(0, 500) : '';

    if (namaLengkap.length < 2 || namaLengkap.length > 120) {
      res.status(400).json({ error: 'Nama lengkap pengisi harus 2–120 karakter.' });
      return;
    }
    if (whatsappDigits.length < 9 || whatsappDigits.length > 16) {
      res.status(400).json({ error: 'Nomor WhatsApp aktif harus 9–16 digit.' });
      return;
    }
    if (!isValidDateKey(tanggalWisuda)) {
      res.status(400).json({ error: 'Tanggal wisuda tidak valid.' });
      return;
    }
    if (!Number.isFinite(durasiNum) || durasiNum < 1 || durasiNum > 24) {
      res.status(400).json({ error: 'Durasi pendampingan harus antara 1 sampai 24 jam.' });
      return;
    }
    if (pilihanTarif !== 'A' && pilihanTarif !== 'B') {
      res.status(400).json({ error: 'Pilihan tarif harus A (Tarif Normal) atau B (Pengajuan Tarif Khusus).' });
      return;
    }

    const nowParts = getNowJakartaParts();
    const hariWisuda = getIndonesianDayName(tanggalWisuda);
    const entry: StoredPengajuanRecord = {
      id: `PGJ-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      namaLengkap,
      whatsapp: whatsappDigits,
      tanggalWisuda,
      hariWisuda,
      durasiJam: Math.round(durasiNum * 10) / 10,
      pilihanTarif,
      pilihanTarifLabel:
        pilihanTarif === 'A' ? 'A. Tarif Normal' : 'B. Pengajuan Tarif Khusus',
      area: area || undefined,
      crewPilihan: crewPilihan || undefined,
      catatan: catatan || undefined,
      submittedDate: nowParts.dateDisplay,
      submittedTime: nowParts.timeDisplay,
      createdAt: nowParts.iso,
      syncedToSheet: false,
      emailNotified: false,
    };

    saveStore({
      ...store,
      bookings: {
        ...store.bookings,
        pengajuan: [entry, ...store.bookings.pengajuan].slice(0, 500),
      },
    });

    res.status(201).json({ entry });
  });

  app.post('/api/bookings/fix-booking', checkBookingRateLimit, (req, res) => {
    const confirmedWithAdmin = req.body?.confirmedWithAdmin === true;
    const namaPengisi = typeof req.body?.namaPengisi === 'string' ? req.body.namaPengisi.trim() : '';
    const nomorRaw = typeof req.body?.nomorPengisi === 'string' ? req.body.nomorPengisi.trim() : '';
    const nomorDigits = nomorRaw.replace(/\D/g, '');
    const tanggalBooking = req.body?.tanggalBooking;
    const jamMulai = req.body?.jamMulai;
    const jamSelesai = req.body?.jamSelesai;
    const pembayaranDp = Number(req.body?.pembayaranDp);
    const crewPilihan =
      typeof req.body?.crewPilihan === 'string' ? req.body.crewPilihan.trim().slice(0, 60) : '';
    const area = typeof req.body?.area === 'string' ? req.body.area.trim().slice(0, 60) : '';
    const catatan = typeof req.body?.catatan === 'string' ? req.body.catatan.trim().slice(0, 500) : '';

    if (!confirmedWithAdmin) {
      res.status(400).json({ error: 'Konfirmasi dengan Admin via WhatsApp terlebih dahulu sebelum mengisi Fix Booking.' });
      return;
    }
    if (namaPengisi.length < 2 || namaPengisi.length > 120) {
      res.status(400).json({ error: 'Nama pengisi harus 2–120 karakter.' });
      return;
    }
    if (nomorDigits.length < 9 || nomorDigits.length > 16) {
      res.status(400).json({ error: 'Nomor pengisi harus 9–16 digit.' });
      return;
    }
    if (!isValidDateKey(tanggalBooking)) {
      res.status(400).json({ error: 'Tanggal booking tidak valid.' });
      return;
    }
    if (!isValidTimeKey(jamMulai) || !isValidTimeKey(jamSelesai) || jamSelesai <= jamMulai) {
      res.status(400).json({ error: 'Jam selesai harus lebih akhir dari jam mulai.' });
      return;
    }
    if (!Number.isFinite(pembayaranDp) || pembayaranDp < 0 || pembayaranDp > 100_000_000) {
      res.status(400).json({ error: 'Nominal pembayaran DP tidak valid.' });
      return;
    }

    const nowParts = getNowJakartaParts();
    const hariBooking = getIndonesianDayName(tanggalBooking);
    const entry: StoredFixBookingRecord = {
      id: `FIX-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      namaPengisi,
      nomorPengisi: nomorDigits,
      tanggalBooking,
      hariBooking,
      jamMulai,
      jamSelesai,
      pembayaranDp: Math.round(pembayaranDp),
      crewPilihan: crewPilihan || undefined,
      area: area || undefined,
      catatan: catatan || undefined,
      tanggalInputOtomatis: nowParts.dateDisplay,
      jamInputOtomatis: nowParts.timeDisplay,
      createdAt: nowParts.iso,
      syncedToSheet: false,
      emailNotified: false,
    };

    saveStore({
      ...store,
      bookings: {
        ...store.bookings,
        fixBookings: [entry, ...store.bookings.fixBookings].slice(0, 500),
      },
    });

    res.status(201).json({ entry });
  });

  // Admin booking data & workspace settings
  app.get('/api/admin/bookings', requireAdmin, (_req, res) => {
    res.json({
      pengajuan: store.bookings.pengajuan,
      fixBookings: store.bookings.fixBookings,
      workspace: store.workspace,
    });
  });

  app.delete('/api/admin/bookings/:type/:id', requireAdmin, (req, res) => {
    const type = req.params.type;
    const id = req.params.id;
    if (type !== 'pengajuan' && type !== 'fix') {
      res.status(400).json({ error: 'Tipe data booking tidak valid.' });
      return;
    }

    const nextBookings = {
      pengajuan:
        type === 'pengajuan'
          ? store.bookings.pengajuan.filter((item) => item.id !== id)
          : store.bookings.pengajuan,
      fixBookings:
        type === 'fix'
          ? store.bookings.fixBookings.filter((item) => item.id !== id)
          : store.bookings.fixBookings,
    };

    saveStore({
      ...store,
      bookings: nextBookings,
    });

    res.json({
      pengajuan: store.bookings.pengajuan,
      fixBookings: store.bookings.fixBookings,
    });
  });

  app.put('/api/admin/workspace/settings', requireAdmin, (req, res) => {
    const nextNotify = req.body?.adminNotifyEmail;
    const unlinkSpreadsheet = req.body?.unlinkSpreadsheet === true;

    const nextWorkspace: StoredWorkspaceSettings = { ...store.workspace };

    if (nextNotify !== undefined) {
      if (!isValidEmail(nextNotify)) {
        res.status(400).json({ error: 'Email notifikasi admin tidak valid.' });
        return;
      }
      nextWorkspace.adminNotifyEmail = nextNotify.trim();
    }

    if (unlinkSpreadsheet) {
      delete nextWorkspace.spreadsheetId;
      delete nextWorkspace.spreadsheetTitle;
      delete nextWorkspace.spreadsheetUrl;
      delete nextWorkspace.pengajuanSheetName;
      delete nextWorkspace.fixBookingSheetName;
    }

    saveStore({
      ...store,
      workspace: nextWorkspace,
    });

    res.json({ workspace: store.workspace });
  });

  // Google Workspace proxy routes (Sheets & Gmail)
  app.post('/api/workspace/sheets/create', requireAdminWithGoogleToken, async (req: GoogleWorkspaceRequest, res) => {
    const token = req.googleToken!;
    const title =
      typeof req.body?.title === 'string' && req.body.title.trim().length >= 3
        ? req.body.title.trim().slice(0, 80)
        : 'GradsmateAssist - Data Pengajuan & Fix Booking';

    try {
      const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          properties: {
            title,
            locale: 'id_ID',
            timeZone: 'Asia/Jakarta',
          },
          sheets: [
            { properties: { title: 'Pengajuan' } },
            { properties: { title: 'Fix Booking' } },
          ],
        }),
      });

      const createData = (await createRes.json().catch(() => ({}))) as {
        spreadsheetId?: string;
        spreadsheetUrl?: string;
        properties?: { title?: string };
        error?: { message?: string };
      };

      if (createRes.status === 401) {
        res.status(401).json({
          error: 'Sesi Google Workspace berakhir. Silakan login ulang dengan Google.',
          googleAuthExpired: true,
        });
        return;
      }

      if (!createRes.ok || !createData.spreadsheetId) {
        res.status(createRes.status || 500).json({
          error: createData.error?.message || 'Gagal membuat Google Spreadsheet baru.',
        });
        return;
      }

      const spreadsheetId = createData.spreadsheetId;
      // Add structured header rows to both Pengajuan and Fix Booking tabs
      const headerRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: [
              {
                range: quoteSheetRange('Pengajuan', 'A1:K1'),
                values: [
                  [
                    'ID Pengajuan',
                    'Tanggal Input',
                    'Jam Input',
                    'Nama Lengkap Pengisi',
                    'Nomor WhatsApp',
                    'Tanggal Wisuda',
                    'Hari',
                    'Durasi (Jam)',
                    'Pilihan Tarif',
                    'Area / Crew',
                    'Catatan',
                  ],
                ],
              },
              {
                range: quoteSheetRange('Fix Booking', 'A1:K1'),
                values: [
                  [
                    'ID Fix Booking',
                    'Tanggal Input Otomatis',
                    'Jam Input Otomatis',
                    'Hari Otomatis',
                    'Tanggal Booking',
                    'Nama Pengisi',
                    'Nomor Pengisi',
                    'Jam Pendampingan',
                    'Pembayaran DP (Rp)',
                    'Crew / Area',
                    'Catatan',
                  ],
                ],
              },
            ],
          }),
        },
      );

      if (!headerRes.ok) {
        const errBody = (await headerRes.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        res.status(headerRes.status).json({
          error: errBody.error?.message || 'Spreadsheet terbuat, namun gagal menulis header kolom.',
        });
        return;
      }

      const nextWorkspace: StoredWorkspaceSettings = {
        ...store.workspace,
        spreadsheetId,
        spreadsheetTitle: createData.properties?.title || title,
        spreadsheetUrl:
          createData.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
        pengajuanSheetName: 'Pengajuan',
        fixBookingSheetName: 'Fix Booking',
      };

      saveStore({
        ...store,
        workspace: nextWorkspace,
      });

      res.json({ workspace: store.workspace });
    } catch {
      res.status(502).json({ error: 'Gagal terhubung ke Google Sheets API.' });
    }
  });

  app.post('/api/workspace/sheets/link', requireAdminWithGoogleToken, async (req: GoogleWorkspaceRequest, res) => {
    const token = req.googleToken!;
    const spreadsheetId = extractSpreadsheetId(req.body?.spreadsheetInput);

    if (!spreadsheetId) {
      res.status(400).json({ error: 'Link atau ID Google Spreadsheet tidak valid.' });
      return;
    }

    try {
      const metaRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title,spreadsheetUrl,sheets.properties.title`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const metaData = (await metaRes.json().catch(() => ({}))) as {
        properties?: { title?: string };
        spreadsheetUrl?: string;
        sheets?: Array<{ properties?: { title?: string } }>;
        error?: { message?: string };
      };

      if (metaRes.status === 401) {
        res.status(401).json({
          error: 'Sesi Google Workspace berakhir. Silakan login ulang dengan Google.',
          googleAuthExpired: true,
        });
        return;
      }

      if (!metaRes.ok) {
        res.status(metaRes.status || 400).json({
          error: metaData.error?.message || 'Tidak dapat mengakses Google Spreadsheet tersebut.',
        });
        return;
      }

      const existingTabs = (metaData.sheets || [])
        .map((s) => s.properties?.title)
        .filter((t): t is string => Boolean(t));

      const requests: Array<{ addSheet: { properties: { title: string } } }> = [];
      if (!existingTabs.includes('Pengajuan')) {
        requests.push({ addSheet: { properties: { title: 'Pengajuan' } } });
      }
      if (!existingTabs.includes('Fix Booking')) {
        requests.push({ addSheet: { properties: { title: 'Fix Booking' } } });
      }

      if (requests.length > 0) {
        await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ requests }),
        });

        // Write headers into newly created tabs
        const headerData: Array<{ range: string; values: string[][] }> = [];
        if (!existingTabs.includes('Pengajuan')) {
          headerData.push({
            range: quoteSheetRange('Pengajuan', 'A1:K1'),
            values: [
              [
                'ID Pengajuan',
                'Tanggal Input',
                'Jam Input',
                'Nama Lengkap Pengisi',
                'Nomor WhatsApp',
                'Tanggal Wisuda',
                'Hari',
                'Durasi (Jam)',
                'Pilihan Tarif',
                'Area / Crew',
                'Catatan',
              ],
            ],
          });
        }
        if (!existingTabs.includes('Fix Booking')) {
          headerData.push({
            range: quoteSheetRange('Fix Booking', 'A1:K1'),
            values: [
              [
                'ID Fix Booking',
                'Tanggal Input Otomatis',
                'Jam Input Otomatis',
                'Hari Otomatis',
                'Tanggal Booking',
                'Nama Pengisi',
                'Nomor Pengisi',
                'Jam Pendampingan',
                'Pembayaran DP (Rp)',
                'Crew / Area',
                'Catatan',
              ],
            ],
          });
        }
        if (headerData.length > 0) {
          await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                valueInputOption: 'USER_ENTERED',
                data: headerData,
              }),
            },
          );
        }
      }

      const nextWorkspace: StoredWorkspaceSettings = {
        ...store.workspace,
        spreadsheetId,
        spreadsheetTitle: metaData.properties?.title || 'Google Spreadsheet',
        spreadsheetUrl:
          metaData.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
        pengajuanSheetName: 'Pengajuan',
        fixBookingSheetName: 'Fix Booking',
      };

      saveStore({
        ...store,
        workspace: nextWorkspace,
      });

      res.json({ workspace: store.workspace });
    } catch {
      res.status(502).json({ error: 'Gagal menghubungkan ke Google Spreadsheet.' });
    }
  });

  app.post('/api/workspace/sheets/sync', requireAdminWithGoogleToken, async (req: GoogleWorkspaceRequest, res) => {
    const token = req.googleToken!;
    const spreadsheetId = extractSpreadsheetId(store.workspace.spreadsheetId);

    if (!spreadsheetId) {
      res.status(400).json({ error: 'Belum ada Google Spreadsheet yang ditautkan.' });
      return;
    }

    const pengajuanPending = store.bookings.pengajuan.filter((p) => !p.syncedToSheet);
    const fixPending = store.bookings.fixBookings.filter((f) => !f.syncedToSheet);

    if (pengajuanPending.length === 0 && fixPending.length === 0) {
      res.json({
        syncedPengajuanCount: 0,
        syncedFixCount: 0,
        pengajuan: store.bookings.pengajuan,
        fixBookings: store.bookings.fixBookings,
      });
      return;
    }

    try {
      // Read spreadsheet metadata first to verify actual tab names (avoiding blind hardcoded tab assumptions)
      const metaRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (metaRes.status === 401) {
        res.status(401).json({
          error: 'Sesi Google Workspace berakhir. Silakan masuk ulang dengan Google.',
          googleAuthExpired: true,
        });
        return;
      }

      const metaData = (await metaRes.json().catch(() => ({}))) as {
        sheets?: Array<{ properties?: { title?: string } }>;
        error?: { message?: string };
      };

      if (!metaRes.ok) {
        res.status(metaRes.status || 400).json({
          error: metaData.error?.message || 'Gagal membaca metadata Google Spreadsheet.',
        });
        return;
      }

      const tabNames = (metaData.sheets || [])
        .map((s) => s.properties?.title)
        .filter((t): t is string => Boolean(t));

      const pengajuanTab =
        tabNames.find((t) => t === (store.workspace.pengajuanSheetName || 'Pengajuan')) ||
        tabNames[0];
      const fixTab =
        tabNames.find((t) => t === (store.workspace.fixBookingSheetName || 'Fix Booking')) ||
        tabNames[0];

      if (!pengajuanTab || !fixTab) {
        res.status(400).json({ error: 'Spreadsheet tidak memiliki tab yang valid.' });
        return;
      }

      const nowIso = new Date().toISOString();

      if (pengajuanPending.length > 0) {
        const rows = pengajuanPending.map((item) => [
          item.id,
          item.submittedDate,
          item.submittedTime,
          item.namaLengkap,
          item.whatsapp,
          item.tanggalWisuda,
          item.hariWisuda,
          item.durasiJam,
          item.pilihanTarifLabel,
          [item.area, item.crewPilihan].filter(Boolean).join(' · ') || '-',
          item.catatan || '-',
        ]);

        const appendRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
            quoteSheetRange(pengajuanTab, 'A1'),
          )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ values: rows }),
          },
        );

        if (appendRes.status === 401) {
          res.status(401).json({
            error: 'Sesi Google Workspace berakhir. Silakan login ulang dengan Google.',
            googleAuthExpired: true,
          });
          return;
        }
        if (!appendRes.ok) {
          const err = (await appendRes.json().catch(() => ({}))) as { error?: { message?: string } };
          res.status(appendRes.status || 500).json({
            error: err.error?.message || 'Gagal menambahkan baris Pengajuan ke Google Sheets.',
          });
          return;
        }
      }

      if (fixPending.length > 0) {
        const rows = fixPending.map((item) => [
          item.id,
          item.tanggalInputOtomatis,
          item.jamInputOtomatis,
          item.hariBooking,
          item.tanggalBooking,
          item.namaPengisi,
          item.nomorPengisi,
          `${item.jamMulai} - ${item.jamSelesai}`,
          item.pembayaranDp,
          [item.crewPilihan, item.area].filter(Boolean).join(' · ') || '-',
          item.catatan || '-',
        ]);

        const appendRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
            quoteSheetRange(fixTab, 'A1'),
          )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ values: rows }),
          },
        );

        if (appendRes.status === 401) {
          res.status(401).json({
            error: 'Sesi Google Workspace berakhir. Silakan login ulang dengan Google.',
            googleAuthExpired: true,
          });
          return;
        }
        if (!appendRes.ok) {
          const err = (await appendRes.json().catch(() => ({}))) as { error?: { message?: string } };
          res.status(appendRes.status || 500).json({
            error: err.error?.message || 'Gagal menambahkan baris Fix Booking ke Google Sheets.',
          });
          return;
        }
      }

      const pendingPengajuanIds = new Set(pengajuanPending.map((p) => p.id));
      const pendingFixIds = new Set(fixPending.map((f) => f.id));

      saveStore({
        ...store,
        bookings: {
          pengajuan: store.bookings.pengajuan.map((item) =>
            pendingPengajuanIds.has(item.id)
              ? { ...item, syncedToSheet: true, syncedAt: nowIso }
              : item,
          ),
          fixBookings: store.bookings.fixBookings.map((item) =>
            pendingFixIds.has(item.id)
              ? { ...item, syncedToSheet: true, syncedAt: nowIso }
              : item,
          ),
        },
      });

      res.json({
        syncedPengajuanCount: pengajuanPending.length,
        syncedFixCount: fixPending.length,
        pengajuan: store.bookings.pengajuan,
        fixBookings: store.bookings.fixBookings,
      });
    } catch {
      res.status(502).json({ error: 'Gagal menyinkronkan data ke Google Sheets.' });
    }
  });

  app.post('/api/workspace/gmail/notify', requireAdminWithGoogleToken, async (req: GoogleWorkspaceRequest, res) => {
    const token = req.googleToken!;
    const recipient = sanitizeHeaderField(store.workspace.adminNotifyEmail || ADMIN_EMAIL);

    if (!isValidEmail(recipient)) {
      res.status(400).json({ error: 'Email penerima notifikasi admin tidak valid.' });
      return;
    }

    const pengajuanToNotify = store.bookings.pengajuan.filter((p) => !p.emailNotified);
    const fixToNotify = store.bookings.fixBookings.filter((f) => !f.emailNotified);
    const includeAllIfEmpty = req.body?.includeAllIfEmpty === true;

    const targetPengajuan =
      pengajuanToNotify.length > 0
        ? pengajuanToNotify
        : includeAllIfEmpty
          ? store.bookings.pengajuan.slice(0, 10)
          : [];
    const targetFix =
      fixToNotify.length > 0
        ? fixToNotify
        : includeAllIfEmpty
          ? store.bookings.fixBookings.slice(0, 10)
          : [];

    if (targetPengajuan.length === 0 && targetFix.length === 0) {
      res.status(400).json({ error: 'Belum ada data Pengajuan atau Fix Booking baru untuk dikirim.' });
      return;
    }

    const lines: string[] = [
      'Notifikasi Data Booking Baru - GradsmateAssist',
      '================================================',
      '',
    ];

    if (targetPengajuan.length > 0) {
      lines.push(`FORM PENGAJUAN (${targetPengajuan.length} data):`);
      targetPengajuan.forEach((p, idx) => {
        lines.push(
          `${idx + 1}. ${p.namaLengkap} (${p.whatsapp})`,
          `   Tanggal Wisuda : ${p.hariWisuda}, ${p.tanggalWisuda}`,
          `   Durasi         : ${p.durasiJam} jam`,
          `   Pilihan Tarif  : ${p.pilihanTarifLabel}`,
          `   Waktu Pengisian: ${p.submittedDate} ${p.submittedTime}`,
          '',
        );
      });
    }

    if (targetFix.length > 0) {
      lines.push(`FORM FIX BOOKING (${targetFix.length} data):`);
      targetFix.forEach((f, idx) => {
        lines.push(
          `${idx + 1}. ${f.namaPengisi} (${f.nomorPengisi})`,
          `   Hari & Tanggal : ${f.hariBooking}, ${f.tanggalBooking}`,
          `   Jam Pendamping : ${f.jamMulai} - ${f.jamSelesai}`,
          `   Pembayaran DP  : Rp ${f.pembayaranDp.toLocaleString('id-ID')}`,
          `   Input Otomatis : ${f.tanggalInputOtomatis} ${f.jamInputOtomatis}`,
          '',
        );
      });
    }

    if (store.workspace.spreadsheetUrl) {
      lines.push(`Buka Google Spreadsheet: ${store.workspace.spreadsheetUrl}`);
    }

    const subject = `Notif GradsmateAssist: ${targetPengajuan.length} Pengajuan & ${targetFix.length} Fix Booking`;
    const rawMime = [
      `To: ${recipient}`,
      `Subject: ${encodeMimeSubject(subject)}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      '',
      lines.join('\r\n'),
    ].join('\r\n');

    const encodedMessage = Buffer.from(rawMime, 'utf8').toString('base64url');

    try {
      const gmailRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw: encodedMessage }),
      });

      if (gmailRes.status === 401) {
        res.status(401).json({
          error: 'Sesi Google Workspace berakhir. Silakan masuk ulang dengan Google.',
          googleAuthExpired: true,
        });
        return;
      }

      if (!gmailRes.ok) {
        const err = (await gmailRes.json().catch(() => ({}))) as { error?: { message?: string } };
        res.status(gmailRes.status || 500).json({
          error: err.error?.message || 'Gagal mengirim notifikasi email via Gmail.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const notifiedPengajuanIds = new Set(targetPengajuan.map((p) => p.id));
      const notifiedFixIds = new Set(targetFix.map((f) => f.id));

      saveStore({
        ...store,
        bookings: {
          pengajuan: store.bookings.pengajuan.map((item) =>
            notifiedPengajuanIds.has(item.id)
              ? { ...item, emailNotified: true, notifiedAt: nowIso }
              : item,
          ),
          fixBookings: store.bookings.fixBookings.map((item) =>
            notifiedFixIds.has(item.id)
              ? { ...item, emailNotified: true, notifiedAt: nowIso }
              : item,
          ),
        },
      });

      res.json({
        sentTo: recipient,
        notifiedCount: targetPengajuan.length + targetFix.length,
        pengajuan: store.bookings.pengajuan,
        fixBookings: store.bookings.fixBookings,
      });
    } catch {
      res.status(502).json({ error: 'Gagal menghubungi Gmail API.' });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/') || req.originalUrl.startsWith('/api/')) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 400;
      res.status(status).json({ error: 'Permintaan tidak dapat diproses oleh server.' });
      return;
    }
    next(err);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GradsmateAssist server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
