import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { toProfileTags, type ProfileTag } from "@/lib/dev/profile-tags";
import { createClient } from "@/lib/supabase/server";

const TAG_COLUMNS = "id, profile_id, label, style, position";

/**
 * The tags devs gave a profile (#33), in order. Tags are public, so this works logged out too.
 * An empty list when there are none or the query fails (tags are decoration, never a reason to
 * break a profile). Cached per request; reads cookies, so render callers inside <Suspense>.
 */
export const getProfileTags = cache(async (profileId: string): Promise<ProfileTag[]> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profile_tags")
      .select(TAG_COLUMNS)
      .eq("profile_id", profileId)
      .order("position");
    if (error) return [];
    return toProfileTags(data);
  } catch (error) {
    unstable_rethrow(error);
    return [];
  }
});

/**
 * Tags for many profiles in one query, e.g. a list of search results or followers (#29, #31).
 * Profiles without tags are missing from the map; on failure the map is empty.
 */
export async function getTagsForProfiles(profileIds: string[]): Promise<Map<string, ProfileTag[]>> {
  const result = new Map<string, ProfileTag[]>();
  const ids = [...new Set(profileIds)];
  if (ids.length === 0) return result;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profile_tags")
      .select(TAG_COLUMNS)
      .in("profile_id", ids)
      .order("position");
    if (error) return result;
    for (const row of data) {
      const tags = result.get(row.profile_id) ?? [];
      tags.push(...toProfileTags([row]));
      result.set(row.profile_id, tags);
    }
    return result;
  } catch (error) {
    unstable_rethrow(error);
    return result;
  }
}
