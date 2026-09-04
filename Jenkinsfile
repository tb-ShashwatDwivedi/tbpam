def FRONTEND_SERVICES = ["tb-pam-ui"]
def BACKEND_SERVICES = ["tbpam-backend"]

/* =========================
   BUILD FUNCTIONS
   ========================= */

def buildFrontend(serviceName) {
    dir("Frontend/${serviceName}") {
        sh '''
            set -e

            if [ -f package-lock.json ]; then
                echo "Using npm ci"
                npm ci --legacy-peer-deps --no-audit --no-fund
            else
                echo "No lockfile, using npm install"
                npm install --legacy-peer-deps --no-audit --no-fund
            fi

            npm run build:webpack
        '''
    }
}

def buildBackend(serviceName) {
    dir("Backend/${serviceName}") {
        sh '''
            set -e

            npm ci --legacy-peer-deps --no-audit --no-fund
            npm run build
        '''
    }
}

pipeline {
    agent { label 'agent-168' }
    
    tools {
        nodejs 'NodeJS_24.5.0'
    }
    
    options {
        skipDefaultCheckout(true)
        timestamps()
        timeout(time: 2, unit: 'HOURS')
        buildDiscarder(logRotator(numToKeepStr: '10'))
    }
    
    parameters {
        choice(
            name: 'BUILD_TYPE',
            choices: ['Default', 'Frontend', 'Backend'],
            description: 'Select build scope'
        )
    }
    
    environment {
        FRONTEND_WORKSPACE = "/home/jenkins/workspace/tb-PAM/Frontend"
        BACKEND_WORKSPACE = "/home/jenkins/workspace/tb-PAM/Backend"
        INFRA_WORKSPACE = "/home/jenkins/workspace/tb-PAM/Infra"
        DOCKER_COMPOSE_FILE = "/home/jenkins/workspace/tb-PAM/docker-compose.yaml"
        
        VERSION = "${params.VERSION}"
        BUILD_TYPE = "${params.BUILD_TYPE}"
    }
    
    stages {
        stage('Checkout') {
            steps {
                script {
                    deleteDir()
                    checkout scm
                    echo "✅ Repository checked out successfully"
                    
                    sh """
                        echo "📁 Repository structure:"
                        ls -la
                        echo ""
                        echo "📁 Frontend services:"
                        ls -la Frontend/ || echo "Frontend directory not found"
                        echo ""
                        echo "📁 Backend services:"
                        ls -la Backend/ || echo "Backend directory not found"
                        echo ""
                    """
                }
            }
        }

        stage('Git Info') {
            steps {
                sh '''
                    pwd
                    git status
                    git branch
                    git log --oneline -5
                    git rev-parse HEAD
                '''
            }
        }
        
        stage('Build') {
            parallel {
                stage('Frontend') {
                    when {
                        expression { env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Frontend' }
                    }
                    steps {
                        script {
                            if (FRONTEND_SERVICES && FRONTEND_SERVICES.size() > 0) {
                                def frontendBuilds = [:]
                                
                                FRONTEND_SERVICES.each { svc ->
                                    def serviceName = svc
                                    frontendBuilds[serviceName] = {
                                        echo "🚀 Building Frontend: ${serviceName}"
                                        buildFrontend(serviceName)
                                    }
                                }
                                
                                parallel frontendBuilds
                            } else {
                                echo "⚠️ No frontend services configured"
                            }
                        }
                    }
                }
                
                stage('Backend') {
                    when {
                        expression { env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Backend' }
                    }
                    steps {
                        script {
                            if (BACKEND_SERVICES && BACKEND_SERVICES.size() > 0) {
                                def backendBuilds = [:]
                                
                                BACKEND_SERVICES.each { svc ->
                                    def serviceName = svc
                                    backendBuilds[serviceName] = {
                                        echo "🚀 Building Backend: ${serviceName}"
                                        buildBackend(serviceName)
                                    }
                                }
                                
                                parallel backendBuilds
                            } else {
                                echo "⚠️ No backend services configured"
                            }
                        }
                    }
                }
            }
        }
        
        stage('Artifacts Generation') {
            steps {
                script {
                    // Frontend artifacts
                    if ((env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Frontend') && FRONTEND_SERVICES.size() > 0) {
                        sh """
                            set -e
                            echo "📁 Preparing frontend artifacts..."
                            
                            rm -rf ${env.FRONTEND_WORKSPACE}
                            mkdir -p ${env.FRONTEND_WORKSPACE}
                            
                            cd Frontend
                            for svc in ${FRONTEND_SERVICES.join(" ")}; do
                                if [ -d "\$svc/dist" ]; then
                                    mkdir -p ${env.FRONTEND_WORKSPACE}/\$svc
                                    cp -r \$svc/dist ${env.FRONTEND_WORKSPACE}/\$svc/
                                    cp -r \$svc/*.sh ${env.FRONTEND_WORKSPACE}/\$svc/ 2>/dev/null || true
                                    cp \$svc/Dockerfile ${env.FRONTEND_WORKSPACE}/\$svc/ 2>/dev/null || true
                                    echo "✅ Copied \$svc"
                                else
                                    echo "❌ \$svc/dist not found!"
                                    exit 1
                                fi
                            done
                        """
                    }
                    
                    // Backend artifacts
                    if ((env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Backend') && BACKEND_SERVICES.size() > 0) {
                        for (backend in BACKEND_SERVICES) {
                            def service = backend
                            sh """
                                set -e
                                echo "📁 Preparing backend artifacts for ${service}..."
                                
                                rm -rf ${env.BACKEND_WORKSPACE}/${service}
                                mkdir -p ${env.BACKEND_WORKSPACE}/${service}
                                
                                cp -r Backend/${service}/dist ${env.BACKEND_WORKSPACE}/${service}/
                                cp -r Backend/${service}/data ${env.BACKEND_WORKSPACE}/${service}/
                                cp -r Backend/${service}/dist/data ${env.BACKEND_WORKSPACE}/${service}/ || true
                                cp Backend/${service}/Dockerfile ${env.BACKEND_WORKSPACE}/${service}/ 2>/dev/null || true
                                cp Backend/${service}/package*.json ${env.BACKEND_WORKSPACE}/${service}/ 2>/dev/null || true
                                cp Backend/${service}/system-packages.txt ${env.BACKEND_WORKSPACE}/${service}/ 2>/dev/null || true
                                cp -r Backend/tbpam-hsm ${env.BACKEND_WORKSPACE}/tbpam-hsm/
                                cp -r Backend/tbpam-vault ${env.BACKEND_WORKSPACE}/tbpam-vault/
                                cp -r Backend/tbpam-core ${env.BACKEND_WORKSPACE}/tbpam-core/
                                
                                echo "✅ Copied ${service}"
                            """
                        }
                    }
                }
            }
        }

        stage('Copy to Infra Directory') {
            when {
                expression { env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Backend' }
            }
            steps {
                script {
                    // Define the mapping of services to their source directories/files
                    def infraCopyMap = [
                        "tbpam-backend": [
                            [source: "discover_account.yml", dest: "discover_account.yml"]
                        ],
                        "tbpam-core": [
                            [source: "config", dest: "config"],
                            [source: "schema", dest: "schema"]
                        ],
                        "tbpam-hsm": [
                            [source: "tokens", dest: "tokens"]
                        ],
                        "tbpam-vault": [
                            [source: "data", dest: "data"],
                            [source: "local-config", dest: "local-config"]
                        ]
                    ]
                    
                    sh """
                        set -e
                        echo "[\\\$(date +%Y-%m-%d_%H:%M:%S)] 📁 Copying backend services to Infra directory..."
                        
                        # Clean and create Infra directory structure
                        rm -rf ${env.INFRA_WORKSPACE}
                        mkdir -p ${env.INFRA_WORKSPACE}
                        
                        # Create directories for each service
                        for service in ${infraCopyMap.keySet().join(' ')}; do
                            mkdir -p ${env.INFRA_WORKSPACE}/\$service
                            echo "📁 Created directory: ${env.INFRA_WORKSPACE}/\$service"
                        done
                    """
                    
                    // Copy files using the map
                    infraCopyMap.each { service, items ->
                        sh """
                            set -e
                            echo "[\\\$(date +%Y-%m-%d_%H:%M:%S)] 📦 Processing ${service}..."
                            
                            if [ ! -d "Backend/${service}" ]; then
                                echo "⚠️ ${service} directory not found in Backend/"
                                exit 0
                            fi
                        """
                        
                        items.each { item ->
                            sh """
                                set -e
                                SOURCE="Backend/${service}/${item.source}"
                                DEST="${env.INFRA_WORKSPACE}/${service}/${item.dest}"
                                
                                if [ -e "\$SOURCE" ]; then
                                    if [ -d "\$SOURCE" ]; then
                                        cp -r "\$SOURCE" "\$DEST"
                                    else
                                        cp "\$SOURCE" "\$DEST"
                                    fi
                                    echo "✅ Copied ${service}/${item.source} to Infra/${service}/${item.dest}"
                                else
                                    echo "⚠️ ${service}/${item.source} not found, skipping..."
                                fi
                            """
                        }
                    }
                    
                    sh """
                        echo ""
                        echo "[\\\$(date +%Y-%m-%d_%H:%M:%S)] 📁 Infra directory structure:"
                        find ${env.INFRA_WORKSPACE} -type f -o -type d | sort
                        echo ""
                        echo "[\\\$(date +%Y-%m-%d_%H:%M:%S)] 📄 Infra directory contents:"
                        ls -laR ${env.INFRA_WORKSPACE}/
                        echo ""
                        echo "[\\\$(date +%Y-%m-%d_%H:%M:%S)] ✅ Copy to Infra completed successfully"
                    """
                }
            }
        }
        
        stage('Certificate Generation') {
            steps {
                script {
                    sh """
                        set -e
        
                        CERT_DIR="/home/jenkins/workspace/tb-PAM/certs"
        
                        mkdir -p \$CERT_DIR
                        cd \$CERT_DIR
        
                        if [ ! -f certificate.pem ] || [ ! -f key.pem ]; then
                            echo "🔐 Generating SSL certificates..."
        
                            openssl req -x509 -nodes -days 365 \\
                            -newkey rsa:2048 \\
                            -keyout key.pem \\
                            -out certificate.pem \\
                            -subj "/C=IN/ST=DL/L=Delhi/O=Cybersio/OU=DevOps/CN=localhost"
        
                            echo "✅ Certificates generated"
                        else
                            echo "✅ Certificates already exist, skipping..."
                        fi
        
                        ls -la
                    """
                }
            }
        }
        
        stage('Docker Build') {
            steps {
                script {
                    def backendNames = BACKEND_SERVICES.join(" ")
                    def frontendNames = FRONTEND_SERVICES.join(" ")
                    
                    sh """
                        if [ ! -f "${env.DOCKER_COMPOSE_FILE}" ]; then
                            echo "❌ docker-compose.yaml not found"
                            exit 1
                        fi
        
                        export DOCKER_BUILDKIT=1
                        export COMPOSE_DOCKER_CLI_BUILD=1
                        
                        echo "🐳 Building Docker images..."
                        
                        if [ "${env.BUILD_TYPE}" = "Frontend" ]; then
                            if [ -n "${frontendNames}" ]; then
                                docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel ${frontendNames}
                            else
                                echo "⚠️ No frontend services to build"
                            fi
                        
                        elif [ "${env.BUILD_TYPE}" = "Backend" ]; then
                            if [ -n "${backendNames}" ]; then
                                docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel ${backendNames}
                            else
                                echo "⚠️ No backend services to build"
                            fi
                        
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
                    def backendNames = BACKEND_SERVICES.join(" ")
                    def frontendNames = FRONTEND_SERVICES.join(" ")
                    
                    sh """
                        set -e

                        echo "🧹 Cleaning relevant containers..."

                        if [ "${env.BUILD_TYPE}" = "Frontend" ]; then
                            SERVICES="${frontendNames}"
                        elif [ "${env.BUILD_TYPE}" = "Backend" ]; then
                            SERVICES="${backendNames}"
                        else
                            SERVICES=""
                        fi
                        
                        if [ -z "\$SERVICES" ]; then
                            echo "⚠️ Cleaning ALL services"
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} down --remove-orphans --volumes
                        else
                            echo "⚠️ Cleaning only selected services: \$SERVICES"
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} stop \$SERVICES || true
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} rm -f \$SERVICES || true
                        fi
        
                        echo "🚀 Starting containers..."
        
                        if [ "${env.BUILD_TYPE}" = "Frontend" ]; then
                            SERVICES="${frontendNames}"
                        elif [ "${env.BUILD_TYPE}" = "Backend" ]; then
                            SERVICES="${backendNames}"
                        else
                            SERVICES=""
                        fi
        
                        if [ -z "\$SERVICES" ]; then
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} up -d
                        else
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} up -d \$SERVICES
                        fi
        
                        echo "⏳ Waiting for containers to be healthy/running..."
        
                        TIMEOUT=60
                        INTERVAL=5
                        ELAPSED=0
        
                        while [ \$ELAPSED -lt \$TIMEOUT ]; do
                            echo "🔍 Checking container status... (\$ELAPSED/\$TIMEOUT sec)"
        
                            if [ -z "\$SERVICES" ]; then
                                STATUS=\$(docker compose -f ${env.DOCKER_COMPOSE_FILE} ps --format json)
                            else
                                STATUS=\$(docker compose -f ${env.DOCKER_COMPOSE_FILE} ps --format json \$SERVICES)
                            fi
        
                            NOT_RUNNING=\$(echo "\$STATUS" | jq -s -r '.[] | select(.State != "running")')
        
                            if [ -z "\$NOT_RUNNING" ]; then
                                echo "✅ All containers are running!"
                                exit 0
                            fi
        
                            echo "⚠️ Some containers not running yet:"
                            echo "\$NOT_RUNNING"
        
                            sleep \$INTERVAL
                            ELAPSED=\$((ELAPSED + INTERVAL))
                        done
        
                        echo "❌ Timeout reached. Some containers failed to start!"
                        docker compose -f ${env.DOCKER_COMPOSE_FILE} ps
                        exit 1
                    """
                }
            }
        }
    }
    
    post {
        success {
            echo "🎉 BUILD SUCCESSFUL"
        }
        failure {
            echo "❌ BUILD FAILED"
        }
        always {
            cleanWs()
        }
    }
}
