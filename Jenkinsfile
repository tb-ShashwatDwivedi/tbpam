def FRONTEND_SERVICES = ["tb-pam-ui"]
// tbpam-vault runs hashicorp/vault:latest — pulled, not built. Started via
// tbpam-backend depends_on (Option 2).
def BACKEND_SERVICES  = ["tbpam-backend", "tbpam-core", "tbpam-hsm", "tbpam-clamav"]
// ↓ cape change: lifecycle-only. Started; never built, stopped, removed, or polled.
def START_ONLY_SERVICES = ["tbpam-cape"]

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
    }

    environment {
        STABLE_DEPLOY_DIR     = "/home/jenkins/workspace/tb-PAM"
        STABLE_COMPOSE_FILE   = "${STABLE_DEPLOY_DIR}/docker-compose.yaml"
        EXTERNAL_COMPOSE_FILE = "${STABLE_DEPLOY_DIR}/docker-compose.yaml"
        CERT_DIR              = "${STABLE_DEPLOY_DIR}/certs"
        DOCKER_COMPOSE_FILE   = "${WORKSPACE}/docker-compose.yaml"

        DOCKER_BUILDKIT          = "1"
        BUILDKIT_PROGRESS        = "plain"
        COMPOSE_DOCKER_CLI_BUILD = "1"
        COMPOSE_PROJECT_NAME     = "tb-pam"
    }

    stages {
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
                    sh '''
                        set -e
                        if [ -f "${DOCKER_COMPOSE_FILE}" ]; then
                            echo "✅ Compose in repo"
                        elif [ -f "${EXTERNAL_COMPOSE_FILE}" ]; then
                            cp "${EXTERNAL_COMPOSE_FILE}" "${DOCKER_COMPOSE_FILE}"
                            echo "✅ Compose copied from stable dir"
                        else
                            echo "❌ Compose not found in repo or stable dir: ${EXTERNAL_COMPOSE_FILE}"
                            exit 1
                        fi
                    '''
                }
            }
        }

        // ↓ Sync: no credential required. id_rsa handling deferred to ticket.
        //   - If the file already exists, it is preserved (chmod only).
        //   - If missing, an empty placeholder is created so the bind mount
        //     resolves to a file, not a directory (regression seen 2026-11-11).
        //   - The vault-broker feature is non-functional (no vault-ssh user);
        //     an empty key breaks nothing that was not already broken.
        //   - When the feature is fixed: replace the placeholder logic with
        //     withCredentials([file(credentialsId: 'tb-pam-vault-broker-id-rsa',
        //                            variable: 'ID_RSA_FILE')]) { ... }
        stage('Sync Infrastructure to Stable Dir') {
            steps {
                sh '''
                    set -e
                    mkdir -p "${STABLE_DEPLOY_DIR}" "${CERT_DIR}"

                    cp "${DOCKER_COMPOSE_FILE}" "${STABLE_COMPOSE_FILE}"

                    if [ ! -f "${STABLE_DEPLOY_DIR}/.env" ]; then
                        echo "⚠️  ${STABLE_DEPLOY_DIR}/.env missing — compose may fail on required env vars"
                    fi

                    # ---- State dirs: create if absent, NEVER wipe ----
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-backend"
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-hsm/tokens"
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-vault/data"

                    # ---- id_rsa: preserve if present; placeholder if missing ----
                    ID_RSA="${STABLE_DEPLOY_DIR}/Infra/tbpam-backend/id_rsa"
                    if [ ! -f "$ID_RSA" ]; then
                        echo "⚠️  id_rsa missing — creating empty placeholder."
                        echo "    Vault-broker SSH is non-functional (see ticket);"
                        echo "    a placeholder prevents the bind-mount becoming a directory."
                        install -m 600 /dev/null "$ID_RSA"
                    else
                        chmod 600 "$ID_RSA"
                        echo "✅ id_rsa present (preserved, size=$(stat -c%s "$ID_RSA") bytes)"
                    fi

                    # ---- Repo-managed config: wipe + recreate from repo ----
                    rm -rf "${STABLE_DEPLOY_DIR}/Infra/tbpam-vault/local-config"
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-vault/local-config"
                    if [ -d "Backend/tbpam-vault/local-config" ]; then
                        cp -r "Backend/tbpam-vault/local-config/." \
                              "${STABLE_DEPLOY_DIR}/Infra/tbpam-vault/local-config/"
                    fi

                    # ---- Postgres init: from repo ----
                    rm -rf "${STABLE_DEPLOY_DIR}/Infra/postgres"
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra/postgres"
                    if [ -f "Backend/tbpam-core/schema/tbpam_schema_clean.sql" ]; then
                        cp "Backend/tbpam-core/schema/tbpam_schema_clean.sql" \
                           "${STABLE_DEPLOY_DIR}/Infra/postgres/init.sql"
                        chmod 644 "${STABLE_DEPLOY_DIR}/Infra/postgres/init.sql"
                    fi

                    echo "✅ Infrastructure synced to ${STABLE_DEPLOY_DIR}"
                    ls -laR "${STABLE_DEPLOY_DIR}/Infra"
                '''
            }
        }

        stage('Sync Infrastructure Scripts') {
            options { timeout(time: 5, unit: 'MINUTES') }
            steps {
                sh '''
                    set -e
                    echo "=== Sync infrastructure scripts ==="
                    [ -d "${WORKSPACE}/Infrastructure/scripts" ] || { echo "❌ ${WORKSPACE}/Infrastructure/scripts missing"; exit 1; }

                    mkdir -p "${STABLE_DEPLOY_DIR}"

                    rsync -a --itemize-changes \
                        --exclude 'docker-compose.yaml' \
                        --exclude 'certs/' \
                        --exclude '.env' \
                        --exclude 'Infra/' \
                        --exclude 'logs/' \
                        "${WORKSPACE}/Infrastructure/scripts/" \
                        "${STABLE_DEPLOY_DIR}/"

                    echo "✅ Scripts synced"
                    ls -la "${STABLE_DEPLOY_DIR}/install.sh"
                '''
            }
        }
        
        stage('Git Info') {
            steps { sh 'git log --oneline -5 && git rev-parse HEAD' }
        }

        stage('Preflight Checks') {
            steps {
                sh '''
                    set -e
                    [ -f "${DOCKER_COMPOSE_FILE}" ]           || { echo "❌ workspace compose missing"; exit 1; }
                    [ -f "${STABLE_COMPOSE_FILE}" ]           || { echo "❌ stable compose missing"; exit 1; }

                    # ↓ CHANGE 5a: compose YAML validates before expensive builds
                    docker compose -f "${STABLE_COMPOSE_FILE}" config > /dev/null \
                        || { echo "❌ compose file invalid"; exit 1; }

                    for svc in ''' + BACKEND_SERVICES.join(" ") + '''; do
                        [ -f "Backend/${svc}/Dockerfile" ]   || { echo "❌ Backend/${svc}/Dockerfile missing"; exit 1; }
                        [ -f "Backend/${svc}/.dockerignore" ]|| { echo "❌ Backend/${svc}/.dockerignore missing"; exit 1; }
                    done

                    [ -f "Backend/tbpam-backend/package.json" ]               || { echo "❌ tbpam-backend package.json"; exit 1; }
                    [ -f "Backend/tbpam-backend/system-packages.txt" ]        || { echo "❌ tbpam-backend system-packages.txt"; exit 1; }
                    [ -f "Backend/tbpam-backend/system-packages-runtime.txt" ]|| { echo "❌ tbpam-backend system-packages-runtime.txt"; exit 1; }
                    [ -f "Backend/tbpam-backend/discover_account.yml" ]       || { echo "❌ tbpam-backend discover_account.yml (baked into image)"; exit 1; }

                    [ -f "Backend/tbpam-core/system-packages.txt" ]           || { echo "❌ tbpam-core system-packages.txt"; exit 1; }
                    [ -f "Backend/tbpam-core/system-packages-runtime.txt" ]   || { echo "❌ tbpam-core system-packages-runtime.txt"; exit 1; }
                    # ↓ CHANGE 5b: postgres init source must exist
                    [ -f "Backend/tbpam-core/schema/tbpam_schema_clean.sql" ] || { echo "❌ tbpam-core schema/tbpam_schema_clean.sql (postgres init source)"; exit 1; }

                    [ -f "Backend/tbpam-clamav/system-packages.txt" ]         || { echo "❌ tbpam-clamav system-packages.txt"; exit 1; }
                    # ↓ install.sh must be present in the repo (synced to STABLE_DEPLOY_DIR below)
                    [ -f "Infrastructure/scripts/install.sh" ] || { echo "❌ Infrastructure/scripts/install.sh missing from repo"; exit 1; }

                    for svc in ''' + FRONTEND_SERVICES.join(" ") + '''; do
                        [ -f "Frontend/${svc}/Dockerfile" ]   || { echo "❌ Frontend/${svc}/Dockerfile missing"; exit 1; }
                        [ -f "Frontend/${svc}/.dockerignore" ]|| { echo "❌ Frontend/${svc}/.dockerignore missing"; exit 1; }
                        [ -f "Frontend/${svc}/package.json" ] || { echo "❌ Frontend/${svc}/package.json missing"; exit 1; }
                    done

                    if ! docker image inspect tbpam-cape:fixed >/dev/null 2>&1; then
                        echo "❌ tbpam-cape:fixed not present on agent"
                        echo "   This pipeline does not build cape. Build and tag it out-of-band"
                        echo "   before running this pipeline."
                        exit 1
                    fi

                    echo "✅ Preflight OK"
                '''
            }
        }

        stage('Certificate Generation') {
            steps {
                sh '''
                    set -e
                    mkdir -p "${CERT_DIR}"
                    cd "${CERT_DIR}"
                    if [ ! -f certificate.pem ] || [ ! -f key.pem ]; then
                        echo "🔐 Generating SSL certificates..."
                        openssl req -x509 -nodes -days 365 \
                            -newkey rsa:2048 \
                            -keyout key.pem \
                            -out certificate.pem \
                            -subj "/C=IN/ST=DL/L=Delhi/O=Cybersio/OU=DevOps/CN=localhost"
                    else
                        echo "✅ Certificates already exist"
                    fi
                    ls -la
                '''
            }
        }

        // ↓ CHANGE 4: --progress=plain removed (BUILDKIT_PROGRESS=plain covers it);
        //   also avoids the "progress is a global compose flag" warning.
        stage('Docker Build') {
            steps {
                script {
                    def backendNames  = BACKEND_SERVICES.join(" ")
                    def frontendNames = FRONTEND_SERVICES.join(" ")
                    sh """
                        if [ "${env.BUILD_TYPE}" = "Frontend" ]; then
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel ${frontendNames}
                        elif [ "${env.BUILD_TYPE}" = "Backend" ]; then
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel ${backendNames}
                        else
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel
                        fi
                    """
                }
            }
        }

        stage('Docker Run & Validate') {
            steps {
                script {
                    def backendNames   = BACKEND_SERVICES.join(" ")
                    def frontendNames  = FRONTEND_SERVICES.join(" ")
                    def startOnlyNames = START_ONLY_SERVICES.join(" ")
                    sh """
                        set -e
                        cd "${env.STABLE_DEPLOY_DIR}"

                        if [ "${env.BUILD_TYPE}" = "Frontend" ]; then
                            SERVICES="${frontendNames}"
                        elif [ "${env.BUILD_TYPE}" = "Backend" ]; then
                            SERVICES="${backendNames}"
                        else
                            SERVICES="${frontendNames} ${backendNames}"
                        fi

                        echo "🧹 Stopping/removing: \$SERVICES"
                        if [ -z "\$SERVICES" ]; then
                            docker compose -f ${env.STABLE_COMPOSE_FILE} down --remove-orphans
                        else
                            docker compose -f ${env.STABLE_COMPOSE_FILE} stop \$SERVICES || true
                            docker compose -f ${env.STABLE_COMPOSE_FILE} rm -f \$SERVICES || true
                        fi

                        echo "🚀 Starting containers (--no-build)..."
                        docker compose -f ${env.STABLE_COMPOSE_FILE} up -d --no-build \$SERVICES ${startOnlyNames}

                        echo "⏳ Polling health (60s)..."
                        TIMEOUT=60
                        INTERVAL=5
                        ELAPSED=0
                        while [ \$ELAPSED -lt \$TIMEOUT ]; do
                            if [ -z "\$SERVICES" ]; then
                                NOT_RUNNING=\$(docker compose -f ${env.STABLE_COMPOSE_FILE} ps --format json \\
                                    | jq -s -r '.[] | select(.State != "running" or (.Health != "" and .Health != "healthy")) | .Name')
                            else
                                NOT_RUNNING=\$(docker compose -f ${env.STABLE_COMPOSE_FILE} ps --format json \$SERVICES \\
                                    | jq -s -r '.[] | select(.State != "running" or (.Health != "" and .Health != "healthy")) | .Name')
                            fi
                            if [ -z "\$NOT_RUNNING" ]; then
                                echo "✅ All containers running"
                                docker compose -f ${env.STABLE_COMPOSE_FILE} ps
                                exit 0
                            fi
                            echo "⚠️  Pending: \$NOT_RUNNING"
                            sleep \$INTERVAL
                            ELAPSED=\$((ELAPSED + INTERVAL))
                        done

                        echo "❌ Timeout"
                        docker compose -f ${env.STABLE_COMPOSE_FILE} ps
                        docker compose -f ${env.STABLE_COMPOSE_FILE} logs --tail=100
                        exit 1
                    """
                }
            }
        }
    }

    post {
        success { echo "🎉 BUILD SUCCESSFUL" }
        failure { echo "❌ BUILD FAILED" }
        always  { cleanWs() }
    }
}
