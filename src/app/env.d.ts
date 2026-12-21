/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** App version from package.json, injected by vite.config.ts (`define`). */
  readonly APP_VERSION?: string;
}
