// Port only (spec 001). Implemented by infra/secret-store.ts in spec 011 (ADR-0012).
export interface SecretStore {
  setApiKey(key: string): Promise<void>;
  getApiKey(): Promise<string | undefined>;
  hasApiKey(): Promise<boolean>;
  maskedApiKey(): Promise<string | undefined>;
  removeApiKey(): Promise<void>;
}
