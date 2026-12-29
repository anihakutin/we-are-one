import { ClerkProvider, SignIn } from "@clerk/nextjs";
import { redirect } from "next/navigation";
export const metadata = {
  robots: { index: false },
  alternates: { canonical: "/sign-in" },
};
export default function Auth() {
  if (
    !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
    !process.env.CLERK_SECRET_KEY ||
    process.env.ENABLE_PILOT !== "true"
  )
    redirect("/");
  return (
    <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up">
      <main
        style={{ display: "grid", minHeight: "100dvh", placeItems: "center" }}
      >
        <SignIn routing="path" path="/sign-in" fallbackRedirectUrl="/#tree" />
      </main>
    </ClerkProvider>
  );
}
