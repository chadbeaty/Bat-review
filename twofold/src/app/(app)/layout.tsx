import { AppShell } from "@/components/AppShell";
import { HouseholdBoot } from "@/components/household";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <HouseholdBoot>
      <AppShell>{children}</AppShell>
    </HouseholdBoot>
  );
}
