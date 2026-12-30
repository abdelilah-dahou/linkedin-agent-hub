import { describe, expect, it } from "vitest";
import type { Database } from "../db";
import { connectionStatus } from "./connection";

const DAY = 24 * 60 * 60 * 1000;

function dbWith(rows: { name: string; expiresAt: Date }[]): Pick<Database, "select"> {
  return { select: () => ({ from: () => ({ where: async () => rows }) }) } as unknown as Database;
}

describe("connectionStatus", () => {
  it.each([
    [30 * DAY, "connected"],
    [6 * DAY, "expiring"],
    [-1000, "expired"],
  ])("with %i ms left is %s", async (left, state) => {
    const status = await connectionStatus(dbWith([{ name: "Olive", expiresAt: new Date(Date.now() + left) }]));
    expect(status.state).toBe(state);
  });

  it("is missing without a connection", async () => {
    expect((await connectionStatus(dbWith([]))).state).toBe("missing");
  });
});
