# Deployment options

The local stack is optional. The existing `docker-compose.yml` still runs the
backend, PostgreSQL and a backend tunnel. The Pages workflow is unchanged; the
frontend can continue to use any static host and the backend can run separately.

## Full stack on Windows 11 / WSL 2

Prerequisites: WSL 2 with Ubuntu, Docker Engine plus the Compose v2 plugin (or
Docker Desktop with Ubuntu integration enabled), and Python 3 in Ubuntu. Start
Docker first. Node/npm are installed inside build containers; WSL does not need
a separate Node installation.

The Windows launcher starts one hidden keep-alive process for this stack. WSL's
systemd services alone do not prevent idle shutdown; the helper keeps the game
available after you close the terminal. `stop` and `down` release the helper.
This changes no global WSL settings or Windows startup tasks. When launching
directly inside WSL, keep that WSL terminal open instead.

From PowerShell in this repository:

```powershell
.\scripts\infra-stack.bat up
.\scripts\infra-stack.bat status
.\scripts\infra-stack.bat logs
.\scripts\infra-stack.bat stop
```

The launcher works from other directories too. It uses your default WSL distro;
set `$env:FLIP7_WSL_DISTRO = 'Ubuntu'` to select one explicitly. From WSL, use
`bash scripts/local-stack.sh up` instead. `up` builds changed images and installs
their dependencies automatically. Rebuilds/restarts interrupt active games.

Open **http://localhost:8080** on this PC. The script also prints a public HTTPS
Quick Tunnel URL. Both show the frontend, API and real-time game connections at
one origin. For local-only use, run `up --no-tunnel`; this also stops an existing
tunnel. `down` removes containers and the network but retains the database
volume. The script never requests volume deletion. First startup creates `.env`
if absent and generates `PUBLIC_ID_SALT` only when blank or still a placeholder;
an existing salt is preserved so saved player identities do not change.

The full stack consists of four containers:

```text
Local browser ── localhost:8080 ──┐
                                v
Public browser ── Cloudflare ── nginx client ── game-server:3000 ── db:5432
                      tunnel     static files    Node.js           PostgreSQL
                                 /api + /socket.io proxy
```

The Angular client needs Node only to build. Its production files are served by
nginx, which is smaller than another Node runtime and handles asset caching,
compression and WebSocket forwarding. Backend/database traffic uses Docker DNS
and the private Docker network, avoiding Windows/WSL host-port round trips. A
local browser uses localhost, avoiding a trip through Cloudflare. Remote users
still cross the Internet to your PC. Separating containers also lets the client
and backend be rebuilt or moved to different hosts independently.

`compose.local.yml` opts into this setup, leaving the backend-only Compose file
intact. It preserves the existing PostgreSQL volume. The backend still listens
on localhost:3000 for existing tools; PostgreSQL has no published host port. The
client port binds only to localhost; remote access enters through the tunnel.
Set `CLIENT_PORT` in `.env` to change the local web port.

The image writes its own same-origin runtime config during the build. It does
not alter your ignored `client/public/assets/runtime-config.json`, Pages backend
URL, or application source code. API responses/runtime config are not cached;
hashed JS/CSS can be cached for a year, card images for a day with revalidation.

Your PC, WSL, Docker and tunnel must remain running for public local hosting.
PostgreSQL history persists in its volume; active game rooms are held in backend
memory and are lost when that container restarts. Keep database backups before
moving to regular local hosting.

## Stable Cloudflare hostname and Firebase sign-in

Quick Tunnels get a different random `*.trycloudflare.com` hostname when recreated.
If that hostname hosts the frontend, Google sign-in requires it in **Firebase
Authentication → Settings → Authorized domains**. Enter only the hostname, without
`https://` or a port. Add `localhost` explicitly for local Google sign-in if it is
not already listed. Keep `FIREBASE_AUTH_DOMAIN` as your project's Firebase auth
domain; it is not the backend URL or a place to put a new tunnel hostname.

Use a named, remotely managed tunnel for a stable address:

1. Add a domain you control to Cloudflare and create a tunnel in its dashboard.
2. Add a public hostname such as `game.example.com`, with service type HTTP and
   URL `client:80` (equivalently, service `http://client:80`). This Docker service
   address is reachable by the tunnel container; dashboard `localhost` would
   refer to the tunnel container itself.
3. Put `CLOUDFLARE_TUNNEL_TOKEN=<your token>` and
   `PUBLIC_APP_URL=https://game.example.com` in local `.env`.
4. Run `.\scripts\infra-stack.bat up --named`. Use `--named` on later commands
   too so Compose consistently selects the named-tunnel configuration.
5. Add `game.example.com` once to Firebase's Authorized domains. If your Firebase
   API key has website/referrer restrictions, include that frontend there too.

The tunnel's display name is not the Firebase allowlist entry. Its public
hostname is. A named tunnel keeps that hostname across container/PC restarts, so
you do not keep changing Firebase settings. The domain registration can cost
money; this setup does not register one or create Cloudflare account resources.
Without a token/domain, the startup script defaults to a Quick Tunnel.

When the frontend stays on GitHub Pages/another stable static domain and only
the backend uses a Quick Tunnel, Firebase's frontend authorized domain does not
change. You must still update the frontend's configured backend URL when that
tunnel changes, and allow the static frontend origin in backend `ALLOWED_ORIGINS`.
The two allowlists serve different purposes. A stable backend tunnel removes
that URL churn too.

