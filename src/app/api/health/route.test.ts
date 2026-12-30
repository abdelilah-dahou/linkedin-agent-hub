import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const execute = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/server/db", () => ({ getDb: () => ({ execute }) }));

afterEach(() => {
  vi.unstubAllEnvs();
  execute.mockReset();
});

describe("GET /api/health", () => {
  it("reports the first 7 characters of the deployed commit", async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "56d37d608cc84da9181c616296aa7d57f17c05a4");
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, database: "up", version: "56d37d6" });
  });

  it('reports "dev" when no commit is set', async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", undefined);
    expect(await (await GET()).json()).toMatchObject({ version: "dev" });
  });

  it("still reports the version when the database is down", async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "56d37d608cc84da9181c616296aa7d57f17c05a4");
    execute.mockRejectedValue(new Error("no database"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, database: "down", version: "56d37d6" });
  });
});
