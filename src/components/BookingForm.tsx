import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  ExternalLink,
  FileText,
  MessageCircle,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import {
  TALLY_BOOKING_URL,
  buildFixBookingSummaryText,
  buildPengajuanSummaryText,
  buildWhatsAppUrl,
  sanitizeSafeHttpUrl,
} from '@/config/bookingLinks';
import { PublicCrewProfile } from '@/data/crewSchedule';
import { submitFixBookingApi, submitPengajuanApi } from '@/services/api';
import { FixBookingRecord, PengajuanRecord, TarifChoice } from '@/types/booking';

export type BookingPrefill = {
  packageName?: string;
  preferredCrew?: string;
  area?: string;
  bookingDate?: string;
  startTime?: string;
  endTime?: string;
  nonce: number;
};

type BookingFormProps = {
  prefill?: BookingPrefill | null;
  crews?: PublicCrewProfile[];
  tallyUrl?: string;
  whatsappNumber?: string;
};

type FormTab = 'pengajuan' | 'fix_booking';

type PengajuanValues = {
  namaLengkap: string;
  whatsapp: string;
  tanggalWisuda: string;
  durasiJam: string;
  pilihanTarif: TarifChoice;
  area: string;
  crewPilihan: string;
};

type FixBookingValues = {
  confirmedWithAdmin: boolean;
  namaPengisi: string;
  nomorPengisi: string;
  tanggalBooking: string;
  jamMulai: string;
  jamSelesai: string;
  pembayaranDp: string;
  area: string;
  crewPilihan: string;
  catatan: string;
};

