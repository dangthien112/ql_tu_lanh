import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Plus, Loader2 } from 'lucide-react';
import Modal from '../components/Modal';

export default function StatsTab() {
  const [schools, setSchools] = useState([]);
  const [types, setTypes] = useState([]);
  const [fridges, setFridges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const apiRef = useRef(null);
  const [apiReady, setApiReady] = useState(false);

  // State cho việc xem chi tiết nhóm trường
  const [selectedSchoolCount, setSelectedSchoolCount] = useState(null);
  const [schoolsInSelectedGroup, setSchoolsInSelectedGroup] = useState([]);
  const [showSchoolGroupModal, setShowSchoolGroupModal] = useState(false);

  // Logic tính toán số tủ cho mỗi trường (cần chạy sau khi fridges/schools được load)
  const getFridgeCountBySchool = useCallback((schools, fridges) => {
    const counts = {};
    schools.forEach(school => {
      counts[school.id] = fridges.filter(f => String(f.school_id) === String(school.id)).length;
    });
    return counts;
  }, []);

  // Tính toán schoolFridgeCounts dùng cho stats và việc lọc
  const schoolFridgeCounts = useMemo(() => getFridgeCountBySchool(schools, fridges), [schools, fridges, getFridgeCountBySchool]);

  // Tính stats by school count: số lượng trường theo số tủ (0, 1, 2, 3, 4, 5+)
  const statsBySchoolCount = useMemo(() => {
    const counts = Array(6).fill(0); // 0, 1, 2, 3, 4, 5+
    schools.forEach(school => {
      const count = schoolFridgeCounts[school.id] || 0;
      if (count >= 0 && count <= 5) {
        counts[count]++;
      } else {
        counts[5]++; // 5+
      }
    });
    return counts.map((count, index) => ({
      num: index === 5 ? '5+' : index,
      count: count
    }));
  }, [schools, schoolFridgeCounts]);

  // Hàm mở modal xem danh sách trường trong nhóm
  const handleSchoolGroupClick = (num) => {
    setSelectedSchoolCount(num);
    // Lọc các trường có số tủ tương ứng
    const targetCount = num === '5+' ? 5 : parseInt(num);
    const schoolsInGroup = schools.filter(s => (schoolFridgeCounts[s.id] || 0) === targetCount);
    setSchoolsInSelectedGroup(schoolsInGroup);
    setShowSchoolGroupModal(true);
  };

  // Load data functions - KHAI BÁO TRƯỚC useEffect
  const loadSchools = useCallback(async () => {
    if (!window.api) return;
    try {
      const items = await window.api.schools.list({ search: '' });
      setSchools(items || []);
    } catch {
      setSchools([]);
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

  const loadFridges = useCallback(async () => {
    if (!window.api) return;
    try {
      const data = await window.api.fridges.list({ page: 1, pageSize: 1000 });
      setFridges(data.items || []);
    } catch {
      setFridges([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // --- Check API ready and load data ---
  useEffect(() => {
    if (!window.api) return;
    const checkReady = setInterval(() => {
      if (window.api) {
        clearInterval(checkReady);
        apiRef.current = window.api;
        setApiReady(true);
        loadSchools();
        loadTypes();
        loadFridges();
      }
    }, 200);
    setTimeout(() => clearInterval(checkReady), 10000);
    return () => clearInterval(checkReady);
  }, [loadSchools, loadTypes, loadFridges]);

  const statsByType = useMemo(() => {
    return types.map(t => ({
      type: t,
      count: fridges.filter(f => f.fridge_type_id === t.id).length
    }));
  }, [types, fridges]);

  if (loading && schools.length === 0 && types.length === 0) {
    return (
      <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm">
        <div className="flex items-center justify-center py-8 text-slate-500 gap-2">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Đang tải dữ liệu...</span>
        </div>
      </div>
    );
  }

  // Hàm hiển thị modal chi tiết trường
  const renderSchoolGroupModal = () => {
    if (selectedSchoolCount === null || schoolsInSelectedGroup.length === 0) {
      return null;
    }
    return (
      <Modal
        title={`Danh sách trường có ${selectedSchoolCount === '5+' ? '5+' : selectedSchoolCount} tủ`}
        maxWidth="max-w-2xl"
        onClose={() => setShowSchoolGroupModal(false)}
      >
        <div className="max-h-96 overflow-y-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Tên trường</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-slate-500">Số tủ</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-slate-500">Mã QR</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {schoolsInSelectedGroup.map((s, idx) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2 text-sm">{s.name}</td>
                  <td className="px-4 py-2 text-sm text-slate-600">{schoolFridgeCounts[s.id] || 0}</td>
                  <td className="px-4 py-2 text-sm text-slate-500">{s.qr_code || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    );
  };

  return (
    <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-slate-800">Thống kê</h3>
        <button
          onClick={() => { loadSchools(); loadTypes(); loadFridges(); }}
          className="flex items-center gap-2 px-3 py-2 bg-blue-100 text-blue-800 rounded text-sm hover:bg-blue-200 transition-colors"
        >
          <Plus className="w-4 h-4" /> Làm mới
        </button>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* The tong quan */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="text-2xl font-bold text-blue-600">{schools.length}</div>
          <div className="text-sm text-slate-500">Tổng số trường</div>
        </div>
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <div className="text-2xl font-bold text-green-600">{fridges.length}</div>
          <div className="text-sm text-slate-500">Tổng số tủ</div>
        </div>
        <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
          <div className="text-2xl font-bold text-purple-600">{statsByType.reduce((sum, s) => sum + s.count, 0)}</div>
          <div className="text-sm text-slate-500">Tủ đã kiểm kê</div>
        </div>
      </div>

      {/* Bảng: Số lượng tủ theo Loại */}
      <div className="mb-6">
        <h4 className="text-sm font-medium text-slate-600 mb-3">Số lượng tủ theo loại</h4>
        {types.length === 0 ? (
          <p className="text-slate-500">Chưa có dữ liệu.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Loại tủ</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-slate-500">Số lượng</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-slate-500">%</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {statsByType.map(({ type, count }) => {
                  const percent = fridges.length > 0 ? Math.round((count / fridges.length) * 100) : 0;
                  return (
                    <tr key={type.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2">{type.name}</td>
                      <td className="px-4 py-2 font-medium">{count}</td>
                      <td className="px-4 py-2 text-sm text-slate-500">{percent}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bảng: Số lượng trường theo số tủ */}
      <div>
        <h4 className="text-sm font-medium text-slate-600 mb-3">Số lượng trường theo số tủ</h4>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Số tủ</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-slate-500">Số trường</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {statsBySchoolCount.map(({ num, count }) => (
                <tr key={num} className="hover:bg-slate-50" onClick={() => handleSchoolGroupClick(num)}>
                  <td className="px-4 py-2">{num === 5 ? '5+' : num}</td>
                  <td className="px-4 py-2">{count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Hiển thị modal chi tiết trường */}
      {renderSchoolGroupModal()}
    </div>
  );
}