import {
  AdminCrewProfile,
  AdminSettings,
  CrewAreaOption,
  CrewScheduleRecord,
  CrewStatus,
  PublicCrewProfile,
  SessionUser,
} from '@/data/crewSchedule';
import {
  FixBookingRecord,
  FixBookingSubmitInput,
  PengajuanRecord,
  PengajuanSubmitInput,
  WorkspaceSettings,
} from '@/types/booking';

export type PublicStateResponse = {
  crews: PublicCrewProfile[];
  schedules: Record<string, CrewScheduleRecord>;
  settings: AdminSettings;
};

export type AuthStatusResponse = {
  adminConfigured: boolean;
};

export type LoginResponse = {
  token: string;
  user: SessionUser;
};

export class WorkspaceApiError extends Error {
  googleAuthExpired?: boolean;

  constructor(message: string, googleAuthExpired?: boolean) {
    super(message);
    this.googleAuthExpired = googleAuthExpired;
  }
}

async function requestJson<T>(
  url: string,
  options?: RequestInit & { token?: string | null; adminToken?: string | null },
): Promise<T> {
  const headers = new Headers(options?.headers);
  if (options?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (options?.token) {
    headers.set('Authorization', `Bearer ${options.token}`);
  }
  if (options?.adminToken) {
    headers.set('X-Admin-Token', options.adminToken);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers,
    });
  } catch {
    throw new WorkspaceApiError('Tidak dapat terhubung ke server. Periksa koneksi atau muat ulang halaman.');
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    throw new WorkspaceApiError(
      `Server backend (/api) tidak merespons di domain "${host}" (HTTP ${res.status}). Pastikan Anda membuka aplikasi dari link server aktif atau jalankan backend Node.`,
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    googleAuthExpired?: boolean;
  } & T;
  if (!res.ok) {
    throw new WorkspaceApiError(
      data.error || `Terjadi kendala saat menghubungi server (HTTP ${res.status}).`,
      data.googleAuthExpired,
    );
  }
  return data;
}

export function fetchPublicState() {
  return requestJson<PublicStateResponse>('/api/public/state');
}

export function fetchAuthStatus() {
  return requestJson<AuthStatusResponse>('/api/auth/status');
}

