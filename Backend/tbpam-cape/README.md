# CAPE Sandbox (Docker)

Dockerized version of *CAPE Sandbox Installation & Configuration Guide v1.0*. The host needs only Docker and `/dev/kvm` (nested VT-x/AMD-V).
Everything else runs in containers: libvirt/QEMU, the `cuckoo1` analysis guest, CAPE (scheduler, processor, web/API), PostgreSQL and MongoDB.

| Service    | What runs there |
|------------|-----------------|
| `cape`     | libvirtd, `cuckoo1` guest (Ubuntu 22.04, isolated net 192.168.122.0/24), rooter, `cuckoo.py`, `process.py`, web/API on :8000 |
| `postgres` | task DB |
| `mongo`    | report store for the web UI |

Guide sections, as implemented in these files:
- §5–6 guest and agent: `init-vm.sh` builds them offline on the container's first start (about 5 min), using the base image baked into the Docker image, then takes `snapshot0`.
- §7 kvm.conf: `custom/conf/kvm.conf`. All config changes are overrides in `custom/conf/*.conf`; the upstream files are untouched.
- §8 YARA: Yara-Rules community rules, filtered to the ones that compile, are loaded into the `CAPE` category (`custom/yara/CAPE`) and appear as `target.file.cape_yara`.
- §9 platform classifier: patched so unknown file types go to `linux`.
- §11.4 scoring: `verdict.py` writes `custom_score` (score / verdict / malstatus) into every report. The guide's version crashed on dict YARA hits; this one fixes that.
- `malscore` / `malstatus`: CAPE scores scripts and other non-executables from signatures only, so a webshell came out as 0.0 / null. `verdict.py` raises them to the guide's score (capped at 10) when that is stronger. CAPE's own values stay in `custom_score.native_*`. The web UI shows MalScore because `web.conf [malscore]` is enabled.
- §12.7 GUI NoReverseMatch: patched.

Fixes applied on top of the guide (current CAPE differs from it):
- `web.conf [linux] enabled = yes`. Without it, every submission is rejected with "Linux binaries analysis isn't enabled".
- Upstream's "junk filter" silently skipped uploads named `*.txt`, `*.md`, `readme`, etc. That is a rename bypass on a gateway, so it is disabled for top-level submissions.
- The guest gets `pyinotify` through cloud-init. The Linux FileCollector needs it (the guide calls this "cosmetic"; in practice dropped files were not being collected).
- Added the `pcap` group and cape-rooter, which clears the startup ERROR/CRITICAL log lines.
- The web tier runs on uWSGI with `DEBUG = False`. Upstream's `runserver_plus` exposes the Werkzeug interactive debugger (remote code execution) on :8000.
- `malstatus` "Failed" (no Windows-style process tree, which Linux analysis never produces) is replaced by a status derived from the score. Otherwise every clean ELF would read "Failed".
- EICAR: the upstream rule is `fullword`, so text glued directly before or after the string (`abcEICAR`, `EICARabc`) came back Clean. That modifier is removed.
- `BLOCK_YARA` in `verdict.py` (currently `{"eicar"}`): one hit on a rule in this set means block. Under the guide's formula a single hit only reaches "review"; the guide expected ClamAV, which is not in this build, to block EICAR. Add other high-confidence rule names here as needed.

## Run

```bash
docker compose up -d --build        # first start builds the guest; watch: docker compose logs -f cape
docker compose exec cape virsh -c qemu:///system snapshot-list cuckoo1
```

Set `POSTGRES_PASSWORD` and `GUEST_RAM_MB` (default 1024) in `.env` if needed.

## Test (guide §10.4/10.5)

```bash
cat > /tmp/webshell.php <<'EOF'
<?php system($_REQUEST['cmd']); eval(base64_decode($_POST['payload'])); ?>
EOF
T=$(curl -s -F file=@/tmp/webshell.php -F platform=linux -F tags=linux \
      http://localhost:8000/apiv2/tasks/create/file/ | jq -r '.data.task_ids[0]')
# wait for status "reported":  curl -s http://localhost:8000/apiv2/tasks/view/$T/ | jq -r .data.status
curl -s http://localhost:8000/apiv2/tasks/get/report/$T/ | jq '{malscore, malstatus, custom_score,
  cape_yara: [.target.file.cape_yara[]?.name], yara: [.target.file.yara[]?.name], signatures: [.signatures[]?.name]}'
```

## DMZ deployment (offline)

The bundle (built on 0.236 in `/opt/cape-dmz/`) contains:
- `cape-images.tar.gz`: `cape:latest` (also tagged `cape:e30f2d6`, the CAPE commit), `postgres:16`, `mongo:7`.
- `cape-compose.tgz`: this directory (compose, config and build files).
- `SHA256SUMS`

DMZ host requirements: Docker with the compose plugin, `/dev/kvm` (VT-x/AMD-V, nested if the host is itself a VM), at least 4 GB RAM and about 40 GB disk. It needs no internet.

```bash
sha256sum -c SHA256SUMS
docker load < cape-images.tar.gz
tar xzf cape-compose.tgz -C /opt && cd /opt/cape-docker
cp .env.example .env && vi .env          # set POSTGRES_PASSWORD before the first start
docker compose up -d --no-build
docker compose logs -f cape              # first start: "[init-vm] snapshot0 created", then "Loaded 1 machine"
```

Then run the Test section above against `http://<dmz-host>:8000`.

To regenerate the bundle on the build host:
`docker save cape:latest cape:e30f2d6 postgres:16 mongo:7 | gzip > cape-images.tar.gz && tar czf cape-compose.tgz --exclude=cape-docker/.env -C /opt cape-docker`

The DMZ host builds its own guest and snapshot on first start. A memory snapshot is tied to the CPU it was taken on, so copying volumes between hosts is not recommended.

To rebuild the guest: `docker compose down && docker volume rm cape-docker_libvirt cape-docker_libvirt-defs && docker compose up -d`.

## Not included (the host has 3.8 GB RAM)
Elasticsearch, Suricata, Volatility, per-task routing and guest internet access (the guest network is isolated, `route = none`), and ClamAV/c-icap (guide §14).
