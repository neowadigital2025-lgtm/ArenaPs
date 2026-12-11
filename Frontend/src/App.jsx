import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import AdminLayout from './components/layout/AdminLayout';
import AdminDashboard from './pages/admin/Dashboard';
import LaporanKeuangan from './pages/admin/LaporanKeuangan';
import ManajemenStaf from './pages/admin/ManajemenStaf';
import ProdukStok from './pages/admin/ProdukStok';
import UnitRuangan from './pages/admin/UnitRuangan';
import Login from './pages/auth/Login';
import StafLayout from './components/layout/StafLayout';
import ArenaControl from './pages/staf/ArenaControl';
import PesanBilik from './pages/staf/PesanBilik';

// Proteksi rute: redirect ke /login jika belum login
const PrivateRoute = ({ children, allowedRole }) => {
    const { user, isLoading, authError } = useAuth();

    if (isLoading) return <p role="status">Memeriksa sesi...</p>;
    if (authError) return <p role="alert">{authError}</p>;
    if (!user) return <Navigate to="/login" replace />;

    if (user.role !== allowedRole) {
        const destination = user.role === 'admin'
            ? '/admin/dashboard'
            : user.role === 'staf'
                ? '/staf/arena-control'
                : '/login';

        return <Navigate to={destination} replace />;
    }

    return children;
};

export default function App() {
    return (
        <AuthProvider>
            <BrowserRouter>
                <Routes>
                    {/* Public */}
                    <Route path="/login" element={<Login />} />

                    <Route
                        element={(
                            <PrivateRoute allowedRole="admin">
                                <AdminLayout />
                            </PrivateRoute>
                        )}
                        path="/admin"
                    >
                        <Route element={<Navigate replace to="/admin/dashboard" />} index />
                        <Route element={<AdminDashboard />} path="dashboard" />
                        <Route element={<UnitRuangan />} path="unit-ruangan" />
                        <Route element={<ProdukStok />} path="produk-stok" />
                        <Route element={<ManajemenStaf />} path="manajemen-staf" />
                        <Route element={<LaporanKeuangan />} path="laporan" />
                        <Route element={<Navigate replace to="/admin/dashboard" />} path="*" />
                    </Route>

                    {/* Protected — Staf */}
                    <Route
                        element={(
                            <PrivateRoute allowedRole="staf">
                                <StafLayout />
                            </PrivateRoute>
                        )}
                        path="/staf"
                    >
                        <Route element={<Navigate replace to="/staf/arena-control" />} index />
                        <Route element={<ArenaControl />} path="arena-control" />
                        <Route element={<PesanBilik />} path="pesan-bilik" />
                        <Route element={<Navigate replace to="/staf/arena-control" />} path="*" />
                    </Route>

                    {/* Redirect root */}
                    <Route path="/" element={<Navigate to="/login" replace />} />
                    <Route path="*" element={<Navigate to="/login" replace />} />
                </Routes>
            </BrowserRouter>
        </AuthProvider>
    );
}
