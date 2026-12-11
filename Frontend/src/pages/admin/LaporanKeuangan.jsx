import { useEffect, useState } from 'react';
import {
    ArrowDownToLine,
    BarChart3,
    CalendarDays,
    Printer,
    Wallet,
    X,
} from 'lucide-react';
import api from '../../api/axios';
import './LaporanKeuangan.css';

const incomeEndpoint = '/admin/laporan/pemasukan';
const transactionsEndpoint = '/admin/laporan/transaksi';
const currencyFormatter = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
});

function toDateInputValue(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

function getCurrentMonthRange() {
    const today = new Date();
    const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);

    return {
        startDate: toDateInputValue(firstDay),
        endDate: toDateInputValue(today),
    };
}

function getResponseData(response) {
    if (response.data?.success === false) {
        throw new Error(response.data.message || 'Permintaan tidak berhasil.');
    }

    return response.data?.data;
}

function getErrorMessage(error) {
    const validationErrors = Object.values(error.response?.data?.errors ?? {}).flat();
    const firstValidationError = validationErrors.find((message) => typeof message === 'string');

    return firstValidationError
        || error.response?.data?.message
        || error.message
        || 'Terjadi kesalahan saat memuat laporan.';
}

function formatCurrency(value) {
    if (value === null || value === undefined) return 'Belum tersedia';

    return currencyFormatter.format(Number(value) || 0);
}

function formatDate(value, options = { dateStyle: 'medium' }) {
    if (!value) return '—';

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';

    return new Intl.DateTimeFormat('id-ID', options).format(date);
}

function getTransactionItems(transaction) {
    return transaction.detail_pesanan ?? [];
}

function getItemName(item) {
    return item.produk_tambahan?.nama_produk ?? item.produk?.nama_produk ?? 'Produk';
}

function getOrderSummary(transaction) {
    const items = getTransactionItems(transaction);
    if (items.length === 0) return 'Tanpa pesanan tambahan';

    return items.map((item) => `${item.qty}x ${getItemName(item)}`).join(', ');
}

function getPaymentPresentation(method) {
    if (method === 'tunai') return { label: 'Tunai', className: 'is-cash' };
    if (method === 'qris') return { label: 'QRIS', className: 'is-qris' };

    return { label: 'Tidak tercatat', className: 'is-unknown' };
}

function escapeCsv(value) {
    const text = value === null || value === undefined ? '' : String(value);

    return `"${text.replaceAll('"', '""')}"`;
}

