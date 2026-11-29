"use client";

import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import type { ProgressUpdate, ProgressUpdateResponse } from "@/lib/progress-types";
import type { VideoProvider } from "@/lib/video";

const SAVE_EVERY_MS = 15_000;
const MILESTONES = [25, 50, 75, 100] as const;
// YouTube player states, as sent in onStateChange / infoDelivery.playerState.
const PLAYING = 1;
const PAUSED = 2;
const ENDED = 0;

/**
 * The provider embed (the provider's own player and controls, AGENTS.md §7) plus
 * listeners that save the learner's position through POST /api/progress and send
 * video analytics. Only YouTube is tracked so far; Vimeo and Bunny just play.
 *
 * YouTube: the embed (enablejsapi=1) posts its state to this page once asked to
 * ("listening"). We read those messages directly instead of loading Google's
 * IFrame API script, which attached duplicate player objects to a React-owned
 * iframe and left the one we held reading a stale time.
 */
export function VideoTracker({
  src,
  title,
  provider,
  lessonId,
  lessonSlug,
  courseSlug,
  startSeconds,
}: {
  src: string;
  title: string;
  provider: VideoProvider;
  lessonId: string;
  lessonSlug: string;
  courseSlug: string;
  startSeconds: number;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  // Pinned for this mount: progress refreshes re-render the server parent with a newer
  // resume position, and changing src would reload the player mid-play.
  const [mountedSrc] = useState(src);
  const [mountedStart] = useState(startSeconds);
  const router = useRouter();
  // Signed-in state and tokens come from Clerk in the browser, not the server render: a
  // server render can see an expired session cookie, while getToken() renews it.
  const { isSignedIn, getToken } = useAuth();
  const authRef = useRef({ isSignedIn, getToken });
  useEffect(() => {
    authRef.current = { isSignedIn, getToken };
  }, [isSignedIn, getToken]);

  useEffect(() => {
    if (provider !== "youtube" || !iframeRef.current) return;
    const iframe = iframeRef.current;
    const embedOrigin = new URL(mountedSrc).origin;
    const channelId = `bs-${Math.random().toString(36).slice(2)}`;

    let currentTime = mountedStart;
    let duration = 0;
    let state = -1;
    let played = false;
    let completedHere = false;
    let heardFromEmbed = false;
    let saveTimer: number | undefined;
    const reached = new Set<number>();
    let disposed = false;

    async function save(ended = false) {
      if (!authRef.current.isSignedIn || !played) return;
      const body: ProgressUpdate = {
        lessonId,
        positionSeconds: Math.max(0, Math.floor(currentTime)),
        durationSeconds: Math.max(0, Math.floor(duration)),
        ...(ended ? { ended } : {}),
      };
      try {
        // A fresh session token (renewed if expired) also refreshes the session cookie,
        // so the router.refresh() below renders as signed in.
        const token = await authRef.current.getToken();
        if (!token) return;
        const res = await fetch("/api/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify(body),
          keepalive: true,
        });
        if (!res.ok) return;
        const result = (await res.json()) as ProgressUpdateResponse;
        if (result.newlyCompleted && !completedHere) {
          completedHere = true;
          track("lesson_completed", { lessonSlug, courseSlug });
        }
        // Re-render the server-side progress (sidebar %, module checks) and drop stale
        // client-cached pages, so the course page and My Learning show current numbers.
        if (!disposed) router.refresh();
      } catch {
        // Offline or navigating away: the next save catches up.
      }
    }

    function checkMilestones() {
      if (duration <= 0) return;
      const percent = (currentTime / duration) * 100;
      for (const m of MILESTONES) {
        if (percent >= (m === 100 ? 99 : m) && !reached.has(m)) {
          reached.add(m);
          track("video_progress", { lessonSlug, percent: m });
        }
      }
    }

    function onState(next: number) {
      if (next === state) return;
      state = next;
      if (process.env.NODE_ENV !== "production") iframe.dataset.trackState = String(next);
      if (next === PLAYING) {
        if (!played) {
          played = true;
          track("video_played", { lessonSlug, provider, startSeconds: mountedStart });
        }
        window.clearInterval(saveTimer);
        saveTimer = window.setInterval(() => void save(), SAVE_EVERY_MS);
      } else if (next === PAUSED || next === ENDED) {
        window.clearInterval(saveTimer);
        checkMilestones();
        void save(next === ENDED);
      }
    }

    function onMessage(event: MessageEvent) {
      if (event.source !== iframe.contentWindow || event.origin !== embedOrigin) return;
      let data: { event?: string; info?: unknown };
      try {
        data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      heardFromEmbed = true;
      if (data.event === "onStateChange" && typeof data.info === "number") {
        onState(data.info);
      } else if (data.event === "infoDelivery" || data.event === "initialDelivery") {
        const info = (data.info ?? {}) as { currentTime?: number; duration?: number; playerState?: number };
        if (typeof info.currentTime === "number") currentTime = info.currentTime;
        if (typeof info.duration === "number" && info.duration > 0) duration = info.duration;
        if (process.env.NODE_ENV !== "production") iframe.dataset.trackTime = String(Math.floor(currentTime));
        checkMilestones();
        if (typeof info.playerState === "number") onState(info.playerState);
      }
    }

    // True once the frame holds the cross-origin embed. While it is still about:blank it
    // shares our origin, and posting to the embed origin would only log a warning.
    function embedLoaded() {
      try {
        void iframe.contentWindow?.location.href;
        return false;
      } catch {
        return true;
      }
    }

    // Ask the embed to start posting events; repeat until it answers (it may still be loading).
    function subscribe() {
      if (!embedLoaded()) return;
      iframe.contentWindow?.postMessage(
        JSON.stringify({ event: "listening", id: channelId, channel: "widget" }),
        embedOrigin,
      );
    }
    const subscribeTimer = window.setInterval(() => {
      if (heardFromEmbed) window.clearInterval(subscribeTimer);
      else subscribe();
    }, 500);
    iframe.addEventListener("load", subscribe);
    subscribe();

    function onHide() {
      if (document.visibilityState === "hidden") void save();
    }
    window.addEventListener("message", onMessage);
    document.addEventListener("visibilitychange", onHide);

    return () => {
      disposed = true;
      window.clearInterval(subscribeTimer);
      window.clearInterval(saveTimer);
      iframe.removeEventListener("load", subscribe);
      window.removeEventListener("message", onMessage);
      document.removeEventListener("visibilitychange", onHide);
      void save();
    };
  }, [provider, mountedSrc, mountedStart, lessonId, lessonSlug, courseSlug, router]);

  return (
    <iframe
      ref={iframeRef}
      src={mountedSrc}
      title={`Video: ${title}`}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
      className="absolute inset-0 size-full border-0"
    />
  );
}
