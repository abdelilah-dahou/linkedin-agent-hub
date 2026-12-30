import { describe, expect, it, vi } from "vitest";

// Server Actions can be called by anyone who can send a POST, so each one must check the owner
// itself. This finds every action in the dashboard, including ones added later.

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => undefined }) }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/cache", () => ({ refresh: () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirected to ${path}`);
  },
}));
vi.mock("@/server/db", () => ({
  getDb: () =>
    new Proxy({}, {
      get() {
        throw new Error("reached the database without a session");
      },
    }),
}));

type Action = (...args: unknown[]) => Promise<unknown>;
const modules = import.meta.glob<Record<string, Action>>("./**/actions.ts", { eager: true });
const actions = Object.entries(modules).flatMap(([file, exports]) =>
  Object.entries(exports).map(([name, action]) => ({ name: `${file} ${name}`, action })),
);

describe("dashboard Server Actions", () => {
  it("are found", () => expect(actions.length).toBeGreaterThanOrEqual(9));

  it.each(actions)("$name turns away anyone who is not the owner", async ({ action }) => {
    const form = new FormData();
    form.set("id", "8b9f4b7e-0c55-4f0e-9f43-5a3f1f7a3c11");
    form.set("name", "intruder");
    form.set("client", "other");
    form.set("seenHash", "a".repeat(64));
    form.set("text", "intruder");
    form.set("note", "intruder");
    form.set("status", "applied");
    form.set("online", "no");
    // Form actions take the form first; useActionState actions take it second.
    await expect(action(action.length > 1 ? {} : form, form)).rejects.toThrow("redirected to /sign-in");
  });
});
