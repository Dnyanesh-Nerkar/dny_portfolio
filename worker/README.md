# Profile chat ("Ask about me")

```
Visitor types a question in the chat button on the website (GitHub Pages)
        │  POST { messages: [...] }
        ▼
Cloudflare Worker  worker/src/index.js   ← holds the Gemini key as a secret
        │  adds worker/src/system-prompt.md (facts from the résumé)
        ▼
Google Gemini (gemini-3.8-flash, free tier) → answer → back to the visitor
```

The key never reaches the website. The Worker only answers requests from the site's own address, and allows each visitor 10 questions a minute.

## One-time setup

In local development (`http://localhost:3000`), the chat uses the deployed Worker automatically. Production builds still require the `CHAT_URL` repository variable; without it, the chat button is hidden.

### 1. Cloudflare
1. Sign up at <https://dash.cloudflare.com/sign-up> (free, no card or domain needed).
2. Open **Workers & Pages** once. If asked, pick a `workers.dev` subdomain (for example your name). Your Worker will live at `https://portfolio-chat.<subdomain>.workers.dev`.
3. **Account ID:** on the **Workers & Pages** overview, copy **Account ID** from the right-hand side.
4. **API token:** profile icon (top right) → **My Profile** → **API Tokens** → **Create Token** → use the **Edit Cloudflare Workers** template → under **Account Resources** pick your account, under **Zone Resources** choose **All zones** → **Continue to summary** → **Create Token** → copy it (shown once).

### 2. Gemini key
<https://aistudio.google.com/apikey> → **Create API key** → copy it (starts with `AIza`).

### 3. GitHub secrets
Repository → **Settings → Secrets and variables → Actions → Secrets → New repository secret**, three times:

| Name | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | the token from 1.4 |
| `CLOUDFLARE_ACCOUNT_ID` | the ID from 1.3 |
| `GEMINI_API_KEY` | the key from 2 |

### 4. Deploy the Worker
Merge `release` into `main`. The **Deploy chat Worker to Cloudflare** workflow runs (or run it from **Actions → Deploy chat Worker to Cloudflare → Run workflow**). Its log ends with the Worker's address.

Check it works (replace the address):

```bash
curl -s https://portfolio-chat.<subdomain>.workers.dev \
  -H "Origin: https://dnyanesh-nerkar.github.io" -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"What does Dnyanesh do now?"}]}'
```

### 5. Turn on the chat button
**Settings → Secrets and variables → Actions → Variables → New repository variable**: name `CHAT_URL`, value `https://portfolio-chat.<subdomain>.workers.dev`.
Then **Actions → Deploy to GitHub Pages → Run workflow**. The button appears bottom-right. Without `CHAT_URL` the site deploys with no button.

## Changing things

- **What it knows:** edit `worker/src/system-prompt.md` (keep it in step with `data/` and the résumé), merge to `main`. The Worker redeploys on its own.
- **Model:** `GEMINI_MODEL` in `worker/wrangler.toml`.
- **Rate limit:** `[[ratelimits]]` in `worker/wrangler.toml`.
- **Errors:** Cloudflare dashboard → **Workers & Pages → portfolio-chat → Logs**.

## Free tier notes

- Gemini's free tier has per-minute and per-day request caps. When they are hit, visitors see "Lots of questions right now".
- The Worker uses Gemini 3.5 Flash-Lite for low latency and times out after 45 seconds; visitors can retry if the service is slow.
- On the free tier Google may use prompts and answers to improve its products. The prompt holds only public résumé facts; visitors' questions are sent too. Enabling billing on the key stops that.
