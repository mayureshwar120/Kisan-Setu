import type { NextRequest, NextResponse } from "next/server";
import {
  getAuthSessionSecret,
  signPayloadToken,
  verifySignedPayloadToken,
} from "@/lib/auth/crypto";

export const SESSION_COOKIE_NAME = "ks_session";
export const OAUTH_TX_COOKIE_NAME = "ks_oauth_tx";
export const SESSION_TTL_SECONDS = 14 * 24 * 60 * 60; // 14 days
export const OAUTH_TX_TTL_SECONDS = 10 * 60; // 10 minutes

export interface OAuthTransactionState {
  state: string;
  nonce: string;
  codeVerifier: string;
  mode: "login" | "link";
  nextPath: string;
  linkUserId?: string;
  exp: number;
}

export function getClientIpFromRequest(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "127.0.0.1";
}

export function getUserAgentFromRequest(request: Request): string | null {
  const ua = request.headers.get("user-agent")?.trim();
  return ua ? ua.slice(0, 512) : null;
}

export function readSessionTokenFromRequest(request: NextRequest): string | null {
  const cookieVal = request.cookies.get(SESSION_COOKIE_NAME)?.value?.trim();
  return cookieVal && cookieVal.length >= 16 ? cookieVal : null;
}

export function attachSessionCookie(
  response: NextResponse,
  rawToken: string,
  expiresAt: Date,
  nodeEnv: string = process.env.NODE_ENV ?? "development"
): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: rawToken,
    httpOnly: true,
    sameSite: "lax",
    secure: nodeEnv === "production",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(
  response: NextResponse,
  nodeEnv: string = process.env.NODE_ENV ?? "development"
): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: nodeEnv === "production",
    path: "/",
    maxAge: 0,
  });
}

export function attachOAuthTxCookie(
  response: NextResponse,
  tx: Omit<OAuthTransactionState, "exp">,
  nodeEnv: string = process.env.NODE_ENV ?? "development"
): void {
  const secret = getAuthSessionSecret(nodeEnv);
  const exp = Math.floor(Date.now() / 1000) + OAUTH_TX_TTL_SECONDS;
  const signed = signPayloadToken({ ...tx, exp }, secret);
  response.cookies.set({
    name: OAUTH_TX_COOKIE_NAME,
    value: signed,
    httpOnly: true,
    sameSite: "lax",
    secure: nodeEnv === "production",
    path: "/",
    maxAge: OAUTH_TX_TTL_SECONDS,
  });
}

export function readAndVerifyOAuthTxCookie(
  request: NextRequest,
  nodeEnv: string = process.env.NODE_ENV ?? "development"
): OAuthTransactionState | null {
  const raw = request.cookies.get(OAUTH_TX_COOKIE_NAME)?.value;
  if (!raw) return null;
  const secret = getAuthSessionSecret(nodeEnv);
  const parsed = verifySignedPayloadToken<
    OAuthTransactionState & Record<string, unknown>
  >(raw, secret);
  if (!parsed) return null;
  if (typeof parsed.exp !== "number" || parsed.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  if (!parsed.state || !parsed.nonce || !parsed.codeVerifier) {
    return null;
  }
  return parsed;
}

export function clearOAuthTxCookie(
  response: NextResponse,
  nodeEnv: string = process.env.NODE_ENV ?? "development"
): void {
  response.cookies.set({
    name: OAUTH_TX_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: nodeEnv === "production",
    path: "/",
    maxAge: 0,
  });
}
