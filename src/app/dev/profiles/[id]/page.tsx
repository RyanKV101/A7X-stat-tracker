import type { Metadata } from "next";

import { DevProfileTags } from "@/components/dev/dev-profile-tags";

export const metadata: Metadata = { title: "Profile tags · Dev panel" };

/** `/dev/profiles/<id>` (#33): edit one profile's tags. By id, since usernames can change. */
export default async function DevProfilePage({ params }: PageProps<"/dev/profiles/[id]">) {
  const { id } = await params;
  return <DevProfileTags profileId={id} />;
}
