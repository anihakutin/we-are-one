import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
const handler = clerkMiddleware();
export default function proxy(req, event) {
  if (
    process.env.ENABLE_PILOT === "true" &&
    process.env.CLERK_SECRET_KEY &&
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  )
    return handler(req, event);
  return NextResponse.next();
}
export const config = {
  matcher: [
    "/",
    "/api/tree",
    "/dashboard/:path*",
    "/admin",
    "/sign-in/:path*",
    "/sign-up/:path*",
  ],
};
