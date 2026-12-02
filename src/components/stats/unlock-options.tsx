import type { ReactNode } from "react";

import { CheckIcon, ClockIcon, DownloadIcon, RadioIcon } from "@/components/icons";
import { Badge, buttonClasses, Card } from "@/components/ui";

type Option = {
  id: string;
  icon: ReactNode;
  title: string;
  badge: ReactNode;
  description: string;
  points: string[];
  href: string;
  linkLabel: string;
  upload?: boolean;
  /** Primary action next to the guide link, e.g. "Connect ListenBrainz" (#22). */
  action?: ReactNode;
};

/** The two ways to unlock /stats (#19), each linking to its guide further down the page. */
export function UnlockOptions({
  spotifyBadge,
  canUpload = false,
  listenBrainzBadge,
  listenBrainzAction,
}: {
  spotifyBadge?: ReactNode;
  /** Logged in: the Spotify card also links to the upload (#20). */
  canUpload?: boolean;
  listenBrainzBadge?: ReactNode;
  /** "Connect ListenBrainz" when logged in and not connected yet (#22). */
  listenBrainzAction?: ReactNode;
}) {
  const options: Option[] = [
    {
      id: "spotify",
      icon: <DownloadIcon />,
      title: "Upload your Spotify history",
      badge: spotifyBadge ?? <Badge variant="gold">Exact</Badge>,
      description:
        "Ask Spotify for your Extended Streaming History and upload the file. The most complete option.",
      points: [
        "Every play since you created your account",
        "Exact minutes, including skips",
        "Spotify needs up to 30 days to send it",
      ],
      href: "#spotify-guide",
      linkLabel: "How to request it",
      upload: canUpload,
    },
    {
      id: "listenbrainz",
      icon: <RadioIcon />,
      title: "Connect ListenBrainz",
      badge: listenBrainzBadge ?? <Badge>Automatic</Badge>,
      description:
        "Link Spotify to ListenBrainz (free) and connect it here. Your stats keep updating by themselves.",
      points: [
        "Updates automatically from now on",
        "Minutes are an estimate (plays × song length)",
        "Works next to the Spotify file",
      ],
      href: "#listenbrainz-guide",
      linkLabel: "How to set it up",
      action: listenBrainzAction,
    },
  ];

  return (
    <ul className="grid gap-5 md:grid-cols-2">
      {options.map((option) => (
        <li key={option.id}>
          <Card className="flex h-full flex-col gap-4 p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="border-gold-700 bg-gold-900 text-gold-300 flex size-11 items-center justify-center rounded-full border [&>svg]:size-5">
                {option.icon}
              </div>
              {option.badge}
            </div>
            <div className="flex flex-col gap-1.5">
              <h3 className="text-h3 text-foreground">{option.title}</h3>
              <p className="text-muted text-sm">{option.description}</p>
            </div>
            <ul className="flex flex-col gap-2 text-sm">
              {option.points.map((point, index) => (
                <li key={point} className="text-muted flex gap-2">
                  {option.id === "spotify" && index === 2 ? (
                    <ClockIcon className="text-gold-400 mt-0.5 size-4 shrink-0" />
                  ) : (
                    <CheckIcon className="text-gold-400 mt-0.5 size-4 shrink-0" />
                  )}
                  {point}
                </li>
              ))}
            </ul>
            <div className="mt-auto flex flex-wrap gap-3 pt-2">
              {option.upload && (
                <a href="#spotify-upload" className={buttonClasses({ size: "sm" })}>
                  Upload my file
                </a>
              )}
              {option.action}
              <a href={option.href} className={buttonClasses({ variant: "outline", size: "sm" })}>
                {option.linkLabel}
              </a>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
