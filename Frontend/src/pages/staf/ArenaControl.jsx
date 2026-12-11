import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    AlertCircle,
    CheckCircle2,
    Clock3,
    Gamepad2,
    Layers,
    RefreshCw,
    ShoppingBag,
    UserRound,
    Wrench,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/axios';

const filters = [
    { label: 'Semua Ruangan', value: 'all' },
    { label: 'Tersedia', value: 'tersedia' },
    { label: 'Sedang Main', value: 'dipakai' },
    { label: 'VIP', value: 'vip' },
    { label: 'Reguler', value: 'reguler' },
];

const pageLoadTime = Date.now();

const initialSummary = {
    total_unit: 0,
    tersedia: 0,
    dipakai: 0,
    perbaikan: 0,
};

const statusStyles = {
    tersedia: {
        label: 'Tersedia',
        badge: 'bg-[#00A86B]/10 text-[#00A86B]',
        dot: '#00A86B',
    },
    dipakai: {
        label: 'Dipakai',
        badge: 'bg-[#0070D1]/10 text-[#0070D1]',
        dot: '#0070D1',
    },
    perbaikan: {
        label: 'Perbaikan',
        badge: 'bg-[#E53935]/10 text-[#E53935]',
        dot: '#E53935',
    },
};

function formatCurrency(value) {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(Number(value) || 0);
}

function getRemainingTime(transaction, now) {
    const start = new Date(transaction.waktu_mulai).getTime();
    const durationSeconds = Number(transaction.durasi_menit) * 60;

    if (!Number.isFinite(start) || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
        return null;
    }

    return {
        remaining: Math.max(0, Math.ceil((start + durationSeconds * 1000 - now) / 1000)),
        duration: durationSeconds,
    };
}

function formatCountdown(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;
    return [hours, minutes, remainingSeconds]
        .map((value) => String(value).padStart(2, '0'))
        .join(':');
}

