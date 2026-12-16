import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  Clock3,
  Copy,
  ExternalLink,
  FileText,
  MessageCircle,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BookingSummaryData,
  TALLY_BOOKING_URL,
  buildBookingSummaryText,
  buildWhatsAppUrl,
  sanitizeSafeHttpUrl,
} from '@/config/bookingLinks';

import { PublicCrewProfile } from '@/data/crewSchedule';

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

type BookingFormValues = {
  graduateName: string;
  packageName: string;
  preferredCrew: string;
  area: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  needs: string;
};

const initialValues: BookingFormValues = {
  graduateName: '',
  packageName: 'Special Assist',
  preferredCrew: 'Bebas / Crew Ready',
  area: 'Solo Raya',
  bookingDate: '',
  startTime: '',
  endTime: '',
  needs: '',
};

function getToday() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${today.getFullYear()}-${month}-${day}`;
}

export function BookingForm({ prefill, crews = [], tallyUrl, whatsappNumber }: BookingFormProps) {
  const activeTallyUrl = sanitizeSafeHttpUrl(tallyUrl, TALLY_BOOKING_URL);
  const [values, setValues] = useState<BookingFormValues>(initialValues);
  const [errorMessage, setErrorMessage] = useState('');
  const [popupData, setPopupData] = useState<BookingSummaryData | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedTallyLink, setCopiedTallyLink] = useState(false);

  useEffect(() => {
    if (!prefill) return;
    setValues((current) => ({
      ...current,
      packageName: prefill.packageName ?? current.packageName,
      preferredCrew: prefill.preferredCrew ?? current.preferredCrew,
      area: prefill.area ?? current.area,
      bookingDate: prefill.bookingDate ?? current.bookingDate,
      startTime: prefill.startTime ?? current.startTime,
      endTime: prefill.endTime ?? current.endTime,
    }));
    setErrorMessage('');
  }, [prefill]);

  const dayLabel = useMemo(() => {
    if (!values.bookingDate) return '';
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(`${values.bookingDate}T00:00:00`));
  }, [values.bookingDate]);

  const updateValue = (field: keyof BookingFormValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrorMessage('');
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage('');

    if (values.endTime <= values.startTime) {
      setErrorMessage('Jam selesai harus lebih akhir dari jam mulai.');
      return;
    }

    const summary: BookingSummaryData = {
      graduateName: values.graduateName.trim(),
      packageName: values.packageName,
      preferredCrew: values.preferredCrew,
      area: values.area,
      bookingDate: values.bookingDate,
      dayLabel,
      startTime: values.startTime,
      endTime: values.endTime,
      needs: values.needs.trim(),
    };

    setCopiedSummary(false);
    setCopiedTallyLink(false);
    setPopupData(summary);
  };

  const summaryText = useMemo(
    () => (popupData ? buildBookingSummaryText(popupData) : ''),
    [popupData],
  );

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

  const closePopup = () => {
    setPopupData(null);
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
            Isi detail wisudamu di sini, lalu lanjutkan pengajuan crew melalui link Tally tanpa perlu login.
          </p>
          <div className="booking-points">
            <span>
              <Check size={16} /> Pengajuan resmi via form Tally (tanpa login)
            </span>
            <span>
              <Check size={16} /> Jadwal disesuaikan ketersediaan crew
            </span>
            <span>
              <Check size={16} /> Ringkasan data otomatis siap disalin
            </span>
          </div>
        </div>

        <form className="booking-form reveal-fade" onSubmit={handleSubmit}>
          <div className="form-heading">
            <span className="form-icon">
              <CalendarDays size={21} />
            </span>
            <div>
              <p className="section-kicker">Form pengajuan crew</p>
              <h3>Rencanakan pendampinganmu</h3>
            </div>
          </div>

          <label className="form-field">
            <span>Nama wisudawan</span>
            <input
              type="text"
              value={values.graduateName}
              onChange={(event) => updateValue('graduateName', event.target.value)}
              placeholder="Tulis nama lengkap"
              minLength={2}
              maxLength={120}
              required
            />
          </label>

          <div className="form-row">
            <label className="form-field">
              <span>Pilihan paket</span>
              <select
                value={values.packageName}
                onChange={(event) => updateValue('packageName', event.target.value)}
              >
                <option value="Sweet Assist">Sweet Assist (3 jam)</option>
                <option value="Special Assist">Special Assist (5 jam)</option>
                <option value="Full Assist">Full Assist (8 jam)</option>
                <option value="Custom / Konsultasi">Custom / Konsultasi</option>
              </select>
            </label>

            <label className="form-field">
              <span>Area wisuda</span>
              <select
                value={values.area}
                onChange={(event) => updateValue('area', event.target.value)}
              >
                <option value="Solo Raya">Solo Raya</option>
                <option value="Yogyakarta">Yogyakarta & sekitarnya</option>
                <option value="Area Lainnya">Area Lainnya (Konsultasi)</option>
              </select>
            </label>
          </div>

          <div className="form-row">
            <label className="form-field">
              <span>Pilihan Crew</span>
              <select
                value={values.preferredCrew}
                onChange={(event) => updateValue('preferredCrew', event.target.value)}
              >
                <option value="Bebas / Crew Ready">Bebas / Crew Ready</option>
                {crews.length > 0 ? (
                  crews.map((crew) => (
                    <option key={crew.crewId} value={crew.crewName}>
                      {crew.crewName}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="Crew GM 1">Crew GM 1</option>
                    <option value="Crew GM 2">Crew GM 2</option>
                    <option value="Crew GM 3">Crew GM 3</option>
                  </>
                )}
              </select>
            </label>

            <label className="form-field">
              <span>Tanggal wisuda</span>
              <div className="date-field">
                <CalendarDays size={18} />
                <input
                  type="date"
                  value={values.bookingDate}
                  min={getToday()}
                  onChange={(event) => updateValue('bookingDate', event.target.value)}
                  required
                />
              </div>
              {dayLabel && <small className="day-preview">{dayLabel}</small>}
            </label>
          </div>

          <div className="form-row">
            <label className="form-field">
              <span>Mulai jam berapa</span>
              <div className="time-field">
                <Clock3 size={17} />
                <input
                  type="time"
                  value={values.startTime}
                  onChange={(event) => updateValue('startTime', event.target.value)}
                  required
                />
              </div>
            </label>
            <label className="form-field">
              <span>Berakhir jam berapa</span>
              <div className="time-field">
                <Clock3 size={17} />
                <input
                  type="time"
                  value={values.endTime}
                  onChange={(event) => updateValue('endTime', event.target.value)}
                  required
                />
              </div>
            </label>
          </div>

          <label className="form-field">
            <span>Kebutuhan teman wisuda</span>
            <textarea
              value={values.needs}
              onChange={(event) => updateValue('needs', event.target.value)}
              placeholder="Contoh: bantu ambil foto dengan HP saya, bawakan buket, dan temani sampai sesi foto keluarga..."
              minLength={10}
              maxLength={2000}
              rows={4}
              required
            />
          </label>

          {errorMessage && (
            <p className="form-message form-error" role="alert">
              {errorMessage}
            </p>
          )}

          <button className="button button-primary form-submit" type="submit">
            Ajukan Booking Crew <FileText size={17} />
          </button>
        </form>
      </div>

      {popupData && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tally-popup-title"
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

            <p className="section-kicker">Langkah terakhir pengajuan</p>
            <h2 id="tally-popup-title">Lanjutkan via Form Tally</h2>
            <p className="tally-popup-desc">
              Supaya data booking crew Gradsmate tercatat rapi dan tidak menumpuk di chat, silakan kirim pengajuan melalui form Tally berikut (tanpa login).
            </p>

            <div className="summary-box">
              <div className="summary-box-header">
                <span>Ringkasan pengajuanmu</span>
                <button
                  type="button"
                  className="copy-chip-btn"
                  onClick={handleCopySummary}
                >
                  {copiedSummary ? <Check size={13} /> : <Copy size={13} />}
                  {copiedSummary ? 'Tersalin' : 'Salin ringkasan'}
                </button>
              </div>
              <dl className="summary-list">
                <div>
                  <dt>Wisudawan</dt>
                  <dd>{popupData.graduateName}</dd>
                </div>
                <div>
                  <dt>Paket & Crew</dt>
                  <dd>
                    {popupData.packageName} · {popupData.preferredCrew} ({popupData.area})
                  </dd>
                </div>
                <div>
                  <dt>Jadwal</dt>
                  <dd>
                    {popupData.dayLabel} ({popupData.startTime} - {popupData.endTime})
                  </dd>
                </div>
                <div>
                  <dt>Kebutuhan</dt>
                  <dd>{popupData.needs}</dd>
                </div>
              </dl>
            </div>

            <div className="tally-link-box">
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
              </div>

              <a
                className="button button-primary tally-open-btn"
                href={activeTallyUrl}
                target="_blank"
                rel="noreferrer"
              >
                Buka Form Tally Sekarang <ExternalLink size={17} />
              </a>
            </div>

            <div className="tally-popup-footer">
              <span>Butuh tanya ketersediaan khusus?</span>
              <a
                className="wa-secondary-link"
                href={buildWhatsAppUrl(summaryText, whatsappNumber)}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={15} /> Konsultasi WhatsApp Admin
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
