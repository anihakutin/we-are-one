import Home from "./home";
import { ClerkProvider } from "@clerk/nextjs";
export default function Page() {
  const active = Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY &&
    process.env.CLERK_SECRET_KEY &&
    process.env.DATABASE_URL &&
    process.env.ENABLE_PILOT === "true",
  );
  return active ? (
    <ClerkProvider>
      <Home active />
    </ClerkProvider>
  ) : (
    <Home />
  );
}
