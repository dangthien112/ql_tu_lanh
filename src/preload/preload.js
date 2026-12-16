/**
 * Preload script - Bridge an toàn giữa Renderer (React) và Main process
 * contextIsolation = BẬT, nodeIntegration = TẮT
 * Chỉ expose những hàm cần thiết qua contextBridge.exposeInMainWorld
 */
const { contextBridge, ipcRenderer } = require('electron');

// Helper để gọi IPC an toàn
const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args);

// Expose API cho renderer
contextBridge.exposeInMainWorld('api', {
  // Ping
  ping: () => invoke('db:ping'),
  countFridges: () => invoke('db:countFridges'),

  // Fridges
  fridges: {
    list: (filter = {}) => invoke('fridges:list', filter),
    get: (id) => invoke('fridges:get', id),
    create: (data) => invoke('fridges:create', data),
    update: (id, data) => invoke('fridges:update', id, data),
    delete: (id) => invoke('fridges:delete', id),
    history: (id) => invoke('fridges:history', id),
    rotate: (payload) => invoke('fridges:rotate', payload),
    checkQrDuplicate: (qr, excludeId) => invoke('fridges:checkQrDuplicate', qr, excludeId),
    readQrFromImage: (base64) => invoke('fridges:readQrFromImage', base64),
    refresh: (filter = {}) => invoke('fridges:list', filter), // NEW: Refresh data
  },

  // Schools
  schools: {
    list: (filter = {}) => invoke('schools:list', filter),
    get: (id) => invoke('schools:get', id),
    create: (data) => invoke('schools:create', data),
    update: (id, data) => invoke('schools:update', id, data),
    delete: (id) => invoke('schools:delete', id),
    getFridges: (id) => invoke('schools:getFridges', id),
    refresh: (filter = {}) => invoke('schools:list', filter), // NEW: Refresh data
    deleteEmpty: () => invoke('schools:deleteEmpty'), // NEW: Delete schools with 0 fridges
  },

  // Fridge types (Loại tủ)
  types: {
    list: () => invoke('types:list'),
    create: (name) => invoke('types:create', name),
    update: (id, name) => invoke('types:update', id, name),
    delete: (id) => invoke('types:delete', id),
  },

  // Statistics
  stats: {
    overview: () => invoke('stats:overview'),
  },

  // Settings (PIN lock, etc.) - FIXED: use getLock instead of getLockEnabled + add setPin
  settings: {
    getLock: () => invoke('settings:getLock'),
    setLockEnabled: (enabled) => invoke('settings:setLockEnabled', enabled),
    setPin: (pin) => invoke('settings:setPin', pin),
    verifyPin: (pin) => invoke('settings:verifyPin', pin),
    changePin: (oldPin, newPin) => invoke('settings:changePin', oldPin, newPin),
  },

  // Backup / Restore
  backup: {
    create: () => invoke('backup:create'),
    restore: (buffer) => invoke('backup:restore', buffer),
  },

  // Excel import/export
  excel: {
    exportFridges: () => invoke('excel:exportFridges'),
    exportHistory: () => invoke('excel:exportHistory'),
    importSchools: (base64) => invoke('excel:importSchools', base64),
    importFridges: (base64) => invoke('excel:importFridges', base64),
    exportSchools: () => invoke('excel:exportSchools'),
  },

  // Helper: trả về app-img:// URL để load ảnh từ thư mục uploads/
  // Note: chỉ encode ký tự đặc biệt, giữ nguyên dấu / để path.join trong protocol handler hoạt động đúng
  toLocalUrl: (relPath) => {
    if (!relPath) return '';
    return `app-img://${relPath}`;
  },

  openExternal: (url) => invoke('shell:openExternal', url),
});