function SummaryCard({ label, value, description, icon: Icon, color, iconStyle }) {
    return (
        <article className="flex min-w-0 items-start gap-3.5 rounded-[14px] border border-[#b8c8d8] bg-white p-[18px] shadow-[0_4px_20px_rgba(10,22,40,0.06),0_1px_4px_rgba(10,22,40,0.04)]">
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] ${iconStyle}`}>
                <Icon aria-hidden="true" size={21} />
            </span>
            <div className="flex min-w-0 flex-col gap-[5px]">
                <p className="m-0 text-xs font-semibold text-slate-500">{label}</p>
                <strong className="text-[25px] leading-[1.1] tabular-nums" style={{ color }}>
                    {value}
                </strong>
                <span className="text-[11px] text-slate-400">{description}</span>
            </div>
        </article>
    );
}

function UnitCard({ unit, now, onFinish, isFinishing, onUnavailableAction, onBook }) {
    const status = statusStyles[unit.status] ?? statusStyles.perbaikan;
    const transaction = unit.transaksi_aktif ?? unit.transaksiAktif;
    const duration = transaction ? getRemainingTime(transaction, now) : null;
    const orders = transaction?.detail_pesanan ?? transaction?.detailPesanan ?? [];
    const roomName = unit.ruangan?.nama_ruangan ?? '';
    const roomType = unit.ruangan?.tipe_ruangan?.toUpperCase() ?? 'RUANGAN';
    const consoleName = unit.jenis_konsol?.nama_jenis
        ?? unit.jenisKonsol?.nama_jenis
        ?? 'Jenis konsol tidak diketahui';
    const hourlyRate = unit.jenis_konsol?.harga_per_jam
        ?? unit.jenisKonsol?.harga_per_jam;
    const customerName = transaction?.nama_pelanggan || 'Pelanggan';
    const progress = duration
        ? Math.min(100, Math.max(0, ((duration.duration - duration.remaining) / duration.duration) * 100))
        : 0;

    return (
        <article className="flex min-h-[220px] flex-col justify-between rounded-[14px] border border-slate-200/80 bg-[#FFFFFF] p-5 shadow-[0_4px_20px_rgba(10,22,40,0.06),0_1px_4px_rgba(10,22,40,0.04)]">
            <div className="flex flex-1 flex-col">
                <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 truncate text-xs font-semibold uppercase tracking-wider text-slate-400">
                        [{roomType}] • {roomName}
                    </p>
                    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${status.badge}`}>
                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: status.dot }} />
                        {status.label}
                    </span>
                </div>

                <div className="mt-3">
                    <h3 className="mt-1 truncate text-lg font-bold text-[#000000]">{unit.nama_unit}</h3>
                    <p className="mt-0.5 truncate text-xs font-medium text-slate-500">
                        {consoleName}
                        {hourlyRate !== undefined && hourlyRate !== null
                            ? ` • ${formatCurrency(hourlyRate)} / jam`
                            : ''}
                    </p>
                </div>

                <div className="my-4 border-t border-slate-100" />

                {unit.status === 'tersedia' && (
                    <div className="flex min-h-14 flex-1 items-center justify-center py-4">
                        <p className="text-center text-sm font-medium text-slate-400">
                            Bilik Kosong — Siap Disewa
                        </p>
                    </div>
                )}

                {unit.status === 'dipakai' && (
                    <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                            <span className="flex min-w-0 items-center gap-1.5 truncate text-xs text-slate-500">
                                <UserRound aria-hidden="true" className="shrink-0 text-slate-400" size={14} />
                                <span className="truncate">{customerName}</span>
                            </span>
                            <span className="shrink-0 font-mono text-xl font-bold tabular-nums text-[#0070D1]">
                                {duration ? formatCountdown(duration.remaining) : '--:--:--'}
                            </span>
                        </div>
                        <div
                            aria-label={duration ? `Waktu sesi terpakai ${Math.round(progress)} persen` : 'Durasi sesi tidak tersedia'}
                            aria-valuemax="100"
                            aria-valuemin="0"
                            aria-valuenow={Math.round(progress)}
                            className="h-2 overflow-hidden rounded-full bg-slate-100"
                            role="progressbar"
                        >
                            <div
                                className="h-full rounded-full bg-[#0070D1] transition-[width] duration-500"
                                style={{ width: `${progress}%` }}
                            />
                        </div>
                        {orders.length > 0 ? (
                            <div className="flex items-start gap-2 text-xs font-medium text-slate-500">
                                <ShoppingBag aria-hidden="true" className="mt-0.5 shrink-0 text-slate-400" size={14} />
                                <span className="line-clamp-2">
                                    {orders.map((order) => {
                                        const product = order.produk_tambahan
                                            ?? order.produkTambahan
                                            ?? order.produk;
                                        return `${product?.nama_produk ?? 'Produk'} × ${order.qty}`;
                                    }).join(', ')}
                                </span>
                            </div>
                        ) : (
                            <p className="text-xs font-medium text-slate-400">Belum ada pesanan kantin</p>
                        )}
                    </div>
                )}

                {unit.status === 'perbaikan' && (
                    <div className="flex min-h-14 items-center justify-center py-4">
                        <p className="text-center text-sm text-[#E53935]/80">
                            Unit sedang dalam perawatan/perbaikan
                        </p>
                    </div>
                )}
            </div>

            <div className="mt-4">
                {unit.status === 'tersedia' && (
                    <button
                        className="w-full cursor-pointer rounded-xl bg-[#00A86B] py-2.5 text-sm font-semibold text-white transition hover:bg-[#008f5b]"
                        onClick={() => onBook(unit.id)}
                        type="button"
                    >
                        + Pesan Bilik
                    </button>
                )}
                {unit.status === 'dipakai' && (
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            className="min-h-10 cursor-pointer rounded-xl border border-[#0070D1] px-3 py-2 text-sm font-semibold text-[#0070D1] transition hover:bg-[#0070D1]/5"
                            onClick={() => onUnavailableAction('Penambahan pesanan belum tersedia.')}
                            type="button"
                        >
                            + Pesanan
                        </button>
                        <button
                            className="min-h-10 cursor-pointer rounded-xl bg-[#E53935] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#c62828] disabled:cursor-not-allowed disabled:opacity-60"
                            disabled={isFinishing || !transaction?.id}
                            onClick={() => {
                                const durationText = duration
                                    ? `\nSisa waktu: ${formatCountdown(duration.remaining)}`
                                    : '';
                                if (window.confirm(`Akhiri sesi ${unit.nama_unit} untuk ${customerName}?${durationText}`)) {
                                    onFinish(transaction.id);
                                }
                            }}
                            type="button"
                        >
                            {isFinishing ? 'Memproses...' : 'Selesai'}
                        </button>
                    </div>
                )}
                {unit.status === 'perbaikan' && (
                    <button
                        className="w-full cursor-not-allowed rounded-xl bg-[#E53935]/10 py-2.5 text-sm font-semibold text-[#E53935]"
                        disabled
                        type="button"
                    >
                        Dalam Perbaikan
                    </button>
                )}
            </div>
        </article>
    );
}

