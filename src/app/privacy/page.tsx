import type { Metadata } from "next";
import Link from "@/components/link";
import type { ReactNode } from "react";

import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { ExternalLink } from "@/components/stats/external-link";
import { Card } from "@/components/ui";
import { PRIVACY_CONTACT_EMAIL, PRIVACY_POLICY_UPDATED } from "@/lib/privacy";

export const metadata: Metadata = {
  title: "Privacy and credits",
  description:
    "What the A7X Stat Tracker stores about you, why, who processes it and how to delete it, plus where our data comes from.",
};

const SECTIONS = [
  { id: "who", title: "Who runs this site" },
  { id: "what", title: "What we store and why" },
  { id: "not-stored", title: "What we don't do" },
  { id: "visibility", title: "Who can see your data" },
  { id: "processors", title: "Services that process your data" },
  { id: "cookies", title: "Cookies and browser storage" },
  { id: "retention", title: "How long we keep it" },
  { id: "delete", title: "Deleting your data" },
  { id: "rights", title: "Your rights" },
  { id: "credits", title: "Data sources and credits" },
  { id: "changes", title: "Changes to this page" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

/** Privacy policy (GDPR) and data attribution (#28). Static: no cookies, no database. */
export default function PrivacyPage() {
  const mail = <MailLink />;

  return (
    <Container className="py-12">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-10">
        <PageHeader
          eyebrow="The fine print"
          title="Privacy and credits"
          description="What we store about you, why, and how to get rid of it. Plus where the music data on this site comes from."
        />

        <p className="text-subtle text-sm">Last updated: {PRIVACY_POLICY_UPDATED}</p>

        <Card className="flex flex-col gap-3 p-6">
          <h2 className="text-h3 text-foreground">The short version</h2>
          <ul className={listClasses}>
            <li>
              We only keep what the site needs to work: your account, your profile, your quiz
              answers and your Avenged Sevenfold plays.
            </li>
            <li>
              Your Spotify file is read in your browser. Only your Avenged Sevenfold plays reach us;
              the rest of the file never leaves your device.
            </li>
            <li>
              No ads, no tracking, no analytics cookies, and we never sell or share your data.
            </li>
            <li>
              You choose who sees your listening and quiz stats: everyone, your followers or only
              you, in your <InlineLink href="/settings/privacy">privacy settings</InlineLink>.
            </li>
            <li>
              You can delete your listening data or your whole account yourself, any time, in{" "}
              <InlineLink href="/settings/security">account settings</InlineLink>.
            </li>
          </ul>
        </Card>

        <nav aria-labelledby="privacy-contents-heading" className="flex flex-col gap-3">
          <h2
            id="privacy-contents-heading"
            className="text-eyebrow text-gold-400 font-semibold uppercase"
          >
            On this page
          </h2>
          <ol className="text-muted grid list-decimal gap-x-8 gap-y-1 pl-5 text-sm sm:grid-cols-2">
            {SECTIONS.map(({ id, title }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="hover:text-gold-300 focus-visible:text-gold-300 underline-offset-4 hover:underline focus-visible:underline"
                >
                  {title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <Section id="who">
          <p>
            The A7X Stat Tracker is a non-commercial fan project, run by one person
            (&ldquo;we&rdquo; on this page). It isn&apos;t affiliated with or endorsed by Avenged
            Sevenfold, their label or management. We are the controller of the personal data
            described here under the EU General Data Protection Regulation (GDPR).
          </p>
          <p>Questions or requests about your data: {mail}.</p>
        </Section>

        <Section id="what">
          <DataGroup title="Your account">
            <p>
              Your email address and password (stored as a secure hash, never readable by us), when
              you signed up and last logged in, and whether your email is verified. We need these to
              log you in, verify your address and reset your password.
            </p>
          </DataGroup>
          <DataGroup title="Your profile">
            <p>
              Your username and, if you add them, your nickname, bio, profile picture and banner.
              Pictures are cropped and resized in your browser before they&apos;re uploaded. Your
              listener title is calculated from your stats when the page loads; it isn&apos;t
              stored. When you follow other fans, we store who follows whom and since when. We also
              store your privacy settings: who can see your listening stats and your quiz stats.
            </p>
            <p>
              The site has a few hidden achievements. When you earn one, we store which one and
              when, and when we showed you that you earned it. They&apos;re worked out from your
              quiz answers, your plays and who you follow; for the hidden words, your browser tells
              us which one you found.
            </p>
            <p>
              The people who run the site (the team: developers and moderators) can give a profile a
              few tags, short labels such as &quot;Founder&quot; or &quot;Beta tester&quot;, or a
              special listener title instead of the one you earned. To keep the site friendly they
              can also change or remove a username, nickname, bio, profile picture or banner that
              breaks the rules, suspend an account (you can&apos;t log in and your profile is hidden
              until the suspension ends; we store the reason and the end date), and developers can
              look up your account details and listening data to help you or fix a problem. Every
              change the team makes is recorded in a log that only developers can read: who changed
              what, on which profile and when. When an account is deleted its tags, title and
              suspension are deleted too; log entries stay, but no longer point to the account.
            </p>
          </DataGroup>
          <DataGroup title="Your quiz answers">
            <p>
              When you&apos;re logged in: which question you answered, whether you were right, its
              difficulty and when. We use them for your quiz stats and streaks. Guests&apos; answers
              aren&apos;t saved.
            </p>
          </DataGroup>
          <DataGroup title="Your Spotify upload">
            <p>
              When you upload your Spotify Extended Streaming History, your browser reads the file
              and sends us only your Avenged Sevenfold plays: which song, when you played it, how
              long you listened and whether you skipped it. We also store the end date of the export
              and when you uploaded it, and, if you tell us you&apos;ve requested an export, the
              date of that request so we can show the waiting screen.
            </p>
          </DataGroup>
          <DataGroup title="Your ListenBrainz connection">
            <p>
              When you connect ListenBrainz: your ListenBrainz username, your user token (kept on
              our server only, never shown again, never sent to your browser), the sync status and
              your Avenged Sevenfold listens (which song and when). Listening time from ListenBrainz
              is estimated from the song length. We use the token only to read your listens from
              ListenBrainz, once a day and when you press &ldquo;Sync now&rdquo;.
            </p>
          </DataGroup>
          <DataGroup title="Technical data">
            <p>
              Our hosting provider and database provider log requests (including IP addresses) to
              keep the site running and secure. We don&apos;t use these logs to track you.
            </p>
          </DataGroup>
          <p>
            <strong className="text-foreground">Legal basis.</strong> We process this data to
            provide the features you sign up for and choose to use (GDPR article 6(1)(b), performing
            our agreement with you). Uploading a Spotify file and connecting ListenBrainz are
            optional; without them the stats page simply stays locked. Security logs are kept on the
            basis of our legitimate interest in keeping the site safe (article 6(1)(f)).
          </p>
        </Section>

        <Section id="not-stored">
          <ul className={listClasses}>
            <li>
              We don&apos;t store the rest of your Spotify file: no IP addresses, countries,
              devices, podcasts or other artists from it.
            </li>
            <li>We don&apos;t keep listens of other artists from ListenBrainz.</li>
            <li>We don&apos;t log in to your Spotify account and can&apos;t see or change it.</li>
            <li>
              No advertising, no analytics or tracking cookies, no profiling, and no selling or
              sharing of your data with anyone other than the services listed below.
            </li>
          </ul>
        </Section>

        <Section id="visibility">
          <p>
            Your username, nickname, bio, profile picture, banner, profile tags, who you follow and
            who follows you are public: anyone who visits your profile can see them. Anyone can also
            find your profile by searching for your username or nickname on the{" "}
            <InlineLink href="/fans">Fans</InlineLink> page, once you&apos;ve verified your email.
          </p>
          <p>
            Your profile page (<code className="text-foreground">/u/&lt;username&gt;</code>) also
            shows your quiz stats (questions answered, accuracy and streaks) and your listening
            stats (minutes, plays, top songs and albums and fun facts such as your favourite hour,
            your listening streak and your first play). You choose who can see each of the two in
            your <InlineLink href="/settings/privacy">privacy settings</InlineLink>: everyone (the
            default, also people who aren&apos;t logged in), only fans who follow you, or only you.
            Anyone can follow you, so &quot;followers only&quot; keeps your stats away from casual
            visitors, not from everyone. This is enforced by our database, not just hidden on the
            page. Only totals are shown, never your individual plays or quiz answers.
          </p>
          <p>
            Your achievements show on your profile too. Quiz achievements follow the setting for
            your quiz stats and listening achievements the one for your listening stats; the others
            are visible to everyone who can see your profile.
          </p>
          <p>
            Your lifetime listener title stays visible to everyone, also when your listening stats
            are hidden. It tells others roughly how much you&apos;ve listened (the range of the
            title), never your exact minutes.
          </p>
          <p>
            Your email address, your individual quiz answers and plays, your uploads and your
            ListenBrainz connection are visible only to you.
          </p>
          <p>
            You can also{" "}
            <InlineLink href="/settings/listening-data">delete your listening data</InlineLink> at
            any time.
          </p>
        </Section>

        <Section id="processors">
          <p>These services process data for us, under data processing agreements:</p>
          <ul className={listClasses}>
            <li>
              <strong className="text-foreground">Supabase</strong> (database, logins, file storage
              and account emails). Your data is stored in their West EU (Ireland) region.
            </li>
            <li>
              <strong className="text-foreground">Vercel</strong> (hosting). Our server code runs in
              their Dublin (Ireland) region.
            </li>
          </ul>
          <p>
            Both are US companies. Where data might reach the US, they rely on the EU-US Data
            Privacy Framework and the European Commission&apos;s standard contractual clauses.
          </p>
          <p>
            When you connect ListenBrainz, our server contacts ListenBrainz (run by the MetaBrainz
            Foundation) with your token to fetch your listens. What you store on ListenBrainz itself
            falls under{" "}
            <ExternalLink underline={false} href="https://metabrainz.org/privacy">
              MetaBrainz&apos;s privacy policy
            </ExternalLink>
            . We never send your data to Spotify.
          </p>
        </Section>

        <Section id="cookies">
          <p>We only use what&apos;s strictly needed, so there&apos;s no cookie banner:</p>
          <ul className={listClasses}>
            <li>
              <strong className="text-foreground">Login cookies</strong> (names starting with{" "}
              <code className="text-foreground">sb-</code>): keep you logged in. Removed when you
              log out or delete your account.
            </li>
            <li>
              <strong className="text-foreground">Quiz session storage</strong> (
              <code className="text-foreground">a7x-quiz-asked</code>): remembers which questions
              you already got in this browser tab, so you don&apos;t see them twice. Gone when you
              close the tab.
            </li>
          </ul>
        </Section>

        <Section id="retention">
          <p>
            We keep your data for as long as you have an account, or until you delete it yourself.
            When something is deleted, it&apos;s removed from our database straight away; copies in
            our database provider&apos;s backups disappear when those backups roll over (within 30
            days). Hosting logs are kept only for a short time.
          </p>
          <p>
            If you disconnect ListenBrainz while it&apos;s preparing an export of your history, that
            export stays on ListenBrainz until it expires (about 30 days). You can remove it there
            under your ListenBrainz settings.
          </p>
        </Section>

        <Section id="delete">
          <p>You can do all of this yourself, no need to ask:</p>
          <ul className={listClasses}>
            <li>
              <strong className="text-foreground">Delete your listening data</strong> in{" "}
              <InlineLink href="/settings/listening-data">account settings</InlineLink>: removes
              every play, your Spotify uploads, your export request and your ListenBrainz
              connection. Your account and quiz stats stay.
            </li>
            <li>
              <strong className="text-foreground">Disconnect ListenBrainz</strong> in{" "}
              <InlineLink href="/settings/listening-data#listenbrainz">account settings</InlineLink>
              : removes your token and your ListenBrainz plays. To be extra safe, also reset your
              user token on ListenBrainz.
            </li>
            <li>
              <strong className="text-foreground">
                Remove your profile picture or banner, or clear your nickname and bio
              </strong>{" "}
              in your <InlineLink href="/profile/edit">profile settings</InlineLink>.
            </li>
            <li>
              <strong className="text-foreground">Delete your account</strong> in{" "}
              <InlineLink href="/settings/security#danger-line">account settings</InlineLink>:
              removes everything above plus your profile, images and quiz answers, for good.
            </li>
          </ul>
          <p>
            Can&apos;t log in anymore, want us to do it for you, or want a tag removed from your
            profile? Email {mail}.
          </p>
        </Section>

        <Section id="rights">
          <p>Under the GDPR you have the right to:</p>
          <ul className={listClasses}>
            <li>see the personal data we have about you and get a copy of it;</li>
            <li>have it corrected (most of it you can edit yourself on your profile);</li>
            <li>have it deleted (see above);</li>
            <li>get it in a machine-readable format to take elsewhere;</li>
            <li>object to or ask us to restrict how we use it.</li>
          </ul>
          <p>
            Email {mail} and we&apos;ll answer within one month. If you&apos;re not happy with how
            we handle your data, you can complain to the data protection authority in your country.
            The European Data Protection Board keeps a{" "}
            <ExternalLink
              underline={false}
              href="https://www.edpb.europa.eu/about-edpb/about-edpb/members_en"
            >
              list of every national authority
            </ExternalLink>
            .
          </p>
        </Section>

        <Section id="credits">
          <ul className={listClasses}>
            <li>
              <strong className="text-foreground">Spotify.</strong> Song titles, track numbers,
              durations and album cover art come from the{" "}
              <ExternalLink underline={false} href="https://developer.spotify.com">
                Spotify Web API
              </ExternalLink>
              . Every song on the <InlineLink href="/songs">Songs</InlineLink> page links to it on
              Spotify. Your own listening history comes from the export Spotify gives you. Spotify
              is a trademark of Spotify AB; this site isn&apos;t endorsed by Spotify.
            </li>
            <li>
              <strong className="text-foreground">ListenBrainz.</strong> Automatic listening data
              comes from{" "}
              <ExternalLink underline={false} href="https://listenbrainz.org">
                ListenBrainz
              </ExternalLink>
              , a project of the{" "}
              <ExternalLink underline={false} href="https://metabrainz.org">
                MetaBrainz Foundation
              </ExternalLink>
              . ListenBrainz listen data is available under the CC0 public domain dedication.
            </li>
            <li>
              <strong className="text-foreground">Quiz facts.</strong> Every hand-written quiz
              question links to its sources (mostly Wikipedia and music press) after you answer it.
            </li>
            <li>
              <strong className="text-foreground">Avenged Sevenfold.</strong> All songs, album
              titles and artwork belong to the band and their labels. This is a fan-made project,
              made by fans, for fans.
            </li>
          </ul>
        </Section>

        <Section id="changes">
          <p>
            When we change what we store or who processes it, we update this page and the date at
            the top first. Big changes will also be announced on the site.
          </p>
        </Section>
      </div>
    </Container>
  );
}

const listClasses = "list-disc space-y-2 pl-5";

function Section({ id, children }: { id: SectionId; children: ReactNode }) {
  const title = SECTIONS.find((section) => section.id === id)?.title;
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="flex scroll-mt-24 flex-col gap-4">
      <h2 id={`${id}-heading`} className="text-h3 text-foreground">
        {title}
      </h2>
      <div className="text-muted flex flex-col gap-4 leading-relaxed">{children}</div>
    </section>
  );
}

function DataGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-foreground font-semibold">{title}</h3>
      {children}
    </div>
  );
}

/**
 * Links on this page have no underline (#40): gold + semibold set them apart from the muted text
 * (colour alone is too close to it), and the underline comes back on hover and keyboard focus.
 */
const PLAIN_LINK_CLASSES =
  "text-gold-300 hover:text-gold-200 font-semibold underline-offset-4 hover:underline focus-visible:underline";

function InlineLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={PLAIN_LINK_CLASSES}>
      {children}
    </Link>
  );
}

function MailLink() {
  return (
    <a href={`mailto:${PRIVACY_CONTACT_EMAIL}`} className={PLAIN_LINK_CLASSES}>
      {PRIVACY_CONTACT_EMAIL}
    </a>
  );
}
