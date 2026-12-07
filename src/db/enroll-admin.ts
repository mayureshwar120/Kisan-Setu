import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import "@/config/env";
import { closeDb } from "./index";
import {
  AUTHORIZED_SOURCE_MANAGEMENT_ROLES,
  isAuthorizedSourceManagementRole,
} from "@/lib/api/staffGuard";
import {
  confirmAdminTotpEnrollment,
  startAdminTotpEnrollment,
} from "@/services/auth/adminTotpService";

interface CliArgs {
  email?: string;
  role?: string;
  name?: string;
  reset: boolean;
}

function parseCliArgs(argv: string[]): CliArgs {
  const args: CliArgs = { reset: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (token === "--email" && argv[i + 1]) {
      args.email = argv[++i];
    } else if (token.startsWith("--email=")) {
      args.email = token.slice("--email=".length);
    } else if (token === "--role" && argv[i + 1]) {
      args.role = argv[++i];
    } else if (token.startsWith("--role=")) {
      args.role = token.slice("--role=".length);
    } else if (token === "--name" && argv[i + 1]) {
      args.name = argv[++i];
    } else if (token.startsWith("--name=")) {
      args.name = token.slice("--name=".length);
    } else if (token === "--reset") {
      args.reset = true;
    }
  }
  return args;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));

  if (!args.email || !args.role) {
    console.error(
      "Usage: npm run admin:enroll -- --email <admin@domain> --role <NATIONAL_LEAD|STATE_STEWARD|REVIEWER> [--name \"Full Name\"] [--reset]"
    );
    process.exitCode = 1;
    return;
  }

  const normalizedRole = args.role.trim().toUpperCase();
  if (!isAuthorizedSourceManagementRole(normalizedRole)) {
    console.error(
      `Invalid role "${args.role}". Allowed roles: ${AUTHORIZED_SOURCE_MANAGEMENT_ROLES.join(", ")}`
    );
    process.exitCode = 1;
    return;
  }

  if (!process.env.DATABASE_URL?.trim()) {
    console.error("DATABASE_URL must be configured in .env.local or environment.");
    process.exitCode = 1;
    return;
  }

  if (!process.env.ADMIN_TOTP_ENCRYPTION_KEY?.trim()) {
    console.error(
      "ADMIN_TOTP_ENCRYPTION_KEY must be configured in .env.local or environment (e.g. `openssl rand -hex 32`)."
    );
    process.exitCode = 1;
    return;
  }

  const enrollment = await startAdminTotpEnrollment({
    email: args.email,
    displayName: args.name ?? null,
    role: normalizedRole,
    enrolledBy: "CLI_BOOTSTRAP",
    allowReenroll: args.reset,
  });

  console.log("\n=== KisanSetu Administrator TOTP Enrollment ===");
  console.log(`Account: ${enrollment.email}`);
  console.log(`Role:    ${enrollment.role}`);
  console.log("\nScan this QR code with Google Authenticator:\n");
  console.log(enrollment.qrTerminal);
  console.log(`\nManual Setup Key: ${enrollment.manualKey}`);
  console.log(`otpauth URI:      ${enrollment.otpauthUri}\n`);

  const rl = readline.createInterface({ input, output });
  try {
    let confirmed = false;
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const code = (
        await rl.question(
          `Enter the 6-digit code from Google Authenticator (attempt ${attempt}/5): `
        )
      ).trim();

      try {
        const res = await confirmAdminTotpEnrollment({
          userId: enrollment.userId,
          code,
        });

        console.log("\n[OK] Administrator TOTP enrollment confirmed and enabled.");
        console.log("\nSave these one-time recovery codes in a secure offline location.");
        console.log("They will NEVER be displayed again:\n");
        for (const rc of res.recoveryCodes) {
          console.log(`  - ${rc}`);
        }
        console.log("");
        confirmed = true;
        break;
      } catch (err) {
        console.error(
          err instanceof Error ? err.message : "Invalid verification code."
        );
      }
    }

    if (!confirmed) {
      console.error(
        "\nEnrollment was NOT confirmed. TOTP remains disabled for this account until confirmed."
      );
      process.exitCode = 1;
    }
  } finally {
    rl.close();
  }
}

main()
  .catch((err) => {
    console.error(
      "Admin enrollment failed:",
      err instanceof Error ? err.message : err
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb().catch(() => undefined);
  });
