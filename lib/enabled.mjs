export function enabled() {
  return Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY &&
    process.env.CLERK_SECRET_KEY &&
    process.env.DATABASE_URL &&
    process.env.ENABLE_PILOT === "true",
  );
}
