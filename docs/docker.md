# Run Slop with Docker

Install Docker with [Compose](https://docs.docker.com/compose/install/) 2.24 or newer and use Linux containers. From the folder containing `compose.yaml`, run

```sh
docker compose up -d --build --wait
docker compose ps
```

Open [http://127.0.0.1:8787](http://127.0.0.1:8787). Use that exact address so the browser origin matches the game frames, API and share links. The first build downloads the Node image and locked npm packages. You do not need Node installed on the host.

Compose [publishes the port on loopback](https://docs.docker.com/engine/network/port-publishing/) and runs the arcade with a read-only root filesystem. The image builds the UI and runs the server as the [unprivileged Node user](https://github.com/nodejs/docker-node/blob/main/docs/BestPractices.md#non-root-user). Its health check calls `/api/health`. If startup fails, run `docker compose logs --tail=60 arcade`.

## Run the image without Compose

If you manage containers directly, use this standalone command in Bash. It uses the same port and a persistent volume named `slop-data`.

```bash
docker build -t slop:local .
docker run -d --name slop --init --read-only --cap-drop=ALL --stop-timeout=300 \
  --security-opt=no-new-privileges --tmpfs /tmp:size=64m,mode=1777,nodev,nosuid,noexec \
  --mount type=volume,source=slop-data,target=/home/node/data \
  -p 127.0.0.1:8787:8787 -e PUBLIC_ORIGIN=http://127.0.0.1:8787 slop:local
```

The image uses `PUBLIC_ORIGIN`, `TRUST_PROXY` and `ADMIN_KEY` directly. Compose maps the `SLOP_` site settings below to these names. The rest of this guide assumes you use Compose.

## Configure a site

You can play the entire bundled arcade and generate seeded games without any keys. For optional services, copy [docker.env.example](../docker.env.example) to `.env` next to `compose.yaml` and edit your private copy. On Linux, protect it with `chmod 600 .env`. Leave unused keys empty. [Compose reads this optional file at runtime](https://docs.docker.com/compose/how-tos/environment-variables/set-environment-variables/). The build excludes it.

The arcade receives every setting in this file. Use it only for this project. Keep personal shell settings and unrelated secrets out of it. Re-run `docker compose up -d --wait` to apply changes.

| Variable | Default | When to change it |
| --- | --- | --- |
| `SLOP_PORT` | `8787` | Set a free host port, such as `9090`. The local origin follows it. |
| `SLOP_PUBLIC_ORIGIN` | `http://127.0.0.1:` followed by the host port | For a public site, use its exact HTTPS origin, such as `https://arcade.example.org`. Include any nonstandard port. Omit paths, queries and fragments. |
| `SLOP_TRUST_PROXY` | `0` | Set to `1` only with the trusted proxy setup below. |
| `SLOP_ADMIN_KEY` | Unset | Enables review on this instance. Keep the value private. |

For public access, terminate HTTPS at a reverse proxy on the same host. Forward traffic at the root path to `http://127.0.0.1:8787` or your selected port. Keep the container port bound to loopback. An HTTPS public origin sets secure browser cookies and supplies the addresses used by game frames and share cards.

Only trust forwarded addresses if one proxy controls **all** incoming requests, replaces `X-Forwarded-For` with the actual client address and sets `X-Forwarded-Proto` to the external protocol. Otherwise keep proxy trust off. Address limits then apply to the proxy as a whole. Preserve the browser's `Origin` header and forward `GET`, `HEAD`, `POST`, `PUT`, `PATCH` and `DELETE`. Allow at least 512 KiB per request for cover uploads.

## Enable moderation

Moderation starts disabled. The process listens on the container network, so it never prints a temporary local key. New submissions stay pending until approved. Reports can still hide community games or comments.

1. Generate a random key in a password manager, for example 64 random hexadecimal characters. The server accepts at least 24 printable ASCII characters without spaces.
2. Supply `SLOP_ADMIN_KEY` through your protected runtime environment, then run `docker compose up -d --wait`. For local use in Bash, the following prompt keeps the key out of command history.

   ```bash
   read -rs -p 'Moderator key: ' SLOP_ADMIN_KEY
   echo
   export SLOP_ADMIN_KEY
   docker compose up -d --wait
   unset SLOP_ADMIN_KEY
   ```

3. Open `/admin` on your configured origin and enter the key. For a public deployment, restrict both `/admin` and `/api/admin/` at the proxy to trusted reviewers over HTTPS.

Supply the key again whenever you recreate the service. Recreate it with a new key to rotate access, or with the variable unset to disable it. Keep the key out of the build, repository and screenshots. Anyone with Docker administration access can inspect runtime environment variables. Avoid sharing the output of `docker compose config` or `docker inspect` while the key is set.

## Optional AI generation

Model calls are off by default. **Enabling them can incur charges.** Set a budget before switching on generation. Use a dedicated provider account or project with its own spending controls. The arcade's internal cost estimates can differ from your provider's bill.

Enabling generation makes the budget balances and game counts public at `/api/generation`. See the [generation guide](generation.md) for model defaults, pricing assumptions, scheduling and offline tests.

1. Choose one `SLOP_AI_PROVIDER` and set its server key in `.env`.

   | Provider | Runtime settings |
   | --- | --- |
   | `openai` | `OPENAI_API_KEY` |
   | `anthropic` | `ANTHROPIC_API_KEY` |
   | `bedrock` | `AWS_BEARER_TOKEN_BEDROCK` and `AWS_REGION` |

2. Leave `SLOP_AI_MODEL` commented out to use the provider default. For an unlisted model, supply its model ID and both `SLOP_AI_INPUT_USD_PER_MILLION` and `SLOP_AI_OUTPUT_USD_PER_MILLION`. Use the current USD rates per million tokens for your account.
3. Review `SLOP_WEEKLY_USD` (`60` in the example), `SLOP_MONTHLY_USD` (default `250`) and `SLOP_AI_INTERVAL_SECONDS` (default `3600`, accepted range `60` to `86400`). The interval limits how often generation can run. The service can pause while the arcade is quiet.
4. Set `SLOP_AI_ENABLED=1` and recreate the service. A background task can make a request after startup. To stop generation, set it back to `0` and recreate the service. Compose gives an active request up to five minutes to finish on shutdown.

## Choose where generated assets live

By default, `SLOP_ASSET_STORE=local` keeps generated game files in `/home/node/data/games-store` in the same persistent volume as SQLite. SQLite holds the catalog, votes, comments, submissions and generation records in all configurations. Changing the asset store does not migrate existing objects. Copy any prior assets with their relative paths intact before switching.

### Private S3-compatible service on the same machine

The optional [SeaweedFS](https://github.com/seaweedfs/seaweedfs/releases/tag/4.59) service creates the private `slop-assets` bucket on startup. It uses a separate `objects` volume and an [internal Docker network](https://docs.docker.com/reference/compose-file/networks/#internal). It publishes no host ports. The arcade connects at `http://storage:8333`. This single-machine setup has no off-site redundancy.

Generate two independent random values in a password manager. For example, use 24 hexadecimal characters for `SLOP_REPLICA_ACCESS_KEY_ID` and 64 for `SLOP_REPLICA_SECRET_ACCESS_KEY`. Put both values in `.env`. The service checks for a minimum of 16 and 32 characters respectively. Keep these values separate from cloud account keys.

```sh
docker compose -f compose.yaml -f compose.storage.yaml up -d --build --wait
docker compose -f compose.yaml -f compose.storage.yaml ps
```

Use **both** `-f` options for all subsequent commands on this installation. The override selects S3 mode, sets the bucket and endpoint, and waits for storage to become healthy. The browser never needs storage credentials.

To rotate the two replica keys, back up both volumes and run `docker compose -f compose.yaml -f compose.storage.yaml down`. Replace both values in `.env`, then repeat the startup command. The named volumes retain existing games. The old key loses access when the storage service restarts with the new pair.

### Existing S3 bucket

Use the base `compose.yaml` alone. Set `SLOP_ASSET_STORE=s3`, `SLOP_S3_BUCKET` and `SLOP_S3_REGION`. For a compatible service, set `SLOP_S3_ENDPOINT` to its HTTPS endpoint. Leave the endpoint empty for Amazon S3. Path-style requests default to on for a custom endpoint. Override with `SLOP_S3_FORCE_PATH_STYLE=true` or `false` if needed.

Use a workload role if available. Otherwise set `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and, for temporary credentials, `AWS_SESSION_TOKEN` in `.env`. Give the server only [read](https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html) and [write](https://docs.aws.amazon.com/AmazonS3/latest/API/API_PutObject.html) access to its objects. On Amazon S3, `s3:ListBucket` on a dedicated bucket lets the server distinguish missing keys from denied access. Keep anonymous access disabled.

## Keep your data

The [named volume](https://docs.docker.com/engine/storage/volumes/) called `data` holds SQLite and its sidecar files under `/home/node/data`. Run one server per volume. Keep the project name fixed across upgrades so Compose reconnects to the same volume. A custom bind mount must be writable by UID and GID 1000.

- Stop and remove containers with `docker compose down`. This preserves the named volume. Adding `--volumes` deletes it.
- After updating the source, run `docker compose build --pull` and `docker compose up -d --wait`.
- Before upgrading, back up the volume. It can contain private contact details, comments, reports and creator submissions.

### Back up and restore

Use Bash for the binary archive commands below. Run them from the project folder. Choose unused backup filenames outside the checkout and protect the archives. For the default local store, back up one volume.

```bash
umask 077
docker compose stop arcade
docker compose run --rm --no-deps -T arcade tar -C /home/node/data -cf - . > ../slop-backup.tar
docker compose start arcade
tar -tf ../slop-backup.tar
```

Check that the archive contains `arcade.sqlite`. To verify a trusted local backup, use a fresh project name and an unused local port. Keep model calls disabled for this test. The following commands preserve the original volume.

```bash
docker compose -p slop-restore build
docker compose -p slop-restore run --rm --no-deps -T arcade tar -C /home/node/data -xf - < ../slop-backup.tar
SLOP_AI_ENABLED=0 SLOP_PORT=8788 SLOP_PUBLIC_ORIGIN=http://127.0.0.1:8788 docker compose -p slop-restore up -d --wait
```

Open [the restored copy](http://127.0.0.1:8788) and check your records. Run `docker compose -p slop-restore down` when you finish checking it.

For the private storage override, stop both services and archive both volumes together.

```bash
umask 077
slop_stack() {
  docker compose -f compose.yaml -f compose.storage.yaml "$@"
}
slop_stack stop arcade storage
slop_stack run --rm --no-deps -T arcade tar -C /home/node/data -cf - . > ../slop-data.tar
slop_stack run --rm --no-deps -T --entrypoint tar storage -C /data -cf - . > ../slop-objects.tar
slop_stack up -d --wait
```

Keep these two archives together. To test the pair with the same private storage settings, choose a fresh project name and a free local port. Restore both volumes before starting either service.

```bash
slop_restore() {
  docker compose -p slop-object-restore -f compose.yaml -f compose.storage.yaml "$@"
}
slop_restore build arcade
slop_restore run --rm --no-deps -T arcade tar -C /home/node/data -xf - < ../slop-data.tar
slop_restore run --rm --no-deps -T --entrypoint tar storage -C /data -xf - < ../slop-objects.tar
SLOP_AI_ENABLED=0 SLOP_PORT=8788 SLOP_PUBLIC_ORIGIN=http://127.0.0.1:8788 slop_restore up -d --wait
```

Check that a previously generated game opens, then run `slop_restore down`. With an external bucket, use the provider's backup or versioning tools alongside the SQLite backup.
