import type { Metadata } from "next";

import { DevUserPage } from "@/components/dev/dev-user-page";

export const metadata: Metadata = { title: "User · Dev panel" };

/**
 * `/dev/profiles/<id>` (#33 tags, #34 the user page): one user's account, profile, special title,
 * tags and listening data. By id, since usernames can change.
 */
export default async function DevProfilePage({ params }: PageProps<"/dev/profiles/[id]">) {
  const { id } = await params;
  return <DevUserPage userId={id} />;
}
