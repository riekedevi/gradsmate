export const TALLY_BOOKING_URL = 'https://tally.so/r/6DkeJA';
export const WHATSAPP_NUMBER = '6285865702681';

export type BookingSummaryData = {
  graduateName: string;
  packageName: string;
  preferredCrew: string;
  area: string;
  bookingDate: string;
  dayLabel: string;
  startTime: string;
  endTime: string;
  needs: string;
};

export function buildBookingSummaryText(data: BookingSummaryData): string {
  return (
    `Halo GradsmateAssist, saya ingin mengajukan booking crew wisuda.\n\n` +
    `Nama wisudawan: ${data.graduateName.trim()}\n` +
    `Paket: ${data.packageName}\n` +
    `Crew pilihan: ${data.preferredCrew}\n` +
    `Area: ${data.area}\n` +
    `Tanggal: ${data.dayLabel || data.bookingDate}\n` +
    `Jam: ${data.startTime} - ${data.endTime}\n` +
    `Kebutuhan: ${data.needs.trim()}`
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
