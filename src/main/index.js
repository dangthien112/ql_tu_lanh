/**
 * Main process của Electron:
 * - Tạo cửa sổ chính (contextIsolation: BẬT, nodeIntegration: TẮT)
 * - Load renderer từ Vite dev server (dev) hoặc file build (prod)
 * - Đăng ký protocol app-img:// để renderer hiển thị ảnh từ thư mục uploads/
 * - Đăng ký IPC handlers (fridges, schools, types, stats, settings, ...)
 */
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, shell, protocol, net, ipcMain, Menu } = require('electron');
const { initDatabase, getDataRoot, getUploadsDir, reinitDb } = require('./db');
const { registerIpcHandlers } = require('./ipcHandlers');

// P3: Process crash protection - hiển thị lỗi trong dialog thay vì console
process.on('uncaughtException', (error) => {
  console.error('UNCAUGHT EXCEPTION:', error);
  // Try to show error dialog if app/window is ready
  try {
    const { dialog } = require('electron');
    if (app && typeof app.getVersion === 'function') {
      dialog.showErrorBox('Lỗi ứng dụng', `Biến lỗi không được xử lý:\n\n${error.message}\n\n${error.stack || ''}`);
    }
  } catch (e) {
    console.error('Could not show error dialog:', e);
  }
  app.quit();
  process.exit(1);
});

// Dev: Vite server; Prod: file build
const DEV_SERVER_URL = process.env.ELECTRON_START_URL;

// ⚠️ BẮT BUỘC gọi TRƯỚC app.whenReady() - không gọi sau này sẽ báo lỗi
// "protocol.registerSchemesAsPrivileged should be called before app is ready"
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app-img',
    privileges: { supportFetchAPI: true, stream: true, standard: true, secure: true },
  },
]);

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 640,
    title: 'Quản lý Tủ lạnh',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // Link ngoài (Google Maps...) mở bằng trình duyệt mặc định, không mở trong app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:') || url.startsWith('http:')) shell.openExternal(url);
    return { action: 'deny' };
  });

  if (DEV_SERVER_URL) {
    win.loadURL(DEV_SERVER_URL);
    // Mở DevTools tự động ở dev mode để dễ debug
    win.webContents.openDevTools();
  } else {
    win.loadFile(path.join(__dirname, '..', '..', 'dist', 'renderer', 'index.html'));
  }
}

// P1.3: Single Instance Lock
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  // ... toàn bộ app.whenReady() hiện có đặt trong nhánh else này
  app.whenReady().then(() => {
    // P1.6: Tắt menu mặc định
    Menu.setApplicationMenu(null);

    global.sqliteDb = initDatabase();
    global.reinitDb = require('./db').reinitDb; // Add reinitDb to global
    registerIpcHandlers(global.sqliteDb);

    // Protocol app-img://: renderer gọi api.toLocalUrl('uploads/.../img.jpg')
    // → URL dạng app-img:///<encodeURIComponent(relPath)> → serve file từ thư mục gốc
    // (data.db + uploads/ luôn nằm CÙNG CẤP với .exe khi đóng gói, ngoài package)
    const rootDir = getDataRoot();
    const uploadsDir = getUploadsDir();
    protocol.handle('app-img', (request) => {
      try {
        const prefix = 'app-img://';
        const idx = request.url.indexOf(prefix);
        let encoded = idx >= 0 ? request.url.slice(idx + prefix.length) : request.url;
        encoded = encoded.split(/[?#]/)[0];   // cắt bỏ query/hash nếu có
        // Sửa: Dùng decodeURIComponent để xử lý tên thư mục có dấu/khoảng trắng
        const relPath = decodeURIComponent(encoded).replace(/^\/+/, '');
        const absPath = path.resolve(rootDir, relPath);
        // Chặn path traversal: chỉ cho phép đọc trong thư mục uploads/
        if (!absPath.startsWith(uploadsDir + path.sep)) {
          return new Response('Forbidden', { status: 403 });
        }
        if (!fs.existsSync(absPath)) {
          return new Response('Not Found', { status: 404 });
        }
        return net.fetch(pathToFileURL(absPath).toString());
      } catch {
        return new Response('Bad Request', { status: 400 });
      }
    });

    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    // P1.4: Đóng DB khi ứng dụng thoát
    try {
      if (global.sqliteDb) {
        global.sqliteDb.pragma('wal_checkpoint(TRUNCATE)');
        global.sqliteDb.close();
      }
    } catch (e) { /* ignore */ }
    app.quit();
  }
});