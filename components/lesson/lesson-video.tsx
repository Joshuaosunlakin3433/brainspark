import { VideoOff } from "lucide-react";
import { getViewerProgress, resumePosition } from "@/lib/progress";
import { parseStartSeconds, parseVideoUrl } from "@/lib/video";
import { ResumeNote } from "./resume-note";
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
  // Remount only for another video or an explicit ?t= (search result, "start over").
  // Not for the resume position: it changes on every progress refresh while watching.
  const mountKey = `${video.id}-${typeof t === "string" ? t : "resume"}`;

  return (
    <>
      <div className={frame}>
        <VideoTracker
          key={mountKey}
          src={video.embedUrl(start)}
          title={title}
          provider={video.provider}
          lessonId={lessonId}
          lessonSlug={lessonSlug}
          courseSlug={courseSlug}
          startSeconds={start}
        />
      </div>
      <ResumeNote key={mountKey} resumedAt={resumed} lessonHref={lessonHref} lessonSlug={lessonSlug} />
    </>
  );
}

export function LessonVideoSkeleton() {
  return <div aria-hidden="true" className={`${frame} animate-pulse`} />;
}
