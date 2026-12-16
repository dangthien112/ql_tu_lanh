import { useState, useEffect, useCallback, useRef } from 'react';
import { Plus, Edit, Trash2, MapPin, ChevronLeft, Loader2 } from 'lucide-react';
import Modal from '../components/Modal';
import { useDebounce } from '../hooks/useDebounce';

export default function SchoolTab() {
  const [schools, setSchools] = useState([]);
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [countFilter, setCountFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [selectedSchool, setSelectedSchool] = useState(null);
  const [fridgesOfSelected, setFridgesOfSelected] = useState([]);
  const [loadingFridges, setLoadingFridges] = useState(false);

  const debouncedSearch = useDebounce(search, 300);
  const apiRef = useRef(null);

  const loadSchools = useCallback(async (s, cf, tf) => {
    if (!window.api) return;
    setLoading(true);
    setError('');
    try {
      const items = await window.api.schools.list({
        search: s || '',
        countFilter: cf,
        typeFilter: tf,
      });
      setSchools(items || []);
    } catch (e) {
      setError('Lỗi khi tải danh sách trường: ' + (e?.message || e));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTypes = useCallback(async () => {
    if (!window.api) return;
    try {
      const t = await window.api.types.list();
      setTypes(t || []);
    } catch {
      setTypes([]);
    }
  }, []);

  const [apiReady, setApiReady] = useState(false);

  useEffect(() => {
    if (!window.api) return;
    const checkReady = setInterval(() => {
      if (window.api) {
        clearInterval(checkReady);
        apiRef.current = window.api;
        setApiReady(true);
        loadSchools('', 'all', 'all');
        loadTypes();
      }
    }, 200);
    setTimeout(() => clearInterval(checkReady), 10000);
    return () => clearInterval(checkReady);
  }, [loadSchools, loadTypes]);

  // --- Load schools when search/filter changes ---
  useEffect(() => {
    if (apiReady) {
      loadSchools(debouncedSearch, countFilter, typeFilter);
    }
  }, [debouncedSearch, countFilter, typeFilter, apiReady, loadSchools]);

  const handleCreate = async (data) => {
    const r = await window.api.schools.create(data);
    if (!r?.ok) return r;
    await loadSchools(debouncedSearch, countFilter, typeFilter);
    setShowForm(false);
    return r;
  };

  const handleUpdate = async (id, data) => {
    const r = await window.api.schools.update(id, data);
    if (!r?.ok) return r;
    setEditing(null);
    await loadSchools(debouncedSearch, countFilter, typeFilter);
    return r;
  };

  const handleDelete = async (id) => {
    const r = await window.api.schools.delete(id);
    setConfirmDelete(null);
    if (!r?.ok) {
      setError(r?.message || 'Xóa không thành công.');
    }
    await loadSchools(debouncedSearch, countFilter, typeFilter);
    return r;
  };

  const openFridgesOf = async (school) => {
    setSelectedSchool(school);
    setLoadingFridges(true);
    try {
      const fridges = await window.api.schools.getFridges(school.id);
      setFridgesOfSelected(fridges || []);
    } catch {
      setFridgesOfSelected([]);
    } finally {
      setLoadingFridges(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm">
        <div className="flex items-center justify-center py-8 text-slate-500 gap-2">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Đang tải dữ liệu...</span>
        </div>
      </div>
    );
  }

  // ---------- Xem nhanh danh sách tủ tại trường đã chọn ----------
  if (selectedSchool) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => setSelectedSchool(null)}
          className="flex items-center gap-2 text-blue-600 hover:text-blue-700 text-sm font-medium"
        >
          <ChevronLeft className="w-4 h-4" />
          Quay lại danh sách trường
        </button>

        <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-slate-800">
              Tủ lạnh tại: {selectedSchool.name}
            </h3>
            {selectedSchool.google_maps_url && (
              <button
                onClick={() => window.api.openExternal(selectedSchool.google_maps_url)}
                className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700"
              >
                <MapPin className="w-4 h-4" /> Mở bản đồ
              </button>
            )}
          </div>

          {loadingFridges ? (
            <p className="text-slate-500">Đang tải...</p>
          ) : fridgesOfSelected.length === 0 ? (
            <p className="text-slate-500">
              Chưa có tủ lạnh nào tại điểm trường này.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Mã QR</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Loại tủ</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Ngày cấp</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-200">
                  {fridgesOfSelected.map((f) => (
                    <tr key={f.id}>
                      <td className="px-4 py-2 font-mono text-sm">{f.qr_code}</td>
                      <td className="px-4 py-2">{f.type_name || '(chưa phân loại)'}</td>
                      <td className="px-4 py-2">{f.delivery_date || '-'}</td>
                      <td className="px-4 py-2 text-slate-600">{f.notes || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---------- Danh sách trường ----------
  return (
    <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-slate-800">Quản lý Điểm trường</h3>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          Thêm trường
        </button>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Thanh tìm kiếm & lọc */}
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="flex-1 min-w-[240px]">
          <input
            type="text"
            placeholder="Tìm kiếm theo tên trường hoặc vị trí..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
          />
        </div>

        <select
          value={countFilter}
          onChange={(e) => setCountFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
        >
          <option value="all">Số lượng tủ (tất cả)</option>
          <option value="0">0 tủ</option>
          <option value="1">1 tủ</option>
          <option value="2">2 tủ</option>
          <option value="3">3 tủ</option>
          <option value="4">4 tủ</option>
          <option value="5">5 tủ trở lên</option>
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
        >
          <option value="all">Mọi loại tủ</option>
          {types.map((t) => (
            <option key={t.id} value={String(t.id)}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      {/* Danh sách trường */}
      {schools.length === 0 ? (
        <p className="text-center py-8 text-slate-500">
          Chưa có điểm trường nào. Bấm "Thêm trường" để bắt đầu.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Tên trường</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Số tủ hiện có</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Loại tủ tại trường</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Vị trí</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Thao tác</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {schools.map((school) => (
                <tr key={school.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <button
                      onClick={() => openFridgesOf(school)}
                      className="text-blue-600 hover:text-blue-700 font-medium text-sm text-left"
                    >
                      {school.name}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{school.fridge_count ?? 0}</td>
                  <td className="px-4 py-3 text-slate-600 text-sm">
                    {school.typeStats?.length > 0
                      ? school.typeStats.map((s) => `${s.typeName} (${s.count})`).join(', ')
                      : 'Chưa có tủ'}
                  </td>
                  <td className="px-4 py-3 text-slate-600 text-sm">
                    <div className="flex items-center gap-2">
                      <span>{school.location || '-'}</span>
                      {school.google_maps_url && (
                        <button
                          onClick={() => window.api.openExternal(school.google_maps_url)}
                          title="Mở trên Google Maps"
                          className="text-blue-500 hover:text-blue-700 p-1 rounded hover:bg-blue-50"
                        >
                          <MapPin className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <button
                      onClick={() => setEditing(school)}
                      className="p-1.5 text-slate-600 hover:text-blue-600 rounded-full hover:bg-slate-200"
                      title="Sửa"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setConfirmDelete(school)}
                      className="p-1.5 text-slate-600 hover:text-red-600 rounded-full hover:bg-slate-200"
                      title="Xóa"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Thêm trường */}
      {showForm && (
        <SchoolFormModal
          types={types}
          onClose={() => setShowForm(false)}
          onSave={handleCreate}
        />
      )}

      {/* Modal Sửa trường */}
      {editing && (
        <SchoolFormModal
          school={editing}
          onClose={() => setEditing(null)}
          onSave={(data) => handleUpdate(editing.id, data)}
        />
      )}

      {/* Modal xác nhận xóa */}
      {confirmDelete && (
        <Modal
          title="Xóa điểm trường"
          onClose={() => setConfirmDelete(null)}
          footer={
            <>
              <button
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                Hủy
              </button>
              <button
                onClick={() => handleDelete(confirmDelete.id)}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                Xóa
              </button>
            </>
          }
        >
          <p className="text-slate-700">
            Bạn có chắc chắn muốn xóa điểm trường <b>"{confirmDelete.name}"</b>?
          </p>
          {(confirmDelete.fridge_count ?? 0) > 0 && (
            <p className="mt-3 text-sm text-red-600">
              ⚠️ Trường này đang còn {confirmDelete.fridge_count} tủ lạnh nên hệ thống sẽ từ chối xóa.
              Hãy luân chuyển hết tủ đi trước (Giai đoạn 4).
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}

// ---------- Modal Thêm/Sửa trường ----------
function SchoolFormModal({ school, types, onClose, onSave }) {
  const [form, setForm] = useState({
    name: school?.name || '',
    location: school?.location || '',
    google_maps_url: school?.google_maps_url || '',
  });
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!form.name.trim()) {
      setMsg('Vui lòng nhập tên điểm trường.');
      return;
    }
    setSaving(true);
    setMsg('');
    const r = await onSave({
      name: form.name.trim(),
      location: form.location.trim(),
      google_maps_url: form.google_maps_url.trim(),
    });
    setSaving(false);
    if (r && !r.ok) {
      setMsg(r.message || 'Lỗi không xác định.');
    }
  };

  return (
    <Modal
      title={school ? `Sửa "${school.name}"` : 'Thêm điểm trường mới'}
      maxWidth="max-w-lg"
      onClose={onClose}
      footer={
        <>
          <button onClick={onClose} className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200">
            Hủy
          </button>
          <button
            onClick={submit}
            disabled={saving}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Đang lưu...' : 'Lưu'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {msg && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{msg}</p>}

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Tên điểm trường *</label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="VD: Trường TH A Lưới 1"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Vị trí</label>
          <input
            type="text"
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            placeholder="VD: Thị trấn A Lưới, huyện A Lưới, tỉnh TT Huế"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Link Google Maps (tùy chọn - bấm vào sẽ mở bản đồ)
          </label>
          <input
            type="url"
            value={form.google_maps_url}
            onChange={(e) => setForm({ ...form, google_maps_url: e.target.value })}
            placeholder="https://maps.google.com/..."
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>
    </Modal>
  );
}