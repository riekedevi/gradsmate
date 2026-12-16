export type TarifChoice = 'A' | 'B';

export type PengajuanRecord = {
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

export type FixBookingRecord = {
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

export type WorkspaceSettings = {
  spreadsheetId?: string;
  spreadsheetTitle?: string;
  spreadsheetUrl?: string;
  pengajuanSheetName?: string;
  fixBookingSheetName?: string;
  adminNotifyEmail?: string;
};

export type PengajuanSubmitInput = {
  namaLengkap: string;
  whatsapp: string;
  tanggalWisuda: string;
  durasiJam: number;
  pilihanTarif: TarifChoice;
  area?: string;
  crewPilihan?: string;
  catatan?: string;
};

export type FixBookingSubmitInput = {
  confirmedWithAdmin: boolean;
  namaPengisi: string;
  nomorPengisi: string;
  tanggalBooking: string;
  jamMulai: string;
  jamSelesai: string;
  pembayaranDp: number;
  crewPilihan?: string;
  area?: string;
  catatan?: string;
};
