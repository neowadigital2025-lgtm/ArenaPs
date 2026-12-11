import {
    BarChart3,
    CircleCheck,
    MonitorPlay,
    Play,
    ReceiptText,
    TriangleAlert,
    Wallet,
    Wrench,
} from 'lucide-react';
import './Dashboard.css';

const summaryItems = [
    { label: 'Total Pendapatan', icon: Wallet, tone: 'blue' },
    { label: 'PS Unit Terpakai', icon: MonitorPlay, tone: 'green' },
    { label: 'Transaksi Hari Ini', icon: ReceiptText, tone: 'purple' },
    { label: 'Alert Stok', icon: TriangleAlert, tone: 'red' },
];

const unitStatuses = [
    { label: 'Tersedia', icon: CircleCheck, tone: 'green' },
    { label: 'Dipakai', icon: Play, tone: 'blue' },
    { label: 'Perbaikan', icon: Wrench, tone: 'amber' },
];

const transactionColumns = [
    'Kode',
    'Pelanggan',
    'Unit',
    'Waktu Mulai',
    'Durasi',
    'Total',
    'Status',
];

export default function AdminDashboard() {
    return (
        <div className="admin-dashboard">
            <header className="admin-dashboard__header">
                <div>
                    <p className="admin-dashboard__eyebrow">OVERVIEW</p>
                    <h1>Dashboard Admin</h1>
                    <p className="admin-dashboard__subtitle">
                        Ringkasan operasional ArenaPs
                    </p>
                </div>
            </header>

            <section aria-label="Ringkasan hari ini" className="admin-dashboard__summary">
                {summaryItems.map(({ label, icon: Icon, tone }) => (
                    <article className="admin-dashboard__metric" key={label}>
                        <span className={`admin-dashboard__metric-icon is-${tone}`}>
                            <Icon aria-hidden="true" size={21} />
                        </span>
                        <div className="admin-dashboard__metric-copy">
                            <p>{label}</p>
                            <strong>—</strong>
                            <span>Data belum tersedia</span>
                        </div>
                    </article>
                ))}
            </section>

            <section aria-label="Statistik dan status unit" className="admin-dashboard__overview">
                <article className="admin-dashboard__panel admin-dashboard__revenue">
                    <div className="admin-dashboard__panel-heading">
                        <div>
                            <h2>Pendapatan 7 Hari Terakhir</h2>
                            <p>Ringkasan pendapatan harian</p>
                        </div>
                        <span className="admin-dashboard__period">7 hari</span>
                    </div>
                    <div className="admin-dashboard__chart-empty">
                        <span className="admin-dashboard__empty-icon">
                            <BarChart3 aria-hidden="true" size={24} />
                        </span>
                        <strong>Data pendapatan belum tersedia</strong>
                        <span>Grafik akan tampil setelah data laporan tersedia.</span>
                    </div>
                </article>

                <article className="admin-dashboard__panel admin-dashboard__unit-status">
                    <div className="admin-dashboard__panel-heading">
                        <div>
                            <h2>Status Unit Konsol</h2>
                            <p>Kondisi unit saat ini</p>
                        </div>
                    </div>
                    <div className="admin-dashboard__status-list">
                        {unitStatuses.map(({ label, icon: Icon, tone }) => (
                            <div className="admin-dashboard__status-item" key={label}>
                                <span className={`admin-dashboard__status-icon is-${tone}`}>
                                    <Icon aria-hidden="true" size={18} />
                                </span>
                                <span>{label}</span>
                                <strong>—</strong>
                            </div>
                        ))}
                    </div>
                </article>
            </section>

            <section className="admin-dashboard__panel admin-dashboard__transactions">
                <div className="admin-dashboard__panel-heading">
                    <div>
                        <h2>Riwayat Transaksi Terbaru</h2>
                        <p>Transaksi rental yang tercatat</p>
                    </div>
                </div>
                <div className="admin-dashboard__table-wrap">
                    <table>
                        <thead>
                            <tr>
                                {transactionColumns.map((column) => (
                                    <th key={column} scope="col">{column}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td className="admin-dashboard__table-empty" colSpan={transactionColumns.length}>
                                    Belum ada data transaksi untuk ditampilkan.
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
