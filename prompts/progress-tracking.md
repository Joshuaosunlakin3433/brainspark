# Implementation prompt: Learner progress tracking (auto from the video)

## Goal
Track each signed-in learner's progress per lesson: **completed** and **resume position**. It is recorded automatically from the embedded video player (user choice: auto from video) and shown on the surfaces the designs already include (AGENTS.md §7, §8):
- **Lesson sidebar**: the real "N% complete" and bar, plus a check on each fully completed module (design: `vertex-lesson.png`).
- **Course page**: the "Your Progress" bar and both "Continue Learning" buttons resume the right lesson at the right second (design: `vertex-course.png`).
- **Lesson page**: with no `?t=` and a saved position, the video resumes there, and a one-line "Resumed at 4:12 · Start from the beginning" note sits under the player.
- **Catalog**: a thin progress line on course cards the learner has started (AGENTS.md §7 asks for catalog marks; there is no design for it, so it reuses the existing `ProgressBar`).

Signed-out browsing is unchanged. Progress UI only renders for signed-in learners.

## Skills / docs read
- `AGENTS.md` §5 (writes go through a server route, browser never writes), §7, §8 (progress record keyed by Clerk id, kept apart from content), §12 (write token server-only, Clerk middleware).
- `sanity-best-practices` (mutations, deterministic ids, no CDN for fresh reads).
- `clerk-nextjs-patterns` (`auth()` in route handlers and server components).
- Next docs: Cache Components. Per-user reads must sit inside `<Suspense>` and outside `'use cache'`.

## Code inspected
- `components/course/course-progress-bar.tsx` (takes `percent`, `continueHref`, signed-in only), `components/lesson/lesson-sidebar.tsx` (hardcoded "0% complete"), `app/courses/[slug]/page.tsx` (`continueHref` = first lesson; static ○ route), `app/courses/[slug]/lessons/[lessonSlug]/page.tsx` (lesson streams inside Suspense), `components/lesson/lesson-video.tsx` (server iframe, `?t=` start), `lib/video.ts`, `components/course/course-grid.tsx`, `lib/sanity/client.ts` (read client, CDN), `lib/analytics.ts`, `proxy.ts` (`clerkMiddleware` runs on `/api/*`).
- All 120 lesson videos are YouTube. Vimeo and Bunny have playback but no content.

## Decisions
1. **Storage: one Sanity doc per (learner, lesson)**, `_type: "progress"`, id `progress-<clerkUserId>-<lessonId sanitised to [A-Za-z0-9_-]>`. Deterministic, so writes are idempotent `createIfNotExists` + `patch`. No dots, so not path-namespaced.
   - Fields: `userId`, `lessonId`, `courseId` (strings, not references, so content and app state stay apart and deleting content is never blocked), `positionSeconds`, `durationSeconds`, `completed`, `completedAt`, `updatedAt`.
   - Added to the Studio schema as a read-only "Learner progress (app state)" list. **Not** added to the Context MCP filter, so search never sees it.
2. **Write path**: `POST /api/progress { lessonId, positionSeconds, durationSeconds, ended? }`.
   - `userId` comes **only** from Clerk `auth()`. Signed out → 401.
   - Zod validation. `lessonId` must exist and belong to a course (fetched server-side), and its `courseId` is derived server-side, never taken from the body.
   - Position is clamped to `[0, duration]`.
   - `completed` becomes true when `ended` or position ≥ 90% of duration, and never reverts. `completedAt` is set once.
   - Response: `{ completed, newlyCompleted }`.
   - Uses a new server-only `writeClient` with `SANITY_API_WRITE_TOKEN` (Editor), `useCdn: false`.
3. **Read path**: `lib/progress.ts` (server-only), `getProgress(userId, courseId?)`. It uses a no-CDN read and **no** `'use cache'`, so it is fresh after every write. It is called from small async server components inside `<Suspense>`, whose fallback is today's static output (0% and first lesson), so pages keep their static shell.
   - Percent = completed lessons ÷ lessons in the course.
   - Resume target = the most recently updated incomplete lesson, at its position (`?t=`). If there is none, the first incomplete lesson. If everything is complete, the first lesson.
4. **Player tracking (YouTube)**: a client `<VideoTracker>` wraps the iframe. YouTube embeds get `enablejsapi=1&origin=<site>`, and the official IFrame API script (`youtube.com/iframe_api`) attaches to the existing iframe. No custom player and no UI change.
   - While playing, it saves every 15 s, plus on pause, on end, and on page hide (`fetch` with `keepalive`).
   - Signed-out learners: no writes.
   - Vimeo and Bunny keep playback and seek but are **not tracked** yet. An adapter interface is in place and documented. There is no content to test them against.
5. **Analytics** (these come from the same hooks, about one line each):
   - `video_played` (first play), `video_progress` (25/50/75/100), `lesson_completed` (when the server returns `newlyCompleted`), and `resume_used { lessonSlug, positionSeconds }` (a new typed event, sent when a resumed start is used).
   - The README event table flips these from planned to live. `search_result_opened` stays planned.
6. **Sidebar completion marks**: a module row gets the design's check circle when all its lessons are complete. Lesson rows are unchanged (the design marks modules, not lessons).