function exportCsv(summary, transactions, dateRange) {
    const rows = [
        ['Laporan Keuangan ArenaPs'],
        ['Periode', dateRange.startDate, dateRange.endDate],
        ['Total Pendapatan', summary.total_pendapatan],
        ['Pendapatan Tunai', summary.pendapatan_tunai ?? 'Data belum tersedia'],
        ['Pendapatan QRIS', summary.pendapatan_qris ?? 'Data belum tersedia'],
        ['Pendapatan Sewa PS', summary.pendapatan_sewa],
        ['Pendapatan Produk Tambahan', summary.pendapatan_produk],
        [],
        [
            'Tanggal & Jam',
            'Kode Transaksi',
            'Nama Pelanggan',
            'Unit',
            'Rincian Pesanan',
            'Kasir',
            'Metode Pembayaran',
            'Total Bayar',
        ],
        ...transactions.map((transaction) => [
            formatDate(transaction.waktu_mulai, { dateStyle: 'short', timeStyle: 'short' }),
            transaction.kode_transaksi,
            transaction.nama_pelanggan,
            transaction.unit_konsol?.nama_unit,
            getOrderSummary(transaction),
            transaction.user?.name,
            transaction.metode_pembayaran ?? 'Tidak tercatat',
            transaction.total_bayar,
        ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `laporan-keuangan-${dateRange.startDate}-${dateRange.endDate}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
}

export default function LaporanKeuangan() {
    const initialRange = getCurrentMonthRange();
    const [startDate, setStartDate] = useState(initialRange.startDate);
    const [endDate, setEndDate] = useState(initialRange.endDate);
    const [appliedRange, setAppliedRange] = useState(initialRange);
    const [summary, setSummary] = useState(null);
    const [transactions, setTransactions] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [pageError, setPageError] = useState('');
    const [filterError, setFilterError] = useState('');
    const [selectedTransaction, setSelectedTransaction] = useState(null);

    useEffect(() => {
        let cancelled = false;

        async function loadReport() {
            setIsLoading(true);
            setPageError('');

            try {
                const params = {
                    start_date: appliedRange.startDate,
                    end_date: appliedRange.endDate,
                };
                const [incomeResponse, transactionResponse] = await Promise.all([
                    api.get(incomeEndpoint, { params }),
                    api.get(transactionsEndpoint, { params }),
                ]);
                const incomeData = getResponseData(incomeResponse);
                const transactionData = getResponseData(transactionResponse);

                if (!incomeData || !Array.isArray(incomeData.grafik_harian) || !Array.isArray(transactionData)) {
                    throw new Error('Format data laporan tidak valid.');
                }

                if (!cancelled) {
                    setSummary(incomeData);
                    setTransactions(transactionData);
                }
            } catch (error) {
                if (!cancelled) setPageError(getErrorMessage(error));
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        }

        void loadReport();

        return () => {
            cancelled = true;
        };
    }, [appliedRange]);

    const handleApplyFilter = (event) => {
        event.preventDefault();
        setFilterError('');

        if (!startDate || !endDate) {
            setFilterError('Pilih tanggal awal dan tanggal akhir terlebih dahulu.');
            return;
        }

        if (startDate > endDate) {
            setFilterError('Tanggal awal tidak boleh melewati tanggal akhir.');
            return;
        }

        setAppliedRange({ startDate, endDate });
    };

    const handleExport = () => {
        if (!summary) return;
        exportCsv(summary, transactions, appliedRange);
    };

    const hasChartData = summary?.grafik_harian?.some((day) => Number(day.total) > 0);
    const maxDailyTotal = Math.max(
        0,
        ...(summary?.grafik_harian ?? []).map((day) => Number(day.total) || 0),
    );
    const methodUnavailable = summary && !summary.metode_pembayaran_tersedia;

    return (
        <div className="laporan-keuangan-page">
            <header className="laporan-keuangan-page__header">
                <div>
                    <p className="laporan-keuangan-page__eyebrow">LAPORAN & ANALISIS</p>
                    <h1>Laporan Keuangan</h1>
                    <p>Rekapitulasi pemasukan lunas operasional ArenaPs</p>
                </div>
                <div className="laporan-keuangan-page__header-actions">
                    <button
                        className="laporan-keuangan-page__secondary-button"
                        disabled={!summary || isLoading}
                        onClick={handleExport}
                        type="button"
                    >
                        <ArrowDownToLine aria-hidden="true" size={16} />
                        Export CSV
                    </button>
                    <button
                        className="laporan-keuangan-page__primary-button"
                        onClick={() => window.print()}
                        type="button"
                    >
                        <Printer aria-hidden="true" size={16} />
                        Cetak
                    </button>
                </div>
            </header>

            <form className="laporan-keuangan-page__filter" onSubmit={handleApplyFilter}>
                <label>
                    <span>Dari tanggal</span>
                    <input
                        onChange={(event) => setStartDate(event.target.value)}
                        type="date"
                        value={startDate}
                    />
                </label>
                <span className="laporan-keuangan-page__date-separator">sampai</span>
                <label>
                    <span>Sampai tanggal</span>
                    <input
                        onChange={(event) => setEndDate(event.target.value)}
                        type="date"
                        value={endDate}
                    />
                </label>
                <button
                    className="laporan-keuangan-page__primary-button"
                    disabled={isLoading}
                    type="submit"
                >
                    <CalendarDays aria-hidden="true" size={16} />
                    Terapkan Filter
                </button>
            </form>

            {filterError && (
                <p className="laporan-keuangan-page__filter-error" role="alert">{filterError}</p>
            )}

            {pageError && (
                <div className="laporan-keuangan-page__error" role="alert">
                    <span>{pageError}</span>
                    <button
                        onClick={() => setAppliedRange({ ...appliedRange })}
                        type="button"
                    >
                        Coba lagi
                    </button>
                </div>
            )}

            {methodUnavailable && (
                <div className="laporan-keuangan-page__notice" role="status">
                    Metode pembayaran belum dicatat pada data transaksi. Nilai tunai dan QRIS
                    ditampilkan sebagai belum tersedia, bukan dianggap nol.
                </div>
            )}

            <section aria-label="Ringkasan pemasukan" className="laporan-keuangan-page__summary">
                <article className="laporan-keuangan-page__metric is-blue">
                    <span className="laporan-keuangan-page__metric-icon">
                        <Wallet aria-hidden="true" size={20} />
                    </span>
                    <div>
                        <p>Total Pendapatan Bersih</p>
                        <strong>{isLoading ? 'Memuat...' : formatCurrency(summary?.total_pendapatan)}</strong>
                        <span>Transaksi lunas pada rentang tanggal terpilih</span>
                    </div>
                </article>
                <article className="laporan-keuangan-page__metric is-green">
                    <span className="laporan-keuangan-page__metric-icon">
                        <Wallet aria-hidden="true" size={20} />
                    </span>
                    <div>
                        <p>Total Pemasukan Tunai (Cash)</p>
                        <strong>{isLoading ? 'Memuat...' : formatCurrency(summary?.pendapatan_tunai)}</strong>
                        <span>{methodUnavailable ? 'Metode pembayaran tidak tercatat' : 'Pemasukan tunai'}</span>
                    </div>
                </article>
                <article className="laporan-keuangan-page__metric is-purple">
                    <span className="laporan-keuangan-page__metric-icon">
                        <Wallet aria-hidden="true" size={20} />
                    </span>
                    <div>
                        <p>Total Pemasukan QRIS</p>
                        <strong>{isLoading ? 'Memuat...' : formatCurrency(summary?.pendapatan_qris)}</strong>
                        <span>{methodUnavailable ? 'Metode pembayaran tidak tercatat' : 'Pemasukan QRIS'}</span>
                    </div>
                </article>
            </section>

            <section aria-label="Sumber pendapatan" className="laporan-keuangan-page__sources">
                <article>
                    <span>Pendapatan Sewa PS</span>
                    <strong>{isLoading ? 'Memuat...' : formatCurrency(summary?.pendapatan_sewa)}</strong>
                </article>
                <article>
                    <span>Pendapatan Produk Tambahan</span>
                    <strong>{isLoading ? 'Memuat...' : formatCurrency(summary?.pendapatan_produk)}</strong>
                </article>
            </section>

            <section aria-labelledby="laporan-chart-title" className="laporan-keuangan-page__panel">
                <div className="laporan-keuangan-page__panel-heading">
                    <div>
                        <h2 id="laporan-chart-title">Grafik Pendapatan Harian</h2>
                        <p>{formatDate(appliedRange.startDate)} – {formatDate(appliedRange.endDate)}</p>
                    </div>
                    <BarChart3 aria-hidden="true" className="laporan-keuangan-page__panel-icon" size={20} />
                </div>

                {isLoading ? (
                    <div className="laporan-keuangan-page__empty" role="status">Memuat grafik...</div>
                ) : !hasChartData ? (
                    <div className="laporan-keuangan-page__empty">
                        <BarChart3 aria-hidden="true" size={25} />
                        <strong>Belum ada pemasukan pada rentang ini</strong>
                        <span>Grafik akan tampil setelah ada transaksi lunas.</span>
                    </div>
                ) : (
                    <div aria-label="Grafik batang pendapatan harian" className="laporan-keuangan-page__chart">
                        {summary.grafik_harian.map((day) => {
                            const total = Number(day.total) || 0;
                            const height = total > 0 ? Math.max((total / maxDailyTotal) * 100, 4) : 0;

                            return (
                                <div
                                    aria-label={`${formatDate(day.tanggal)}: ${formatCurrency(total)}`}
                                    className="laporan-keuangan-page__chart-column"
                                    key={day.tanggal}
                                    title={`${formatDate(day.tanggal)}: ${formatCurrency(total)}`}
                                >
                                    <div className="laporan-keuangan-page__chart-value">
                                        {total > 0 ? formatCurrency(total) : ''}
                                    </div>
                                    <div className="laporan-keuangan-page__bar-track">
                                        <span style={{ height: `${height}%` }} />
                                    </div>
                                    <span className="laporan-keuangan-page__chart-label">
                                        {day.tanggal.slice(-2)}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

            <section aria-label="Riwayat transaksi lunas" className="laporan-keuangan-page__panel">
                <div className="laporan-keuangan-page__panel-heading">
                    <div>
                        <h2>Riwayat Transaksi Lunas</h2>
                        <p>{transactions.length} transaksi pada rentang tanggal terpilih</p>
                    </div>
                </div>

                {isLoading ? (
                    <div className="laporan-keuangan-page__empty" role="status">Memuat transaksi...</div>
                ) : transactions.length === 0 ? (
                    <div className="laporan-keuangan-page__empty">
                        Belum ada transaksi lunas pada rentang tanggal ini.
                    </div>
                ) : (
                    <div className="laporan-keuangan-page__table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Tanggal & Jam</th>
                                    <th>Kode Transaksi</th>
                                    <th>Nama Pelanggan</th>
                                    <th>Unit & Rincian Pesanan</th>
                                    <th>Kasir Bertugas</th>
                                    <th>Metode Bayar</th>
                                    <th>Total Bayar</th>
                                </tr>
                            </thead>
                            <tbody>
                                {transactions.map((transaction) => {
                                    const payment = getPaymentPresentation(transaction.metode_pembayaran);

                                    return (
                                        <tr
                                            aria-label={`Lihat rincian transaksi ${transaction.kode_transaksi}`}
                                            className="laporan-keuangan-page__transaction-row"
                                            key={transaction.id}
                                            onClick={() => setSelectedTransaction(transaction)}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Enter' || event.key === ' ') {
                                                    event.preventDefault();
                                                    setSelectedTransaction(transaction);
                                                }
                                            }}
                                            tabIndex="0"
                                            title="Klik untuk melihat rincian pesanan"
                                        >
                                            <td>{formatDate(transaction.waktu_mulai, { dateStyle: 'medium', timeStyle: 'short' })}</td>
                                            <td className="laporan-keuangan-page__code">{transaction.kode_transaksi}</td>
                                            <td>{transaction.nama_pelanggan}</td>
                                            <td>
                                                <strong>{transaction.unit_konsol?.nama_unit || '—'}</strong>
                                                <span className="laporan-keuangan-page__row-subtext">
                                                    {getOrderSummary(transaction)}
                                                </span>
                                            </td>
                                            <td>{transaction.user?.name || '—'}</td>
                                            <td>
                                                <span className={`laporan-keuangan-page__payment-badge ${payment.className}`}>
                                                    {payment.label}
                                                </span>
                                            </td>
                                            <td className="laporan-keuangan-page__total">
                                                {formatCurrency(transaction.total_bayar)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {selectedTransaction && (
                <div
                    className="laporan-keuangan-page__modal-backdrop"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setSelectedTransaction(null);
                    }}
                >
                    <section
                        aria-labelledby="transaction-detail-title"
                        aria-modal="true"
                        className="laporan-keuangan-page__modal"
                        role="dialog"
                    >
                        <header>
                            <div>
                                <p className="laporan-keuangan-page__eyebrow">DETAIL TRANSAKSI</p>
                                <h2 id="transaction-detail-title">{selectedTransaction.kode_transaksi}</h2>
                            </div>
                            <button
                                aria-label="Tutup rincian transaksi"
                                onClick={() => setSelectedTransaction(null)}
                                type="button"
                            >
                                <X aria-hidden="true" size={19} />
                            </button>
                        </header>

                        <div className="laporan-keuangan-page__detail-meta">
                            <div><span>Pelanggan</span><strong>{selectedTransaction.nama_pelanggan}</strong></div>
                            <div><span>Kasir</span><strong>{selectedTransaction.user?.name || '—'}</strong></div>
                            <div>
                                <span>Unit</span>
                                <strong>
                                    {selectedTransaction.unit_konsol?.nama_unit || '—'}
                                    {selectedTransaction.unit_konsol?.jenis_konsol?.nama_jenis
                                        ? ` · ${selectedTransaction.unit_konsol.jenis_konsol.nama_jenis}`
                                        : ''}
                                </strong>
                            </div>
                            <div><span>Waktu</span><strong>{formatDate(selectedTransaction.waktu_mulai, { dateStyle: 'medium', timeStyle: 'short' })}</strong></div>
                        </div>

                        <div className="laporan-keuangan-page__detail-items">
                            <h3>Rincian Produk Tambahan</h3>
                            {getTransactionItems(selectedTransaction).length === 0 ? (
                                <p className="laporan-keuangan-page__detail-empty">Tidak ada produk tambahan.</p>
                            ) : (
                                <ul>
                                    {getTransactionItems(selectedTransaction).map((item) => (
                                        <li key={item.id}>
                                            <div>
                                                <strong>{getItemName(item)}</strong>
                                                <span>{item.qty} × {formatCurrency(item.harga_satuan)}</span>
                                            </div>
                                            <strong>{formatCurrency(item.subtotal)}</strong>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>

                        <footer>
                            <span>Total Bayar</span>
                            <strong>{formatCurrency(selectedTransaction.total_bayar)}</strong>
                        </footer>
                    </section>
                </div>
            )}
        </div>
    );
}
