import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import api, { getCsrfCookie } from '../../api/axios';
import './Dashboard.css';

// Halaman dashboard sementara untuk pengujian login & logout
export default function Dashboard() {
    const { user, logout } = useAuth();
    const [logoutError, setLogoutError] = useState('');

    const handleLogout = async () => {
        setLogoutError('');

        try {
            await getCsrfCookie();
            await api.post('/logout');
            logout();
        } catch (error) {
            if (error.response?.status === 401) {
                logout();
                return;
            }

            setLogoutError('Tidak dapat logout. Periksa koneksi lalu coba lagi.');
        }
    };

    return (
        <div className="dashboard-page">
            <div className="dashboard-card">
                <h1>Selamat Datang, {user?.name}!</h1>
                <p>
                    Role kamu: <strong>{user?.role}</strong>
                </p>
                <p className="dashboard-info">Dashboard ini masih halaman sementara untuk pengujian autentikasi.</p>
                {logoutError && <p role="alert">{logoutError}</p>}
                <button className="dashboard-logout" onClick={handleLogout}>
                    Logout
                </button>
            </div>
        </div>
    );
}
