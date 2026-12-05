import { AccountShell } from "@/components/layout/AccountShell";

export default function AccountGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AccountShell>{children}</AccountShell>;
}
