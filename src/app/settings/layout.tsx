import { LogOutButton } from "@/components/auth/logout-button";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { SettingsNav } from "@/components/settings/settings-nav";

/**
 * Account settings (#37): sidebar with Security, Privacy and Listening data, one page each. The
 * layout itself reads no session; every page checks it inside its own <Suspense>.
 */
export default function SettingsLayout({ children }: LayoutProps<"/settings">) {
  return (
    <Container className="py-12">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
        <PageHeader
          eyebrow="Your corner"
          title="Account settings"
          description="How you log in, who sees your stats and the listening data your stats are built from."
        />
        <div className="grid grid-cols-1 gap-8 md:grid-cols-[15rem_minmax(0,1fr)] md:items-start">
          <SettingsNav footer={<LogOutButton variant="ghost" size="md" className="w-full" />} />
          <div className="min-w-0">{children}</div>
        </div>
      </div>
    </Container>
  );
}
