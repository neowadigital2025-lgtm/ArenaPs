import { useEffect, useState } from 'react';
import {
    Activity,
    Award,
    Edit2,
    Plus,
    Search,
    Trash2,
    Users,
    X,
} from 'lucide-react';
import api from '../../api/axios';
import './ManajemenStaf.css';

const endpoint = '/admin/staf';
const securePasswordPattern = '(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{8,}';
const emptyForm = {
    name: '',
    username: '',
    email: '',
    password: '',
    admin_password: '',
};

function getResponseData(response) {
    if (response.data?.success === false) {
        throw new Error(response.data.message || 'Permintaan tidak berhasil.');
    }

    return response.data?.data;
}

function getStaffResponseData(response) {
    const data = getResponseData(response);
    if (
        !data
        || typeof data !== 'object'
        || Array.isArray(data)
        || !Array.isArray(data.staff)
        || !data.summary
        || typeof data.summary !== 'object'
    ) {
        throw new Error('Format data manajemen staf tidak valid.');
    }

    return data;
}

function getErrorMessage(error) {
    const validationErrors = Object.values(error.response?.data?.errors ?? {}).flat();
    const firstValidationError = validationErrors.find((message) => typeof message === 'string');

    return firstValidationError
        || error.response?.data?.message
        || error.message
        || 'Terjadi kesalahan. Silakan coba lagi.';
}

function formatJoinDate(value, options = { dateStyle: 'medium' }) {
    if (!value) return '—';

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';

    return new Intl.DateTimeFormat('id-ID', options).format(date);
}

function formatLastActive(value) {
    if (!value) return 'Belum pernah aktif';

    return formatJoinDate(value, { dateStyle: 'medium', timeStyle: 'short' });
}

function getActivityStatus(member) {
    if (typeof member.is_online === 'boolean') {
        return member.is_online ? 'active' : 'inactive';
    }

    if (member.activity_status) return member.activity_status;
    if (member.is_active) return 'active';

    return member.last_active_at ? 'inactive' : 'never_active';
}

function getActivityPresentation(member) {
    const status = getActivityStatus(member);

    if (status === 'active') {
        return { label: 'Aktif', className: 'is-online' };
    }

    return { label: 'Tidak Aktif', className: 'is-offline' };
}

