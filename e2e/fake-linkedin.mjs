// A stand-in for LinkedIn's official endpoints, for tests only. Playwright starts it (see
// playwright.config.ts) and the app reaches it through LINKEDIN_FAKE_URL.
//
// The browser's `fake_member` cookie picks who is signed in to "LinkedIn": owner (default),
// stranger, or cancel (closes the consent page). Words in a post make LinkedIn misbehave: see
// createPost(). GET /posts lists what is "online". Everything else follows LinkedIn's documentation.

import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

export const FAKE_CLIENT = { id: "fake-client", secret: "fake-secret" };
export const FAKE_OWNER = { sub: "owner-sub", name: "Olive Owner" };
const members = { owner: FAKE_OWNER, stranger: { sub: "stranger-sub", name: "Sam Stranger" } };

const SIXTY_DAYS = 5_184_000;

/** One-time codes, issued tokens, and posts that are "online". */
const codes = new Map();
const tokens = new Map();
const online = [];

/** Gives out a token without the sign-in pages, for tests that start after them. */
export function issueToken(scope = "openid,profile,w_member_social") {
  const token = `fake-${randomUUID()}`;
  tokens.set(token, { member: FAKE_OWNER, scope });
  return token;
}

/** What is "online" on the fake LinkedIn, as it was sent. */
export function postsOnline() {
  return online;
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function send(response, status, body, headers = {}) {
  response.writeHead(status, { "content-type": "application/json", ...headers });
  response.end(body === undefined ? undefined : JSON.stringify(body));
}

function authorize(request, response, url) {
  const query = Object.fromEntries(url.searchParams);
  if (query.client_id !== FAKE_CLIENT.id || query.response_type !== "code") return send(response, 401, { error: "invalid_request" });
  const back = new URL(query.redirect_uri);
  back.searchParams.set("state", query.state);
  const who = /fake_member=(\w+)/.exec(request.headers.cookie ?? "")?.[1] ?? "owner";
  if (who === "cancel") {
    back.searchParams.set("error", "user_cancelled_authorize");
  } else {
    const code = randomUUID();
    codes.set(code, { member: members[who], redirectUri: query.redirect_uri, scope: query.scope });
    back.searchParams.set("code", code);
  }
  send(response, 302, undefined, { location: back.toString() });
}

async function accessToken(request, response) {
  const form = new URLSearchParams(await readBody(request));
  const grant = codes.get(form.get("code"));
  codes.delete(form.get("code"));
  const valid =
    grant &&
    form.get("grant_type") === "authorization_code" &&
    form.get("client_id") === FAKE_CLIENT.id &&
    form.get("client_secret") === FAKE_CLIENT.secret &&
    form.get("redirect_uri") === grant.redirectUri;
  if (!valid) return send(response, 401, { error: "invalid_request" });
  const token = `fake-${randomUUID()}`;
  tokens.set(token, grant);
  // LinkedIn answers with the scopes separated by commas.
  send(response, 200, { access_token: token, expires_in: SIXTY_DAYS, scope: grant.scope.split(" ").join(",") });
}

function tokenGrant(request) {
  return tokens.get((request.headers.authorization ?? "").replace("Bearer ", ""));
}

function userinfo(request, response) {
  const grant = tokenGrant(request);
  if (!grant) return send(response, 401, { message: "Invalid access token", status: 401 });
  send(response, 200, grant.member);
}

async function createPost(request, response) {
  const grant = tokenGrant(request);
  const post = JSON.parse(await readBody(request));
  const text = post.commentary ?? "";
  if (!grant || text.includes("revoked access")) {
    return send(response, 401, { status: 401, code: "REVOKED_ACCESS_TOKEN", message: "The token used in the request has been revoked by the user" });
  }
  if (request.headers["linkedin-version"] !== "202611") return send(response, 426, { status: 426, code: "NONEXISTENT_VERSION", message: "Requested version is not active" });
  const permitted = grant.scope.includes("w_member_social") && post.author === `urn:li:person:${grant.member.sub}`;
  if (!permitted || request.headers["x-restli-protocol-version"] !== "2.0.0") return send(response, 403, { status: 403, message: "Not enough permissions" });
  if (text.includes("refused content")) return send(response, 422, { status: 422, message: "Content is not allowed" });

  // Slow enough for a second click to arrive while the first is still being sent.
  await new Promise((resolve) => setTimeout(resolve, 300));
  online.push(post);
  // The post is online, but the app never hears about it.
  if (text.includes("lost answer")) return request.socket.destroy();
  if (text.includes("server trouble")) return send(response, 500, { status: 500, message: "Internal error" });
  send(response, 201, undefined, { "x-restli-id": `urn:li:share:${7_000_000_000 + online.length}` });
}

export function createFakeLinkedIn() {
  return createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://fake");
    const route = `${request.method} ${url.pathname}`;
    if (route === "GET /health") return send(response, 200, { ok: true });
    if (route === "GET /oauth/v2/authorization") return authorize(request, response, url);
    if (route === "POST /oauth/v2/accessToken") return accessToken(request, response);
    if (route === "GET /v2/userinfo") return userinfo(request, response);
    if (route === "POST /rest/posts") return createPost(request, response);
    if (route === "GET /posts") return send(response, 200, online);
    send(response, 404, { message: "Not found", status: 404 });
  });
}

const port = Number(process.env.FAKE_LINKEDIN_PORT);
if (port) createFakeLinkedIn().listen(port, "127.0.0.1");
