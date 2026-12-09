"use server";

import { updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import { getStaffRole } from "@/lib/dev/access";
import { devErrorResult, NO_ROLE, SOMETHING_WRONG, type DevActionResult } from "@/lib/dev/errors";
import { hasDevPowers } from "@/lib/dev/roles";
import {
  announcementError,
  isSiteFeature,
  normalizeAnnouncement,
  SITE_FEATURE_INFO,
  type SiteFeature,
} from "@/lib/dev/site-switches";
import { SITE_SETTINGS_TAG } from "@/lib/site-settings";
import { createClient } from "@/lib/supabase/server";

/*
 * Site switches of the dev panel (#36): feature switches and the announcement banner. Owner and
 * devs only (Ryan, 2026-12-09). The role and the input are checked here and again in the
 * database function, which writes the change and its audit row in one transaction. Every change
 * clears the cached settings (`updateTag`), so it takes effect on the next request, without a
 * deploy.
 */

async function devsOnly(): Promise<boolean> {
  return hasDevPowers(await getStaffRole());
}

export async function setFeature(feature: SiteFeature, enabled: boolean): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isSiteFeature(feature) || typeof enabled !== "boolean") return SOMETHING_WRONG;
  const label = SITE_FEATURE_INFO[feature].label;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("dev_set_feature", {
      p_feature: feature,
      p_enabled: enabled,
    });
    if (error) return devErrorResult(error);
    updateTag(SITE_SETTINGS_TAG);
    if (!data) return { status: "ok", message: `${label} were already ${enabled ? "on" : "off"}.` };
    return { status: "ok", message: `${label} are now ${enabled ? "on" : "off"}.` };
  } catch (error) {
    unstable_rethrow(error);
    return SOMETHING_WRONG;
  }
}

export async function updateAnnouncement(enabled: boolean, text: string): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (typeof enabled !== "boolean" || typeof text !== "string") return SOMETHING_WRONG;
  const normalized = normalizeAnnouncement(text);
  const invalid = announcementError(enabled, normalized);
  if (invalid) return { status: "error", message: invalid, field: "text" };

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("dev_update_announcement", {
      p_enabled: enabled,
      p_text: normalized,
    });
    if (error) return devErrorResult(error, { fields: ANNOUNCEMENT_FIELDS });
    updateTag(SITE_SETTINGS_TAG);
    if (!data) return { status: "ok", message: "Nothing changed." };
    return {
      status: "ok",
      message: enabled ? "The banner is live on every page." : "The banner is hidden.",
    };
  } catch (error) {
    unstable_rethrow(error);
    return SOMETHING_WRONG;
  }
}

const ANNOUNCEMENT_FIELDS = {
  announcement_text_required: "text",
  invalid_announcement_text: "text",
};