export default function ArenaControl() {
    const navigate = useNavigate();
    const [rooms, setRooms] = useState([]);
    const [summary, setSummary] = useState(initialSummary);
    const [filter, setFilter] = useState('all');
    const [now, setNow] = useState(pageLoadTime);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [finishingId, setFinishingId] = useState(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    const loadFloorPlan = useCallback(async (showSpinner = false) => {
        if (showSpinner) setIsRefreshing(true);
        setError('');

        try {
            const response = await api.get('/staf/denah-unit');
            if (
                response.data?.success !== true
                || !Array.isArray(response.data?.data?.ruangan)
                || !response.data?.data?.summary
                || typeof response.data?.data?.summary !== 'object'
            ) {
                throw new Error(response.data?.message || 'Format data denah unit tidak valid.');
            }

            setRooms(response.data.data.ruangan);
            setSummary({
                ...initialSummary,
                ...response.data.data.summary,
            });
        } catch (loadError) {
            setError(
                loadError.response?.data?.message
                || loadError.message
                || 'Denah unit tidak dapat dimuat.'
            );
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, []);

    useEffect(() => {
        const initialLoad = window.setTimeout(() => void loadFloorPlan(), 0);
        const refreshInterval = window.setInterval(() => void loadFloorPlan(), 30000);
        const clockInterval = window.setInterval(() => setNow(Date.now()), 1000);

        return () => {
            window.clearTimeout(initialLoad);
            window.clearInterval(refreshInterval);
            window.clearInterval(clockInterval);
        };
    }, [loadFloorPlan]);

    const handleFinish = async (transactionId) => {
        setFinishingId(transactionId);
        setError('');
        setNotice('');

        try {
            const response = await api.post(`/staf/transaksi/${transactionId}/selesai`);
            if (response.data?.success !== true) {
                throw new Error(response.data?.message || 'Sesi tidak dapat diselesaikan.');
            }

            setNotice(response.data.message || 'Sesi sewa berhasil diselesaikan.');
            await loadFloorPlan();
        } catch (finishError) {
            setError(
                finishError.response?.data?.message
                || finishError.message
                || 'Sesi sewa tidak dapat diselesaikan.'
            );
        } finally {
            setFinishingId(null);
        }
    };

    const unitsByRoomType = useMemo(() => {
        const groupedUnits = {
            vip: [],
            reguler: [],
        };

        rooms.forEach((room) => {
            if (!groupedUnits[room.tipe_ruangan]) return;

            const units = (room.unit_konsol ?? room.unitKonsol ?? []).filter((unit) => {
                const matchesFilter = filter === 'all'
                    || unit.status === filter
                    || room.tipe_ruangan === filter;

                return matchesFilter;
            });

            groupedUnits[room.tipe_ruangan].push(
                ...units.map((unit) => ({ ...unit, ruangan: room })),
            );
        });

        return [
            { type: 'vip', label: 'RUANG VIP', units: groupedUnits.vip },
            { type: 'reguler', label: 'RUANG REGULER', units: groupedUnits.reguler },
        ].filter((group) => group.units.length > 0);
    }, [filter, rooms]);

    const clockText = new Intl.DateTimeFormat('id-ID', {
        timeStyle: 'medium',
    }).format(now);

    return (
        <div className="mx-auto max-w-[1600px] space-y-6">
            <section>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#0070D1]">
                    OPERASIONAL KASIR
                </p>
                <h1 className="mt-1 text-2xl font-bold text-[#000000]">
                    Arena Control
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                    Monitoring dan operasional bilik PlayStation secara real-time
                </p>
            </section>

            <section aria-label="Ringkasan unit" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <SummaryCard
                    color="#000000"
                    icon={Layers}
                    iconStyle="bg-slate-100 text-[#000000]"
                    label="Total Unit"
                    description="Seluruh unit konsol"
                    value={summary.total_unit}
                />
                <SummaryCard
                    color="#00A86B"
                    icon={CheckCircle2}
                    iconStyle="bg-[#00A86B]/10 text-[#00A86B]"
                    label="Tersedia"
                    description="Siap disewa"
                    value={summary.tersedia}
                />
                <SummaryCard
                    color="#0070D1"
                    icon={Gamepad2}
                    iconStyle="bg-[#0070D1]/10 text-[#0070D1]"
                    label="Sedang Dipakai"
                    description="Sesi aktif"
                    value={summary.dipakai}
                />
                <SummaryCard
                    color="#E53935"
                    icon={Wrench}
                    iconStyle="bg-[#E53935]/10 text-[#E53935]"
                    label="Perbaikan"
                    description="Dalam perawatan"
                    value={summary.perbaikan}
                />
            </section>

            <section aria-label="Filter ruangan dan status" className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                    {filters.map(({ label, value }) => (
                        <button
                            aria-pressed={filter === value}
                            className={[
                                'min-h-9 cursor-pointer rounded-full border px-4 py-2 text-xs font-semibold transition',
                                filter === value
                                    ? 'border-[#0070D1] bg-[#0070D1] text-white'
                                    : 'border-slate-200 bg-white text-slate-600 hover:border-[#0070D1]/40 hover:text-[#0070D1]',
                            ].join(' ')}
                            key={value}
                            onClick={() => setFilter(value)}
                            type="button"
                        >
                            {label}
                        </button>
                    ))}
                </div>
                <button
                    className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:border-[#0070D1] hover:text-[#0070D1] disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={isRefreshing}
                    onClick={() => void loadFloorPlan(true)}
                    type="button"
                >
                    <RefreshCw aria-hidden="true" className={isRefreshing ? 'animate-spin' : ''} size={15} />
                    Refresh
                </button>
            </section>

            {error && (
                <div className="flex items-start gap-2 rounded-xl border border-[#E53935]/20 bg-[#E53935]/5 px-4 py-3 text-sm text-[#E53935]" role="alert">
                    <AlertCircle aria-hidden="true" className="mt-0.5 shrink-0" size={17} />
                    <span>{error}</span>
                </div>
            )}
            {notice && (
                <p className="rounded-xl border border-[#00A86B]/20 bg-[#00A86B]/5 px-4 py-3 text-sm text-[#008f5b]" role="status">
                    {notice}
                </p>
            )}

            {isLoading ? (
                <p className="py-16 text-center text-sm text-slate-500" role="status">
                    Memuat denah Arena...
                </p>
            ) : unitsByRoomType.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-16 text-center">
                    <Gamepad2 aria-hidden="true" className="mx-auto text-slate-300" size={34} />
                    <h2 className="mt-3 font-semibold text-slate-800">Tidak ada unit yang cocok</h2>
                    <p className="mt-1 text-sm text-slate-500">
                        Ubah kata pencarian atau filter untuk melihat unit lainnya.
                    </p>
                </div>
            ) : (
                <div className="space-y-8">
                    {unitsByRoomType.map((group) => (
                        <section aria-labelledby={`room-type-${group.type}`} key={group.type}>
                            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                <h2
                                    className="text-base font-bold uppercase tracking-wide text-slate-800"
                                    id={`room-type-${group.type}`}
                                >
                                    {group.label}
                                </h2>
                                <span className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-700 shadow-sm ring-1 ring-slate-200">
                                    <Clock3 aria-hidden="true" className="text-slate-400" size={15} />
                                    {clockText}
                                </span>
                            </div>
                            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                                {group.units.map((unit) => (
                                    <UnitCard
                                        isFinishing={finishingId === (unit.transaksi_aktif?.id ?? unit.transaksiAktif?.id)}
                                        key={unit.id}
                                        now={now}
                                        onFinish={handleFinish}
                                        onBook={(unitId) => navigate(`/staf/pesan-bilik?unit_id=${unitId}`)}
                                        onUnavailableAction={setNotice}
                                        unit={unit}
                                    />
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            )}
        </div>
    );
}
