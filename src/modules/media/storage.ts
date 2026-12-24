import type { ObjectRemoval } from "./cleanup";

export const lifetimeSeconds = 300;
export const cleanupDelayMs = (lifetimeSeconds + 60) * 1000;

export interface MediaStorage extends ObjectRemoval {
  sign(key: string, mime: string, bytes: number, created: Date): Promise<string>;
  head(key: string): Promise<{ bytes?: number; mime?: string } | null>;
}
