import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// Browsing is public. Only routes that show per-learner state are protected.
const isProtectedRoute = createRouteMatcher(["/my-learning(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) await auth.protect();
});

export const config = {
  matcher: [
    // `\\.` is a literal dot. A bare `\.` collapses to `.` (any character) in a JS string,
    // which made paths like /courses/nextjs-… skip Clerk entirely.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
