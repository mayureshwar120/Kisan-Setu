export interface EmailSendParams {
  email: string;
  otp: string;
  expiryMinutes: number;
}

export interface EmailSendResult {
  provider: string;
  mode: "LIVE" | "DEV_MOCK";
  messageId?: string;
}

export interface EmailOtpProvider {
  readonly name: string;
  readonly mode: "LIVE" | "DEV_MOCK";
  sendOtp(params: EmailSendParams): Promise<EmailSendResult>;
}

export class EmailProviderNotConfiguredError extends Error {
  readonly code = "EMAIL_PROVIDER_NOT_CONFIGURED";
  constructor(
    message = "Email authentication provider credentials are not configured."
  ) {
    super(message);
    this.name = "EmailProviderNotConfiguredError";
  }
}

export class EmailDeliveryError extends Error {
  readonly code = "EMAIL_DELIVERY_FAILED";
  constructor(message: string) {
    super(message);
    this.name = "EmailDeliveryError";
  }
}

/**
 * Resend transactional email API provider.
 * Required environment variables:
 * - RESEND_API_KEY
 * - AUTH_EMAIL_FROM (verified sender address, e.g. KisanSetu <noreply@yourdomain.com>)
 */
export class ResendEmailProvider implements EmailOtpProvider {
  readonly name = "resend";
  readonly mode = "LIVE" as const;

  constructor(
    private readonly config: {
      apiKey: string;
      from: string;
    },
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  async sendOtp(params: EmailSendParams): Promise<EmailSendResult> {
    const res = await this.fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: this.config.from,
        to: [params.email],
        subject: "Your KisanSetu Sign-In Verification Code",
        text: [
          `Your KisanSetu one-time verification code is: ${params.otp}`,
          "",
          `This code expires in ${params.expiryMinutes} minutes and can only be used once.`,
          "If you did not request this code, you can safely ignore this email.",
          "",
          "KisanSetu is NOT a government website and never asks for Aadhaar numbers or bank passwords.",
        ].join("\n"),
      }),
    });

    if (!res.ok) {
      throw new EmailDeliveryError(
        `Email OTP delivery failed with HTTP ${res.status}.`
      );
    }

    const data = (await res.json().catch(() => null)) as { id?: string } | null;
    return {
      provider: this.name,
      mode: this.mode,
      messageId: data?.id,
    };
  }
}

/**
 * Development-only mock email provider. Never allowed when NODE_ENV === "production".
 */
export class DevMockEmailProvider implements EmailOtpProvider {
  readonly name = "dev_mock";
  readonly mode = "DEV_MOCK" as const;

  async sendOtp(params: EmailSendParams): Promise<EmailSendResult> {
    if (process.env.NODE_ENV === "production") {
      throw new EmailProviderNotConfiguredError(
        "DevMockEmailProvider cannot be used in production."
      );
    }
    if (process.env.NODE_ENV === "development") {
      console.info(
        `[KisanSetu DEV MOCK EMAIL] To=${params.email} OTP=${params.otp} (expires in ${params.expiryMinutes}m, NO real email sent)`
      );
    }
    return {
      provider: this.name,
      mode: this.mode,
      messageId: `dev-mock-email-${Date.now()}`,
    };
  }
}

export function resolveEmailProviderStatus(
  nodeEnv: string = process.env.NODE_ENV ?? "development"
): {
  configured: boolean;
  deliveryMode: "LIVE" | "DEV_MOCK" | "UNCONFIGURED";
} {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.AUTH_EMAIL_FROM?.trim();
  if (apiKey && from) {
    return { configured: true, deliveryMode: "LIVE" };
  }
  if (nodeEnv === "production") {
    return { configured: false, deliveryMode: "UNCONFIGURED" };
  }
  return { configured: true, deliveryMode: "DEV_MOCK" };
}

export function getEmailOtpProvider(
  nodeEnv: string = process.env.NODE_ENV ?? "development"
): EmailOtpProvider {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.AUTH_EMAIL_FROM?.trim();

  if (apiKey && from) {
    return new ResendEmailProvider({ apiKey, from });
  }

  if (nodeEnv === "production") {
    throw new EmailProviderNotConfiguredError(
      "Email OTP provider credentials (RESEND_API_KEY and AUTH_EMAIL_FROM) are not configured for production."
    );
  }

  return new DevMockEmailProvider();
}
