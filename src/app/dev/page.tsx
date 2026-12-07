import { DevProfileSearch } from "@/components/dev/dev-profile-search";

/** `/dev` (#33): find a profile to tag. `?q=` is the search. */
export default async function DevPage({ searchParams }: PageProps<"/dev">) {
  const { q } = await searchParams;
  return <DevProfileSearch query={typeof q === "string" ? q : ""} />;
}
