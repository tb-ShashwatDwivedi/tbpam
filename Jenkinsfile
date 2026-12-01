def FRONTEND_SERVICES = ["tb-pam-ui"]
// tbpam-vault runs hashicorp/vault:latest — pulled, not built. Started via
// tbpam-backend depends_on (Option 2).
def BACKEND_SERVICES  = ["tbpam-backend", "tbpam-core", "tbpam-hsm", "tbpam-clamav"]
// ↓ cape change: lifecycle-only. Started; never built, stopped, removed, or polled.
def START_ONLY_SERVICES = ["tbpam-cape"]

// ═══════════════════════════════════════════════════════════════════════
// ciSh() — unified shell runner.
//   • bash strict mode:  set -Eeuo pipefail
//   • quiet by default; DEBUG_SHELL=true re-enables `set -x`
//   • ERR trap logs failing line number + command
//   • log / ok / warn / die / section helpers
//   • retry <count> <cmd…> — linear backoff (5s, 10s, …)
//   • finish <msg> — exit 10 (UNSTABLE) if TOOL_ERR was raised
//   • safe_copy_file — refuse to `cp` into a directory; self-heals stale
//     "dst is a directory" states (the class of bug that produced the
//     2026-11-11 id_rsa → directory incident).
//   • exit code 10 → build UNSTABLE (tooling problem, results incomplete)
//   • any other code → stage FAILS
//
// Single positional String parameter — do NOT add Map opts or call with
// named arguments. Named arguments resolve against the pipeline steps DSL
// and fail with "No such DSL method 'ciSh'". Use `section "…"` inside
// the body for labels.
// ═══════════════════════════════════════════════════════════════════════
def ciSh(String body) {
    def prelude = '''#!/usr/bin/env bash
set -Eeuo pipefail
set +x
if [ "${DEBUG_SHELL:-false}" = "true" ]; then set -x; fi

log()     { echo "ℹ️  $*"; }
ok()      { echo "✅ $*"; }
warn()    { echo "⚠️  $*" >&2; }
die()     { echo "❌ $*" >&2; exit 1; }
section() { echo ""; echo "━━━━ $* ━━━━"; }

trap 'rc=$?; echo "❌ line ${LINENO}: ${BASH_COMMAND} (exit ${rc})" >&2' ERR

retry() {
    local tries="$1" i; shift
    for i in $(seq 1 "${tries}"); do
        if "$@"; then return 0; fi
        warn "attempt ${i}/${tries} failed: $*"
        if [ "${i}" -lt "${tries}" ]; then sleep $((i * 5)); fi
    done
    return 1
}

finish() {
    if [ "${TOOL_ERR:-0}" -ne 0 ]; then
        warn "completed with tooling problems; marking stage UNSTABLE"
        exit 10
    fi
    ok "$1"
}

safe_copy_file() {
    local src="$1" dst="$2"
    [ -f "${src}" ] || die "safe_copy_file: source is not a file: ${src}"
    mkdir -p "$(dirname "${dst}")"
    if { [ -e "${dst}" ] || [ -L "${dst}" ]; } && [ ! -f "${dst}" ]; then
        warn "safe_copy_file: destination exists but is not a regular file:"
        warn "  ${dst}  ($(stat -c '%F' "${dst}" 2>/dev/null || echo '?'))"
        warn "safe_copy_file: removing so the file can be placed correctly"
        rm -rf -- "${dst}"
    fi
    cp -f "${src}" "${dst}"
    [ -f "${dst}" ] || die "safe_copy_file: copy did not produce a file: ${dst}"
    ok "safe_copy_file: ${src} → ${dst}"
}
'''
    def rc = sh(script: prelude + body, returnStatus: true)
    if (rc == 10) {
        unstable('Tooling problem in this step (see log); results are incomplete')
    } else if (rc != 0) {
        error("Shell step failed with exit code ${rc}")
    }
}

