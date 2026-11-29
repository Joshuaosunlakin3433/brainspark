import { z } from "zod";

// Shared by POST /api/progress and the video tracker. No secrets, no server imports.

/** A lesson counts as complete once this share of it has been watched (or it ended). */
export const COMPLETE_RATIO = 0.9;

export const progressUpdateSchema = z.object({
  lessonId: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[A-Za-z0-9._-]+$/),
  positionSeconds: z.number().finite().min(0).max(86_400),
  durationSeconds: z.number().finite().min(0).max(86_400),
  ended: z.boolean().optional(),
});

export type ProgressUpdate = z.infer<typeof progressUpdateSchema>;

export type ProgressUpdateResponse = { completed: boolean; newlyCompleted: boolean };
