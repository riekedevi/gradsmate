export type CrewId = string;
export type CrewName = string;
export type CrewStatus = 'ready' | 'not_ready';
export type DisplayCrewStatus = CrewStatus | 'unset';
export type CrewAreaOption = 'Solo Raya' | 'Yogyakarta' | 'Solo Raya & Yogyakarta';

export type PublicCrewProfile = {
  crewId: CrewId;
  crewName: CrewName;
  username: string;
  defaultArea: CrewAreaOption;
  active: boolean;
};

export type AdminCrewProfile = PublicCrewProfile & {
  isCore: boolean;
  hasPassword: boolean;
};

export type CrewScheduleRecord = {
  id: string;
  date: string;
  crewId: CrewId;
  crewName: CrewName;
  status: CrewStatus;
  area: CrewAreaOption;
  note?: string;
  updatedAt?: string;
};

export type CrewDayItem = {
  crewId: CrewId;
  crewName: CrewName;
  username: string;
  status: DisplayCrewStatus;
  area: CrewAreaOption;
  note?: string;
};

export type AdminSettings = {
  tallyUrl: string;
  whatsappNumber: string;
};

export type SessionUser =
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

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToKey(dateKey: string, delta: number): string {
  const date = new Date(`${dateKey}T00:00:00`);
  date.setDate(date.getDate() + delta);
  return toDateKey(date);
}

export function formatIndonesianDate(dateKey: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${dateKey}T00:00:00`));
}

export function formatMonthTitle(year: number, monthIndex: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, monthIndex, 1));
}

export function buildDayCrewItems(
  dateKey: string,
  recordsById: Record<string, CrewScheduleRecord>,
  crews: PublicCrewProfile[],
  crewFilter: string = 'Semua',
): {
  items: CrewDayItem[];
  daySummaryStatus: DisplayCrewStatus;
  readyCount: number;
} {
  const roster =
    crewFilter === 'Semua'
      ? crews
      : crews.filter((crew) => crew.crewId === crewFilter);

  const items: CrewDayItem[] = roster.map((crew) => {
    const record = recordsById[`${dateKey}_${crew.crewId}`];
    if (!record) {
      return {
        crewId: crew.crewId,
        crewName: crew.crewName,
        username: crew.username,
        status: 'unset',
        area: crew.defaultArea,
      };
    }

    return {
      crewId: crew.crewId,
      crewName: crew.crewName,
      username: crew.username,
      status: record.status,
      area: record.area,
      note: record.note,
    };
  });

  const readyCount = items.filter((item) => item.status === 'ready').length;
  const notReadyCount = items.filter((item) => item.status === 'not_ready').length;

  let daySummaryStatus: DisplayCrewStatus = 'unset';
  if (readyCount > 0) {
    daySummaryStatus = 'ready';
  } else if (notReadyCount === items.length && items.length > 0) {
    daySummaryStatus = 'not_ready';
  }

  return {
    items,
    daySummaryStatus,
    readyCount,
  };
}
