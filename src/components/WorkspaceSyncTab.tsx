import { FormEvent, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Trash2,
  Unlink,
} from 'lucide-react';
import { TALLY_BOOKING_URL, sanitizeSafeHttpUrl } from '@/config/bookingLinks';
import {
  clearGoogleAccessToken,
  getGoogleAccessToken,
  googleSignIn,
  initGoogleAuth,
  logoutGoogle,
} from '@/firebase';
import {
  WorkspaceApiError,
  createWorkspaceSheetApi,
  deleteAdminBookingApi,
  fetchAdminBookingsApi,
  linkWorkspaceSheetApi,
  sendWorkspaceGmailNotifyApi,
  syncWorkspaceSheetsApi,
  updateWorkspaceSettingsApi,
} from '@/services/api';
import { FixBookingRecord, PengajuanRecord, WorkspaceSettings } from '@/types/booking';

type WorkspaceSyncTabProps = {
  adminToken: string;
};

type PendingConfirmAction =
  | { type: 'sync_sheets'; pengajuanCount: number; fixCount: number; targetTitle: string }
  | { type: 'send_email'; recipient: string; totalCount: number; includeAllIfEmpty: boolean }
  | { type: 'unlink_sheet'; targetTitle: string }
  | { type: 'delete_booking'; bookingType: 'pengajuan' | 'fix'; id: string; label: string }
  | null;

