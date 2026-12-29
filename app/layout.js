import { SpeedInsights } from "@vercel/speed-insights/next";
import "@fontsource-variable/dm-sans";
import "@fontsource/lora/400.css";
import "@fontsource/lora/500.css";
import "@fontsource/lora/400-italic.css";
import "./site.css";
import { SpeedInsights } from "@vercel/speed-insights/next";

export const metadata = {
  title: "We Are One · Jewish Family Tree",
  description:
    "Trace your roots and help build a shared Jewish family tree, one documented connection at a time.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
        <SpeedInsights />
      </body>
    </html>
  );
}
