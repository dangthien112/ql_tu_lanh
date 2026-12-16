#!/usr/bin/env node
/**
 * Script chạy môi trường dev:
 * 1. Khởi động Vite dev server (gọi trực tiếp ./node_modules/.bin/vite)
 * 2. Đợi server sẵn sàng (port 5173)
 * 3. Khởi động Electron trỏ tới URL dev của Vite
 */
const { spawn } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');
const electron = require('electron');

const PORT = 5173;
const VITE_DEV_URL = `http://127.0.0.1:${PORT}`;

function waitViteServer(timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - start > timeoutMs) {
        clearInterval(timer);
        reject(new Error(`Vite server chưa phản hồi sau ${timeoutMs}ms`));
        return;
      }
      http
        .get(VITE_DEV_URL, (res) => {
          if (res.statusCode === 200) {
            clearInterval(timer);
            resolve();
          }
        })
        .on('error', () => { /* tiếp tục thử lại */ });
    }, 400);
  });
}

async function main() {
  console.log('[dev] Đang khởi động Vite...');

  // Gọi trực tiếp ./node_modules/.bin/vite qua đường dẫn tương đối
  const viteBin = path.join(__dirname, '..', 'node_modules', '.bin', process.platform === 'win32' ? 'vite.cmd' : 'vite');
  const viteProc = spawn(viteBin, ['--port', String(PORT), '--strictPort'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  await waitViteServer();
  console.log(`[dev] ✅ Vite đã sẵn sàng tại ${VITE_DEV_URL} - khởi động Electron...`);

  const electronProc = spawn(electron, ['.'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ELECTRON_START_URL: VITE_DEV_URL },
  });

  let finished = false;
  const cleanup = (code = 0) => {
    if (finished) return;
    finished = true;
    if (viteProc.exitCode === null) viteProc.kill('SIGTERM');
    if (electronProc.exitCode === null) electronProc.kill('SIGTERM');
    process.exit(code);
  };

  electronProc.on('exit', (code) => cleanup(code || 0));
  viteProc.on('exit', (code) => cleanup(code || 0));
  process.on('SIGINT', () => cleanup(0));
  process.on('SIGTERM', () => cleanup(0));
}

main().catch((err) => {
  console.error('[dev] Lỗi:', err);
  process.exit(1);
});
