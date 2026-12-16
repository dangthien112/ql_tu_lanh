const path = require('node:path');
const react = require('@vitejs/plugin-react');

module.exports = {
  root: path.join(__dirname, 'src/renderer'),
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: path.join(__dirname, 'dist/renderer'),
    emptyOutDir: true,
  },
};
