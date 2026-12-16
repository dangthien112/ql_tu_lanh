# KẾ HOẠCH TRIỂN KHAI: Phần mềm Quản lý Tủ lạnh

## Tổng quan
Ứng dụng Desktop độc lập (Electron + Vite + React + TailwindCSS + SQLite) để quản lý khoảng 500 tủ lạnh tại các điểm trường. Chạy trực tiếp trên Windows, không cần mạng, không cần điện thoại.

> **Môi trường làm việc (cập nhật 16/12/2026):** Code & test trên **Linux (Ubuntu)**; sản phẩm cuối đóng gói ra **.exe cho Windows** build tự động bằng **GitHub Actions** trên Windows runner (`.github/workflows/build-windows.yml`, cấu hình ở Giai đoạn 5). Khi build native modules (better-sqlite3, sharp) phải chạy `electron-builder install-app-deps` để rebuild đúng ABI Windows.

---

## GIAI ĐOẠN 1: Khởi tạo khung dự án + Database + Giao diện khung 3 Tab ✅ HOÀN TẤT

### 1.1. Khởi tạo dự án Electron + Vite + React
- [x] Tạo cấu trúc thư mục: `src/main`, `src/preload`, `src/renderer`
- [x] Viết `package.json` với dependencies đã chốt (electron, react, tailwindcss, better-sqlite3, sharp, jsqr, xlsx, adm-zip, lucide-react)
- [x] Cấu hình `vite.config.js` cho React renderer
- [x] Tạo `src/renderer/index.html` (Vite entry)
- [x] Cấu hình `tailwind.config.js` + `postcss.config.js`
- [x] Tạo `src/renderer/main.jsx` (React root)
- [x] Tạo `src/renderer/App.jsx` (khung 3 Tab + nút Cài đặt góc phải)
- [x] Tạo `src/renderer/tabs/FridgeTab.jsx`, `SchoolTab.jsx`, `StatsTab.jsx` (component khung)
- [x] Tạo `src/renderer/components/SettingsModal.jsx` (khung 4 mục)

### 1.2. Main Process (electron main)
- [x] Tạo `src/main/index.js` (entry Electron main, tạo BrowserWindow)
- [x] Tạo `src/main/db.js` (khởi tạo better-sqlite3, migrate schema, trả db instance)
- [x] Tạo `src/main/ipcHandlers.js` (đăng ký IPC handlers: fridge CRUD, school CRUD, stats, transfer, settings)
- [x] Tạo đường dẫn `data.db` + `uploads/` trong `src/main/db.js` (dev: thư mục gốc dự án; packaged: cùng cấp với .exe)

### 1.3. Database Schema (better-sqlite3)
- [x] Tạo file `src/main/migrations.js` (các bảng: schools, fridge_types, fridges, rotation_history, settings)
- [x] Bảng `schools`: id, name, location, google_maps_url, created_at
- [x] Bảng `fridge_types`: id, name, created_at
- [x] Bảng `fridges`: id, qr_code, fridge_type_id, school_id, delivery_date, notes, qr_image_path, fridge_image_path, last_rotation_date, created_at, updated_at
- [x] Bảng `rotation_history`: id, fridge_id, from_school_id, to_school_id, rotation_date, reason, created_at
- [x] Bảng `settings`: key, value (cho PIN lock, etc.)
- [x] Index cho qr_code, school_id, rotation_date

### 1.4. Preload Bridge (contextIsolation + contextBridge)
- [x] Tạo `src/preload/preload.js` (contextBridge expose `window.api`: fridges, schools, types, stats, settings, backup, excel)
- [x] Tắt nodeIntegration, bật contextIsolation; renderer KHÔNG truy cập Node trực tiếp

### 1.5. .gitignore + Cấu hình build
- [x] Tạo `.gitignore` (chặn node_modules/, dist/, release/, uploads/, data.db)
- [x] Tạo `electron-builder.yml` (target `dir` - chạy trực tiếp .exe)
- [x] Script `postinstall`: `electron-rebuild -f -w better-sqlite3,sharp`
- [x] Script dev: `node scripts/dev.js` (Vite in-process + Electron, dùng API `createServer`)

### 1.6. Kiểm tra & Push
- [x] Kiểm tra cú pháp các file main/preload (node --check)
- [x] Git commit "Giai đoạn 1: Khung dự án + Database + Giao diện 3 Tab"
- [ ] Git push lên GitHub (chờ remote - xem mục "Lưu ý Git" bên dưới)

