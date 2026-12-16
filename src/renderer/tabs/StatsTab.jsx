import { useState, useEffect, useRef, useCallback } from 'react';
import { Plus, Loader2, ChevronRight } from 'lucide-react';
import Modal from '../components/Modal';

export default function StatsTab() {
  const [schools, setSchools] = useState([]);
  const [types, setTypes] = useState([]);
  const [fridges, setFridges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal xem danh sách trường theo nhóm số tủ
  const [showSchoolGroup, setShowSchoolGroup] = useState(null);
  const [schoolGroupList, setSchoolGroupList] = useState([]);

  const apiRef = useRef(null);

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

  // Mở modal xem danh sách trường theo nhóm
  const handleViewSchoolGroup = (num) => {
    const filtered = schools.filter(s => {
      const cnt = s.fridge_count ?? 0;
      return num === 5 ? cnt >= 5 : cnt === num;
    });
    setSchoolGroupList(filtered);
    setShowSchoolGroup(num);
  };

  if (loading && schools.length === 0 && types.length === 0) {
    return (
      <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm">
        <div className="flex items-center justify-center py-8 text-slate-500 gap-2">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Dang tai du lieu...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-slate-800">Thong ke</h3>
        <button
          onClick={() => { loadSchools(); loadTypes(); loadFridges(); }}
          className="flex items-center gap-2 px-3 py-2 bg-blue-100 text-blue-800 rounded text-sm hover:bg-blue-200 transition-colors"
        >
          <Plus className="w-4 h-4" /> Lam moi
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
          <div className="text-sm text-slate-500">Tong so truong</div>
        </div>
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <div className="text-2xl font-bold text-green-600">{fridges.length}</div>
          <div className="text-sm text-slate-500">Tong so tu</div>
        </div>
        <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
          <div className="text-2xl font-bold text-purple-600">{statsByType.reduce((sum, s) => sum + s.count, 0)}</div>
          <div className="text-sm text-slate-500">Tu da kiem ke</div>
        </div>
      </div>

      {/* Bang: So luong tu theo Loai */}
      <div className="mb-6">
        <h4 className="text-sm font-medium text-slate-600 mb-3">So luong tu theo loai</h4>
        {types.length === 0 ? (
          <p className="text-slate-500">Chua co du lieu.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Loai tu</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-slate-500">So luong</th>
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

      {/* Bang: So luong truong theo so tu */}
      <div>
        <h4 className="text-sm font-medium text-slate-600 mb-3">So luong truong theo so tu (bam vao de xem danh sach)</h4>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">So tu</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-slate-500">So truong</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-slate-500">Chi tiet</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {statsBySchoolCount.map(({ num, count }) => (
                <tr key={num} className="hover:bg-slate-50 cursor-pointer" onClick={() => handleViewSchoolGroup(num)}>
                  <td className="px-4 py-2">{num === 5 ? '5+' : num}</td>
                  <td className="px-4 py-2 font-medium">{count}</td>
                  <td className="px-4 py-2 text-sm text-blue-600 hover:underline flex items-center gap-1">
                    {count > 0 && <ChevronRight className="w-4 h-4" />}
                    {count > 0 ? 'Xem' : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal xem danh sach truong theo nhom so tu */}
      {showSchoolGroup !== null && (
        <Modal
          open
          onClose={() => setShowSchoolGroup(null)}
          title={`Truong co ${showSchoolGroup === 5 ? '5+ ' : showSchoolGroup} tu lanh (${schoolGroupList.length} truong)`}
        >
          {schoolGroupList.length === 0 ? (
            <p className="text-slate-500 text-center py-4">Khong co truong nao.</p>
          ) : (
            <div className="max-h-96 overflow-y-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50 sticky top-0">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Ten truong</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500">Vi tri</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500">So tu</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-200">
                  {schoolGroupList.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-medium">{s.name}</td>
                      <td className="px-4 py-2 text-sm text-slate-600">{s.location || '-'}</td>
                      <td className="px-4 py-2 text-center font-semibold text-blue-600">{s.fridge_count ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}