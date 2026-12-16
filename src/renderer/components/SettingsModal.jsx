import { useState, useEffect } from 'react';
import { ChevronRight, Lock, Unlock, Shield, Key, File, Database, X } from 'lucide-react';

export default function SettingsModal({ open, onClose }) {
  const [lockEnabled, setLockEnabled] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (open) {
      // Đợi window.api sẵn sàng để load lock state
      const checkReady = setInterval(() => {
        if (window.api?.settings?.getLock) {
          clearInterval(checkReady);
          loadSettings();
        }
      }, 200);
      setTimeout(() => clearInterval(checkReady), 10000);
    }
  }, [open]);

  const loadSettings = async () => {
    try {
      const settings = await window.api.settings.getLock();
      setLockEnabled(settings.enabled);
      setHasPin(settings.hasPin);

      const [typesData] = await Promise.all([
        window.api.types?.list?.()
      ]);
      setTypes(typesData || []);
    } catch {
      setTypes([]);
    }
    setLoading(false);
  };

  const handleToggleLock = async (enabled) => {
    await window.api.settings.setLockEnabled(enabled);
    setLockEnabled(enabled);
  };

  const handleSetPin = async (pin) => {
    if (!/^\d{4}$/.test(String(pin))) {
      alert('PIN phải gồm đúng 4 chữ số.');
      return;
    }
    await window.api.settings.setPin(pin);
    setHasPin(true);
    alert('Đã lưu mã PIN mới.');
  };

  const handleChangePin = async (oldPin, newPin) => {
    if (!/^\d{4}$/.test(String(newPin))) {
      alert('PIN mới phải gồm đúng 4 chữ số.');
      return;
    }
    const ok = await window.api.settings.verifyPin(oldPin);
    if (ok) {
      await window.api.settings.changePin(oldPin, newPin);
      setHasPin(true);
      alert('Đã đổi mã PIN.');
      return;
    }
    alert('Mã PIN cũ không đúng.');
  };

  const handleAddType = async (name) => {
    const r = await window.api.types?.create?.(name);
    if (!r?.ok) alert(r?.message || 'Thêm không thành công');
    else {
      const newTypes = [...types];
      newTypes.push({ id: r.id, name, fridgeCount: 0 });
      setTypes(newTypes);
    }
  };

  const handleDeleteType = async (id) => {
    const r = await window.api.types?.delete?.(id);
    if (!r?.ok) alert(r?.message || 'Xóa không thành công');
    else {
      const newTypes = types.filter((t) => t.id !== id);
      setTypes(newTypes);
    }
  };

  if (loading) {
    return null;
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl p-6 overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-slate-900">Cài đặt</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-700">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="space-y-8">
          {/* Section 1: Loại tủ */}
          <section>
            <h3 className="flex items-center gap-2 text-lg font-semibold text-slate-700 mb-4">
              <Shield className="w-5 h-5" /> Quản lý loại tủ
            </h3>
            {types.length === 0 ? (
              <p className="text-sm text-slate-500 mb-3">Chưa có loại tủ nào.</p>
            ) : (
              <ul className="space-y-2">
                {types.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between p-2 bg-slate-50 rounded"
                  >
                    <span>{t.name}</span>
                    <button
                      onClick={() => handleDeleteType(t.id)}
                      disabled={t.fridgeCount > 0}
                      className="p-1 text-red-600 hover:bg-red-50 rounded opacity-50 cursor-not-allowed"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 flex gap-2">
              <input
                type="text"
                placeholder="Thêm loại tủ mới (VD: Tủ đứng, Tủ nằm)"
                className="flex-1 px-3 py-2 border border-slate-300 rounded text-sm"
              />
              <button className="px-4 py-2 bg-blue-600 text-white rounded text-sm hover:bg-blue-700">
                Thêm
              </button>
            </div>
          </section>

          {/* Section 2: Khóa PIN */}
          <section>
            <h3 className="flex items-center gap-2 text-lg font-semibold text-slate-700 mb-4">
              <Lock className="w-5 h-5" /> Khóa bảo vệ (PIN)
            </h3>

            <div className="mb-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lockEnabled}
                  onChange={(e) => handleToggleLock(e.target.checked)}
                  className="w-5 h-5 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <span className="text-sm font-medium text-slate-700">
                  Bật khóa trình nhanh (ảnh hưởng Sửa & Xóa tủ lạnh / điểm trường)
                </span>
              </label>
            </div>

            {lockEnabled ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between p-3 bg-yellow-50 border border-yellow-200 rounded">
                  <span className="text-sm text-yellow-800">
                    Mã PIN hiện hành: {hasPin ? '•••• (Đã đặt)' : 'Chưa đặt'}
                  </span>
                </div>

                {!hasPin ? (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Đặt PIN 4 số (mặc định)
                    </label>
                    <input
                      type="password"
                      placeholder="••••"
                      className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
                      maxLength={4}
                    />
                    <button className="mt-2 px-4 py-2 bg-green-600 text-white rounded text-sm hover:bg-green-700">
                      Lưu PIN mới
                    </button>
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Đổi mã PIN
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        placeholder="PIN cũ ••••"
                        className="flex-1 px-3 py-2 border border-slate-300 rounded text-sm"
                        maxLength={4}
                      />
                      <input
                        type="password"
                        placeholder="PIN mới ••••"
                        className="flex-1 px-3 py-2 border border-slate-300 rounded text-sm"
                        maxLength={4}
                      />
                      <button className="px-4 py-2 bg-blue-600 text-white rounded text-sm hover:bg-blue-700">
                        Đổi
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-500">Khóa đang tắt. Bạn có thể sửa/xóa tủ lạnh và điểm trường bất cứ lúc nào.</p>
            )}
          </section>

          {/* Section 3: Excel import/export (placeholder) */}
          <section>
            <h3 className="flex items-center gap-2 text-lg font-semibold text-slate-700 mb-4">
              <File className="w-5 h-5" /> Nhập / Xuất Excel
            </h3>
            <p className="text-sm text-slate-500">
              Xuất danh sách tủ lạnh & lịch sử luân chuyển, hoặc nhập hàng loạt từ file Excel mẫu.
              <br />
              <span className="opacity-60">Sẽ có trong Giai đoạn 5.</span>
            </p>
          </section>

          {/* Section 4: Backup (placeholder) */}
          <section>
            <h3 className="flex items-center gap-2 text-lg font-semibold text-slate-700 mb-4">
              <Database className="w-5 h-5" /> Sao lưu & Khôi phục
            </h3>
            <p className="text-sm text-slate-500">
              Sao lưu toàn bộ database (data.db) và thư mục ảnh (uploads/) vào file .zip thay thế,
              hoặc chọn file .zip để khôi phục lại các dữ liệu.
              <br />
              <span className="opacity-60">Sẽ có trong Giai đoạn 5.</span>
            </p>
          </section>
        </div>

        <div className="mt-8 border-t pt-4 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-slate-800 text-white rounded hover:bg-slate-900"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

function Trash2({ className }) {
  return <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>;
}