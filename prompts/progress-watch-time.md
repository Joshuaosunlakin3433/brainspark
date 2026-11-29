# Implementation prompt: watch-time progress % and the resume note on Continue

## Goal
Two follow-ups from testing My Learning (PR #15):
1. **Progress % by watch time** (user choice). Course % = watched seconds ÷ the course's total video seconds. A completed lesson counts in full; an unfinished one counts up to the furthest point reached. "N of M lessons" stays the completion count, and completion still happens at 90%.
2. **Show "Resumed at … · Start from the beginning" when arriving via Continue.** Continue links currently include `?t=<pos>`, which the lesson page treats as an explicit start, so the note is hidden.

## Code inspected
- `lib/progress.ts`: `coursePercent(progress, lessonIds)` (count based), `coursePercentById(progress, courseId, lessonCount)` (catalog), `resumeHref` (appends `?t=`), `recordProgress` (sets `positionSeconds`, `durationSeconds`; reads the prior doc).
- Callers: course page (`course-resume.tsx`), lesson sidebar (`LessonSidebarWithProgress`), catalog card (`course-card-progress.tsx`), My Learning page.
- Each progress doc already stores the lesson's `durationSeconds` (from Sanity), and every caller has the course `_id` and total duration (`durationSeconds` = sum of lesson durations, or summed in the lesson page).

## Decisions
1. **New field `maxPositionSeconds`** on `progress` (schema + TypeGen + schema deploy). `recordProgress` sets it to `max(previous max, position)`. Older docs without it fall back to `positionSeconds`.
2. **One percent function:** `coursePercent(progress, courseId, totalSeconds)` = Σ over the course's records (`completed ? duration : min(maxPosition, duration)`) ÷ `totalSeconds`. It is floored, capped at 100, and 0 when there's no total. This replaces both old functions at all four call sites.
3. **My Learning "Completed"** = all lessons completed (not percent ≥ 100), so rounding can't misfile a course.
4. **`resumeHref` returns the plain lesson URL** (no `?t=`). The lesson page already resumes from the saved position and shows the note. Search results and "Start from the beginning" keep their explicit `?t=`.

## Files expected to touch
`studio/schemaTypes/documents/progress.ts`, `lib/sanity/queries.ts` (`VIEWER_PROGRESS_QUERY` + `maxPositionSeconds`, `durationSeconds`), TypeGen output, `lib/progress.ts`, `components/course/course-resume.tsx`, `components/course/course-card-progress.tsx`, `components/course/course-grid.tsx` (pass the duration), `app/courses/[slug]/lessons/[lessonSlug]/page.tsx`, `app/my-learning/page.tsx`, `prompts/my-learning.md` (note).

## Security considerations
No new inputs. `maxPositionSeconds` is derived server-side from the already validated, clamped position. The user id still comes only from the session.

## Acceptance criteria
- After watching part of a lesson, the % on My Learning, the course page, the sidebar and the catalog is above 0 and grows as you watch further. Rewinding doesn't lower it.
- Continue opens the lesson with "Resumed at m:ss · Start from the beginning" visible.
- A course with every lesson complete shows 100% and appears under Completed.

## Checks to run
`tsc`, `lint`, TypeGen, `sanity schema deploy`. No production build while your dev server runs; Vercel's preview build covers it. A live check of one saved record's `maxPositionSeconds` after you watch.

## Manual test steps
1. Watch about 1 minute of a lesson, pause, and open My Learning. The % is now above 0.
2. Click Continue. The lesson shows "Resumed at …" and starts there.
3. Rewind to the start, play a few seconds, pause. The % doesn't drop.

## Addendum: live updates and stale cached pages (found in testing)
- **Symptoms:** (a) opening a course from the My Learning card showed an old 0% (the client page cache keeps statically generated pages for 5 minutes, signed-in holes included). (b) The sidebar % didn't move while watching until a reload.
- **Fix:** after each successful `POST /api/progress`, the tracker calls `router.refresh()`. That re-renders the current page's progress holes and invalidates the client cache, so later navigations get fresh progress.
- **Player stability:** a refresh re-computes the resume start, so `VideoTracker` keeps the `src` it mounted with (state, not props). `LessonVideo` keys it by video id plus the explicit `?t=` only, not by the resume position. The "Resumed at …" note moves into a small client component that keeps its first value. So the iframe never reloads mid-play, and the note doesn't change while watching.
- **Cost:** one RSC render (lesson cached, one fresh progress query) per 15 s per signed-in viewer while playing.
- **Check:** watch about 30 s and the sidebar % increases without a reload. Then open the course from My Learning: the % is current.

## Findings while testing (and what changed)
- **Clock skew broke sessions.** The dev machine's clock was 12 s behind (checked against Google, Clerk, and Cloudflare `Date` headers). Clerk rejected fresh session tokens as `session-token-iat-in-the-future`, so in-app navigations and `POST /api/progress` arrived signed out (0% pages, no resume, 401s). Fixed by syncing the Windows clock. Production servers are unaffected.
- **Saves authenticate with a fresh token.** The tracker calls Clerk's `getToken()` (which renews if expired) and sends `Authorization: Bearer …`. It also decides "signed in" from the browser's Clerk state, not the server render.
- **A brief visit can't erase a resume point.** Positions under 10 s don't overwrite a saved position of 10 s or more. A record had been overwritten with 0.
- **The tracker waits for the embed to load** before its `listening` handshake (cross-origin check), which removes the postMessage origin warnings.
