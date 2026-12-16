import { useState, useEffect } from 'react';
import { Plus, Edit, Trash2, MapPin, Users, ChevronLeft, X } from 'lucide-react';

const PAGE_SIZE = 30;

export default function SchoolTab() {
  const [schools, setSchools] = useState([]);
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [countFilter, setCountFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [selectedSchool, setSelectedSchool] = useState(null);

  // Helper để gọi IPC an toàn (fallback khi window.api chưa load)
  const callApi = (channel, ...args) => {
    if (typeof window !== 'undefined' && window.api && window.api[channel]) {
      return window.api[channel](...args);
    }
    return Promise.reject(new Error('window.api chưa sẵn sàng'));
  };

  const loadSchools = async () => {
    setLoading(true);
    try {
      const [typesData, schoolsData] = await Promise.all([
        callApi('types', 'list'),
        callApi('schools', 'list', { search, countFilter, typeFilter }),
      ]);
      setTypes(typesData);
      setSchools(schoolsData);
    } catch {
      // Fallback cho dev khi window.api chưa load
      setSchools([]);
    }
    setLoading(false);
  };

  useEffect(() => {
    // Chờ window.api
    const checkReady = setInterval(() => {
      if (window.api) {
        clearInterval(checkReady);
        loadSchools();
      }
    }, 200);
    // 10 giây sẽ bỏ cuộc
    setTimeout(() => clearInterval(checkReady), 10000);
    return () => clearInterval(checkReady);
  }, [search, countFilter, typeFilter]);

  const handleCreate = async (data) => {
    await callApi('schools', 'create', data);
    setShowForm(false);
    loadSchools();
  };

  const handleUpdate = async (id, data) => {
    await callApi('schools', 'update', id, data);
    setEditing(null);
    loadSchools();
  };

  const handleDelete = async (id) => {
    await callApi('schools', 'delete', id);
    setConfirmDelete(null);
    loadSchools();
  };

  const handleSchoolClick = (school) => {
    setSelectedSchool(school);
  };

  const handleBack = () => {
    setSelectedSchool(null);
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm">
        <div className="text-center py-8 text-slate-500">Đang tải dữ liệu...</div>
      </div>
    );
  }

  // Modal: Xem danh sách tủ tại trường đã chọn
  if (selectedSchool) {
    return (
      <div className="space-y-4">
        <button
          onClick={handleBack}
          className="flex items-center gap-2 text-blue-600 hover:text-blue-700 text-sm font-medium"
        >
          <ChevronLeft className="w-4 h-4" />
          Quay lại danh sách trường
        </button>

        <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-slate-800 mb-4">
            Tủ lạnh tại: {selectedSchool.name}
          </h3>

          {selectedSchool.fridge_count > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Mã QR
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Loại tủ
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Ngày cấp
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Ghi chú
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-200">
                  {selectedSchool.fridge_count > 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-2 text-center text-slate-500">
                        Chưa có dữ liệu tủ lạnh
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-slate-500">Không có tủ lạnh nào tại điểm trường này.</p>
          )}
        </div>
      </div>
    );
  }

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

      {/* Thanh tìm kiếm & lọc */}
      <div className="flex gap-3 mb-4">
        <div className="flex-1">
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
          <option value={0}>0 tủ</option>
          <option value={1}>1 tủ</option>
          <option value={2}>2 tủ</option>
          <option value={3}>3 tủ</option>
          <option value={4}>4 tủ</option>
          <option value={5}>5+ tủ</option>
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
        >
          <option value="all">Theo loại tủ</option>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      {/* Danh sách trường */}
      {schools.length === 0 ? (
        <p className="text-center text-slate-500">Chưa có điểm trường nào</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Tên trường
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Số tủ
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Vị trí
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {schools.map((school) => (
                <tr key={school.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleSchoolClick(school)}
                      className="text-blue-600 hover:text-blue-700 font-medium text-sm text-left"
                    >
                      {school.name}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {school.fridge_count ?? 0}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{school.location || '-'}</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => setEditing(school)}
                      className="p-1 text-slate-600 hover:text-blue-600 rounded-full hover:bg-slate-200"
                      title="Sửa"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setConfirmDelete(school)}
                      className="p-1 text-slate-600 hover:text-red-600 rounded-full hover:bg-slate-200"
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

      {/* Modal Thêm/Sửa */}
      if (showForm) {
        return (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6 mx-4">
              <h3 className="text-lg font-semibold text-slate-800 mb-4">Thêm điểm trường</h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Tên trường *</label>
                  <input
                    type="text"
                    placeholder="VD: Trường A, Trường B..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    onChange={(e) => {
                      setShowForm({ showForm: true, school: { name: e.target.value } });
                    }}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Vị trí</label>
                  <input
                    type="text"
                    placeholder="VD: Thôn Làng X, Thị trấn Y..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Link Google Maps</label>
                  <input
                    type="url"
                    placeholder="https://maps.google.com/..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  onClick={() => setShowForm(null)}
                  className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Hủy
                </button>
                <button
                  onClick={() => setShowForm(null)}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Lưu
                </button>
              </div>
            </div>
          </div>
        );
      }

      if (editing) {
        return (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6 mx-4">
              <h3 className="text-lg font-semibold text-slate-800 mb-4">Sửa thông tin trường</h3>
              <p className="text-slate-500">Đây là giao diện sửa trường (Sẽ triển khai).</p>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        );
      }

      if (confirmDelete) {
        return (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6 mx-4">
              <h3 className="text-lg font-semibold text-slate-800 mb-3">Xóa điểm trường</h3>
              <p className="text-slate-600">Bạn có chắc chắn muốn xóa "{confirmDelete.name}"?</p>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  onClick={() => setConfirmDelete(null)}
                  className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Hủy
                </button>
                <button
                  onClick={() => setConfirmDelete(null)}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
                >
                  Xóa
                </button>
              </div>
            </div>
          </div>
        );
      }
    }
  );
}