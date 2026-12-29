import Home from "./home";
import { enabled } from "../lib/enabled.mjs";
export default function Page() {
  return <Home active={enabled()} />;
}
