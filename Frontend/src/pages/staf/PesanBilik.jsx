import { useEffect, useMemo, useState } from 'react';
import {
    AlertCircle,
    Banknote,
    CheckCircle2,
    ChevronDown,
    Clock3,
    Gamepad2,
    LoaderCircle,
    Minus,
    Plus,
    QrCode,
    ShoppingBag,
    UserRound,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../api/axios';

const quickDurations = [1, 2, 3, 4, 5];

function formatCurrency(value) {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(Number(value) || 0);
}

function formatTime(date) {
    return new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: 'Asia/Jakarta',
    }).format(date);
}

function getErrorMessage(error) {
    const apiMessage = error.response?.data?.message || error.message;
    const validationErrors = Object.values(error.response?.data?.errors ?? {})
        .flat()
        .filter(Boolean);

    return validationErrors.length > 0
        ? `${apiMessage} ${validationErrors.join(' ')}`
        : apiMessage || 'Pemesanan tidak dapat diproses. Silakan coba lagi.';
}

export default function PesanBilik() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const requestedUnitId = searchParams.get('unit_id') ?? '';
    const [units, setUnits] = useState([]);
    const [products, setProducts] = useState([]);
    const [selectedUnitId, setSelectedUnitId] = useState(requestedUnitId);
    const [customerName, setCustomerName] = useState('');
    const [durationHours, setDurationHours] = useState('1');
    const [selectedProducts, setSelectedProducts] = useState({});
    const [isProductsOpen, setIsProductsOpen] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState('');
    const [currentTime, setCurrentTime] = useState(() => new Date());
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    useEffect(() => {
        let isMounted = true;

        const loadBookingData = async () => {
            setError('');

            try {
                const response = await api.get('/staf/denah-unit');
                const data = response.data?.data;

                if (
                    response.data?.success !== true
                    || !Array.isArray(data?.ruangan)
                ) {
                    throw new Error(response.data?.message || 'Data denah unit tidak valid.');
                }

                const availableUnits = data.ruangan.flatMap((room) => (
                    (room.unit_konsol ?? room.unitKonsol ?? [])
                        .filter((unit) => unit.status === 'tersedia' && unit.is_active !== false)
                        .map((unit) => ({ ...unit, ruangan: room }))
                ));

                if (isMounted) {
                    setUnits(availableUnits);
                    setProducts(Array.isArray(data.produk) ? data.produk : []);
                }
            } catch (loadError) {
                if (isMounted) setError(getErrorMessage(loadError));
            } finally {
                if (isMounted) setIsLoading(false);
            }
        };

        void loadBookingData();

        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        const timer = window.setInterval(() => setCurrentTime(new Date()), 30000);
        return () => window.clearInterval(timer);
    }, []);

    const selectedUnit = units.find((unit) => String(unit.id) === selectedUnitId);
    const parsedDuration = Number(durationHours);
    const isDurationValid = Number.isInteger(parsedDuration) && parsedDuration >= 1;
    const estimatedEnd = isDurationValid
        ? new Date(currentTime.getTime() + parsedDuration * 60 * 60 * 1000)
        : null;

    const orderItems = useMemo(() => (
        products
            .filter((product) => Number(selectedProducts[product.id]) > 0)
            .map((product) => ({
                ...product,
                qty: Number(selectedProducts[product.id]),
                subtotal: Number(product.harga) * Number(selectedProducts[product.id]),
            }))
    ), [products, selectedProducts]);

    const rentCost = selectedUnit && isDurationValid
        ? Number(selectedUnit.jenis_konsol?.harga_per_jam ?? selectedUnit.jenisKonsol?.harga_per_jam ?? 0)
            * parsedDuration
        : 0;
    const orderCost = orderItems.reduce((total, item) => total + item.subtotal, 0);
    const totalCost = rentCost + orderCost;

    const changeProductQuantity = (product, change) => {
        setSelectedProducts((current) => {
            const currentQty = Number(current[product.id]) || 0;
            const nextQty = Math.min(Number(product.stok), Math.max(0, currentQty + change));
            const next = { ...current };

            if (nextQty === 0) {
                delete next[product.id];
            } else {
                next[product.id] = nextQty;
            }

            return next;
        });
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (isSubmitting) return;

        if (!paymentMethod) {
            setError('Pilih metode pembayaran untuk melunasi tagihan.');
            return;
        }

        if (!selectedUnit || !isDurationValid) {
            setError('Pilih unit yang tersedia dan durasi minimal satu jam.');
            return;
        }

        setIsSubmitting(true);
        setError('');
        setNotice('');

        try {
            const response = await api.post('/staf/transaksi/mulai', {
                unit_konsol_id: Number(selectedUnit.id),
                nama_pelanggan: customerName.trim(),
                durasi_jam: parsedDuration,
                metode_bayar: paymentMethod,
                ...(orderItems.length > 0
                    ? {
                        pesanan: orderItems.map(({ id, qty }) => ({
                            produk_id: Number(id),
                            qty,
                        })),
                    }
                    : {}),
            });

            if (response.data?.success !== true) {
                throw new Error(response.data?.message || 'Transaksi tidak dapat disimpan.');
            }

            setNotice(response.data.message || 'Pembayaran lunas dan sesi bilik berhasil dimulai.');
            window.setTimeout(() => navigate('/staf/arena-control', { replace: true }), 1200);
        } catch (submitError) {
            setError(getErrorMessage(submitError));
        } finally {
            setIsSubmitting(false);
        }
    };

    const consoleName = selectedUnit?.jenis_konsol?.nama_jenis
        ?? selectedUnit?.jenisKonsol?.nama_jenis
        ?? 'Pilih unit konsol';
    const hourlyRate = selectedUnit?.jenis_konsol?.harga_per_jam
        ?? selectedUnit?.jenisKonsol?.harga_per_jam
        ?? 0;

    return (
        <div className="mx-auto max-w-[1400px] space-y-6">
            <header>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#0070D1]">
                    OPERASIONAL KASIR
                </p>
                <h1 className="mt-1 text-2xl font-bold text-[#000000]">Pesan Bilik</h1>
                <p className="mt-1 text-sm text-slate-500">
                    Pilih unit, durasi, dan lunasi pembayaran sebelum sesi dimulai.
                </p>
            </header>

            {error && (
                <div className="flex items-start gap-2 rounded-xl border border-[#E53935]/20 bg-[#E53935]/5 px-4 py-3 text-sm text-[#E53935]" role="alert">
                    <AlertCircle aria-hidden="true" className="mt-0.5 shrink-0" size={17} />
                    <span>{error}</span>
                </div>
            )}
            {notice && (
                <div className="flex items-center gap-2 rounded-xl border border-[#00A86B]/20 bg-[#00A86B]/5 px-4 py-3 text-sm font-medium text-[#008f5b]" role="status">
                    <CheckCircle2 aria-hidden="true" size={17} />
                    <span>{notice} Mengalihkan ke Arena Control...</span>
                </div>
            )}

            {isLoading ? (
                <div className="rounded-[14px] border border-slate-200/80 bg-[#FFFFFF] p-10 text-center text-sm text-slate-500 shadow-sm" role="status">
                    Memuat unit dan produk tersedia...
                </div>
            ) : (
                <form className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12" onSubmit={handleSubmit}>
                    <section className="space-y-6 lg:col-span-7">
                        <article className="rounded-[14px] border border-slate-200/80 bg-[#FFFFFF] p-5 shadow-sm sm:p-6">
                            <div className="mb-5 flex items-center gap-3">
                                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0070D1]/10 text-[#0070D1]">
                                    <Gamepad2 aria-hidden="true" size={20} />
                                </span>
                                <div>
                                    <h2 className="text-base font-bold text-[#000000]">Informasi Sesi</h2>
                                    <p className="text-xs text-slate-500">Pilih bilik yang akan digunakan pelanggan.</p>
                                </div>
                            </div>

                            <label className="block text-xs font-semibold text-slate-600" htmlFor="booking-unit">
                                Unit konsol tersedia <span className="text-[#E53935]">*</span>
                            </label>
                            <div className="relative mt-2">
                                <select
                                    className="min-h-12 w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-3 pr-10 text-sm font-medium text-slate-800 outline-none transition focus:border-[#0070D1] focus:ring-2 focus:ring-[#0070D1]/10 disabled:bg-slate-50"
                                    id="booking-unit"
                                    onChange={(event) => setSelectedUnitId(event.target.value)}
                                    required
                                    value={selectedUnitId}
                                >
                                    <option value="">Pilih unit bilik</option>
                                    {units.map((unit) => (
                                        <option key={unit.id} value={unit.id}>
                                            {unit.ruangan?.tipe_ruangan?.toUpperCase() ?? 'RUANGAN'} • {unit.ruangan?.nama_ruangan} — {unit.nama_unit} ({unit.jenis_konsol?.nama_jenis ?? unit.jenisKonsol?.nama_jenis})
                                        </option>
                                    ))}
                                </select>
                                <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                            </div>
                            {units.length === 0 && (
                                <p className="mt-2 text-xs font-medium text-[#E53935]">
                                    Tidak ada unit tersedia untuk disewa saat ini.
                                </p>
                            )}
                            {selectedUnit && (
                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3">
                                    <span className="text-xs font-medium text-slate-600">
                                        [{selectedUnit.ruangan?.tipe_ruangan?.toUpperCase() ?? 'RUANGAN'}] {selectedUnit.ruangan?.nama_ruangan} • {consoleName}
                                    </span>
                                    <span className="text-xs font-bold text-[#0070D1]">
                                        {formatCurrency(hourlyRate)} / jam
                                    </span>
                                </div>
                            )}

                            <div className="mt-5">
                                <label className="mb-2 block text-xs font-semibold text-slate-600" htmlFor="customer-name">
                                    Nama pelanggan <span className="text-[#E53935]">*</span>
                                </label>
                                <div className="relative">
                                    <UserRound aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                                    <input
                                        autoComplete="off"
                                        className="min-h-12 w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#0070D1] focus:ring-2 focus:ring-[#0070D1]/10"
                                        id="customer-name"
                                        maxLength={100}
                                        onChange={(event) => setCustomerName(event.target.value)}
                                        placeholder="Masukkan nama pelanggan..."
                                        required
                                        value={customerName}
                                    />
                                </div>
                            </div>

                            <div className="mt-5">
                                <div className="mb-2 flex items-center justify-between gap-3">
                                    <label className="text-xs font-semibold text-slate-600" htmlFor="duration-hours">
                                        Durasi main <span className="text-[#E53935]">*</span>
                                    </label>
                                    <span className="text-[11px] text-slate-400">Pilih cepat atau masukkan jam</span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {quickDurations.map((hours) => (
                                        <button
                                            aria-pressed={Number(durationHours) === hours}
                                            className={[
                                                'min-h-10 cursor-pointer rounded-xl border px-4 text-sm font-semibold transition',
                                                Number(durationHours) === hours
                                                    ? 'border-[#0070D1] bg-[#0070D1] text-white'
                                                    : 'border-slate-200 bg-white text-slate-600 hover:border-[#0070D1]/50 hover:text-[#0070D1]',
                                            ].join(' ')}
                                            key={hours}
                                            onClick={() => setDurationHours(String(hours))}
                                            type="button"
                                        >
                                            {hours} Jam
                                        </button>
                                    ))}
                                </div>
                                <div className="mt-3 flex max-w-xs items-center gap-3">
                                    <input
                                        className="min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-[#0070D1] focus:ring-2 focus:ring-[#0070D1]/10"
                                        id="duration-hours"
                                        min="1"
                                        onChange={(event) => setDurationHours(event.target.value)}
                                        required
                                        type="number"
                                        value={durationHours}
                                    />
                                    <span className="shrink-0 text-sm font-medium text-slate-500">jam</span>
                                </div>
                            </div>
                        </article>

                        <article className="overflow-hidden rounded-[14px] border border-slate-200/80 bg-[#FFFFFF] shadow-sm">
                            <button
                                aria-controls="initial-orders"
                                aria-expanded={isProductsOpen}
                                className="flex w-full cursor-pointer items-center justify-between gap-4 p-5 text-left sm:p-6"
                                onClick={() => setIsProductsOpen((open) => !open)}
                                type="button"
                            >
                                <span className="flex items-center gap-3">
                                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#00A86B]/10 text-[#00A86B]">
                                        <ShoppingBag aria-hidden="true" size={19} />
                                    </span>
                                    <span>
                                        <span className="block text-base font-bold text-[#000000]">Pesanan Tambahan Awal</span>
                                        <span className="block text-xs text-slate-500">Minuman dan snack opsional</span>
                                    </span>
                                </span>
                                <ChevronDown aria-hidden="true" className={`shrink-0 text-slate-400 transition ${isProductsOpen ? 'rotate-180' : ''}`} size={18} />
                            </button>

                            {isProductsOpen && (
                                <div className="border-t border-slate-100 px-5 pb-5 sm:px-6 sm:pb-6" id="initial-orders">
                                    {products.length === 0 ? (
                                        <p className="py-5 text-sm text-slate-500">Belum ada produk dengan stok tersedia.</p>
                                    ) : (
                                        <div className="divide-y divide-slate-100">
                                            {products.map((product) => {
                                                const quantity = Number(selectedProducts[product.id]) || 0;

                                                return (
                                                    <div className="flex items-center justify-between gap-3 py-3" key={product.id}>
                                                        <div className="min-w-0">
                                                            <p className="truncate text-sm font-semibold text-slate-800">{product.nama_produk}</p>
                                                            <p className="mt-0.5 text-xs text-slate-500">
                                                                {formatCurrency(product.harga)} • Stok {product.stok}
                                                            </p>
                                                        </div>
                                                        <div className="flex shrink-0 items-center gap-2">
                                                            <button
                                                                aria-label={`Kurangi ${product.nama_produk}`}
                                                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-[#0070D1] hover:text-[#0070D1] disabled:cursor-not-allowed disabled:opacity-40"
                                                                disabled={quantity === 0}
                                                                onClick={() => changeProductQuantity(product, -1)}
                                                                type="button"
                                                            >
                                                                <Minus aria-hidden="true" size={15} />
                                                            </button>
                                                            <span className="w-5 text-center text-sm font-bold tabular-nums text-slate-800">{quantity}</span>
                                                            <button
                                                                aria-label={`Tambah ${product.nama_produk}`}
                                                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-[#00A86B] hover:text-[#00A86B] disabled:cursor-not-allowed disabled:opacity-40"
                                                                disabled={quantity >= Number(product.stok)}
                                                                onClick={() => changeProductQuantity(product, 1)}
                                                                type="button"
                                                            >
                                                                <Plus aria-hidden="true" size={15} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}
                        </article>
                    </section>

                    <aside className="space-y-6 lg:col-span-5">
                        <article className="rounded-[14px] border border-slate-200/80 bg-[#FFFFFF] p-5 shadow-sm sm:p-6">
                            <div className="mb-5 flex items-center gap-3">
                                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0070D1]/10 text-[#0070D1]">
                                    <Clock3 aria-hidden="true" size={19} />
                                </span>
                                <div>
                                    <h2 className="text-base font-bold text-[#000000]">Rincian &amp; Pembayaran</h2>
                                    <p className="text-xs text-slate-500">Tagihan wajib dilunasi sebelum sesi dimulai.</p>
                                </div>
                            </div>

                            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Unit &amp; ruangan</p>
                                        <p className="mt-1 truncate text-sm font-bold text-slate-800">
                                            {selectedUnit?.nama_unit ?? 'Belum dipilih'}
                                        </p>
                                        <p className="text-xs text-slate-500">
                                            {selectedUnit ? `${selectedUnit.ruangan?.nama_ruangan} • ${consoleName}` : 'Pilih unit yang tersedia'}
                                        </p>
                                    </div>
                                    <Gamepad2 aria-hidden="true" className="shrink-0 text-[#0070D1]" size={19} />
                                </div>
                                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200/70 pt-3">
                                    <div>
                                        <p className="text-[11px] font-medium text-slate-400">Estimasi mulai</p>
                                        <p className="mt-1 text-sm font-semibold tabular-nums text-slate-700">{formatTime(currentTime)} WIB</p>
                                    </div>
                                    <div>
                                        <p className="text-[11px] font-medium text-slate-400">Estimasi selesai</p>
                                        <p className="mt-1 text-sm font-semibold tabular-nums text-slate-700">
                                            {estimatedEnd ? `${formatTime(estimatedEnd)} WIB` : '—'}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-5 space-y-3">
                                <div className="flex items-start justify-between gap-3 text-sm">
                                    <span className="text-slate-500">
                                        Biaya sewa PS
                                        <span className="mt-0.5 block text-[11px]">
                                            {selectedUnit ? `${formatCurrency(hourlyRate)} × ${isDurationValid ? parsedDuration : 0} jam` : 'Pilih unit'}
                                        </span>
                                    </span>
                                    <span className="shrink-0 font-semibold tabular-nums text-slate-700">{formatCurrency(rentCost)}</span>
                                </div>
                                {orderItems.map((item) => (
                                    <div className="flex items-start justify-between gap-3 text-sm" key={item.id}>
                                        <span className="text-slate-500">
                                            {item.nama_produk} × {item.qty}
                                        </span>
                                        <span className="shrink-0 font-semibold tabular-nums text-slate-700">{formatCurrency(item.subtotal)}</span>
                                    </div>
                                ))}
                                <div className="flex items-start justify-between gap-3 border-t border-dashed border-slate-200 pt-3 text-sm">
                                    <span className="text-slate-500">Tambahan kantin</span>
                                    <span className="shrink-0 font-semibold tabular-nums text-slate-700">{formatCurrency(orderCost)}</span>
                                </div>
                            </div>

                            <div className="mt-5 rounded-xl bg-[#0070D1]/5 px-4 py-4">
                                <div className="flex items-end justify-between gap-3">
                                    <span className="text-xs font-bold uppercase tracking-wide text-slate-600">Total bayar</span>
                                    <strong className="text-2xl font-extrabold tabular-nums tracking-tight text-[#0070D1]">
                                        {formatCurrency(totalCost)}
                                    </strong>
                                </div>
                                <p className="mt-1 text-right text-[11px] font-medium text-[#00A86B]">Lunas di awal • Tanpa utang</p>
                            </div>
                        </article>

                        <article className="rounded-[14px] border border-slate-200/80 bg-[#FFFFFF] p-5 shadow-sm sm:p-6">
                            <h2 className="text-sm font-bold text-[#000000]">Pilih metode pembayaran</h2>
                            <p className="mt-1 text-xs text-slate-500">Pelanggan membayar lunas sebelum sesi dimulai.</p>
                            <div className="mt-4 grid grid-cols-2 gap-3">
                                <button
                                    aria-pressed={paymentMethod === 'tunai'}
                                    className={[
                                        'flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition',
                                        paymentMethod === 'tunai'
                                            ? 'border-[#00A86B] bg-[#00A86B]/5 text-[#008f5b] ring-2 ring-[#00A86B]/10'
                                            : 'border-slate-200 text-slate-600 hover:border-[#00A86B]/50 hover:text-[#008f5b]',
                                    ].join(' ')}
                                    onClick={() => setPaymentMethod('tunai')}
                                    type="button"
                                >
                                    <Banknote aria-hidden="true" size={21} />
                                    Tunai (Cash)
                                </button>
                                <button
                                    aria-pressed={paymentMethod === 'qris'}
                                    className={[
                                        'flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition',
                                        paymentMethod === 'qris'
                                            ? 'border-[#0070D1] bg-[#0070D1]/5 text-[#0070D1] ring-2 ring-[#0070D1]/10'
                                            : 'border-slate-200 text-slate-600 hover:border-[#0070D1]/50 hover:text-[#0070D1]',
                                    ].join(' ')}
                                    onClick={() => setPaymentMethod('qris')}
                                    type="button"
                                >
                                    <QrCode aria-hidden="true" size={21} />
                                    QRIS / Non-Tunai
                                </button>
                            </div>
                            <button
                                className="mt-5 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#00A86B] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#008f5b] disabled:cursor-not-allowed disabled:opacity-60"
                                disabled={isSubmitting || !selectedUnit || units.length === 0 || !isDurationValid || !customerName.trim() || !paymentMethod}
                                type="submit"
                            >
                                {isSubmitting
                                    ? <><LoaderCircle aria-hidden="true" className="animate-spin" size={18} /> Memproses pembayaran...</>
                                    : <><CheckCircle2 aria-hidden="true" size={18} /> Bayar Lunas &amp; Mulai Sesi</>}
                            </button>
                            <p className="mt-3 text-center text-[11px] leading-5 text-slate-400">
                                Sesi hanya dimulai setelah pembayaran lunas dan transaksi berhasil dicatat.
                            </p>
                        </article>
                    </aside>
                </form>
            )}
        </div>
    );
}
