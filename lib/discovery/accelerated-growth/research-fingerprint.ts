import { createHash } from "node:crypto";

/** Research-only run-local input fingerprinting. No dossier retention or network I/O. */
export const AG_RESEARCH_FINGERPRINT_VERSION = "ag-input-fingerprint-v1";

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => [key, canonicalize(item)]));
  }
  return value;
}

export function fingerprintAgInput(value: unknown): string {
  const serialized = JSON.stringify(canonicalize(value));
  if (typeof serialized !== "string") throw new Error("AG_FINGERPRINT_INPUT_MISSING");
  return createHash("sha256").update(serialized).digest("hex");
}
