import { DevProfileSearch } from "@/components/dev/dev-profile-search";

/** `/dev` (#33, #34): find a user. `?q=` is the search, `?deleted=` a just-deleted username. */
export default async function DevPage({ searchParams }: PageProps<"/dev">) {
  const { q, deleted } = await searchParams;
  return (
    <DevProfileSearch
      query={typeof q === "string" ? q : ""}
      deleted={
        typeof deleted === "string" && /^[A-Za-z0-9_]{1,20}$/.test(deleted) ? deleted : undefined
      }
    />
  );
}
