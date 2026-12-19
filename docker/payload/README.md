# Payload CMS (Docker Compose)

This folder contains a standalone Payload CMS app backed by PostgreSQL. It does not change the existing desktop app.

## Start

From this folder:

```sh
docker compose up --build
```

Compose installs the Node dependencies on first start and launches Payload in development mode. Open <http://localhost:3000/admin> and create the first administrator. The starter includes a `Posts` collection and the Payload REST API at `/api`.

To change the published ports or local Payload secret, copy `.env.example` to `.env` and edit it before starting. PostgreSQL data is kept in the `postgres_data` Docker volume.

Stop the containers with `docker compose down`. To remove the database volume and all CMS data as well, run `docker compose down -v`.

The default credentials and secret are intended only for local development. Set unique values before exposing this CMS outside your machine.
