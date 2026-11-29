import { ProgressBar } from "@/components/ui";
import { coursePercentById, getViewerProgress } from "@/lib/progress";

/** Catalog card progress line; renders only for a signed-in learner who started the course. */
export async function CourseCardProgress({
  courseId,
  lessonCount,
}: {
  courseId: string;
  lessonCount: number;
}) {
  const progress = await getViewerProgress();
  const percent = progress ? coursePercentById(progress, courseId, lessonCount) : null;
  if (percent === null) return null;
  return <ProgressBar value={percent} label="Your progress" className="mb-4 gap-4" />;
}
