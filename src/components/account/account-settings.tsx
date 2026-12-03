import Link from "next/link";
import { redirect } from "next/navigation";

import { FormAlert } from "@/components/auth/form-alert";
import { AlertIcon } from "@/components/icons";
import { buttonClasses, Card, EmptyState, Skeleton } from "@/components/ui";
import { getMyAccount } from "@/lib/account/account";

import { DeleteAccount } from "./delete-account";
import { DeleteListeningData } from "./delete-listening-data";
import { EmailForm } from "./email-form";
import { PasswordForm } from "./password-form";

/** `?email=` values set by /auth/confirm after an email change link (#18). */
export type EmailNotice = "changed" | "confirm-other" | "link-expired" | null;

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
 * Account settings (#18): email, password, deleting your listening data (#28) and deleting the
 * account. Reads cookies, so render it
 * inside <Suspense>. Logged-out visitors go to the login page and come back here.
 */
export async function AccountSettings({ notice }: { notice: Promise<EmailNotice> }) {
  const [result, emailNotice] = await Promise.all([getMyAccount(), notice]);

  if (result.status === "logged-out") {
    // An email change link opened in a browser where you're not logged in.
    if (emailNotice) {
      return (
        <div className="flex flex-col gap-5">
          <Notice notice={emailNotice} />
          <div>
            <Link href="/login?next=/account" className={buttonClasses()}>
              Log in
            </Link>
          </div>
        </div>
      );
    }
    redirect("/login?next=/account");
  }

  if (result.status === "error") {
    return (
      <EmptyState
        icon={<AlertIcon />}
        title="Couldn't load your account"
        description="Something went wrong on our side. Please try again in a moment."
        action={
          <Link href="/profile" className={buttonClasses({ variant: "outline" })}>
            Back to my profile
          </Link>
        }
      />
    );
  }

  const { account } = result;

  return (
    <div className="flex flex-col gap-8">
      {emailNotice && <Notice notice={emailNotice} />}
      <EmailForm email={account.email} newEmail={account.newEmail} />
      <PasswordForm />
      <DeleteListeningData />
      <DeleteAccount username={account.username} />
    </div>
  );
}

export function AccountSettingsSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true">
      {[3, 4, 2, 2].map((rows, index) => (
        <Card key={index} className="flex flex-col gap-5 p-6">
          <Skeleton className="h-6 w-40" />
          {Array.from({ length: rows }, (_, row) => (
            <Skeleton key={row} className="h-10" />
          ))}
          <Skeleton className="h-10 w-40" />
        </Card>
      ))}
    </div>
  );
}
