import type { NextRequest } from "next/server";
import type { StaffUser } from "@/types/domain";
import { ApiHttpError } from "@/lib/api/http";
import { readSessionTokenFromRequest } from "@/lib/auth/session";
import {
  getAuthenticatedSessionFromToken,
  type AuthServiceDeps,
} from "@/services/auth/authService";

export const AUTHORIZED_SOURCE_MANAGEMENT_ROLES = [
  "NATIONAL_LEAD",
  "STATE_STEWARD",
  "REVIEWER",
] as const;

export type AuthorizedSourceManagementRole =
  (typeof AUTHORIZED_SOURCE_MANAGEMENT_ROLES)[number];

export interface StaffActorContext {
  id: string;
  role: StaffUser["role"] | string;
}

export interface SourceManagementGuardOptions {
  staffActor?: StaffActorContext | null;
  nodeEnv?: string;
  requireTotpSession?: boolean;
}

export function isAuthorizedSourceManagementRole(
  role: string
): role is AuthorizedSourceManagementRole {
  return (AUTHORIZED_SOURCE_MANAGEMENT_ROLES as readonly string[]).includes(
    role
  );
}

/**
 * Enforces fail-closed access control for /api/v1/sources/* management endpoints.
 *
 * Until full staff authentication & RBAC middleware are implemented in a later stage:
 * - In production, all source management endpoints are disabled (403).
 * - In non-production environments, an explicit verified StaffActorContext with an
 *   authorized role (NATIONAL_LEAD, STATE_STEWARD, REVIEWER) is required;
 *   unauthenticated callers receive 401 and unauthorized roles receive 403.
 */
export function assertSourceManagementAccess(
  options: SourceManagementGuardOptions = {}
): StaffActorContext {
  const env = options.nodeEnv ?? process.env.NODE_ENV ?? "development";

  if (env === "production") {
    throw new ApiHttpError(
      403,
      "SOURCE_MANAGEMENT_DISABLED",
      "Source management endpoints are disabled in production until staff authentication is enabled."
    );
  }

  const actor = options.staffActor;
  if (!actor || !actor.id.trim()) {
    throw new ApiHttpError(
      401,
      "UNAUTHENTICATED",
      "Authentication is required for source management operations."
    );
  }

  if (!isAuthorizedSourceManagementRole(actor.role)) {
    throw new ApiHttpError(
      403,
      "FORBIDDEN",
      "Your staff role is not authorized for source management operations."
    );
  }

  return actor;
}

/**
 * Resolves and authorizes an admin actor from either an explicit test StaffActorContext
 * or a verified `ks_session` cookie. Enforces strict role checks (`401` unauthenticated,
 * `403` for FARMER or non-staff accounts) in both development and production.
 */
export async function resolveAdminAccess(
  request: NextRequest,
  options: SourceManagementGuardOptions & { authDeps?: AuthServiceDeps } = {}
): Promise<StaffActorContext> {
  if (options.staffActor) {
    if (!options.staffActor.id.trim()) {
      throw new ApiHttpError(
        401,
        "UNAUTHENTICATED",
        "Authentication is required for admin operations."
      );
    }
    if (!isAuthorizedSourceManagementRole(options.staffActor.role)) {
      throw new ApiHttpError(
        403,
        "FORBIDDEN",
        "Your role is not authorized to access admin features."
      );
    }
    return options.staffActor;
  }

  const token = readSessionTokenFromRequest(request);
  if (!token) {
    throw new ApiHttpError(
      401,
      "UNAUTHENTICATED",
      "Sign in with an authorized staff account to access admin features."
    );
  }

  const sessionInfo = await getAuthenticatedSessionFromToken(token, options.authDeps);
  if (!sessionInfo) {
    throw new ApiHttpError(
      401,
      "UNAUTHENTICATED",
      "Session expired or invalid. Sign in with an authorized staff account."
    );
  }

  const { user, authMethod } = sessionInfo;

  if (!isAuthorizedSourceManagementRole(user.role)) {
    throw new ApiHttpError(
      403,
      "FORBIDDEN",
      "Only authorized steward, reviewer, or lead accounts can access admin features."
    );
  }

  const env =
    options.nodeEnv ??
    options.authDeps?.nodeEnv ??
    process.env.NODE_ENV ??
    "development";
  if (
    (options.requireTotpSession || env === "production" || user.totpEnabled) &&
    authMethod !== "ADMIN_TOTP"
  ) {
    throw new ApiHttpError(
      403,
      "ADMIN_TOTP_REQUIRED",
      "Administrator accounts must sign in using Google Authenticator TOTP."
    );
  }

  return { id: user.id, role: user.role };
}
