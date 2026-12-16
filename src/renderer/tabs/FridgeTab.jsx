import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Plus,
  Edit,
  Trash2,
  Image,
  QrCode,
  Loader2,
  X,
  Search,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  CheckCircle,
  Lock,
  RefreshCw,
  Shuffle,
  History,
} from 'lucide-react';
import Modal from '../components/Modal';

const PAGE_SIZE = 30;

export default function FridgeTab({ lockEnabled: lockEnabledProp = false, onToggleLock, activeTab }) {
  if (activeTab !== 'fridge') return null;

  const [fridges, setFridges] = useState([]);
  const [schools, setSchools] = useState([]);
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formSchoolId, setFormSchoolId] = useState('');
  const [formQrCode, setFormQrCode] = useState('');
  const [formTypeId, setFormTypeId] = useState('');
  const [formDeliveryDate, setFormDeliveryDate] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formQrImageBase64, setFormQrImageBase64] = useState(null);
  const [formQrImagePreview, setFormQrImagePreview] = useState('');
  const [formFridgeImageBase64, setFormFridgeImageBase64] = useState(null);
  const [formFridgeImagePreview, setFormFridgeImagePreview] = useState('');
  const [qrReadResult, setQrReadResult] = useState(null);
  const [qrReading, setQrReading] = useState(false);
  const [qrUploadError, setQrUploadError] = useState('');
  const [fridgeUploadPending, setFridgeUploadPending] = useState(false);
  const [fridgeUploadError, setFridgeUploadError] = useState('');

  // Image lightbox
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [imageModalSrc, setImageModalSrc] = useState('');

  // Object URLs cho preview ảnh (tránh lỗi 431 Request Header Too Large)
  const [qrImageObjectUrl, setQrImageObjectUrl] = useState('');
  const [fridgeImageObjectUrl, setFridgeImageObjectUrl] = useState('');

  // Rotation modal state
  const [rotationModalOpen, setRotationModalOpen] = useState(false);
  const [rotatingFridge, setRotatingFridge] = useState(null);
  const [rotTargetSchoolId, setRotTargetSchoolId] = useState('');
  const [rotDate, setRotDate] = useState('');
  const [rotReason, setRotReason] = useState('');
  const [rotLoading, setRotLoading] = useState(false);
  const [rotError, setRotError] = useState('');

  // History modal state
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyList, setHistoryList] = useState([]);
  const [historyFridgeId, setHistoryFridgeId] = useState('');

  const [search, setSearch] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [rotationFilter, setRotationFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Lock state: dùng prop từ App nếu có, ngược lại tự load từ API
  const lockEnabled = lockEnabledProp !== undefined ? lockEnabledProp : false;

  const apiRef = useRef(null);

  // Refs cho file input Ảnh QR và Ảnh tủ
  const qrInputRef = useRef(null);
  const fridgeInputRef = useRef(null);

  // --- Load schools & types on mount ---
  const [apiReady, setApiReady] = useState(false);

  useEffect(() => {
    if (!window.api) return;
    const checkReady = setInterval(() => {
      if (window.api) {
        clearInterval(checkReady);
        apiRef.current = window.api;
        setApiReady(true);
        // Load lock (chỉ dùng nếu chưa có prop)
        if (lockEnabledProp === undefined) {
          window.api.settings.getLock().then((l) => setLockEnabled(l?.enabled ?? false)).catch(() => setLockEnabled(false));
        }
        // Load types
        window.api.types.list().then((t) => setTypes(t || [])).catch(() => setTypes([]));
        // Load schools
        window.api.schools.list({ search: '', countFilter: 'all', typeFilter: 'all' }).then(
          (s) => setSchools(s || [])
        ).catch(() => setSchools([]));
        setLoading(false);
      }
    }, 200);
    setTimeout(() => clearInterval(checkReady), 10000);
    return () => clearInterval(checkReady);
  }, [lockEnabledProp]);

  // --- Load fridges with filter and pagination ---
  const loadFridges = useCallback(async () => {
    if (!apiRef.current) return;
    setLoading(true);
    try {
      const data = await apiRef.current.fridges.list({
        search,
        schoolId: schoolFilter || '',
        typeId: typeFilter || '',
        rotation: rotationFilter,
        page,
        pageSize: PAGE_SIZE,
      });
      setFridges(data.items || []);
      setTotalPages(data.pages || 1);
    } catch (e) {
      setError('Lỗi khi tải danh sách tủ: ' + (e?.message || e));
      setFridges([]);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [search, schoolFilter, typeFilter, rotationFilter, page]);

  // --- Load fridges khi API sẵn sàng ---
  useEffect(() => {
    if (apiReady) {
      loadFridges();
    }
  }, [apiReady, loadFridges]);

  // --- Helper: format date ---
  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('vi-VN') : '-');

  // --- Convert file to base64 ---
  const fileToBase64 = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  // --- Drag & Drop handlers ---
  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.add('bg-blue-50', 'border-blue-400');
  };
  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.remove('bg-blue-50', 'border-blue-400');
  };
  const handleDrop = (e, which) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.remove('bg-blue-50', 'border-blue-400');
    const file = e.dataTransfer.files[0];
    if (file) handleImageFile(file, which);
  };

  // --- Paste handler (Ctrl+V) ---
  useEffect(() => {
    const handlePaste = async (e) => {
      if (!showForm) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (!formQrImageBase64) {
            await handleImageFile(file, 'qr');
          } else if (!formFridgeImageBase64) {
            await handleImageFile(file, 'fridge');
          }
          break;
        }
      }
    };
    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [showForm, formQrImageBase64, formFridgeImageBase64]);

  // --- Read QR from image ---
  const readQrFromImage = async (base64) => {
    if (!apiRef.current) return;
    console.log('[FRIDGETAB] readQrFromImage called, base64 length:', base64?.length || 0);
    setQrReading(true);
    try {
      const result = await apiRef.current.fridges.readQrFromImage(base64);
      if (result?.ok) {
        console.log('[FRIDGETAB] QR read success, code:', result.code);
        setQrReadResult({ code: result.code, isDuplicate: result.isDuplicate });
        if (result.code && !result.isDuplicate) {
          setFormQrCode(result.code);
        }
      } else {
        console.warn('[FRIDGETAB] QR not found in image:', result?.message || 'no code');
        setQrReadResult({ code: null, isDuplicate: false, notFound: true });
      }
    } catch (e) {
      console.error('[FRIDGETAB] QR read error:', e);
      setQrReadResult({ code: null, isDuplicate: false, notFound: true });
    } finally {
      setQrReading(false);
    }
  };

  // --- Handle image file input ---
  const handleImageFile = async (file, which) => {
    if (!file) return;
    
    try {
      const base64 = await fileToBase64(file);
      
      // Tạo Object URL để hiển thị preview (tránh lỗi 431 Request Header Too Large)
      const objectUrl = URL.createObjectURL(file);
      
      if (which === 'qr') {
        // For QR code image, read the QR code
        setFormQrImageBase64(base64);
        setQrImageObjectUrl(objectUrl);
        
        setQrReading(true);
        try {
          console.log('[FRIDGETAB.handleImageFile] Sending QR image to main, size:', base64.length);
          const result = await apiRef.current.fridges.readQrFromImage(base64);
          if (result?.ok && result.code) {
            // Thành công đọc QR
            console.log('[FRIDGETAB.handleImageFile] QR decoded:', result.code);
            setFormQrCode(result.code);
            setQrReadResult({ code: result.code, isDuplicate: result.isDuplicate });
          } else if (result?.ok) {
            // Không đọc được mã
            console.warn('[FRIDGETAB.handleImageFile] QR not found in image');
            setQrReadResult({ code: null, isDuplicate: false, notFound: true });
          }
        } catch (e) {
          console.error('[FRIDGETAB.handleImageFile] QR read error:', e);
          setQrReadResult({ code: null, isDuplicate: false, notFound: true });
        } finally {
          setQrReading(false);
        }
      } else if (which === 'fridge') {
        // For fridge image, just set the base64 state
        setFormFridgeImageBase64(base64);
        setFridgeImageObjectUrl(objectUrl);
      }
    } catch (error) {
      console.error('Error handling image file:', error);
      alert('Không thể xử lý ảnh. Vui lòng thử lại.');
    }
  };

  // --- Check QR duplicate on input change ---
  const checkQrDuplicate = useCallback(async (qr) => {
    if (!apiRef.current || !qr.trim()) {
      setQrReadResult(null);
      return;
    }
    try {
      const isDup = await apiRef.current.fridges.checkQrDuplicate(qr.trim(), editingId || 0);
      if (isDup) {
        setQrReadResult({ code: qr.trim(), isDuplicate: true });
      } else {
        setQrReadResult({ code: qr.trim(), isDuplicate: false });
      }
    } catch (e) {
      console.error('Duplicate check error:', e);
    }
  }, [editingId]);

  // --- Open form ---
  const openForm = useCallback((id = null, fridge = null) => {
    setEditingId(id || null);
    if (fridge) {
      setFormSchoolId(fridge.school_id || '');
      setFormQrCode(fridge.qr_code || '');
      setFormTypeId(fridge.fridge_type_id || '');
      setFormDeliveryDate(fridge.delivery_date || '');
      setFormNotes(fridge.notes || '');
      setFormQrImageBase64(null);
      setFormQrImagePreview(fridge.qr_image_path ? `app-img://${encodeURIComponent(fridge.qr_image_path)}` : '');
      setFormFridgeImageBase64(null);
      setFormFridgeImagePreview(fridge.fridge_image_path ? `app-img://${encodeURIComponent(fridge.fridge_image_path)}` : '');
    } else {
      setFormSchoolId('');
      setFormQrCode('');
      setFormTypeId('');
      setFormDeliveryDate('');
      setFormNotes('');
      setFormQrImageBase64(null);
      setFormQrImagePreview('');
      setFormFridgeImageBase64(null);
      setFormFridgeImagePreview('');
    }
    setQrReadResult(null);
    setShowForm(true);
  }, []);

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    if (qrImageObjectUrl) {
      URL.revokeObjectURL(qrImageObjectUrl);
      setQrImageObjectUrl('');
    }
    if (fridgeImageObjectUrl) {
      URL.revokeObjectURL(fridgeImageObjectUrl);
      setFridgeImageObjectUrl('');
    }
  };

  // --- Handle submit ---
  const handleSubmit = async () => {
    if (!formQrCode.trim()) {
      alert('Vui lòng nhập mã QR.');
      return;
    }
    if (qrReadResult?.isDuplicate) {
      if (!window.confirm('Mã QR này đã tồn tại. Bạn có chắc muốn lưu?')) return;
    }

    const payload = {
      qr_code: formQrCode.trim(),
      fridge_type_id: formTypeId ? Number(formTypeId) : null,
      school_id: formSchoolId ? Number(formSchoolId) : null,
      delivery_date: formDeliveryDate || null,
      notes: formNotes.trim() || null,
      qr_image_base64: formQrImageBase64,
      fridge_image_base64: formFridgeImageBase64,
    };

    let result;
    if (editingId) {
      result = await apiRef.current.fridges.update(editingId, payload);
    } else {
      result = await apiRef.current.fridges.create(payload);
    }
    if (result?.ok) {
      closeForm();
      loadFridges();
    } else {
      alert(result?.message || 'Lỗi khi lưu tủ lạnh.');
    }
  };

  // --- Handle delete ---
  const handleDelete = async (id) => {
    if (lockEnabled) {
      // Already disabled in UI, nhưng thêm bảo vệ ở đây
      return;
    }
    if (!window.confirm('Bạn có chắc chắn muốn xóa tủ lạnh này?')) return;
    const result = await apiRef.current.fridges.delete(id);
    if (result?.ok) loadFridges();
    else alert(result?.message || 'Không thể xóa.');
  };

  // --- Rotation (Luân chuyển) ---
  const openRotationForm = (fridge) => {
    setRotatingFridge(fridge);
    setRotTargetSchoolId('');
    setRotDate(new Date().toISOString().split('T')[0]);
    setRotReason('');
    setRotError('');
    setRotationModalOpen(true);
  };

  const closeRotationForm = () => {
    setRotationModalOpen(false);
    setRotatingFridge(null);
  };

  const handleRotation = async () => {
    if (!rotatingFridge) return;
    if (!rotTargetSchoolId) {
      setRotError('Vui lòng chọn trường đích.');
      return;
    }
    if (!rotDate) {
      setRotError('Vui lòng chọn ngày luân chuyển.');
      return;
    }
    if (rotTargetSchoolId === String(rotatingFridge.school_id || '')) {
      setRotError('Trường đích trùng với trường hiện tại.');
      return;
    }

    setRotLoading(true);
    setRotError('');

    const payload = {
      targetSchoolId: Number(rotTargetSchoolId),
      rotationDate: rotDate,
      reason: rotReason.trim() || null,
    };

    try {
      const result = await apiRef.current.fridges.transfer(rotatingFridge.id, payload);
      if (result?.ok) {
        closeRotationForm();
        loadFridges();
      } else {
        setRotError(result?.message || 'Lỗi khi luân chuyển tủ.');
      }
    } catch (e) {
      setRotError('Lỗi kết nối: ' + (e?.message || e));
    } finally {
      setRotLoading(false);
    }
  };

  // --- History (Lịch sử luân chuyển) ---
  const openHistory = async (fridge) => {
    setHistoryFridgeId(fridge.id);
    try {
      const data = await apiRef.current.fridges.history(fridge.id);
      setHistoryList(data || []);
    } catch {
      setHistoryList([]);
    }
    setHistoryModalOpen(true);
  };

  const closeHistory = () => {
    setHistoryModalOpen(false);
    setHistoryFridgeId('');
    setHistoryList([]);
  };

  // --- Open image lightbox ---
  const openImageLightbox = (imgPath) => {
    setImageModalSrc(`app-img://${encodeURIComponent(imgPath)}`);
    setImageModalOpen(true);
  };

  // --- Render table rows ---
  const renderFridges = useCallback(() => {
    if (fridges.length === 0) {
      return (
        <tr>
          <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
            <div className="flex flex-col items-center gap-2">
              <Image className="w-12 h-12 text-slate-300" />
              <span>Không có tủ lạnh nào phù hợp.</span>
            </div>
          </td>
        </tr>
      );
    }
    return (
      <>
        {fridges.map((f, idx) => (
          <tr
            key={f.id}
            className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'} hover:bg-slate-100 transition-colors`}
          >
            <td className="px-4 py-3 font-mono text-sm text-slate-800">{f.qr_code || '-'}</td>
            <td className="px-4 py-3 text-slate-700">{f.type_name || '(chưa phân loại)'}</td>
            <td className="px-4 py-3 text-slate-600 text-sm">{f.school_name || '-'}</td>
            <td className="px-4 py-3 text-slate-600">{fmtDate(f.delivery_date)}</td>
            <td className="px-4 py-3 text-slate-600 max-w-xs truncate">{f.notes || '-'}</td>
            <td className="px-4 py-3">
              <div className="flex items-center gap-2">
                {f.qr_image_path && (
                  <button
                    onClick={() => openImageLightbox(f.qr_image_path)}
                    className="p-1.5 rounded hover:bg-slate-200 text-blue-600 transition-colors"
                    title="Xem ảnh QR"
                  >
                    <img
                      src={`app-img://${encodeURIComponent(f.qr_image_path)}`}
                      alt="QR"
                      className="w-8 h-6 object-cover rounded border border-slate-200"
                    />
                  </button>
                )}
                {f.fridge_image_path && (
                  <button
                    onClick={() => openImageLightbox(f.fridge_image_path)}
                    className="p-1.5 rounded hover:bg-slate-200 text-green-600 transition-colors"
                    title="Xem ảnh tủ"
                  >
                    <img
                      src={`app-img://${encodeURIComponent(f.fridge_image_path)}`}
                      alt="Tủ"
                      className="w-8 h-6 object-cover rounded border border-slate-200"
                    />
                  </button>
                )}
              </div>
            </td>
            <td className="px-4 py-3 whitespace-nowrap">
              <div className="flex items-center justify-end gap-1">
                <button
                  onClick={() => openForm(f.id, f)}
                  disabled={lockEnabled}
                  className={`p-2 rounded-lg transition-colors ${
                    lockEnabled
                      ? 'text-slate-300 cursor-not-allowed opacity-50'
                      : 'text-amber-600 hover:bg-amber-50 hover:text-amber-700'
                  }`}
                  title={lockEnabled ? 'Đang khóa: không thể sửa' : 'Sửa'}
                >
                  <Edit className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleDelete(f.id)}
                  disabled={lockEnabled}
                  className={`p-2 rounded-lg transition-colors ${
                    lockEnabled
                      ? 'text-slate-300 cursor-not-allowed opacity-50'
                      : 'text-red-600 hover:bg-red-50 hover:text-red-700'
                  }`}
                  title={lockEnabled ? 'Đang khóa: không thể xóa' : 'Xóa'}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => openRotationForm(f)}
                  disabled={lockEnabled}
                  className={`p-2 rounded-lg transition-colors ${
                    lockEnabled
                      ? 'text-slate-300 cursor-not-allowed opacity-50'
                      : 'text-yellow-600 hover:bg-yellow-50 hover:text-yellow-700'
                  }`}
                  title={lockEnabled ? 'Đang khóa: không thể luân chuyển' : 'Luân chuyển tủ'}
                >
                  <Shuffle className="w-4 h-4" />
                </button>
                <button
                  onClick={() => openHistory(f)}
                  className="p-2 rounded-lg transition-colors"
                  title="Xem lịch sử luân chuyển"
                >
                  <History className="w-4 h-4" />
                </button>
              </div>
            </td>
          </tr>
        ))}
      </>
    );
  }, [fridges, lockEnabled, openForm, handleDelete, loadFridges]);

  // --- Filter bar ---
  const renderFilterBar = useCallback(() => (
    <div className="mb-4 flex flex-col sm:flex-row gap-3">
      <div className="flex-1 relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          placeholder="Tìm Mã QR hoặc Ghi chú..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
        />
      </div>
      <select
        value={schoolFilter}
        onChange={(e) => { setSchoolFilter(e.target.value); setPage(1); loadFridges(); }}
        className="px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm min-w-[180px]"
      >
        <option value="">Tất cả trường</option>
        {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <select
        value={typeFilter}
        onChange={(e) => { setTypeFilter(e.target.value); setPage(1); loadFridges(); }}
        className="px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm min-w-[150px]"
      >
        <option value="">Mọi loại</option>
        {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <select
        value={rotationFilter}
        onChange={(e) => { setRotationFilter(e.target.value); setPage(1); loadFridges(); }}
        className="px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm min-w-[180px]"
      >
        <option value="all">Tất cả</option>
        <option value="rotated">Đã luân chuyển</option>
        <option value="not-rotated">Chưa luân chuyển</option>
      </select>
    </div>
  ), [schools, types, loadFridges]);

  // --- Pagination ---
  const renderPagination = useCallback(() => {
    if (totalPages <= 1) return null;
    const pages = [];
    const maxShow = 5;
    let start = Math.max(1, page - Math.floor(maxShow / 2));
    let end = Math.min(totalPages, start + maxShow - 1);
    if (end - start + 1 < maxShow) start = Math.max(1, end - maxShow + 1);
    for (let i = start; i <= end; i++) pages.push(i);

    return (
      <nav className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setPage(p => Math.max(p - 1, 1))}
            disabled={page === 1}
            className="px-3 py-1.5 border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          {pages.map((p) => (
            <button
              key={p}
              onClick={() => setPage(p)}
              className={`px-3 py-1.5 rounded text-sm ${
                p === page
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-300 hover:bg-slate-100'
              }`}
            >
              {p}
            </button>
          ))}
          <button
            onClick={() => setPage(p => Math.min(p + 1, totalPages))}
            disabled={page === totalPages}
            className="px-3 py-1.5 border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm text-slate-500">
          Trang {page} / {totalPages} — {fridges.length} / {totalPages * PAGE_SIZE} tủ
        </p>
      </nav>
    );
  }, [page, totalPages, fridges.length]);

  // --- Image drop zone component ---
  const ImageDropZone = ({ label, icon, preview, base64, onFile, onClear, pending, error, qrResult, which }) => (
    <div className="border-2 border-dashed border-slate-300 rounded-xl p-4 transition-colors relative group">
      <input
        type="file"
        accept="image/*"
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        onChange={(e) => e.target.files[0] && onFile(e.target.files[0])}
        disabled={pending}
      />
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={(e) => handleDrop(e, which)}
        className="relative z-10"
      >
        {preview ? (
          <div className="relative aspect-video rounded-lg overflow-hidden bg-slate-100">
            <img
              src={preview}
              alt={label}
              className="w-full h-full object-cover"
            />
            <button
              onClick={onClear}
              className="absolute top-1 right-1 p-1 bg-black/50 text-white rounded-full hover:bg-black/70 transition-colors"
              title="Xóa ảnh"
            >
              <X className="w-3 h-3" />
            </button>
            {qrResult && (
              <div className="absolute bottom-1 left-1 right-1 px-2 py-1 text-xs rounded bg-white/90 backdrop-blur-sm">
                {qrResult.isDuplicate ? (
                  <span className="text-red-600 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Mã QR đã tồn tại!
                  </span>
                ) : qrResult.code ? (
                  <span className="text-green-600 flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" /> Đã đọc: {qrResult.code}
                  </span>
                ) : qrReading ? (
                  <span className="text-blue-600 flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" /> Đang đọc QR...
                  </span>
                ) : null}
              </div>
            )}
          </div>
        ) : (
          <div className="aspect-video flex flex-col items-center justify-center gap-2 text-slate-500 rounded-lg">
            <div className="p-3 bg-slate-100 rounded-full">{icon}</div>
            <span className="text-sm font-medium">{label}</span>
            <span className="text-xs text-slate-400">Kéo thả hoặc click để chọn file</span>
            <span className="text-xs text-slate-400">Ctrl+V để dán từ clipboard</span>
          </div>
        )}
      </div>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );

  // --- Render main ---
  return (
    <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center text-white">
            <QrCode className="w-6 h-6" strokeWidth={2} />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-800">Quản lý Tủ lạnh</h2>
            {lockEnabled && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 text-red-700 text-xs font-medium rounded-full mt-1">
                <Lock className="w-3 h-3" /> Đang khóa Sửa &amp; Xóa
              </span>
            )}
          </div>
        </div>
        <button
          onClick={() => openForm(null)}
          disabled={lockEnabled}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors w-full sm:w-auto ${
            lockEnabled
              ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
              : 'bg-blue-600 text-white hover:bg-blue-700'
          }`}
        >
          <Plus className="w-4 h-4" />
          Thêm tủ
        </button>
      </header>

      {/* Filter bar */}
      {renderFilterBar()}

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase w-40">Mã QR</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Loại tủ</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Điểm trường</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase w-36">Ngày cấp</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Ghi chú</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase w-40">Ảnh</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase w-28">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">{renderFridges()}</tbody>
        </table>
      </div>

      {/* Pagination */}
      {renderPagination()}

      {/* Form Modal */}
      {showForm && (
        <Modal
          title={editingId ? 'Sửa tủ lạnh' : 'Thêm tủ lạnh mới'}
          maxWidth="max-w-2xl"
          onClose={closeForm}
          footer={
            <>
              <button onClick={closeForm} className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 shrink-0">
                Hủy
              </button>
              <button
                onClick={handleSubmit}
                disabled={lockEnabled}
                className={`px-4 py-2 rounded-lg font-medium shrink-0 ${
                  lockEnabled
                    ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                    : 'bg-blue-600 text-white hover:bg-blue-700'
                }`}
              >
                {editingId ? 'Cập nhật' : 'Thêm mới'}
              </button>
            </>
          }
        >
          <div className="flex flex-col max-h-[90vh] w-full">
            {/* Fixed header - Lock warning */}
            <div className="shrink-0 pb-3 border-b border-slate-200">
              {lockEnabled && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>Chế độ khóa đang BẬT — không thể lưu thay đổi. Tắt khóa ở Cài đặt để tiếp tục.</span>
                </div>
              )}
            </div>

            {/* Scrollable body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4" style={{paddingTop: '1rem', paddingBottom: '1rem'}}>
              {/* Mã QR - Hàng đầu tiên */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Mã QR <span className="text-red-500">*</span></label>
                <div className="relative">
                  <input
                    type="text"
                    value={formQrCode}
                    onChange={(e) => { setFormQrCode(e.target.value); checkQrDuplicate(e.target.value); }}
                    placeholder="VD: QR-2024-001"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 pr-10"
                    disabled={lockEnabled}
                  />
                  {qrReadResult?.isDuplicate && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500" title="Mã QR đã tồn tại">
                      <AlertTriangle className="w-5 h-5" />
                    </span>
                  )}
                  {qrReadResult?.code && !qrReadResult.isDuplicate && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-green-500" title="Mã QR hợp lệ">
                      <CheckCircle className="w-5 h-5" />
                    </span>
                  )}
                </div>
                {qrReadResult?.isDuplicate && (
                  <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Mã QR này đã tồn tại trong hệ thống.
                  </p>
                )}
                {qrReadResult?.code && !qrReadResult.isDuplicate && !qrReadResult.notFound && (
                  <p className="mt-1 text-xs text-green-600 flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" /> Đã đọc được mã QR: {qrReadResult.code}
                  </p>
                )}
                {qrReadResult?.notFound && (
                  <p className="mt-1 text-xs text-blue-600 flex items-center gap-1">
                    ⚠️ Không tìm thấy mã QR trong ảnh. Vui lòng nhập tay hoặc chọn ảnh rõ hơn.
                  </p>
                )}
              </div>

              {/* Loại tủ & Điểm trường - 2 cột */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Loại tủ</label>
                  <select
                    value={formTypeId}
                    onChange={(e) => setFormTypeId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    disabled={lockEnabled}
                  >
                    <option value="">Chưa phân loại</option>
                    {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Điểm trường</label>
                  <select
                    value={formSchoolId}
                    onChange={(e) => setFormSchoolId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    disabled={lockEnabled}
                  >
                    <option value="">Chưa gán trường</option>
                    {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
              </div>

              {/* Ngày cấp & Ghi chú - 2 cột */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Ngày cấp</label>
                  <input
                    type="date"
                    value={formDeliveryDate}
                    onChange={(e) => setFormDeliveryDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    disabled={lockEnabled}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Ghi chú</label>
                  <input
                    type="text"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Thông tin bổ sung..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    disabled={lockEnabled}
                  />
                </div>
              </div>

              {/* Ảnh QR & Ảnh tủ - 2 cột ngang */}
              <div className="grid grid-cols-2 gap-4">
                {/* Cột 1: Ảnh mã QR */}
                <div className="flex flex-col gap-2">
                  <label className="text-sm font-medium text-slate-700">Ảnh mã QR</label>
                  <div className="relative">
                    <input
                      type="file"
                      accept="image/*"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      disabled={qrReading}
                      ref={qrInputRef}
                      onChange={(e) => {
                        e.target.files[0] && handleImageFile(e.target.files[0], 'qr');
                        e.target.value = '';
                      }}
                    />
                    <div
                      className="border-2 border-dashed border-slate-300 rounded-lg p-4 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-slate-50 transition-colors"
                      onClick={() => qrInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        e.currentTarget.classList.add('bg-blue-50', 'border-blue-400');
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        e.currentTarget.classList.remove('bg-blue-50', 'border-blue-400');
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        e.currentTarget.classList.remove('bg-blue-50', 'border-blue-400');
                        const file = e.dataTransfer.files[0];
                        if (file) handleImageFile(file, 'qr');
                      }}
                    >
                      {qrImageObjectUrl ? (
                        <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-slate-100">
                          <img src={qrImageObjectUrl} alt="Ảnh mã QR" className="w-full h-full object-cover" />
                          <button
                            onClick={() => {
                              if (qrImageObjectUrl) URL.revokeObjectURL(qrImageObjectUrl);
                              setQrImageObjectUrl('');
                              setFormQrImageBase64(null);
                              setFormQrImagePreview('');
                              setQrReadResult(null);
                            }}
                            className="absolute top-1 right-1 p-1 bg-black/50 text-white rounded-full hover:bg-black/70 transition-colors"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-2">
                          <QrCode className="w-8 h-8 text-blue-600" />
                          <span className="text-sm font-medium text-slate-600">Kéo thả hoặc click chọn file</span>
                          <span className="text-xs text-slate-400">Ctrl+V để dán từ clipboard</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Cột 2: Ảnh tủ lạnh */}
                <div className="flex flex-col gap-2">
                  <label className="text-sm font-medium text-slate-700">Ảnh tủ lạnh</label>
                  <div className="relative">
                    <input
                      type="file"
                      accept="image/*"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      disabled={fridgeUploadPending}
                      ref={fridgeInputRef}
                      onChange={(e) => {
                        e.target.files[0] && handleImageFile(e.target.files[0], 'fridge');
                        e.target.value = '';
                      }}
                    />
                    <div
                      className="border-2 border-dashed border-slate-300 rounded-lg p-4 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-slate-50 transition-colors"
                      onClick={() => fridgeInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        e.currentTarget.classList.add('bg-blue-50', 'border-blue-400');
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        e.currentTarget.classList.remove('bg-blue-50', 'border-blue-400');
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        e.currentTarget.classList.remove('bg-blue-50', 'border-blue-400');
                        const file = e.dataTransfer.files[0];
                        if (file) handleImageFile(file, 'fridge');
                      }}
                    >
                      {fridgeImageObjectUrl ? (
                        <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-slate-100">
                          <img src={fridgeImageObjectUrl} alt="Ảnh tủ lạnh" className="w-full h-full object-cover" />
                          <button
                            onClick={() => {
                              if (fridgeImageObjectUrl) URL.revokeObjectURL(fridgeImageObjectUrl);
                              setFridgeImageObjectUrl('');
                              setFormFridgeImageBase64(null);
                              setFormFridgeImagePreview('');
                            }}
                            className="absolute top-1 right-1 p-1 bg-black/50 text-white rounded-full hover:bg-black/70 transition-colors"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Image className="w-8 h-8 text-green-600" />
                          <span className="text-sm font-medium text-slate-600">Kéo thả hoặc click chọn file</span>
                          <span className="text-xs text-slate-400">Ctrl+V để dán từ clipboard</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Chú thích nhỏ - tách biệt hoàn toàn dưới grid */}
              <p className="mt-3 text-xs text-slate-500 text-center">
                Hỗ trợ JPG, PNG, WebP. Kéo thả, click chọn file hoặc Ctrl+V dán ảnh. Ảnh mã QR sẽ tự động đọc mã.
              </p>
            </div>

            {/* Fixed footer handled by Modal footer prop */}
          </div>
        </Modal>
      )}

      {/* Image Lightbox Modal */}
      {imageModalOpen && (
        <div
          className="fixed inset-0 bg-black/80 flex items-center justify-center z-50"
          onClick={() => setImageModalOpen(false)}
        >
          <div className="relative max-w-4xl max-h-[90vh] w-full p-4" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setImageModalOpen(false)}
              className="absolute -top-12 right-0 text-white/70 hover:text-white p-2 rounded-full bg-black/50"
            >
              <X className="w-6 h-6" />
            </button>
            <img
              src={imageModalSrc}
              alt="Preview"
              className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl"
            />
          </div>
        </div>
      )}

      {/* Rotation Modal */}
      {rotationModalOpen && rotatingFridge && (
        <Modal
          title={`Luuan chuyen tu ${rotatingFridge.qr_code}`}
          maxWidth="max-w-2sm"
          onClose={closeRotationForm}
          footer={
            <>
              <button onClick={closeRotationForm} className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200">
                Huy
              </button>
              <button
                onClick={handleRotation}
                disabled={rotLoading}
                className={`px-4 py-2 rounded-lg font-medium ${
                  rotLoading ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-yellow-600 text-white hover:bg-yellow-700'
                }`}
              >
                {rotLoading ? 'Dang xu ly...' : 'Ket thuc'}
              </button>
            </>
          }
        >
          <div className="space-y-4">
            {rotError && (
              <div className="mb-3 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{rotError}</div>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Truong dich</label>
              <select
                value={rotTargetSchoolId}
                onChange={(e) => setRotTargetSchoolId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={rotLoading}
              >
                <option value="">-- Chon truong --</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id} selected={s.id === rotatingFridge.school_id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Ngay luan chuyen</label>
              <input
                type="date"
                value={rotDate}
                onChange={(e) => setRotDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={rotLoading}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Ly do</label>
              <textarea
                value={rotReason}
                onChange={(e) => setRotReason(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={rotLoading}
                placeholder="Ly do luan chuyen (tuy chon)"
              ></textarea>
            </div>
          </div>
        </Modal>
      )}

      {/* History Modal */}
      {historyModalOpen && historyFridgeId && (
        <Modal
          title={`Lich su luan chuyen - TU ${historyFridgeId}`}
          maxWidth="max-w-lg"
          onClose={closeHistory}
        >
          <div className="max-h-96 overflow-y-auto">
            {historyList.length === 0 ? (
              <p className="text-slate-500 text-center py-4">Chua co lan luan chuyen nao.</p>
            ) : (
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50 sticky top-0">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Ngay</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Tu truong</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Den truong</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">Ly do</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-200">
                  {historyList.map((h, idx) => (
                    <tr key={h.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 text-sm">{h.rotation_date}</td>
                      <td className="px-4 py-2 text-sm text-slate-600">{h.from_school_name || '-'}</td>
                      <td className="px-4 py-2 text-sm font-medium text-blue-600">{h.to_school_name || '-'}</td>
                      <td className="px-4 py-2 text-sm text-slate-500">{h.reason || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Modal>
      )}

      {/* Rotation (Luân chuyển) Modal */}
      {rotationModalOpen && (
        <Modal
          title={`Luân chuyển tủ ${rotatingFridge?.qr_code || ''}`}
          maxWidth="max-w-2xl"
          onClose={closeRotationForm}
          footer={
            <>
              <button onClick={closeRotationForm} className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200">
                Hủy
              </button>
              <button
                onClick={handleRotation}
                disabled={rotLoading}
                className={`px-4 py-2 rounded-lg font-medium ${
                  rotLoading ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-yellow-600 text-white hover:bg-yellow-700'}
                }`}
              >
                {rotLoading ? 'Đang xử lý...' : 'Luân chuyển'}
              </button>
            </>
          }
        >
          <div className="space-y-5">
            <p className="text-sm text-slate-600">
              Chuyển tủ QR {rotatingFridge.qr_code || ''} khỏi trường hiện tại sang trường mới.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Trường đích</label>
                <select
                  value={rotTargetSchoolId}
                  onChange={(e) => setRotTargetSchoolId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={rotLoading}
                >
                  <option value="">-- Chọn trường --</option>
                  {schools.map((s) => (
                    <option key={s.id} value={s.id} selected={s.id === rotatingFridge.school_id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                {rotTargetSchoolId === rotatingFridge.school_id && (
                  <p className="mt-1 text-xs text-red-500">Trùng với trường hiện tại.</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Ngày luân chuyển</label>
                <input
                  type="date"
                  value={rotDate}
                  onChange={(e) => setRotDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={rotLoading}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Lý do</label>
              <textarea
                value={rotReason}
                onChange={(e) => setRotReason(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={rotLoading}
                placeholder="Lý do luân chuyển (tùy chọn)"
              ></textarea>
            </div>

            {rotError && (
              <div className="mb-3 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                {rotError}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

