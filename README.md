# LinkedIn Agent Hub

Let your AI agents (Codex, Claude Code, Antigravity, or any MCP client) draft LinkedIn posts
and rewrites of your headline, About and experience. **Nothing is published until you approve it.**

- **Agents** connect to one MCP endpoint, `/api/mcp`, each with its own revocable token.
- **You** review drafts in the dashboard. Approved posts go out through LinkedIn's official API.
  Profile rewrites are copied into LinkedIn by you, since LinkedIn doesn't let apps edit profiles.
- **Everything** an agent or you change is recorded in an audit log.

Built with Next.js 16 on Vercel, Postgres (Neon) through Drizzle, and `mcp-handler`.

## Reviewing and publishing

1. An agent sends a draft. It appears under **Posts**, or **Profile** for a profile rewrite.
2. You edit it, approve it, or reject it with a note the agent can read. Approval covers the exact
   text: if anything changes afterwards, you approve it again.
3. On an approved post, choose **Publish to LinkedIn**. Nothing goes out on its own.

A post is sent to LinkedIn once, however many times you click. If LinkedIn refuses it, the post shows
the reason and you can try again. If LinkedIn's answer never arrives, the app does not guess and does
not retry: it asks you to look at your LinkedIn profile and say whether the post is there.

## Connecting an agent

Each agent needs its own token (`lah_...`): in the dashboard, open **Agents** and add one. The token is
shown once, so copy it then, and treat it like a password. **Revoke access** ends it at once. Replace
`https://YOUR-APP.vercel.app` with your deployment.

**Claude Code**

```bash
claude mcp add --transport http linkedin-hub https://YOUR-APP.vercel.app/api/mcp \
  --header "Authorization: Bearer $LINKEDIN_HUB_TOKEN"
```

**Codex** (`~/.codex/config.toml`)

```toml
[mcp_servers.linkedin-hub]
url = "https://YOUR-APP.vercel.app/api/mcp"
bearer_token_env_var = "LINKEDIN_HUB_TOKEN"
```

**Antigravity** (`mcp_config.json`)

```json
{
  "mcpServers": {
    "linkedin-hub": {
      "serverUrl": "https://YOUR-APP.vercel.app/api/mcp",
      "headers": { "Authorization": "Bearer lah_..." }
    }
  }
}
```

Ask the agent to call `whoami` to check the connection.

What an agent can do:

| Tool | What it does |
|---|---|
| `whoami` | Checks the connection |
| `create_post_draft` | Sends a post for your review, with an optional link card |
| `update_post_draft` | Replaces one of its own posts. You review it again, even if you had approved it |
| `propose_profile_rewrite` | Suggests a new headline, About or experience entry |
| `list_my_drafts`, `get_my_draft` | Reads its own drafts, their status and your note |

There is no tool to approve or publish, and an agent never sees another agent's drafts.

## Environment variables

| Name | What it is |
|---|---|
| `DATABASE_URL` | Postgres connection string. Set by the Neon integration on Vercel. |
| `TOKEN_ENCRYPTION_KEY` | 32 random bytes, base64 (`openssl rand -base64 32`). Encrypts LinkedIn tokens at rest. |
| `LINKEDIN_CLIENT_ID` | From your LinkedIn developer app, Auth tab. |
| `LINKEDIN_CLIENT_SECRET` | From the same place. |
| `OWNER_LINKEDIN_SUB` | Your LinkedIn member ID for this app. The only account that can sign in. |
| `APP_ORIGIN` | Optional. The app's public address, if it is not Vercel's production domain. |

Set real values in Vercel (Settings → Environment Variables), never in git. Set everything except
`DATABASE_URL` for **Production only**: previews run unmerged code on a copy of the production
database, and without these values they can neither read your LinkedIn token nor post.

## Connecting LinkedIn

1. On the [LinkedIn developer portal](https://www.linkedin.com/developers/apps), create an app. It
   asks for a name, a LinkedIn Page, a privacy policy URL and a logo. This app has a page for the URL:
   `https://YOUR-APP.vercel.app/privacy`. If you run your own copy, first put your own name and contact
   in `src/app/privacy/page.tsx`.
2. In the app's **Products** tab, add **Sign In with LinkedIn using OpenID Connect** and
   **Share on LinkedIn**.
3. In the **Auth** tab, add this redirect URL, with your own domain:
   `https://YOUR-APP.vercel.app/auth/linkedin/callback`
4. In Vercel, add `TOKEN_ENCRYPTION_KEY`, `LINKEDIN_CLIENT_ID` and `LINKEDIN_CLIENT_SECRET` for
   Production, then redeploy.
5. Open the app and sign in. With no owner set, it shows your name and member ID and lets nobody in.
   Check that the name is yours.
6. Add that ID as `OWNER_LINKEDIN_SUB` for Production, redeploy, and sign in again.

The ID is different for every LinkedIn app, so repeat steps 5 and 6 (with `OWNER_LINKEDIN_SUB`
removed) if you ever replace the LinkedIn app. Changing the value signs everyone out.

LinkedIn access lasts 60 days. The dashboard warns you 7 days before it ends, and **Reconnect
LinkedIn** renews it.

## Development

See [AGENTS.md](AGENTS.md) for the rules, the layout and the commands. In short:

```bash
npm ci
cp .env.example .env.local   # then fill it in, or: vercel env pull .env.local --yes
npm run db:migrate
npm run dev
npm run check                # every gate CI runs, except the build and E2E
git config core.hooksPath .githooks   # once per clone: lint and secret scan on commit
```

## Factory

This repository is built by the software factory. A one-line idea in the Control Room becomes
a refined GitHub issue. Labeling it `agent` runs `.github/workflows/agent-implementer.yml`: Claude
implements it, the gates re-check it, and a PR opens. Its checks run automatically: CI, the
secret scan and E2E, all required. Every PR needs the owner's review, and Vercel deploys main.