export function bootstrapAdminAccount(email: string, password: string) {
  return requestJson<LoginResponse>('/api/auth/admin/bootstrap', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function loginAdmin(email: string, password: string) {
  return requestJson<LoginResponse>('/api/auth/admin/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function loginAdminWithGoogle(googleToken: string, idToken?: string) {
  return requestJson<LoginResponse>('/api/auth/admin/google', {
    method: 'POST',
    token: googleToken,
    body: JSON.stringify({ idToken }),
  });
}

export function loginCrew(username: string, password: string) {
  return requestJson<LoginResponse>('/api/auth/crew/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function updateScheduleEntry(
  token: string,
  payload: {
    date: string;
    crewId: string;
    status: CrewStatus | 'unset';
    area: CrewAreaOption;
    note: string;
  },
) {
  return requestJson<{ schedules: Record<string, CrewScheduleRecord> }>(
    '/api/schedules',
    {
      method: 'PUT',
      token,
      body: JSON.stringify(payload),
    },
  );
}

export function batchUpdateSchedules(
  token: string,
  date: string,
  status: CrewStatus | 'unset',
) {
  return requestJson<{ schedules: Record<string, CrewScheduleRecord> }>(
    '/api/schedules/batch',
    {
      method: 'POST',
      token,
      body: JSON.stringify({ date, status }),
    },
  );
}

export function fetchAdminCrews(token: string) {
  return requestJson<{ crews: AdminCrewProfile[] }>('/api/admin/crews', {
    token,
  });
}

export function createCrewAccount(
  token: string,
  payload: {
    crewName: string;
    username: string;
    password: string;
    defaultArea: CrewAreaOption;
  },
) {
  return requestJson<{
    crews: AdminCrewProfile[];
    publicCrews: PublicCrewProfile[];
  }>('/api/admin/crews', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
}

export function updateCrewAccount(
  token: string,
  crewId: string,
  payload: {
    crewName?: string;
    username?: string;
    defaultArea?: CrewAreaOption;
    active?: boolean;
    password?: string;
  },
) {
  return requestJson<{
    crews: AdminCrewProfile[];
    publicCrews: PublicCrewProfile[];
    schedules: Record<string, CrewScheduleRecord>;
  }>(`/api/admin/crews/${encodeURIComponent(crewId)}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(payload),
  });
}

export function deleteCrewAccount(token: string, crewId: string) {
  return requestJson<{
    crews: AdminCrewProfile[];
    publicCrews: PublicCrewProfile[];
    schedules: Record<string, CrewScheduleRecord>;
  }>(`/api/admin/crews/${encodeURIComponent(crewId)}`, {
    method: 'DELETE',
    token,
  });
}

export function saveAdminSettingsApi(token: string, settings: AdminSettings) {
  return requestJson<{ settings: AdminSettings }>('/api/admin/settings', {
    method: 'PUT',
    token,
    body: JSON.stringify(settings),
  });
}

export function resetSchedulesApi(token: string) {
  return requestJson<{ schedules: Record<string, CrewScheduleRecord> }>(
    '/api/admin/schedules/reset',
    {
      method: 'POST',
      token,
    },
  );
}

// Public Pengajuan & Fix Booking forms
export function submitPengajuanApi(payload: PengajuanSubmitInput) {
  return requestJson<{ entry: PengajuanRecord }>('/api/bookings/pengajuan', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function submitFixBookingApi(payload: FixBookingSubmitInput) {
  return requestJson<{ entry: FixBookingRecord }>('/api/bookings/fix-booking', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// Admin Booking & Google Workspace endpoints
export function fetchAdminBookingsApi(adminToken: string) {
  return requestJson<{
    pengajuan: PengajuanRecord[];
    fixBookings: FixBookingRecord[];
    workspace: WorkspaceSettings;
  }>('/api/admin/bookings', {
    token: adminToken,
  });
}

export function deleteAdminBookingApi(
  adminToken: string,
  type: 'pengajuan' | 'fix',
  id: string,
) {
  return requestJson<{
    pengajuan: PengajuanRecord[];
    fixBookings: FixBookingRecord[];
  }>(`/api/admin/bookings/${type}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token: adminToken,
  });
}

export function updateWorkspaceSettingsApi(
  adminToken: string,
  payload: { adminNotifyEmail?: string; unlinkSpreadsheet?: boolean },
) {
  return requestJson<{ workspace: WorkspaceSettings }>(
    '/api/admin/workspace/settings',
    {
      method: 'PUT',
      token: adminToken,
      body: JSON.stringify(payload),
    },
  );
}

export function createWorkspaceSheetApi(
  adminToken: string,
  googleToken: string,
  title?: string,
) {
  return requestJson<{ workspace: WorkspaceSettings }>(
    '/api/workspace/sheets/create',
    {
      method: 'POST',
      token: googleToken,
      adminToken,
      body: JSON.stringify({ title }),
    },
  );
}

export function linkWorkspaceSheetApi(
  adminToken: string,
  googleToken: string,
  spreadsheetInput: string,
) {
  return requestJson<{ workspace: WorkspaceSettings }>(
    '/api/workspace/sheets/link',
    {
      method: 'POST',
      token: googleToken,
      adminToken,
      body: JSON.stringify({ spreadsheetInput }),
    },
  );
}

export function syncWorkspaceSheetsApi(
  adminToken: string,
  googleToken: string,
) {
  return requestJson<{
    syncedPengajuanCount: number;
    syncedFixCount: number;
    pengajuan: PengajuanRecord[];
    fixBookings: FixBookingRecord[];
  }>('/api/workspace/sheets/sync', {
    method: 'POST',
    token: googleToken,
    adminToken,
    body: JSON.stringify({}),
  });
}

export function sendWorkspaceGmailNotifyApi(
  adminToken: string,
  googleToken: string,
  includeAllIfEmpty = false,
) {
  return requestJson<{
    sentTo: string;
    notifiedCount: number;
    pengajuan: PengajuanRecord[];
    fixBookings: FixBookingRecord[];
  }>('/api/workspace/gmail/notify', {
    method: 'POST',
    token: googleToken,
    adminToken,
    body: JSON.stringify({ includeAllIfEmpty }),
  });
}
