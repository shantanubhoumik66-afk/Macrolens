# MacroLens live helper (free Cloudflare Worker)

Checks Trading Economics every minute during release hours and gives the app new figures within 1–2 minutes.

1. Make a free account at https://dash.cloudflare.com/sign-up
2. **Storage & Databases → KV → Create** a namespace called `macrolens-live`.
3. **Workers & Pages → Create → Start with Hello World**, name it `macrolens-live`, press **Deploy**.
4. **Edit code**, delete everything, paste `worker.js`, press **Deploy**.
5. Worker **Settings → Bindings → Add → KV namespace**: variable name `LIVE`, namespace `macrolens-live`. Save.
6. Worker **Settings → Trigger events → Add → Cron trigger**: `* * * * *` (every minute). Save.
7. Open `https://macrolens-live.<your-subdomain>.workers.dev/init` once — it should say `"ok":true`.
8. In MacroLens: **Economy → Data status → Live helper**, paste `https://macrolens-live.<your-subdomain>.workers.dev`, press **Save & test**.

Optional — also rebuild all app data at once when a figure changes:
create a GitHub fine-grained token (repository Macrolens only, permission **Actions: Read and write**) and add it to the Worker as a **Secret** named `GH_TOKEN` (Settings → Variables and Secrets).
