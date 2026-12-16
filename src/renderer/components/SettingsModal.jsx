import { useState, useEffect, useRef } from 'react';
import { X, Lock, Pencil, Trash2, Plus, Key } from 'lucide-react';
import Modal from './Modal';

export default function SettingsModal({ open, onClose }) {
  const [tab, setTab] = useState('types');
  const apiRef = useRef(null);

  // Dữ liệu
  const [types, setTypes] = useState([]);
  const [newTypeName, setNewTypeName] = useState('');
  const [editingType, setEditingType] = useState(null); // {id, name}
  const [editTypeName, setEditTypeName] = useState('');
  const [lock, setLock] = useState({ enabled: false, hasPin: false });
  const [pinModal, setPinModal] = useState(null); // 'set' | 'change' | null
  const [msg, setMsg] = useState({ text: '', type: '' }); // type: 'ok' | 'err'

  const loadAll = async () => {
    if (!window.api) return;
    const [typesData, lockData] = await Promise.all([
      window.api.types.list().catch(() => []),
      window.api.settings.getLock().catch(() => ({ enabled: false, hasPin: false })),
    ]);
    setTypes(typesData || []);
    setLock(lockData || { enabled: false, hasPin: false });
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

  // ============ PIN ============
  const toggleLock = async (enabled) => {
    if (enabled && !lock.hasPin) {
      setPinModal('set');
      return;
    }
    const r = await window.api.settings.setLockEnabled(enabled);
    if (r?.ok) {
      flash(enabled ? 'Đã bật khóa sửa/xóa (cần nhập PIN).' : 'Đã tắt khóa sửa/xóa.');
      loadAll();
    }
  };

  const setPin = async (pin) => {
    if (!/^\d{4}$/.test(pin)) {
      flash('PIN phải gồm đúng 4 chữ số.', 'err');
      return false;
    }
    const r = await window.api.settings.setPin(pin);
    if (r?.ok) {
      flash('Đã lưu mã PIN mới và bật khóa sửa/xóa.');
      setPinModal(null);
      loadAll();
    } else {
      flash(r?.message || 'Không lưu được PIN.', 'err');
    }
    return r?.ok;
  };

  const changePin = async (oldPin, newPin) => {
    if (!/^\d{4}$/.test(newPin)) {
      flash('PIN mới phải gồm đúng 4 chữ số.', 'err');
      return;
    }
    const r = await window.api.settings.changePin(oldPin, newPin);
    if (r?.ok) {
      flash('Đã đổi mã PIN thành công.');
      setPinModal(null);
    } else {
      flash(r?.message || 'Không đổi được PIN.', 'err');
    }
  };

  const tabs = [
    { id: 'types', label: 'Loại tủ' },
    { id: 'pin', label: 'Khóa PIN' },
    { id: 'excel', label: 'Excel' },
    { id: 'backup', label: 'Sao lưu' },
  ];

  return (
    <>
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl p-6 mx-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-slate-900">Cài đặt</h2>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex gap-1 mb-5 border-b border-slate-200">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-4 py-2 text-sm font-medium rounded-t-lg ${
                  tab === t.id
                    ? 'text-blue-700 border-b-2 border-blue-600'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {t.label}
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

          {/* ---------- Khóa PIN ---------- */}
          {tab === 'pin' && (
            <div>
              <h3 className="text-sm font-semibold text-slate-600 mb-3">
                Khóa bảo vệ dữ liệu
              </h3>
              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg mb-4">
                <div className="flex items-center gap-3">
                  <Lock className={`w-5 h-5 ${lock.enabled ? 'text-red-500' : 'text-slate-400'}`} />
                  <div>
                    <p className="text-sm font-medium text-slate-800">Khóa Sửa &amp; Xóa tủ lạnh, điểm trường</p>
                    <p className="text-xs text-slate-500">
                      Khi bật, mọi thao tác Sửa/Xóa đều yêu cầu nhập mã PIN 4 số.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => toggleLock(!lock.enabled)}
                  className={`relative w-14 h-8 rounded-full transition-colors ${
                    lock.enabled ? 'bg-red-500' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-1 w-6 h-6 rounded-full bg-white transition-all ${
                      lock.enabled ? 'left-7' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                <div className="flex items-center gap-3">
                  <Key className="w-5 h-5 text-slate-500" />
                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      Mã PIN: {lock.hasPin ? 'Đã đặt (••••)' : 'Chưa đặt'}
                    </p>
                    <p className="text-xs text-slate-500">PIN 4 chữ số do bạn tự đặt và có thể đổi bất cứ lúc nào.</p>
                  </div>
                </div>
                <button
                  onClick={() => setPinModal(lock.hasPin ? 'change' : 'set')}
                  className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
                >
                  {lock.hasPin ? 'Đổi PIN' : 'Đặt PIN'}
                </button>
              </div>
            </div>
          )}

          {/* ---------- Excel (Giai đoạn 5) ---------- */}
          {tab === 'excel' && (
            <div className="text-center py-10">
              <p className="text-slate-500 mb-1 font-medium">Nhập / Xuất Excel</p>
              <p className="text-sm text-slate-400">
                Xuất danh sách tủ &amp; lịch sử luân chuyển ra .xlsx, nhập hàng loạt từ file mẫu.
                Tính năng sẽ có ở Giai đoạn 5.
              </p>
            </div>
          )}

          {/* ---------- Sao lưu (Giai đoạn 5) ---------- */}
          {tab === 'backup' && (
            <div className="text-center py-10">
              <p className="text-slate-500 mb-1 font-medium">Sao lưu &amp; Khôi phục 1-Click</p>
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

      {/* ---------- Modal đặt/đổi PIN ---------- */}
      {pinModal === 'set' && (
        <PinSetModal onClose={() => setPinModal(null)} onSave={setPin} />
      )}
      {pinModal === 'change' && (
        <PinChangeModal onClose={() => setPinModal(null)} onSave={changePin} />
      )}
    </>
  );
}

function PinSetModal({ onClose, onSave }) {
  const [pin, setPinValue] = useState('');
  return (
    <Modal
      title="Đặt mã PIN (4 số)"
      onClose={onClose}
      footer={
        <>
          <button onClick={onClose} className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200">
            Hủy
          </button>
          <button
            onClick={() => onSave(pin)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            disabled={pin.length !== 4}
          >
            Lưu PIN
          </button>
        </>
      }
    >
      <p className="text-sm text-slate-600 mb-3">
        Mã PIN dùng để mở khóa các thao tác Sửa &amp; Xóa. Vui lòng nhập 4 chữ số.
      </p>
      <input
        type="password"
        inputMode="numeric"
        maxLength={4}
        value={pin}
        onChange={(e) => setPinValue(e.target.value.replace(/\D/g, ''))}
        placeholder="••••"
        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-center text-xl tracking-[0.5em] font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
        autoFocus
      />
    </Modal>
  );
}

function PinChangeModal({ onClose, onSave }) {
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  return (
    <Modal
      title="Đổi mã PIN"
      onClose={onClose}
      footer={
        <>
          <button onClick={onClose} className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200">
            Hủy
          </button>
          <button
            onClick={() => onSave(oldPin, newPin)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            disabled={oldPin.length !== 4 || newPin.length !== 4}
          >
            Đổi PIN
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">PIN hiện tại</label>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={oldPin}
            onChange={(e) => setOldPin(e.target.value.replace(/\D/g, ''))}
            placeholder="••••"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-center text-xl tracking-[0.5em] font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">PIN mới</label>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
            placeholder="••••"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-center text-xl tracking-[0.5em] font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>
    </Modal>
  );
}