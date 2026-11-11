def FRONTEND_SERVICES = ["tb-pam-ui"]
// tbpam-vault runs hashicorp/vault:latest — pulled, not built. Not listed here.
// It is started implicitly via tbpam-backend's depends_on (Option 2).
def BACKEND_SERVICES  = ["tbpam-backend", "tbpam-core", "tbpam-hsm", "tbpam-clamav"]
// ↓ cape change: lifecycle-only. Started by this pipeline; never built, stopped,
//   removed, or health-polled. Compose brings up cape-postgres and mongo via
//   tbpam-cape's depends_on in docker-compose.yaml.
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
        SCRIPTS_SRC           = "${WORKSPACE}"
        SCRIPTS_DEST          = "${STABLE_DEPLOY_DIR}"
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

        stage('Sync Infrastructure to Stable Dir') {
            steps {
                sh '''
                    set -e
                    mkdir -p "${SCRIPTS_DEST}"

                    # Certs — generated once, persist
                    mkdir -p "${CERT_DIR}"

                    # Compose file
                    cp "${DOCKER_COMPOSE_FILE}" "${STABLE_COMPOSE_FILE}"

                    # .env for compose secrets (created manually during migration; must exist)
                    if [ ! -f "${STABLE_DEPLOY_DIR}/.env" ]; then
                        echo "⚠️  ${STABLE_DEPLOY_DIR}/.env missing — compose may fail on required env vars"
                    fi

                    # Infra bind-mount sources (per-service layout, mirrors old pipeline)
                    rm -rf "${STABLE_DEPLOY_DIR}/Infra"
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra"

                    # tbpam-backend
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-backend"
                    [ -f "Backend/tbpam-backend/discover_account.yml" ] && \
                        cp "Backend/tbpam-backend/discover_account.yml" \
                           "${STABLE_DEPLOY_DIR}/Infra/tbpam-backend/discover_account.yml"
                    [ -f "Backend/tbpam-backend/id_rsa" ] && \
                        cp "Backend/tbpam-backend/id_rsa" \
                           "${STABLE_DEPLOY_DIR}/Infra/tbpam-backend/id_rsa"

                    # tbpam-core
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-core"
                    [ -d "Backend/tbpam-core/config" ] && \
                        cp -r "Backend/tbpam-core/config" "${STABLE_DEPLOY_DIR}/Infra/tbpam-core/config"
                    [ -d "Backend/tbpam-core/schema" ] && \
                        cp -r "Backend/tbpam-core/schema" "${STABLE_DEPLOY_DIR}/Infra/tbpam-core/schema"

                    # tbpam-hsm
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-hsm"
                    [ -d "Backend/tbpam-hsm/tokens" ] && \
                        cp -r "Backend/tbpam-hsm/tokens" "${STABLE_DEPLOY_DIR}/Infra/tbpam-hsm/tokens"

                    # tbpam-vault (pulled image; needs local-config from repo + persistent data dir)
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-vault"
                    [ -d "Backend/tbpam-vault/local-config" ] && \
                        cp -r "Backend/tbpam-vault/local-config" \
                              "${STABLE_DEPLOY_DIR}/Infra/tbpam-vault/local-config"
                    # Preserve existing vault data across builds — do NOT delete
                    mkdir -p "${STABLE_DEPLOY_DIR}/Infra/tbpam-vault/data"

                    echo "✅ Infrastructure synced to ${STABLE_DEPLOY_DIR}"
                    ls -laR "${STABLE_DEPLOY_DIR}" | head -60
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

                    for svc in ''' + BACKEND_SERVICES.join(" ") + '''; do
                        [ -f "Backend/${svc}/Dockerfile" ]   || { echo "❌ Backend/${svc}/Dockerfile missing"; exit 1; }
                        [ -f "Backend/${svc}/.dockerignore" ]|| { echo "❌ Backend/${svc}/.dockerignore missing"; exit 1; }
                    done

                    [ -f "Backend/tbpam-backend/package.json" ]               || { echo "❌ tbpam-backend package.json"; exit 1; }
                    [ -f "Backend/tbpam-backend/system-packages.txt" ]        || { echo "❌ tbpam-backend system-packages.txt"; exit 1; }
                    [ -f "Backend/tbpam-backend/system-packages-runtime.txt" ]|| { echo "❌ tbpam-backend system-packages-runtime.txt"; exit 1; }

                    [ -f "Backend/tbpam-core/system-packages.txt" ]           || { echo "❌ tbpam-core system-packages.txt"; exit 1; }
                    [ -f "Backend/tbpam-core/system-packages-runtime.txt" ]   || { echo "❌ tbpam-core system-packages-runtime.txt"; exit 1; }

                    [ -f "Backend/tbpam-clamav/system-packages.txt" ]         || { echo "❌ tbpam-clamav system-packages.txt"; exit 1; }

                    for svc in ''' + FRONTEND_SERVICES.join(" ") + '''; do
                        [ -f "Frontend/${svc}/Dockerfile" ]   || { echo "❌ Frontend/${svc}/Dockerfile missing"; exit 1; }
                        [ -f "Frontend/${svc}/.dockerignore" ]|| { echo "❌ Frontend/${svc}/.dockerignore missing"; exit 1; }
                        [ -f "Frontend/${svc}/package.json" ] || { echo "❌ Frontend/${svc}/package.json missing"; exit 1; }
                    done

                    # ↓ cape change: tbpam-cape:fixed is built out-of-band. Fail fast
                    # if it is missing, instead of letting `up` try to pull from Docker Hub.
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

        stage('Docker Build') {
            steps {
                script {
                    def backendNames  = BACKEND_SERVICES.join(" ")
                    def frontendNames = FRONTEND_SERVICES.join(" ")
                    sh """
                        if [ "${env.BUILD_TYPE}" = "Frontend" ]; then
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel --progress=plain ${frontendNames}
                        elif [ "${env.BUILD_TYPE}" = "Backend" ]; then
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel --progress=plain ${backendNames}
                        else
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel --progress=plain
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
                    // ↓ cape change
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

                        # ↓ cape change: buildable services + lifecycle-only services.
                        #   --no-build is a no-op for tbpam-cape (no build: section); it
                        #   uses image tbpam-cape:fixed as-is. Compose brings up
                        #   cape-postgres and mongo via tbpam-cape's depends_on.
                        echo "🚀 Starting containers (--no-build)..."
                        docker compose -f ${env.STABLE_COMPOSE_FILE} up -d --no-build \$SERVICES ${startOnlyNames}

                        # ↓ unchanged: poll only the built services. cape is excluded
                        #   because its start_period is 180s > the 60s window.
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
