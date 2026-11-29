import Link from "next/link";
import { RotateCcw, VideoOff } from "lucide-react";
import { TrackOnMount } from "@/components/analytics/track-on-mount";
import { formatClock } from "@/lib/format";
import { getViewerProgress, resumePosition } from "@/lib/progress";
import { parseStartSeconds, parseVideoUrl } from "@/lib/video";
import { VideoTracker } from "./video-tracker";

const frame =
  "relative aspect-video w-full overflow-hidden rounded-md bg-neutral-900 shadow-lg";

/**
 * Provider embed with its own player and controls. Never a custom player (AGENTS.md §7).
 * Starts at `?t=` when given; otherwise a signed-in learner resumes where they left off.
 */
export async function LessonVideo({
  videoUrl,
  title,
  lessonId,
  lessonSlug,
  courseSlug,
  durationSeconds,
  lessonHref,
  searchParams,
}: {
  videoUrl: string | null;
  title: string;
  lessonId: string;
  lessonSlug: string;
  courseSlug: string;
  durationSeconds: number | null;
  lessonHref: string;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ t }, progress] = await Promise.all([searchParams, getViewerProgress()]);
  const video = parseVideoUrl(videoUrl);

  if (!video) {
    return (
      <div className={`${frame} flex flex-col items-center justify-center gap-3 text-neutral-300`}>
        <VideoOff className="size-8" strokeWidth={1.5} aria-hidden="true" />
        <p className="text-body">Video unavailable</p>
      </div>
    );
  }

  // An explicit ?t= (search result, "start over") always wins over the saved position.
  const resumed = t === undefined && progress ? resumePosition(progress.get(lessonId), durationSeconds) : null;
  const start = resumed ?? parseStartSeconds(t);

  return (
    <>
      <div className={frame}>
        <VideoTracker
          // Remount when the start time changes so the provider seeks to it.
          key={`${video.id}-${start}`}
          src={video.embedUrl(start)}
          title={title}
          provider={video.provider}
          lessonId={lessonId}
          lessonSlug={lessonSlug}
          courseSlug={courseSlug}
          startSeconds={start}
          signedIn={progress !== null}
        />
      </div>
      {resumed !== null && (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-neutral-700">
          <TrackOnMount event="resume_used" props={{ lessonSlug, positionSeconds: resumed }} />
          Resumed at {formatClock(resumed)}
          <span aria-hidden="true">·</span>
          <Link
            href={`${lessonHref}?t=0`}
            className="inline-flex items-center gap-1.5 font-medium text-primary-500 hover:text-primary-600"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Start from the beginning
          </Link>
        </p>
      )}
    </>
  );
}

export function LessonVideoSkeleton() {
  return <div aria-hidden="true" className={`${frame} animate-pulse`} />;
}
