import { cn } from "@/lib/cn";
import {
  PROFILE_TAG_STYLE_CLASSES,
  type ProfileTag,
  type ProfileTagStyle,
} from "@/lib/dev/profile-tags";

/**
 * One profile tag (#33): a pill with the text a dev typed, in one of the theme styles. Kept in
 * the casing it was typed in (unlike badges, which are uppercase).
 */
export function ProfileTagPill({
  label,
  style,
  size = "md",
  className,
}: {
  label: string;
  style: ProfileTagStyle;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center rounded-full border font-semibold break-words",
        size === "sm" ? "px-2 py-px text-[0.6875rem]" : "px-2.5 py-0.5 text-xs",
        PROFILE_TAG_STYLE_CLASSES[style],
        className,
      )}
    >
      {label}
    </span>
  );
}

/** A profile's tags as a list; nothing when there are none. */
export function ProfileTagList({
  tags,
  size,
  className,
}: {
  tags: ProfileTag[];
  size?: "sm" | "md";
  className?: string;
}) {
  if (tags.length === 0) return null;
  return (
    <ul aria-label="Tags" className={cn("flex flex-wrap items-center gap-2", className)}>
      {tags.map((tag) => (
        <li key={tag.id} className="flex max-w-full">
          <ProfileTagPill label={tag.label} style={tag.style} size={size} />
        </li>
      ))}
    </ul>
  );
}
