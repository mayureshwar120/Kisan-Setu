export type ExternalSourceSystem =
  | "MYSCHEME"
  | "MAHARASHTRA_GR"
  | "DATA_GOV_IN"
  | "API_SETU"
  | "MANUAL";

export class GovernmentIntegrationError extends Error {
  readonly code: string;
  readonly sourceSystem: ExternalSourceSystem;
  readonly statusCode?: number;
  readonly retryable: boolean;

  constructor(options: {
    code: string;
    message: string;
    sourceSystem: ExternalSourceSystem;
    statusCode?: number;
    retryable?: boolean;
  }) {
    super(options.message);
    this.name = "GovernmentIntegrationError";
    this.code = options.code;
    this.sourceSystem = options.sourceSystem;
    this.statusCode = options.statusCode;
    this.retryable = options.retryable ?? false;
  }
}

export class MissingSourceCredentialsError extends GovernmentIntegrationError {
  readonly missingEnvVars: string[];

  constructor(sourceSystem: ExternalSourceSystem, missingEnvVars: string[]) {
    super({
      code: "MISSING_SOURCE_CREDENTIALS",
      message: `${sourceSystem} integration is not authorized/configured. Required server environment variables are missing.`,
      sourceSystem,
      statusCode: 503,
      retryable: false,
    });
    this.name = "MissingSourceCredentialsError";
    this.missingEnvVars = missingEnvVars;
  }
}

export class SourceAuthorizationError extends GovernmentIntegrationError {
  constructor(
    sourceSystem: ExternalSourceSystem,
    statusCode: number,
    message = "Government source API rejected authentication or authorization."
  ) {
    super({
      code: "SOURCE_AUTHORIZATION_FAILED",
      message,
      sourceSystem,
      statusCode,
      retryable: false,
    });
    this.name = "SourceAuthorizationError";
  }
}

export class SourceRateLimitError extends GovernmentIntegrationError {
  readonly retryAfterMs: number;

  constructor(
    sourceSystem: ExternalSourceSystem,
    retryAfterMs = 1000,
    message = "Government source API rate limit reached."
  ) {
    super({
      code: "SOURCE_RATE_LIMITED",
      message,
      sourceSystem,
      statusCode: 429,
      retryable: true,
    });
    this.name = "SourceRateLimitError";
    this.retryAfterMs = retryAfterMs;
  }
}

export class SourceTimeoutError extends GovernmentIntegrationError {
  constructor(sourceSystem: ExternalSourceSystem, timeoutMs: number) {
    super({
      code: "SOURCE_TIMEOUT",
      message: `${sourceSystem} request timed out after ${timeoutMs}ms.`,
      sourceSystem,
      statusCode: 504,
      retryable: true,
    });
    this.name = "SourceTimeoutError";
  }
}

export class SourceResponseValidationError extends GovernmentIntegrationError {
  readonly validationIssues: { path: string; message: string }[];

  constructor(
    sourceSystem: ExternalSourceSystem,
    issues: { path: string; message: string }[]
  ) {
    super({
      code: "INVALID_SOURCE_PAYLOAD",
      message: `${sourceSystem} returned a payload that failed schema validation.`,
      sourceSystem,
      statusCode: 502,
      retryable: false,
    });
    this.name = "SourceResponseValidationError";
    this.validationIssues = issues;
  }
}

export class UnofficialSourceRejectedError extends GovernmentIntegrationError {
  readonly rejectedUrl: string;

  constructor(sourceSystem: ExternalSourceSystem, rejectedUrl: string) {
    super({
      code: "UNOFFICIAL_SOURCE_REJECTED",
      message: `Rejected non-official source URL for ${sourceSystem}. Only authorized official government portals are permitted.`,
      sourceSystem,
      statusCode: 422,
      retryable: false,
    });
    this.name = "UnofficialSourceRejectedError";
    this.rejectedUrl = rejectedUrl;
  }
}

export class AutoVerificationForbiddenError extends Error {
  readonly code = "AUTO_VERIFICATION_FORBIDDEN";
  constructor() {
    super(
      "Imported government records cannot be automatically marked VERIFIED. All imports must enter UNVERIFIED or UNDER_REVIEW."
    );
    this.name = "AutoVerificationForbiddenError";
  }
}

/**
 * Strips any potential API key / token query parameters or secret headers from messages.
 */
export function sanitizeIntegrationMessage(message: string): string {
  return message
    .replace(/(api[_-]?key|x-api-key|token|secret|password)=([^&\s]+)/gi, "$1=[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]");
}
