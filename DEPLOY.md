# Deploying to the clinic VPS

Everything below runs **on the server** (an SSH window), not on your PC.

## One-time setup

```bash
# 1. Get the code
cd /opt
git clone https://github.com/nourawshar/class-clinic-appointment-scheduler.git clinic
cd /opt/clinic

# 2. Create the settings file from the template
cp .env.example .env

# 3. Fill in secrets automatically (no typing, no copying)
sed -i "s|^DOMAIN=.*|DOMAIN=randevu.classclinic.systems|" .env
sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|" .env
sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=$(openssl rand -hex 32)|" .env
sed -i "s|^SEED_ADMIN_PASSWORD=.*|SEED_ADMIN_PASSWORD=$(openssl rand -hex 12)|" .env

# 4. Build and start (database + app + HTTPS proxy)
docker compose up -d --build

# 5. Create the first admin account
docker compose exec app npm run seed

# 6. Show the admin password once, then write it down
grep SEED_ADMIN_PASSWORD .env
```

Then open `https://randevu.classclinic.systems`.

## Everyday commands

| Task | Command |
|---|---|
| See if everything is running | `docker compose ps` |
| Check the app and database | `curl -s localhost/api/health` |
| Follow the logs | `docker compose logs -f app` |
| Restart after a code update | `cd /opt/clinic && git pull && docker compose up -d --build` |
| Nightly database backup (manual) | `docker compose exec -T db pg_dump -U clinic clinic > backup-$(date +%F).sql` |

## Notes

- `.env` holds the secrets and is never committed. Keep a copy of `POSTGRES_PASSWORD` and `SESSION_SECRET` somewhere safe.
- Caddy obtains and renews the HTTPS certificate automatically. It needs ports 80 and 443 open.
- Sessions are stored in PostgreSQL, so restarting the app does not sign users out.
- The schema is pushed with `prisma db push` when the container starts. It only adds missing tables and columns; it never drops data.
- Backups: schedule the `pg_dump` command above with cron, and copy the files off the server.
