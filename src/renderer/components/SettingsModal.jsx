import { useState, useEffect, useRef } from 'react';
import { X, Lock, LockOpen, Pencil, Trash2, Plus, ChevronRight, Snowflake, School, BarChart3 } from 'lucide-react';
import Modal from './Modal';

export default function SettingsModal({ open, onClose, lockEnabled, onToggleLock }) {
  const [tab, setTab] = useState('types');
  const apiRef = useRef(null);

  // Dữ liệu
  const [types, setTypes] = useState([]);
  const [newTypeName, setNewTypeName] = useState('');
  const [editingType, setEditingType] = useState(null);
  const [editTypeName, setEditTypeName] = useState('');
  const [lock, setLock] = useState({ enabled: false });
  const [msg, setMsg] = useState({ text: '', type: '' });

  const loadAll = async () => {
    if (!window.api) return;
    const [typesData, lockData] = await Promise.all([
      window.api.types.list().catch(() => []),
      window.api.settings.getLock().catch(() => ({ enabled: false })),
    ]);
    setTypes(typesData || []);
    setLock(lockData || { enabled: false });
  };

  useEffect(() => {
    if (!open) return;
    const checkReady = setInterval(() => {
      if (window.api) {
        clearInterval(checkReady);
        apiRef.current = window.api;
        loadAll();
      }
    }, 200);
    setTimeout(() => clearInterval(checkReady), 10000);
    return () => clearInterval(checkReady);
  }, [open]);

  const flash = (text, type = 'ok') => {
    setMsg({ text, type });
    setTimeout(() => setMsg({ text: '', type: '' }), 3500);
  };

  // ============ Loại tủ ============
  const addType = async () => {
    const name = newTypeName.trim();
    if (!name) {
      flash('Vui lòng nhập tên loại tủ.', 'err');
      return;
    }
    const r = await window.api.types.create(name);
    if (r?.ok) {
      flash(`Đã thêm loại tủ "${name}".`);
      setNewTypeName('');
      loadAll();
    } else {
      flash(r?.message || 'Không thể thêm loại tủ.', 'err');
    }
  };

  const saveTypeRename = async () => {
    const name = editTypeName.trim();
    if (!name) {
      flash('Tên loại tủ không được để trống.', 'err');
      return;
    }
    const r = await window.api.types.update(editingType.id, name);
    if (r?.ok) {
      flash('Đã cập nhật tên loại tủ.');
      setEditingType(null);
      loadAll();
    } else {
      flash(r?.message || 'Không thể đổi tên loại tủ.', 'err');
    }
  };

  const deleteType = async (t) => {
    if (t.fridgeCount > 0) {
      flash('Không thể xóa: còn tủ lạnh thuộc loại này.', 'err');
      return;
    }
    if (!window.confirm(`Xóa loại tủ "${t.name}"?`)) return;
    const r = await window.api.types.delete(t.id);
    if (r?.ok) {
      flash('Đã xóa loại tủ.');
      loadAll();
    } else {
      flash(r?.message || 'Không thể xóa loại tủ.', 'err');
    }
  };

  const tabs = [
    { id: 'types', label: 'Loại tủ', icon: <ChevronRight className="w-4 h-4" /> },
    { id: 'lock', label: 'Khóa bảo vệ', icon: <Lock className="w-4 h-4" /> },
    { id: 'excel', label: 'Excel', icon: <ChevronRight className="w-4 h-4" /> },
    { id: 'backup', label: 'Sao lưu', icon: <ChevronRight className="w-4 h-4" /> },
  ];

  return (
    <>

      {/* Modal overlay - click outside to close */}
      <div
        className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-lg shadow-xl w-full max-w-2xl p-6 mx-4 max-h-[80vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-slate-900">Cài đặt</h2>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 mb-5 border-b border-slate-200">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-4 py-2 text-sm font-medium rounded-t-lg ${
                  tab === t.id
                    ? 'text-blue-700 border-b-2 border-blue-600 bg-blue-50'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {msg.text && (
            <div
              className={`mb-4 px-3 py-2 rounded-lg text-sm ${
                msg.type === 'err'
                  ? 'bg-red-50 border border-red-200 text-red-700'
                  : 'bg-green-50 border border-green-200 text-green-700'
              }`}
            >
              {msg.text}
            </div>
          )}

          {/* ---------- Loại tủ ---------- */}
          {tab === 'types' && (
            <div>
              <h3 className="text-sm font-semibold text-slate-600 mb-3">
                Quản lý danh mục loại tủ
              </h3>
              <ul className="space-y-2 mb-4">
                {types.length === 0 && (
                  <li className="text-slate-500 text-sm">Chưa có loại tủ nào.</li>
                )}
                {types.map((t) => (
                  <li key={t.id} className="flex items-center justify-between p-2 bg-slate-50 rounded-lg">
                    {editingType?.id === t.id ? (
                      <div className="flex items-center gap-2 flex-1">
                        <input
                          value={editTypeName}
                          onChange={(e) => setEditTypeName(e.target.value)}
                          className="flex-1 px-2 py-1 border border-slate-300 rounded text-sm"
                          autoFocus
                        />
                        <button onClick={saveTypeRename} className="text-xs text-blue-600 hover:underline">
                          Lưu
                        </button>
                        <button onClick={() => setEditingType(null)} className="text-xs text-slate-500 hover:underline">
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-medium text-slate-800">{t.name}</span>
                        <span className="text-xs text-slate-400">({t.fridgeCount} tủ)</span>
                      </div>
                    )}
                    {editingType?.id !== t.id && (
                      <div className="flex gap-1">
                        <button
                          onClick={() => {
                            setEditingType({ id: t.id, name: t.name });
                            setEditTypeName(t.name);
                          }}
                          className="p-1 text-slate-500 hover:text-blue-600"
                          title="Đổi tên"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => deleteType(t)}
                          disabled={t.fridgeCount > 0}
                          className="p-1 text-slate-500 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed"
                          title={t.fridgeCount > 0 ? 'Không thể xóa: còn tủ thuộc loại này' : 'Xóa'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              <div className="flex gap-2">
                <input
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addType()}
                  placeholder="Tên loại tủ mới (VD: Tủ đứng)"
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <button
                  onClick={addType}
                  className="flex items-center gap-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
                >
                  <Plus className="w-4 h-4" /> Thêm
                </button>
              </div>
            </div>
          )}

          {/* ---------- Khóa bảo vệ (Toggle đơn giản, không PIN) ---------- */}
          {tab === 'lock' && (
            <div className="p-4 bg-slate-50 rounded-lg">
              <div className="flex items-center justify-between p-3 bg-slate-100 rounded-lg">
                <div className="flex items-center gap-4">
                  <div className="flex items-center justify-center">
                    <div className="flex items-center justify-center ${
                      lock.enabled ? 'bg-red-100' : 'bg-green-100'
                    }">
                      {lock.enabled ? (
                        <Lock className="w-5 h-5 text-red-500" />
                      ) : (
                        <LockOpen className="w-5 h-5 text-green-600" />
                      )
                    }
                    </div>
                    <div>
                      <p className="text-lg font-semibold text-slate-900">
                        {lock.enabled ? 'Đang KHÓA Sửa & Xóa' : 'Đang MỞ khóa Sửa & Xóa'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {lock.enabled
                          ? 'Tất cả nút Sửa và Xóa sẽ bị vô hiệu hóa. Bấm công tắc để mở khóa.'
                          : 'Nút Sửa và Xóa hoạt động bình thường. Bấm công tắc để khóa lại.'}
                      </p>
                    </div>
                  </div>
                  {/* Toggle Switch lớn, rõ màu */}
                  <button
                    onClick={toggleLock}
                    className="relative w-20 h-12 rounded-full transition-all duration-200 ${
                      lock.enabled ? 'bg-red-500' : 'bg-green-500'
                    } focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                      lock.enabled ? 'focus:ring-red-500' : 'focus:ring-green-500'
                    }"
                    aria-label={lock.enabled ? 'Mở khóa' : 'Khóa'}
                  >
                    <span
                      className="absolute top-1.5 w-9 h-9 rounded-full bg-white shadow-md transition-transform duration-200 ${
                        lock.enabled ? 'translate-x-9' : 'translate-x-1'
                      }"
                    />
                  </button>
                </div>
              </div>

              <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg mb-4">
                <p className="text-sm text-amber-800">
                  <strong>Lưu ý:</strong> Chức năng khóa này đơn giản, không yêu cầu mã PIN.
                  Khi bật khóa, các nút <strong>Sửa</strong> và <strong>Xóa</strong> ở các tab
                  "Tủ lạnh" và "Điểm trường" sẽ tự động bị mờ và không thể bấm.
                </p>
              </div>
            </div>
          )}

          {/* ---------- Excel (Giai đoạn 5) ---------- */}
          {tab === 'excel' && (
            <div className="text-center py-10">
              <p className="text-slate-500 mb-1 font-medium">Nhập / Xuất Excel</p>
              <p className="text-sm text-slate-400">
                Xuất danh sách tủ & lịch sử luân chuyển ra .xlsx, nhập hàng loạt từ file mẫu.
                Tính năng sẽ có ở Giai đoạn 5.
              </p>
            </div>
          )}

          {/* ---------- Sao lưu (Giai đoạn 5) ---------- */}
          {tab === 'backup' && (
            <div className="text-center py-10">
              <p className="text-slate-500 mb-1 font-medium">Sao lưu & Khôi phục 1-Click</p>
              <p className="text-sm text-slate-400">
                Nén toàn bộ data.db + uploads/ thành 1 file .zip, và khôi phục lại khi cần.
                Tính năng sẽ có ở Giai đoạn 5.
              </p>
            </div>
          )}

          <div className="mt-6 flex justify-end">
            <button
              onClick={onClose}
              className="px-5 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 text-sm"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </>
  );
}