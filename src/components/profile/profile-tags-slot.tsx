import { getProfileTags } from "@/lib/profile/tags";

import { ProfileTagList } from "./profile-tags";

/** Loads and shows a profile's tags (header slot). Render inside <Suspense> (reads cookies). */
export async function ProfileTags({ profileId }: { profileId: string }) {
  const tags = await getProfileTags(profileId);
  return <ProfileTagList tags={tags} />;
}
