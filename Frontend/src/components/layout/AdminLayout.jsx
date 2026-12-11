import { useEffect, useState } from 'react';
import { CalendarDays, ChevronDown, LogOut } from 'lucide-react';
import { useNavigate, Outlet } from 'react-router-dom';
import api, { getCsrfCookie } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import logo from '../../assets/Logo.png';
import AdminSidebar from './AdminSidebar';

const initialClockTime = Date.now();
const dateFormatter = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
});
const timeFormatter = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Jakarta',
});

export default function AdminLayout() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const currentDate = new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'full',
        timeStyle: 'short',
    }).format(new Date());
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [logoutError, setLogoutError] = useState('');
    const [clockTime, setClockTime] = useState(initialClockTime);

    useEffect(() => {
        const clockInterval = window.setInterval(() => setClockTime(Date.now()), 1000);
        return () => window.clearInterval(clockInterval);
    }, []);

    const clearLocalAuth = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        logout();
        navigate('/login', { replace: true });
    };

    const handleLogout = async () => {
        if (isLoggingOut) return;

        setIsLoggingOut(true);
        setLogoutError('');

        try {
            await getCsrfCookie();
            await api.post('/logout');
            clearLocalAuth();
        } catch (error) {
            if (error.response?.status === 401) {
                clearLocalAuth();
                return;
            }

            setLogoutError(
                error.response?.data?.message
                || 'Tidak dapat logout. Periksa koneksi lalu coba lagi.'
            );
        } finally {
            setIsLoggingOut(false);
        }
    };

    return (
        <div className="flex min-h-screen bg-slate-100">
            <AdminSidebar
                collapsed={isSidebarCollapsed}
                onToggle={() => setIsSidebarCollapsed((collapsed) => !collapsed)}
            />

            <div className="min-w-0 flex-1">
                <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-6 shadow-sm backdrop-blur">
                    <div className="min-w-0">
                        <p className="text-sm font-bold tracking-tight text-[#000000]">
                            Panel Manajemen ArenaPs
                        </p>
                        <p className="text-xs font-medium tabular-nums text-slate-500">
                            {dateFormatter.format(clockTime)} • {timeFormatter.format(clockTime)} WIB
                        </p>
                    </div>
                    <div className="relative">
                        <button
                            aria-expanded={isProfileOpen}
                            aria-haspopup="menu"
                            aria-label={`Profil admin ${user?.name || 'Admin'}`}
                            className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 transition hover:bg-slate-50"
                            onClick={() => {
                                setIsProfileOpen((open) => !open);
                                setLogoutError('');
                            }}
                            type="button"
                        >
                            <img
                                alt=""
                                className="h-8 w-8 object-contain"
                                src={logo}
                            />
                            <span className="hidden text-left sm:block">
                                <span className="block max-w-36 truncate text-xs font-semibold text-slate-900">
                                    {user?.name || 'Admin'}
                                </span>
                                <span className="flex items-center gap-1.5 text-[11px]">
                                    <span className="capitalize text-slate-500">{user?.role || 'admin'}</span>
                                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#00A86B]" />
                                    <span className="font-medium text-[#00A86B]">Online</span>
                                </span>
                            </span>
                            <ChevronDown aria-hidden="true" className="text-slate-500" size={16} />
                        </button>

                        {isProfileOpen && (
                            <div
                                className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
                                role="menu"
                            >
                                <div className="border-b border-slate-100 px-3 py-2.5" role="none">
                                    <p className="truncate text-sm font-semibold text-slate-900">
                                        {user?.name || 'Admin'}
                                    </p>
                                    <p className="text-xs capitalize text-slate-500">
                                        {user?.role || 'admin'}
                                    </p>
                                    <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#00A86B]/10 px-2.5 py-1 text-[11px] font-semibold text-[#00A86B]">
                                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#00A86B]" />
                                        Online
                                    </span>
                                    <div className="mt-2 flex items-start gap-2 text-xs leading-5 text-slate-500">
                                        <CalendarDays aria-hidden="true" className="mt-0.5 shrink-0" size={14} />
                                        <span>{currentDate}</span>
                                    </div>
                                </div>
                                {logoutError && (
                                    <p className="px-3 py-2 text-xs text-[#E53935]" role="alert">
                                        {logoutError}
                                    </p>
                                )}
                                <button
                                    className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[#E53935] transition hover:bg-[#E53935]/10 disabled:cursor-not-allowed disabled:opacity-60"
                                    disabled={isLoggingOut}
                                    onClick={handleLogout}
                                    role="menuitem"
                                    type="button"
                                >
                                    <LogOut aria-hidden="true" size={17} />
                                    {isLoggingOut ? 'Keluar...' : 'Keluar'}
                                </button>
                            </div>
                        )}
                    </div>
                </header>

                <main className="min-h-[calc(100vh-4rem)] min-w-0 bg-slate-100 p-4 sm:p-6 lg:p-8">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}