## Files expected to touch
- `studio/schemaTypes/documents/progress.ts`, `studio/schemaTypes/index.ts`, `studio/structure.ts`; TypeGen (`sanity.types.ts`, `studio/schema.json`)
- `lib/sanity/env.ts` (optional `writeToken` getter, server-only), `lib/sanity/write-client.ts`, `lib/progress.ts`, `lib/progress-types.ts` (shared Zod schema)
- `app/api/progress/route.ts`
- `components/lesson/video-tracker.tsx` (client), `components/lesson/lesson-video.tsx` (resume + tracker), `lib/video.ts` (`enablejsapi`/`origin` for YouTube)
- `components/lesson/lesson-sidebar.tsx`, `app/courses/[slug]/lessons/[lessonSlug]/page.tsx`
- `components/course/course-progress-bar.tsx`, `app/courses/[slug]/page.tsx` (Suspense'd resume and percent for the hero button + sticky bar)
- `components/course/course-grid.tsx` (signed-in progress line)
- `lib/analytics.ts`, `.env.example` (`SANITY_API_WRITE_TOKEN`), `README.md` (features + events)

## Requirements
- Signed-out pages render exactly as today, with static shells kept. Per-user parts stream in.
- No progress data in any cached entry. Progress reads never use `'use cache'` or the CDN.
- Throttled writes: at most about 1 per 15 s per tab while playing.

## Security considerations
- `SANITY_API_WRITE_TOKEN` is server-only (no `NEXT_PUBLIC_`), imported only by `write-client.ts` with `server-only`. **You create it** (sanity.io/manage → API → Tokens → Editor) and add it to `.env.local` and Vercel.
- The user id comes from the Clerk session only, so a learner can't write another learner's progress. Lesson and course ids are validated server-side, so arbitrary docs can't be created.
- Progress docs are outside the Context MCP filter and never returned to the browser, except the learner's own computed percent and resume link.
- No PII is stored: Clerk id only.
- Still no rate limiting (writes are throttled client-side and bounded per lesson by the deterministic id, so docs can't multiply).

## Acceptance criteria
- Signed in: play a lesson about 15 s and reload. The video resumes near that point, with the note.
- Seek to over 90% (or let it end), then open the course page. The percent goes up and "Continue Learning" points to the next lesson.
- A module whose lessons are all complete shows the check in the sidebar.
- The catalog card shows the started course's progress line.
- Signed out: no progress UI and `POST /api/progress` → 401.
- A forged `lessonId` → 400. The body can't set `userId` or `courseId`.
- PostHog shows `video_played`, `video_progress`, `lesson_completed`, and `resume_used`.

## Checks to run
- Web: `npx tsc --noEmit`, `npm run lint`, `npm run build` (new route + config + server modules).
- Studio: `npm run typecheck`, `npm run typegen`, `npx sanity schema deploy` (and `npx sanity deploy` for the read-only list, which you run because it needs the hostname).
- Live: unauthenticated `curl` → 401. A signed-in flow via Clerk's test session (`create_test_session`), if available, or your manual run.

## Manual test steps
1. Create the Editor token and add `SANITY_API_WRITE_TOKEN` to `.env.local`. Restart `npm run dev`.
2. Sign in and open any lesson. Play about 20 s, then reload. It resumes near 0:20 with the "Resumed at…" note.
3. Drag the video to about 95% and wait a few seconds. Open the course page: the percent is above 0 and Continue Learning goes to the next lesson.
4. Finish every lesson in a short module. The sidebar shows the module check.
5. Visit `/courses`. The course card shows your progress.
6. Sign out. Progress UI disappears and pages look as before.

## Deviations during implementation
- **YouTube tracking without Google's IFrame API script.** Attaching `YT.Player` to the React-owned iframe created duplicate player objects (`widget2`), and the one we held reported a stale time: a 20 s watch saved `positionSeconds: 1`, and the 15 s saves never fired. The tracker now sends the embed's `listening` handshake itself and reads its `onStateChange` / `infoDelivery` messages, accepting only messages from that iframe's window and the embed origin. No third-party script. In development only, the iframe gets `data-track-state` / `data-track-time` for headless checks.
- **Clerk middleware matcher (pre-existing bug).** In `proxy.ts`, `"\."` in a JS string is just `.`, so any path with a character followed by `js`, `css`, `png` and so on (e.g. `/courses/nextjs-…`) skipped `clerkMiddleware`, and `auth()` threw on those pages. It is now escaped as `\.`, matching Clerk's template.
- **`@clerk/nextjs` 7.10.8 → 7.10.10** (user-approved). 7.10.9 fixes the PPR resume error "Expected the resume to render <ClerkProvider> … <ReactClerkProvider>". That error made React re-render pages in the browser without the signed-in state, so the resume note vanished on hard reloads. It existed on `main` too (lesson page), but progress added more streamed holes. After the upgrade: 0 resume errors across home, catalog, course, lesson and search in a production build.
- Dev-only: pages can look unstyled after rebuilds while `next dev` runs, because the browser reuses a cached stylesheet. A hard reload fixes it. This doesn't happen in production builds (hashed assets).
