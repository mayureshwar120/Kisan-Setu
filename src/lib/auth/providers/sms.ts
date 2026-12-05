export interface SmsSendParams {
  phoneE164: string;
  otp: string;
  expiryMinutes: number;
}

export interface SmsSendResult {
  provider: string;
  mode: "LIVE" | "DEV_MOCK";
  messageId?: string;
}

export interface SmsOtpProvider {
  readonly name: string;
  readonly mode: "LIVE" | "DEV_MOCK";
  sendOtp(params: SmsSendParams): Promise<SmsSendResult>;
}

export class SmsProviderNotConfiguredError extends Error {
  readonly code = "SMS_PROVIDER_NOT_CONFIGURED";
  constructor(message = "SMS authentication provider credentials are not configured.") {
    super(message);
    this.name = "SmsProviderNotConfiguredError";
  }
}

export class SmsDeliveryError extends Error {
  readonly code = "SMS_DELIVERY_FAILED";
  constructor(message: string) {
    super(message);
    this.name = "SmsDeliveryError";
  }
}

/**
 * MSG91 OTP API provider (India DLT-compliant transactional SMS for +91).
 * Required environment variables:
 * - MSG91_AUTH_KEY
 * - MSG91_TEMPLATE_ID (DLT-approved OTP template containing ##OTP## variable)
 * Optional:
 * - MSG91_SENDER_ID (6-char DLT header, e.g., KISANS)
 */
export class Msg91SmsProvider implements SmsOtpProvider {
  readonly name = "msg91";
  readonly mode = "LIVE" as const;

  constructor(
    private readonly config: {
      authKey: string;
      templateId: string;
      senderId?: string;
    },
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  async sendOtp(params: SmsSendParams): Promise<SmsSendResult> {
    // MSG91 expects numeric mobile without leading '+'
    const mobile = params.phoneE164.replace(/^\+/, "");
    const url = new URL("https://control.msg91.com/api/v5/otp");
    url.searchParams.set("template_id", this.config.templateId);
    url.searchParams.set("mobile", mobile);
    url.searchParams.set("otp", params.otp);
    url.searchParams.set("otp_expiry", String(params.expiryMinutes));
    if (this.config.senderId) {
      url.searchParams.set("sender", this.config.senderId);
    }

    const res = await this.fetchImpl(url.toString(), {
      method: "POST",
      headers: {
        authkey: this.config.authKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        OTP: params.otp,
        EXPIRY: params.expiryMinutes,
      }),
    });

    if (!res.ok) {
      throw new SmsDeliveryError(
        `MSG91 SMS delivery failed with HTTP ${res.status}.`
      );
    }

    const data = (await res.json().catch(() => null)) as
      | { type?: string; request_id?: string; message?: string }
      | null;
    if (data?.type === "error") {
      throw new SmsDeliveryError("MSG91 rejected the SMS OTP request.");
    }

    return {
      provider: this.name,
      mode: this.mode,
      messageId: data?.request_id,
    };
  }
}

/**
 * Twilio Programmable SMS provider (optional alternative via SMS_PROVIDER=twilio).
 * Required environment variables:
 * - TWILIO_ACCOUNT_SID
 * - TWILIO_AUTH_TOKEN
 * - TWILIO_FROM_NUMBER
 */
export class TwilioSmsProvider implements SmsOtpProvider {
  readonly name = "twilio";
  readonly mode = "LIVE" as const;

