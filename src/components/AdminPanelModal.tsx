import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { WorkspaceSyncTab } from '@/components/WorkspaceSyncTab';
import {
  AdminCrewProfile,
  AdminSettings,
  CrewAreaOption,
  CrewScheduleRecord,
  CrewStatus,
  DisplayCrewStatus,
  PublicCrewProfile,
  SessionUser,
  addDaysToKey,
  formatIndonesianDate,
  toDateKey,
} from '@/data/crewSchedule';
import { googleSignIn } from '@/firebase';
import {
  AuthStatusResponse,
  bootstrapAdminAccount,
  createCrewAccount,
  deleteCrewAccount,
  fetchAdminCrews,
  fetchAuthStatus,
  loginAdmin,
  loginAdminWithGoogle,
  loginCrew,
  updateCrewAccount,
} from '@/services/api';

type AdminPanelModalProps = {
  isOpen: boolean;
  onClose: () => void;
  initialDateKey?: string;
  sessionToken: string | null;
  sessionUser: SessionUser | null;
  onLoginSuccess: (token: string, user: SessionUser) => void;
  onLogout: () => void;
  publicCrews: PublicCrewProfile[];
  recordsById: Record<string, CrewScheduleRecord>;
  onUpdateRecord: (
    dateKey: string,
    crewId: string,
    status: CrewStatus | 'unset',
    area: CrewAreaOption,
    note: string,
  ) => Promise<void>;
  onBatchSetDate: (dateKey: string, status: CrewStatus | 'unset') => Promise<void>;
  onResetSchedules: () => Promise<void>;
  onCrewsUpdated: (publicCrews: PublicCrewProfile[], schedules?: Record<string, CrewScheduleRecord>) => void;
  adminSettings: AdminSettings;
  onSaveSettings: (nextSettings: AdminSettings) => Promise<void>;
};

