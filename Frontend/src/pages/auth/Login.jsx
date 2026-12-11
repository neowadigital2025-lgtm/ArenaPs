import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle, Info, Loader2 } from 'lucide-react';
import api, { getCsrfCookie } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import logoCard from '../../assets/ArenaPs.png';
import './Login.css';

export default function Login() {
    const [role, setRole]           = useState('staf');   // 'staf' | 'admin'
    const [email, setEmail]         = useState('');
    const [password, setPassword]   = useState('');
    const [rememberMe, setRememberMe] = useState(false);
    const [showPass, setShowPass]   = useState(false);
    const [showForgot, setShowForgot] = useState(false);
    const [error, setError]         = useState('');
    const [loading, setLoading]     = useState(false);

    const { login }  = useAuth();
    const navigate   = useNavigate();
    const isAdmin    = role === 'admin';

    /* ── Submit ──────────────────────────────────────────────── */
    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            await getCsrfCookie();
            const res = await api.post('/login', { email, password, role });

            if (!res.data.success) {
                setError(res.data.message || 'Login gagal. Periksa kembali kredensial Anda.');
                return;
            }

            const { user } = res.data.data;
            login(user);

            navigate(user.role === 'admin' ? '/admin/dashboard' : '/staf/arena-control');
        } catch (err) {
            if (err.response?.status === 422 && err.response.data?.errors) {
                const first = Object.values(err.response.data.errors)[0];
                setError(first[0] || 'Data yang dikirim tidak valid.');
            } else {
                setError(
                    err.response?.data?.message ||
                    (err.response?.status === 429
                        ? 'Terlalu banyak percobaan login. Coba lagi beberapa saat.'
                        : 'Tidak dapat terhubung ke server. Periksa koneksi Anda.')
                );
            }
        } finally {
            setLoading(false);
        }
    };

    /* ── Tab switch ──────────────────────────────────────────── */
    const switchRole = (r) => {
        setRole(r);
        setError('');
        setShowForgot(false);
    };

    /* ── Dynamic classes ─────────────────────────────────────── */
    // Semua aksen menggunakan biru #0070D1 (hijau dilarang)
    const accentColor   = '#0070D1';
    const accentHover   = '#005bb5';
    const tabActiveText = '#0070D1';

    return (
        /* 1. Page background */
        <div className="lc-page">

            {/* 2. Card utama */}
            <div className="lc-card">

                {/* ── Header ── */}
                <div className="lc-header">
                    <img
                        src={logoCard}
                        alt="ArenaPs"
                        className="lc-logo-img"
                    />
                    <h1 className="lc-title">Selamat Datang</h1>
                    <p className="lc-subtitle">
                        {isAdmin
                            ? 'Masuk sebagai Admin untuk melanjutkan'
                            : 'Masuk sebagai Petugas Staf untuk melanjutkan'}
                    </p>
                </div>

                {/* ── Tab Role Switcher ── */}
                <div className="lc-tabs" role="tablist" aria-label="Pilih peran">
                    <button
                        role="tab"
                        type="button"
                        aria-selected={!isAdmin}
                        onClick={() => switchRole('staf')}
                        className={`lc-tab${!isAdmin ? ' lc-tab--active' : ''}`}
                        style={!isAdmin ? { color: tabActiveText } : {}}
                    >
                        Petugas Staf
                    </button>
                    <button
                        role="tab"
                        type="button"
                        aria-selected={isAdmin}
                        onClick={() => switchRole('admin')}
                        className={`lc-tab${isAdmin ? ' lc-tab--active' : ''}`}
                        style={isAdmin ? { color: tabActiveText } : {}}
                    >
                        Admin
                    </button>
                </div>

                {/* ── Error alert ── */}
                {error && (
                    <div className="lc-alert lc-alert--error" role="alert" aria-live="assertive">
                        <AlertCircle size={15} strokeWidth={2.5} />
                        <span>{error}</span>
                    </div>
                )}

                {/* ── Form ── */}
                <form onSubmit={handleSubmit} noValidate>

                    {/* Email */}
                    <div className="lc-field">
                        <label htmlFor="lc-email" className="lc-label">Email</label>
                        <input
                            id="lc-email"
                            type="email"
                            className="lc-input"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="contoh@arenaps.com"
                            autoComplete="email"
                            autoFocus
                            required
                            style={{ '--focus-color': accentColor }}
                        />
                    </div>

                    {/* Password */}
                    <div className="lc-field">
                        <label htmlFor="lc-password" className="lc-label">Kata Sandi</label>
                        <div className="lc-input-wrap">
                            <input
                                id="lc-password"
                                type={showPass ? 'text' : 'password'}
                                className="lc-input lc-input--pad-right"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••••••"
                                autoComplete="current-password"
                                required
                                style={{ '--focus-color': accentColor }}
                            />
                            <button
                                type="button"
                                className="lc-eye-toggle"
                                onClick={() => setShowPass((v) => !v)}
                                aria-label={showPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                            >
                                {showPass
                                    ? <EyeOff size={16} strokeWidth={2} />
                                    : <Eye     size={16} strokeWidth={2} />}
                            </button>
                        </div>
                    </div>

                    {/* Submit button */}
                    <button
                        type="submit"
                        className="lc-submit"
                        disabled={loading || !email || !password}
                        style={{
                            '--btn-color':       accentColor,
                            '--btn-hover-color': accentHover,
                        }}
                        aria-busy={loading}
                    >
                        {loading
                            ? <><Loader2 size={16} strokeWidth={2.5} className="lc-spin" /> Memproses...</>
                            : isAdmin
                                ? 'Masuk sebagai Admin'
                                : 'Masuk sebagai Petugas Staf'}
                    </button>

                </form>

                {/* ── Footer ── */}
                <div className="lc-footer">
                    © 2026 Sistem Informasi Internal ArenaPs
                </div>

            </div>
        </div>
    );
}
