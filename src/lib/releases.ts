
import { releaseAssetUrl } from "../../shared/releases.mjs";

const LATEST_API = "https://api.github.com/repos/yetone/magpie-releases/releases/latest";
const CACHE_KEY = "magpiehub:release-latest";
const TTL_MS = 10 * 60_000;

export interface ReleaseInfo {
  latest: string;
  stable: string | null;
  latestAt?: string;
  source: "github" | "snapshot" | "config";
}

interface RawRelease {
  tag_name?: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
}

const stripV = (tag: string) => tag.trim().replace(/^v/i, "");

function readCache(): { latest: string; latestAt?: string } | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: number; latest?: string; latestAt?: string };
    if (!parsed?.at || !parsed.latest) return null;
    if (Date.now() - parsed.at > TTL_MS) return null;
    return { latest: parsed.latest, latestAt: parsed.latestAt };
  } catch {
    return null;
  }
}

function writeCache(latest: string, latestAt?: string) {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), latest, latestAt }));
  } catch {
  }
}

async function fetchLatest(): Promise<{ version: string; publishedAt?: string } | null> {
  try {
    const res = await fetch(LATEST_API, {
      headers: { accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return null;
    const data = (await res.json()) as RawRelease;
    const tag = typeof data?.tag_name === "string" ? stripV(data.tag_name) : "";
    if (!tag) return null;
    return { version: tag, publishedAt: data.published_at || undefined };
  } catch {
    return null;
  }
}

export async function loadReleaseInfo(
  snapshot: { latest?: string; stable?: string } | null,
  fallback: { magpieVersion?: string; magpieStableVersion?: string }
): Promise<ReleaseInfo | null> {
  const stable = snapshot?.stable ?? fallback.magpieStableVersion ?? null;

  const cached = readCache();
  if (cached) return { latest: cached.latest, stable, latestAt: cached.latestAt, source: "github" };

  const live = await fetchLatest();
  if (live) {
    writeCache(live.version, live.publishedAt);
    return { latest: live.version, stable, latestAt: live.publishedAt, source: "github" };
  }

  if (snapshot?.latest) return { latest: snapshot.latest, stable, source: "snapshot" };
  if (fallback.magpieVersion) {
    return { latest: fallback.magpieVersion, stable: fallback.magpieStableVersion ?? null, source: "config" };
  }
  return null;
}

export const assetUrl = releaseAssetUrl as (
  channel: "latest" | "stable",
  version: string,
  file: string
) => string;