pipeline {
    agent { label 'agent-168' }

    options {
        skipDefaultCheckout(true)
        timestamps()
        timeout(time: 2, unit: 'HOURS')
        buildDiscarder(logRotator(numToKeepStr: '10'))
        disableConcurrentBuilds()
    }

    parameters {
        choice(
            name: 'BUILD_TYPE',
            choices: ['Default', 'Frontend', 'Backend'],
            description: 'Select build scope'
        )
        booleanParam(
            name: 'DEBUG_SHELL',
            defaultValue: false,
            description: 'Verbose shell tracing (set -x) for this run'
        )
    }

    environment {
        STABLE_DEPLOY_DIR     = "/home/jenkins/workspace/tb-PAM"
        STABLE_COMPOSE_FILE   = "${STABLE_DEPLOY_DIR}/docker-compose.yaml"
        EXTERNAL_COMPOSE_FILE = "${STABLE_DEPLOY_DIR}/docker-compose.yaml"
        CERT_DIR              = "${STABLE_DEPLOY_DIR}/certs"
        SCRIPTS_SRC           = "${WORKSPACE}/Infrastructure/scripts"
        SCRIPTS_DEST          = "${STABLE_DEPLOY_DIR}"
        DOCKER_COMPOSE_FILE   = "${WORKSPACE}/docker-compose.yaml"

        // Expose BUILD_TYPE + DEBUG_SHELL to shell steps. params.* is a
        // Groovy object, not a shell env var — without this the shell
        // always sees empty and falls through to the Default branch.
        BUILD_TYPE               = "${params.BUILD_TYPE}"
        DEBUG_SHELL              = "${params.DEBUG_SHELL}"

        DOCKER_BUILDKIT          = "1"
        BUILDKIT_PROGRESS        = "plain"
        COMPOSE_DOCKER_CLI_BUILD = "1"
        COMPOSE_PROJECT_NAME     = "tb-pam"
    }

    stages {

        // ==============================================================
        // 1. Checkout — shallow clone (repo .git is ~164 MB)
        // ==============================================================
        stage('Checkout') {
            steps {
                script {
                    deleteDir()
                    checkout([
                        $class: 'GitSCM',
                        branches: scm.branches,
                        doGenerateSubmoduleConfigurations: false,
                        extensions: [
                            [$class: 'CloneOption',
                             depth: 1,
                             shallow: true,
                             noTags: true,
                             timeout: 30]
                        ],
                        submoduleCfg: [],
                        userRemoteConfigs: scm.userRemoteConfigs
                    ])
                    ciSh '''
                        section "Checkout"

                        if [ -f "${DOCKER_COMPOSE_FILE}" ]; then
                            log "compose in repo"
                        elif [ -f "${EXTERNAL_COMPOSE_FILE}" ]; then
                            cp "${EXTERNAL_COMPOSE_FILE}" "${DOCKER_COMPOSE_FILE}"
                            ok "compose copied from stable dir"
                        else
                            die "compose not found in repo or stable dir"
                        fi
                    '''
                }
            }
        }

        // ==============================================================
        // 2. Git Info
        // ==============================================================
        stage('Git Info') {
            steps {
                ciSh '''
                    section "Git info"
                    pwd
                    git log --oneline -5
                    git rev-parse HEAD
                '''
            }
        }

        // ==============================================================
        // 3. Preflight Checks — validates WORKSPACE compose; the stable
        //    copy is created by Copy to Infra Dir below.
        // ==============================================================
        stage('Preflight Checks') {
            steps {
                script {
                    def backendPaths  = BACKEND_SERVICES.collect  { "Backend/${it}" }.join(" ")
                    def frontendPaths = FRONTEND_SERVICES.collect { "Frontend/${it}" }.join(" ")

                    withEnv([
                        "BACKEND_PATHS=${backendPaths}",
                        "FRONTEND_PATHS=${frontendPaths}"
                    ]) {
                        ciSh '''
                            section "Preflight checks"

                            [ -f "${DOCKER_COMPOSE_FILE}" ] || die "missing ${DOCKER_COMPOSE_FILE}"
                            docker compose -f "${DOCKER_COMPOSE_FILE}" config >/dev/null \
                                || die "compose file invalid: ${DOCKER_COMPOSE_FILE}"

                            log "Backend services:"
                            for dir in ${BACKEND_PATHS}; do
                                echo "  - $dir"
                                [ -f "$dir/Dockerfile" ]    || die "$dir/Dockerfile missing"
                                [ -f "$dir/.dockerignore" ] || die "$dir/.dockerignore missing"
                            done

                            # Node-specific files
                            for f in \
                                "Backend/tbpam-backend/package.json" \
                                "Backend/tbpam-backend/system-packages.txt" \
                                "Backend/tbpam-backend/system-packages-runtime.txt" \
                                "Backend/tbpam-backend/discover_account.yml" ; do
                                [ -f "$f" ] || die "missing $f"
                            done

                            for f in \
                                "Backend/tbpam-core/system-packages.txt" \
                                "Backend/tbpam-core/system-packages-runtime.txt" \
                                "Backend/tbpam-core/schema/tbpam_schema_clean.sql" ; do
                                [ -f "$f" ] || die "missing $f"
                            done

                            [ -f "Backend/tbpam-clamav/system-packages.txt" ] || die "missing Backend/tbpam-clamav/system-packages.txt"

                            log "Frontend services:"
                            for dir in ${FRONTEND_PATHS}; do
                                echo "  - $dir"
                                [ -f "$dir/Dockerfile" ]    || die "$dir/Dockerfile missing"
                                [ -f "$dir/.dockerignore" ] || die "$dir/.dockerignore missing"
                                [ -f "$dir/package.json" ]  || die "$dir/package.json missing"
                            done

                            [ -f "Infrastructure/scripts/install.sh" ] \
                                || die "missing Infrastructure/scripts/install.sh"

                            # cape is out-of-band — fail fast if the image is missing
                            docker image inspect tbpam-cape:fixed >/dev/null 2>&1 \
                                || die "tbpam-cape:fixed not present on agent (pipeline does not build cape)"

                            # Required tools
                            for tool in docker jq rsync openssl curl git xargs; do
                                command -v "$tool" >/dev/null 2>&1 || die "required tool not found: $tool"
                            done
                            docker compose version >/dev/null 2>&1 || die "docker compose plugin not available"
                            retry 3 docker info >/dev/null 2>&1   || die "docker daemon not reachable after 3 retries"

                            # Non-fatal warnings (later stages will fix these)
                            if [ ! -f "${STABLE_DEPLOY_DIR}/.env" ]; then
                                log ".env not present at ${STABLE_DEPLOY_DIR} (compose uses hardcoded env; VAR-refactor pending)"
                            fi
                            for f in "${CERT_DIR}/key.pem" "${CERT_DIR}/certificate.pem"; do
                                if { [ -e "$f" ] || [ -L "$f" ]; } && [ ! -f "$f" ]; then
                                    warn "corrupt: $f is not a regular file — Certificate Generation will repair"
                                fi
                            done

                            ok "Preflight passed"
                        '''
                    }
                }
            }
        }

        // ==============================================================
        // 4. Copy to Infra Dir.
        //    - State dirs: mkdir -p only, NEVER wipe.
        //    - Vault local-config: refreshed from repo (warn + TOOL_ERR if missing).
        //    - Postgres init.sql: safe_copy_file so a stale directory at the
        //      destination is healed, not silently swallowed.
        //    - No id_rsa block: mount was removed, feature is broken (ticket).
        // ==============================================================
        stage('Copy to Infra Dir') {
            options { timeout(time: 5, unit: 'MINUTES') }
            steps {
                ciSh '''
                    section "Copy to infra dir"

                    mkdir -p "${STABLE_DEPLOY_DIR}"
                    cp -f "${DOCKER_COMPOSE_FILE}" "${STABLE_COMPOSE_FILE}"
                    ok "compose → ${STABLE_COMPOSE_FILE}"

                    # ── State dirs: create if absent, NEVER wipe ──
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-hsm/tokens"
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-vault/data"
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-core"
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-backend"

                    # vaultsvc SSH key for linux-rotate (must exist inside tbpam-backend container)
                    VAULTSVC_KEY_SRC="${VAULTSVC_KEY_SRC:-/root/.ssh/vaultsvc_key}"
                    VAULTSVC_KEY_DST="${STABLE_DEPLOY_DIR}/Infra/tbpam-backend/vaultsvc_key"
                    if [ -f "${VAULTSVC_KEY_SRC}" ]; then
                        safe_copy_file "${VAULTSVC_KEY_SRC}" "${VAULTSVC_KEY_DST}"
                        chmod 600 "${VAULTSVC_KEY_DST}"
                        ok "vaultsvc_key synced for tbpam-backend mount"
                    elif [ -f "${VAULTSVC_KEY_DST}" ]; then
                        log "no ${VAULTSVC_KEY_SRC} on agent — keeping existing vaultsvc_key"
                    else
                        warn "vaultsvc_key missing (needed for VAULT_SSH_KEY in tbpam-backend)"
                        warn "  place key at ${VAULTSVC_KEY_SRC} or ${VAULTSVC_KEY_DST} before vault rotate"
                        TOOL_ERR=1
                    fi

                    # ── Vault local-config: refreshed from repo each run ──
                    if [ -d "Backend/tbpam-vault/local-config" ]; then
                        rm -rf "${STABLE_DEPLOY_DIR}/Infra/tbpam-vault/local-config"
                        mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-vault/local-config"
                        cp -r "Backend/tbpam-vault/local-config/." \
                              "${STABLE_DEPLOY_DIR}/Infra/tbpam-vault/local-config/"
                        ok "vault local-config synced"
                    else
                        mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-vault/local-config"
                        warn "Backend/tbpam-vault/local-config missing in repo — Vault will start with no config"
                        TOOL_ERR=1
                    fi

                    # ── Postgres init.sql: safe_copy_file heals dir regressions ──
                    POSTGRES_INIT_SRC="${WORKSPACE}/Backend/tbpam-core/schema/tbpam_schema_clean.sql"
                    POSTGRES_INIT_DST="${STABLE_DEPLOY_DIR}/Infra/postgres/init.sql"
                    mkdir -p "$(dirname "${POSTGRES_INIT_DST}")"

                    if [ -f "${POSTGRES_INIT_SRC}" ]; then
                        safe_copy_file "${POSTGRES_INIT_SRC}" "${POSTGRES_INIT_DST}"
                        chmod 644 "${POSTGRES_INIT_DST}"
                    elif [ -f "${POSTGRES_INIT_DST}" ]; then
                        log "no postgres init SQL in repo — keeping existing ${POSTGRES_INIT_DST}"
                    else
                        warn "no postgres init SQL in repo and none at ${POSTGRES_INIT_DST}"
                        warn "  fresh postgres volume will start without schema"
                        TOOL_ERR=1
                    fi

                    # ── tbpam-core guacamole.properties: refreshed from repo each run ──
                    GUAC_PROPS_SRC="${WORKSPACE}/Backend/tbpam-core/guacamole.properties"
                    GUAC_PROPS_DST="${STABLE_DEPLOY_DIR}/Infra/tbpam-core/guacamole.properties"
                    mkdir -p "$(dirname "${GUAC_PROPS_DST}")"
                    
                    if [ -f "${GUAC_PROPS_SRC}" ]; then
                        safe_copy_file "${GUAC_PROPS_SRC}" "${GUAC_PROPS_DST}"
                        chmod 600 "${GUAC_PROPS_DST}"
                        ok "tbpam-core guacamole.properties synced"
                    elif [ -f "${GUAC_PROPS_DST}" ]; then
                        log "no guacamole.properties in repo — keeping existing ${GUAC_PROPS_DST}"
                    else
                        warn "no guacamole.properties in repo and none at ${GUAC_PROPS_DST}"
                        warn "  tbpam-core will start with no Guacamole config"
                        TOOL_ERR=1
                    fi

                    # ── Defensive: warn if compose still mounts id_rsa that
                    #    does not exist — Docker will auto-create a directory
                    #    (the class of bug fixed 2026-11-11) ──
                    if grep -q 'Infra/tbpam-backend/vaultsvc_key' "${STABLE_COMPOSE_FILE}" 2>/dev/null; then
                        if [ ! -f "${STABLE_DEPLOY_DIR}/Infra/tbpam-backend/vaultsvc_key" ]; then
                            warn "compose mounts Infra/tbpam-backend/vaultsvc_key but the file is missing"
                            warn "  linux-rotate / vaultRotate will fail until the key is synced"
                        fi
                    fi
                    if grep -q 'Infra/tbpam-backend/id_rsa' "${STABLE_COMPOSE_FILE}" 2>/dev/null; then
                        if [ ! -f "${STABLE_DEPLOY_DIR}/Infra/tbpam-backend/id_rsa" ]; then
                            warn "compose still mounts Infra/tbpam-backend/id_rsa but the file is missing"
                            warn "  Docker will auto-create a directory at this path on next up"
                            warn "  Remove the mount from compose or see vault-broker ticket"
                        fi
                    fi

                    finish "infra dir synced"
                '''
            }
        }

        // ==============================================================
        // 5. Sync Infrastructure Scripts — rsync with protective excludes.
        // ==============================================================
        stage('Sync Infrastructure Scripts') {
            options { timeout(time: 5, unit: 'MINUTES') }
            steps {
                ciSh '''
                    section "Sync infrastructure scripts"

                    [ -d "${SCRIPTS_SRC}" ] || die "source directory not found: ${SCRIPTS_SRC}"

                    rsync -a --itemize-changes \
                        --exclude 'docker-compose.yaml' \
                        --exclude 'certs/' \
                        --exclude '.env' \
                        --exclude 'Infra/' \
                        --exclude 'logs/' \
                        "${SCRIPTS_SRC}/" "${SCRIPTS_DEST}/"

                    [ -f "${SCRIPTS_DEST}/install.sh" ] \
                        || die "install.sh missing from ${SCRIPTS_DEST} after sync"
                    ok "scripts synced: ${SCRIPTS_SRC} → ${SCRIPTS_DEST}"
                    ls -la "${SCRIPTS_DEST}/install.sh"
                '''
            }
        }

        // ==============================================================
        // 6. Certificate Generation — expiry check, corrupt-state healing,
        //    openssl verification.
        // ==============================================================
        stage('Certificate Generation') {
            steps {
                ciSh '''
                    section "Certificates"
                    mkdir -p "${CERT_DIR}"
                    cd "${CERT_DIR}"

                    for f in key.pem certificate.pem; do
                        if { [ -e "$f" ] || [ -L "$f" ]; } && [ ! -f "$f" ]; then
                            warn "$f exists but is not a regular file ($(stat -c '%F' "$f" 2>/dev/null || echo '?')) — removing"
                            rm -rf -- "$f"
                        fi
                    done

                    REGEN="false"
                    if [ ! -f certificate.pem ] || [ ! -f key.pem ]; then
                        REGEN="true"
                        log "key.pem and/or certificate.pem is missing"
                    elif ! openssl x509 -checkend 2592000 -noout -in certificate.pem >/dev/null 2>&1; then
                        REGEN="true"
                        warn "certificate.pem expires within 30 days (or is unreadable) — regenerating"
                    fi

                    if [ "${REGEN}" = "true" ]; then
                        log "generating SSL certificate (365 days, SAN included)…"
                        openssl req -x509 -nodes -days 365 \
                            -newkey rsa:2048 \
                            -keyout key.pem \
                            -out certificate.pem \
                            -subj "/C=IN/ST=DL/L=Delhi/O=Cybersio/OU=DevOps/CN=localhost" \
                            -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
                        chmod 600 key.pem
                        chmod 644 certificate.pem
                        ok "certificate generated"
                    else
                        ok "certificate valid, skipping"
                    fi

                    [ -f key.pem ]         || die "key.pem is not a regular file after generation"
                    [ -f certificate.pem ] || die "certificate.pem is not a regular file after generation"
                    openssl pkey -in key.pem -noout -check >/dev/null 2>&1 \
                        || die "key.pem is not a valid private key"
                    openssl x509 -in certificate.pem -noout -subject -dates
                    ls -la "${CERT_DIR}"
                '''
            }
        }

        // ==============================================================
        // 7. Docker Build — parallel build inside the images.
        //    Default (empty SVC) falls through to `build --parallel` = all.
        // ==============================================================
        stage('Docker Build') {
            steps {
                script {
                    withEnv([
                        "FRONTEND_NAMES=${FRONTEND_SERVICES.join(' ')}",
                        "BACKEND_NAMES=${BACKEND_SERVICES.join(' ')}"
                    ]) {
                        ciSh '''
                            section "Docker build"
                            export DOCKER_BUILDKIT=1
                            export COMPOSE_DOCKER_CLI_BUILD=1

                            case "${BUILD_TYPE}" in
                                Frontend) SVC="${FRONTEND_NAMES}" ;;
                                Backend)  SVC="${BACKEND_NAMES}" ;;
                                *)        SVC="" ;;
                            esac

                            log "building from ${DOCKER_COMPOSE_FILE} (BUILD_TYPE=${BUILD_TYPE})"
                            if [ -n "$SVC" ]; then
                                log "services: $SVC"
                                # shellcheck disable=SC2086
                                docker compose -f "${DOCKER_COMPOSE_FILE}" build --parallel $SVC
                            else
                                log "services: ALL"
                                docker compose -f "${DOCKER_COMPOSE_FILE}" build --parallel
                            fi

                            ok "build complete"
                        '''
                    }
                }
            }
        }

        // ==============================================================
        // 8. Docker Run & Validate.
        //    - Default BUILD_TYPE MUST set SVC to all built services
        //      (regression on 2026-11-11: `*) SVC=""` started only cape).
        //    - Health poll asserts ACTUAL_COUNT >= EXPECTED_COUNT before
        //      trusting the healthy filter; missing containers fail red.
        //    - Hard-fail on timeout (deploy stage — never UNSTABLE).
        // ==============================================================
        stage('Docker Run & Validate') {
            steps {
                script {
                    withEnv([
                        "FRONTEND_NAMES=${FRONTEND_SERVICES.join(' ')}",
                        "BACKEND_NAMES=${BACKEND_SERVICES.join(' ')}",
                        "START_ONLY_NAMES=${START_ONLY_SERVICES.join(' ')}"
                    ]) {
                        ciSh '''
                            section "Docker run & validate"

                            case "${BUILD_TYPE}" in
                                Frontend) SVC="${FRONTEND_NAMES}" ;;
                                Backend)  SVC="${BACKEND_NAMES}" ;;
                                *)        SVC="${FRONTEND_NAMES} ${BACKEND_NAMES}" ;;
                            esac
                            SVC=$(echo $SVC)   # normalise whitespace
                            log "built services to deploy: ${SVC}"

                            log "stopping old containers (from stable dir)…"
                            # shellcheck disable=SC2086
                            docker compose -f "${STABLE_COMPOSE_FILE}" stop $SVC || true
                            # shellcheck disable=SC2086
                            docker compose -f "${STABLE_COMPOSE_FILE}" rm -f $SVC || true

                            log "starting containers (--no-build) + lifecycle-only: ${START_ONLY_NAMES}"
                            # shellcheck disable=SC2086
                            docker compose -f "${STABLE_COMPOSE_FILE}" up -d --no-build $SVC ${START_ONLY_NAMES}

                            # Poll only the built services — cape is excluded
                            # (180s start_period > poll window).
                            log "waiting for built services to reach running/healthy (timeout 90s)…"
                            TIMEOUT=90; INTERVAL=5; ELAPSED=0
                            EXPECTED_COUNT=$(echo $SVC | wc -w)
                            log "expecting ${EXPECTED_COUNT} container(s)"

                            while [ $ELAPSED -lt $TIMEOUT ]; do
                                if ! STATUS=$(docker compose -f "${STABLE_COMPOSE_FILE}" ps --format json $SVC 2>/dev/null); then
                                    warn "docker compose ps failed (daemon issue?) — retry"
                                    sleep $INTERVAL
                                    ELAPSED=$((ELAPSED + INTERVAL))
                                    continue
                                fi

                                ACTUAL_COUNT=$(echo "$STATUS" | jq -s 'length')
                                if [ "$ACTUAL_COUNT" -lt "$EXPECTED_COUNT" ]; then
                                    warn "$ELAPSED/${TIMEOUT}s — only $ACTUAL_COUNT/$EXPECTED_COUNT containers exist"
                                    sleep $INTERVAL
                                    ELAPSED=$((ELAPSED + INTERVAL))
                                    continue
                                fi

                                NOT_RUNNING=$(echo "$STATUS" | jq -s -r '.[] | select(.State != "running" or (.Health != "" and .Health != "healthy")) | .Name')
                                if [ -z "$NOT_RUNNING" ]; then
                                    ok "all containers running and healthy ($ACTUAL_COUNT/$EXPECTED_COUNT)"
                                    docker compose -f "${STABLE_COMPOSE_FILE}" ps
                                    exit 0
                                fi
                                warn "$ELAPSED/${TIMEOUT}s — not ready: $NOT_RUNNING"
                                sleep $INTERVAL
                                ELAPSED=$((ELAPSED + INTERVAL))
                            done

                            warn "timeout. printing state and logs…"
                            docker compose -f "${STABLE_COMPOSE_FILE}" ps
                            # shellcheck disable=SC2086
                            docker compose -f "${STABLE_COMPOSE_FILE}" logs --tail=80 $SVC || true
                            die "stack did not become running/healthy within ${TIMEOUT}s"
                        '''
                    }
                }
            }
        }
    }

    post {
        success  { echo "🎉 BUILD SUCCESSFUL" }
        unstable { echo "⚠️  BUILD UNSTABLE — a shell step reported a tooling problem (exit 10); results may be incomplete" }
        failure  { echo "❌ BUILD FAILED" }
        always   { cleanWs() }
    }
}
