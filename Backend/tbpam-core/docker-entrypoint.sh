#!/bin/bash
set -e

###############################################################################
# tbPAM Docker Entrypoint
###############################################################################

LOG_FILE="/var/log/tbpam-docker.log"
mkdir -p "$(dirname "$LOG_FILE")"
exec > >(tee -a "$LOG_FILE") 2>&1

# ← NEW: Timezone — honor TZ from environment; default to IST.
# The compose file sets TZ=Asia/Kolkata; this block makes the container
# honor it even if that env var is ever unset, and syncs /etc/localtime
# so the JVM and Tomcat (not just shell `date`) report IST.
: "${TZ:=Asia/Kolkata}"
export TZ
if [ -e "/usr/share/zoneinfo/$TZ" ]; then
    ln -sfn "/usr/share/zoneinfo/$TZ" /etc/localtime
    echo "$TZ" > /etc/timezone
fi

echo "============================================================================"
echo "Starting tbPAM Docker Container"
echo "Time: $(date)"
echo "============================================================================"

info() { echo "[INFO] $1"; }
ok() { echo "[OK] $1"; }
warn() { echo "[WARNING] $1"; }
error_exit() { echo "[ERROR] $1"; exit 1; }

wait_for_port() {
    local port="$1"
    local timeout="${2:-60}"
    local wait_time=0
    info "Waiting for port $port to listen..."
    while ! ss -tln | grep -q ":${port} "; do
        sleep 2
        wait_time=$((wait_time + 2))
        if [ $wait_time -ge $timeout ]; then
            error_exit "Timeout waiting for port $port"
        fi
    done
    ok "Port $port is listening"
}

# Database configuration
DB_NAME="${POSTGRES_DB:-tbpam}"
DB_USER="${POSTGRES_USER:-tbpam}"
DB_PASSWORD="${POSTGRES_PASSWORD:-Admin@123}"
DB_HOST="${POSTGRES_HOST:-localhost}"
DB_PORT="${POSTGRES_PORT:-5432}"

# Tomcat configuration
TOMCAT_HOME="${TOMCAT_HOME:-/usr/local/tomcat}"
HTTP_PORT="${HTTP_PORT:-8080}"
HTTPS_PORT="${HTTPS_PORT:-4003}"

# Guacamole configuration
GUACD_PORT="${GUACD_PORT:-4822}"
GUAC_CONFIG_DIR="${GUAC_CONFIG_DIR:-/etc/guacamole}"
SCAN_HOLD_DIR="${TBPAM_SCAN_HOLD_DIR:-/var/lib/guacamole/scan-hold}"

# SSL configuration
SSL_PASSWORD="${SSL_PASSWORD:-ChangeMe@123}"

POSTGRESQL_JDBC_VERSION="${POSTGRESQL_JDBC_VERSION:-42.7.4}"
POSTGRESQL_JDBC_MIN_BYTES="${POSTGRESQL_JDBC_MIN_BYTES:-512000}"

is_valid_postgresql_jar() {
    local path="$1"
    [ -f "$path" ] || return 1
    [ ! -L "$path" ] || return 1
    local size
    size=$(stat -c%s "$path" 2>/dev/null || echo 0)
    [ "$size" -ge "$POSTGRESQL_JDBC_MIN_BYTES" ] || return 1
    return 0
}

install_postgresql_jar() {
    local src="$1"
    cp "$src" /usr/local/tomcat/.guacamole/lib/postgresql.jar
    cp "$src" /usr/local/tomcat/lib/postgresql.jar
}

