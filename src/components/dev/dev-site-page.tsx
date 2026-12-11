import Link from "@/components/link";

import { setFeature } from "@/app/dev/site-actions";
import { AlertIcon } from "@/components/icons";
import { Badge, Card, EmptyState } from "@/components/ui";
import { requireDev } from "@/lib/dev/access";
import { listDevAlbums } from "@/lib/dev/content";
import { getDevSiteSettings } from "@/lib/dev/dashboard";
import { formatDevDate } from "@/lib/dev/format";
import { SITE_FEATURE_INFO, SITE_FEATURES, siteFeatureOn } from "@/lib/dev/site-switches";
import { ANNIVERSARY_TYPES } from "@/lib/dates-that-matter";

import { DevActionButton } from "./dev-action";
import { DevAnnouncementForm } from "./dev-announcement-form";

/**
 * `/dev/site` (#36, owner + devs; mods get a 404): feature switches and the announcement banner.
 * Changes take effect on the next request, without a deploy, and go to the audit log. Read per
 * request (not from the public cache). Render inside the panel gate.
 */
export async function DevSitePage() {
  await requireDev();
  const [settings, albums] = await Promise.all([getDevSiteSettings(), listDevAlbums()]);
  const undated = albums?.filter(
    (album) =>
      !album.releaseDate && (ANNIVERSARY_TYPES as readonly string[]).includes(album.albumType),
  );

  return (
    <section aria-labelledby="site-heading" className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h2 id="site-heading" className="text-h3 text-foreground">
          Site switches
        </h2>
        <p className="text-muted max-w-2xl text-sm">
          Turn features off and put a message on every page, without a deploy. Every change is
          written to the audit log.
        </p>
        {settings?.updatedAt && (
          <p className="text-subtle text-xs">Last changed {formatDevDate(settings.updatedAt)}.</p>
        )}
      </div>

      {!settings ? (
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't load the site settings"
          description="Something went wrong on our side. Try again in a moment."
        />
      ) : (
        <>
          <section aria-labelledby="features-heading" className="flex flex-col gap-4">
            <h3 id="features-heading" className="text-h3 text-foreground">
              Features
            </h3>
            <ul className="flex flex-col gap-4">
              {SITE_FEATURES.map((feature) => {
                const info = SITE_FEATURE_INFO[feature];
                const on = siteFeatureOn(settings, feature);
                return (
                  <li key={feature}>
                    <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex flex-col gap-1">
                        <p className="text-foreground flex items-center gap-2 font-semibold">
                          {info.label}
                          <Badge variant={on ? "success" : "crimson"}>{on ? "On" : "Off"}</Badge>
                        </p>
                        <p className="text-muted text-sm">{info.description}</p>
                        <p className="text-subtle text-xs">When off: {info.offEffect}</p>
                        {feature === "anniversaries" && undated && undated.length > 0 && (
                          <p className="text-muted mt-1 text-sm">
                            Still without a release date:{" "}
                            {undated.map((album, i) => (
                              <span key={album.id}>
                                {i > 0 && ", "}
                                <Link
                                  href={`/dev/discography/${album.id}`}
                                  className="text-gold-300 font-semibold hover:underline focus-visible:underline"
                                >
                                  {album.title}
                                </Link>
                              </span>
                            ))}
                            .
                          </p>
                        )}
                      </div>
                      <DevActionButton
                        key={`${feature}-${on}`}
                        action={setFeature.bind(null, feature, !on)}
                        variant={on ? "outline" : "primary"}
                        className="shrink-0"
                        confirm={
                          on
                            ? {
                                title: `Turn off ${info.label.toLowerCase()}?`,
                                description: info.offEffect,
                                confirmLabel: `Turn off ${info.label.toLowerCase()}`,
                                danger: true,
                              }
                            : undefined
                        }
                      >
                        {on ? "Turn off" : "Turn on"}
                      </DevActionButton>
                    </Card>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-labelledby="announcement-heading" className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h3 id="announcement-heading" className="text-h3 text-foreground">
                Announcement banner
              </h3>
              <p className="text-muted max-w-2xl text-sm">
                A short message under the header on every page, e.g. planned maintenance or
                something that&apos;s broken. The text is kept when you hide the banner.
              </p>
            </div>
            <Card className="p-6">
              <DevAnnouncementForm
                key={settings.updatedAt ?? "default"}
                enabled={settings.announcementEnabled}
                text={settings.announcementText ?? ""}
              />
            </Card>
          </section>
        </>
      )}
    </section>
  );
}
