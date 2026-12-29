import Workspace from "../workspace";
import { enabled } from "../../lib/enabled.mjs";
export const metadata = {
  title: "Administration · We Are One",
  robots: { index: false },
  alternates: { canonical: "/admin" },
};
export default function Page() {
  return <Workspace active={enabled()} initial="admin" />;
}
