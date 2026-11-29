import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { coursePercent, getViewerProgress, resumeHref } from "@/lib/progress";
import { CourseProgressBar } from "./course-progress-bar";

export type ResumeLesson = { id: string; href: string | null; durationSeconds: number | null };

/** The hero "Continue Learning" button. Static: first lesson. */
export function HeroContinueLink({ href }: { href: string | null }) {
  if (!href) return null;
  return (
    <Link
      href={href}
      className="inline-flex h-15 items-center gap-5 rounded-sm bg-primary-500 px-6.5 text-body-lg font-medium text-white shadow-md transition-colors hover:bg-primary-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-400"
    >
      Continue Learning
      <ArrowRight className="size-5.5" strokeWidth={1.75} aria-hidden="true" />
    </Link>
  );
}

/** Hero button pointing at the signed-in learner's resume lesson (and second). */
export async function ViewerHeroContinueLink({
  lessons,
  fallbackHref,
}: {
  lessons: ResumeLesson[];
  fallbackHref: string | null;
}) {
  const progress = await getViewerProgress();
  return <HeroContinueLink href={progress ? resumeHref(progress, lessons) : fallbackHref} />;
}

/** Sticky "Your Progress" bar with the learner's real percent and resume link. */
export async function ViewerCourseProgressBar({
  courseId,
  totalSeconds,
  lessons,
  fallbackHref,
}: {
  courseId: string;
  totalSeconds: number | null;
  lessons: ResumeLesson[];
  fallbackHref: string | null;
}) {
  const progress = await getViewerProgress();
  if (!progress) return <CourseProgressBar percent={0} continueHref={fallbackHref} />;
  return (
    <CourseProgressBar
      percent={coursePercent(progress, courseId, totalSeconds)}
      continueHref={resumeHref(progress, lessons)}
    />
  );
}
