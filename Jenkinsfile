def FRONTEND_SERVICES = [
    "your-frontend-service-1",
    "your-frontend-service-2"
    // Add your frontend services here
]

def BACKEND_SERVICES = [
    [name: "your-backend-service-1", needExtraPackages: false],
    [name: "your-backend-service-2", needExtraPackages: true]
    // Add your backend services here
]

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

def buildBackendWithExtras(serviceName) {
    dir("Backend/${serviceName}") {
        sh '''
            set -e

            npm ci --legacy-peer-deps --no-audit --no-fund

            npm install copy-webpack-plugin
            npm install webpack-node-externals
            npm install babel-loader @babel/core @babel/preset-env --save-dev

            npm run build
        '''
    }
}

pipeline {
    agent { label 'agent-127' }
    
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
        
        string(
            name: 'VERSION',
            defaultValue: '2.0.0',
            description: 'Release version'
        )
        
        string(
            name: 'CYB_MF_HOST_IP',
            defaultValue: '192.168.0.127',
            description: 'Frontend host IP'
        )
    }
    
    environment {
        FRONTEND_WORKSPACE = "/home/jenkins/workspace/your-product/Frontend"
        BACKEND_WORKSPACE = "/home/jenkins/workspace/your-product/Backend"
        DOCKER_COMPOSE_FILE = "/home/jenkins/workspace/your-product/docker-compose.yaml"
        
        VERSION = "${params.VERSION}"
        CYB_MF_HOST_IP = "${params.CYB_MF_HOST_IP}"
        BUILD_TYPE = "${params.BUILD_TYPE}"
    }
    
    stages {
        stage('Checkout') {
            steps {
                script {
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
        
        stage('Build') {
            parallel {
                stage('Frontend') {
                    when {
                        expression { env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Frontend' || env.BUILD_TYPE == 'Full' }
                    }
                    steps {
                        script {
                            if (FRONTEND_SERVICES.size() > 0) {
                                // Check if first service is a dependency (like shared-lib pattern)
                                def dependencyService = FRONTEND_SERVICES[0]
                                def isDependencyPattern = (dependencyService == 'shared-lib' || dependencyService == 'common-lib')
                                
                                if (isDependencyPattern && FRONTEND_SERVICES.size() > 1) {
                                    stage("${dependencyService} (Dependency)") {
                                        buildFrontend(dependencyService)
                                    }
                                    
                                    stage('Frontstack') {
                                        def frontendBuilds = [:]
                                        def otherServices = FRONTEND_SERVICES.findAll { it != dependencyService }
                                        for (svc in otherServices) {
                                            def serviceName = svc
                                            frontendBuilds[serviceName] = {
                                                buildFrontend(serviceName)
                                            }
                                        }
                                        
                                        if (frontendBuilds.size() > 0) {
                                            parallel frontendBuilds
                                        }
                                    }
                                } else {
                                    // Build all in parallel if no dependency pattern
                                    def frontendBuilds = [:]
                                    for (svc in FRONTEND_SERVICES) {
                                        def serviceName = svc
                                        frontendBuilds[serviceName] = {
                                            buildFrontend(serviceName)
                                        }
                                    }
                                    parallel frontendBuilds
                                }
                            } else {
                                echo "⚠️ No frontend services configured"
                            }
                        }
                    }
                }
                
                stage('Backend') {
                    when {
                        expression { env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Backend' || env.BUILD_TYPE == 'Full' }
                    }
                    steps {
                        script {
                            if (BACKEND_SERVICES.size() > 0) {
                                def backendBuilds = [:]
                                
                                for (backend in BACKEND_SERVICES) {
                                    def svc = backend.name
                                    def needExtras = backend.needExtraPackages
                                
                                    backendBuilds[svc] = {
                                        if (needExtras) {
                                            buildBackendWithExtras(svc)
                                        } else {
                                            buildBackend(svc)
                                        }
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
                    if ((env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Frontend' || env.BUILD_TYPE == 'Full') && FRONTEND_SERVICES.size() > 0) {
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
                    if ((env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Backend' || env.BUILD_TYPE == 'Full') && BACKEND_SERVICES.size() > 0) {
                        for (backend in BACKEND_SERVICES) {
                            def service = backend.name
                            sh """
                                set -e
                                echo "📁 Preparing backend artifacts for ${service}..."
                                
                                rm -rf ${env.BACKEND_WORKSPACE}/${service}
                                mkdir -p ${env.BACKEND_WORKSPACE}/${service}
                                
                                cp -r Backend/${service}/dist ${env.BACKEND_WORKSPACE}/${service}/
                                cp Backend/${service}/Dockerfile ${env.BACKEND_WORKSPACE}/${service}/ 2>/dev/null || true
                                echo "✅ Copied ${service}"
                            """
                        }
                    }
                }
            }
        }

        stage('Certificate Generation') {
            steps {
                script {
                    sh """
                        set -e
        
                        CERT_DIR="/home/jenkins/workspace/your-product/certs"
        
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
                    def backendNames = BACKEND_SERVICES.collect { it.name }.join(" ")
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
                    def backendNames = BACKEND_SERVICES.collect { it.name }.join(" ")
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
                        
                        if [ -z "$SERVICES" ]; then
                            echo "⚠️ Cleaning ALL services"
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} down --remove-orphans --volumes
                        else
                            echo "⚠️ Cleaning only selected services: $SERVICES"
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} stop $SERVICES || true
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} rm -f $SERVICES || true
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
