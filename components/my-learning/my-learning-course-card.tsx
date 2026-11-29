import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CircleCheck } from "lucide-react";
import { CourseCard, ProgressBar } from "@/components/ui";
import { capitalize, formatDuration } from "@/lib/format";
import type { getCoursesByIds } from "@/lib/sanity/data";
import { urlFor } from "@/lib/sanity/image";

export type MyLearningCourse = Awaited<ReturnType<typeof getCoursesByIds>>[number];

/**
 * A started course: the catalog card plus the learner's progress and a resume link.
 * The card body opens the course page; "Continue" sits above that full-card link.
 */
export function MyLearningCourseCard({
  course,
  percent,
  completedLessons,
  totalLessons,
  resumeHref,
}: {
  course: MyLearningCourse;
  percent: number;
  completedLessons: number;
  totalLessons: number;
  resumeHref: string | null;
}) {
  const done = totalLessons > 0 && completedLessons === totalLessons;
  const action = done ? "Review course" : "Continue";
  const actionHref = done ? `/courses/${course.slug}` : resumeHref;

  return (
    <CourseCard
      layout="stacked"
      href={`/courses/${course.slug}`}
      icon={
        course.icon?.asset ? (
          <Image
            src={urlFor(course.icon).width(144).height(144).url()}
            alt={course.icon.alt ?? ""}
            width={72}
            height={72}
            className="size-18 object-contain"
          />
        ) : null
      }
      title={course.title ?? ""}
      summary={course.summary ?? ""}
      level={capitalize(course.level)}
      duration={formatDuration(course.durationSeconds)}
      moduleCount={course.moduleCount ?? 0}
      progress={
        <div className="mt-7 mb-5 flex flex-col gap-3">
          <ProgressBar value={percent} label={`${course.title} progress`} className="gap-4" />
          <div className="flex items-center justify-between gap-4 text-small text-neutral-700">
            {done ? (
              <span className="flex items-center gap-1.5 font-medium text-neutral-900">
                <CircleCheck className="size-4 text-success-500" aria-hidden="true" />
                Completed
              </span>
            ) : (
              <span>
                {completedLessons} of {totalLessons} lessons
              </span>
            )}
            {actionHref && (
              <Link
                href={actionHref}
                className="relative z-10 inline-flex items-center gap-1.5 rounded-xs font-medium text-primary-500 transition-colors hover:text-primary-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-400"
              >
                {action}
                <span className="sr-only"> {course.title}</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      }
    />
  );
}
