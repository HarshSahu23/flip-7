# Deploying the client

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
