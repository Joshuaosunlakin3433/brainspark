import { ProgressBar } from "@/components/ui";
import { coursePercent, getViewerProgress, hasStarted } from "@/lib/progress";

/** Catalog card progress line; renders only for a signed-in learner who started the course. */
export async function CourseCardProgress({
  courseId,
  totalSeconds,
}: {
  courseId: string;
  totalSeconds: number | null;
}) {
  const progress = await getViewerProgress();
  if (!progress || !hasStarted(progress, courseId)) return null;
  const percent = coursePercent(progress, courseId, totalSeconds);
  return <ProgressBar value={percent} label="Your progress" className="mb-4 gap-4" />;
}
