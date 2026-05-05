def FRONTEND_SERVICES = ["tb-pam-ui", "shared-lib", "root-config", "root-container"]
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
    agent { label 'agent-126' }
    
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
    }
    
    environment {
        FRONTEND_WORKSPACE = "/home/jenkins/workspace/tb-PAM/Frontend"
        BACKEND_WORKSPACE = "/home/jenkins/workspace/tb-PAM/Backend"
        DOCKER_COMPOSE_FILE = "/home/jenkins/workspace/tb-PAM/docker-compose.yaml"
        
        VERSION = "${params.VERSION}"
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
                        expression { env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Frontend' }
                    }
                    steps {
                        script {
                            if (FRONTEND_SERVICES.size() > 0) {

                                def dependencyService = FRONTEND_SERVICES[0]
                                def isDependencyPattern = (dependencyService == 'shared-lib' || dependencyService == 'common-lib')

                                if (isDependencyPattern && FRONTEND_SERVICES.size() > 1) {

                                    echo "🔧 Building dependency: ${dependencyService}"
                                    buildFrontend(dependencyService)

                                    def frontendBuilds = [:]

                                    FRONTEND_SERVICES
                                        .findAll { it != dependencyService }
                                        .each { svc ->
                                            def serviceName = svc
                                            frontendBuilds[serviceName] = {
                                                echo "🚀 Building Frontend: ${serviceName}"
                                                buildFrontend(serviceName)
                                            }
                                        }

                                    if (frontendBuilds.size() > 0) {
                                        parallel frontendBuilds
                                    }

                                } else {

                                    def frontendBuilds = [:]

                                    FRONTEND_SERVICES.each { svc ->
                                        def serviceName = svc
                                        frontendBuilds[serviceName] = {
                                            echo "🚀 Building Frontend: ${serviceName}"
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
                        expression { env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Backend' }
                    }
                    steps {
                        script {
                            if (BACKEND_SERVICES.size() > 0) {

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
                                    echo "⚠️ Skipping \$svc (no dist folder)"
                                fi
                            done
                        """
                    }

                    // Backend artifacts
                    if ((env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Backend') && BACKEND_SERVICES.size() > 0) {
                        for (svc in BACKEND_SERVICES) {
                            sh """
                                set -e
                                echo "📁 Preparing backend artifacts for ${svc}..."
                                
                                rm -rf ${env.BACKEND_WORKSPACE}/${svc}
                                mkdir -p ${env.BACKEND_WORKSPACE}/${svc}
                                
                                cp -r Backend/${svc}/dist ${env.BACKEND_WORKSPACE}/${svc}/
                                cp -r Backend/${service}/dist/data ${env.BACKEND_WORKSPACE}/${service}/
                                cp Backend/${svc}/Dockerfile ${env.BACKEND_WORKSPACE}/${svc}/ 2>/dev/null || true
                                echo "✅ Copied ${svc}"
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
                        set -e

                        if [ ! -f "${env.DOCKER_COMPOSE_FILE}" ]; then
                            echo "❌ docker-compose.yaml not found"
                            exit 1
                        fi

                        export DOCKER_BUILDKIT=1
                        export COMPOSE_DOCKER_CLI_BUILD=1
                        
                        echo "🐳 Building Docker images..."
                        
                        if [ "${env.BUILD_TYPE}" = "Frontend" ]; then
                            [ -n "${frontendNames}" ] && docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel ${frontendNames}
                        
                        elif [ "${env.BUILD_TYPE}" = "Backend" ]; then
                            [ -n "${backendNames}" ] && docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel ${backendNames}
                        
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

                        if [ "${env.BUILD_TYPE}" = "Frontend" ]; then
                            SERVICES="${frontendNames}"
                        elif [ "${env.BUILD_TYPE}" = "Backend" ]; then
                            SERVICES="${backendNames}"
                        else
                            SERVICES=""
                        fi

                        if [ -z "\$SERVICES" ]; then
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} down --remove-orphans --volumes
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} up -d
                        else
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} stop \$SERVICES || true
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} rm -f \$SERVICES || true
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} up -d \$SERVICES
                        fi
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
