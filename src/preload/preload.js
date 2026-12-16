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
  // Health check / ping
  ping: () => invoke('db:ping'),
  countFridges: () => invoke('db:countFridges'),

  // Skeleton cho các giai đoạn sau:
  // Fridges
  fridges: {
    list: (filter = {}) => invoke('fridges:list', filter),
    get: (id) => invoke('fridges:get', id),
    create: (data) => invoke('fridges:create', data),
    update: (id, data) => invoke('fridges:update', id, data),
    delete: (id) => invoke('fridges:delete', id),
    history: (id) => invoke('fridges:history', id),
    transfer: (id, payload) => invoke('fridges:transfer', id, payload),
    uploadImage: (id, type, base64, filename) => invoke('fridges:uploadImage', id, type, base64, filename),
    readQrFromImage: (base64) => invoke('fridges:readQrFromImage', base64),
  },

  // Schools
  schools: {
    list: (filter = {}) => invoke('schools:list', filter),
    get: (id) => invoke('schools:get', id),
    create: (data) => invoke('schools:create', data),
    update: (id, data) => invoke('schools:update', id, data),
    delete: (id) => invoke('schools:delete', id),
    getFridges: (id) => invoke('schools:getFridges', id),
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

  // Settings (PIN lock, etc.)
  settings: {
    getLock: () => invoke('settings:getLock'),
    setLockEnabled: (enabled) => invoke('settings:setLockEnabled', enabled),
    verifyPin: (pin) => invoke('settings:verifyPin', pin),
    changePin: (oldPin, newPin) => invoke('settings:changePin', oldPin, newPin),
  },

  // Backup / Restore
  backup: {
    create: (savePath) => invoke('backup:create', savePath),
    restore: (backupPath) => invoke('backup:restore', backupPath),
  },

  // Excel import/export
  excel: {
    exportFridges: () => invoke('excel:exportFridges'),
    exportHistory: () => invoke('excel:exportHistory'),
    importSchools: (base64) => invoke('excel:importSchools', base64),
    importFridges: (base64) => invoke('excel:importFridges', base64),
  },

  // Helpers
  toLocalUrl: (relPath) => {
    if (!relPath) return '';
    // renderer gọi api.toLocalUrl('uploads/...') → app-img://<encodedPath>
    return `app-img://${encodeURIComponent(relPath)}`;
  },

  openExternal: (url) => invoke('shell:openExternal', url),
});

// Để renderer có thể dùng constant này
const LOCAL_FILE_PROTOCOL = 'localfile';
contextBridge.exposeInMainWorld('LOCAL_FILE_PROTOCOL', LOCAL_FILE_PROTOCOL);