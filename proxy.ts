import { clerkMiddleware } from "@clerk/nextjs/server";

// Bare middleware: it only makes the session available to auth(). Browsing is public;
// per-learner resources protect themselves (auth.protect() in the page or route handler),
// as Clerk recommends over path matching.
export default clerkMiddleware();

export const config = {
  matcher: [
    // `\\.` is a literal dot. A bare `\.` collapses to `.` (any character) in a JS string,
    // which made paths like /courses/nextjs-… skip Clerk entirely.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
