import "server-only";

import { createClient, type SanityClient } from "next-sanity";

import { client } from "./client";
import { apiVersion, dataset, getWriteToken, projectId } from "./env";

// Fresh reads (no CDN, no 'use cache') for per-learner state that must reflect the last write.
export const freshClient = client.withConfig({ useCdn: false });

let writeClient: SanityClient | null = null;

/** Server-only write client for learner progress. Throws if the write token is missing. */
export function getWriteClient(): SanityClient {
  writeClient ??= createClient({
    projectId,
    dataset,
    apiVersion,
    token: getWriteToken(),
    useCdn: false,
    perspective: "published",
  });
  return writeClient;
}
