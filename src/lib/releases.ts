// 版本号：官网也没写死 —— 它的下载按钮直接指向 releases/latest（服务端 302 到当前资产）。
// 这里同样「每次访问问一次 GitHub」，但只问 /releases/latest（约 32 KB）；
// 那个 releases?per_page=100 有 3 MB，绝对不能放在首屏。
//
// 分工：
//   latest  → 每次访问现问（本机 sessionStorage 缓存 10 分钟）
//   stable  → 构建时算好写进 data/versions.json（每 6 小时随数据刷新），定义见 pickChannels
// 兜底链：live → data/versions.json → config.json。

const LATEST_API = "https://api.github.com/repos/yetone/magpie-releases/releases/latest";
const CACHE_KEY = "magpiehub:release-latest";
const TTL_MS = 10 * 60_000;
/** 「稳定版」= 发布满 24 小时的最近一版。上游一天发 60+ 个版本，一页 100 条只覆盖 1.6 天。 */
export const STABLE_AGE_MS = 24 * 60 * 60_000;

export interface ReleaseInfo {
  latest: string;
  stable: string | null;
  latestAt?: string;
  /** github = 刚问的线上接口；snapshot = 构建时抓的；config = 写死的兜底 */
  source: "github" | "snapshot" | "config";
}

interface RawRelease {
  tag_name?: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
}

const stripV = (tag: string) => tag.trim().replace(/^v/i, "");

/** 构建脚本用的：从 releases 列表里挑 latest 与 stable（同一份规则，别两边漂移）。 */
export function pickChannels(list: RawRelease[], now = Date.now()) {
  const usable = list
    .filter((item) => item?.tag_name && !item.draft && !item.prerelease)
    .map((item) => ({ version: stripV(String(item.tag_name)), publishedAt: item.published_at ?? "" }))
    .filter((item) => item.version);
  const latest = usable[0] ?? null;
  const stable =
    usable.find((item) => {
      const at = Date.parse(item.publishedAt);
      return Number.isFinite(at) && now - at >= STABLE_AGE_MS;
    }) ?? null;
  return { latest, stable };
}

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
    // 隐私模式写不了，认了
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

/**
 * @param snapshot 构建时写进 data/versions.json 的兜底（latest + stable）
 * @param fallback config.json 里写死的常量（最后的兜底）
 */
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

/** 资产地址：最新版永远走 releases/latest（版本号再怎么滞后也不会下错包），稳定版走具体 tag。 */
export function assetUrl(channel: "latest" | "stable", version: string, file: string) {
  return channel === "latest"
    ? `https://github.com/yetone/magpie-releases/releases/latest/download/${file}`
    : `https://github.com/yetone/magpie-releases/releases/download/v${version}/${file}`;
}