export function AdminPanelModal({
  isOpen,
  onClose,
  initialDateKey,
  sessionToken,
  sessionUser,
  onLoginSuccess,
  onLogout,
  publicCrews,
  recordsById,
  onUpdateRecord,
  onBatchSetDate,
  onResetSchedules,
  onCrewsUpdated,
  adminSettings,
  onSaveSettings,
}: AdminPanelModalProps) {
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const [loginMode, setLoginMode] = useState<'crew' | 'admin'>('crew');
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);

  const [crewUsername, setCrewUsername] = useState('');
  const [crewPassword, setCrewPassword] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [bootstrapPassword, setBootstrapPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<'schedule' | 'crews' | 'workspace' | 'settings'>('schedule');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(initialDateKey || todayKey);
  const [draftAreas, setDraftAreas] = useState<Record<string, CrewAreaOption>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [scheduleError, setScheduleError] = useState('');

  // Admin crew management
  const [adminCrews, setAdminCrews] = useState<AdminCrewProfile[]>([]);
  const [crewPasswordsDraft, setCrewPasswordsDraft] = useState<Record<string, string>>({});
  const [newCrewName, setNewCrewName] = useState('');
  const [newCrewUsername, setNewCrewUsername] = useState('');
  const [newCrewPassword, setNewCrewPassword] = useState('');
  const [newCrewArea, setNewCrewArea] = useState<CrewAreaOption>('Solo Raya & Yogyakarta');
  const [crewManageMsg, setCrewManageMsg] = useState('');
  const [crewManageErr, setCrewManageErr] = useState('');
  const [crewManageLoading, setCrewManageLoading] = useState(false);

  // Settings
  const [settingsTallyUrl, setSettingsTallyUrl] = useState(adminSettings.tallyUrl);
  const [settingsWa, setSettingsWa] = useState(adminSettings.whatsappNumber);
  const [settingsFeedback, setSettingsFeedback] = useState('');
  const [settingsError, setSettingsError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSelectedDateKey(initialDateKey || todayKey);
    setAuthError('');
    setFeedback('');
    setScheduleError('');
    setCrewManageMsg('');
    setCrewManageErr('');
    setSettingsFeedback('');
    setSettingsError('');
    setSettingsTallyUrl(adminSettings.tallyUrl);
    setSettingsWa(adminSettings.whatsappNumber);

    fetchAuthStatus()
      .then((status) => {
        setAuthStatus(status);
      })
      .catch(() => {
        setAuthStatus(null);
      });
  }, [isOpen, initialDateKey, todayKey, adminSettings]);

  useEffect(() => {
    if (!isOpen || !sessionToken || sessionUser?.role !== 'admin') return;
    fetchAdminCrews(sessionToken)
      .then((res) => setAdminCrews(res.crews))
      .catch(() => setAdminCrews([]));
  }, [isOpen, sessionToken, sessionUser]);

  const editableCrews = useMemo(() => {
    if (!sessionUser) return [];
    if (sessionUser.role === 'admin') {
      return publicCrews;
    }
    return publicCrews.filter((c) => c.crewId === sessionUser.crewId);
  }, [sessionUser, publicCrews]);

  useEffect(() => {
    const nextAreas: Record<string, CrewAreaOption> = {};
    const nextNotes: Record<string, string> = {};

    publicCrews.forEach((crew) => {
      const rec = recordsById[`${selectedDateKey}_${crew.crewId}`];
      nextAreas[crew.crewId] = rec?.area ?? crew.defaultArea;
      nextNotes[crew.crewId] = rec?.note ?? '';
    });

    setDraftAreas(nextAreas);
    setDraftNotes(nextNotes);
  }, [selectedDateKey, recordsById, publicCrews]);

  const monthStats = useMemo(() => {
    const monthPrefix = selectedDateKey.slice(0, 7);
    let readyTotal = 0;
    let notReadyTotal = 0;

    Object.values(recordsById).forEach((rec) => {
      if (!rec.date.startsWith(monthPrefix)) return;
      if (sessionUser?.role === 'crew' && rec.crewId !== sessionUser.crewId) return;
      if (rec.status === 'ready') readyTotal += 1;
      if (rec.status === 'not_ready') notReadyTotal += 1;
    });

    return { readyTotal, notReadyTotal };
  }, [recordsById, selectedDateKey, sessionUser]);

  if (!isOpen) return null;

  const handleCrewLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await loginCrew(crewUsername, crewPassword);
      setCrewPassword('');
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal login crew.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await loginAdmin(adminEmail, adminPassword);
      setAdminPassword('');
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal login admin.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminBootstrap = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await bootstrapAdminAccount(adminEmail, bootstrapPassword);
      setBootstrapPassword('');
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal mengaktifkan password admin.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleAdminLogin = async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      const googleRes = await googleSignIn();
      const loginRes = await loginAdminWithGoogle(googleRes.accessToken);
      onLoginSuccess(loginRes.token, loginRes.user);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Login Google dibatalkan atau gagal. Pastikan Anda masuk dengan akun Admin.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSetStatus = async (
    crewId: string,
    crewName: string,
    status: CrewStatus | 'unset',
  ) => {
    setSavingId(crewId);
    setFeedback('');
    setScheduleError('');
    try {
      await onUpdateRecord(
        selectedDateKey,
        crewId,
        status,
        draftAreas[crewId] || 'Solo Raya & Yogyakarta',
        draftNotes[crewId] || '',
      );
      const label =
        status === 'ready'
          ? 'Ready'
          : status === 'not_ready'
            ? 'Tidak Ready'
            : 'Belum Diisi';
      setFeedback(`${crewName} (${selectedDateKey}) disimpan sebagai ${label}.`);
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal.');
    } finally {
      setSavingId(null);
    }
  };

  const handleBatch = async (status: CrewStatus | 'unset') => {
    setSavingId('batch');
    setFeedback('');
    setScheduleError('');
    try {
      await onBatchSetDate(selectedDateKey, status);
      const label =
        status === 'ready'
          ? 'Ready'
          : status === 'not_ready'
            ? 'Tidak Ready'
            : 'Belum Diisi';
      setFeedback(`Semua crew pada ${selectedDateKey} diatur ke ${label}.`);
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal massal.');
    } finally {
      setSavingId(null);
    }
  };

  const handleAddCrew = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sessionToken) return;
    setCrewManageErr('');
    setCrewManageMsg('');
    setCrewManageLoading(true);
    try {
      const res = await createCrewAccount(sessionToken, {
        crewName: newCrewName,
        username: newCrewUsername,
        password: newCrewPassword,
        defaultArea: newCrewArea,
      });
      setAdminCrews(res.crews);
      onCrewsUpdated(res.publicCrews);
      setNewCrewName('');
      setNewCrewUsername('');
      setNewCrewPassword('');
      setCrewManageMsg('Akun crew baru berhasil ditambahkan.');
    } catch (err) {
      setCrewManageErr(err instanceof Error ? err.message : 'Gagal menambah crew.');
    } finally {
      setCrewManageLoading(false);
    }
  };

  const handleUpdateCrewPassword = async (crew: AdminCrewProfile) => {
    if (!sessionToken) return;
    const nextPassword = crewPasswordsDraft[crew.crewId] || '';
    if (nextPassword.length < 4) {
      setCrewManageErr(`Password baru untuk ${crew.username} minimal 4 karakter.`);
      return;
    }
    setCrewManageErr('');
    setCrewManageMsg('');
    setCrewManageLoading(true);
    try {
      const res = await updateCrewAccount(sessionToken, crew.crewId, {
        password: nextPassword,
      });
      setAdminCrews(res.crews);
      onCrewsUpdated(res.publicCrews, res.schedules);
      setCrewPasswordsDraft((prev) => ({ ...prev, [crew.crewId]: '' }));
      setCrewManageMsg(`Password untuk ${crew.username} berhasil diperbarui.`);
    } catch (err) {
      setCrewManageErr(err instanceof Error ? err.message : 'Gagal memperbarui password crew.');
    } finally {
      setCrewManageLoading(false);
    }
  };

  const handleSaveAllCrewPasswords = async () => {
    if (!sessionToken) return;
    const targets = adminCrews.filter((crew) => (crewPasswordsDraft[crew.crewId] || '').length > 0);
    if (targets.length === 0) {
      setCrewManageErr('Isi minimal satu kolom password crew terlebih dahulu.');
      return;
    }
    const invalid = targets.find((crew) => (crewPasswordsDraft[crew.crewId] || '').length < 4);
    if (invalid) {
      setCrewManageErr(`Password untuk ${invalid.username} minimal 4 karakter.`);
      return;
    }
    setCrewManageErr('');
    setCrewManageMsg('');
    setCrewManageLoading(true);
    try {
      let latestCrews = adminCrews;
      let latestPublic = publicCrews;
      let latestSchedules = recordsById;
      for (const crew of targets) {
        const res = await updateCrewAccount(sessionToken, crew.crewId, {
          password: crewPasswordsDraft[crew.crewId],
        });
        latestCrews = res.crews;
        latestPublic = res.publicCrews;
        latestSchedules = res.schedules;
      }
      setAdminCrews(latestCrews);
      onCrewsUpdated(latestPublic, latestSchedules);
      setCrewPasswordsDraft({});
      setCrewManageMsg(`Password untuk ${targets.length} crew berhasil disimpan.`);
    } catch (err) {
      setCrewManageErr(err instanceof Error ? err.message : 'Gagal menyimpan password crew.');
    } finally {
      setCrewManageLoading(false);
    }
  };

  const handleToggleCrewActive = async (crew: AdminCrewProfile) => {
    if (!sessionToken) return;
    setCrewManageErr('');
    setCrewManageMsg('');
    setCrewManageLoading(true);
    try {
      const res = await updateCrewAccount(sessionToken, crew.crewId, {
        active: !crew.active,
      });
      setAdminCrews(res.crews);
      onCrewsUpdated(res.publicCrews, res.schedules);
      setCrewManageMsg(
        `${crew.crewName} ${!crew.active ? 'diaktifkan' : 'dinonaktifkan'}.`,
      );
    } catch (err) {
      setCrewManageErr(err instanceof Error ? err.message : 'Gagal mengubah status crew.');
    } finally {
      setCrewManageLoading(false);
    }
  };

  const handleDeleteCrew = async (crew: AdminCrewProfile) => {
    if (!sessionToken) return;
    setCrewManageErr('');
    setCrewManageMsg('');
    setCrewManageLoading(true);
    try {
      const res = await deleteCrewAccount(sessionToken, crew.crewId);
      setAdminCrews(res.crews);
      onCrewsUpdated(res.publicCrews, res.schedules);
      setCrewManageMsg(`${crew.crewName} berhasil dihapus.`);
    } catch (err) {
      setCrewManageErr(err instanceof Error ? err.message : 'Gagal menghapus crew.');
    } finally {
      setCrewManageLoading(false);
    }
  };

  const handleSaveSettingsSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSettingsError('');
    setSettingsFeedback('');

    try {
      await onSaveSettings({
        tallyUrl: settingsTallyUrl.trim(),
        whatsappNumber: settingsWa.replace(/\D/g, ''),
      });
      setSettingsFeedback('Pengaturan Tally & WhatsApp berhasil disimpan.');
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-panel-title"
      onClick={onClose}
    >
      <div
        className="booking-modal admin-panel-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Tutup"
        >
          <X size={20} />
        </button>

        <div className="admin-modal-header">
          <div className="modal-icon admin-modal-icon">
            {sessionUser?.role === 'admin' ? (
              <ShieldCheck size={22} />
            ) : (
              <Users size={22} />
            )}
          </div>
          <div>
            <p className="section-kicker">Akses pengelola & crew</p>
            <h2 id="workspace-panel-title">
              {!sessionUser
                ? 'Masuk Jadwal Crew'
                : sessionUser.role === 'admin'
                  ? 'Kelola Penuh Gradsmate'
                  : `Jadwal ${sessionUser.crewName}`}
            </h2>
          </div>
        </div>

        {!sessionUser ? (
          <div className="admin-tab-body">
            <div className="admin-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={loginMode === 'crew'}
                className={`admin-tab-btn ${loginMode === 'crew' ? 'is-active' : ''}`}
                onClick={() => {
                  setLoginMode('crew');
                  setAuthError('');
                }}
              >
                <Users size={15} /> Login Crew
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={loginMode === 'admin'}
                className={`admin-tab-btn ${loginMode === 'admin' ? 'is-active' : ''}`}
                onClick={() => {
                  setLoginMode('admin');
                  setAuthError('');
                }}
              >
                <ShieldCheck size={15} /> Login Email Admin
              </button>
            </div>

            {loginMode === 'crew' ? (
              <form className="admin-pin-box" onSubmit={handleCrewLogin}>
                <label className="form-field">
                  <span>Username Crew</span>
                  <input
                    type="text"
                    value={crewUsername}
                    onChange={(e) => {
                      setCrewUsername(e.target.value);
                      setAuthError('');
                    }}
                    placeholder="Username"
                    required
                  />
                </label>
                <label className="form-field">
                  <span>Password</span>
                  <input
                    type="password"
                    value={crewPassword}
                    onChange={(e) => {
                      setCrewPassword(e.target.value);
                      setAuthError('');
                    }}
                    placeholder="Password"
                    required
                  />
                </label>
                {authError && <p className="form-message form-error">{authError}</p>}
                <button
                  type="submit"
                  className="button button-primary tally-open-btn"
                  disabled={authLoading}
                >
                  <LogIn size={16} />
                  {authLoading ? 'Memverifikasi...' : 'Masuk'}
                </button>
              </form>
            ) : (
              <div className="admin-pin-box admin-google-login-stack">
                <div className="admin-google-quick">
                  <button
                    type="button"
                    className="gsi-material-button"
                    onClick={handleGoogleAdminLogin}
                    disabled={authLoading}
                  >
                    <div className="gsi-material-button-state" />
                    <div className="gsi-material-button-content-wrapper">
                      <div className="gsi-material-button-icon">
                        <svg
                          version="1.1"
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 48 48"
                          style={{ display: 'block' }}
                        >
                          <path
                            fill="#EA4335"
                            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                          />
                          <path
                            fill="#4285F4"
                            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                          />
                          <path
                            fill="#34A853"
                            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                          />
                          <path fill="none" d="M0 0h48v48H0z" />
                        </svg>
                      </div>
                      <span className="gsi-material-button-contents">
                        {authLoading ? 'Memverifikasi...' : 'Sign in with Google'}
                      </span>
                      <span style={{ display: 'none' }}>Sign in with Google</span>
                    </div>
                  </button>
                </div>

                <div className="admin-or-divider">
                  <span>atau masuk dengan email &amp; password</span>
                </div>

                {authStatus && !authStatus.adminConfigured ? (
                  <form className="admin-pin-box" onSubmit={handleAdminBootstrap}>
                    <label className="form-field">
                      <span>Email</span>
                      <input
                        type="email"
                        value={adminEmail}
                        onChange={(e) => {
                          setAdminEmail(e.target.value);
                          setAuthError('');
                        }}
                        placeholder="Email"
                        required
                      />
                    </label>
                    <label className="form-field">
                      <span>Password (minimal 6 karakter)</span>
                      <input
                        type="password"
                        value={bootstrapPassword}
                        onChange={(e) => {
                          setBootstrapPassword(e.target.value);
                          setAuthError('');
                        }}
                        placeholder="Buat password"
                        minLength={6}
                        required
                      />
                    </label>
                    {authError && <p className="form-message form-error">{authError}</p>}
                    <button
                      type="submit"
                      className="button button-primary tally-open-btn"
                      disabled={authLoading}
                    >
                      <Lock size={16} />
                      {authLoading ? 'Menyimpan...' : 'Masuk'}
                    </button>
                  </form>
                ) : (
                  <form className="admin-pin-box" onSubmit={handleAdminLogin}>
                    <label className="form-field">
                      <span>Email</span>
                      <input
                        type="email"
                        value={adminEmail}
                        onChange={(e) => {
                          setAdminEmail(e.target.value);
                          setAuthError('');
                        }}
                        placeholder="Email"
                        required
                      />
                    </label>
                    <label className="form-field">
                      <span>Password</span>
                      <input
                        type="password"
                        value={adminPassword}
                        onChange={(e) => {
                          setAdminPassword(e.target.value);
                          setAuthError('');
                        }}
                        placeholder="Password"
                        required
                      />
                    </label>
                    {authError && <p className="form-message form-error">{authError}</p>}
                    <button
                      type="submit"
                      className="button button-primary tally-open-btn"
                      disabled={authLoading}
                    >
                      <LogIn size={16} />
                      {authLoading ? 'Memverifikasi...' : 'Masuk'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="crew-session-card">
              <div>
                <span className="crew-session-email">
                  {sessionUser.role === 'admin'
                    ? sessionUser.email
                    : `${sessionUser.crewName} (${sessionUser.username})`}
                </span>
                <p className="crew-session-role">
                  {sessionUser.role === 'admin'
                    ? 'Akses Penuh — dapat mengatur seluruh jadwal crew, menambah akun & password crew, serta mengatur link Tally.'
                    : `Akses Crew — hanya dapat mengisi status Ready / Tidak Ready untuk ${sessionUser.crewName}.`}
                </p>
              </div>
              <button type="button" className="copy-chip-btn" onClick={onLogout}>
                <LogOut size={13} /> Keluar
              </button>
            </div>

            {sessionUser.role === 'admin' && (
              <div className="admin-tabs admin-tabs-four" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'schedule'}
                  className={`admin-tab-btn ${activeTab === 'schedule' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('schedule')}
                >
                  <CalendarDays size={15} /> Jadwal Crew
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'crews'}
                  className={`admin-tab-btn ${activeTab === 'crews' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('crews')}
                >
                  <KeyRound size={15} /> Akun & Password
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'workspace'}
                  className={`admin-tab-btn ${activeTab === 'workspace' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('workspace')}
                >
                  <FileSpreadsheet size={15} /> Sheets &amp; Email
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'settings'}
                  className={`admin-tab-btn ${activeTab === 'settings' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('settings')}
                >
                  <Settings size={15} /> Tally & Kontak
                </button>
              </div>
            )}

            {(sessionUser.role === 'crew' || activeTab === 'schedule') && (
              <div className="admin-tab-body">
                <div className="admin-stats-strip">
                  <span>
                    Bulan ini: <strong>{monthStats.readyTotal}</strong> slot Ready
                  </span>
                  <span>
                    <strong>{monthStats.notReadyTotal}</strong> slot Tidak Ready
                  </span>
                </div>

                <div className="admin-date-bar">
                  <div className="admin-date-controls">
                    <button
                      type="button"
                      className="icon-circle-btn"
                      onClick={() => setSelectedDateKey(addDaysToKey(selectedDateKey, -1))}
                      aria-label="Tanggal sebelumnya"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <input
                      type="date"
                      aria-label="Pilih tanggal jadwal"
                      value={selectedDateKey}
                      onChange={(e) => {
                        if (e.target.value) setSelectedDateKey(e.target.value);
                      }}
                    />
                    <button
                      type="button"
                      className="icon-circle-btn"
                      onClick={() => setSelectedDateKey(addDaysToKey(selectedDateKey, 1))}
                      aria-label="Tanggal berikutnya"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="copy-chip-btn"
                    onClick={() => setSelectedDateKey(todayKey)}
                  >
                    Hari Ini
                  </button>
                </div>

                <p className="admin-selected-date-label">
                  {formatIndonesianDate(selectedDateKey)}
                </p>

                {sessionUser.role === 'admin' && (
                  <div className="admin-batch-row">
                    <span>Aksi cepat tanggal ini:</span>
                    <div className="admin-batch-actions">
                      <button
                        type="button"
                        className="copy-chip-btn"
                        disabled={savingId === 'batch'}
                        onClick={() => handleBatch('ready')}
                      >
                        Semua Ready
                      </button>
                      <button
                        type="button"
                        className="copy-chip-btn"
                        disabled={savingId === 'batch'}
                        onClick={() => handleBatch('not_ready')}
                      >
                        Semua Tidak Ready
                      </button>
                      <button
                        type="button"
                        className="copy-chip-btn"
                        disabled={savingId === 'batch'}
                        onClick={() => handleBatch('unset')}
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                )}

                {scheduleError && (
                  <p className="form-message form-error" role="alert">
                    {scheduleError}
                  </p>
                )}
                {feedback && (
                  <p className="form-message form-success" role="status">
                    {feedback}
                  </p>
                )}

                <div className="admin-crew-list">
                  {editableCrews.map((crew) => {
                    const record = recordsById[`${selectedDateKey}_${crew.crewId}`];
                    const currentStatus = (record?.status ?? 'unset') as DisplayCrewStatus;
                    const isSaving = savingId === crew.crewId;

                    return (
                      <div key={crew.crewId} className="admin-crew-card">
                        <div className="admin-crew-card-head">
                          <strong>{crew.crewName}</strong>
                          <span className={`slot-status status-${currentStatus}`}>
                            {currentStatus === 'ready'
                              ? 'Ready'
                              : currentStatus === 'not_ready'
                                ? 'Tidak Ready'
                                : 'Belum Diisi'}
                          </span>
                        </div>

                        <div className="crew-editor-inputs">
                          <select
                            aria-label={`Area ${crew.crewName}`}
                            value={draftAreas[crew.crewId] || crew.defaultArea}
                            onChange={(e) =>
                              setDraftAreas((prev) => ({
                                ...prev,
                                [crew.crewId]: e.target.value as CrewAreaOption,
                              }))
                            }
                          >
                            <option value="Solo Raya & Yogyakarta">
                              Solo Raya & Yogyakarta
                            </option>
                            <option value="Solo Raya">Solo Raya</option>
                            <option value="Yogyakarta">Yogyakarta</option>
                          </select>

                          <input
                            type="text"
                            aria-label={`Catatan ${crew.crewName}`}
                            value={draftNotes[crew.crewId] || ''}
                            onChange={(e) =>
                              setDraftNotes((prev) => ({
                                ...prev,
                                [crew.crewId]: e.target.value,
                              }))
                            }
                            placeholder="Catatan (opsional, misal: Siap jam 06.30)"
                            maxLength={160}
                          />
                        </div>

                        <div className="crew-status-actions admin-three-actions">
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() =>
                              handleSetStatus(crew.crewId, crew.crewName, 'ready')
                            }
                            className={`crew-toggle-btn is-ready ${
                              currentStatus === 'ready' ? 'is-selected' : ''
                            }`}
                          >
                            <Check size={14} /> Ready
                          </button>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() =>
                              handleSetStatus(crew.crewId, crew.crewName, 'not_ready')
                            }
                            className={`crew-toggle-btn is-not-ready ${
                              currentStatus === 'not_ready' ? 'is-selected' : ''
                            }`}
                          >
                            <XCircle size={14} /> Tidak Ready
                          </button>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() =>
                              handleSetStatus(crew.crewId, crew.crewName, 'unset')
                            }
                            className={`crew-toggle-btn is-unset ${
                              currentStatus === 'unset' ? 'is-selected' : ''
                            }`}
                          >
                            Kosongkan
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {sessionUser.role === 'admin' && activeTab === 'crews' && (
              <div className="admin-tab-body">
                {crewManageErr && <p className="form-message form-error">{crewManageErr}</p>}
                {crewManageMsg && <p className="form-message form-success">{crewManageMsg}</p>}

                <div className="admin-crew-list">
                  {adminCrews.map((crew) => (
                    <div key={crew.crewId} className="admin-crew-card">
                      <div className="admin-crew-card-head">
                        <div>
                          <strong>{crew.crewName}</strong>
                          <small className="crew-username-meta">
                            Username: <code>{crew.username}</code> ·{' '}
                            {crew.hasPassword ? 'Password aktif' : 'Password belum diatur'}
                          </small>
                        </div>
                        <div className="crew-card-badges">
                          <button
                            type="button"
                            className="copy-chip-btn"
                            disabled={crewManageLoading}
                            onClick={() => handleToggleCrewActive(crew)}
                          >
                            {crew.active ? 'Aktif' : 'Nonaktif'}
                          </button>
                          {!crew.isCore && (
                            <button
                              type="button"
                              className="copy-chip-btn"
                              disabled={crewManageLoading}
                              onClick={() => handleDeleteCrew(crew)}
                              aria-label={`Hapus ${crew.crewName}`}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="crew-password-row">
                        <input
                          type="password"
                          aria-label={`Password baru ${crew.username}`}
                          value={crewPasswordsDraft[crew.crewId] || ''}
                          onChange={(e) =>
                            setCrewPasswordsDraft((prev) => ({
                              ...prev,
                              [crew.crewId]: e.target.value,
                            }))
                          }
                          placeholder={`Atur / ubah password ${crew.username}`}
                          maxLength={128}
                        />
                        <button
                          type="button"
                          className="copy-chip-btn"
                          disabled={crewManageLoading}
                          onClick={() => handleUpdateCrewPassword(crew)}
                        >
                          <KeyRound size={13} /> Simpan Password
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {adminCrews.some((c) => (crewPasswordsDraft[c.crewId] || '').length > 0) && (
                  <button
                    type="button"
                    className="button button-primary tally-open-btn"
                    disabled={crewManageLoading}
                    onClick={handleSaveAllCrewPasswords}
                  >
                    <KeyRound size={16} /> Simpan Semua Password yang Diisi
                  </button>
                )}

                <form className="admin-add-crew-form" onSubmit={handleAddCrew}>
                  <p className="admin-selected-date-label">
                    <UserPlus size={15} /> Tambah Crew Baru
                  </p>
                  <div className="form-row">
                    <label className="form-field">
                      <span>Nama Tampilan</span>
                      <input
                        type="text"
                        value={newCrewName}
                        onChange={(e) => setNewCrewName(e.target.value)}
                        placeholder="Nama crew"
                        minLength={2}
                        maxLength={40}
                        required
                      />
                    </label>
                    <label className="form-field">
                      <span>Username Login (tanpa email)</span>
                      <input
                        type="text"
                        value={newCrewUsername}
                        onChange={(e) => setNewCrewUsername(e.target.value)}
                        placeholder="Username"
                        minLength={3}
                        maxLength={32}
                        required
                      />
                    </label>
                  </div>
                  <div className="form-row">
                    <label className="form-field">
                      <span>Password Crew</span>
                      <input
                        type="password"
                        value={newCrewPassword}
                        onChange={(e) => setNewCrewPassword(e.target.value)}
                        placeholder="Minimal 4 karakter"
                        minLength={4}
                        maxLength={128}
                        required
                      />
                    </label>
                    <label className="form-field">
                      <span>Area Default</span>
                      <select
                        value={newCrewArea}
                        onChange={(e) => setNewCrewArea(e.target.value as CrewAreaOption)}
                      >
                        <option value="Solo Raya & Yogyakarta">
                          Solo Raya & Yogyakarta
                        </option>
                        <option value="Solo Raya">Solo Raya</option>
                        <option value="Yogyakarta">Yogyakarta</option>
                      </select>
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="button button-primary tally-open-btn"
                    disabled={crewManageLoading}
                  >
                    <Plus size={16} /> Tambah Akun Crew
                  </button>
                </form>
              </div>
            )}

            {sessionUser.role === 'admin' && activeTab === 'workspace' && sessionToken && (
              <WorkspaceSyncTab adminToken={sessionToken} />
            )}

            {sessionUser.role === 'admin' && activeTab === 'settings' && (
              <form className="admin-tab-body" onSubmit={handleSaveSettingsSubmit}>
                <label className="form-field">
                  <span>Link Form Tally (Pop-up Pengajuan)</span>
                  <input
                    type="url"
                    value={settingsTallyUrl}
                    onChange={(e) => setSettingsTallyUrl(e.target.value)}
                    placeholder="https://tally.so/r/6DkeJA"
                    required
                  />
                </label>

                <label className="form-field">
                  <span>Nomor WhatsApp (Opsional di Pop-up)</span>
                  <input
                    type="text"
                    value={settingsWa}
                    onChange={(e) => setSettingsWa(e.target.value)}
                    placeholder="6285865702681"
                    required
                  />
                </label>

                {settingsError && <p className="form-message form-error">{settingsError}</p>}
                {settingsFeedback && (
                  <p className="form-message form-success">{settingsFeedback}</p>
                )}

                <div className="admin-settings-actions">
                  <button type="submit" className="button button-primary tally-open-btn">
                    <SlidersHorizontal size={16} /> Simpan Pengaturan
                  </button>
                  <button
                    type="button"
                    className="button button-outline tally-open-btn"
                    onClick={async () => {
                      await onResetSchedules();
                      setSettingsFeedback('Jadwal kalender dikembalikan ke contoh awal.');
                    }}
                  >
                    <RotateCcw size={16} /> Reset Jadwal Kalender ke Default
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
