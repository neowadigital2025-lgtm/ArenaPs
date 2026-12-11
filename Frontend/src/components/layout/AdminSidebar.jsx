import { NavLink } from 'react-router-dom';
import {
    FileBarChart2,
    LayoutDashboard,
    MonitorPlay,
    PanelLeftClose,
    PanelLeftOpen,
    Package,
    Users,
} from 'lucide-react';
import logo from '../../assets/ArenaPs.png';

const menuItems = [
    { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'Unit & Ruangan', to: '/admin/unit-ruangan', icon: MonitorPlay },
    { label: 'Produk & Stok', to: '/admin/produk-stok', icon: Package },
    { label: 'Manajemen Staf', to: '/admin/manajemen-staf', icon: Users },
    { label: 'Laporan Keuangan', to: '/admin/laporan', icon: FileBarChart2 },
];

export default function AdminSidebar({ collapsed, onToggle }) {
    return (
        <aside
            className={[
                'sticky top-0 flex h-screen shrink-0 flex-col overflow-hidden border-r border-slate-200/80 bg-white shadow-sm transition-[width] duration-200',
                collapsed ? 'w-[4.5rem]' : 'w-56',
            ].join(' ')}
            id="admin-sidebar"
        >
            <div className="relative flex h-16 shrink-0 items-center justify-center border-b border-slate-200 px-1">
                {!collapsed && (
                    <img
                        alt="ArenaPs"
                        className="h-auto w-44 object-contain"
                        src={logo}
                    />
                )}
                <button
                    aria-controls="admin-sidebar"
                    aria-expanded={!collapsed}
                    aria-label={collapsed ? 'Lebarkan sidebar' : 'Ciutkan sidebar'}
                    className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-[#0070D1] ${collapsed ? '' : 'absolute right-2 top-1/2 -translate-y-1/2'}`}
                    onClick={onToggle}
                    title={collapsed ? 'Lebarkan sidebar' : 'Ciutkan sidebar'}
                    type="button"
                >
                    {collapsed
                        ? <PanelLeftOpen aria-hidden="true" size={19} />
                        : <PanelLeftClose aria-hidden="true" size={19} />}
                </button>
            </div>
            <nav
                aria-label="Menu Admin"
                className={`min-h-0 flex-1 space-y-1.5 overflow-y-auto py-5 ${collapsed ? 'px-2' : 'px-3'}`}
            >
                {menuItems.map(({ label, to, icon: Icon }) => (
                    <NavLink
                        aria-label={collapsed ? label : undefined}
                        className={({ isActive }) => [
                            'flex min-h-11 items-center rounded-xl text-sm transition-all',
                            collapsed ? 'justify-center px-0' : 'gap-3 px-3',
                            isActive
                                ? 'bg-[#0070D1] font-semibold text-white shadow-sm'
                                : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-black',
                        ].join(' ')}
                        end={to === '/admin/dashboard'}
                        key={to}
                        title={collapsed ? label : undefined}
                        to={to}
                    >
                        <Icon aria-hidden="true" size={19} />
                        {!collapsed && <span className="truncate">{label}</span>}
                    </NavLink>
                ))}
            </nav>
        </aside>
    );
}
