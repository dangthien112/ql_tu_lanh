import { useState, useEffect, useRef } from 'react';
import { X, Lock, Pencil, Trash2, Plus, ChevronRight, Download, Upload, FileSpreadsheet, Database, RotateCcw, AlertCircle } from 'lucide-react';

// Unlock icon tùy chỉnh (vì lucide-react không có Unlock)
const Unlock = (props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <rect x="3" y="11" width="18" height="6" rx="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

// Helper: chuyển base64 thành ArrayBuffer (không dùng Buffer)
const base64ToArrayBuffer = (base64) => {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
};

export default function SettingsModal({ onClose, lockEnabled, onToggleLock }) {
  const [tab, setTab] = useState('types');
  const apiRef = useRef(null);

  // Dữ liệu
  const [types, setTypes] = useState([]);
  const [newTypeName, setNewTypeName] = useState('');
  const [editingType, setEditingType] = useState(null);
  const [editTypeName, setEditTypeName] = useState('');
  const [lock, setLock] = useState({ enabled: false });
  const [msg, setMsg] = useState({ text: '', type: '' });

  // Tải danh sách loại tủ
  const loadTypes = async () => {
    if (!apiRef.current) return;
    try {
      const data = await apiRef.current.types.list();
      setTypes(data || []);
    } catch (e) {
      console.error('Lỗi tải loại tủ:', e);
      setTypes([]);
    }
  };

  // Tải dữ liệu ban đầu
  const loadAll = async () => {
    if (!window.api) return;
    try {
      await loadTypes();
    } catch (e) {
      console.error('Lỗi tải dữ liệu:', e);
    }
  };

  useEffect(() => {
    if (!window.api) return;
    const checkReady = setInterval(() => {
      if (window.api) {
        clearInterval(checkReady);
        apiRef.current = window.api;
        loadAll();
      }
    }, 200);
    setTimeout(() => clearInterval(checkReady), 10000);
    return () => clearInterval(checkReady);
  }, []);

  const handleCreateType = async () => {
    if (!apiRef.current || !newTypeName.trim()) return;
    try {
      const result = await apiRef.current.types.create(newTypeName.trim());
      if (result?.ok || result?.id) {
        // Tải lại danh sách hoặc thêm mới vào state
        loadTypes();
      } else {
        setMsg({ text: 'Lỗi tạo loại tủ: ' + (result?.message || 'Không rõ'), type: 'error' });
      }
      setNewTypeName('');
    } catch (e) {
      setMsg({ text: 'Lỗi: ' + e.message, type: 'error' });
    }
  };

  const handleEditType = async () => {
    if (!apiRef.current || !editTypeName.trim() || !editingType) return;
    try {
      const result = await apiRef.current.types.update(editingType.id, editTypeName.trim());
      if (result?.ok) {
        loadTypes(); // Tải lại danh sách
      } else {
        setMsg({ text: 'Lỗi cập nhật: ' + (result?.message || ''), type: 'error' });
      }
      setEditingType(null);
      setEditTypeName('');
    } catch (e) {
      setMsg({ text: 'Lỗi: ' + e.message, type: 'error' });
    }
  };

  const handleDeleteType = async (id) => {
    if (!apiRef.current) return;
    try {
      const result = await apiRef.current.types.delete(id);
      if (result?.ok) {
        loadTypes(); // Tải lại danh sách
      } else {
        setMsg({ text: 'Lỗi xóa: ' + (result?.message || ''), type: 'error' });
      }
    } catch (e) {
      setMsg({ text: 'Lỗi: ' + e.message, type: 'error' });
    }
  };

  const startEdit = (type) => {
    setEditingType(type);
    setEditTypeName(type.name);
  };

  const cancelEdit = () => {
    setEditingType(null);
    setEditTypeName('');
  };

  const handleToggleLock = async () => {
    if (!apiRef.current) return;
    try {
      const newEnabled = !lockEnabled;
      await apiRef.current.settings.setLockEnabled(newEnabled);
      onToggleLock?.(newEnabled);
    } catch (e) {
      setMsg({ text: 'Lỗi: ' + e.message, type: 'error' });
    }
  };

  // Refs cho input file khi import Excel
  const importSchoolFile = useRef(null);
  const importFridgeFile = useRef(null);
  const restoreFile = useRef(null);

  // Xử lý import trường từ Excel
  const handleImportSchools = async (base64Data) => {
    if (!apiRef.current) return { ok: false, message: 'API không sẵn sàng' };
    try {
      const result = await apiRef.current.excel.importSchools(base64Data);
      return result;
    } catch (e) {
      return { ok: false, message: 'Lỗi: ' + e.message };
    }
  };

  // Xử lý import tủ từ Excel
  const handleImportFridges = async (base64Data) => {
    if (!apiRef.current) return { ok: false, message: 'API không sẵn sàng' };
    try {
      const result = await apiRef.current.excel.importFridges(base64Data);
      return result;
    } catch (e) {
      return { ok: false, message: 'Lỗi: ' + e.message };
    }
  };

  // Export Excel danh sách tủ
  const exportFridgesToExcel = async () => {
    if (!apiRef.current) return { ok: false, message: 'API không sẵn sàng' };
    try {
      const result = await apiRef.current.excel.exportFridges();
      return result;
    } catch (e) {
      return { ok: false, message: 'Lỗi: ' + e.message };
    }
  };

  // Export Excel danh sách điểm trường
  const exportSchoolsToExcel = async () => {
    if (!apiRef.current) return { ok: false, message: 'API không sẵn sàng' };
    try {
      const result = await apiRef.current.excel.exportSchools();
      return result;
    } catch (e) {
      return { ok: false, message: 'Lỗi: ' + e.message };
    }
  };

  // Export lịch sử luân chuyển
  const exportHistoryToExcel = async () => {
    if (!apiRef.current) return { ok: false, message: 'API không sẵn sàng' };
    try {
      const result = await apiRef.current.excel.exportHistory();
      return result;
    } catch (e) {
      return { ok: false, message: 'Lỗi: ' + e.message };
    }
  };

  // Tạo backup
  const createBackup = async () => {
    if (!apiRef.current) return { ok: false, message: 'API không sẵn sàng' };
    try {
      const result = await apiRef.current.backup.create();
      return result;
    } catch (e) {
      return { ok: false, message: 'Lỗi: ' + e.message };
    }
  };

  // Khôi phục từ file zip
  const restoreFromZip = async (zipData) => {
    if (!apiRef.current) return { ok: false, message: 'API không sẵn sàng' };
    try {
      const result = await apiRef.current.backup.restore(zipData);
      return result;
    } catch (e) {
      return { ok: false, message: 'Lỗi: ' + e.message };
    }
  };

  // Download file từ base64 (không dùng Buffer)
  const downloadFromBase64 = (base64Data, fileName, mimeType) => {
    const arrayBuffer = base64ToArrayBuffer(base64Data);
    const blob = new Blob([arrayBuffer], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Download file từ ArrayBuffer
  const downloadFromBuffer = (buffer, fileName, mimeType) => {
    const blob = new Blob([buffer], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Tải về file mẫu
  const downloadSample = (content, fileName, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSchoolsFile = async (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      // readAsDataURL trả về data:...;base64,DEADBEEF -> tách phần base64
      const dataUrl = reader.result;
      const base64Match = dataUrl.match(/^data:application\/[a-z.+-]+;base64,([A-Za-z0-9+/]*=*)(?:;[^,]*)?$/);
      const base64 = base64Match ? base64Match[1] : '';
      if (!base64) {
        setMsg({ text: 'Lỗi đọc file Excel', type: 'error' });
        return;
      }
      const result = await handleImportSchools(base64);
      if (result?.ok) {
        setMsg({ text: `Đã nhập ${result.count} trường${result.skipped ? `, bỏ qua ${result.skipped} dòng trùng` : ''}`, type: 'success' });
        // Tải lại danh sách trường ở tab FridgeTab
        window.api?.fridges?.refresh?.();
      } else {
        setMsg({ text: result?.message || 'Lỗi', type: 'error' });
      }
      reader.onload = null;
      importSchoolFile.current.value = '';
    };
    reader.readAsDataURL(file);
  };

  const handleImportFridgesFile = async (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      // readAsDataURL trả về data:...;base64,DEADBEEF -> tách phần base64
      const dataUrl = reader.result;
      const base64Match = dataUrl.match(/^data:application\/[a-z.+-]+;base64,([A-Za-z0-9+/]*=*)(?:;[^,]*)?$/);
      const base64 = base64Match ? base64Match[1] : '';
      if (!base64) {
        setMsg({ text: 'Lỗi đọc file Excel', type: 'error' });
        return;
      }
      const result = await handleImportFridges(base64);
      if (result?.ok) {
        setMsg({ text: `Đã nhập ${result.count} tủ${result.skipped ? `, bỏ qua ${result.skipped} dòng trùng` : ''}`, type: 'success' });
        // Tải lại dữ liệu tủ
        window.api?.fridges?.refresh?.();
      } else {
        setMsg({ text: result?.message || 'Lỗi', type: 'error' });
      }
      reader.onload = null;
      importFridgeFile.current.value = '';
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <h3 className="text-lg font-semibold text-slate-800">Cài đặt</h3>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full">
            <X className="w-5 h-5 text-slate-600" />
          </button>
        </div>

        {/* Tab navigation */}
        <div className="flex space-x-1 bg-slate-100 p-1 rounded-lg mx-4 -mt-3 z-10 relative">
          <button
            onClick={() => setTab('types')}
            className={`flex-1 px-3 py-2 text-sm font-medium rounded transition-colors ${
              tab === 'types' ? 'bg-white text-slate-800 shadow' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 inline mr-1" /> Loại tủ
          </button>
          <button
            onClick={() => setTab('excel')}
            className={`flex-1 px-3 py-2 text-sm font-medium rounded transition-colors ${
              tab === 'excel' ? 'bg-white text-slate-800 shadow' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 inline mr-1" /> Excel
          </button>
          <button
            onClick={() => setTab('backup')}
            className={`flex-1 px-3 py-2 text-sm font-medium rounded transition-colors ${
              tab === 'backup' ? 'bg-white text-slate-800 shadow' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Database className="w-4 h-4 inline mr-1" /> Backup
          </button>
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-y-auto p-4">
          {/* Message */}
          {msg.text && (
            <div className={`mb-4 px-4 py-3 rounded-lg text-sm ${
              msg.type === 'error' ? 'bg-red-50 border border-red-200 text-red-700' : 'bg-green-50 border border-green-200 text-green-700'
            }`}>{msg.text}</div>
          )}

          {/* ---------- Tab: Quản lý loại tủ ---------- */}
          {tab === 'types' && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-medium text-slate-600 mb-2">Danh sách loại tủ</h4>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Tên loại</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Số tủ</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Hành động</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-slate-200">
                      {types.map((type) => (
                        <tr key={type.id}>
                          {editingType?.id === type.id ? (
                            <td colSpan={3} className="px-4 py-2">
                              <input
                                value={editTypeName}
                                onChange={(e) => setEditTypeName(e.target.value)}
                                className="border border-slate-300 rounded px-2 py-1 text-sm w-full mb-2"
                                onKeyDown={(e) => e.key === 'Enter' && handleEditType()}
                              />
                              <div className="flex gap-2">
                                <button
                                  onClick={handleEditType}
                                  className="px-3 py-1 bg-green-600 text-white rounded text-sm"
                                >
                                  Lưu
                                </button>
                                <button
                                  onClick={cancelEdit}
                                  className="px-3 py-1 bg-slate-500 text-white rounded text-sm"
                                >
                                  Hủy
                                </button>
                              </div>
                            </td>
                          ) : (
                            <>
                              <td className="px-4 py-2 text-sm">{type.name}</td>
                              <td className="px-4 py-2 text-sm text-slate-600">{type.fridgeCount || 0}</td>
                              <td className="px-4 py-2 text-sm">
                                <button
                                  onClick={() => startEdit(type)}
                                  className="p-1 text-blue-600 hover:bg-blue-100 rounded"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteType(type.id)}
                                  className="p-1 text-red-600 hover:bg-red-100 rounded ml-2"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Thêm loại tủ mới */}
              <div className="border border-slate-200 rounded-lg p-4">
                <h5 className="text-sm font-medium text-slate-600 mb-2">Thêm loại tủ mới</h5>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTypeName}
                    onChange={(e) => setNewTypeName(e.target.value)}
                    placeholder="Tên loại tủ mới"
                    className="flex-1 border border-slate-300 rounded px-3 py-2 text-sm"
                    onKeyDown={(e) => e.key === 'Enter' && handleCreateType()}
                  />
                  <button
                    onClick={handleCreateType}
                    disabled={!newTypeName.trim()}
                    className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 text-sm"
                  >
                    Thêm
                  </button>
                </div>
              </div>

              {/* Toggle lock */}
              <div className="border border-slate-200 rounded-lg p-4">
                <h5 className="text-sm font-medium text-slate-600 mb-3">Khóa nhập liệu</h5>
                <label className="flex items-center justify-between">
                  <span className="text-sm text-slate-600">Bật chế độ khóa (ngăn thay đổi số serial/mã QR)</span>
                  <button
                    onClick={handleToggleLock}
                    className={`relative inline-flex items-center px-3 py-1 rounded-full text-sm font-medium transition-colors ${
                      lockEnabled
                        ? 'bg-green-100 text-green-800'
                        : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    <span
                      className={`absolute left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${
                        lockEnabled ? 'translate-x-5' : ''
                      }`}
                    />
                    <span className="ml-6">{lockEnabled ? 'Bật' : 'Tắt'}</span>
                  </button>
                </label>
              </div>
            </div>
          )}

          {/* ---------- Tab: Excel ---------- */}
          {tab === 'excel' && (
            <div className="p-6 bg-slate-50 rounded-lg">
              <h3 className="text-sm font-semibold text-slate-600 mb-4">Nhập / Xuất Excel</h3>

              <div className="grid grid-cols-3 gap-3 mb-4">
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Xuất danh sách tủ</label>
                  <button
                    onClick={async () => {
                      const result = await exportFridgesToExcel();
                      if (result?.ok && result.data) {
                        downloadFromBase64(result.data, 'danh_sach_tu.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                        setMsg({ text: 'Xuất Excel thành công', type: 'success' });
                      } else {
                        alert(result?.message || 'Lỗi xuất Excel');
                      }
                    }}
                    className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
                  >
                    <Download className="w-4 h-4 mr-2 inline" /> Xuất Excel tủ
                  </button>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Xuất danh sách trường</label>
                  <button
                    onClick={async () => {
                      const result = await exportSchoolsToExcel();
                      if (result?.ok && result.data) {
                        downloadFromBase64(result.data, 'danh_sach_truong.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                        setMsg({ text: 'Xuất Excel thành công', type: 'success' });
                      } else {
                        alert(result?.message || 'Lỗi xuất Excel');
                      }
                    }}
                    className="w-full px-4 py-2 bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 text-sm font-medium"
                  >
                    <Download className="w-4 h-4 mr-2 inline" /> Xuất Excel trường
                  </button>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Xuất lịch sử luân chuyển</label>
                  <button
                    onClick={async () => {
                      const result = await exportHistoryToExcel();
                      if (result?.ok && result.data) {
                        downloadFromBase64(result.data, 'lich_su_luan_chuyen.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                        setMsg({ text: 'Xuất Excel thành công', type: 'success' });
                      } else {
                        alert(result?.message || 'Lỗi xuất Excel');
                      }
                    }}
                    className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-medium"
                  >
                    <Download className="w-4 h-4 mr-2 inline" /> Xuất lịch sử
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Nhập danh sách trường</label>
                  <div className="flex gap-2">
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      ref={importSchoolFile}
                    />
                    <button
                      onClick={() => {
                        const sampleContent = 'Tên trường,Vị trí,Link Google Maps\nTrường A,Phòng 101,https://maps.google.com\nTrường B,Phòng 202,https://maps.google.com';
                        downloadSample(sampleContent, 'mau_truong.csv', 'text/csv');
                      }}
                      className="px-2 py-2 bg-purple-50 border border-purple-200 rounded-lg text-xs text-purple-600 hover:bg-purple-100 cursor-pointer"
                      title="Tải file mẫu"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    onClick={() => handleImportSchoolsFile(importSchoolFile.current?.files?.[0])}
                    className="mt-2 w-full px-3 py-2 bg-green-50 border border-green-200 rounded-lg text-xs text-green-600 hover:bg-green-100 cursor-pointer"
                  >
                    <Upload className="w-4 h-4 mr-1 inline" /> Chọn file
                  </button>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Nhập danh sách tủ</label>
                  <div className="flex gap-2">
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      ref={importFridgeFile}
                    />
                    <button
                      onClick={() => {
                        const sampleContent = 'Mã QR,Loại tủ,Điểm trường,Ngày cấp,Ghi chú\nQR001,Nhỏ,A,2024-01-15,\nQR002,Vừa,B,2024-02-20,';
                        downloadSample(sampleContent, 'mau_tu.csv', 'text/csv');
                      }}
                      className="px-2 py-2 bg-purple-50 border border-purple-200 rounded-lg text-xs text-purple-600 hover:bg-purple-100 cursor-pointer"
                      title="Tải file mẫu"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    onClick={() => handleImportFridgesFile(importFridgeFile.current?.files?.[0])}
                    className="mt-2 w-full px-3 py-2 bg-orange-50 border border-orange-200 rounded-lg text-xs text-orange-600 hover:bg-orange-100 cursor-pointer"
                  >
                    <Upload className="w-4 h-4 mr-1 inline" /> Chọn file
                  </button>
                </div>
              </div>

              {/* Nút xóa các trường không có tủ */}
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <button
                    onClick={async () => {
                      if (!window.api?.schools?.deleteEmpty) return alert("API không sẵn sàng");
                      const result = await window.api.schools.deleteEmpty();
                      if (result?.ok) {
                        alert(result.message || "Đã xóa xong");
                        window.api?.schools?.refresh?.();
                      } else {
                        alert(result?.message || "Lỗi");
                      }
                    }}
                    className="w-full px-3 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm font-medium"
                  >
                    <Trash2 className="w-4 h-4 mr-2 inline" /> Xóa các trường 0 tủ
                  </button>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Hoặc chọn file để nhập</label>
                  <div className="flex gap-2">
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                <AlertCircle className="w-4 h-4 inline mr-1" />
                Cột 1=Tên trường, Cột 2=Vị trí, Cột 3=Link Google Maps cho trường<br/>
                Cột 1=Mã QR, Cột 2=Loại tủ, Cột 3=Trường, Cột 4=Ngày cấp, Cột 5=Ghi chú cho tủ
              </p>
            </div>
          )}

          {/* ---------- Tab: Backup ---------- */}
          {tab === 'backup' && (
            <div className="p-6 bg-slate-50 rounded-lg">
              <h3 className="text-sm font-semibold text-slate-600 mb-4">Sao lưu & Khôi phục 1-Click</h3>

              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Tạo bản sao lưu</label>
                  <button
                    onClick={async () => {
                      const result = await createBackup();
                      if (result?.ok && result.data) {
                        downloadFromBase64(result.data, 'backup_tu_lanh.zip', 'application/zip');
                        setMsg({ text: 'Đã tạo file backup thành công', type: 'success' });
                      } else {
                        alert(result?.message || 'Lỗi tạo backup');
                      }
                    }}
                    className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
                  >
                    <Upload className="w-4 h-4 mr-2 inline" /> Tạo bản sao lưu
                  </button>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Khôi phục từ file</label>
                  <input
                    type="file"
                    accept=".zip"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    ref={restoreFile}
                  />
                  <button
                    onClick={async () => {
                      if (!restoreFile?.current?.files?.[0]) return;
                      const file = restoreFile.current.files[0];
                      const reader = new FileReader();
                      reader.onload = async (e) => {
                        // readAsDataURL trả về data:...;base64,DEADBEEF -> tách phần base64
                        const dataUrl = reader.result;
                        const base64Match = dataUrl.match(/^data:application\/[a-z.+-]+;base64,([A-Za-z0-9+/]*=*)(?:;[^,]*)?$/);
                        const base64 = base64Match ? base64Match[1] : '';
                        if (!base64) {
                          alert('Lỗi đọc file backup');
                          return;
                        }
                        // Xác nhận trước khi khôi phục
                        if (!window.confirm('Khôi phục sẽ xóa toàn bộ dữ liệu hiện có và thay bằng file sao lưu. Tiếp tục?')) {
                          return;
                        }
                        const result = await restoreFromZip(base64);
                        if (result?.ok) {
                          setMsg({ text: 'Khôi phục dữ liệu thành công!', type: 'success' });
                          window.location.reload();
                        } else {
                          alert(result?.message || 'Lỗi khôi phục');
                        }
                        reader.onload = null;
                        restoreFile.current.value = '';
                      };
                      reader.readAsDataURL(file);
                    }}
                    className="mt-2 w-full px-3 py-2 bg-green-50 border border-green-200 rounded-lg text-xs text-green-600 hover:bg-green-100 cursor-pointer"
                  >
                    <Upload className="w-4 h-4 mr-1 inline" /> Chọn file .zip
                  </button>
                </div>
              </div>

              {/* Nút xóa các trường không có tủ */}
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <button
                    onClick={async () => {
                      if (!window.api?.schools?.deleteEmpty) return alert("API không sẵn sàng");
                      const result = await window.api.schools.deleteEmpty();
                      if (result?.ok) {
                        alert(result.message || "Đã xóa xong");
                        window.api?.schools?.refresh?.();
                      } else {
                        alert(result?.message || "Lỗi");
                      }
                    }}
                    className="w-full px-3 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm font-medium"
                  >
                    <Trash2 className="w-4 h-4 mr-2 inline" /> Xóa các trường 0 tủ
                  </button>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Hoặc chọn file để nhập</label>
                  <div className="flex gap-2">
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                File backup sẽ chứa: data.db + thư mục uploads/<br/>
                <AlertCircle className="w-4 h-4 inline mr-1" /> Lưu ý: Thao tác khôi phục sẽ xóa toàn bộ dữ liệu hiện có
              </p>
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end p-4 border-t">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 text-slate-700 rounded hover:bg-slate-200 text-sm"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}