import crypto from "node:crypto";

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface GoogleIdentityProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
}

export class GoogleOAuthNotConfiguredError extends Error {
  readonly code = "GOOGLE_OAUTH_NOT_CONFIGURED";
  constructor(
    message = "Google Sign-In is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET."
  ) {
    super(message);
    this.name = "GoogleOAuthNotConfiguredError";
  }
}

export class GoogleOAuthExchangeError extends Error {
  readonly code = "GOOGLE_OAUTH_EXCHANGE_FAILED";
  constructor(message: string) {
    super(message);
    this.name = "GoogleOAuthExchangeError";
  }
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function resolveGoogleOAuthConfig(requestOrigin?: string): GoogleOAuthConfig {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new GoogleOAuthNotConfiguredError();
  }

  const configuredRedirect = process.env.GOOGLE_REDIRECT_URI?.trim();
  const baseUrl =
    process.env.APP_BASE_URL?.trim()?.replace(/\/+$/, "") ||
    requestOrigin?.replace(/\/+$/, "") ||
    "http://localhost:3000";

  return {
    clientId,
    clientSecret,
    redirectUri: configuredRedirect || `${baseUrl}/api/v1/auth/google/callback`,
  };
}

export function generatePkcePair(): {
  codeVerifier: string;
  codeChallenge: string;
} {
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  return { codeVerifier, codeChallenge };
}

export function buildGoogleAuthorizationUrl(params: {
  config: GoogleOAuthConfig;
  state: string;
  nonce: string;
  codeChallenge: string;
}): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", params.config.clientId);
  url.searchParams.set("redirect_uri", params.config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", params.state);
  url.searchParams.set("nonce", params.nonce);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  url.searchParams.set("access_type", "online");
  return url.toString();
}

export async function exchangeGoogleAuthCodeForProfile(params: {
  config: GoogleOAuthConfig;
  code: string;
  codeVerifier: string;
  expectedNonce: string;
  fetchImpl?: typeof fetch;
}): Promise<GoogleIdentityProfile> {
  const fetchFn = params.fetchImpl ?? fetch;

  const tokenRes = await fetchFn("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      code: params.code,
      client_id: params.config.clientId,
      client_secret: params.config.clientSecret,
      redirect_uri: params.config.redirectUri,
      grant_type: "authorization_code",
      code_verifier: params.codeVerifier,
    }).toString(),
  });

  if (!tokenRes.ok) {
    throw new GoogleOAuthExchangeError(
      `Google token exchange failed with HTTP ${tokenRes.status}.`
    );
  }

  const tokenData = (await tokenRes.json().catch(() => null)) as {
    access_token?: string;
    id_token?: string;
  } | null;

  if (!tokenData?.access_token) {
    throw new GoogleOAuthExchangeError("Google token response missing access_token.");
  }

  // Verify id_token audience and nonce when present
  if (tokenData.id_token) {
    const parts = tokenData.id_token.split(".");
    if (parts.length === 3 && parts[1]) {
      try {
        const claims = JSON.parse(
          Buffer.from(parts[1], "base64url").toString("utf8")
        ) as { aud?: string; nonce?: string };
        if (claims.aud && claims.aud !== params.config.clientId) {
          throw new GoogleOAuthExchangeError("Google ID token audience mismatch.");
        }
        if (claims.nonce && claims.nonce !== params.expectedNonce) {
          throw new GoogleOAuthExchangeError("Google ID token nonce mismatch.");
        }
      } catch (err) {
        if (err instanceof GoogleOAuthExchangeError) throw err;
        throw new GoogleOAuthExchangeError("Malformed Google ID token.");
      }
    }
  }

  const userInfoRes = await fetchFn(
    "https://openidconnect.googleapis.com/v1/userinfo",
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
      },
    }
  );

  if (!userInfoRes.ok) {
    throw new GoogleOAuthExchangeError(
      `Failed to fetch Google user info (HTTP ${userInfoRes.status}).`
    );
  }

  const profile = (await userInfoRes.json().catch(() => null)) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  } | null;

  if (!profile?.sub || !profile?.email) {
    throw new GoogleOAuthExchangeError(
      "Google profile response did not include required identity claims."
    );
  }

  return {
    sub: profile.sub,
    email: profile.email.trim().toLowerCase(),
    emailVerified: profile.email_verified === true,
    name: profile.name?.trim() || null,
    picture: profile.picture?.trim() || null,
  };
}
