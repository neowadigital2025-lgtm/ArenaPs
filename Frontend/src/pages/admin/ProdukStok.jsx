import { useEffect, useState } from 'react';
import {
    Edit2,
    Minus,
    Plus,
    RefreshCw,
    Search,
    Trash2,
    X,
} from 'lucide-react';
import api from '../../api/axios';
import './ProdukStok.css';

const endpoint = '/admin/produk';
const stockFilters = [
    { id: 'all', label: 'Semua Produk' },
    { id: 'low', label: 'Stok Menipis (≤ 5)' },
];

const emptyForm = {
    nama_produk: '',
    harga: '',
    stok: '',
};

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
        || 'Terjadi kesalahan. Silakan coba lagi.';
}

function formatCurrency(amount) {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(Number(amount) || 0);
}

function getStockStatus(stock) {
    const quantity = Number(stock);

    if (quantity <= 0) return { label: 'Habis', tone: 'empty' };
    if (quantity <= 5) return { label: 'Stok Menipis', tone: 'low' };
    return { label: 'Tersedia', tone: 'available' };
}

export default function ProdukStok() {
    const [products, setProducts] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [updatingProductId, setUpdatingProductId] = useState(null);
    const [pageError, setPageError] = useState('');
    const [feedback, setFeedback] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState('all');
    const [dialog, setDialog] = useState(null);
    const [form, setForm] = useState(emptyForm);
    const [dialogError, setDialogError] = useState('');

    useEffect(() => {
        let cancelled = false;

        async function loadProducts() {
            try {
                const response = await api.get(endpoint);
                const data = getResponseData(response);
                if (!Array.isArray(data)) {
                    throw new Error('Format daftar produk tidak valid.');
                }
                if (!cancelled) {
                    setProducts(data);
                    setPageError('');
                }
            } catch (error) {
                if (!cancelled) setPageError(getErrorMessage(error));
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        }

        void loadProducts();

        return () => {
            cancelled = true;
        };
    }, []);

    const refreshData = async (showLoading = true) => {
        if (showLoading) setIsLoading(true);

        try {
            const response = await api.get(endpoint);
            const data = getResponseData(response);
            if (!Array.isArray(data)) {
                throw new Error('Format daftar produk tidak valid.');
            }

            setProducts(data);
            setPageError('');
        } catch (error) {
            setPageError(getErrorMessage(error));
        } finally {
            setIsLoading(false);
        }
    };

    const openForm = (product = null) => {
        setFeedback(null);
        setDialogError('');
        setDialog(product ?? {});
        setForm(product ? {
            nama_produk: product.nama_produk,
            harga: String(product.harga),
            stok: String(product.stok),
        } : { ...emptyForm });
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (isSaving) return;

        const payload = {
            nama_produk: form.nama_produk.trim(),
            harga: Number(form.harga),
            stok: Number(form.stok),
        };

        setIsSaving(true);
        setDialogError('');
        setFeedback(null);

        try {
            const response = dialog?.id
                ? await api.put(`${endpoint}/${dialog.id}`, payload)
                : await api.post(endpoint, payload);
            const data = getResponseData(response);
            if (!data || typeof data !== 'object') {
                throw new Error('Server tidak mengembalikan data produk.');
            }

            setDialog(null);
            setFeedback({
                type: 'success',
                message: response.data?.message || 'Produk berhasil disimpan.',
            });
            await refreshData(false);
        } catch (error) {
            setDialogError(getErrorMessage(error));
        } finally {
            setIsSaving(false);
        }
    };

    const handleQuickStockChange = async (product, change) => {
        const currentStock = Number(product.stok);
        const nextStock = Math.max(0, currentStock + change);
        if (nextStock === currentStock || updatingProductId !== null) return;

        setUpdatingProductId(product.id);
        setFeedback(null);

        try {
            const response = await api.patch(`${endpoint}/${product.id}`, { stok: nextStock });
            const updatedProduct = getResponseData(response);
            if (!updatedProduct || typeof updatedProduct !== 'object') {
                throw new Error('Server tidak mengembalikan data produk.');
            }

            setProducts((current) => current.map((item) => (
                item.id === updatedProduct.id ? updatedProduct : item
            )));
            setFeedback({
                type: 'success',
                message: `Stok ${product.nama_produk} diperbarui menjadi ${nextStock}.`,
            });
        } catch (error) {
            setFeedback({ type: 'error', message: getErrorMessage(error) });
        } finally {
            setUpdatingProductId(null);
        }
    };

    const handleDelete = async (product) => {
        if (!window.confirm(`Hapus produk "${product.nama_produk}"?`)) return;

        setFeedback(null);
        try {
            const response = await api.delete(`${endpoint}/${product.id}`);
            if (response.data?.success === false) {
                throw new Error(response.data.message || 'Produk tidak dapat dihapus.');
            }
            setFeedback({
                type: 'success',
                message: response.data?.message || 'Produk berhasil dihapus.',
            });
            await refreshData(false);
        } catch (error) {
            setFeedback({ type: 'error', message: getErrorMessage(error) });
        }
    };

    const normalizedQuery = searchQuery.trim().toLocaleLowerCase('id-ID');
    const visibleProducts = products.filter((product) => {
        const matchesName = product.nama_produk
            .toLocaleLowerCase('id-ID')
            .includes(normalizedQuery);
        const matchesStock = activeFilter === 'all' || Number(product.stok) <= 5;
        return matchesName && matchesStock;
    });
    const lowStockCount = products.filter((product) => Number(product.stok) <= 5).length;

    return (
        <div className="produk-stok-page">
            <header className="produk-stok-page__header">
                <div>
                    <p className="produk-stok-page__eyebrow">DATA KANTIN</p>
                    <h1>Produk &amp; Stok</h1>
                    <p>Kelola makanan, minuman, dan persediaan item tambahan.</p>
                </div>
                <button
                    className="produk-stok-page__primary-button"
                    onClick={() => openForm()}
                    type="button"
                >
                    <Plus aria-hidden="true" size={17} />
                    Tambah Produk
                </button>
            </header>

            {feedback && (
                <div
                    className={`produk-stok-page__alert is-${feedback.type}`}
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

            <section aria-label="Filter produk" className="produk-stok-page__toolbar">
                <label className="produk-stok-page__search">
                    <Search aria-hidden="true" size={18} />
                    <input
                        onChange={(event) => setSearchQuery(event.target.value)}
                        placeholder="Cari nama produk..."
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

                <div aria-label="Filter stok" className="produk-stok-page__filters">
                    {stockFilters.map((filter) => (
                        <button
                            aria-pressed={activeFilter === filter.id}
                            className={activeFilter === filter.id ? 'is-active' : ''}
                            key={filter.id}
                            onClick={() => setActiveFilter(filter.id)}
                            type="button"
                        >
                            {filter.label}
                            {filter.id === 'low' && <span>{lowStockCount}</span>}
                        </button>
                    ))}
                </div>
                <button
                    aria-label="Muat ulang produk"
                    className="produk-stok-page__refresh"
                    disabled={isLoading}
                    onClick={() => void refreshData()}
                    title="Muat ulang"
                    type="button"
                >
                    <RefreshCw aria-hidden="true" size={17} />
                </button>
            </section>

            {pageError && (
                <div className="produk-stok-page__load-error" role="alert">
                    <span>{pageError}</span>
                    <button onClick={() => void refreshData()} type="button">Coba lagi</button>
                </div>
            )}

            <section aria-label="Daftar produk" className="produk-stok-page__panel">
                <div className="produk-stok-page__panel-heading">
                    <div>
                        <h2>Daftar Produk</h2>
                        <p>{visibleProducts.length} dari {products.length} produk</p>
                    </div>
                </div>

                {isLoading ? (
                    <div aria-live="polite" className="produk-stok-page__loading" role="status">
                        <span className="produk-stok-page__spinner" />
                        Memuat produk...
                    </div>
                ) : visibleProducts.length === 0 ? (
                    <div className="produk-stok-page__empty">
                        {products.length === 0
                            ? 'Belum ada produk. Tambahkan produk pertama.'
                            : 'Tidak ada produk yang sesuai dengan filter.'}
                    </div>
                ) : (
                    <div className="produk-stok-page__table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Nama Produk</th>
                                    <th>Harga Satuan</th>
                                    <th>Stok</th>
                                    <th>Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visibleProducts.map((product) => {
                                    const stockStatus = getStockStatus(product.stok);
                                    const isUpdating = updatingProductId === product.id;

                                    return (
                                        <tr key={product.id}>
                                            <td className="produk-stok-page__product-name">
                                                {product.nama_produk}
                                            </td>
                                            <td>{formatCurrency(product.harga)}</td>
                                            <td>
                                                <div className="produk-stok-page__stock-cell">
                                                    <div className="produk-stok-page__stock-controls">
                                                        <button
                                                            aria-label={`Kurangi stok ${product.nama_produk}`}
                                                            disabled={isUpdating || updatingProductId !== null || Number(product.stok) === 0}
                                                            onClick={() => void handleQuickStockChange(product, -1)}
                                                            type="button"
                                                        >
                                                            <Minus aria-hidden="true" size={14} />
                                                        </button>
                                                        <strong>{product.stok}</strong>
                                                        <button
                                                            aria-label={`Tambah stok ${product.nama_produk}`}
                                                            disabled={isUpdating || updatingProductId !== null}
                                                            onClick={() => void handleQuickStockChange(product, 1)}
                                                            type="button"
                                                        >
                                                            <Plus aria-hidden="true" size={14} />
                                                        </button>
                                                    </div>
                                                    <span className={`produk-stok-page__stock-badge is-${stockStatus.tone}`}>
                                                        {stockStatus.label}
                                                    </span>
                                                </div>
                                            </td>
                                            <td>
                                                <div className="produk-stok-page__actions">
                                                    <button
                                                        aria-label={`Edit ${product.nama_produk}`}
                                                        onClick={() => openForm(product)}
                                                        type="button"
                                                    >
                                                        <Edit2 aria-hidden="true" size={16} />
                                                    </button>
                                                    <button
                                                        aria-label={`Hapus ${product.nama_produk}`}
                                                        className="is-delete"
                                                        onClick={() => void handleDelete(product)}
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
                    className="produk-stok-page__modal-backdrop"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget && !isSaving) setDialog(null);
                    }}
                >
                    <section
                        aria-labelledby="produk-dialog-title"
                        aria-modal="true"
                        className="produk-stok-page__modal"
                        role="dialog"
                    >
                        <header>
                            <div>
                                <p className="produk-stok-page__eyebrow">
                                    {dialog.id ? 'PERBARUI DATA' : 'DATA BARU'}
                                </p>
                                <h2 id="produk-dialog-title">
                                    {dialog.id ? 'Edit Produk' : 'Tambah Produk'}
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
                                <span>Nama produk</span>
                                <input
                                    autoFocus
                                    maxLength="100"
                                    onChange={(event) => setForm((current) => ({
                                        ...current,
                                        nama_produk: event.target.value,
                                    }))}
                                    required
                                    value={form.nama_produk}
                                />
                            </label>
                            <label>
                                <span>Harga satuan (Rupiah)</span>
                                <input
                                    min="0"
                                    onChange={(event) => setForm((current) => ({
                                        ...current,
                                        harga: event.target.value,
                                    }))}
                                    required
                                    type="number"
                                    value={form.harga}
                                />
                            </label>
                            <label>
                                <span>Jumlah stok</span>
                                <input
                                    min="0"
                                    onChange={(event) => setForm((current) => ({
                                        ...current,
                                        stok: event.target.value,
                                    }))}
                                    required
                                    type="number"
                                    value={form.stok}
                                />
                            </label>

                            {dialogError && <p className="produk-stok-page__form-error" role="alert">{dialogError}</p>}

                            <div className="produk-stok-page__form-actions">
                                <button
                                    className="produk-stok-page__secondary-button"
                                    disabled={isSaving}
                                    onClick={() => setDialog(null)}
                                    type="button"
                                >
                                    Batal
                                </button>
                                <button
                                    className="produk-stok-page__primary-button"
                                    disabled={isSaving}
                                    type="submit"
                                >
                                    {isSaving ? 'Menyimpan...' : 'Simpan Produk'}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}
        </div>
    );
}
