import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  CrewScheduleRecord,
  DisplayCrewStatus,
  PublicCrewProfile,
  SessionUser,
  buildDayCrewItems,
  formatIndonesianDate,
  formatMonthTitle,
  toDateKey,
} from '@/data/crewSchedule';
import { useReveal } from '@/hooks/useReveal';

export type SelectedCrewSlot = {
  bookingDate: string;
  crewName: string;
  area: string;
};

type CrewScheduleProps = {
  crews: PublicCrewProfile[];
  recordsById: Record<string, CrewScheduleRecord>;
  sessionUser: SessionUser | null;
  onSelectSlot: (slot: SelectedCrewSlot) => void;
  onOpenAdminPanel: (dateKey: string) => void;
};

const WEEKDAY_LABELS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const STATUS_LABELS: Record<DisplayCrewStatus, string> = {
  ready: 'Ready',
  not_ready: 'Tidak Ready',
  unset: 'Belum Diisi',
};

export function CrewSchedule({
  crews,
  recordsById,
  sessionUser,
  onSelectSlot,
  onOpenAdminPanel,
}: CrewScheduleProps) {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(today), [today]);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [crewFilter, setCrewFilter] = useState<string>('Semua');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

  const headingRef = useReveal<HTMLDivElement>();
  const boardRef = useReveal<HTMLDivElement>();

  const monthCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startOffset = (firstOfMonth.getDay() + 6) % 7;

    const cells: Array<{
      dateKey: string;
      dayNumber: number;
      isPast: boolean;
    } | null> = [];

    for (let i = 0; i < startOffset; i += 1) {
      cells.push(null);
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const cellDate = new Date(viewYear, viewMonth, day);
      const dateKey = toDateKey(cellDate);
      cells.push({
        dateKey,
        dayNumber: day,
        isPast: dateKey < todayKey,
      });
    }

    return cells;
  }, [viewYear, viewMonth, todayKey]);

  const isAtMinMonth =
    viewYear === today.getFullYear() && viewMonth === today.getMonth();

  const maxDate = useMemo(
    () => new Date(today.getFullYear(), today.getMonth() + 4, 1),
    [today],
  );

  const isAtMaxMonth =
    viewYear === maxDate.getFullYear() && viewMonth === maxDate.getMonth();

  const goPrevMonth = () => {
    if (isAtMinMonth) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (isAtMaxMonth) return;
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const effectiveCrewFilter =
    crewFilter === 'Semua' || crews.some((c) => c.crewId === crewFilter)
      ? crewFilter
      : 'Semua';

  const selectedDay = useMemo(
    () => buildDayCrewItems(selectedDateKey, recordsById, crews, effectiveCrewFilter),
    [selectedDateKey, recordsById, crews, effectiveCrewFilter],
  );

  return (
    <section className="schedule-section section-padding" id="jadwal-crew">
      <div className="content-width">
        <div className="section-heading reveal" ref={headingRef}>
          <div>
            <p className="section-kicker">Jadwal crew</p>
            <h2>
              Cek ketersediaan
              <br />
              <span>Crew Gradsmate.</span>
            </h2>
          </div>
          <p>
            Lihat jadwal Ready atau Tidak Ready untuk masing-masing crew sebelum mengajukan booking.
          </p>
        </div>

        <div className="schedule-grid reveal" ref={boardRef}>
          <div className="calendar-card">
            <div className="calendar-toolbar">
              <div className="calendar-month-nav">
                <button
                  type="button"
                  className="icon-circle-btn"
                  onClick={goPrevMonth}
                  disabled={isAtMinMonth}
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft size={18} />
                </button>
                <h3>{formatMonthTitle(viewYear, viewMonth)}</h3>
                <button
                  type="button"
                  className="icon-circle-btn"
                  onClick={goNextMonth}
                  disabled={isAtMaxMonth}
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight size={18} />
                </button>
              </div>

              <div className="area-filter" role="group" aria-label="Filter crew">
                <button
                  type="button"
                  className={`filter-tab ${effectiveCrewFilter === 'Semua' ? 'is-active' : ''}`}
                  onClick={() => setCrewFilter('Semua')}
                >
                  Semua Crew
                </button>
                {crews.map((crew) => (
                  <button
                    key={crew.crewId}
                    type="button"
                    className={`filter-tab ${effectiveCrewFilter === crew.crewId ? 'is-active' : ''}`}
                    onClick={() => setCrewFilter(crew.crewId)}
                  >
                    {crew.crewName.replace(/^Crew\s+/i, '')}
                  </button>
                ))}
              </div>
            </div>

            <div className="calendar-weekdays">
              {WEEKDAY_LABELS.map((label) => (
                <span key={label}>{label}</span>
              ))}
            </div>

            <div className="calendar-days">
              {monthCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="calendar-day-empty" />;
                }

                const dayInfo = buildDayCrewItems(cell.dateKey, recordsById, crews, effectiveCrewFilter);
                const isSelected = cell.dateKey === selectedDateKey;
                const isToday = cell.dateKey === todayKey;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    disabled={cell.isPast}
                    onClick={() => setSelectedDateKey(cell.dateKey)}
                    className={`calendar-day status-${dayInfo.daySummaryStatus} ${
                      isSelected ? 'is-selected' : ''
                    } ${isToday ? 'is-today' : ''}`}
                    aria-label={`${formatIndonesianDate(cell.dateKey)}, ${
                      cell.isPast ? 'sudah lewat' : STATUS_LABELS[dayInfo.daySummaryStatus]
                    }`}
                  >
                    <span className="day-number">{cell.dayNumber}</span>
                    {!cell.isPast && <span className="day-dot" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            <div className="calendar-legend">
              <span>
                <i className="legend-dot ready" /> Ready
              </span>
              <span>
                <i className="legend-dot not_ready" /> Tidak Ready
              </span>
              <span>
                <i className="legend-dot unset" /> Belum Diisi
              </span>
            </div>
          </div>

          <div className="schedule-detail-card">
            <div className="crew-editor-banner">
              <span>
                {sessionUser ? (
                  <>
                    Aktif:{' '}
                    <strong>
                      {sessionUser.role === 'admin'
                        ? sessionUser.email
                        : sessionUser.crewName}
                    </strong>
                  </>
                ) : (
                  <>
                    Daftar Crew:{' '}
                    <strong>{crews.map((c) => c.crewName.replace(/^Crew\s+/i, '')).join(', ')}</strong>
                  </>
                )}
              </span>
              <button
                type="button"
                className="icon-circle-btn admin-icon-trigger"
                onClick={() => onOpenAdminPanel(selectedDateKey)}
                aria-label="Kelola jadwal crew"
                title="Kelola jadwal crew"
              >
                <ShieldCheck size={15} />
              </button>
            </div>

            <div className="schedule-detail-head">
              <div className="schedule-date-badge">
                <CalendarDays size={18} />
                <div>
                  <p className="section-kicker">Status crew tanggal dipilih</p>
                  <h3>{formatIndonesianDate(selectedDateKey)}</h3>
                </div>
              </div>
              <span className={`status-tag status-${selectedDay.daySummaryStatus}`}>
                {selectedDay.readyCount > 0
                  ? `${selectedDay.readyCount} Crew Ready`
                  : STATUS_LABELS[selectedDay.daySummaryStatus]}
              </span>
            </div>

            <div className="slot-list">
              {selectedDay.items.map((crew) => (
                <article
                  key={crew.crewId}
                  className={`slot-card crew-slot-card ${
                    crew.status === 'not_ready' ? 'is-full' : ''
                  }`}
                >
                  <div className="crew-slot-top">
                    <div className="slot-main">
                      <div className="slot-title-row">
                        <strong>{crew.crewName}</strong>
                        <span className={`slot-status status-${crew.status}`}>
                          {STATUS_LABELS[crew.status]}
                        </span>
                      </div>
                      <div className="slot-meta">
                        <span>
                          <MapPin size={14} /> {crew.area}
                        </span>
                      </div>
                      {crew.note && (
                        <p className="slot-crew-info">
                          <Users size={14} /> {crew.note}
                        </p>
                      )}
                    </div>

                    {crew.status !== 'not_ready' ? (
                      <button
                        type="button"
                        className="button button-outline slot-pick-btn"
                        onClick={() =>
                          onSelectSlot({
                            bookingDate: selectedDateKey,
                            crewName: crew.crewName,
                            area:
                              crew.area === 'Solo Raya & Yogyakarta'
                                ? 'Solo Raya'
                                : crew.area,
                          })
                        }
                      >
                        Ajukan tanggal <ArrowRight size={15} />
                      </button>
                    ) : (
                      <span className="slot-full-label">Tidak Ready</span>
                    )}
                  </div>
                </article>
              ))}
            </div>

            <p className="schedule-footnote">
              Jadwal Crew diperbarui berkala. Tanggal berstatus Ready maupun Belum Diisi tetap dapat diajukan lewat form Tally.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
