# Sơ đồ Luồng Dữ Liệu - Quản lý Tủ Lạnh

> File này mô tả luồng dữ liệu và mối liên hệ giữa các file chính trong dự án. Bạn có thể xem bằng cách mở file `data-flow-comprehensive.mmd` với công cụ hỗ trợ Mermaid (VS Code, Mermaid Live Editor, hoặc các trình biểu đáf web).

## Tổng quan kiến trúc

Ứng dụng **Quản lý Tủ lạnh** là một ứng dụng Electron sử dụng:
- **Backend**: Electron Main Process + SQLite (better-sqlite3)
- **Frontend**: React + Vite
- **Giao tiếp**: IPC (Inter-Process Communication) qua preload script

## Các phác thốc chính

### 1. Khởi động ứng dụng (Main Process)

```
[Cài đặt Electron] → [main.js] → [Tạo BrowserWindow] → [Khởi động server Vite (dev) hoặc tải file build (prod)]
```

### 2. Tầng Database (Backend)

```
[db.js] → [data.db - SQLite]
                    ↓
[migrations.js] → [Khởi tạo bảng: schools, fridge_types, fridges, rotation_history, settings]
                    ↓
[ipcHandlers.js] → [Xử lý nghiệp vụ: CRUD, thống kê, backup, excel]
```

### 3. IPC Communication (Bridge)

```
[preload.js] → [contextBridge] → [window.api]
                                      ↓
[Renderer Process] ↔ [ipcRenderer] ↔ [Main Process] ↔ [ipcHandlers.js]
```

### 4. Renderer Process (Frontend)

```
[main.jsx] → [App.jsx] → [Tabs: FridgeTab | SchoolTab | StatsTab]
                        ↓
[components/, tabs/, hooks/]
```

---

## Chi tiết luồng dữ liệu

### 1. Flow Data: App.jsx → Main Process

```
App.jsx (React Component)
    │
    ├── window.api (exposed qua contextBridge)
    │
    ├── fridges: { list, get, create, update, delete, history }
    │       │
    │       └── ipcRenderer.invoke() → ipcMain.handle() → db.prepare()
    │                                                   ↓
    │                                              data.db (SQLite)
    │
    ├── schools: { list, get, create, update, delete, getFridges }
    │       │
    │       └── ipcRenderer.invoke() → ipcMain.handle() → db.prepare()
    │
    ├── types: { list, create, update, delete }
    │       │
    │       └── ipcRenderer.invoke() → ipcMain.handle() → db.prepare()
    │
    ├── stats: { overview }
    │       │
    │       └── ipcRenderer.invoke() → ipcMain.handle() → db.prepare()
    │
    └── settings: { getLock, setLockEnabled }
            │
            └── ipcRenderer.invoke() → ipcMain.handle() → db.prepare()
```

### 2. Flow Data: Xử lý ảnh QR

```
User tải ảnh lên (QR hoặc tủ)
    │
    ├── FileReader → convert sang base64
    │
    ├── IPC invoke('fridges:create' hoặc 'fridges:update')
    │
    ├── ipcHandlers.js xử lý:
    │   ├── decodeQrFromBase64() → dùng sharp + jsQR để đọc mã
    │   │
    │   ├── saveCompressedImage() → dùng sharp để nén ảnh (resize, JPEG 80%)
    │   │
    │   └── handleFridgeImages() → lưu vào uploads/<trường>/<QR>/
    │
    └── Trả về: { ok: true, id } hoặc { ok: false, message: '...' }
```

### 3. Flow Data: Đọc file ảnh trong renderer

```
Renderer gọi window.api.toLocalUrl(relPath)
    │
    ├── Trả về: app-img:///<encodeURIComponent(relPath)>
    │
    ├── Renderer dùng: <img src="app-img:///uploads/..." />
    │
    └── main.js (protocol.handle('app-img')) → net.fetch() → trả file từ uploads/
```

### 4. Protocol bảo mật

```
app-img:// URL
    │
    ├── Decode path tương đối
    │
    ├── Kiểm tra: path.startsWith(uploadsDir)
    │       │
    │       └── Nếu không hợp lệ → trả 403 Forbidden (chống path traversal)
    │
    └── Nếu hợp lệ → trả file qua net.fetch()
```

---

## Bảng mối liên hệ file

| File | Mô tả | Các file liên quan |
|------|-------|-------------------|
| `src/main/index.js` | Entry point Main Process | db.js, ipcHandlers.js, preload.js |
| `src/main/db.js` | Khởi tạo & quản lý SQLite | migrations.js |
| `src/main/migrations.js` | Định nghĩa schema database | db.js |
| `src/main/ipcHandlers.js` | Xử lý tất cả IPC requests | db.js |
| `src/preload/preload.js` | Expose API cho renderer | index.js |
| `src/renderer/main.jsx` | Entry point React | App.jsx |
| `src/renderer/App.jsx` | Component gốc | tabs/, components/, hooks/ |
| `src/renderer/hooks/useApi.js` | Wrapper cho window.api | preload.js |
| `src/renderer/tabs/FridgeTab.jsx` | Quản lý tủ lạnh | ipcHandlers.js, hooks/useApi.js |
| `src/renderer/tabs/SchoolTab.jsx` | Quản lý trường học | ipcHandlers.js |
| `src/renderer/tabs/StatsTab.jsx` | Thống kê | ipcHandlers.js |

---

## Đồ thị thực thể (Mermaid)

Xem file `data-flow-comprehensive.mmd` để xem sơ đồ đồ thị các node và edges giữa các file.

### Các node chính:

- **App.jsx**: Component React gốc, quản lý tabs và trạng thái khóa
- **main.js**: Tạo BrowserWindow, đăng ký protocol, khởi động database
- **db.js**: Khởi tạo kết nối SQLite, cung cấp đường dẫn dữ liệu
- **ipcHandlers.js**: Xử lý tất cả business logic (CRUD, QR decode, xử lý ảnh)
- **preload.js**: Bridge an toàn giữa main và renderer process
- **migrations.js**: Định nghĩa schema SQLite

### Các luồng dữ liệu chính:

1. **Database Flow**: db.js ↔ data.db ↔ ipcHandlers.js
2. **IPC Flow**: preload.js → window.api → Renderer → ipcRenderer → ipcHandlers.js → Database
3. **Image Flow**: Frontend → base64 → ipcHandlers → sharp/jsQR → uploads/ → app-img:// protocol
4. **QR Code Flow**: Image upload → sharp xử lý → jsQR đọc mã → trả về renderer