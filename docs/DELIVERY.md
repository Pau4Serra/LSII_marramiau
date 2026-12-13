# ProTube — Execution guide

## 1. Recommended: Docker Compose

**Requirements:** Docker running with Linux containers, Docker Compose v2+, and
ports **8080** and **5432** available. Java, Maven and Node are provided inside
the container. Run the following commands from the **repository root**.

1. Copy [`.env.example`](../.env.example) to `.env` and edit the values described below.
2. Set `ENV_PROTUBE_SPRING_PROFILE=prod` and `ENV_PROTUBE_MEDIA_MODE=local`.
3. Configure two separate media directories. `STORE_DIR` must exist and contain
   the original videoGrabber `.json`, `.mp4` and `.webp` files. `UPLOAD_DIR` stores
   imported copies and new uploads. **Neither directory may contain the other.**
4. Start the application:

```bash
docker compose up -d backend
docker compose logs -f backend
```

Compose starts PostgreSQL and builds React inside the Spring Boot application.
The first startup downloads dependencies and may take several minutes.

**Open http://localhost:8080.** Startup is complete when
http://localhost:8080/api/startup/status returns `{"ready":true}`.

Useful commands:

```bash
docker compose restart backend                    # Rebuild after source changes
docker compose up -d --force-recreate backend      # Apply changes to .env
docker compose down                               # Stop; preserve database and media
```

Do not use `down --volumes` unless you intend to delete the database. Database
credentials are initialized on first startup; editing `.env` does not change
credentials already stored in PostgreSQL.

**Database startup problems:** if an old database volume or incompatible credentials
prevent startup, stop the stack and delete the `postgres_db` container and this
Compose project's `postgres_data` volume (for example, through Docker Desktop).
Then run `docker compose up -d backend` again from the directory containing
`compose.yaml` to recreate them. **This permanently deletes all database data;
back up anything you need first.**

## 2. Environment variables

Edit the root `.env`; keep credentials private. Absolute paths such as
`C:/Videos/Protube/files` work on Windows. Compose also accepts relative paths.

| Variable | Meaning |
| --- | --- |
| `ENV_PROTUBE_STORE_DIR` | Original videoGrabber directory, mounted read-only by the backend. Compose default: `./store`. |
| `ENV_PROTUBE_UPLOAD_DIR` | Separate writable directory for catalog copies and LOCAL uploads. Compose default: `./uploads`. |
| `ENV_PROTUBE_SPRING_PROFILE` | Compose runtime profile: `prod` (default, PostgreSQL) or `dev` (H2). |
| `ENV_PROTUBE_DB`, `ENV_PROTUBE_DB_USER`, `ENV_PROTUBE_DB_PASS` | PostgreSQL database name, user and password. Use the values in `.env.example`, replacing the password. |
| `ENV_PROTUBE_DB_HOST` | `localhost` for a host/IDE backend. Compose overrides it with `db`. |
| `ENV_PROTUBE_GOOGLE_CLIENT_ID`, `ENV_PROTUBE_GOOGLE_CLIENT_SECRET` | Google OAuth credentials. Real values are required for sign-in; non-empty placeholders only allow anonymous demonstration. |
| `ENV_PROTUBE_FRONTEND_URL` | Post-login destination: `http://localhost:5173/` for Vite, `/` for bundled React. Compose forces `/`. |
| `ENV_PROTUBE_MEDIA_MODE` | `local` (default) for local files, or `oci` for the external media service. Independent of the database profile. |
| `ENV_PROTUBE_MEDIA_BASE_URL` | OCI origin without `/media`; default: `https://marramiau-protube.duckdns.org`. |
| `ENV_PROTUBE_MEDIA_API_KEY` | Backend-only OCI key, required for remote uploads/checks. Leave empty for a local-only run; configuring it also enables catalog publication to OCI. |

For Google sign-in, register this redirect URI in the OAuth client:
`http://localhost:8080/login/oauth2/code/google`.

**Compose loads `.env` automatically; Maven and JAR execution do not.** For host
runs, export the variables or load them through the IDE. Frontend API/media URLs
are already configured in `frontend/.env.development` and `.env.production`.

## 3. Execution profiles

| Setting | Purpose |
| --- | --- |
| Spring `dev` | In-memory H2 database. Data is lost when the backend stops. |
| Spring `prod` | Persistent PostgreSQL database. Flyway applies schema migrations automatically. Recommended for evaluation. |
| Maven `dev` (`-Pdev`) | Backend development without building React; run Vite separately. |
| Maven `prod` (`-Pprod`) | Builds React and bundles it into the backend for a single URL. |
| Compose `tools` | Optional videoGrabber service; excluded from normal startup. |

Maven controls the **build**; Spring controls the **runtime database**. Root Compose
always builds with Maven `prod`, while `ENV_PROTUBE_SPRING_PROFILE` selects the
database. Changing it to `dev` keeps the same bundled frontend at port 8080.
LOCAL/OCI storage can be used with either database profile.

## 4. Alternative execution entry points

These require **Java 21 and Maven 3.9+** on the host; Vite also requires **Node 22**.
Supply the environment variables from section 2 before starting.

### Development: backend and frontend separately

Backend, from the repository root:

```bash
cd backend
mvn -Pdev spring-boot:run -Dspring-boot.run.profiles=dev
```

Frontend, in another terminal from the repository root:

```bash
cd frontend
npm ci
npm run dev
```

Open **http://localhost:5173**. To use PostgreSQL instead of H2, start
`docker compose up -d db` from the root, change the backend argument to
`-Dspring-boot.run.profiles=prod`, and set the database host to `localhost`.
Keep `ENV_PROTUBE_FRONTEND_URL=http://localhost:5173/`.

### Bundled application or executable JAR

With PostgreSQL running and `ENV_PROTUBE_FRONTEND_URL=/`, from `backend/`:

```bash
mvn -Pprod spring-boot:run -Dspring-boot.run.profiles=prod
```

Or package and run the JAR:

```bash
mvn -Pprod clean package
java -jar target/protube-back-0.0.2-SNAPSHOT.jar --spring.profiles.active=prod
```

Both serve the complete application at **http://localhost:8080**. Run only one
backend at a time. IntelliJ's **Dev (H2)** and **Prod (PostgreSQL)** configurations
are equivalent direct backend entry points; use **frontend [DEV]** alongside them.

## 5. Sample videos and verification

If no prepared catalog is available, install Python 3 and FFmpeg/FFprobe, then run
from the repository root using a destination directory that does not yet exist:

```bash
python -m pip install -r tooling/videoGrabber/dependencies.txt
python tooling/videoGrabber/main.py --store=/absolute/path/to/files --id=10 --videos=resources/video_list.txt
```

Set `ENV_PROTUBE_STORE_DIR` to that destination. Spring imports complete numbered
triplets automatically at startup without modifying the originals. Do not add
`--recreate` unless you intend to delete existing files in the destination.

**Known limitation:** Compose declares `docker compose run --rm videograbber`, but
its build directory currently lacks a Dockerfile. Use the Python command above;
this does not affect the normal backend/database startup.

For evaluation, check that the catalog loads, a video plays, search works, and
Google sign-in allows an upload. Restart the backend to verify PostgreSQL
persistence. If startup fails, inspect `docker compose logs backend db`; if
PostgreSQL was not ready yet, restart the backend.

Automated browser tests use a separate disposable Compose stack; instructions
are in [E2E.md](E2E.md). Further development details are in
[DEVELOPMENT.md](../DEVELOPMENT.md).
