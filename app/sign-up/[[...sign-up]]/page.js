import { ClerkProvider, SignUp } from "@clerk/nextjs";
import { redirect } from "next/navigation";
export const metadata = {
  robots: { index: false },
  alternates: { canonical: "/sign-up" },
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
        <SignUp routing="path" path="/sign-up" fallbackRedirectUrl="/#tree" />
      </main>
    </ClerkProvider>
  );
}
