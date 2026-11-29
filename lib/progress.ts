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
  /** Furthest point ever reached; never decreases (older records: the position). */
  maxPositionSeconds: number;
  durationSeconds: number;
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
      maxPositionSeconds: Math.max(r.maxPositionSeconds ?? 0, r.positionSeconds ?? 0),
      durationSeconds: r.durationSeconds ?? 0,
      completed: Boolean(r.completed),
      updatedAt: r.updatedAt ?? "",
    });
  }
  return map;
});

/** True when the learner has any progress record in this course. */
export function hasStarted(progress: Map<string, LessonProgress>, courseId: string): boolean {
  for (const p of progress.values()) if (p.courseId === courseId) return true;
  return false;
}

/**
 * Share of the course's video watched, as a whole percent: a completed lesson counts in
 * full, an unfinished one up to the furthest point reached. `totalSeconds` is the sum of
 * the course's lesson durations. Floored, so 100 means everything was watched.
 */
export function coursePercent(
  progress: Map<string, LessonProgress>,
  courseId: string,
  totalSeconds: number | null | undefined,
): number {
  if (!totalSeconds || totalSeconds <= 0) return 0;
  let watched = 0;
  for (const p of progress.values()) {
    if (p.courseId !== courseId) continue;
    watched += p.completed ? p.durationSeconds : Math.min(p.maxPositionSeconds, p.durationSeconds);
  }
  return Math.min(100, Math.floor((watched / totalSeconds) * 100));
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
 * Where "Continue Learning" goes. Follows the most recent activity: an unfinished lesson,
 * or after a finished one, the next unfinished lesson. Plain lesson URL (no ?t=): the
 * lesson page resumes at the saved position itself and shows "Resumed at …".
 */
export function resumeHref(
  progress: Map<string, LessonProgress>,
  lessons: { id: string; href: string | null }[],
): string | null {
  const playable = lessons.filter((l): l is typeof l & { href: string } => Boolean(l.href));
  if (playable.length === 0) return null;

  const latest = playable
    .map((l, index) => ({ l, index, p: progress.get(l.id) }))
    .filter((x) => x.p)
    .sort((a, b) => b.p!.updatedAt.localeCompare(a.p!.updatedAt))[0];
  if (!latest) return playable[0].href;

  if (!latest.p!.completed) return latest.l.href;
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
  const before = await write.getDocument<{
    completed?: boolean;
    positionSeconds?: number;
    maxPositionSeconds?: number;
  }>(id);
  const wasCompleted = Boolean(before?.completed);
  const furthest = Math.max(position, before?.maxPositionSeconds ?? before?.positionSeconds ?? 0);
  const now = new Date().toISOString();

  // A position under MIN_RESUME (a lesson opened and left at the start) never replaces a
  // real resume point; the record still counts as recent activity.
  const keepPosition = position < MIN_RESUME && (before?.positionSeconds ?? 0) >= MIN_RESUME;
  const patch = write.patch(id).set({
    ...(keepPosition ? {} : { positionSeconds: position }),
    maxPositionSeconds: furthest,
    durationSeconds: Math.round(duration),
    updatedAt: now,
  });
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
