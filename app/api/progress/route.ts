import { auth } from "@clerk/nextjs/server";

import { InvalidLessonError, recordProgress } from "@/lib/progress";
import { progressUpdateSchema } from "@/lib/progress-types";

/**
 * POST { lessonId, positionSeconds, durationSeconds, ended? } → { completed, newlyCompleted }.
 * The learner is the Clerk session, never the body. The only place progress is written.
 */
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Sign in to save progress" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected a JSON body" }, { status: 400 });
  }
  const parsed = progressUpdateSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid progress update" }, { status: 400 });

  try {
    return Response.json(await recordProgress(userId, parsed.data), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof InvalidLessonError) {
      return Response.json({ error: "Unknown lesson" }, { status: 400 });
    }
    // Details (including a missing write token) stay in the server log.
    console.error("[progress] save failed", error);
    return Response.json({ error: "Progress could not be saved" }, { status: 500 });
  }
}
