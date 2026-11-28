# TB-PAM Core - Dockerized Deployment

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Directory Structure](#directory-structure)
- [Configuration Files](#configuration-files)
- [Building the Docker Image](#building-the-docker-image)
- [Running with Docker Compose](#running-with-docker-compose)
- [Database Initialization](#database-initialization)
- [Authentication & Extensions](#authentication--extensions)
- [SSL/TLS Configuration](#ssltls-configuration)
- [Health Checks & Monitoring](#health-checks--monitoring)
- [Logging](#logging)
- [Troubleshooting Common Issues](#troubleshooting-common-issues)
- [Maintenance & Backups](#maintenance--backups)
- [Security Considerations](#security-considerations)
- [Environment Variables Reference](#environment-variables-reference)
- [Contributing](#contributing)

---

## Overview

**tbPAM** (Privileged Access Management) is an enterprise-grade solution built on **Apache Guacamole** with extensive custom extensions for session recording, threat intelligence, vault credential brokering, LDAP/OpenID integration, and advanced auditing.

This document describes the **containerized deployment** of the **tbPAM Core** component, which runs the Guacamole web application and proxy daemon (`guacd`) inside a **Docker** container based on the official `tomcat:9-jdk17` image.

The container includes:
- Apache Tomcat 9 with JDK 17
- Guacamole server (guacd) with all required plugins (SSH, RDP, VNC, Kubernetes, etc.)
- Custom tbPAM extensions (audit, ban, TOTP, restriction, vault, SFTP logging, threat intelligence)
- PostgreSQL JDBC driver
- Pre-generated self‑signed SSL certificate (automatically created at build time)
- Pre‑configured `guacamole.properties` that supports multiple authentication backends (PostgreSQL, LDAP, OpenID Connect, Vault)

---

## Architecture

```
                          ┌─────────────────────────────────────────────┐
                          │           Host / VM / Kubernetes           │
                          │                                             │
                          │  ┌───────────────────────────────────────┐  │
                          │  │    Docker Container: tbpam-core      │  │
                          │  │  ┌─────────────────────────────────┐  │  │
                          │  │  │    Apache Tomcat 9 (JDK 17)     │  │  │
                          │  │  │  - tbPAM.war (Guacamole webapp) │  │  │
                          │  │  │  - Custom extensions (JARs)     │  │  │
                          │  │  │  - PostgreSQL JDBC driver       │  │  │
                          │  │  └─────────────────────────────────┘  │  │
                          │  │  ┌─────────────────────────────────┐  │  │
                          │  │  │    guacd (Guacamole proxy)      │  │  │
                          │  │  │  - Listens on port 4822         │  │  │
                          │  │  │  - Forwards RDP/SSH/VNC traffic │  │  │
                          │  │  └─────────────────────────────────┘  │  │
                          │  │  ┌─────────────────────────────────┐  │  │
                          │  │  │   /etc/guacamole/               │  │  │
                          │  │  │   - guacamole.properties        │  │  │
                          │  │  │   - extensions/ (JARs)          │  │  │
                          │  │  │   - lib/ (postgresql.jar)       │  │  │
                          │  │  └─────────────────────────────────┘  │  │
                          │  └───────────────────────────────────────┘  │
                          │                                             │
                          │  ┌───────────────────────────────────────┐  │
                          │  │  Docker Container: tbpam-postgres    │  │
                          │  │  - PostgreSQL 17                     │  │
                          │  │  - Pre‑loaded schema                 │  │
                          │  └───────────────────────────────────────┘  │
                          │                                             │
                          │  (Optional) External services:             │
                          │  - LDAP (192.168.0.146)                    │
                          │  - Vault Broker (localhost:8000)           │
                          │  - Threat Intel (localhost:9000)           │
                          │  - OpenID Provider (tbiamtester...)        │
                          └─────────────────────────────────────────────┘
```

**Network Mode**: `host` – containers share the host’s network stack, so they use the host’s IP address. This simplifies connectivity between services and allows external access to ports `8080`, `8443`, and `4822` directly on the host.

---

## Prerequisites

- **Docker** ≥ 20.10
- **Docker Compose** ≥ 2.0
- **Ubuntu 24.04** (or any Linux with `systemd`, though containers are OS‑agnostic)
- **Network**: Host must be reachable on ports `8080`, `8443`, `4822`, and `5432` (for PostgreSQL) if accessed externally.
- **Disk space**: Minimum 5 GB free.
- **RAM**: At least 4 GB recommended for Tomcat and guacd.

---

## Directory Structure

The source code repository for the tbPAM Core container is organized as follows:

```
Backend/tbpam-core/
├── Dockerfile                      # Multi‑stage Docker build
├── docker-compose.yml              # Compose definition for PostgreSQL + Core
├── docker-entrypoint.sh            # Container startup script
├── system-packages.txt             # APT packages to install (for build)
├── client/
│   └── tbPAM.war                   # Main web application
├── config/
│   └── guacamole/
│       ├── guacamole.properties    # Master configuration
│       ├── extensions/             # All Guacamole extension JARs
│       │   ├── guacamole-auth-jdbc-postgresql-1.6.0.jar
│       │   ├── guacamole-auth-ldap-1.6.0.jar
│       │   ├── guacamole-auth-openid-1.6.0.jar (if present)
│       │   ├── guacamole-auth-totp-1.6.0.jar
│       │   ├── ... (other custom extensions)
│       ├── lib/
│       │   └── postgresql.jar      # PostgreSQL JDBC driver
│       ├── logback.xml             # Logging configuration
│       └── command-acl.conf        # (optional) Command ACL rules
├── schema/
│   ├── tbpam_schema_clean.sql      # Full database schema (recommended)
│   ├── 001-create-schema.sql       # Legacy schema files (optional)
│   └── 002-create-admin-user.sql
└── server/prebuilt/usr/            # Prebuilt guacd/libs (Docker COPY)
    ├── local/
    │   ├── bin/guacd               # guacd executable
    │   ├── lib/                    # Native libraries (libguac, plugins)
    │   └── sbin/                   # Additional binaries
    └── lib/                        # Additional system libraries
```

> **Note**: `server/prebuilt/usr/` is copied into the container root (`/usr/`) for guacd until you build from `server/` source.

---

## Configuration Files

### `guacamole.properties` (Master Configuration)

This file controls all aspects of the Guacamole application. It is **mounted** from the host (`./config/guacamole/guacamole.properties`) into the container at `/etc/guacamole/guacamole.properties`. The entrypoint script **only updates** the PostgreSQL connection settings (if environment variables are provided) and **preserves all other settings**.

Key sections:

| Section | Description |
|---------|-------------|
| **Core** | `guacd-hostname`, `guacd-port` – connect to local guacd. |
| **PostgreSQL** | `postgresql-hostname`, `port`, `database`, `username`, `password`. |
| **SFTP Logging** | `sftp-log-db-url`, etc. – logs file transfers. |
| **Extensions** | `extension-priority` – order of authentication providers (e.g., `*, openid`). |
| **OpenID Connect** | Full OIDC configuration for SSO. |
| **LDAP** | Directory server details for AD/LDAP authentication. |
| **Vault Broker** | Credential brokering URL and API key. |
| **Threat Intel** | URL and timeout for IP reputation checks. |
| **Audit** | Syslog endpoints for audit events. |
| **TOTP** | Two‑factor authentication issuer and bypass hosts. |
| **SMTP** | Email settings for password reset. |
| **Password Policy** | Complexity rules for PostgreSQL users. |

**Important**: The entrypoint script **does not** overwrite this file; it only replaces the `postgresql-*` lines with values from environment variables if present.

### `logback.xml`

Controls logging levels and appenders. Set to `DEBUG` during troubleshooting.

### `command-acl.conf`

Optional – defines allowed commands for SSH sessions (if the command ACL extension is used).

---

## Building the Docker Image

The `Dockerfile` performs the following:

1. **Base**: `tomcat:9-jdk17` (official image).
2. **Install system packages** from `system-packages.txt` (APT).
3. **Install Guacamole core** by copying `server/prebuilt/usr/` into the container.
4. **Create directories** for SSL, logs, and recordings.
5. **Generate a self‑signed SSL certificate** with hardcoded password `ChangeMe@123` (can be overridden with build‑arg `SSL_PASSWORD`).
6. **Copy** `guacamole.properties`, extensions, `lib/postgresql.jar`, and `tbPAM.war`.
7. **Remove** problematic extensions (`tbpam-auth-totp-1.6.0.jar` if present – it lacks a manifest).
8. **Create `server.xml`** with SSL connector using the same keystore.
9. **Copy entrypoint script** and set permissions.
10. **Expose ports** 8080, 8443, 4822.

### Build Command

```bash
cd /path/to/Backend/tbpam-core
docker build -t tbpam-core:latest .
```

Optionally, pass a custom SSL password:
```bash
docker build --build-arg SSL_PASSWORD=MySecurePass -t tbpam-core:latest .
```

---

## Running with Docker Compose

The `docker-compose.yml` defines two services:

- **`postgres`**: PostgreSQL 17 container, using host networking.
- **`tbpam-core`**: The application container, also using host networking.

### Example `docker-compose.yml` (snippet)

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:17
    container_name: tbpam-postgres
    environment:
      POSTGRES_DB: tbpam
      POSTGRES_USER: tbpam
      POSTGRES_PASSWORD: Admin@123
      PGDATA: /var/lib/postgresql/data/pgdata
    network_mode: host
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./Backend/tbpam-core/schema:/docker-entrypoint-initdb.d:ro
    restart: unless-stopped
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U tbpam"]
      interval: 10s
      timeout: 5s
      retries: 5

  tbpam-core:
    image: tbpam-core:latest
    build:
      context: ./Backend/tbpam-core
      args:
        SSL_PASSWORD: ${SSL_PASSWORD:-ChangeMe@123}
    container_name: tbpam-core
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      POSTGRES_HOST: localhost
      POSTGRES_PORT: 5432
      POSTGRES_DB: tbpam
      POSTGRES_USER: tbpam
      POSTGRES_PASSWORD: Admin@123
      SSL_PASSWORD: ${SSL_PASSWORD:-ChangeMe@123}
      INIT_DATABASE: "false"
      JAVA_OPTS: "-Xms512m -Xmx2048m -Djava.library.path=/usr/local/lib"
    network_mode: host
    volumes:
      - ./Backend/tbpam-core/config/guacamole:/etc/guacamole
      - guacd_logs:/var/log/guacamole
      - tomcat_logs:/usr/local/tomcat/logs
      - recordings:/var/lib/guacamole/recordings
      - tbpam_logs:/var/log
      - ./Backend/tbpam-core/schema:/opt/schema:ro
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-k", "-f", "https://localhost:8443/tbPAM"]
      interval: 30s
      timeout: 10s
      retries: 3

volumes:
  postgres_data:
  guacd_logs:
  tomcat_logs:
  recordings:
  tbpam_logs:
```

### Starting Services

```bash
cd /path/to/docker-compose.yml
docker-compose up -d
```

### Stopping / Cleaning

```bash
docker-compose down -v   # also removes volumes
```

---

## Database Initialization

The PostgreSQL container automatically runs any `.sql` files present in `/docker-entrypoint-initdb.d/` on first startup. The `docker-compose.yml` mounts the `schema/` directory there.

The recommended schema file is `tbpam_schema_clean.sql` – a complete dump of the required tables, constraints, and initial data (including the `guacadmin` user with password `guacadmin`). If this file is present, the init scripts will use it.

**Manual initialization** (if needed):
```bash
docker exec -i tbpam-postgres psql -U tbpam -d tbpam < schema/tbpam_schema_clean.sql
```

---

## Authentication & Extensions

tbPAM Core supports multiple authentication providers concurrently. The order is defined by `extension-priority` in `guacamole.properties`.

Common providers:

| Provider | Description |
|----------|-------------|
| **PostgreSQL** (`postgresql`) | Authenticates against the local database (`guacamole_user` table). |
| **LDAP** (`ldap`) | Binds to an Active Directory or LDAP server. |
| **OpenID Connect** (`openid`) | SSO via an OIDC provider (e.g., Keycloak). |
| **Vault Credentials** (`vault-creds`) | Retrieves credentials from a vault broker. |
| **TOTP** (`totp`) | Two‑factor authentication (optional). |
| **Restriction** (`restrict`) | Restricts access based on IP or other rules. |

The default priority in the provided config is `*, openid`, meaning all extensions are tried in alphabetical order, but OpenID is used first (if configured). If you prefer PostgreSQL‑only, set `extension-priority: postgresql`.

**Important**: The LDAP extension was removed from the container during troubleshooting because it was causing authentication failures. If you need LDAP, ensure the extension JAR is present and the configuration is correct.

---

## SSL/TLS Configuration

A self‑signed SSL certificate is generated **during the Docker build** using the Java `keytool`. The certificate is stored in `/usr/local/tomcat/ssl/tbpam-keystore.p12` with password `ChangeMe@123` (or the value of the `SSL_PASSWORD` build‑arg).

The Tomcat `server.xml` is configured to use this keystore for the HTTPS connector on port `8443`. The same password is hardcoded there as well.

If you have a **real certificate** from a CA (e.g., from a CI pipeline), you can replace the keystore by mounting it at runtime or by copying it during the build. To use your own, update the `server.xml` and the `keytool` generation step accordingly.

---

## Health Checks & Monitoring

### Container Healthcheck

The `tbpam-core` container includes a `HEALTHCHECK` instruction that runs `curl -k -f https://localhost:8443/tbPAM`. This verifies that the application is responding over HTTPS. The `docker-compose.yml` also has a `healthcheck` for the same endpoint.

### Logging

All logs are redirected to both the container’s stdout (visible with `docker logs`) and a file `/var/log/tbpam-docker.log` inside the container. The entrypoint script uses `exec > >(tee -a "$LOG_FILE")` to achieve this.

### Monitoring Ports

- **8080** – HTTP (Tomcat)
- **8443** – HTTPS (Tomcat)
- **4822** – guacd (Guacamole proxy)

---

## Logging

- **Application logs**: `/usr/local/tomcat/logs/catalina.out` (Tomcat) and `/var/log/guacamole/guacd.log` (guacd).
- **Container startup logs**: `/var/log/tbpam-docker.log` (from entrypoint).
- **Audit logs**: Sent to syslog (if configured in `guacamole.properties`).

To view logs in real time:

```bash
docker-compose logs -f tbpam-core
docker exec tbpam-core tail -f /var/log/tbpam-docker.log
```

---

## Troubleshooting Common Issues

### 1. Authentication fails with “Invalid login (rejected by ‘postgresql’)”

- **Check**: The PostgreSQL authentication extension (`guacamole-auth-jdbc-postgresql-*.jar`) must be present in `/etc/guacamole/extensions/`.
- **Check**: Database credentials in `guacamole.properties` must match those used by the PostgreSQL container.
- **Check**: The `guacadmin` user must exist in the database with the correct password hash. Use the provided schema or reset the password manually.

### 2. LDAP extension causes errors

- **Solution**: Remove the LDAP JAR from `/etc/guacamole/extensions/` if you do not need LDAP, or ensure the configuration is complete.
- **Workaround**: Set `extension-priority: postgresql` to bypass LDAP.

### 3. Vault extension complains about missing `vault-broker-api-key`

- **Check**: The property must be defined in `guacamole.properties` with the correct syntax (`vault-broker-api-key: Jigar@926`). Ensure no leading/trailing spaces.
- **Workaround**: Remove the Vault extension JAR if not needed.

### 4. guacd fails to start with “error while loading shared libraries: libwebp.so.7”

- **Cause**: Missing `libwebp7` package.
- **Fix**: Add `libwebp7` to `system-packages.txt` and rebuild.

### 5. Container restarts repeatedly

- **Check**: The entrypoint script waits for PostgreSQL to be ready. If PostgreSQL is unhealthy, the container will exit.
- **Check**: The health check may fail if SSL is not correctly set up. Temporarily use `http` in the health check.

### 6. SSL certificate password mismatch

- **Cause**: The keystore was generated with a password different from the one in `server.xml`.
- **Fix**: Both must match. In the current Dockerfile, both are hardcoded to `ChangeMe@123`.

---

## Maintenance & Backups

### Backup Database

```bash
docker exec tbpam-postgres pg_dump -U tbpam -d tbpam > backup.sql
```

### Restore Database

```bash
docker exec -i tbpam-postgres psql -U tbpam -d tbpam < backup.sql
```

### Update Application WAR

1. Replace `client/tbPAM.war` with the new version.
2. Rebuild the image: `docker build -t tbpam-core:latest .`
3. Restart the container: `docker-compose up -d`

### Update Configuration

Modify `config/guacamole/guacamole.properties` on the host and restart the container:

```bash
docker-compose restart tbpam-core
```

The entrypoint script will automatically pick up the changes and only update the database connection parameters.

---

## Security Considerations

- **Self‑signed certificates** are used by default. For production, replace with a CA‑signed certificate.
- **Network mode `host`** exposes all container ports directly on the host. Ensure firewall rules restrict access.
- **Sensitive credentials** (database passwords, LDAP bind passwords, SMTP passwords, API keys) are stored in plain text in `guacamole.properties`. Consider using Docker secrets or environment variables for production.
- **Extension handling**: Remove any unused extensions to reduce attack surface.
- **TLS protocols**: Only TLSv1.2 and TLSv1.3 are enabled in `server.xml`.

---

## Environment Variables Reference

| Variable | Default | Purpose |
|----------|---------|---------|
| `POSTGRES_HOST` | `localhost` | PostgreSQL hostname (used only by entrypoint to update config) |
| `POSTGRES_PORT` | `5432` | PostgreSQL port |
| `POSTGRES_DB` | `tbpam` | Database name |
| `POSTGRES_USER` | `tbpam` | Database user |
| `POSTGRES_PASSWORD` | `Admin@123` | Database password |
| `SSL_PASSWORD` | `ChangeMe@123` | SSL keystore password (must match build‑arg) |
| `INIT_DATABASE` | `false` | If `true`, the entrypoint will attempt to import the schema |
| `JAVA_OPTS` | `-Xms512m -Xmx2048m ...` | JVM options for Tomcat |
| `HTTP_PORT` | `8080` | HTTP connector port |
| `HTTPS_PORT` | `8443` | HTTPS connector port |
| `GUACD_PORT` | `4822` | guacd port |

---

## Contributing

When modifying the containerized deployment, follow these guidelines:

1. **Always test** changes in a local environment before pushing.
2. **Keep configuration files** (`guacamole.properties`, `logback.xml`) versioned.
3. **Document any new environment variables** or changes to the Dockerfile.
4. **Ensure backward compatibility** – the entrypoint script should not overwrite custom user settings.
5. **Use the provided health checks** to verify that the container is healthy after changes.

---

## Appendix: Quick Commands

### Check container status

```bash
docker-compose ps
```

### View logs (all services)

```bash
docker-compose logs -f
```

### Restart a single service

```bash
docker-compose restart tbpam-core
```

### Access the container shell

```bash
docker exec -it tbpam-core bash
```

### Test database connectivity from inside container

```bash
docker exec -it tbpam-core psql -h localhost -U tbpam -d tbpam -c "SELECT 1"
```

### Force rebuild

```bash
docker-compose build --no-cache && docker-compose up -d
```

---

## End of Document