export function WorkspaceSyncTab({ adminToken }: WorkspaceSyncTabProps) {
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(() => getGoogleAccessToken());
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authNotice, setAuthNotice] = useState('');

  const [loadingData, setLoadingData] = useState(true);
  const [pengajuanList, setPengajuanList] = useState<PengajuanRecord[]>([]);
  const [fixList, setFixList] = useState<FixBookingRecord[]>([]);
  const [workspace, setWorkspace] = useState<WorkspaceSettings>({});

  const [sheetInput, setSheetInput] = useState('');
  const [notifyEmailInput, setNotifyEmailInput] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction>(null);
  const [listView, setListView] = useState<'pengajuan' | 'fix'>('pengajuan');

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user, token) => {
        setGoogleUser(user);
        setGoogleToken(token);
      },
      () => {
        setGoogleUser(null);
        setGoogleToken(null);
      },
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadingData(true);
    fetchAdminBookingsApi(adminToken)
      .then((res) => {
        if (cancelled) return;
        setPengajuanList(res.pengajuan);
        setFixList(res.fixBookings);
        setWorkspace(res.workspace || {});
        setNotifyEmailInput(res.workspace?.adminNotifyEmail || '');
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMessage(err instanceof Error ? err.message : 'Gagal memuat data booking.');
      })
      .finally(() => {
        if (!cancelled) setLoadingData(false);
      });

    return () => {
      cancelled = true;
    };
  }, [adminToken]);

  const unsyncedPengajuanCount = useMemo(
    () => pengajuanList.filter((item) => !item.syncedToSheet).length,
    [pengajuanList],
  );
  const unsyncedFixCount = useMemo(
    () => fixList.filter((item) => !item.syncedToSheet).length,
    [fixList],
  );
  const unnotifiedCount = useMemo(
    () =>
      pengajuanList.filter((p) => !p.emailNotified).length +
      fixList.filter((f) => !f.emailNotified).length,
    [pengajuanList, fixList],
  );

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setAuthNotice('');
    setErrorMessage('');
    try {
      const res = await googleSignIn();
      setGoogleUser(res.user);
      setGoogleToken(res.accessToken);
    } catch (err) {
      setAuthNotice(
        err instanceof Error
          ? err.message
          : 'Masuk dengan Google dibatalkan atau pop-up diblokir browser. Silakan izinkan pop-up lalu coba lagi.',
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await logoutGoogle();
    setGoogleUser(null);
    setGoogleToken(null);
    setStatusMessage('Koneksi Google Workspace diputuskan.');
  };

  const handleApiError = (err: unknown, fallback: string) => {
    if (err instanceof WorkspaceApiError && err.googleAuthExpired) {
      clearGoogleAccessToken();
      setGoogleToken(null);
      setAuthNotice('Sesi Google Workspace berakhir. Silakan klik Sign in with Google kembali.');
      return;
    }
    setErrorMessage(err instanceof Error ? err.message : fallback);
  };

  const handleCreateSheet = async () => {
    if (!googleToken) return;
    setActionLoading(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await createWorkspaceSheetApi(adminToken, googleToken);
      setWorkspace(res.workspace);
      setStatusMessage('Google Spreadsheet baru berhasil dibuat dengan tab Pengajuan & Fix Booking.');
    } catch (err) {
      handleApiError(err, 'Gagal membuat Google Spreadsheet.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleLinkSheet = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!googleToken || !sheetInput.trim()) return;
    setActionLoading(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await linkWorkspaceSheetApi(adminToken, googleToken, sheetInput);
      setWorkspace(res.workspace);
      setSheetInput('');
      setStatusMessage('Google Spreadsheet berhasil ditautkan.');
    } catch (err) {
      handleApiError(err, 'Gagal menautkan Google Spreadsheet.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveNotifyEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActionLoading(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await updateWorkspaceSettingsApi(adminToken, {
        adminNotifyEmail: notifyEmailInput,
      });
      setWorkspace(res.workspace);
      setStatusMessage(`Email notifikasi disimpan: ${res.workspace.adminNotifyEmail}`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menyimpan email notifikasi.');
    } finally {
      setActionLoading(false);
    }
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirm) return;
    const action = pendingConfirm;
    setPendingConfirm(null);
    setActionLoading(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      if (action.type === 'sync_sheets') {
        if (!googleToken) return;
        const res = await syncWorkspaceSheetsApi(adminToken, googleToken);
        setPengajuanList(res.pengajuan);
        setFixList(res.fixBookings);
        setStatusMessage(
          `Sinkronisasi selesai: ${res.syncedPengajuanCount} Pengajuan & ${res.syncedFixCount} Fix Booking ditambahkan ke Google Sheets.`,
        );
      } else if (action.type === 'send_email') {
        if (!googleToken) return;
        const res = await sendWorkspaceGmailNotifyApi(
          adminToken,
          googleToken,
          action.includeAllIfEmpty,
        );
        setPengajuanList(res.pengajuan);
        setFixList(res.fixBookings);
        setStatusMessage(
          `Notifikasi email berisi ${res.notifiedCount} data booking berhasil dikirim ke ${res.sentTo}.`,
        );
      } else if (action.type === 'unlink_sheet') {
        const res = await updateWorkspaceSettingsApi(adminToken, {
          unlinkSpreadsheet: true,
        });
        setWorkspace(res.workspace);
        setStatusMessage('Tautan Google Spreadsheet dilepas.');
      } else if (action.type === 'delete_booking') {
        const res = await deleteAdminBookingApi(adminToken, action.bookingType, action.id);
        setPengajuanList(res.pengajuan);
        setFixList(res.fixBookings);
        setStatusMessage(`Data ${action.label} berhasil dihapus.`);
      }
    } catch (err) {
      handleApiError(err, 'Gagal menjalankan aksi.');
    } finally {
      setActionLoading(false);
    }
  };

  const safeSpreadsheetHref = workspace.spreadsheetUrl
    ? sanitizeSafeHttpUrl(workspace.spreadsheetUrl, TALLY_BOOKING_URL)
    : '';

  return (
    <div className="admin-tab-body">
      <div className="workspace-connect-card">
        {!googleToken ? (
          <div className="workspace-signedout-box">
            <div className="workspace-connect-copy">
              <strong>Hubungkan Google Sheets &amp; Gmail</strong>
              <p>
                Masuk dengan akun Google Admin untuk membuat atau menautkan Google Spreadsheet dan mengirim notifikasi email otomatis saat ada Pengajuan atau Fix Booking masuk.
              </p>
            </div>
            {authNotice && <p className="form-message form-error">{authNotice}</p>}
            <button
              type="button"
              className="gsi-material-button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading}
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
                  {googleLoading ? 'Menghubungkan...' : 'Sign in with Google'}
                </span>
                <span style={{ display: 'none' }}>Sign in with Google</span>
              </div>
            </button>
          </div>
        ) : (
          <div className="workspace-signedin-header">
            <div>
              <span className="workspace-connected-pill">
                <Check size={13} /> Google Sheets &amp; Gmail Terhubung
              </span>
              <small className="crew-username-meta">
                {googleUser?.email || 'Akun Google aktif di sesi ini'}
              </small>
            </div>
            <button
              type="button"
              className="copy-chip-btn"
              onClick={handleGoogleSignOut}
            >
              <LogOut size={13} /> Putuskan Google
            </button>
          </div>
        )}
      </div>

      {errorMessage && (
        <p className="form-message form-error" role="alert">
          {errorMessage}
        </p>
      )}
      {statusMessage && (
        <p className="form-message form-success" role="status">
          {statusMessage}
        </p>
      )}

      {googleToken && (
        <>
          <div className="workspace-section-card">
            <div className="workspace-card-title">
              <FileSpreadsheet size={16} />
              <strong>Google Spreadsheet Tujuan</strong>
            </div>

            {workspace.spreadsheetId ? (
              <div className="workspace-linked-sheet">
                <div>
                  <strong>{workspace.spreadsheetTitle || 'GradsmateAssist Spreadsheet'}</strong>
                  <small className="crew-username-meta">
                    Tab: <code>{workspace.pengajuanSheetName || 'Pengajuan'}</code> &amp;{' '}
                    <code>{workspace.fixBookingSheetName || 'Fix Booking'}</code>
                  </small>
                </div>
                <div className="crew-card-badges">
                  {safeSpreadsheetHref && (
                    <a
                      className="copy-chip-btn"
                      href={safeSpreadsheetHref}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink size={13} /> Buka Sheets
                    </a>
                  )}
                  <button
                    type="button"
                    className="copy-chip-btn"
                    disabled={actionLoading}
                    onClick={() =>
                      setPendingConfirm({
                        type: 'unlink_sheet',
                        targetTitle: workspace.spreadsheetTitle || 'Spreadsheet ini',
                      })
                    }
                  >
                    <Unlink size={13} /> Lepas
                  </button>
                </div>
              </div>
            ) : (
              <div className="workspace-sheet-setup">
                <button
                  type="button"
                  className="button button-primary tally-open-btn"
                  disabled={actionLoading}
                  onClick={handleCreateSheet}
                >
                  <Plus size={16} /> Buat Google Spreadsheet Baru Otomatis
                </button>

                <form className="crew-password-row" onSubmit={handleLinkSheet}>
                  <input
                    type="text"
                    value={sheetInput}
                    onChange={(e) => setSheetInput(e.target.value)}
                    placeholder="Atau tempel Link / ID Google Spreadsheet yang sudah ada"
                    required
                  />
                  <button
                    type="submit"
                    className="copy-chip-btn"
                    disabled={actionLoading}
                  >
                    <Link2 size={13} /> Tautkan
                  </button>
                </form>
              </div>
            )}
          </div>

          <form className="workspace-section-card" onSubmit={handleSaveNotifyEmail}>
            <div className="workspace-card-title">
              <Mail size={16} />
              <strong>Email Penerima Notifikasi Admin</strong>
            </div>
            <div className="crew-password-row">
              <input
                type="email"
                value={notifyEmailInput}
                onChange={(e) => setNotifyEmailInput(e.target.value)}
                placeholder="riekedevif@gmail.com"
                required
              />
              <button type="submit" className="copy-chip-btn" disabled={actionLoading}>
                Simpan Email
              </button>
            </div>
          </form>

          <div className="workspace-actions-bar">
            <button
              type="button"
              className="button button-primary tally-open-btn"
              disabled={
                actionLoading ||
                !workspace.spreadsheetId ||
                (unsyncedPengajuanCount === 0 && unsyncedFixCount === 0)
              }
              onClick={() =>
                setPendingConfirm({
                  type: 'sync_sheets',
                  pengajuanCount: unsyncedPengajuanCount,
                  fixCount: unsyncedFixCount,
                  targetTitle: workspace.spreadsheetTitle || 'Google Spreadsheet',
                })
              }
            >
              <RefreshCw size={15} />
              Sinkronkan ke Sheets ({unsyncedPengajuanCount + unsyncedFixCount} baru)
            </button>

            <button
              type="button"
              className="button button-outline tally-open-btn"
              disabled={
                actionLoading ||
                (pengajuanList.length === 0 && fixList.length === 0)
              }
              onClick={() =>
                setPendingConfirm({
                  type: 'send_email',
                  recipient: workspace.adminNotifyEmail || 'riekedevif@gmail.com',
                  totalCount:
                    unnotifiedCount > 0
                      ? unnotifiedCount
                      : Math.min(10, pengajuanList.length) + Math.min(10, fixList.length),
                  includeAllIfEmpty: unnotifiedCount === 0,
                })
              }
            >
              <Mail size={15} />
              {unnotifiedCount > 0
                ? `Kirim Notif Email (${unnotifiedCount} baru)`
                : 'Kirim Ringkasan ke Email Admin'}
            </button>
          </div>
        </>
      )}

      <div className="workspace-section-card">
        <div className="admin-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={listView === 'pengajuan'}
            className={`admin-tab-btn ${listView === 'pengajuan' ? 'is-active' : ''}`}
            onClick={() => setListView('pengajuan')}
          >
            Pengajuan ({pengajuanList.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={listView === 'fix'}
            className={`admin-tab-btn ${listView === 'fix' ? 'is-active' : ''}`}
            onClick={() => setListView('fix')}
          >
            Fix Booking ({fixList.length})
          </button>
        </div>

        {loadingData ? (
          <p className="crew-session-role">Memuat data pengajuan &amp; fix booking...</p>
        ) : listView === 'pengajuan' ? (
          pengajuanList.length === 0 ? (
            <p className="crew-session-role">Belum ada data Form Pengajuan masuk.</p>
          ) : (
            <div className="workspace-records-list">
              {pengajuanList.map((item) => (
                <div key={item.id} className="admin-crew-card">
                  <div className="admin-crew-card-head">
                    <div>
                      <strong>{item.namaLengkap}</strong>
                      <small className="crew-username-meta">
                        {item.whatsapp} · {item.hariWisuda}, {item.tanggalWisuda} · {item.durasiJam} jam
                      </small>
                      <small className="crew-username-meta">
                        {item.pilihanTarifLabel} · Input: {item.submittedDate} {item.submittedTime}
                      </small>
                    </div>
                    <div className="crew-card-badges">
                      <span
                        className={`slot-status ${
                          item.syncedToSheet ? 'status-ready' : 'status-unset'
                        }`}
                      >
                        {item.syncedToSheet ? 'Sheet OK' : 'Belum Sheet'}
                      </span>
                      <span
                        className={`slot-status ${
                          item.emailNotified ? 'status-ready' : 'status-unset'
                        }`}
                      >
                        {item.emailNotified ? 'Email OK' : 'Belum Email'}
                      </span>
                      <button
                        type="button"
                        className="copy-chip-btn"
                        disabled={actionLoading}
                        onClick={() =>
                          setPendingConfirm({
                            type: 'delete_booking',
                            bookingType: 'pengajuan',
                            id: item.id,
                            label: `Pengajuan ${item.namaLengkap}`,
                          })
                        }
                        aria-label={`Hapus ${item.namaLengkap}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : fixList.length === 0 ? (
          <p className="crew-session-role">Belum ada data Form Fix Booking masuk.</p>
        ) : (
          <div className="workspace-records-list">
            {fixList.map((item) => (
              <div key={item.id} className="admin-crew-card">
                <div className="admin-crew-card-head">
                  <div>
                    <strong>{item.namaPengisi}</strong>
                    <small className="crew-username-meta">
                      {item.nomorPengisi} · {item.hariBooking}, {item.tanggalBooking} ({item.jamMulai} -{' '}
                      {item.jamSelesai})
                    </small>
                    <small className="crew-username-meta">
                      DP: Rp {item.pembayaranDp.toLocaleString('id-ID')} · Otomatis:{' '}
                      {item.tanggalInputOtomatis} {item.jamInputOtomatis}
                    </small>
                  </div>
                  <div className="crew-card-badges">
                    <span
                      className={`slot-status ${
                        item.syncedToSheet ? 'status-ready' : 'status-unset'
                      }`}
                    >
                      {item.syncedToSheet ? 'Sheet OK' : 'Belum Sheet'}
                    </span>
                    <span
                      className={`slot-status ${
                        item.emailNotified ? 'status-ready' : 'status-unset'
                      }`}
                    >
                      {item.emailNotified ? 'Email OK' : 'Belum Email'}
                    </span>
                    <button
                      type="button"
                      className="copy-chip-btn"
                      disabled={actionLoading}
                      onClick={() =>
                        setPendingConfirm({
                          type: 'delete_booking',
                          bookingType: 'fix',
                          id: item.id,
                          label: `Fix Booking ${item.namaPengisi}`,
                        })
                      }
                      aria-label={`Hapus ${item.namaPengisi}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {pendingConfirm && (
        <div
          className="workspace-confirm-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="workspace-confirm-title"
        >
          <div className="workspace-confirm-box">
            <h3 id="workspace-confirm-title">Konfirmasi Aksi</h3>
            <p>
              {pendingConfirm.type === 'sync_sheets'
                ? `Tambahkan ${pendingConfirm.pengajuanCount} baris Pengajuan dan ${pendingConfirm.fixCount} baris Fix Booking ke spreadsheet "${pendingConfirm.targetTitle}"?`
                : pendingConfirm.type === 'send_email'
                  ? `Kirim email notifikasi berisi ${pendingConfirm.totalCount} data booking ke ${pendingConfirm.recipient} melalui Gmail?`
                  : pendingConfirm.type === 'unlink_sheet'
                    ? `Lepaskan tautan spreadsheet "${pendingConfirm.targetTitle}" dari aplikasi? (File di Google Drive Anda tidak dihapus.)`
                    : `Hapus data ${pendingConfirm.label}? Tindakan ini tidak dapat dibatalkan.`}
            </p>
            <div className="workspace-confirm-actions">
              <button
                type="button"
                className="button button-outline"
                onClick={() => setPendingConfirm(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={executeConfirmedAction}
              >
                Ya, Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
