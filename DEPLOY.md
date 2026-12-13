# Deploy Guandan on one Linux host

Use a Linux VM with Docker Engine, the Compose v2 plugin, Git and a domain pointing to the VM. Use a current distribution with cgroup v2. Install Caddy on the host for HTTPS. Allow inbound TCP 80 and 443 and restrict SSH to administrators. The app proxy publishes only on loopback. Postgres and the game copies stay on the Compose network.

## First start

Clone the repository and enter its root. For local play, run `docker compose up` and open http://localhost:8080. For a public deployment, set a unique database password **before** creating the database. On a fresh checkout run the following once.

```sh
umask 077
printf 'POSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 32)" > .env
docker compose up -d --build
docker compose ps
curl --fail http://127.0.0.1:8080/health
```

Wait for the health response to report a copy and its load. Check `docker compose logs --tail=100 db server proxy` if startup fails. Compose initializes Postgres 16 in the named data volume. The app creates and upgrades the schema under a database lock. Keep the project directory name and project name stable so Compose reuses that volume. Changing the password in the file alone cannot change an existing database password. Use URL-safe values for the connection string.

The server and proxy use the same Dockerfile with different entry commands. Two copies start by default. Run `docker compose up -d --scale server=3` to change the count. The proxy refreshes the server DNS records and probes health continuously. Allow up to ten database connections per copy plus administrative headroom. Watch CPU and memory at /health. Above 80 percent on either metric a copy stops accepting new table assignments.

## Settings

Keep .env private and out of version control. After editing it, run `docker compose up -d`. Leave TEST_MODE disabled.

- BUILD_LABEL optionally identifies the release in the navigation bar.
- AI_MODEL defaults to fake for offline play. Set a supported Anthropic model and ANTHROPIC_API_KEY for live model seats.
- Set EMAIL_PROVIDER=smtp, SMTP_URL and EMAIL_FROM together for confirmation, password reset and invitations. Without a provider, accounts are confirmed immediately.
- Set TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY together to enable human verification for the public hostname.

## HTTPS and voice

Replace the hostname below in /etc/caddy/Caddyfile. Caddy passes WebSocket upgrades, the original host and the HTTPS scheme to the proxy. Keep long-lived connections enabled for both /ws and /voice. Remote browsers require a secure origin for microphone access.

```caddyfile
play.example.org {
    reverse_proxy 127.0.0.1:8080
}
```

Run `sudo systemctl enable --now caddy` and `sudo systemctl reload caddy`. Check https://play.example.org/health and try a private voice table in two browsers.

## Upgrade

Schedule a short interruption. Record the current revision with `git rev-parse HEAD`, fetch the release, and check out its tag. Build first. Stop all old application copies before starting the new version so that schema changes cannot race old code.

```sh
docker compose build
docker compose stop proxy server
docker compose up -d
docker compose ps
curl --fail http://127.0.0.1:8080/health
```

Repeat any scale override on upgrade. Leave the database volume in place. Never run `docker compose down -v` on a deployment you want to keep. If the release fails, inspect logs and check schema compatibility before rebuilding the previous revision.
