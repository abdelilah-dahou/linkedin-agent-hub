import "server-only";

/** The deployed commit (Vercel sets VERCEL_GIT_COMMIT_SHA on every deployment), or "dev" elsewhere. */
export function deployedVersion(): string {
  return process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || "dev";
}