# Setup JDBC driver
setup_jdbc_driver() {
    info "Setting up PostgreSQL JDBC driver..."
    mkdir -p /usr/local/tomcat/.guacamole/lib

    local mount_jar="/etc/guacamole/lib/postgresql.jar"
    local baked_jar="/usr/local/tomcat/lib/postgresql.jar"
    local maven_url="https://repo1.maven.org/maven2/org/postgresql/postgresql/${POSTGRESQL_JDBC_VERSION}/postgresql-${POSTGRESQL_JDBC_VERSION}.jar"

    if is_valid_postgresql_jar "$mount_jar"; then
        install_postgresql_jar "$mount_jar"
        ok "JDBC driver installed from /etc/guacamole/lib/"
        return 0
    fi

    if [ -e "$mount_jar" ]; then
        warn "Ignoring invalid postgresql.jar on mount (symlink, empty, or too small): $mount_jar"
    fi

    if is_valid_postgresql_jar "$baked_jar"; then
        ok "JDBC driver already in place from image build"
        return 0
    fi

    warn "JDBC driver not found, downloading postgresql-${POSTGRESQL_JDBC_VERSION}.jar..."
    local tmp_jar="/tmp/postgresql-${POSTGRESQL_JDBC_VERSION}.jar"
    wget -q --timeout=60 "$maven_url" -O "$tmp_jar" || \
        curl -fsSL --connect-timeout 60 "$maven_url" -o "$tmp_jar" || true

    if is_valid_postgresql_jar "$tmp_jar"; then
        install_postgresql_jar "$tmp_jar"
        ok "JDBC driver downloaded and installed"
        return 0
    fi

    error_exit "No valid PostgreSQL JDBC driver (need regular file >= ${POSTGRESQL_JDBC_MIN_BYTES} bytes). Place postgresql.jar in config/guacamole/lib/ on the host or rebuild the image with network access."
}

# ← NEW: Load externally-provided, environment-specific guacamole.properties.
# Source: single-file :ro bind mount at /opt/tbpam-config/guacamole.properties
# Dest:   /etc/guacamole/guacamole.properties (normal overlay file — sed-safe)
#
# Why this exists: the previous design bind-mounted the file directly onto
# /etc/guacamole/guacamole.properties. `sed -i` performs rename(2) over the
# target, which the kernel refuses for a bind-mount point (EBUSY). Copying
# from a staging path restores a normal file that sed can rewrite.
load_guacamole_properties() {
    local stage="/opt/tbpam-config/guacamole.properties"
    local target="/etc/guacamole/guacamole.properties"

    if [ -d "$stage" ]; then
        error_exit "$stage is a DIRECTORY, not a file. The host-side file is missing, so Docker auto-created a directory at the mount path. On the host, inside the deploy dir: rmdir 'Infra/tbpam-core/guacamole.properties' (only succeeds if empty), then recreate it as a regular file and redeploy."
    fi

    if [ -f "$stage" ]; then
        cp -f "$stage" "$target"
        chmod 600 "$target" 2>/dev/null || true
        ok "guacamole.properties loaded from $stage → $target"
    elif [ -f "$target" ]; then
        info "No staging guacamole.properties; using image-baked $target"
    else
        warn "No guacamole.properties in staging or image; will generate default"
    fi
}

# Update ONLY database settings in guacamole.properties
update_guacamole_config() {
    info "Updating database settings in Guacamole configuration..."
    local config_file="/etc/guacamole/guacamole.properties"

    # Check if config file exists
    if [ ! -f "$config_file" ]; then
        warn "Guacamole configuration file not found: $config_file"
        info "Creating default guacamole.properties..."
        cat > "$config_file" << 'EOF'
guacd-hostname: localhost
guacd-port: 4822
extension-priority: postgresql
postgresql-hostname: localhost
postgresql-port: 5432
postgresql-database: tbpam
postgresql-username: tbpam
postgresql-password: Admin@123
EOF
        ok "Created default guacamole.properties"
    else
        # Backup the current config
        cp "$config_file" "${config_file}.bak.$(date +%s)"

        # ONLY update PostgreSQL settings (preserve everything else)
        sed -i "s/^postgresql-hostname:.*/postgresql-hostname: $DB_HOST/" "$config_file"
        sed -i "s/^postgresql-port:.*/postgresql-port: $DB_PORT/" "$config_file"
        sed -i "s/^postgresql-database:.*/postgresql-database: $DB_NAME/" "$config_file"
        sed -i "s/^postgresql-username:.*/postgresql-username: $DB_USER/" "$config_file"
        sed -i "s/^postgresql-password:.*/postgresql-password: $DB_PASSWORD/" "$config_file"

        # Vault broker must reach the Node backend (not localhost inside core when backend is elsewhere).
        local broker_base="${TBPAM_BACKEND_BASE_URL:-${TBPAM_VAULT_BROKER_BASE_URL:-}}"
        broker_base="${broker_base%/}"
        if [ -n "$broker_base" ]; then
            sed -i "s|^vault-broker-url:.*|vault-broker-url: ${broker_base}/linux-creds|" "$config_file"
            sed -i "s|^vault-broker-rotate-url:.*|vault-broker-rotate-url: ${broker_base}|" "$config_file"
            sed -i "s|^vault-broker-break-glass-url:.*|vault-broker-break-glass-url: ${broker_base}/break-glass|" "$config_file"
            ok "Vault broker URLs → ${broker_base}"
        fi

        # If extension-priority exists, update it, otherwise add it
        #if grep -q "^extension-priority:" "$config_file"; then
            #sed -i "s/^extension-priority:.*/extension-priority: postgresql/" "$config_file"
        #else
            #echo "extension-priority: postgresql" >> "$config_file"
        #fi

        #ok "Database settings updated in guacamole.properties"
    fi

    # Show what was updated (hide password)
    info "Current database configuration:"
    grep -E "^postgresql-hostname|^postgresql-port|^postgresql-database|^postgresql-username" "$config_file" | grep -v password || echo "No database settings found"
}