export default function ManajemenStaf() {
    const [staff, setStaff] = useState([]);
    const [summary, setSummary] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [pageError, setPageError] = useState('');
    const [feedback, setFeedback] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [dialog, setDialog] = useState(null);
    const [form, setForm] = useState(emptyForm);
    const [dialogError, setDialogError] = useState('');

    useEffect(() => {
        let cancelled = false;

        async function loadStaff() {
            try {
                const response = await api.get(endpoint);
                const data = getStaffResponseData(response);

                if (!cancelled) {
                    setStaff(data.staff);
                    setSummary(data.summary);
                    setPageError('');
                }
            } catch (error) {
                if (!cancelled) setPageError(getErrorMessage(error));
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        }

        void loadStaff();
        const refreshInterval = window.setInterval(() => {
            void loadStaff();
        }, 60_000);

        return () => {
            cancelled = true;
            window.clearInterval(refreshInterval);
        };
    }, []);

    const refreshData = async (showLoading = true) => {
        if (showLoading) setIsLoading(true);

        try {
            const response = await api.get(endpoint);
            const data = getStaffResponseData(response);

            setStaff(data.staff);
            setSummary(data.summary);
            setPageError('');
        } catch (error) {
            setPageError(getErrorMessage(error));
        } finally {
            setIsLoading(false);
        }
    };

    const openForm = (member = null) => {
        setFeedback(null);
        setDialogError('');
        setDialog(member ?? {});
        setForm(member ? {
            name: member.name,
            username: member.username,
            email: member.email,
            password: '',
            admin_password: '',
        } : { ...emptyForm });
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (isSaving) return;

        const isEditing = Boolean(dialog?.id);
        const payload = {
            name: form.name.trim(),
            username: form.username.trim(),
            email: form.email.trim(),
        };
        if (!isEditing || form.password !== '') {
            payload.password = form.password;
        }
        if (isEditing && form.password !== '') {
            payload.admin_password = form.admin_password;
        }

        setIsSaving(true);
        setDialogError('');
        setFeedback(null);

        try {
            const response = isEditing
                ? await api.put(`${endpoint}/${dialog.id}`, payload)
                : await api.post(endpoint, payload);
            const data = getResponseData(response);
            if (!data || typeof data !== 'object') {
                throw new Error('Server tidak mengembalikan data staf.');
            }

            setDialog(null);
            setFeedback({
                type: 'success',
                message: response.data?.message || 'Data staf berhasil disimpan.',
            });
            await refreshData(false);
        } catch (error) {
            setDialogError(getErrorMessage(error));
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (member) => {
        if (!window.confirm(`Hapus akun staf "${member.name}"?`)) return;

        setFeedback(null);
        try {
            const response = await api.delete(`${endpoint}/${member.id}`);
            if (response.data?.success === false) {
                throw new Error(response.data.message || 'Akun staf tidak dapat dihapus.');
            }

            setFeedback({
                type: 'success',
                message: response.data?.message || 'Akun staf berhasil dihapus.',
            });
            await refreshData(false);
        } catch (error) {
            setFeedback({ type: 'error', message: getErrorMessage(error) });
        }
    };

    const normalizedQuery = searchQuery.trim().toLocaleLowerCase('id-ID');
    const visibleStaff = staff.filter((member) => {
        const matchesSearch = [
            member.name,
            member.username,
            member.email,
        ].some((value) => value.toLocaleLowerCase('id-ID').includes(normalizedQuery));
        const matchesStatus = statusFilter === 'all'
            || getActivityStatus(member) === statusFilter;

        return matchesSearch && matchesStatus;
    });
    return (
        <div className="manajemen-staf-page">
            <header className="manajemen-staf-page__header">
                <div>
                    <p className="manajemen-staf-page__eyebrow">MANAJEMEN AKUN</p>
                    <h1>Manajemen Staf</h1>
                    <p>Kelola akun petugas kasir dan akses staf ArenaPs.</p>
                </div>
                <button
                    className="manajemen-staf-page__primary-button"
                    onClick={() => openForm()}
                    type="button"
                >
                    <Plus aria-hidden="true" size={17} />
                    Tambah Staf Baru
                </button>
            </header>

            {feedback && (
                <div
                    className={`manajemen-staf-page__alert is-${feedback.type}`}
                    role={feedback.type === 'error' ? 'alert' : 'status'}
                >
                    <span>{feedback.message}</span>
                    <button
                        aria-label="Tutup pesan"
                        onClick={() => setFeedback(null)}
                        type="button"
                    >
                        <X aria-hidden="true" size={16} />
                    </button>
                </div>
            )}

            <section aria-label="Ringkasan statistik staf" className="manajemen-staf-page__summary">
                <article className="manajemen-staf-page__summary-card">
                    <span className="manajemen-staf-page__summary-icon is-blue">
                        <Users aria-hidden="true" size={21} />
                    </span>
                    <div>
                        <p>Total Petugas Staf</p>
                        <strong>{summary ? `${summary.total_staf} Petugas` : '—'}</strong>
                    </div>
                </article>
                <article className="manajemen-staf-page__summary-card">
                    <span className="manajemen-staf-page__summary-icon is-green">
                        <Award aria-hidden="true" size={21} />
                    </span>
                    <div className="manajemen-staf-page__newest">
                        <p>Staf Paling Aktif Bulan Ini</p>
                        <strong>
                            {summary
                                ? summary.staf_teraktif?.nama || 'Belum ada transaksi'
                                : '—'}
                        </strong>
                        <span>
                            {summary?.staf_teraktif
                                ? `${summary.staf_teraktif.jumlah_transaksi} Transaksi bulan ini`
                                : summary
                                    ? 'Belum ada transaksi bulan ini'
                                    : 'Ringkasan belum tersedia'}
                        </span>
                    </div>
                </article>
                <article className="manajemen-staf-page__summary-card">
                    <span className="manajemen-staf-page__summary-icon is-black">
                        <Activity aria-hidden="true" size={21} />
                    </span>
                    <div>
                        <p>Transaksi Staf Hari Ini</p>
                        <strong>
                            {summary ? `${summary.transaksi_hari_ini} Transaksi` : '—'}
                        </strong>
                    </div>
                </article>
            </section>

            <section aria-label="Daftar staf" className="manajemen-staf-page__panel">
                <div className="manajemen-staf-page__panel-header">
                    <div>
                        <h2>Daftar Staf/Kasir</h2>
                        <p>{visibleStaff.length} dari {staff.length} akun staf</p>
                    </div>
                    <div className="manajemen-staf-page__panel-tools">
                        <label className="manajemen-staf-page__search">
                            <Search aria-hidden="true" size={18} />
                            <input
                                onChange={(event) => setSearchQuery(event.target.value)}
                                placeholder="Cari nama, username, atau email..."
                                type="text"
                                value={searchQuery}
                            />
                            {searchQuery && (
                                <button
                                    aria-label="Hapus pencarian"
                                    onClick={() => setSearchQuery('')}
                                    type="button"
                                >
                                    <X aria-hidden="true" size={15} />
                                </button>
                            )}
                        </label>
                        <select
                            aria-label="Filter staf berdasarkan status"
                            className="manajemen-staf-page__status-filter"
                            onChange={(event) => setStatusFilter(event.target.value)}
                            value={statusFilter}
                        >
                            <option value="all">Semua Status</option>
                            <option value="active">Aktif</option>
                            <option value="inactive">Tidak Aktif</option>
                        </select>
                    </div>
                </div>

                {pageError && (
                    <div className="manajemen-staf-page__load-error" role="alert">
                        <span>{pageError}</span>
                        <button onClick={() => void refreshData()} type="button">Coba lagi</button>
                    </div>
                )}

                {isLoading ? (
                    <div aria-live="polite" className="manajemen-staf-page__loading" role="status">
                        <span className="manajemen-staf-page__spinner" />
                        Memuat daftar staf...
                    </div>
                ) : visibleStaff.length === 0 && pageError ? (
                    <div className="manajemen-staf-page__empty">
                        Daftar staf belum dapat dimuat.
                    </div>
                ) : visibleStaff.length === 0 ? (
                    <div className="manajemen-staf-page__empty">
                        {staff.length === 0
                            ? 'Belum ada akun staf. Tambahkan akun staf pertama.'
                            : 'Tidak ada staf yang cocok dengan pencarian.'}
                    </div>
                ) : (
                    <div className="manajemen-staf-page__table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Nama Lengkap</th>
                                    <th>Username</th>
                                    <th>Email</th>
                                    <th>Role</th>
                                    <th>Tanggal Bergabung</th>
                                    <th>Terakhir Aktif</th>
                                    <th title="Status login berdasarkan token; berubah setelah staf logout">Status</th>
                                    <th>Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visibleStaff.map((member) => {
                                    const activity = getActivityPresentation(member);

                                    return (
                                        <tr key={member.id}>
                                            <td className="manajemen-staf-page__name">{member.name}</td>
                                            <td>{member.username}</td>
                                            <td>{member.email}</td>
                                            <td>
                                                <span className="manajemen-staf-page__role">
                                                    Petugas Staf
                                                </span>
                                            </td>
                                            <td>{formatJoinDate(member.created_at)}</td>
                                            <td>{formatLastActive(member.last_active_at)}</td>
                                            <td>
                                                <span className={`manajemen-staf-page__activity-status ${activity.className}`}>
                                                    <span aria-hidden="true" />
                                                    {activity.label}
                                                </span>
                                            </td>
                                            <td>
                                                <div className="manajemen-staf-page__actions">
                                                    <button
                                                        aria-label={`Edit atau reset password ${member.name}`}
                                                        onClick={() => openForm(member)}
                                                        title="Edit / reset password"
                                                        type="button"
                                                    >
                                                        <Edit2 aria-hidden="true" size={16} />
                                                    </button>
                                                    <button
                                                        aria-label={`Hapus ${member.name}`}
                                                        className="is-delete"
                                                        onClick={() => void handleDelete(member)}
                                                        title="Hapus staf"
                                                        type="button"
                                                    >
                                                        <Trash2 aria-hidden="true" size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {dialog !== null && (
                <div
                    className="manajemen-staf-page__modal-backdrop"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget && !isSaving) setDialog(null);
                    }}
                >
                    <section
                        aria-labelledby="staf-dialog-title"
                        aria-modal="true"
                        className="manajemen-staf-page__modal"
                        role="dialog"
                    >
                        <header>
                            <div>
                                <p className="manajemen-staf-page__eyebrow">
                                    {dialog.id ? 'PERBARUI AKUN' : 'AKUN BARU'}
                                </p>
                                <h2 id="staf-dialog-title">
                                    {dialog.id ? 'Edit / Reset Password Staf' : 'Tambah Staf Baru'}
                                </h2>
                            </div>
                            <button
                                aria-label="Tutup formulir"
                                disabled={isSaving}
                                onClick={() => setDialog(null)}
                                type="button"
                            >
                                <X aria-hidden="true" size={19} />
                            </button>
                        </header>

                        <form onSubmit={handleSubmit}>
                            <label>
                                <span>Nama lengkap</span>
                                <input
                                    autoFocus
                                    maxLength="255"
                                    onChange={(event) => setForm((current) => ({
                                        ...current,
                                        name: event.target.value,
                                    }))}
                                    required
                                    value={form.name}
                                />
                            </label>
                            <label>
                                <span>Username</span>
                                <input
                                    autoComplete="username"
                                    maxLength="50"
                                    onChange={(event) => setForm((current) => ({
                                        ...current,
                                        username: event.target.value,
                                    }))}
                                    required
                                    value={form.username}
                                />
                            </label>
                            <label>
                                <span>Email</span>
                                <input
                                    autoComplete="email"
                                    maxLength="255"
                                    onChange={(event) => setForm((current) => ({
                                        ...current,
                                        email: event.target.value,
                                    }))}
                                    required
                                    type="email"
                                    value={form.email}
                                />
                            </label>
                            <label>
                                <span>{dialog.id ? 'Password baru (opsional)' : 'Password awal'}</span>
                                <input
                                    autoComplete="new-password"
                                    minLength="8"
                                    onChange={(event) => setForm((current) => ({
                                        ...current,
                                        password: event.target.value,
                                        admin_password: '',
                                    }))}
                                    pattern={securePasswordPattern}
                                    required={!dialog.id}
                                    type="password"
                                    value={form.password}
                                />
                                <small>
                                    {dialog.id
                                        ? 'Kosongkan jika tidak ingin mereset kata sandi staf. Password baru minimal 8 karakter dengan huruf besar, huruf kecil, dan angka.'
                                        : 'Minimal 8 karakter dengan huruf besar, huruf kecil, dan angka.'}
                                </small>
                            </label>
                            {dialog.id && form.password !== '' && (
                                <label>
                                    <span>Password admin untuk konfirmasi</span>
                                    <input
                                        autoComplete="current-password"
                                        onChange={(event) => setForm((current) => ({
                                            ...current,
                                            admin_password: event.target.value,
                                        }))}
                                        required
                                        type="password"
                                        value={form.admin_password}
                                    />
                                    <small>Masukkan password akun admin yang sedang digunakan.</small>
                                </label>
                            )}

                            {dialogError && (
                                <p className="manajemen-staf-page__form-error" role="alert">
                                    {dialogError}
                                </p>
                            )}

                            <div className="manajemen-staf-page__form-actions">
                                <button
                                    className="manajemen-staf-page__secondary-button"
                                    disabled={isSaving}
                                    onClick={() => setDialog(null)}
                                    type="button"
                                >
                                    Batal
                                </button>
                                <button
                                    className="manajemen-staf-page__primary-button"
                                    disabled={isSaving}
                                    type="submit"
                                >
                                    {isSaving ? 'Menyimpan...' : 'Simpan'}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}
        </div>
    );
}
