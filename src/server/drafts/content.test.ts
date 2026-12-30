import { describe, expect, it } from "vitest";
import { contentHash, postContentSchema, rewriteSchema, toColumns } from "./content";

const ok = (input: unknown) => postContentSchema.safeParse(input).success;

describe("post content", () => {
  it("accepts text, hashtags, emoji and a complete link card", () => {
    expect(ok({ text: "Hello 👋\n\n#hiring" })).toBe(true);
    expect(ok({ text: "Read this", link_url: "https://example.com/a", link_title: "A page" })).toBe(true);
  });

  it("rejects empty, oversized and half-complete posts", () => {
    expect(ok({ text: "  \n " })).toBe(false);
    expect(ok({ text: "x".repeat(3000) })).toBe(true);
    expect(ok({ text: "x".repeat(3001) })).toBe(false);
    expect(ok({ text: "a", link_url: "https://example.com" })).toBe(false);
    expect(ok({ text: "a", link_title: "No address" })).toBe(false);
  });

  it("rejects links that are not https", () => {
    for (const link_url of ["http://example.com", "javascript:alert(1)", "example.com"]) {
      expect(ok({ text: "a", link_url, link_title: "t" })).toBe(false);
    }
  });

  it("rejects characters that make text look different from what is published", () => {
    expect(ok({ text: "safe \u202Eevil" })).toBe(false);
    expect(ok({ text: "null \u0000" })).toBe(false);
    expect(ok({ text: "tab\tand\nnewline" })).toBe(true);
  });
});

describe("profile rewrites", () => {
  const fits = (section: string, length: number, role?: string) =>
    rewriteSchema.safeParse({ section, text: "x".repeat(length), role }).success;

  it("applies each section's limit", () => {
    expect([fits("headline", 220), fits("headline", 221)]).toEqual([true, false]);
    expect([fits("about", 2600), fits("about", 2601)]).toEqual([true, false]);
    expect([fits("experience", 2000, "CTO"), fits("experience", 2001, "CTO")]).toEqual([true, false]);
  });

  it("needs to know which role an experience rewrite is for", () => {
    expect(fits("experience", 10)).toBe(false);
  });
});

describe("contentHash", () => {
  const base = toColumns({ text: "a", link_url: "https://example.com", link_title: "t" });

  it("changes with the text, the link and the link's title", () => {
    const variants = [base, { ...base, body: "b" }, { ...base, linkUrl: null }, { ...base, linkTitle: "u" }];
    expect(new Set(variants.map(contentHash)).size).toBe(4);
    expect(contentHash({ ...base })).toBe(contentHash(base));
  });
});