  constructor(
    private readonly config: {
      accountSid: string;
      authToken: string;
      fromNumber: string;
    },
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  async sendOtp(params: SmsSendParams): Promise<SmsSendResult> {
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
      this.config.accountSid
    )}/Messages.json`;

    const auth = Buffer.from(
      `${this.config.accountSid}:${this.config.authToken}`
    ).toString("base64");

    const body = new URLSearchParams({
      To: params.phoneE164,
      From: this.config.fromNumber,
      Body: `Your KisanSetu verification code is ${params.otp}. It expires in ${params.expiryMinutes} minutes. Never share this code with anyone.`,
    });

    const res = await this.fetchImpl(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });

    if (!res.ok) {
      throw new SmsDeliveryError(
        `Twilio SMS delivery failed with HTTP ${res.status}.`
      );
    }

    const data = (await res.json().catch(() => null)) as { sid?: string } | null;
    return {
      provider: this.name,
      mode: this.mode,
      messageId: data?.sid,
    };
  }
}

/**
 * Development-only mock SMS provider. Never allowed when NODE_ENV === "production".
 */
export class DevMockSmsProvider implements SmsOtpProvider {
  readonly name = "dev_mock";
  readonly mode = "DEV_MOCK" as const;

  async sendOtp(params: SmsSendParams): Promise<SmsSendResult> {
    if (process.env.NODE_ENV === "production") {
      throw new SmsProviderNotConfiguredError(
        "DevMockSmsProvider cannot be used in production."
      );
    }
    if (process.env.NODE_ENV === "development") {
      // Development-only console notice; never runs in production
      console.info(
        `[KisanSetu DEV MOCK SMS] Phone=${params.phoneE164} OTP=${params.otp} (expires in ${params.expiryMinutes}m, NO real SMS sent)`
      );
    }
    return {
      provider: this.name,
      mode: this.mode,
      messageId: `dev-mock-sms-${Date.now()}`,
    };
  }
}

export function resolveSmsProviderStatus(
  nodeEnv: string = process.env.NODE_ENV ?? "development"
): {
  configured: boolean;
  providerName: string;
  deliveryMode: "LIVE" | "DEV_MOCK" | "UNCONFIGURED";
} {
  const preferred = process.env.SMS_PROVIDER?.trim().toLowerCase();
  const msg91Key = process.env.MSG91_AUTH_KEY?.trim();
  const msg91Template = process.env.MSG91_TEMPLATE_ID?.trim();
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim();

  if (preferred === "twilio" && twilioSid && twilioToken && twilioFrom) {
    return { configured: true, providerName: "twilio", deliveryMode: "LIVE" };
  }
  if (msg91Key && msg91Template) {
    return { configured: true, providerName: "msg91", deliveryMode: "LIVE" };
  }
  if (twilioSid && twilioToken && twilioFrom) {
    return { configured: true, providerName: "twilio", deliveryMode: "LIVE" };
  }
  if (nodeEnv === "production") {
    return {
      configured: false,
      providerName: preferred || "msg91",
      deliveryMode: "UNCONFIGURED",
    };
  }
  return {
    configured: true,
    providerName: "dev_mock",
    deliveryMode: "DEV_MOCK",
  };
}

export function getSmsOtpProvider(
  nodeEnv: string = process.env.NODE_ENV ?? "development"
): SmsOtpProvider {
  const preferred = process.env.SMS_PROVIDER?.trim().toLowerCase();
  const msg91Key = process.env.MSG91_AUTH_KEY?.trim();
  const msg91Template = process.env.MSG91_TEMPLATE_ID?.trim();
  const msg91Sender = process.env.MSG91_SENDER_ID?.trim();

  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim();

  if (preferred === "twilio" && twilioSid && twilioToken && twilioFrom) {
    return new TwilioSmsProvider({
      accountSid: twilioSid,
      authToken: twilioToken,
      fromNumber: twilioFrom,
    });
  }

  if (msg91Key && msg91Template) {
    return new Msg91SmsProvider({
      authKey: msg91Key,
      templateId: msg91Template,
      senderId: msg91Sender || undefined,
    });
  }

  if (twilioSid && twilioToken && twilioFrom) {
    return new TwilioSmsProvider({
      accountSid: twilioSid,
      authToken: twilioToken,
      fromNumber: twilioFrom,
    });
  }

  if (nodeEnv === "production") {
    throw new SmsProviderNotConfiguredError(
      "SMS OTP provider credentials (MSG91_AUTH_KEY/MSG91_TEMPLATE_ID or Twilio) are not configured for production."
    );
  }

  return new DevMockSmsProvider();
}
