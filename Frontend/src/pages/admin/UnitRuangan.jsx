import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Edit2, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import api from '../../api/axios';
import './UnitRuangan.css';

const endpoints = {
    units: '/admin/unit-konsol',
    rooms: '/admin/ruangan',
    types: '/admin/jenis-konsol',
};

const tabs = [
    { id: 'rooms', label: 'Ruangan & Unit' },
    { id: 'types', label: 'Jenis Konsol' },
];

const statusLabels = {
    tersedia: 'Tersedia',
    dipakai: 'Dipakai',
    perbaikan: 'Perbaikan',
};

const initialForms = {
    units: {
        ruangan_id: '',
        jenis_konsol_id: '',
        nama_unit: '',
        status: 'tersedia',
    },
    rooms: {
        nama_ruangan: '',
        tipe_ruangan: 'reguler',
        kapasitas_unit: '4',
    },
    types: {
        nama_jenis: '',
        harga_per_jam: '',
    },
};

function getResponseData(response) {
    if (response.data?.success === false) {
        throw new Error(response.data.message || 'Permintaan tidak berhasil.');
    }

    return response.data?.data ?? [];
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

function getRelatedRoom(unit) {
    return unit.ruangan ?? unit.room;
}

function getRelatedType(unit) {
    return unit.jenis_konsol ?? unit.jenisKonsol ?? unit.console_type;
}

function isActiveUnit(unit) {
    return unit.is_active !== false && unit.is_active !== 0 && unit.is_active !== '0';
}

function getRoomUnitCount(units, roomId) {
    return units.filter((unit) => (
        String(unit.ruangan_id) === String(roomId) && isActiveUnit(unit)
    )).length;
}

function isVipConsoleType(type) {
    return String(type?.nama_jenis ?? '').toLocaleLowerCase('id-ID').includes('vip');
}

function matchesSearch(values, query) {
    const normalizedQuery = query.toLocaleLowerCase('id-ID');
    return values
        .filter((value) => value != null)
        .join(' ')
        .toLocaleLowerCase('id-ID')
        .includes(normalizedQuery);
}

async function fetchManagementData() {
    const [unitResponse, roomResponse, typeResponse] = await Promise.all([
        api.get(endpoints.units),
        api.get(endpoints.rooms),
        api.get(endpoints.types),
    ]);

    return {
        units: getResponseData(unitResponse),
        rooms: getResponseData(roomResponse),
        types: getResponseData(typeResponse),
    };
}

export default function UnitRuangan() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [units, setUnits] = useState([]);
    const [rooms, setRooms] = useState([]);
    const [types, setTypes] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [pageError, setPageError] = useState('');
    const [feedback, setFeedback] = useState(null);
    const [dialog, setDialog] = useState(null);
    const [form, setForm] = useState({});
    const activeTab = searchParams.get('tab') === 'types' ? 'types' : 'rooms';
    const activeRoom = activeTab === 'rooms'
        ? rooms.find((room) => String(room.id) === searchParams.get('room_id'))
        : null;
    const roomId = activeRoom ? String(activeRoom.id) : '';
    const searchFilter = searchParams.get('q')?.trim() || '';
    const statusFilter = ['tersedia', 'dipakai', 'perbaikan'].includes(searchParams.get('status'))
        ? searchParams.get('status')
        : '';
    const roomTypeFilter = ['reguler', 'vip'].includes(searchParams.get('room_type'))
        ? searchParams.get('room_type')
        : '';

    const refreshData = useCallback(async (showLoading = true) => {
        if (showLoading) setIsLoading(true);

        try {
            const data = await fetchManagementData();
            setUnits(data.units);
            setRooms(data.rooms);
            setTypes(data.types);
            setPageError('');
        } catch (error) {
            setPageError(getErrorMessage(error));
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        let cancelled = false;

        async function loadInitialData() {
            try {
                const data = await fetchManagementData();
                if (cancelled) return;

                setUnits(data.units);
                setRooms(data.rooms);
                setTypes(data.types);
                setPageError('');
            } catch (error) {
                if (!cancelled) setPageError(getErrorMessage(error));
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        }

        void loadInitialData();

        return () => {
            cancelled = true;
        };
    }, []);

    const openForm = (entity, record = null, roomOverride = null) => {
        setFeedback(null);
        setDialog({ entity, record, room: roomOverride });
        setForm(record ? {
            ...initialForms[entity],
            ...(entity === 'units' ? {
                ruangan_id: String(record.ruangan_id),
                jenis_konsol_id: String(record.jenis_konsol_id),
                nama_unit: record.nama_unit,
                status: record.status,
            } : {}),
            ...(entity === 'rooms' ? {
                nama_ruangan: record.nama_ruangan,
                tipe_ruangan: record.tipe_ruangan,
                kapasitas_unit: String(record.kapasitas_unit),
            } : {}),
            ...(entity === 'types' ? {
                nama_jenis: record.nama_jenis,
                harga_per_jam: String(record.harga_per_jam),
            } : {}),
        } : {
            ...initialForms[entity],
            ...(entity === 'units' && roomOverride ? { ruangan_id: String(roomOverride.id) } : {}),
        });
    };

    const closeForm = () => {
        if (!isSaving) setDialog(null);
    };

    const setField = (event) => {
        const { name, value } = event.target;
        setForm((current) => ({ ...current, [name]: value }));
    };

    const setUrlFilter = (name, value) => {
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            if (value) {
                next.set(name, value);
            } else {
                next.delete(name);
            }
            return next;
        });
    };

    const handleUnitFieldChange = (event) => {
        const { name, value } = event.target;
        setForm((current) => {
            const next = { ...current, [name]: value };

            if (name === 'jenis_konsol_id' && next.ruangan_id) {
                const selectedType = types.find((type) => String(type.id) === next.jenis_konsol_id);
                const selectedRoom = rooms.find((room) => String(room.id) === next.ruangan_id);
                if (
                    selectedType
                    && selectedRoom
                    && isVipConsoleType(selectedType) !== (selectedRoom.tipe_ruangan === 'vip')
                ) {
                    next.ruangan_id = '';
                }
            }

            if (name === 'ruangan_id' && next.jenis_konsol_id) {
                const selectedRoom = rooms.find((room) => String(room.id) === next.ruangan_id);
                const selectedType = types.find((type) => String(type.id) === next.jenis_konsol_id);
                if (
                    selectedRoom
                    && selectedType
                    && isVipConsoleType(selectedType) !== (selectedRoom.tipe_ruangan === 'vip')
                ) {
                    next.jenis_konsol_id = '';
                }
            }

            return next;
        });
    };

    const handleRoomTypeChange = (event) => {
        const tipe_ruangan = event.target.value;
        setForm((current) => ({
            ...current,
            tipe_ruangan,
            kapasitas_unit: tipe_ruangan === 'vip' ? '1' : '4',
        }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (!dialog) return;

        setFeedback(null);

        if (dialog.entity === 'rooms') {
            const normalizedName = form.nama_ruangan.trim().toLocaleLowerCase('id-ID');
            const duplicateRoom = rooms.some((room) => (
                String(room.id) !== String(dialog.record?.id ?? '')
                && room.nama_ruangan.trim().toLocaleLowerCase('id-ID') === normalizedName
            ));

            if (duplicateRoom) {
                setFeedback({ type: 'error', message: 'Nama ruangan sudah digunakan.' });
                return;
            }
        }

        setIsSaving(true);

        try {
            const endpoint = endpoints[dialog.entity];
            const response = dialog.record
                ? await api.put(`${endpoint}/${dialog.record.id}`, form)
                : await api.post(endpoint, form);

            const message = response.data?.message || 'Perubahan berhasil disimpan.';
            setDialog(null);
            setFeedback({ type: 'success', message });
            await refreshData(false);
        } catch (error) {
            setFeedback({ type: 'error', message: getErrorMessage(error) });
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (entity, record) => {
        const labels = {
            units: record.nama_unit,
            rooms: record.nama_ruangan,
            types: record.nama_jenis,
        };

        if (!window.confirm(`Hapus "${labels[entity]}"?`)) return;

        setFeedback(null);
        try {
            const response = await api.delete(`${endpoints[entity]}/${record.id}`);
            setFeedback({
                type: 'success',
                message: response.data?.message || 'Data berhasil dihapus.',
            });
            await refreshData(false);
        } catch (error) {
            setFeedback({ type: 'error', message: getErrorMessage(error) });
        }
    };

    const normalizedSearch = searchFilter.toLocaleLowerCase('id-ID');
    const visibleUnits = units.filter((unit) => {
        const room = getRelatedRoom(unit);
        const type = getRelatedType(unit);
        return roomId
            && String(unit.ruangan_id) === roomId
            && (!normalizedSearch || matchesSearch([
            unit.nama_unit,
            room?.nama_ruangan,
            type?.nama_jenis,
            unit.status,
        ], normalizedSearch))
            && (!statusFilter || unit.status === statusFilter);
    });
    const visibleRooms = rooms.filter((room) => (
        (!normalizedSearch || matchesSearch([
            room.nama_ruangan,
            room.tipe_ruangan,
            room.kapasitas_unit,
        ], normalizedSearch))
            && (!roomTypeFilter || room.tipe_ruangan === roomTypeFilter)
    ));
    const visibleTypes = types.filter((type) => (
        (!normalizedSearch || matchesSearch([
            type.nama_jenis,
            type.harga_per_jam,
        ], normalizedSearch))
            && (!roomTypeFilter || isVipConsoleType(type) === (roomTypeFilter === 'vip'))
    ));
    const visibleCount = activeTab === 'types'
        ? visibleTypes.length
        : roomId
            ? visibleUnits.length
            : visibleRooms.length;
    const hasActiveFilters = Boolean(
        searchFilter
        || (activeTab === 'rooms' && (roomId ? statusFilter : roomTypeFilter))
        || (activeTab === 'types' && roomTypeFilter),
    );

    return (
        <div className="unit-ruangan-page">
            <header className="unit-ruangan-page__header">
                <div>
                    <p className="unit-ruangan-page__eyebrow">DATA MASTER</p>
                    <h1>Unit &amp; Ruangan</h1>
                    <p>Kelola unit konsol, kapasitas ruangan, dan tarif sewa.</p>
                </div>
                <button
                    className="unit-ruangan-page__refresh"
                    disabled={isLoading}
                    onClick={() => void refreshData()}
                    type="button"
                >
                    <RefreshCw aria-hidden="true" size={16} />
                    Muat ulang
                </button>
            </header>

            {feedback && !dialog && (
                <div className={`unit-ruangan-page__alert is-${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>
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

            <div aria-label="Kategori data" className="unit-ruangan-page__tabs" role="tablist">
                {tabs.map((tab) => (
                    <button
                        aria-selected={activeTab === tab.id}
                        className={activeTab === tab.id ? 'is-active' : ''}
                        id={`unit-ruangan-tab-${tab.id}`}
                        key={tab.id}
                        onClick={() => {
                            setSearchParams((current) => {
                                const next = new URLSearchParams(current);
                                next.set('tab', tab.id);
                                next.delete('room_id');
                                next.delete('status');
                                next.delete('room_type');
                                return next;
                            });
                            setFeedback(null);
                        }}
                        role="tab"
                        type="button"
                    >
                        {tab.label}
                        <span>{tab.id === activeTab ? visibleCount : ''}</span>
                    </button>
                ))}
            </div>

            {pageError && (
                <div className="unit-ruangan-page__load-error" role="alert">
                    <p>{pageError}</p>
                    <button onClick={() => void refreshData()} type="button">Coba lagi</button>
                </div>
            )}

            <section
                aria-labelledby={`unit-ruangan-tab-${activeTab}`}
                className="unit-ruangan-page__content"
                role="tabpanel"
            >
                <div className="unit-ruangan-page__section-heading">
                    <div>
                        {activeTab === 'rooms' && activeRoom && (
                            <button
                                className="unit-ruangan-page__back-button"
                                onClick={() => {
                                    setSearchParams((current) => {
                                        const next = new URLSearchParams(current);
                                        next.delete('room_id');
                                        next.delete('q');
                                        next.delete('status');
                                        return next;
                                    });
                                }}
                                type="button"
                            >
                                <ArrowLeft aria-hidden="true" size={17} />
                                Kembali ke Daftar Ruangan
                            </button>
                        )}
                        <h2>
                            {activeTab === 'types'
                                ? 'Jenis Konsol'
                                : activeRoom
                                    ? `Unit & Konsol — ${activeRoom.nama_ruangan}`
                                    : 'Ruangan & Unit'}
                        </h2>
                        {activeRoom && (
                            <div className="unit-ruangan-page__room-subtitle">
                                <span className={`unit-ruangan-page__type-pill is-${activeRoom.tipe_ruangan}`}>
                                    {activeRoom.tipe_ruangan === 'vip' ? 'VIP' : 'Reguler'}
                                </span>
                                <span>
                                    Sisa kapasitas: {Math.max(
                                        Number(activeRoom.kapasitas_unit) - getRoomUnitCount(units, activeRoom.id),
                                        0,
                                    )} unit
                                </span>
                            </div>
                        )}
                        <p>{hasActiveFilters ? `${visibleCount} hasil ditemukan` : `${visibleCount} data tercatat`}</p>
                    </div>
                    <button
                        className="unit-ruangan-page__primary-button"
                        onClick={() => openForm(
                            activeTab === 'types' ? 'types' : activeRoom ? 'units' : 'rooms',
                            null,
                            activeRoom,
                        )}
                        type="button"
                    >
                        <Plus aria-hidden="true" size={17} />
                        {activeTab === 'types'
                            ? 'Tambah Jenis Konsol'
                            : activeRoom
                                ? 'Tambah Unit & Konsol'
                                : 'Tambah Ruangan'}
                    </button>
                </div>

                <div className="unit-ruangan-page__filters">
                    <label className="unit-ruangan-page__search-field">
                        <span>Cari</span>
                        <div className="unit-ruangan-page__search-input-wrap">
                            <Search aria-hidden="true" className="unit-ruangan-page__search-icon" size={17} />
                            <input
                                aria-label={activeRoom ? 'Cari unit dan jenis konsol' : 'Cari ruangan atau jenis konsol'}
                                className="unit-ruangan-page__search-input"
                                onChange={(event) => setUrlFilter('q', event.target.value)}
                                placeholder={activeRoom ? 'Nama unit atau jenis konsol...' : 'Nama ruangan atau jenis konsol...'}
                                type="search"
                                value={searchFilter}
                            />
                        </div>
                    </label>
                    {activeTab === 'rooms' && (activeRoom ? (
                        <label className="unit-ruangan-page__filter-field">
                            <span>Status Unit</span>
                            <select
                                className="unit-ruangan-page__filter-select"
                                onChange={(event) => setUrlFilter('status', event.target.value)}
                                value={statusFilter}
                            >
                                <option value="">Semua</option>
                                <option value="tersedia">Tersedia</option>
                                <option value="dipakai">Dipakai</option>
                                <option value="perbaikan">Perbaikan</option>
                            </select>
                        </label>
                    ) : (
                        <label className="unit-ruangan-page__filter-field">
                            <span>Tipe Ruangan</span>
                            <select
                                className="unit-ruangan-page__filter-select"
                                onChange={(event) => setUrlFilter('room_type', event.target.value)}
                                value={roomTypeFilter}
                            >
                                <option value="">Semua</option>
                                <option value="reguler">Reguler</option>
                                <option value="vip">VIP</option>
                            </select>
                        </label>
                    ))}
                    {activeTab === 'types' && (
                        <label className="unit-ruangan-page__filter-field">
                            <span>Kelas Konsol</span>
                            <select
                                className="unit-ruangan-page__filter-select"
                                onChange={(event) => setUrlFilter('room_type', event.target.value)}
                                value={roomTypeFilter}
                            >
                                <option value="">Semua</option>
                                <option value="reguler">Reguler</option>
                                <option value="vip">VIP</option>
                            </select>
                        </label>
                    )}
                    {hasActiveFilters && (
                        <div className="unit-ruangan-page__filter-summary">
                            <span>{visibleCount} hasil ditemukan</span>
                            <button
                                className="unit-ruangan-page__clear-filters"
                                onClick={() => {
                                    setSearchParams((current) => {
                                        const next = new URLSearchParams(current);
                                        ['q', 'status', 'room_type'].forEach((key) => next.delete(key));
                                        return next;
                                    });
                                }}
                                type="button"
                            >
                                Hapus filter
                            </button>
                        </div>
                    )}
                </div>

                {isLoading ? (
                    <div aria-live="polite" className="unit-ruangan-page__loading" role="status">
                        <span className="unit-ruangan-page__spinner" />
                        Memuat data...
                    </div>
                ) : hasActiveFilters && visibleCount === 0 ? (
                    <EmptyState label="Tidak ada data yang cocok dengan pencarian atau filter yang dipilih." />
                ) : activeTab === 'rooms' && activeRoom ? (
                    <UnitCards
                        onDelete={(unit) => void handleDelete('units', unit)}
                        onEdit={(unit) => openForm('units', unit, activeRoom)}
                        room={activeRoom}
                        units={visibleUnits}
                    />
                ) : activeTab === 'rooms' ? (
                    <RoomCards
                        onDelete={(room, event) => {
                            event.stopPropagation();
                            void handleDelete('rooms', room);
                        }}
                        onEdit={(room, event) => {
                            event.stopPropagation();
                            openForm('rooms', room);
                        }}
                        onOpen={(room) => {
                            setSearchParams((current) => {
                                const next = new URLSearchParams(current);
                                next.set('room_id', room.id);
                                next.delete('q');
                                next.delete('status');
                                return next;
                            });
                        }}
                        rooms={visibleRooms}
                        units={units}
                    />
                ) : (
                    <TypeTable
                        onDelete={(type) => void handleDelete('types', type)}
                        onEdit={(type) => openForm('types', type)}
                        types={visibleTypes}
                    />
                )}
            </section>

            {dialog && (
                <div className="unit-ruangan-page__modal-backdrop">
                    <section
                        aria-labelledby="unit-ruangan-dialog-title"
                        aria-modal="true"
                        className="unit-ruangan-page__modal"
                        role="dialog"
                    >
                        <header>
                            <div>
                                <p className="unit-ruangan-page__eyebrow">
                                    {dialog.record ? 'PERBARUI DATA' : 'DATA BARU'}
                                </p>
                                <h2 id="unit-ruangan-dialog-title">
                                    {dialog.entity === 'units'
                                        ? `${dialog.record ? 'Edit' : 'Tambah'} Unit Konsol`
                                        : dialog.entity === 'rooms'
                                            ? `${dialog.record ? 'Edit' : 'Tambah'} Ruangan`
                                            : `${dialog.record ? 'Edit' : 'Tambah'} Jenis Konsol`}
                                </h2>
                            </div>
                            <button
                                aria-label="Tutup formulir"
                                className="unit-ruangan-page__close-button"
                                disabled={isSaving}
                                onClick={closeForm}
                                type="button"
                            >
                                <X aria-hidden="true" size={19} />
                            </button>
                        </header>

                        <form onSubmit={handleSubmit}>
                            {feedback?.type === 'error' && (
                                <div className="unit-ruangan-page__alert is-error" role="alert">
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
                            {dialog.entity === 'units' ? (
                                <UnitForm
                                    form={form}
                                    onChange={handleUnitFieldChange}
                                    room={dialog.room || activeRoom}
                                    types={types}
                                />
                            ) : dialog.entity === 'rooms' ? (
                                <RoomForm
                                    form={form}
                                    onChange={setField}
                                    onTypeChange={handleRoomTypeChange}
                                />
                            ) : (
                                <TypeForm form={form} onChange={setField} />
                            )}

                            <div className="unit-ruangan-page__form-actions">
                                <button
                                    className="unit-ruangan-page__secondary-button"
                                    disabled={isSaving}
                                    onClick={closeForm}
                                    type="button"
                                >
                                    Batal
                                </button>
                                <button
                                    className="unit-ruangan-page__primary-button"
                                    disabled={isSaving}
                                    type="submit"
                                >
                                    {isSaving ? 'Menyimpan...' : 'Simpan'}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}
        </div>
    );
}

function UnitForm({ form, onChange, room, types }) {
    const compatibleTypes = types.filter((type) => (
        !room || isVipConsoleType(type) === (room.tipe_ruangan === 'vip')
    ));

    return (
        <>
            <label className="unit-ruangan-page__field">
                <span>Nama Konsol</span>
                <input
                    maxLength="50"
                    name="nama_unit"
                    onChange={onChange}
                    placeholder="Misal: PS4-VIP-01 atau Konsol VIP A"
                    required
                    value={form.nama_unit}
                />
            </label>
            <label className="unit-ruangan-page__field">
                <span>Ruangan</span>
                <input readOnly value={room?.nama_ruangan || 'Ruangan tidak ditemukan'} />
            </label>
            <label className="unit-ruangan-page__field">
                <span>Jenis Konsol (kategori &amp; tarif)</span>
                <select
                    name="jenis_konsol_id"
                    onChange={onChange}
                    required
                    value={form.jenis_konsol_id}
                >
                    <option value="">Pilih jenis konsol</option>
                    {compatibleTypes.map((type) => (
                        <option key={type.id} value={type.id}>
                            {type.nama_jenis} — {formatCurrency(type.harga_per_jam)}/jam
                        </option>
                    ))}
                </select>
                {compatibleTypes.length === 0 && (
                    <small>Tidak ada jenis konsol yang sesuai dengan tipe ruangan yang dipilih.</small>
                )}
            </label>
            <label className="unit-ruangan-page__field">
                <span>Status</span>
                <select
                    disabled={form.status === 'dipakai'}
                    name="status"
                    onChange={onChange}
                    required
                    value={form.status}
                >
                    <option value="tersedia">Tersedia</option>
                    <option disabled value="dipakai">Dipakai (diatur oleh transaksi)</option>
                    <option value="perbaikan">Perbaikan</option>
                </select>
                {form.status === 'dipakai' && (
                    <small>Status unit aktif dikelola melalui proses transaksi sewa.</small>
                )}
            </label>
        </>
    );
}

function RoomForm({ form, onChange, onTypeChange }) {
    return (
        <>
            <label className="unit-ruangan-page__field">
                <span>Nama ruangan</span>
                <input
                    maxLength="50"
                    name="nama_ruangan"
                    onChange={onChange}
                    required
                    value={form.nama_ruangan}
                />
            </label>
            <label className="unit-ruangan-page__field">
                <span>Tipe ruangan</span>
                <select
                    name="tipe_ruangan"
                    onChange={onTypeChange}
                    required
                    value={form.tipe_ruangan}
                >
                    <option value="reguler">Reguler</option>
                    <option value="vip">VIP</option>
                </select>
            </label>
            <label className="unit-ruangan-page__field">
                <span>Kapasitas maksimal unit</span>
                <input
                    min="1"
                    name="kapasitas_unit"
                    onChange={onChange}
                    required
                    type="number"
                    value={form.kapasitas_unit}
                />
                <small>
                    Default Reguler 4 dan VIP 1. Kapasitas tidak dapat dikurangi di bawah jumlah unit terpasang atau saat ada unit Dipakai.
                </small>
            </label>
        </>
    );
}

function TypeForm({ form, onChange }) {
    return (
        <>
            <label className="unit-ruangan-page__field">
                <span>Nama jenis konsol</span>
                <input
                    maxLength="50"
                    name="nama_jenis"
                    onChange={onChange}
                    placeholder="Misal: PS4 Reguler atau PS5 VIP"
                    required
                    value={form.nama_jenis}
                />
            </label>
            <label className="unit-ruangan-page__field">
                <span>Harga sewa per jam (Rupiah)</span>
                <input
                    min="1"
                    name="harga_per_jam"
                    onChange={onChange}
                    required
                    type="number"
                    value={form.harga_per_jam}
                />
            </label>
        </>
    );
}

function RoomCards({ rooms, units, onOpen, onEdit, onDelete }) {
    if (rooms.length === 0) return <EmptyState label="Belum ada data ruangan." />;

    return (
        <div className="unit-ruangan-page__card-grid">
            {rooms.map((room) => {
                const count = getRoomUnitCount(units, room.id);
                const capacity = Number(room.kapasitas_unit) || 0;
                const percentage = capacity ? Math.min((count / capacity) * 100, 100) : 0;

                return (
                    <article
                        aria-label={`Buka ${room.nama_ruangan}`}
                        className="unit-ruangan-page__room-card"
                        key={room.id}
                        onClick={() => onOpen(room)}
                        onKeyDown={(event) => {
                            if (event.target !== event.currentTarget) return;
                            if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                onOpen(room);
                            }
                        }}
                        role="button"
                        tabIndex={0}
                    >
                        <div className="unit-ruangan-page__room-card-heading">
                            <h3>{room.nama_ruangan}</h3>
                            <span className={`unit-ruangan-page__type-pill is-${room.tipe_ruangan}`}>
                                {room.tipe_ruangan === 'vip' ? 'VIP' : 'Reguler'}
                            </span>
                        </div>
                        <div className="unit-ruangan-page__capacity">
                            <span>Kapasitas: {count} / {capacity} Unit</span>
                            <span
                                aria-label={`${Math.round(percentage)}% kapasitas`}
                                className="unit-ruangan-page__progress"
                            >
                                <span style={{ width: `${percentage}%` }} />
                            </span>
                        </div>
                        <div className="unit-ruangan-page__card-actions">
                            <RowActions
                                onDelete={(event) => onDelete(room, event)}
                                onEdit={(event) => onEdit(room, event)}
                            />
                        </div>
                    </article>
                );
            })}
        </div>
    );
}

function UnitCards({ units, room, onEdit, onDelete }) {
    if (units.length === 0) return <EmptyState label="Belum ada unit konsol di ruangan ini." />;

    return (
        <div className="unit-ruangan-page__card-grid unit-ruangan-page__card-grid--units">
            {units.map((unit) => {
                const type = getRelatedType(unit);
                const inactive = !isActiveUnit(unit);

                return (
                    <article className="unit-ruangan-page__unit-card" key={unit.id}>
                        <p className="unit-ruangan-page__unit-room">{room.nama_ruangan}</p>
                        <div className="unit-ruangan-page__unit-card-heading">
                            <h3>{unit.nama_unit}</h3>
                            <span className={`unit-ruangan-page__status ${inactive ? 'is-inactive' : `is-${unit.status}`}`}>
                                {inactive ? 'Nonaktif' : statusLabels[unit.status] || unit.status}
                            </span>
                        </div>
                        <p className="unit-ruangan-page__unit-type">{type?.nama_jenis || 'Jenis konsol tidak diketahui'}</p>
                        <p className="unit-ruangan-page__unit-price">
                            {type?.harga_per_jam == null
                                ? 'Tarif belum tersedia'
                                : `${formatCurrency(type.harga_per_jam)} / jam`}
                        </p>
                        <div className="unit-ruangan-page__card-actions">
                            <RowActions
                                onDelete={() => onDelete(unit)}
                                onEdit={() => onEdit(unit)}
                            />
                        </div>
                    </article>
                );
            })}
        </div>
    );
}

function TypeTable({ types, onEdit, onDelete }) {
    if (types.length === 0) return <EmptyState label="Belum ada jenis konsol." />;

    return (
        <div className="unit-ruangan-page__table-wrap">
            <table>
                <thead>
                    <tr>
                        <th>Jenis Konsol</th>
                        <th>Tarif Sewa / Jam</th>
                        <th>Aksi</th>
                    </tr>
                </thead>
                <tbody>
                    {types.map((type) => (
                        <tr key={type.id}>
                            <td className="unit-ruangan-page__strong-cell">{type.nama_jenis}</td>
                            <td>{formatCurrency(type.harga_per_jam)}</td>
                            <td>
                                <RowActions
                                    onDelete={() => onDelete(type)}
                                    onEdit={() => onEdit(type)}
                                />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function RowActions({ onEdit, onDelete }) {
    return (
        <div className="unit-ruangan-page__row-actions">
            <button
                aria-label="Edit"
                onClick={(event) => onEdit(event)}
                type="button"
            >
                <Edit2 aria-hidden="true" size={15} />
            </button>
            <button
                aria-label="Hapus"
                className="is-delete"
                onClick={(event) => onDelete(event)}
                type="button"
            >
                <Trash2 aria-hidden="true" size={15} />
            </button>
        </div>
    );
}

function EmptyState({ label }) {
    return <div className="unit-ruangan-page__empty">{label}</div>;
}
