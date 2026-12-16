import { FixBookingRecord, PengajuanRecord } from '@/types/booking';

export const TALLY_BOOKING_URL = 'https://tally.so/r/6DkeJA';
export const WHATSAPP_NUMBER = '6285865702681';

export function buildPengajuanSummaryText(data: PengajuanRecord): string {
  return (
    `Halo Admin GradsmateAssist, saya ingin konfirmasi Pengajuan pendampingan wisuda:\n\n` +
    `ID Pengajuan: ${data.id}\n` +
    `Nama Lengkap Pengisi: ${data.namaLengkap}\n` +
    `Nomor WhatsApp: ${data.whatsapp}\n` +
    `Tanggal Wisuda: ${data.hariWisuda}, ${data.tanggalWisuda}\n` +
    `Durasi Pendampingan: ${data.durasiJam} jam\n` +
    `Pilihan Tarif: ${data.pilihanTarifLabel}` +
    (data.area ? `\nArea: ${data.area}` : '') +
    (data.crewPilihan ? `\nCrew Pilihan: ${data.crewPilihan}` : '')
  );
}

export function buildFixBookingSummaryText(data: FixBookingRecord): string {
  return (
    `Halo Admin GradsmateAssist, saya sudah mengisi Form Fix Booking:\n\n` +
    `ID Fix Booking: ${data.id}\n` +
    `Nama Pengisi: ${data.namaPengisi}\n` +
    `Nomor Pengisi: ${data.nomorPengisi}\n` +
    `Hari & Tanggal Booking: ${data.hariBooking}, ${data.tanggalBooking}\n` +
    `Jam Pendampingan: ${data.jamMulai} - ${data.jamSelesai}\n` +
    `Pembayaran DP: Rp ${data.pembayaranDp.toLocaleString('id-ID')}\n` +
    `Waktu Input Otomatis: ${data.tanggalInputOtomatis} ${data.jamInputOtomatis}` +
    (data.crewPilihan ? `\nCrew Pilihan: ${data.crewPilihan}` : '') +
    (data.area ? `\nArea: ${data.area}` : '')
  );
}

export function buildWhatsAppUrl(
  message: string,
  whatsappNumber: string = WHATSAPP_NUMBER,
): string {
  const cleanNumber = whatsappNumber.replace(/\D/g, '') || WHATSAPP_NUMBER;
  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(message)}`;
}

export function sanitizeSafeHttpUrl(
  url: string | undefined,
  fallback: string = TALLY_BOOKING_URL,
): string {
  if (!url) return fallback;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}
