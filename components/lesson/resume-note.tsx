"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { track } from "@/lib/analytics";
import { formatClock } from "@/lib/format";

/**
 * "Resumed at 1:05 · Start from the beginning" under the player. Keeps the value it
 * mounted with: progress refreshes while watching re-render the server parent with a
 * newer position, and the note must describe where playback started, not where it is.
 */
export function ResumeNote({
  resumedAt,
  lessonHref,
  lessonSlug,
}: {
  resumedAt: number | null;
  lessonHref: string;
  lessonSlug: string;
}) {
  const [start] = useState(resumedAt);

  useEffect(() => {
    if (start !== null) track("resume_used", { lessonSlug, positionSeconds: start });
  }, [start, lessonSlug]);

  if (start === null) return null;
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-neutral-700">
      Resumed at {formatClock(start)}
      <span aria-hidden="true">·</span>
      <Link
        href={`${lessonHref}?t=0`}
        className="inline-flex items-center gap-1.5 font-medium text-primary-500 hover:text-primary-600"
      >
        <RotateCcw className="size-3.5" aria-hidden="true" />
        Start from the beginning
      </Link>
    </p>
  );
}