# Initialize database
init_database() {
    if [ "${INIT_DATABASE:-false}" != "true" ]; then
        info "Skipping database initialization"
        return 0
    fi

    info "Initializing database schema..."

    TABLE_EXISTS=$(PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -tAc "SELECT 1 FROM information_schema.tables WHERE table_name='guacamole_user'" 2>/dev/null || echo "")

    if [ "$TABLE_EXISTS" != "1" ]; then
        info "Importing tb-PAM Core schema..."

        if [ -f "/opt/schema/tbpam_schema_clean.sql" ]; then
            PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -f "/opt/schema/tbpam_schema_clean.sql" || error_exit "Schema import failed"
            ok "Schema imported from tbpam_schema_clean.sql"
        else
            warn "No schema files found in /opt/schema/"
        fi
    else
        ok "Schema already exists"
    fi
}


# Trust vault-broker HTTPS certificate (self-signed / internal CA)
setup_vault_broker_ssl() {
    local cert_file="/etc/guacamole/vault-broker.crt"
    local truststore="/etc/guacamole/vault-broker-truststore.jks"
    local keytool="${JAVA_HOME:-/opt/java/openjdk}/bin/keytool"

    if [ ! -f "$cert_file" ]; then
        info "No vault-broker.crt found, skipping broker SSL trust setup"
        return 0
    fi

    info "Configuring Java trust for vault-broker HTTPS..."
    if [ ! -f "$truststore" ]; then
        "$keytool" -genkeypair -alias bootstrap -keyalg RSA -keystore "$truststore" \
            -storepass changeit -keypass changeit -dname "CN=bootstrap" -validity 1 >/dev/null 2>&1 || true
        "$keytool" -delete -alias bootstrap -keystore "$truststore" -storepass changeit >/dev/null 2>&1 || true
    fi

    "$keytool" -importcert -noprompt -alias vault-broker-localhost \
        -file "$cert_file" -keystore "$truststore" -storepass changeit >/dev/null 2>&1 || true

    export CATALINA_OPTS="${CATALINA_OPTS} -Djavax.net.ssl.trustStore=${truststore} -Djavax.net.ssl.trustStorePassword=changeit"
    ok "Vault-broker truststore configured at ${truststore}"
}

# Start guacd
start_guacd() {
    info "Starting guacd..."
    export LD_LIBRARY_PATH=/usr/local/lib:/usr/lib/x86_64-linux-gnu:$LD_LIBRARY_PATH

    if [ -f "/usr/local/sbin/guacd" ]; then
        GUACD_BIN="/usr/local/sbin/guacd"
    else
        error_exit "guacd binary not found"
    fi

    $GUACD_BIN -f -b 0.0.0.0 -p $GUACD_PORT &
    GUACD_PID=$!
    sleep 3
    wait_for_port $GUACD_PORT 30
    ok "guacd started with PID $GUACD_PID"
}

