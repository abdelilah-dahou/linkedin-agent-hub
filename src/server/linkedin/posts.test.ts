import { afterEach, describe, expect, it, vi } from "vitest";
import { postUrl, sendPost, toLittleText } from "./posts";

const access = { accessToken: "token-value", memberSub: "abc" };
const post = { body: "Hello", linkUrl: null, linkTitle: null };

afterEach(() => vi.unstubAllGlobals());

function answerWith(answer: () => Promise<Response>) {
  const fetch = vi.fn(answer);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("toLittleText", () => {
  it.each([
    ["Plain text, with punctuation: yes!", "Plain text, with punctuation: yes!"],
    ["Up (a lot) *now* [x] {y} <z> a_b ~ | @me", "Up \\(a lot\\) \\*now\\* \\[x\\] \\{y\\} \\<z\\> a\\_b \\~ \\| \\@me"],
    ["back\\slash", "back\\\\slash"],
    ["We are #hiring!", "We are {hashtag|\\#|hiring}!"],
    ["#Été2027 #dev_ops", "{hashtag|\\#|Été2027} {hashtag|\\#|dev\\_ops}"],
    ["We are #1, in C# too", "We are \\#1, in C\\# too"],
  ])("%s", (text, expected) => expect(toLittleText(text)).toBe(expected));
});

describe("sendPost", () => {
  it.each([400, 401, 403, 422, 426, 429])("treats %i as refused, so nothing was posted", async (status) => {
    answerWith(async () => Response.json({ message: "no" }, { status }));
    expect(await sendPost(access, post)).toMatchObject({ kind: "refused", status });
  });

  it.each([408, 500, 502, 504])("treats %i as unknown, because the post may be online", async (status) => {
    const fetch = answerWith(async () => Response.json({ message: "?" }, { status }));
    expect(await sendPost(access, post)).toEqual({ kind: "unknown" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("treats a timeout or a dropped connection as unknown and does not try again", async () => {
    const fetch = answerWith(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await sendPost(access, post)).toEqual({ kind: "unknown" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("counts a success without an id as published", async () => {
    answerWith(async () => new Response(null, { status: 201 }));
    expect(await sendPost(access, post)).toEqual({ kind: "published", urn: null });
  });

  it("never repeats the access token in the reason", async () => {
    answerWith(async () => Response.json({ message: "Bad token token-value" }, { status: 400 }));
    expect(JSON.stringify(await sendPost(access, post))).not.toContain("token-value");
  });
});

describe("postUrl", () => {
  it("links only to real post ids", () => {
    expect(postUrl("urn:li:share:123")).toBe("https://www.linkedin.com/feed/update/urn:li:share:123/");
    expect(postUrl("urn:li:share:1/../../evil")).toBeNull();
    expect(postUrl(null)).toBeNull();
  });
});
