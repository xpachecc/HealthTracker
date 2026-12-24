/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** App version from package.json, injected by vite.config.ts (`define`). */
  readonly APP_VERSION?: string;
  /** The app's new address, only in the build for the old one (vite.config.ts `define`). */
  readonly MOVED_TO?: string;
}