# Start Tomcat
start_tomcat() {
    info "Starting Tomcat from: $TOMCAT_HOME"

    if [ ! -f "$TOMCAT_HOME/bin/catalina.sh" ]; then
        error_exit "catalina.sh not found in: $TOMCAT_HOME/bin"
    fi

    export JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-17-openjdk-amd64}"
    export CATALINA_HOME="$TOMCAT_HOME"
    export CATALINA_PID="$TOMCAT_HOME/temp/tomcat.pid"
    export GUACAMOLE_HOME=/etc/guacamole
    export CATALINA_OPTS="${CATALINA_OPTS} --add-opens java.base/java.net=ALL-UNNAMED --add-opens java.base/sun.net.www.protocol.https=ALL-UNNAMED"

    if [ ! -f "$TOMCAT_HOME/webapps/tbPAM.war" ]; then
        warn "tbPAM.war not found in webapps directory"
    else
        ok "tbPAM.war found in webapps directory"
    fi

    info "Starting Tomcat..."
    $TOMCAT_HOME/bin/catalina.sh run &
    TOMCAT_PID=$!

    sleep 10
    wait_for_port $HTTP_PORT 60
    wait_for_port $HTTPS_PORT 60
    ok "Tomcat started with PID $TOMCAT_PID"
}

# Health check
health_check() {
    info "Running health checks..."

    if PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "SELECT 1" > /dev/null 2>&1; then
        ok "PostgreSQL is accessible"
    else
        warn "PostgreSQL health check failed"
    fi

    if kill -0 $GUACD_PID 2>/dev/null; then
        ok "guacd is running (PID: $GUACD_PID)"
    else
        warn "guacd is not running"
    fi

    if kill -0 $TOMCAT_PID 2>/dev/null; then
        ok "Tomcat is running (PID: $TOMCAT_PID)"
    else
        warn "Tomcat is not running"
    fi

    # Check HTTPS
    if curl -k -s -o /dev/null -w "%{http_code}" "https://localhost:$HTTPS_PORT/tbPAM" 2>/dev/null | grep -q "200\|302"; then
        ok "tbPAM application is accessible via HTTPS"
    elif curl -s -o /dev/null -w "%{http_code}" "http://localhost:$HTTP_PORT/tbPAM" | grep -q "200\|302"; then
        ok "tbPAM application is accessible via HTTP"
    else
        warn "tbPAM application may not be accessible"
    fi
}

# Show summary
show_summary() {
    echo
    echo "================================================"
    echo "        tbPAM Container Ready"
    echo "================================================"
    echo
    echo "Application URLs:"
    echo "  HTTP:  http://$(hostname -I 2>/dev/null | awk '{print $1}' || echo 'localhost'):$HTTP_PORT/tbPAM"
    if [ -f "/usr/local/tomcat/ssl/tbpam-keystore.p12" ]; then
        echo "  HTTPS: https://$(hostname -I 2>/dev/null | awk '{print $1}' || echo 'localhost'):$HTTPS_PORT/tbPAM"
    fi
    echo
    echo "Default tb-PAM Core Admin :"
    echo "  Username: guacadmin"
    echo "  Password: guacadmin"
    echo
    echo "Container logs: $LOG_FILE"
    echo
    echo "================================================"
}

# Main execution
main() {
    setup_jdbc_driver

    # Wait for database
    info "Waiting for PostgreSQL at $DB_HOST:$DB_PORT..."
    local retries=30
    while [ $retries -gt 0 ]; do
        if PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "SELECT 1" > /dev/null 2>&1; then
            ok "PostgreSQL is ready"
            break
        fi
        sleep 2
        retries=$((retries - 1))
    done
    if [ $retries -eq 0 ]; then
        error_exit "Could not connect to PostgreSQL"
    fi

    load_guacamole_properties          # ← NEW: stage → /etc/guacamole/ before sed
    update_guacamole_config
    setup_vault_broker_ssl
    init_database

    info "Ensuring scan-hold directory exists at ${SCAN_HOLD_DIR}"
    mkdir -p "${SCAN_HOLD_DIR}"
    chmod 700 "${SCAN_HOLD_DIR}" 2>/dev/null || true

    start_guacd
    start_tomcat

    sleep 5
    health_check
    show_summary

    wait $GUACD_PID $TOMCAT_PID
}

trap 'echo "Shutting down..."; kill $GUACD_PID $TOMCAT_PID 2>/dev/null' SIGINT SIGTERM

main
