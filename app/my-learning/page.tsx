import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { ArrowRight } from "lucide-react";
import { TrackOnMount } from "@/components/analytics/track-on-mount";
import { DecorativeBars } from "@/components/decorative-bars";
import {
  MyLearningCourseCard,
  type MyLearningCourse,
} from "@/components/my-learning/my-learning-course-card";
import { SiteHeader } from "@/components/site-header";
import { Breadcrumbs } from "@/components/ui";
import { coursePercent, getViewerProgress, resumeHref, type LessonProgress } from "@/lib/progress";
import { getCoursesByIds } from "@/lib/sanity/data";
import { MyLearningSkeleton } from "./skeleton";

export const metadata: Metadata = {
  title: "My Learning | BrainSpark",
  description: "Your courses in progress and completed on BrainSpark.",
  robots: { index: false },
};

// The frame renders instantly; the learner's courses stream in. Protected in the page
// itself (auth.protect()), not by a middleware path match.
export default function MyLearningPage() {
  return (
    <div className="flex flex-1 flex-col bg-canvas bg-hatch">
      <div className="mx-auto flex w-full max-w-270 flex-1 flex-col bg-canvas min-[1080px]:border-x min-[1080px]:border-neutral-200">
        <SiteHeader active="my-learning" />
        <main className="flex flex-1 flex-col">
          <section aria-labelledby="my-learning" className="px-5 pt-8 pb-10 sm:px-13 sm:pt-12">
            <Breadcrumbs
              className="text-body text-neutral-700 sm:text-[15px]"
              items={[{ label: "Home", href: "/" }, { label: "My Learning" }]}
            />
            <Suspense fallback={<MyLearningSkeleton />}>
              <MyLearningContent />
            </Suspense>
          </section>
          <DecorativeBars className="mt-auto" />
        </main>
      </div>
    </div>
  );
}

type Entry = {
  course: MyLearningCourse;
  percent: number;
  completedLessons: number;
  totalLessons: number;
  resumeHref: string | null;
  lastActivity: string;
};

async function MyLearningContent() {
  await auth.protect();
  const progress = (await getViewerProgress()) ?? new Map<string, LessonProgress>();

  const courseIds = [...new Set([...progress.values()].map((p) => p.courseId))].sort();
  const courses = courseIds.length > 0 ? await getCoursesByIds(courseIds) : [];

  const entries: Entry[] = courses
    .filter((c) => c.slug)
    .map((course) => {
      const lessons = (course.lessons ?? []).filter((l) => l !== null);
      const lessonIds = lessons.map((l) => l._id);
      const records = [...progress.values()].filter((p) => p.courseId === course._id);
      return {
        course,
        percent: coursePercent(progress, course._id, course.durationSeconds),
        completedLessons: lessonIds.filter((id) => progress.get(id)?.completed).length,
        totalLessons: lessonIds.length,
        resumeHref: resumeHref(
          progress,
          lessons.map((l) => ({
            id: l._id,
            href: l.slug ? `/courses/${course.slug}/lessons/${l.slug}` : null,
          })),
        ),
        lastActivity: records.reduce((a, r) => (r.updatedAt > a ? r.updatedAt : a), ""),
      };
    })
    .sort((a, b) => b.lastActivity.localeCompare(a.lastActivity));

  // Completed = every lesson completed; the watch-time % alone could round to 100 early.
  const isDone = (e: Entry) => e.totalLessons > 0 && e.completedLessons === e.totalLessons;
  const inProgress = entries.filter((e) => !isDone(e));
  const completed = entries.filter(isDone);

  return (
    <>
      <TrackOnMount
        event="my_learning_viewed"
        props={{ inProgress: inProgress.length, completed: completed.length }}
      />
      <div className="mt-8 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <h1
          id="my-learning"
          className="font-display text-h1 font-medium tracking-tight text-neutral-900"
        >
          My Learning
        </h1>
        {entries.length > 0 && (
          <p className="text-body-lg text-neutral-700">
            {inProgress.length} in progress · {completed.length} completed
          </p>
        )}
      </div>

      {entries.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          {inProgress.length > 0 && (
            <CourseSection id="in-progress" title="In progress" entries={inProgress} />
          )}
          {completed.length > 0 && (
            <CourseSection id="completed" title="Completed" entries={completed} />
          )}
        </>
      )}
    </>
  );
}

function CourseSection({ id, title, entries }: { id: string; title: string; entries: Entry[] }) {
  return (
    <section aria-labelledby={id} className="mt-9">
      <h2 id={id} className="font-display text-h2 font-medium text-neutral-900">
        {title}
      </h2>
      <ul className="mt-5 grid gap-4.5 sm:grid-cols-2 lg:grid-cols-3">
        {entries.map((e) => (
          <li key={e.course._id} className="min-h-93">
            <MyLearningCourseCard
              course={e.course}
              percent={e.percent}
              completedLessons={e.completedLessons}
              totalLessons={e.totalLessons}
              resumeHref={e.resumeHref}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function EmptyState() {
  return (
    <div className="mt-9 flex flex-col items-start gap-5 rounded-md border border-neutral-200 bg-white px-6 py-8 shadow-sm sm:px-8">
      <div>
        <p className="text-body-lg font-medium text-neutral-900">You haven’t started a course yet</p>
        <p className="mt-1.5 text-body text-neutral-700">
          Pick a course and press play. Your progress and where you left off will show up here.
        </p>
      </div>
      <Link
        href="/courses"
        className="inline-flex h-12 items-center gap-3 rounded-sm bg-primary-500 px-6 text-body font-medium text-white shadow-md transition-colors hover:bg-primary-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-400"
      >
        Explore Courses
        <ArrowRight className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </div>
  );
}
