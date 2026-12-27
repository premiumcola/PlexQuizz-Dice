export const APP_VERSION = import.meta.env.VITE_APP_VERSION || '1.0.0';
// Build stamp so the live (possibly PWA-cached) build is identifiable on-device.
export const BUILD_HASH = import.meta.env.VITE_BUILD_HASH || 'local';
export const BUILD_TIME = (import.meta.env.VITE_BUILD_TIME || '').replace('T', ' ').slice(0, 16);
