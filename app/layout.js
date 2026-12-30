import DashboardSession from "./dashboard-session";
import { ClerkProvider } from "@clerk/nextjs";
import { enabled } from "../lib/enabled.mjs";
import "@fontsource-variable/dm-sans";
import "@fontsource/lora/400.css";
import "@fontsource/lora/500.css";
import "@fontsource/lora/400-italic.css";
import "./site.css";
import { SpeedInsights } from "@vercel/speed-insights/next";

export const metadata = {
  metadataBase: new URL("https://jewishfamilytree.org"),
  alternates: { canonical: "/" },
  openGraph: {
    url: "https://jewishfamilytree.org",
    title: "We Are One · Jewish Family Tree",
    type: "website",
  },
  title: "We Are One · Jewish Family Tree",
  description:
    "Trace your roots and help build a shared Jewish family tree, one documented connection at a time.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        {enabled() ? (
          <ClerkProvider
            signInUrl="/sign-in"
            signUpUrl="/sign-up"
            signInFallbackRedirectUrl="/dashboard/tree"
            signUpFallbackRedirectUrl="/dashboard/tree"
            afterSignOutUrl="/"
          >
            <DashboardSession>{children}</DashboardSession>
          </ClerkProvider>
        ) : (
          children
        )}
        <SpeedInsights />
      </body>
    </html>
  );
}
