import { afterEach, describe, expect, it, vi } from "vitest";
import { apiUrl, oauthUrl } from "./endpoints";

afterEach(() => vi.unstubAllEnvs());

describe("LinkedIn addresses", () => {
  it("are LinkedIn's own by default", () => {
    expect(oauthUrl("accessToken")).toBe("https://www.linkedin.com/oauth/v2/accessToken");
    expect(apiUrl("/v2/userinfo")).toBe("https://api.linkedin.com/v2/userinfo");
  });

  it("use the fake server only on this machine", () => {
    vi.stubEnv("LINKEDIN_FAKE_URL", "http://127.0.0.1:3101");
    expect(apiUrl("/v2/userinfo")).toBe("http://127.0.0.1:3101/v2/userinfo");
  });

  it("ignore the fake server on Vercel and at any other address", () => {
    vi.stubEnv("LINKEDIN_FAKE_URL", "https://evil.example.invalid");
    expect(apiUrl("/v2/userinfo")).toBe("https://api.linkedin.com/v2/userinfo");
    vi.stubEnv("LINKEDIN_FAKE_URL", "http://127.0.0.1:3101");
    vi.stubEnv("VERCEL", "1");
    expect(oauthUrl("accessToken")).toBe("https://www.linkedin.com/oauth/v2/accessToken");
  });
});
