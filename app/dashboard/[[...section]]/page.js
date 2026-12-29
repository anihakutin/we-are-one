import Workspace from "../../workspace";
import { enabled } from "../../../lib/enabled.mjs";
import { notFound } from "next/navigation";
export const metadata = {
  title: "Dashboard · We Are One",
  robots: { index: false },
  alternates: { canonical: "/dashboard" },
};
export default async function Page({ params }) {
  const { section = [] } = await params;
  const [initial = "home", person] = section;
  if (
    !["home", "import", "submit", "tree", "links", "review"].includes(
      initial,
    ) ||
    section.length > 2 ||
    (person && (initial !== "tree" || !/^[0-9a-f-]{36}$/i.test(person)))
  )
    notFound();
  return <Workspace active={enabled()} initial={initial} person={person} />;
}
