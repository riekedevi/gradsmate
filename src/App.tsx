import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  CalendarCheck,
  Camera,
  Check,
  ChevronDown,
  ExternalLink,
  Heart,
  Luggage,
  Menu,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { AdminPanelModal } from '@/components/AdminPanelModal';
import { BookingForm, BookingPrefill } from '@/components/BookingForm';
import { CrewSchedule, SelectedCrewSlot } from '@/components/CrewSchedule';
import {
  TALLY_BOOKING_URL,
  WHATSAPP_NUMBER,
  buildWhatsAppUrl,
  sanitizeSafeHttpUrl,
} from '@/config/bookingLinks';
import {
  AdminSettings,
  CrewAreaOption,
  CrewScheduleRecord,
  CrewStatus,
  PublicCrewProfile,
  SessionUser,
} from '@/data/crewSchedule';
import {
  batchUpdateSchedules,
  fetchPublicState,
  resetSchedulesApi,
  saveAdminSettingsApi,
  updateScheduleEntry,
} from '@/services/api';
import { useReveal } from '@/hooks/useReveal';

const heroImage =
  'https://lh3.googleusercontent.com/aida-public/AB6AXuCOZvTVqUepLHRZEDe41U6HqiEwpMaHCvYgFZXx0k8i0tLNwUWDUnCz6sgVD6p1BTQSX8qfUXvJy6l8qSA9snW9wj_gQ96YLgKXDH8Y_mjpIA5z0JOuWJw_FlXOUSK-_tcq_KrUO6S0-4_7mccXUdEqTxK2ZRsYAgPfs9au4-yRatO3QHKEZE_W3UcaZL_cuoS3fh1SQqHLJlXaEjOSSA3111sEA6xJs-jW5ivYegwc-sJtAFaxV7Z3iA';

const services = [
  { icon: Camera, title: 'Abadikan momen', text: 'Bantu mengambil foto dan video menggunakan perangkat milikmu sendiri.' },
  { icon: Luggage, title: 'Jaga barang bawaan', text: 'Biar tanganmu bebas memeluk orang-orang tersayang.' },
  { icon: ShieldCheck, title: 'Siaga kebutuhan kecil', text: 'Dari touch-up sampai perlengkapan darurat, kami siap.' },
  { icon: CalendarCheck, title: 'Dampingi hari H', text: 'Bantu mengatur detail agar jadwal wisudamu tetap lancar.' },
  { icon: Users, title: 'Jadi teman tambahan', text: 'Pendamping yang hangat, sigap, dan mengerti suasana.' },
];

const packages = [
  { name: 'Sweet Assist', description: 'Bantuan dasar untuk melancarkan harimu.', features: ['Pendampingan 3 jam', 'Dokumentasi dengan HP milikmu', 'Bantu barang bawaan'], featured: false },
  { name: 'Special Assist', description: 'Paket lengkap yang paling disukai wisudawan.', features: ['Pendampingan 5 jam', 'Dokumentasi momen penting', 'Bantu barang dan kebutuhan kecil', 'Koordinasi rundown'], featured: true },
  { name: 'Full Assist', description: 'Pelayanan maksimal dari awal hingga akhir acara.', features: ['Pendampingan 8 jam', 'Semua layanan Special Assist', 'Bantuan persiapan sebelum acara', 'Pendampingan keluarga'], featured: false },
];

const faqs = [
  ['Apakah asisten akan mengambil foto menggunakan HP saya?', 'Ya. Asisten kami siap membantu mendokumentasikan dengan perangkatmu agar momen penting tetap tersimpan dengan gaya yang kamu suka.'],
  ['Bisa request untuk membawakan buket bunga?', 'Tentu. Membantu membawa buket, hadiah, dan barang personal adalah bagian dari layanan kami.'],
  ['Bagaimana jika acara molor?', 'Kami fleksibel dan akan berkoordinasi denganmu terkait penambahan waktu agar tetap terasa nyaman.'],
  ['Apakah bisa request pendamping perempuan?', 'Bisa. Sampaikan preferensimu saat konsultasi dan kami akan mencocokkan pendamping yang sesuai.'],
  ['Apakah ada jasa edit foto?', 'Tidak. Kami tidak menyediakan jasa edit foto. Kami hanya membantu mengambil foto dan video menggunakan perangkat milik wisudawan.'],
  ['Apakah melayani keluarga atau teman juga?', 'Bisa. Paket Full Assist cocok untuk kamu yang ingin keluarga ikut merasa lebih tenang.'],
];

