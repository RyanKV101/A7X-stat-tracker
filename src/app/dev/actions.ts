"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import { getStaffRole } from "@/lib/dev/access";
import {
  normalizeProfileTagLabel,
  profileTagLabelError,
  toProfileTags,
  toProfileTagStyle,
  type ProfileTag,
} from "@/lib/dev/profile-tags";
import { isProfileId } from "@/lib/profile/profile";
import { createClient } from "@/lib/supabase/server";

export type TagActionResult =
  | { status: "ok"; tags: ProfileTag[]; message: string }
  | {
      status: "error";
      message: string;
      /** Set when the label is what's wrong, so the form can mark the field. */
      field?: "label";
      /** The current list, when the error means the editor was out of date. */
      tags?: ProfileTag[];
    };

const NOT_A_DEV: TagActionResult = {
  status: "error",
  message: "Only the team can change tags. If you were on it, your role has been removed.",
};
const SOMETHING_WRONG: TagActionResult = {
  status: "error",
  message: "Something went wrong on our side. Please try again in a moment.",
};

/*
 * Tag actions (#33; since #34 for every staff role). Each one checks the role first (fail early with a clear message), checks
 * the input, then calls a dev_* database function, which checks the role again, makes the change
 * and writes the audit log row in one transaction. So the role check, the change and the log
 * can't be skipped by calling the API directly.
 */

export async function addProfileTag(
  profileId: string,
  rawLabel: string,
  rawStyle: string,
): Promise<TagActionResult> {
  if (!(await getStaffRole())) return NOT_A_DEV;
  if (!isProfileId(profileId)) return { status: "error", message: "This profile doesn't exist." };
  const label = normalizeProfileTagLabel(rawLabel);
  const labelError = profileTagLabelError(label);
  if (labelError) return { status: "error", message: labelError, field: "label" };
  const style = toProfileTagStyle(rawStyle);
  if (!style) return { status: "error", message: "Pick one of the styles." };

  return run(profileId, label, (supabase) =>
    supabase.rpc("dev_add_profile_tag", {
      p_profile_id: profileId,
      p_label: label,
      p_style: style,
    }),
  );
}

export async function updateProfileTag(
  profileId: string,
  tagId: number,
  rawLabel: string,
  rawStyle: string,
): Promise<TagActionResult> {
  if (!(await getStaffRole())) return NOT_A_DEV;
  if (!isProfileId(profileId) || !Number.isSafeInteger(tagId)) return SOMETHING_WRONG;
  const label = normalizeProfileTagLabel(rawLabel);
  const labelError = profileTagLabelError(label);
  if (labelError) return { status: "error", message: labelError, field: "label" };
  const style = toProfileTagStyle(rawStyle);
  if (!style) return { status: "error", message: "Pick one of the styles." };

  return run(profileId, label, (supabase) =>
    supabase.rpc("dev_update_profile_tag", { p_tag_id: tagId, p_label: label, p_style: style }),
  );
}

export async function removeProfileTag(profileId: string, tagId: number): Promise<TagActionResult> {
  if (!(await getStaffRole())) return NOT_A_DEV;
  if (!isProfileId(profileId) || !Number.isSafeInteger(tagId)) return SOMETHING_WRONG;
  return run(profileId, null, (supabase) =>
    supabase.rpc("dev_remove_profile_tag", { p_tag_id: tagId }),
  );
}

/** `tagIds` = every tag of the profile in the new order. */
export async function reorderProfileTags(
  profileId: string,
  tagIds: number[],
): Promise<TagActionResult> {
  if (!(await getStaffRole())) return NOT_A_DEV;
  if (
    !isProfileId(profileId) ||
    !Array.isArray(tagIds) ||
    !tagIds.every((id) => Number.isSafeInteger(id))
  ) {
    return SOMETHING_WRONG;
  }
  return run(profileId, null, (supabase) =>
    supabase.rpc("dev_reorder_profile_tags", { p_profile_id: profileId, p_tag_ids: tagIds }),
  );
}

type Supabase = Awaited<ReturnType<typeof createClient>>;
type TagRows = { id: number; label: string; style: string; position: number }[];
type RpcResult = PromiseLike<{
  data: TagRows | null;
  error: { code?: string; message?: string } | null;
}>;

async function run(
  profileId: string,
  label: string | null,
  call: (supabase: Supabase) => RpcResult,
): Promise<TagActionResult> {
  try {
    const supabase = await createClient();
    const { data, error } = await call(supabase);
    if (error) return toError(error, label, () => currentTags(supabase, profileId));

    // Tags show on /profile and /u/<username>; both read them per request, this drops the
    // client-side router cache so the change shows when navigating there.
    revalidatePath("/profile");
    revalidatePath("/u/[username]", "page");
    return { status: "ok", tags: toProfileTags(data), message: "Tags saved." };
  } catch (error) {
    unstable_rethrow(error);
    return SOMETHING_WRONG;
  }
}

async function toError(
  error: { code?: string; message?: string },
  label: string | null,
  reload: () => Promise<ProfileTag[] | undefined>,
): Promise<TagActionResult> {
  switch (error.code) {
    case "42501":
      return NOT_A_DEV;
    case "23505":
      return {
        status: "error",
        message: `This profile already has a tag called “${label ?? ""}”.`,
        field: "label",
      };
    case "23514":
      return { status: "error", message: "That text can't be used for a tag.", field: "label" };
    case "P0001":
    case "P0002":
      break;
    default:
      return SOMETHING_WRONG;
  }

  switch (error.message) {
    case "profile_not_found":
      return { status: "error", message: "This profile doesn't exist anymore." };
    case "tag_limit":
      return {
        status: "error",
        message: "This profile already has 6 tags. Remove one first.",
        tags: await reload(),
      };
    case "tag_not_found":
      return {
        status: "error",
        message: "That tag was already removed. Here's the current list.",
        tags: await reload(),
      };
    case "tag_list_changed":
      return {
        status: "error",
        message: "The tags changed in the meantime. Here's the current list.",
        tags: await reload(),
      };
    default:
      return SOMETHING_WRONG;
  }
}

async function currentTags(supabase: Supabase, profileId: string) {
  const { data, error } = await supabase
    .from("profile_tags")
    .select("id, label, style, position")
    .eq("profile_id", profileId)
    .order("position");
  return error ? undefined : toProfileTags(data);
}