### 1.7. Bổ sung (cập nhật 16/12/2026)
- [x] Đăng ký custom protocol **`app-img://`** trong `src/main/index.js` để hiển thị ảnh từ thư mục `uploads/` (renderer dùng `api.toLocalUrl(relPath)`)
- [x] Cột `fridges.last_rotation_date` (ngày luân chuyển gần nhất) - migration an toàn `ALTER TABLE`
- [ ] `npm install` đầy đủ (môi trường hiện tại bị chặn git-fetch với native modules - chạy lại trên máy dev)

---

## GIAI ĐOẠN 2: Tab Trường & Cài đặt (PIN, Loại tủ) - ĐANG THỨC HIỆN

### 2.1. Tab 2 - Danh sách trường (full)
- [x] Bảng: Tên trường, Số tủ hiện có, Thống kê loại tủ, Vị trí (link Google Maps)
- [x] Tìm kiếm theo tên/vị trí; lọc theo số lượng tủ (0,1,2,3,4...) và loại tủ
- [x] Thêm / Sửa / Xóa trường (chặn xóa nếu còn tủ)
- [x] Bấm tên trường → xem nhanh danh sách tủ tại trường đó (modal)

### 2.2. Cài đặt: Quản lý Loại tủ
- [x] Thêm, Sửa, Xóa loại tủ (chặn xóa nếu có tủ thuộc loại đó)
- [x] Bảng danh sách loại tủ trong SettingsModal

### 2.3. Cài đặt: Khóa PIN bảo vệ - ĐÃ SỬA
- [x] Công tắc bật/tắt khóa Sửa & Xóa (toggle đơn giản, không mã PIN)
- [x] Thay thế hoàn toàn phần đặt PIN, đổi PIN, nhập PIN bằng 1 công tắc gạt (Toggle Switch) chỉ bật/tắt khóa
- [x] Khi khóa bật: mọi thao tác Sửa/Xóa tủ/trường yêu cầu nhập PIN đúng → Thay bằng: tự động ẩn/mỡ nút Sửa/Xóa khi khóa bật
- [ ] Bài kiểm tra UIlock toggle hoạt động đúng

### 2.4. Git commit & push
- [x] Commit: "Sửa lỗi cú pháp JSX tại SchoolTab.jsx, bổ sung setPin trong preload và hoàn thiện Modal Cài đặt"
- [ ] Push lên GitHub

---

## GIAI ĐOẠN 3: Tab Tủ lạnh + Đọc QR + Nén ảnh - ✅ HOÀN TẤT (16/12/2026)

### 3.1. Tab 1 - Danh sách tủ (full)
- [x] Bảng: Mã QR, Loại tủ, Điểm trường, Ngày cấp, Ngày luân chuyển gần nhất, Ảnh QR, Ảnh tủ, Ghi chú
- [x] Phân trang 30 tủ/trang
- [x] Tìm kiếm theo Mã QR/Ghi chú; lọc theo Trường, Loại tủ, Trạng thái luân chuyển
- [x] Nút Thêm, Sửa, Xóa tủ (có lock toggle)
- [x] Bấm ảnh → xem phóng to (lightbox)
- [x] Bấm tên tủ → xem lịch sử luân chuyển chi tiết (modal)

### 3.2. Thêm/Sửa tủ: Kéo thả + Paste ảnh
- [x] Component ImageInput: kéo thả file từ Windows Explorer
- [x] Component ImageInput: paste Ctrl+V (từ clipboard)
- [x] Hiển thị preview ảnh trong form
- [x] Lưu ảnh vào `uploads/[Tên_Trường]/[Mã_QR]/` sau khi có mã

### 3.3. Nén ảnh với sharp
- [x] Resize max width 1000px
- [x] Chất lượng JPEG 80% (hoặc WebP nếu hỗ trợ)
- [x] Lưu file ảnh + cập nhật path trong DB
- [x] Fallback: nếu ảnh lỗi định dạng → thông báo "Không đọc được ảnh, vui lòng thử file khác"

### 3.4. Đọc mã QR với jsQR
- [x] Khi upload ảnh QR → sharp preprocess (xoay thẳng, tăng độ tương phản, cắt vùng)
- [x] jsQR decode từ buffer ảnh
- [x] Tự động điền ô Mã QR

### 3.5. UI/UX & Bug Fixes
- [x] TailwindCSS load đúng (index.css @tailwind, main.jsx import, tailwind.config.js content paths)
- [x] Modal chuẩn: overlay click-to-close, nút đóng, focus trap
- [x] Lock toggle đơn giản (không PIN): công tắc lớn màu xanh/đỏ, feedback trực quan
- [x] Khi lock bật: ẩn/mờ nút Sửa/Xóa ở FridgeTab và SchoolTab
- [x] Bảng có viền rõ, alternating row colors (trắng/xám nhạt)
- [x] Nút màu: xanh=Thêm, cam/vàng=Sửa, đỏ=Xóa
- [x] Nút Cài đặt trên header hiển thị trạng thái khóa

