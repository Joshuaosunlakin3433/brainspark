# Implementation prompt: My Learning page

## Goal
Build `/my-learning`, the signed-in learner's dashboard. The header link currently 404s. It shows the courses they have started, with their progress, a resume button that opens the right lesson at the right second, and the courses they have completed. It is built from the progress data added in #11.

There is **no design reference** for this page (user decision: use the existing style). I compose it from existing components and patterns only (page frame, breadcrumbs, the display heading, stacked course cards, `ProgressBar`, buttons), and show a screenshot before committing. AGENTS.md §7 calls this page presentational: it reads existing progress for display and has no backend of its own.

## Skills / docs read
- `AGENTS.md` §3, §5, §7, §8.
- `clerk-nextjs-patterns`: protect inside the resource (`auth.protect()` in the page), bare `clerkMiddleware()`. `createRouteMatcher` is deprecated in v7 (the dev server prints this warning). Under Cache Components, a page gated by `auth.protect()` gets a `loading.tsx`.
- `prompts/progress-tracking.md` (`getViewerProgress`, `resumeHref`, `coursePercent`).

## Code inspected
- `proxy.ts`: `createRouteMatcher(["/my-learning(.*)"])`, the only protected route.
- `components/site-header.tsx`: already has `active="my-learning"`.
- `app/courses/page.tsx` (page frame, breadcrumbs, heading), `components/course/course-grid.tsx` + `components/ui/course-card.tsx` (stacked card with the `progress` slot), `components/ui/progress-bar.tsx`, `components/ui/button.tsx`.
- `lib/progress.ts`: viewer progress is a map by lesson id with `courseId`. `resumeHref` needs each course's ordered lessons. `COURSES_QUERY` has `lessonCount` but not lesson ids.

## Decisions
1. **Route + auth**:
   - `app/my-learning/page.tsx` stays synchronous and renders the frame plus a `<Suspense>`'d async child that calls `await auth.protect()`. Signed out → Clerk redirects to sign-in, then back.
   - I add `app/my-learning/loading.tsx` (skeleton) per Clerk's Cache Components guidance.
   - `proxy.ts` becomes bare `clerkMiddleware()`: the matcher list is unchanged, and `createRouteMatcher` is removed. That clears the deprecation warning. No other route was protected.
2. **Data**:
   - A new typed query, `MY_LEARNING_COURSES_QUERY`, fetches the started courses by `$courseIds`. It returns the card fields (icon, title, summary, level, duration, module count) plus the ordered lessons (`_id`, slug, duration). It goes through the cached `sanityFetch` (content only, no user data in the cache).
   - Progress comes from the uncached `getViewerProgress()`.
3. **Per course**: percent (`coursePercent`), completed lessons out of total, a resume link (`resumeHref`), and the last activity (the latest `updatedAt` in that course).
4. **Layout** (existing style, same frame as `/courses`):
   - Breadcrumbs "Home > My Learning", a Playfair `h1` "My Learning", and a one-line summary ("2 courses in progress · 1 completed").
   - **In progress** section: started courses, most recent activity first. Each uses the stacked `CourseCard` with its `progress` slot holding a `ProgressBar` ("N% complete"), "M of N lessons", and a **Continue** link to the resume URL. The link sits above the card's full-card link (`relative z-10`), so the card still opens the course page.
   - **Completed** section: courses at 100%, with a "Completed" status and a "Review course" link to the course page.
   - **Empty state** (no progress yet): short copy plus the existing primary "Explore Courses" button → `/courses`.
   - Responsive: one, two or three columns, like `CourseGrid`.
   - Header: `active="my-learning"`.
5. **Analytics**: a `my_learning_viewed` event via `TrackOnMount`, with `{ inProgress, completed }` counts and no PII. It is added to the typed events and the README table.
6. Nothing else is built: notifications, bookmarks, and certificates stay out of scope.

## Files expected to touch
- `app/my-learning/page.tsx`, `app/my-learning/loading.tsx` (new)
- `components/my-learning/my-learning-course-card.tsx` (thin wrapper around `CourseCard` + `ProgressBar` + Continue link)
- `lib/sanity/queries.ts` (+ TypeGen), `lib/sanity/data.ts` (`getCoursesByIds`)
- `proxy.ts` (bare `clerkMiddleware()`)
- `lib/analytics.ts`, `README.md` (feature row ✅, event row, remove "My Learning" from planned)

## Security considerations
- The page is per-user. `auth.protect()` runs in the page itself, so it doesn't rely on a path match. Progress is read uncached and never written here. The content query is cached and contains no user data, only course ids. The page shows only the signed-in learner's own progress.
- The bare middleware keeps running on the same paths, so `auth()` keeps working everywhere.

## Acceptance criteria
- Signed out: `/my-learning` redirects to sign-in, and after sign-in returns to My Learning.
- Signed in with progress: "Next.js App Router in Depth" appears under In progress with its real percent. Continue opens the resume lesson at the saved second.
- No progress: the empty state shows, and Explore Courses opens the catalog.
- The header shows My Learning as active. No `createRouteMatcher` deprecation warning in the dev log.
- Mobile: cards stack in one column with no overflow.

## Checks to run
`npx tsc --noEmit`, `npm run lint`, TypeGen. `npm run build` **only while your dev server is stopped**; otherwise I verify through the running dev server. Signed-out redirect checked with curl. A screenshot for your review. The signed-in view needs your browser (or a Clerk test session if you reconnect the Clerk tools).

## Manual test steps
1. Signed out, open `/my-learning`. It goes to sign-in, then back after signing in.
2. Signed in, open My Learning. Your Next.js course shows under In progress with its percent. Click **Continue**, and the lesson resumes where you left off.
3. Click the card body. It opens the course page.
4. Narrow the window to mobile width. Cards stack cleanly.
