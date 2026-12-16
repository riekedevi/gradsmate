import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { NextFunction, Request, Response } from 'express';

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

type StoredSettings = {
  tallyUrl: string;
  whatsappNumber: string;
};

type ServerStore = {
  adminPasswordHash?: string;
  crews: StoredCrewAccount[];
  schedules: Record<string, StoredScheduleRecord>;
  settings: StoredSettings;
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

  if (!fs.existsSync(STORE_PATH)) {
    const initial: ServerStore = {
      crews: buildDefaultCrews(),
      schedules: buildDefaultSchedules(),
      settings: {
        tallyUrl: 'https://tally.so/r/6DkeJA',
        whatsappNumber: '6285865702681',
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
    };
  } catch {
    return {
      crews: buildDefaultCrews(),
      schedules: buildDefaultSchedules(),
      settings: {
        tallyUrl: 'https://tally.so/r/6DkeJA',
        whatsappNumber: '6285865702681',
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
      adminEmail: ADMIN_EMAIL,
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
      res.status(403).json({ error: `Hanya email ${ADMIN_EMAIL} yang diizinkan sebagai Admin.` });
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
        error: `Password untuk ${crew.username} belum diatur oleh Admin (${ADMIN_EMAIL}).`,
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