### 3.6. Git commit & push
- [x] Commit: "Giai đoạn 3: Hoàn thiện UI với TailwindCSS, Lock toggle đơn giản, Modal chuẩn"
- [x] Push lên GitHub
- [x] Fix White Screen: thêm showForm state, ErrorBoundary, auto-open DevTools
- [ ] Cảnh báo "Mã QR này đã tồn tại" nếu trùng

### 3.5. Git commit & push
- [ ] Commit: "Giai đoạn 3: Tab Tủ lạnh + QR + Nén ảnh"
- [ ] Push lên GitHub

---

## GIAI ĐOẠN 4: Luân chuyển & Thống kê - ĐANG THỰC HIỆN

### 4.1. Luân chuyển tủ
- [ ] Nút "Luân chuyển tủ" trong bảng tủ
- [ ] Modal: chọn Trường đích, Ngày luân chuyển, Lý do
- [ ] Cập nhật school_id của tủ + ghi rotation_history
- [ ] Tự động di chuyển thư mục ảnh từ `uploads/[Trường cũ]/[QR]/` sang `uploads/[Trường mới]/[QR]/` (đã triển khai logic di chuyển thư mục trong ipcHandlers.js)
- [ ] Cập nhật trường cũ trong rotation_history

### 4.2. Xem lịch sử luân chuyển
- [ ] Modal lịch sử: Từ trường → Đến trường, Ngày, Lý do
- [ ] Sắp xếp theo thời gian giảm dần

### 4.3. Tab 3 - Thống kê - ĐÃ TRIỂN KHAI
- [x] Thẻ tổng quan: Tổng số tủ toàn hệ thống, Tổng số điểm trường, Số loại tủ
- [x] Bảng: Thống kê số lượng tủ theo từng Loại tủ
- [x] Bảng: Thống kê trường theo số tủ (0 tủ, 1 tủ, 2 tủ, 3 tủ, 4 tủ, 5+ tủ - khi bấm vào từng dòng có thể xem danh sách các trường thuộc nhóm đó)
- [x] Modal chi tiết trường khi click vào dòng thống kê

### 4.4. Git commit & push
- [ ] Commit: "Giai đoạn 4: Luân chuyển + Thống kê"
- [x] Push lên GitHub

---

## GIAI ĐOẠN 5: Excel + Backup + Đóng gói .exe - ĐANG HOÀN THIỆN

### 5.1. Nhập/Xuất Excel
- [x] Xuất danh sách tủ (.xlsx) với xlsx (SheetJS): các cột QR, Loại tủ, Trường, Ngày cấp, Ghi chú
- [x] Xuất lịch sử luân chuyển (.xlsx)
- [x] Nhập danh sách trường từ file Excel mẫu (template: Tên trường, Vị trí, Link Google Maps)
- [x] Nhập danh sách tủ từ file Excel mẫu (template: Mã QR, Loại tủ, Trường, Ngày cấp, Ghi chú)
- [x] Fallback: nếu file lỗi → thông báo "File không đúng định dạng, vui lòng kiểm tra lại"

### 5.2. Sao lưu & Khôi phục 1-Click
- [x] Backup: nén `data.db` + `uploads/` thành file `.zip` (adm-zip)
- [x] Restore: chọn file `.zip` → giải nén → thay thế `data.db` + `uploads/`
- [x] Cảnh báo "Thao tác này sẽ thay thế toàn bộ dữ liệu hiện có. Bạn có chắc không?"

### 5.3. electron-builder: Đóng gói .exe
- [ ] Cấu hình `electron-builder.yml` hoàn chỉnh (portable, win target)
- [ ] Script `build` trong package.json
- [ ] Kiểm tra `npm run build` chạy thành công
- [ ] Kiểm tra file `.exe` chạy được, data.db + uploads/ nằm bên cạnh .exe
- [ ] **Lưu ý:** Khi build .exe trên GitHub Actions (Windows runner), hãy chạy `electron-builder install-app-deps` trước để rebuild native modules (better-sqlite3, sharp) đúng ABI Windows.

### 5.4. Git commit & push cuối cùng
- [ ] Commit: "Giai đoạn 5: Excel + Backup + Đóng gói .exe"
- [ ] Push lên GitHub
- [ ] Hướng dẫn người dùng chạy build
- [ ] **Lưu ý:** Khi build .exe trên GitHub Actions (Windows runner), hãy chạy `electron-builder install-app-deps` trước để rebuild native modules (better-sqlite3, sharp) đúng ABI Windows.

---