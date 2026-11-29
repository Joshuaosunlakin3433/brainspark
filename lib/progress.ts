import "server-only";

import { auth } from "@clerk/nextjs/server";
import { cache } from "react";

import { PROGRESS_LESSON_QUERY, VIEWER_PROGRESS_QUERY } from "@/lib/sanity/queries";
import { freshClient, getWriteClient } from "@/lib/sanity/write-client";

import { COMPLETE_RATIO, type ProgressUpdate, type ProgressUpdateResponse } from "./progress-types";

// Learner progress (AGENTS.md §7, §8): app state keyed by the Clerk user id, kept apart
// from content, written only through POST /api/progress. Never cached across requests.

export type LessonProgress = {
  lessonId: string;
  courseId: string;
  positionSeconds: number;
  completed: boolean;
  updatedAt: string;
};

/** Progress by lesson id for whoever is signed in; null when signed out. Once per request. */
export const getViewerProgress = cache(async (): Promise<Map<string, LessonProgress> | null> => {
  const { userId } = await auth();
  if (!userId) return null;
  const rows = await freshClient.fetch(VIEWER_PROGRESS_QUERY, { userId });
  const map = new Map<string, LessonProgress>();
  for (const r of rows) {
    if (!r.lessonId || !r.courseId) continue;
    map.set(r.lessonId, {
      lessonId: r.lessonId,
      courseId: r.courseId,
      positionSeconds: r.positionSeconds ?? 0,
      completed: Boolean(r.completed),
      updatedAt: r.updatedAt ?? "",
    });
  }
  return map;
});

/** Completed lessons out of the course's lessons, as a whole percent. */
export function coursePercent(progress: Map<string, LessonProgress>, lessonIds: string[]): number {
  if (lessonIds.length === 0) return 0;
  const done = lessonIds.filter((id) => progress.get(id)?.completed).length;
  return Math.round((done / lessonIds.length) * 100);
}

/** Lessons in the course the learner has completed, out of `lessonCount`. */
export function coursePercentById(
  progress: Map<string, LessonProgress>,
  courseId: string,
  lessonCount: number,
): number | null {
  const rows = [...progress.values()].filter((p) => p.courseId === courseId);
  if (rows.length === 0 || lessonCount <= 0) return null;
  const done = rows.filter((p) => p.completed).length;
  return Math.min(100, Math.round((done / lessonCount) * 100));
}

/** Smallest saved position worth resuming from, and the tail that counts as "finished". */
const MIN_RESUME = 10;
const END_MARGIN = 10;

/** A saved position to resume this lesson from, or null to start at the beginning. */
export function resumePosition(
  entry: LessonProgress | undefined,
  durationSeconds: number | null,
): number | null {
  if (!entry || entry.completed || entry.positionSeconds < MIN_RESUME) return null;
  if (durationSeconds && entry.positionSeconds > durationSeconds - END_MARGIN) return null;
  return Math.floor(entry.positionSeconds);
}

/**
 * Where "Continue Learning" goes. Follows the most recent activity: an unfinished lesson
 * resumes at its position; a finished one moves on to the next unfinished lesson.
 */
export function resumeHref(
  progress: Map<string, LessonProgress>,
  lessons: { id: string; href: string | null; durationSeconds: number | null }[],
): string | null {
  const playable = lessons.filter((l): l is typeof l & { href: string } => Boolean(l.href));
  if (playable.length === 0) return null;

  const latest = playable
    .map((l, index) => ({ l, index, p: progress.get(l.id) }))
    .filter((x) => x.p)
    .sort((a, b) => b.p!.updatedAt.localeCompare(a.p!.updatedAt))[0];
  if (!latest) return playable[0].href;

  if (!latest.p!.completed) {
    const at = resumePosition(latest.p, latest.l.durationSeconds);
    return at ? `${latest.l.href}?t=${at}` : latest.l.href;
  }
  const after = [...playable.slice(latest.index + 1), ...playable.slice(0, latest.index)];
  return (after.find((l) => !progress.get(l.id)?.completed) ?? playable[0]).href;
}

export class InvalidLessonError extends Error {}

/** Deterministic id: one document per (learner, lesson), safe for Sanity ids. */
function progressDocId(userId: string, lessonId: string) {
  return `progress-${userId}-${lessonId}`.replace(/[^A-Za-z0-9_-]/g, "-");
}

/**
 * Saves a learner's position in a lesson. The lesson and its course are validated and
 * derived server-side; completion never reverts. `userId` must come from the session.
 */
export async function recordProgress(
  userId: string,
  update: ProgressUpdate,
): Promise<ProgressUpdateResponse> {
  const lesson = await freshClient.fetch(PROGRESS_LESSON_QUERY, { lessonId: update.lessonId });
  if (!lesson?.courseId) throw new InvalidLessonError(`Unknown lesson ${update.lessonId}`);

  const duration = lesson.duration && lesson.duration > 0 ? lesson.duration : update.durationSeconds;
  const position = Math.round(Math.min(update.positionSeconds, duration || update.positionSeconds));
  const reached = Boolean(update.ended) || (duration > 0 && position >= duration * COMPLETE_RATIO);

  const id = progressDocId(userId, lesson._id);
  const write = getWriteClient();
  const before = await write.getDocument<{ completed?: boolean }>(id);
  const wasCompleted = Boolean(before?.completed);
  const now = new Date().toISOString();

  const patch = write
    .patch(id)
    .set({ positionSeconds: position, durationSeconds: Math.round(duration), updatedAt: now });
  if (reached) patch.set({ completed: true }).setIfMissing({ completedAt: now });

  await write
    .transaction()
    .createIfNotExists({
      _id: id,
      _type: "progress",
      userId,
      lessonId: lesson._id,
      courseId: lesson.courseId,
      positionSeconds: 0,
      completed: false,
    })
    .patch(patch)
    .commit({ visibility: "sync" });

  const completed = wasCompleted || reached;
  return { completed, newlyCompleted: completed && !wasCompleted };
}
