export interface SafeDbErrorLog {
  name: string;
  code: string | null;
  causeCode: string | null;
  message: string;
}

function readErrorCodeRecursive(err: unknown, depth = 0): string | null {
  if (!err || typeof err !== "object" || depth > 3) return null;
  const record = err as Record<string, unknown>;
  if (typeof record.code === "string" && record.code.trim()) {
    return record.code.trim();
  }
  if (Array.isArray(record.errors)) {
    for (const inner of record.errors) {
      const code = readErrorCodeRecursive(inner, depth + 1);
      if (code) return code;
    }
  }
  if (record.cause) {
    return readErrorCodeRecursive(record.cause, depth + 1);
  }
  return null;
}

function readErrorMessageRecursive(err: unknown, depth = 0): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  if (err && typeof err === "object" && depth < 3) {
    const record = err as Record<string, unknown>;
    if (Array.isArray(record.errors)) {
      for (const inner of record.errors) {
        const msg = readErrorMessageRecursive(inner, depth + 1);
        if (msg) return msg;
      }
    }
    if (record.cause) {
      return readErrorMessageRecursive(record.cause, depth + 1);
    }
  }
  return "";
}

export function sanitizeDbErrorMessage(rawMessage: string): string {
  return rawMessage
    .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, "[REDACTED_DSN]")
    .replace(/https?:\/\/[^\s"'`@]+@[^\s"'`]+/gi, "[REDACTED_URL]")
    .replace(/(password|passwd|pwd|secret|token|apikey|api_key)\s*[:=]\s*[^\s,;]+/gi, "$1=[REDACTED]")
    .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, "[REDACTED_EMAIL]")
    .replace(/\+\d{8,15}\b/g, "[REDACTED_PHONE]")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[REDACTED_IP]")
    .replace(/\[?(?:[0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}\]?/g, (match) =>
      match.includes("::") || (match.match(/:/g)?.length ?? 0) >= 3
        ? "[REDACTED_IP]"
        : match
    )
    .slice(0, 240);
}

export function formatSafeDbErrorLog(err: unknown): SafeDbErrorLog {
  if (!(err instanceof Error)) {
    return {
      name: "UnknownError",
      code: readErrorCodeRecursive(err),
      causeCode: null,
      message: sanitizeDbErrorMessage(String(err ?? "Unknown database error")),
    };
  }

  const cause = (err as { cause?: unknown }).cause;
  const rawMessage = readErrorMessageRecursive(err) || "Database error";
  return {
    name: err.name || "Error",
    code: readErrorCodeRecursive(err),
    causeCode: readErrorCodeRecursive(cause),
    message: sanitizeDbErrorMessage(rawMessage),
  };
}
