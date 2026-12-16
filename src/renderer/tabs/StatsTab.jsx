import { useState, useEffect, useRef, useCallback } from 'react';
import { Plus, Loader2 } from 'lucide-react';

export default function StatsTab() {
  const [schools, setSchools] = useState([]);
  const [types, setTypes] = useState([]);
  const [fridges, setFridges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const apiRef = useRef(null);

  const loadSchools = useCallback(async () => {
    if (!window.api) return;
    setLoading(true);
    setError('');
    try {
      const items = await window.api.schools.list({ search: '' });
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

  const loadFridges = useCallback(async () => {
    if (!window.api) return;
    setLoading(true);
    try {
      const data = await window.api.fridges.list({ page: 1, pageSize: 1000 });
      setFridges(data.items || []);
    } catch (e) {
      setError('Lỗi khi tải tủ lạnh: ' + (e?.message || e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const checkReady = setInterval(() => {
      if (window.api) {
        clearInterval(checkReady);
        apiRef.current = window.api;
        loadSchools();
        loadTypes();
        loadFridges();
      }
    }, 200);
    setTimeout(() => clearInterval(checkReady), 10000);
    return () => clearInterval(checkReady);
  }, [loadSchools, loadTypes, loadFridges]);

  // Tính thống kê theo loại tủ
  const statsByType = types.map(t => ({
    type: t,
    count: fridges.filter(f => f.fridge_type_id === t.id).length
  }));

  // Tính thống kê theo số tủ theo trường
  const statsBySchoolCount = [0, 1, 2, 3, 4, 5].map(n => ({
    num: n,
    count: schools.filter(s => (s.fridge_count ?? 0) === n).length
  }));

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

      {/* Thẻ tổng quan */}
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
                <tr key={num} className="hover:bg-slate-50">
                  <td className="px-4 py-2">{num === 5 ? '5+' : num}</td>
                  <td className="px-4 py-2">{count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
