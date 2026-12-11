import Link from "@/components/link";
import { redirect } from "next/navigation";

import { DeleteAccount } from "@/components/account/delete-account";
import { EmailForm } from "@/components/account/email-form";
import { PasswordForm } from "@/components/account/password-form";
import { FormAlert } from "@/components/auth/form-alert";
import { buttonClasses } from "@/components/ui";
import { getMyAccount } from "@/lib/account/account";
import { ACCOUNT_SETTINGS_HREF, type EmailNotice } from "@/lib/settings";

import { LegacyHashRedirect } from "./legacy-hash-redirect";
import { SettingsLoadError, SettingsSkeleton } from "./settings-states";

const LOGIN_HREF = `/login?next=${ACCOUNT_SETTINGS_HREF}`;

const NOTICES: Record<Exclude<EmailNotice, null>, { tone: "success" | "error"; text: string }> = {
  changed: {
    tone: "success",
    text: "Your email address is changed. From now on you log in with the new one.",
  },
  "confirm-other": {
    tone: "success",
    text: "One link confirmed. To finish the change, also click the link we sent to your other email address.",
  },
  "link-expired": {
    tone: "error",
    text: "This email change link has expired or was already used. Start the change again from your account settings.",
  },
};

function Notice({ notice }: { notice: Exclude<EmailNotice, null> }) {
  return <FormAlert tone={NOTICES[notice].tone}>{NOTICES[notice].text}</FormAlert>;
}

/**
 * Settings > Security (#37, the forms are #18's): email, password and the Danger Line with
 * Delete account. Shows the `?email=` notices from email change links. Reads cookies, so render
 * it inside <Suspense>. Logged-out visitors go to the login page and come back here.
 */
export async function SecuritySettings({ notice }: { notice: Promise<EmailNotice> }) {
  const [result, emailNotice] = await Promise.all([getMyAccount(), notice]);

  if (result.status === "logged-out") {
    // An email change link opened in a browser where you're not logged in.
    if (emailNotice) {
      return (
        <div className="flex flex-col gap-5">
          <Notice notice={emailNotice} />
          <div>
            <Link href={LOGIN_HREF} className={buttonClasses()}>
              Log in
            </Link>
          </div>
        </div>
      );
    }
    redirect(LOGIN_HREF);
  }

  if (result.status === "error") return <SettingsLoadError what="your account" />;

  const { account } = result;

  return (
    <div className="flex flex-col gap-8">
      <LegacyHashRedirect />
      {emailNotice && <Notice notice={emailNotice} />}
      <EmailForm email={account.email} newEmail={account.newEmail} />
      <PasswordForm />
      <DangerLine username={account.username} />
    </div>
  );
}

/** "Danger Line" (Ryan's name, after the City of Evil song): the part you can't take back. */
function DangerLine({ username }: { username: string }) {
  return (
    <section
      id="danger-line"
      aria-labelledby="danger-line-heading"
      className="flex scroll-mt-24 flex-col gap-4"
    >
      <div className="flex items-center gap-4">
        <h2 id="danger-line-heading" className="text-h3 text-crimson-300 shrink-0">
          Danger Line
        </h2>
        <div
          aria-hidden="true"
          className="via-crimson-700 from-crimson-500 h-px flex-1 bg-linear-to-r to-transparent"
        />
      </div>
      <p className="text-muted text-sm">Past this line, nothing can be undone.</p>
      <DeleteAccount username={username} />
    </section>
  );
}

export function SecuritySettingsSkeleton() {
  return <SettingsSkeleton cards={[3, 4, 2]} />;
}
