import type { ExternalSourceSystem } from "./errors";
import { sanitizeIntegrationMessage } from "./errors";

export interface SyncLogEntry {
  timestamp: string;
  level: "INFO" | "WARN" | "ERROR";
  sourceSystem: ExternalSourceSystem;
  event: string;
  details?: Record<string, string | number | boolean | undefined>;
}

const SENSITIVE_KEY_PATTERN = /(key|token|secret|password|authorization|credential)/i;

function redactObject(
  input?: Record<string, string | number | boolean | undefined>
): Record<string, string | number | boolean | undefined> | undefined {
  if (!input) return undefined;
  const out: Record<string, string | number | boolean | undefined> = {};
  for (const [k, v] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) {
      out[k] = "[REDACTED]";
    } else if (typeof v === "string") {
      out[k] = sanitizeIntegrationMessage(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export class SyncActivityLogger {
  private readonly entries: SyncLogEntry[] = [];

  log(
    level: SyncLogEntry["level"],
    sourceSystem: ExternalSourceSystem,
    event: string,
    details?: Record<string, string | number | boolean | undefined>
  ): SyncLogEntry {
    const entry: SyncLogEntry = {
      timestamp: new Date().toISOString(),
      level,
      sourceSystem,
      event: sanitizeIntegrationMessage(event),
      details: redactObject(details),
    };
    this.entries.push(entry);
    return entry;
  }

  getEntries(): SyncLogEntry[] {
    return [...this.entries];
  }
}
