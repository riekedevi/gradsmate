import {
  AdminCrewProfile,
  AdminSettings,
  CrewAreaOption,
  CrewScheduleRecord,
  CrewStatus,
  PublicCrewProfile,
  SessionUser,
} from '@/data/crewSchedule';

export type PublicStateResponse = {
  crews: PublicCrewProfile[];
  schedules: Record<string, CrewScheduleRecord>;
  settings: AdminSettings;
};

export type AuthStatusResponse = {
  adminEmail: string;
  adminConfigured: boolean;
};

export type LoginResponse = {
  token: string;
  user: SessionUser;
};

async function requestJson<T>(
  url: string,
  options?: RequestInit & { token?: string | null },
): Promise<T> {
  const headers = new Headers(options?.headers);
  if (options?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (options?.token) {
    headers.set('Authorization', `Bearer ${options.token}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || 'Terjadi kendala saat menghubungi server.');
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