const steps = [
  ['01', 'Pilih paket', 'Tentukan pendampingan yang paling pas untuk kebutuhanmu.'],
  ['02', 'Konsultasi', 'Ceritakan detail hari spesialmu kepada tim kami.'],
  ['03', 'Nikmati hari H', 'Kami hadir, kamu tinggal merayakan pencapaianmu.'],
];

const DEFAULT_PUBLIC_CREWS: PublicCrewProfile[] = [
  { crewId: 'gm1', crewName: 'Crew GM 1', username: 'CrewGM1', defaultArea: 'Solo Raya & Yogyakarta', active: true },
  { crewId: 'gm2', crewName: 'Crew GM 2', username: 'CrewGM2', defaultArea: 'Solo Raya & Yogyakarta', active: true },
  { crewId: 'gm3', crewName: 'Crew GM 3', username: 'CrewGM3', defaultArea: 'Solo Raya & Yogyakarta', active: true },
];

function App() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [selectedPackage, setSelectedPackage] = useState<string | null>(null);
  const [bookingPrefill, setBookingPrefill] = useState<BookingPrefill | null>(null);

  const [publicCrews, setPublicCrews] = useState<PublicCrewProfile[]>(DEFAULT_PUBLIC_CREWS);
  const [recordsById, setRecordsById] = useState<Record<string, CrewScheduleRecord>>({});
  const [adminSettings, setAdminSettings] = useState<AdminSettings>({
    tallyUrl: TALLY_BOOKING_URL,
    whatsappNumber: WHATSAPP_NUMBER,
  });

  // Auth session strictly held in React memory (never localStorage/sessionStorage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);

  const [adminPanelOpen, setAdminPanelOpen] = useState(false);
  const [adminInitialDateKey, setAdminInitialDateKey] = useState<string | undefined>(
    undefined,
  );

  useEffect(() => {
    let cancelled = false;
    fetchPublicState()
      .then((state) => {
        if (cancelled) return;
        if (state.crews.length > 0) setPublicCrews(state.crews);
        setRecordsById(state.schedules || {});
        if (state.settings) setAdminSettings(state.settings);
      })
      .catch(() => {
        // Keep defaults if offline
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const closeMobile = () => setMobileOpen(false);

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectScheduleSlot = (slot: SelectedCrewSlot) => {
    setBookingPrefill({
      bookingDate: slot.bookingDate,
      preferredCrew: slot.crewName,
      area: slot.area,
      nonce: Date.now(),
    });
    scrollToSection('booking');
  };

  const handleSelectPackageForBooking = (packageName: string) => {
    setBookingPrefill({
      packageName,
      nonce: Date.now(),
    });
    setSelectedPackage(null);
    scrollToSection('booking');
  };

  const handleOpenAdminPanel = (dateKey?: string) => {
    setAdminInitialDateKey(dateKey);
    setAdminPanelOpen(true);
    closeMobile();
  };

  const handleLoginSuccess = (token: string, user: SessionUser) => {
    setSessionToken(token);
    setSessionUser(user);
  };

  const handleLogout = () => {
    setSessionToken(null);
    setSessionUser(null);
  };

  const handleUpdateRecord = async (
    dateKey: string,
    crewId: string,
    status: CrewStatus | 'unset',
    area: CrewAreaOption,
    note: string,
  ) => {
    if (!sessionToken) throw new Error('Silakan login terlebih dahulu.');
    const res = await updateScheduleEntry(sessionToken, {
      date: dateKey,
      crewId,
      status,
      area,
      note,
    });
    setRecordsById(res.schedules);
  };

  const handleBatchSetDate = async (dateKey: string, status: CrewStatus | 'unset') => {
    if (!sessionToken) throw new Error('Silakan login terlebih dahulu.');
    const res = await batchUpdateSchedules(sessionToken, dateKey, status);
    setRecordsById(res.schedules);
  };

  const handleResetSchedules = async () => {
    if (!sessionToken) throw new Error('Silakan login terlebih dahulu.');
    const res = await resetSchedulesApi(sessionToken);
    setRecordsById(res.schedules);
  };

  const handleSaveAdminSettings = async (nextSettings: AdminSettings) => {
    if (!sessionToken) throw new Error('Silakan login terlebih dahulu.');
    const res = await saveAdminSettingsApi(sessionToken, nextSettings);
    setAdminSettings(res.settings);
  };

  const handleCrewsUpdated = (
    nextPublicCrews: PublicCrewProfile[],
    nextSchedules?: Record<string, CrewScheduleRecord>,
  ) => {
    setPublicCrews(nextPublicCrews);
    if (nextSchedules) {
      setRecordsById(nextSchedules);
    }
  };

  // Scroll-triggered reveal refs
  const heroCopyRef = useReveal<HTMLDivElement>({ rootMargin: '0px 0px -5% 0px' });
  const heroVisualRef = useReveal<HTMLDivElement>({ rootMargin: '0px 0px -5% 0px' });
  const introRef = useReveal<HTMLDivElement>();
  const servicesHeadingRef = useReveal<HTMLDivElement>();
  const serviceCardRefs = [useReveal<HTMLElement>(), useReveal<HTMLElement>(), useReveal<HTMLElement>(), useReveal<HTMLElement>(), useReveal<HTMLElement>()];
  const packagesHeadingRef = useReveal<HTMLDivElement>();
  const packageCardRefs = [useReveal<HTMLElement>(), useReveal<HTMLElement>(), useReveal<HTMLElement>()];
  const packagesFootnoteRef = useReveal<HTMLParagraphElement>();
  const stepsHeadingRef = useReveal<HTMLDivElement>();
  const stepRefs = [useReveal<HTMLDivElement>(), useReveal<HTMLDivElement>(), useReveal<HTMLDivElement>()];
  const locationArtRef = useReveal<HTMLDivElement>();
  const locationCopyRef = useReveal<HTMLDivElement>();
  const faqHeadingRef = useReveal<HTMLDivElement>();
  const faqItemRefs = [useReveal<HTMLDivElement>(), useReveal<HTMLDivElement>(), useReveal<HTMLDivElement>(), useReveal<HTMLDivElement>(), useReveal<HTMLDivElement>(), useReveal<HTMLDivElement>()];

  return (
    <div className="site-shell">
      <header className="topbar">
        <a className="brand" href="#home" onClick={closeMobile}>
          <img className="brand-logo" src="/Salinan_dari_Teks_paragraf_Anda_(5).png" alt="GradsmateAssist" />
        </a>
        <nav className={mobileOpen ? 'nav-links is-open' : 'nav-links'} aria-label="Navigasi utama">
          <a href="#home" onClick={closeMobile}>Beranda</a>
          <a href="#packages" onClick={closeMobile}>Paket</a>
          <a href="#jadwal-crew" onClick={closeMobile}>Jadwal Crew</a>
          <a href="#how-it-works" onClick={closeMobile}>Cara Kerja</a>
          <a href="#why-us" onClick={closeMobile}>Mengapa Kami</a>
          <a href="#faq" onClick={closeMobile}>Tanya Jawab</a>
          <a className="mobile-cta" href="#booking" onClick={closeMobile}>Pesan sekarang <ArrowRight size={16} /></a>
        </nav>
        <a className="button button-small top-cta" href="#booking">Pesan sekarang <ArrowRight size={16} /></a>
        <button className="menu-button" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Buka menu">
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </header>

      <main>
        <section className="hero section-padding" id="home">
          <div className="hero-glow hero-glow-one" />
          <div className="hero-glow hero-glow-two" />
          <div className="hero-grid content-width">
            <div className="hero-copy reveal from-left" ref={heroCopyRef}>
              <div className="eyebrow">Teman wisuda, siap bantu di hari istimewa</div>
              <h1>Kamu wisuda.<br /><em>Kami yang bantu.</em></h1>
              <p className="hero-lead">Pendamping pribadi hari wisudamu. Kami mengurus detailnya sehingga kamu bisa menikmati momen tanpa ribet.</p>
              <div className="hero-actions">
                <a className="button button-primary" href="#packages">Lihat paket <ArrowRight size={18} /></a>
                <a className="button button-ghost" href="#how-it-works">Cara kerja</a>
              </div>
              <div className="trust-line"><span className="avatar-stack"><i /><i /><i /></span><span>Dipercaya wisudawan di Solo Raya & Jogja</span></div>
            </div>
            <div className="hero-visual reveal from-right reveal-delay" ref={heroVisualRef}>
              <div className="image-frame"><img src={heroImage} alt="Momen wisuda yang hangat dan berkesan" /><div className="image-badge"><Heart size={16} fill="currentColor" /><span>Make it memorable</span></div></div>
              <div className="floating-note note-one"><span className="note-icon"><Camera size={17} /></span><span><strong>Momennya aman</strong><small>Kamu tinggal menikmati</small></span></div>
              <div className="floating-note note-two"><Award size={18} /><span>Hari spesialmu,<br /><strong>dibantu sepenuh hati.</strong></span></div>
            </div>
          </div>
          <div className="scroll-cue"><span /> Scroll untuk melihat layanan</div>
        </section>

        <section className="intro section-padding section-light">
          <div className="narrow-content reveal" ref={introRef}><p className="section-kicker">A little help, a lot of memories</p><h2>Wisuda sekali,<br /><span>kenangannya selamanya.</span></h2><p>Jadikan momen wisudamu lebih tenang dan fokus merayakan kebahagiaan bersama orang tersayang. Kami bantu sisanya.</p></div>
        </section>

        <section className="services section-padding" id="why-us">
          <div className="content-width">
            <div className="section-heading reveal" ref={servicesHeadingRef}><div><p className="section-kicker">Kami ada untukmu</p><h2>Detail kecil yang<br /><span>membuat beda.</span></h2></div><p>Karena hari istimewa seharusnya diisi dengan senyum, bukan rasa khawatir.</p></div>
            <div className="service-grid">
              {services.map(({ icon: Icon, title, text }, index) => (
                <article className={`service-card reveal scale-in reveal-delay-${Math.min(index + 1, 5)}`} ref={serviceCardRefs[index]} key={title}>
                  <div className="service-icon"><Icon size={22} /></div>
                  <span className="service-number">0{index + 1}</span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="packages section-padding section-light" id="packages">
          <div className="content-width">
            <div className="center-heading reveal" ref={packagesHeadingRef}><p className="section-kicker">Temukan yang cocok</p><h2>Pilih paket wisudamu.</h2><p>Semua dirancang agar kamu bisa hadir sepenuhnya di momen yang paling berarti.</p></div>
            <div className="package-grid">
              {packages.map((item, index) => (
                <article className={`package-card ${item.featured ? 'featured' : ''} reveal reveal-delay-${index + 1}`} ref={packageCardRefs[index]} key={item.name}>
                  {item.featured && <div className="popular-label">Paling populer</div>}
                  <p className="package-label">0{index + 1} / package</p>
                  <h3>{item.name}</h3>
                  <p className="package-description">{item.description}</p>
                  <div className="package-divider" />
                  <ul>{item.features.map(feature => <li key={feature}><Check size={16} />{feature}</li>)}</ul>
                  <button className={`button ${item.featured ? 'button-primary' : 'button-outline'}`} onClick={() => setSelectedPackage(item.name)}>Pilih paket <ArrowRight size={17} /></button>
                </article>
              ))}
            </div>
            <p className="package-footnote reveal" ref={packagesFootnoteRef}>Butuh sesuatu yang lebih personal? <a href="#booking">Konsultasikan kebutuhanmu <ArrowRight size={14} /></a></p>
          </div>
        </section>

        <CrewSchedule
          crews={publicCrews}
          recordsById={recordsById}
          sessionUser={sessionUser}
          onSelectSlot={handleSelectScheduleSlot}
          onOpenAdminPanel={handleOpenAdminPanel}
        />

        <section className="steps section-padding" id="how-it-works">
          <div className="content-width">
            <div className="center-heading reveal" ref={stepsHeadingRef}><p className="section-kicker">Semudah itu</p><h2>Siap menikmati hari H?</h2><p>Tiga langkah sederhana untuk membuat hari wisudamu terasa lebih ringan.</p></div>
            <div className="steps-grid">
              {steps.map(([number, title, text], index) => (
                <div className={`step reveal reveal-delay-${index + 1}`} ref={stepRefs[index]} key={number}>
                  <div className="step-top"><span>{number}</span>{index < 2 && <div className="step-line" />}</div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="location section-padding section-light">
          <div className="content-width location-grid">
            <div className="location-art reveal from-left" ref={locationArtRef}>
              <div className="location-stamp"><MapPin size={20} /><span>Made with care</span></div>
              <div className="location-script">your<br /><strong>special day</strong></div>
              <Heart className="location-heart" size={42} fill="currentColor" />
            </div>
            <div className="location-copy reveal from-right reveal-delay" ref={locationCopyRef}>
              <p className="section-kicker">Hadir di hari wisudamu</p>
              <h2>Berangkat dari hati,<br /><span>hadir di dekatmu.</span></h2>
              <p>Kami melayani pendampingan wisuda di Solo Raya, Yogyakarta, dan sekitarnya.</p>
              <div className="location-list"><span><Check size={16} /> Solo Raya</span><span><Check size={16} /> Yogyakarta & sekitarnya</span><span><Check size={16} /> Bisa konsultasi area lain</span></div>
            </div>
          </div>
        </section>

        <section className="faq section-padding" id="faq">
          <div className="narrow-content">
            <div className="center-heading reveal" ref={faqHeadingRef}><p className="section-kicker">Punya pertanyaan?</p><h2>Kami jawab dengan senang hati.</h2></div>
            <div className="faq-list">
              {faqs.map(([question, answer], index) => (
                <div className={`faq-item reveal reveal-delay-${Math.min(index + 1, 5)} ${openFaq === index ? 'open' : ''}`} ref={faqItemRefs[index]} key={question}>
                  <button onClick={() => setOpenFaq(openFaq === index ? null : index)}><span>{question}</span><ChevronDown size={19} /></button>
                  {openFaq === index && <p>{answer}</p>}
                </div>
              ))}
            </div>
          </div>
        </section>

        <BookingForm
          prefill={bookingPrefill}
          crews={publicCrews}
          tallyUrl={adminSettings.tallyUrl}
          whatsappNumber={adminSettings.whatsappNumber}
        />
      </main>

      <footer className="footer">
        <div className="content-width footer-inner">
          <a className="brand" href="#home">
            <img className="brand-logo footer-logo" src="/Salinan_dari_Teks_paragraf_Anda_(5).png" alt="GradsmateAssist" />
          </a>
          <div className="footer-links">
            <a href="#home">Beranda</a>
            <a href="#packages">Paket</a>
            <a href="#jadwal-crew">Jadwal crew</a>
            <a href="#how-it-works">Cara kerja</a>
            <a href="#faq">Tanya jawab</a>
            <button
              type="button"
              className="footer-admin-btn"
              onClick={() => handleOpenAdminPanel()}
              aria-label="Kelola jadwal"
              title="Kelola jadwal"
            >
              <ShieldCheck size={13} />
            </button>
          </div>
          <p>© 2026 GradsmateAssist. Dibuat untuk momen yang berarti.</p>
        </div>
      </footer>

      {selectedPackage && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedPackage(null)}
        >
          <div className="booking-modal" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelectedPackage(null)} aria-label="Tutup">
              <X size={20} />
            </button>
            <div className="modal-icon">
              <Heart size={22} fill="currentColor" />
            </div>
            <p className="section-kicker">Pilihan yang manis</p>
            <h2>{selectedPackage}</h2>
            <p>
              Kami siap membantu membuat hari wisudamu terasa lebih ringan. Lengkapi jadwal wisudamu atau langsung isi form pengajuan di Tally (tanpa login).
            </p>
            <div className="modal-actions-stack">
              <button
                type="button"
                className="button button-primary"
                onClick={() => handleSelectPackageForBooking(selectedPackage)}
              >
                Atur Jadwal & Isi Pengajuan <ArrowRight size={17} />
              </button>
              <a
                className="button button-outline"
                href={sanitizeSafeHttpUrl(adminSettings.tallyUrl, TALLY_BOOKING_URL)}
                target="_blank"
                rel="noreferrer"
              >
                Langsung Buka Form Tally <ExternalLink size={17} />
              </a>
            </div>
            <div className="tally-popup-footer">
              <span>Ada pertanyaan khusus dulu?</span>
              <a
                className="wa-secondary-link"
                href={buildWhatsAppUrl(
                  `Halo GradsmateAssist, saya ingin konsultasi paket ${selectedPackage}.`,
                  adminSettings.whatsappNumber,
                )}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={15} /> Tanya Admin via WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}

      <AdminPanelModal
        isOpen={adminPanelOpen}
        onClose={() => setAdminPanelOpen(false)}
        initialDateKey={adminInitialDateKey}
        sessionToken={sessionToken}
        sessionUser={sessionUser}
        onLoginSuccess={handleLoginSuccess}
        onLogout={handleLogout}
        publicCrews={publicCrews}
        recordsById={recordsById}
        onUpdateRecord={handleUpdateRecord}
        onBatchSetDate={handleBatchSetDate}
        onResetSchedules={handleResetSchedules}
        onCrewsUpdated={handleCrewsUpdated}
        adminSettings={adminSettings}
        onSaveSettings={handleSaveAdminSettings}
      />
    </div>
  );
}

export default App;
