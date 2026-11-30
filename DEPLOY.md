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

## Backups

The script `scripts/backup.sh` dumps the database to `/opt/backups` and keeps 14 days.
Install the schedule once, as root:

```bash
chmod +x /opt/clinic/scripts/backup.sh
echo '0 23 * * * root /opt/clinic/scripts/backup.sh >> /var/log/clinic-backup.log 2>&1' > /etc/cron.d/clinic-backup
chmod 644 /etc/cron.d/clinic-backup
```

23:00 UTC is 02:00 in Istanbul. Check it worked the next morning:

```bash
tail -5 /var/log/clinic-backup.log
ls -lh /opt/backups
```

Run one by hand at any time:

```bash
/opt/clinic/scripts/backup.sh
```

Restore a backup (replaces current data):

```bash
gunzip -c /opt/backups/clinic-YYYY-MM-DD-HHMM.sql.gz | docker compose exec -T db psql -U clinic clinic
```

Copies on the same server do not survive losing the server. Download them to the clinic PC
once a week, or copy them to another machine:

```bash
# on the clinic PC (PowerShell), fetch the newest backup to the Desktop
scp root@<server-ip>:/opt/backups/*.sql.gz "$env:USERPROFILE\Desktop\"
```
