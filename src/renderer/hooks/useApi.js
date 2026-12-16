/**
 * Hook useApi: Wrapper an toàn quanh window.api (được contextBridge expose)
 */
export function useApi() {
  if (typeof window === 'undefined' || !window.api) {
    throw new Error('window.api không tồn tại. Có thể preload script chưa load.');
  }
  return window.api;
}

// Optional: helper để detect environment
export function isDev() {
  return import.meta.env?.MODE !== 'production';
}