For a stable backend-only tunnel, combine `docker-compose.yml` with
`compose.tunnel.yml` and set its dashboard service to `http://game-server:3000`.
To return from the full stack to the original backend-only setup:

```bash
bash scripts/local-stack.sh down
docker compose up -d --build
```

For the named variant use `down --named`, then
`docker compose -f docker-compose.yml -f compose.tunnel.yml up -d --build`.
Update the tunnel's service route if switching it between full-stack and
backend-only hosting. For the Quick Tunnel variant, use the existing
`scripts/get-tunnel-url.sh` only with the backend-only stack: it configures a
separately hosted frontend to use that backend tunnel. It is unnecessary for the
same-origin local client.

## Static hosting alternatives

For this game's images, Cloudflare Pages is a strong first option: free static
hosting with unlimited static requests/bandwidth, 500 builds/month, 20,000 files
and a 25 MiB per-file limit on the free tier. Git integration builds on
Cloudflare rather than consuming GitHub Actions compute. Workers Static Assets
is another Cloudflare option with free unlimited requests for static assets;
invoking a Worker is metered separately.

For Pages Git integration, use the repository root, Node 24, build command
`node scripts/generate-pages-config.mjs && npm run build -- --base-href /`, output
directory `dist/app/browser`, and build variable `INPUT_SERVER_URL` set to your
HTTPS backend origin. The existing generator also accepts
`INPUT_TRUSTED_SERVERS` and `INPUT_ALLOW_OVERRIDE`. Keep backend Firebase Admin
keys and database passwords out of any frontend hosting settings. If bypassing
hosted builds completely, generate config and build locally, then upload only
`dist/app/browser` using your host's direct-upload mechanism.

Other choices: Vercel Hobby includes 100 GB of Fast Data Transfer but is limited
to personal, non-commercial use; Netlify Free uses a shared 300-credit monthly
budget for deployment, bandwidth and requests, so it is less attractive if
avoiding credit exhaustion is the priority. Firebase Auth can remain in use
regardless of the static host; Firebase Hosting bandwidth is a separate service.

The current full-size and miniature card PNGs together occupy about 10 MB
uncompressed on disk. If all are downloaded cold, 360 MB allows only about 36
such asset sets, before the app's JS/CSS. Actual traffic depends on which images
are fetched and the browser/CDN cache. WebP/AVIF conversion could reduce it
further; the local deployment does not change asset formats or game code.

GitHub's current billing documentation also lists standard runner use for GitHub
Pages as free. A failed deploy mentioning credits could be a different account
or Actions storage/billing limit; inspect the actual workflow error before
assuming Pages requires paid hosting.

Provider references (checked November 6, 2026):

- [Cloudflare Pages plans](https://www.cloudflare.com/products/pages/)
- [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
- [Workers Static Assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- [Cloudflare Tunnel setup](https://developers.cloudflare.com/tunnel/get-started/)
- [Microsoft: systemd services do not keep WSL running](https://learn.microsoft.com/en-us/windows/wsl/systemd)
- [Firebase Google sign-in](https://firebase.google.com/docs/auth/web/google-signin)
- [Vercel Hobby](https://vercel.com/docs/plans/hobby)
- [Netlify pricing](https://www.netlify.com/pricing/)
- [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)

## Deploying the client to GitHub Pages

The GitHub Pages workflow creates its runtime configuration during the build. The local
`client/public/assets/runtime-config.json` is intentionally gitignored and is not needed
in the GitHub checkout.

1. In the repository, open **Settings → Pages** and choose **GitHub Actions**.
2. Under **Settings → Secrets and variables → Actions → Variables**, create
   `FLIP7_SERVER_URL` with the current HTTPS backend origin, for example
   `https://your-tunnel.trycloudflare.com`. Do not include a path or trailing query.
3. Push to `main`, or run the Pages workflow manually. A manual `server_url` input takes
   precedence over the repository variable for that run. A missing or invalid server
   URL causes the build to stop with an error rather than publishing a broken client.
4. When a Quick Tunnel restarts, update `FLIP7_SERVER_URL` and rerun the workflow.
   Alternatively, enter the new URL in the workflow's manual input for that run.

The optional server override feature accepts only explicitly trusted origins. The
configured `FLIP7_SERVER_URL` is always trusted. To allow additional origins, set the
`FLIP7_TRUSTED_SERVER_URLS` repository variable to a comma-separated list of exact HTTPS
origins. HTTP is accepted only for explicitly configured `localhost` or `127.0.0.1`
origins. To enable the override UI and invite parameter, set the repository variable
`ALLOW_SERVER_URL_OVERRIDE` to `true`, or select the checkbox in a manual workflow run.
Anyone receiving an invite can connect only to one of those configured origins. Add a
new Quick Tunnel URL to the trusted list and redeploy before expecting it to work as an
override.

For local WSL use, run `bash scripts/get-tunnel-url.sh` from the project directory to
write the current tunnel URL into the local, ignored runtime config. The script requires
Docker, Python 3 and OpenSSL in WSL; it does not require Node.js there. It does not
update GitHub's variables or redeploy the site.

Firebase web configuration is public by design. Keep the Firebase Admin service account
private key and database credentials in the local `.env`; never put those secrets in the
Pages runtime config or repository variables.

Changes under `server/` or `shared/` also require a backend rebuild. The Pages workflow
publishes only the browser client, so deploying Pages alone does not update automatic
Flip Three dealing or other authoritative game rules. From the Docker/WSL environment
that runs the backend, use `docker compose up -d --build game-server` after updating the
checkout. This restarts the game server, so finish active games first.