function getToday() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${today.getFullYear()}-${month}-${day}`;
}

function formatDayAndDate(dateKey: string): { dayName: string; fullLabel: string } {
  if (!dateKey) return { dayName: '', fullLabel: '' };
  const date = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(date.getTime())) return { dayName: '', fullLabel: '' };
  const dayName = new Intl.DateTimeFormat('id-ID', { weekday: 'long' }).format(date);
  const fullLabel = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
  return { dayName, fullLabel };
}

function formatNowClock(): { dateText: string; timeText: string } {
  const now = new Date();
  return {
    dateText: new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Asia/Jakarta',
    }).format(now),
    timeText:
      new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Jakarta',
      }).format(now) + ' WIB',
  };
}

export function BookingForm({
  prefill,
  crews = [],
  tallyUrl,
  whatsappNumber,
}: BookingFormProps) {
  const activeTallyUrl = sanitizeSafeHttpUrl(tallyUrl, TALLY_BOOKING_URL);
  const [activeTab, setActiveTab] = useState<FormTab>('pengajuan');

  const [pengajuanValues, setPengajuanValues] = useState<PengajuanValues>({
    namaLengkap: '',
    whatsapp: '',
    tanggalWisuda: '',
    durasiJam: '',
    pilihanTarif: 'A',
    area: 'Solo Raya',
    crewPilihan: 'Bebas / Crew Ready',
  });

  const [fixValues, setFixValues] = useState<FixBookingValues>({
    confirmedWithAdmin: false,
    namaPengisi: '',
    nomorPengisi: '',
    tanggalBooking: '',
    jamMulai: '',
    jamSelesai: '',
    pembayaranDp: '',
    area: 'Solo Raya',
    crewPilihan: 'Bebas / Crew Ready',
    catatan: '',
  });

  const [nowClock, setNowClock] = useState(() => formatNowClock());
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [pengajuanResult, setPengajuanResult] = useState<PengajuanRecord | null>(null);
  const [fixResult, setFixResult] = useState<FixBookingRecord | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedTallyLink, setCopiedTallyLink] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowClock(formatNowClock());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!prefill) return;
    const defaultHours =
      prefill.packageName === 'Sweet Assist'
        ? '3'
        : prefill.packageName === 'Special Assist'
          ? '5'
          : prefill.packageName === 'Full Assist'
            ? '8'
            : undefined;

    setPengajuanValues((current) => ({
      ...current,
      tanggalWisuda: prefill.bookingDate ?? current.tanggalWisuda,
      durasiJam: defaultHours ?? current.durasiJam,
      area: prefill.area ?? current.area,
      crewPilihan: prefill.preferredCrew ?? current.crewPilihan,
    }));

    setFixValues((current) => ({
      ...current,
      tanggalBooking: prefill.bookingDate ?? current.tanggalBooking,
      area: prefill.area ?? current.area,
      crewPilihan: prefill.preferredCrew ?? current.crewPilihan,
      jamMulai: prefill.startTime ?? current.jamMulai,
      jamSelesai: prefill.endTime ?? current.jamSelesai,
    }));
    setErrorMessage('');
  }, [prefill]);

  const pengajuanDayPreview = useMemo(
    () => formatDayAndDate(pengajuanValues.tanggalWisuda),
    [pengajuanValues.tanggalWisuda],
  );

  const fixDayPreview = useMemo(
    () => formatDayAndDate(fixValues.tanggalBooking),
    [fixValues.tanggalBooking],
  );

  const parsedDpNumber = useMemo(() => {
    const digits = fixValues.pembayaranDp.replace(/\D/g, '');
    return digits ? Number(digits) : 0;
  }, [fixValues.pembayaranDp]);

  const handlePengajuanSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage('');
    const durasi = Number(pengajuanValues.durasiJam);
    if (!Number.isFinite(durasi) || durasi < 1 || durasi > 24) {
      setErrorMessage('Durasi pendampingan harus antara 1 sampai 24 jam.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitPengajuanApi({
        namaLengkap: pengajuanValues.namaLengkap,
        whatsapp: pengajuanValues.whatsapp,
        tanggalWisuda: pengajuanValues.tanggalWisuda,
        durasiJam: durasi,
        pilihanTarif: pengajuanValues.pilihanTarif,
        area: pengajuanValues.area,
        crewPilihan: pengajuanValues.crewPilihan,
      });
      setCopiedSummary(false);
      setCopiedTallyLink(false);
      setFixResult(null);
      setPengajuanResult(res.entry);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mengirim Form Pengajuan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFixBookingSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage('');

    if (!fixValues.confirmedWithAdmin) {
      setErrorMessage('Konfirmasi ke WhatsApp Admin terlebih dahulu lalu centang kotak persetujuan.');
      return;
    }
    if (!fixValues.jamMulai || !fixValues.jamSelesai || fixValues.jamSelesai <= fixValues.jamMulai) {
      setErrorMessage('Jam selesai harus lebih akhir dari jam mulai.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitFixBookingApi({
        confirmedWithAdmin: fixValues.confirmedWithAdmin,
        namaPengisi: fixValues.namaPengisi,
        nomorPengisi: fixValues.nomorPengisi,
        tanggalBooking: fixValues.tanggalBooking,
        jamMulai: fixValues.jamMulai,
        jamSelesai: fixValues.jamSelesai,
        pembayaranDp: parsedDpNumber,
        area: fixValues.area,
        crewPilihan: fixValues.crewPilihan,
        catatan: fixValues.catatan,
      });
      setCopiedSummary(false);
      setCopiedTallyLink(false);
      setPengajuanResult(null);
      setFixResult(res.entry);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mengirim Form Fix Booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const summaryText = useMemo(() => {
    if (pengajuanResult) return buildPengajuanSummaryText(pengajuanResult);
    if (fixResult) return buildFixBookingSummaryText(fixResult);
    return '';
  }, [pengajuanResult, fixResult]);

  const handleCopySummary = async () => {
    if (!summaryText) return;
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      setCopiedSummary(false);
    }
  };

  const handleCopyTallyLink = async () => {
    try {
      await navigator.clipboard.writeText(activeTallyUrl);
      setCopiedTallyLink(true);
      setTimeout(() => setCopiedTallyLink(false), 2200);
    } catch {
      setCopiedTallyLink(false);
    }
  };

  const handleProceedToFixBooking = () => {
    if (pengajuanResult) {
      setFixValues((prev) => ({
        ...prev,
        namaPengisi: pengajuanResult.namaLengkap,
        nomorPengisi: pengajuanResult.whatsapp,
        tanggalBooking: pengajuanResult.tanggalWisuda,
        area: pengajuanResult.area || prev.area,
        crewPilihan: pengajuanResult.crewPilihan || prev.crewPilihan,
      }));
    }
    setPengajuanResult(null);
    setActiveTab('fix_booking');
    setErrorMessage('');
  };

  const closePopup = () => {
    setPengajuanResult(null);
    setFixResult(null);
  };

  return (
    <section className="booking-section section-padding" id="booking">
      <div className="content-width booking-grid">
        <div className="booking-intro reveal-fade">
          <p className="section-kicker">Mulai dari sini</p>
          <h2>
            Siap punya teman
            <br />
            <span>di hari istimewa?</span>
          </h2>
          <p>
            Pilih <strong>Form Pengajuan</strong> untuk konsultasi jadwal dan tarif terlebih dahulu. Setelah konfirmasi dengan Admin via WhatsApp, lengkapi data di <strong>Form Fix Booking</strong>.
          </p>
          <div className="booking-points">
            <span>
              <Check size={16} /> Langkah 1: Isi Form Pengajuan &amp; konfirmasi WA Admin
            </span>
            <span>
              <Check size={16} /> Langkah 2: Isi Form Fix Booking beserta nominal DP
            </span>
            <span>
              <Check size={16} /> Data otomatis tercatat rapi ke sistem Admin &amp; Google Sheets
            </span>
          </div>
        </div>

        <div className="booking-form reveal-fade">
          <div className="form-heading">
            <span className="form-icon">
              <CalendarDays size={21} />
            </span>
            <div>
              <p className="section-kicker">Rencanakan pendampinganmu</p>
              <h3>
                {activeTab === 'pengajuan' ? 'Form Pengajuan' : 'Form Fix Booking'}
              </h3>
            </div>
          </div>

          <div className="booking-mode-tabs" role="tablist" aria-label="Pilihan Form">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pengajuan'}
              className={`booking-mode-tab ${activeTab === 'pengajuan' ? 'is-active' : ''}`}
              onClick={() => {
                setActiveTab('pengajuan');
                setErrorMessage('');
              }}
            >
              1. Pengajuan
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'fix_booking'}
              className={`booking-mode-tab ${activeTab === 'fix_booking' ? 'is-active' : ''}`}
              onClick={() => {
                setActiveTab('fix_booking');
                setErrorMessage('');
              }}
            >
              2. Fix Booking
            </button>
          </div>

          {activeTab === 'pengajuan' ? (
            <form className="booking-tab-form" onSubmit={handlePengajuanSubmit}>
              <label className="form-field">
                <span>
                  Nama Lengkap Pengisi <em className="req-star">*</em>
                </span>
                <input
                  type="text"
                  value={pengajuanValues.namaLengkap}
                  onChange={(e) => {
                    setPengajuanValues((prev) => ({ ...prev, namaLengkap: e.target.value }));
                    setErrorMessage('');
                  }}
                  placeholder="Contoh: Budi Santoso"
                  minLength={2}
                  maxLength={120}
                  required
                />
              </label>

              <label className="form-field">
                <span>
                  Nomor WhatsApp (Aktif) <em className="req-star">*</em>
                </span>
                <input
                  type="tel"
                  value={pengajuanValues.whatsapp}
                  onChange={(e) => {
                    setPengajuanValues((prev) => ({ ...prev, whatsapp: e.target.value }));
                    setErrorMessage('');
                  }}
                  placeholder="Contoh: 081234567890"
                  minLength={9}
                  maxLength={18}
                  required
                />
              </label>

              <div className="form-row">
                <label className="form-field">
                  <span>
                    Tanggal Wisuda <em className="req-star">*</em>
                  </span>
                  <div className="date-field">
                    <CalendarDays size={18} />
                    <input
                      type="date"
                      value={pengajuanValues.tanggalWisuda}
                      min={getToday()}
                      onChange={(e) => {
                        setPengajuanValues((prev) => ({
                          ...prev,
                          tanggalWisuda: e.target.value,
                        }));
                        setErrorMessage('');
                      }}
                      required
                    />
                  </div>
                  {pengajuanDayPreview.fullLabel && (
                    <small className="day-preview">{pengajuanDayPreview.fullLabel}</small>
                  )}
                </label>

                <label className="form-field">
                  <span>
                    Durasi Pendampingan (Jam) <em className="req-star">*</em>
                  </span>
                  <div className="time-field">
                    <Clock3 size={17} />
                    <input
                      type="number"
                      min={1}
                      max={24}
                      step={0.5}
                      value={pengajuanValues.durasiJam}
                      onChange={(e) => {
                        setPengajuanValues((prev) => ({ ...prev, durasiJam: e.target.value }));
                        setErrorMessage('');
                      }}
                      placeholder="Berapa jam Anda butuh pendampingan?"
                      required
                    />
                  </div>
                </label>
              </div>

              <div className="form-field">
                <span>
                  Pilihan Tarif <em className="req-star">*</em>
                </span>
                <div className="tarif-choice-grid" role="radiogroup" aria-label="Pilihan Tarif">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={pengajuanValues.pilihanTarif === 'A'}
                    className={`tarif-choice-card ${
                      pengajuanValues.pilihanTarif === 'A' ? 'is-selected' : ''
                    }`}
                    onClick={() =>
                      setPengajuanValues((prev) => ({ ...prev, pilihanTarif: 'A' }))
                    }
                  >
                    <span className="tarif-letter">A</span>
                    <span className="tarif-text">
                      <strong>Tarif Normal</strong>
                      <small>Sesuai standar paket Gradsmate</small>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={pengajuanValues.pilihanTarif === 'B'}
                    className={`tarif-choice-card ${
                      pengajuanValues.pilihanTarif === 'B' ? 'is-selected' : ''
                    }`}
                    onClick={() =>
                      setPengajuanValues((prev) => ({ ...prev, pilihanTarif: 'B' }))
                    }
                  >
                    <span className="tarif-letter">B</span>
                    <span className="tarif-text">
                      <strong>Pengajuan Tarif Khusus</strong>
                      <small>Konsultasi penyesuaian budget / durasi</small>
                    </span>
                  </button>
                </div>
              </div>

              <div className="form-row">
                <label className="form-field">
                  <span>Area (Opsional)</span>
                  <select
                    value={pengajuanValues.area}
                    onChange={(e) =>
                      setPengajuanValues((prev) => ({ ...prev, area: e.target.value }))
                    }
                  >
                    <option value="Solo Raya">Solo Raya</option>
                    <option value="Yogyakarta">Yogyakarta &amp; sekitarnya</option>
                    <option value="Area Lainnya">Area Lainnya</option>
                  </select>
                </label>

                <label className="form-field">
                  <span>Pilihan Crew (Opsional)</span>
                  <select
                    value={pengajuanValues.crewPilihan}
                    onChange={(e) =>
                      setPengajuanValues((prev) => ({ ...prev, crewPilihan: e.target.value }))
                    }
                  >
                    <option value="Bebas / Crew Ready">Bebas / Crew Ready</option>
                    {crews.map((crew) => (
                      <option key={crew.crewId} value={crew.crewName}>
                        {crew.crewName}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {errorMessage && (
                <p className="form-message form-error" role="alert">
                  {errorMessage}
                </p>
              )}

              <button
                className="button button-primary form-submit"
                type="submit"
                disabled={submitting}
              >
                {submitting ? 'Mengirim...' : 'Kirim Pengajuan'} <FileText size={17} />
              </button>
            </form>
          ) : (
            <form className="booking-tab-form" onSubmit={handleFixBookingSubmit}>
              <div className="fix-booking-notice">
                <div>
                  <strong>Konfirmasi WA Admin Dulu Sebelum Mengisi Fix Booking</strong>
                  <p>
                    Pastikan jadwal wisuda dan nominal DP sudah disetujui bersama Admin melalui WhatsApp.
                  </p>
                </div>
                <a
                  className="copy-chip-btn"
                  href={buildWhatsAppUrl(
                    'Halo Admin GradsmateAssist, saya ingin konfirmasi jadwal sebelum mengisi Form Fix Booking.',
                    whatsappNumber,
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle size={13} /> WA Admin
                </a>
              </div>

              <div className="auto-timestamp-strip">
                <span>
                  <CalendarDays size={14} /> Hari Otomatis:{' '}
                  <strong>{fixDayPreview.dayName || 'Pilih tanggal booking'}</strong>
                </span>
                <span>
                  <Clock3 size={14} /> Waktu Input Otomatis:{' '}
                  <strong>
                    {nowClock.dateText} · {nowClock.timeText}
                  </strong>
                </span>
              </div>

              <div className="form-row">
                <label className="form-field">
                  <span>
                    Nama Pengisi <em className="req-star">*</em>
                  </span>
                  <input
                    type="text"
                    value={fixValues.namaPengisi}
                    onChange={(e) => {
                      setFixValues((prev) => ({ ...prev, namaPengisi: e.target.value }));
                      setErrorMessage('');
                    }}
                    placeholder="Contoh: Budi Santoso"
                    minLength={2}
                    maxLength={120}
                    required
                  />
                </label>

                <label className="form-field">
                  <span>
                    Nomor Pengisi (WhatsApp) <em className="req-star">*</em>
                  </span>
                  <input
                    type="tel"
                    value={fixValues.nomorPengisi}
                    onChange={(e) => {
                      setFixValues((prev) => ({ ...prev, nomorPengisi: e.target.value }));
                      setErrorMessage('');
                    }}
                    placeholder="Contoh: 081234567890"
                    minLength={9}
                    maxLength={18}
                    required
                  />
                </label>
              </div>

              <div className="form-row">
                <label className="form-field">
                  <span>
                    Tanggal Booking <em className="req-star">*</em>
                  </span>
                  <div className="date-field">
                    <CalendarDays size={18} />
                    <input
                      type="date"
                      value={fixValues.tanggalBooking}
                      min={getToday()}
                      onChange={(e) => {
                        setFixValues((prev) => ({
                          ...prev,
                          tanggalBooking: e.target.value,
                        }));
                        setErrorMessage('');
                      }}
                      required
                    />
                  </div>
                  {fixDayPreview.fullLabel && (
                    <small className="day-preview">Hari otomatis: {fixDayPreview.dayName}</small>
                  )}
                </label>

                <label className="form-field">
                  <span>
                    Pembayaran DP (Rp) <em className="req-star">*</em>
                  </span>
                  <div className="time-field">
                    <Wallet size={17} />
                    <input
                      type="number"
                      min={0}
                      max={100000000}
                      step={1000}
                      value={fixValues.pembayaranDp}
                      onChange={(e) => {
                        setFixValues((prev) => ({ ...prev, pembayaranDp: e.target.value }));
                        setErrorMessage('');
                      }}
                      placeholder="Contoh: 50000"
                      required
                    />
                  </div>
                  {parsedDpNumber > 0 && (
                    <small className="day-preview">
                      Nominal DP: Rp {parsedDpNumber.toLocaleString('id-ID')}
                    </small>
                  )}
                </label>
              </div>

              <div className="form-row">
                <label className="form-field">
                  <span>
                    Jam Mulai <em className="req-star">*</em>
                  </span>
                  <div className="time-field">
                    <Clock3 size={17} />
                    <input
                      type="time"
                      value={fixValues.jamMulai}
                      onChange={(e) => {
                        setFixValues((prev) => ({ ...prev, jamMulai: e.target.value }));
                        setErrorMessage('');
                      }}
                      required
                    />
                  </div>
                </label>

                <label className="form-field">
                  <span>
                    Jam Selesai <em className="req-star">*</em>
                  </span>
                  <div className="time-field">
                    <Clock3 size={17} />
                    <input
                      type="time"
                      value={fixValues.jamSelesai}
                      onChange={(e) => {
                        setFixValues((prev) => ({ ...prev, jamSelesai: e.target.value }));
                        setErrorMessage('');
                      }}
                      required
                    />
                  </div>
                </label>
              </div>

              <div className="form-row">
                <label className="form-field">
                  <span>Pilihan Crew</span>
                  <select
                    value={fixValues.crewPilihan}
                    onChange={(e) =>
                      setFixValues((prev) => ({ ...prev, crewPilihan: e.target.value }))
                    }
                  >
                    <option value="Bebas / Crew Ready">Bebas / Crew Ready</option>
                    {crews.map((crew) => (
                      <option key={crew.crewId} value={crew.crewName}>
                        {crew.crewName}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-field">
                  <span>Area</span>
                  <select
                    value={fixValues.area}
                    onChange={(e) =>
                      setFixValues((prev) => ({ ...prev, area: e.target.value }))
                    }
                  >
                    <option value="Solo Raya">Solo Raya</option>
                    <option value="Yogyakarta">Yogyakarta &amp; sekitarnya</option>
                    <option value="Area Lainnya">Area Lainnya</option>
                  </select>
                </label>
              </div>

              <label className="form-field">
                <span>Catatan Tambahan (Opsional)</span>
                <input
                  type="text"
                  value={fixValues.catatan}
                  onChange={(e) =>
                    setFixValues((prev) => ({ ...prev, catatan: e.target.value }))
                  }
                  placeholder="Lokasi kampus / titik temu / catatan DP"
                  maxLength={400}
                />
              </label>

              <label className="wa-confirm-check">
                <input
                  type="checkbox"
                  checked={fixValues.confirmedWithAdmin}
                  onChange={(e) => {
                    setFixValues((prev) => ({
                      ...prev,
                      confirmedWithAdmin: e.target.checked,
                    }));
                    setErrorMessage('');
                  }}
                />
                <span>
                  Saya sudah konfirmasi jadwal &amp; pembayaran DP dengan Admin via WhatsApp.
                </span>
              </label>

              {errorMessage && (
                <p className="form-message form-error" role="alert">
                  {errorMessage}
                </p>
              )}

              <button
                className="button button-primary form-submit"
                type="submit"
                disabled={submitting}
              >
                {submitting ? 'Menyimpan...' : 'Kirim Fix Booking'} <CheckCircle2 size={17} />
              </button>
            </form>
          )}
        </div>
      </div>

      {(pengajuanResult || fixResult) && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-popup-title"
          onClick={closePopup}
        >
          <div
            className="booking-modal tally-popup-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="modal-close"
              onClick={closePopup}
              aria-label="Tutup pop-up pengajuan"
            >
              <X size={20} />
            </button>

            <div className="modal-icon">
              <Sparkles size={22} />
            </div>

            <p className="section-kicker">
              {pengajuanResult ? 'Pengajuan berhasil dicatat' : 'Fix Booking berhasil dicatat'}
            </p>
            <h2 id="booking-popup-title">
              {pengajuanResult ? 'Konfirmasi & Lanjutkan' : 'Fix Booking Tersimpan'}
            </h2>
            <p className="tally-popup-desc">
              {pengajuanResult
                ? 'Data pengajuanmu sudah tersimpan untuk Admin. Konfirmasi dengan Admin via WhatsApp (atau form Tally) terlebih dahulu sebelum mengisi Fix Booking.'
                : 'Data Fix Booking beserta hari dan jam otomatis sudah tercatat. Kirim konfirmasi ke WhatsApp Admin jika perlu melampirkan bukti transfer DP.'}
            </p>

            <div className="summary-box">
              <div className="summary-box-header">
                <span>
                  Ringkasan ({pengajuanResult?.id || fixResult?.id})
                </span>
                <button
                  type="button"
                  className="copy-chip-btn"
                  onClick={handleCopySummary}
                >
                  {copiedSummary ? <Check size={13} /> : <Copy size={13} />}
                  {copiedSummary ? 'Tersalin' : 'Salin ringkasan'}
                </button>
              </div>
              {pengajuanResult ? (
                <dl className="summary-list">
                  <div>
                    <dt>Nama Pengisi</dt>
                    <dd>{pengajuanResult.namaLengkap}</dd>
                  </div>
                  <div>
                    <dt>No. WhatsApp</dt>
                    <dd>{pengajuanResult.whatsapp}</dd>
                  </div>
                  <div>
                    <dt>Tanggal Wisuda</dt>
                    <dd>
                      {pengajuanResult.hariWisuda}, {pengajuanResult.tanggalWisuda}
                    </dd>
                  </div>
                  <div>
                    <dt>Durasi &amp; Tarif</dt>
                    <dd>
                      {pengajuanResult.durasiJam} jam · {pengajuanResult.pilihanTarifLabel}
                    </dd>
                  </div>
                </dl>
              ) : fixResult ? (
                <dl className="summary-list">
                  <div>
                    <dt>Nama &amp; Nomor</dt>
                    <dd>
                      {fixResult.namaPengisi} ({fixResult.nomorPengisi})
                    </dd>
                  </div>
                  <div>
                    <dt>Hari &amp; Tanggal</dt>
                    <dd>
                      {fixResult.hariBooking}, {fixResult.tanggalBooking} ({fixResult.jamMulai} -{' '}
                      {fixResult.jamSelesai})
                    </dd>
                  </div>
                  <div>
                    <dt>Pembayaran DP</dt>
                    <dd>Rp {fixResult.pembayaranDp.toLocaleString('id-ID')}</dd>
                  </div>
                  <div>
                    <dt>Input Otomatis</dt>
                    <dd>
                      {fixResult.tanggalInputOtomatis} · {fixResult.jamInputOtomatis}
                    </dd>
                  </div>
                </dl>
              ) : null}
            </div>

            {pengajuanResult ? (
              <div className="tally-link-box">
                <a
                  className="button button-primary tally-open-btn"
                  href={buildWhatsAppUrl(summaryText, whatsappNumber)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle size={17} /> Konfirmasi ke WhatsApp Admin
                </a>

                <button
                  type="button"
                  className="button button-outline tally-open-btn"
                  onClick={handleProceedToFixBooking}
                >
                  Sudah Konfirmasi? Isi Fix Booking <CheckCircle2 size={17} />
                </button>

                <div className="tally-link-row">
                  <span className="tally-url-text">{activeTallyUrl}</span>
                  <button
                    type="button"
                    className="copy-chip-btn"
                    onClick={handleCopyTallyLink}
                  >
                    {copiedTallyLink ? <Check size={13} /> : <Copy size={13} />}
                    {copiedTallyLink ? 'Link disalin' : 'Salin link'}
                  </button>
                  <a
                    className="copy-chip-btn"
                    href={activeTallyUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={13} /> Tally
                  </a>
                </div>
              </div>
            ) : (
              <div className="tally-link-box">
                <a
                  className="button button-primary tally-open-btn"
                  href={buildWhatsAppUrl(summaryText, whatsappNumber)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle size={17} /> Kirim Bukti / Info ke WA Admin
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
