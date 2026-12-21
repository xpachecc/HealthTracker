/** UUID v4 generator (ARCH §12). */
export interface IdGenerator {
  uuid(): string;
}
