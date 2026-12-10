#!/usr/bin/env bash

set -euo pipefail

CURRENT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DOCKER_COMPOSE_FILE="$CURRENT_DIR/docker-compose.yaml"
IMAGE_DIR="$CURRENT_DIR/images"
DOCKER_DEP_DIR_24="$CURRENT_DIR/docker-offline-dep-24"
INSTALL_MARKER="$CURRENT_DIR/.tbpam_installed"

log() { echo "[tbpam-setup] $*"; }
die() { echo "[tbpam-setup][ERROR] $*" >&2; exit 1; }

check_root_user() { [[ "$EUID" -eq 0 ]] || die "Run as root."; }

ask_yes_no() {
    local prompt="$1" answer
    while true; do
        read -r -p "$prompt (y/n): " answer
        case "${answer,,}" in y|yes) return 0;; n|no) return 1;; *) echo "Please enter y or n." >&2;; esac
    done
}

read_valid_ip() {
    local prompt="$1" value
    while true; do
        read -r -p "$prompt: " value
        if [[ "$value" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then echo "$value"; return; fi
        echo "Invalid IP address. Please try again." >&2
    done
}

read_valid_hostname() {
    local prompt="$1" default_value="${2:-}" value
    while true; do
        if [[ -n "$default_value" ]]; then
            read -r -p "$prompt [$default_value]: " value
            value="${value:-$default_value}"
        else
            read -r -p "$prompt: " value
        fi
        if [[ "$value" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
            echo "Please enter hostname, not IP address." >&2
            continue
        fi
        if [[ "$value" =~ ^[a-zA-Z0-9.-]+$ ]] && [[ ${#value} -le 253 ]]; then
            echo "$value"
            return
        fi
        echo "Invalid hostname format. Please try again." >&2
    done
}

read_valid_port() {
    local prompt="$1" default_value="${2:-5432}" value port_num
    while true; do
        read -r -p "$prompt [$default_value]: " value
        value="${value:-$default_value}"

        if [[ "$value" =~ ^[0-9]+$ ]]; then
            port_num=$((10#$value))
            if (( port_num >= 1 && port_num <= 65535 )); then
                echo "$port_num"
                return
            fi
        fi

        echo "Invalid port. Enter a number between 1 and 65535." >&2
    done
}

read_secret() {
    local prompt="$1" value
    while true; do
        read -r -s -p "$prompt: " value; echo >&2
        if [[ -n "${value// }" ]]; then echo "$value"; return; fi
        echo "Password cannot be empty. Please try again." >&2
    done
}

read_non_empty() {
    local prompt="$1" value
    while true; do
        read -r -p "$prompt: " value
        if [[ -n "${value// }" ]]; then echo "$value"; return; fi
        echo "Value cannot be empty. Please try again." >&2
    done
}

read_optional() {
    local prompt="$1" default="$2" value
    read -r -p "$prompt [$default]: " value
    echo "${value:-$default}"
}

upsert_host_entry() {
    local ip="$1" host="$2" tmp_file
    tmp_file="$(mktemp)"
    awk -v h="$host" '$2 == h {next} {print}' /etc/hosts > "$tmp_file"
    printf "%s %s\n" "$ip" "$host" >> "$tmp_file"
    cat "$tmp_file" > /etc/hosts
    rm -f "$tmp_file"
}

escape_sed_replacement() {
    printf '%s' "$1" | sed -e 's/[\/&]/\\&/g'
}

# Get version from images directory
get_version() {
    local version="2.1.0"
    if [[ -d "$IMAGE_DIR" ]]; then
        cd "$IMAGE_DIR" 2>/dev/null
        for f in *.tar.gz *.tar; do
            if [[ -f "$f" ]]; then
                if [[ "$f" =~ ([0-9]+\.[0-9]+\.[0-9]+) ]]; then
                    version="${BASH_REMATCH[1]}"
                    break
                fi
            fi
        done
        cd "$CURRENT_DIR" 2>/dev/null
    fi
    echo "$version"
}

install_docker_if_needed() {
    if ask_yes_no "Do you want to install Docker from offline packages"; then
        log "Installing Docker from offline packages..."
        if command -v docker &> /dev/null; then
            log "Docker already installed"
            return 0
        fi
        . /etc/os-release
        case "$VERSION_ID" in
            "24.04"|"22.04")
                if [[ -d "$DOCKER_DEP_DIR_24" ]]; then
                    cd "$DOCKER_DEP_DIR_24"
                    find . -name "*.deb" -type f | while read -r deb; do
                        dpkg -i "$deb" 2>/dev/null || true
                    done
                    dpkg --configure -a
                    apt-get -f -y --no-download install || true
                    dpkg --configure -a
                    systemctl daemon-reload
                    systemctl enable docker
                    systemctl start docker
                    sleep 3
                    cd "$CURRENT_DIR"
                else
                    die "Docker packages directory not found"
                fi
                ;;
            *) die "Unsupported Ubuntu version: $VERSION_ID" ;;
        esac
        if command -v docker &> /dev/null && docker ps &> /dev/null; then
            log "Docker installed and running: $(docker --version)"
        else
            log "Docker installed but not running. Starting..."
            systemctl start docker
            sleep 2
        fi
    else
        log "Skipping Docker installation"
    fi
}

load_images() {
    if ! ask_yes_no "Do you want to load Docker images"; then
        log "Skipping image loading"
        return 0
    fi
    log "Loading Docker images..."
    [[ -d "$IMAGE_DIR" ]] || die "Image directory not found"
    cd "$IMAGE_DIR"

    local image_file=""

    for f in *.tar; do
        if [[ -f "$f" ]]; then
            image_file="$f"
            log "Found image file: $image_file"
            break
        fi
    done

    if [[ -z "$image_file" ]]; then
        for f in *.tar.gz; do
            if [[ -f "$f" ]]; then
                log "Found compressed image file: $f"
                local tar_file="${f%.gz}"
                if [[ ! -f "$tar_file" ]]; then
                    log "Extracting $f..."
                    gunzip -f "$f" || die "Failed to extract $f"
                fi
                image_file="$tar_file"
                break
            fi
        done
    fi

    if [[ -n "$image_file" && -f "$image_file" ]]; then
        log "Processing image file: $image_file"

        local first_file=$(tar -tf "$image_file" 2>/dev/null | head -1)
        if [[ -n "$first_file" && "$first_file" == *.tar ]]; then
            log "Detected nested tar archive. Extracting..."
            local temp_dir=$(mktemp -d)
            log "Extracting to $temp_dir..."
            tar -xf "$image_file" -C "$temp_dir" 2>/dev/null || {
                log "Failed to extract tar file"
                rm -rf "$temp_dir"
                die "Unable to extract archive"
            }

            local inner_tar=""
            for f in "$temp_dir"/*.tar; do
                if [[ -f "$f" ]]; then
                    inner_tar="$f"
                    log "Found inner tar: $(basename "$inner_tar")"
                    break
                fi
            done

            if [[ -n "$inner_tar" && -f "$inner_tar" ]]; then
                log "Loading images from inner tar: $inner_tar"
                docker load -i "$inner_tar" || die "Failed to load images"
                log "Images loaded successfully"
            else
                log "Loading all tar files found in temp directory..."
                local loaded=false
                for f in "$temp_dir"/*.tar; do
                    if [[ -f "$f" ]]; then
                        log "Loading: $(basename "$f")"
                        if docker load -i "$f" 2>/dev/null; then
                            loaded=true
                        fi
                    fi
                done

                if [[ "$loaded" == "false" ]]; then
                    die "No valid Docker image found in extracted archive"
                fi
                log "Images loaded successfully"
            fi

            rm -rf "$temp_dir"
        else
            log "Loading Docker images directly..."
            if docker load -i "$image_file"; then
                log "Images loaded successfully"
            else
                die "Failed to load images"
            fi
        fi

        echo ""
        log "Loaded Docker images:"
        docker images | grep -E "tb-pam|tbpam" || echo "No tb-pam/tbpam images found"

    else
        die "No image tar file found in $IMAGE_DIR"
    fi

    cd "$CURRENT_DIR"
}

# Clean Vault data for fresh installation
clean_vault_data() {
    log "Cleaning Vault data for fresh installation..."

    if docker ps --format '{{.Names}}' | grep -q "tbpam-vault"; then
        log "Stopping Vault container..."
        docker stop tbpam-vault 2>/dev/null || true
    fi

    if docker ps -a --format '{{.Names}}' | grep -q "tbpam-vault"; then
        log "Removing Vault container..."
        docker rm tbpam-vault 2>/dev/null || true
    fi

    local vault_data_dir="$CURRENT_DIR/Infra/tbpam-vault/data"
    if [[ -d "$vault_data_dir" ]]; then
        log "Removing Vault data directory contents..."
        rm -rf "$vault_data_dir/raft"/*
        rm -f "$vault_data_dir/vault.db"
        rm -f "$vault_data_dir/.lock"
        rm -f "$vault_data_dir/vault-init.json"
        log "Vault data cleaned successfully"
    else
        log "Vault data directory not found at: $vault_data_dir"
        log "Creating Vault data directory..."
        mkdir -p "$vault_data_dir/raft"
        chmod 755 "$vault_data_dir"
    fi

    if docker volume ls --format '{{.Name}}' | grep -q "tbpam-vault-data"; then
        log "Removing Vault docker volume..."
        docker volume rm tbpam-vault-data 2>/dev/null || true
    fi

    # Remove local files
    rm -f "$CURRENT_DIR/vault-init.json"
    rm -f "$CURRENT_DIR/vault-credentials.txt"

    log "Vault cleanup completed"
}

# Check if Vault exists and ask user what to do
check_vault_and_ask() {
    log "Checking for existing Vault data..."

    VAULT_INITIALIZED=$(curl -s http://127.0.0.1:8200/v1/sys/health 2>/dev/null | jq -r '.initialized' 2>/dev/null || echo "false")

    if [[ "$VAULT_INITIALIZED" == "true" ]]; then
        echo ""
        echo "⚠️  WARNING: Existing Vault data detected!"
        echo "=========================================="
        echo "Vault is already initialized on this system."
        echo "This might cause issues with a fresh installation."
        echo ""
        echo "What would you like to do?"
        echo "  1) Clean Vault data and proceed with fresh installation"
        echo "  2) Skip Vault cleanup and continue with existing Vault"
        echo "  3) Exit and manually handle Vault"
        echo "=========================================="

        while true; do
            read -r -p "Choose option (1/2/3): " choice
            case "$choice" in
                1)
                    log "User chose to clean Vault data"
                    if ask_yes_no "Are you sure you want to delete all Vault data? This cannot be undone"; then
                        clean_vault_data
                        log "Vault data cleaned. Proceeding with fresh installation..."
                        return 0
                    else
                        log "Vault cleanup cancelled. Exiting..."
                        exit 0
                    fi
                    ;;
                2)
                    log "User chose to skip Vault cleanup"
                    return 1
                    ;;
                3)
                    log "User chose to exit. Please handle Vault manually and run the script again."
                    exit 0
                    ;;
                *)
                    echo "Invalid option. Please choose 1, 2, or 3."
                    ;;
            esac
        done
    else
        log "No existing Vault data found. Proceeding with fresh installation..."
        return 0
    fi
}

collect_hostnames() {
    echo ""
    echo "======================================"
    echo " TBPAM HOSTNAME CONFIGURATION"
    echo "======================================"
    echo ""

    DEFAULT_TBPAM_HOSTNAME="tbpam.tech-bridge.biz"
    DEFAULT_TBPAM_CORE_HOSTNAME="tbpam-core.tech-bridge.biz"
    DEFAULT_TBPAM_VAULT_HOSTNAME="tbpam-vault.tech-bridge.biz"
    DEFAULT_NOTIFICATION_HOSTNAME="notification-eng.tech-bridge.biz"
    DEFAULT_CYBERSIO_HOSTNAME="cybersio.tech-bridge.biz"

    TBPAM_HOSTNAME=$(read_valid_hostname "Enter hostname for TBPAM" "$DEFAULT_TBPAM_HOSTNAME")
    TBPAM_CORE_HOSTNAME=$(read_valid_hostname "Enter hostname for TBPAM-CORE" "$DEFAULT_TBPAM_CORE_HOSTNAME")
    TBPAM_VAULT_HOSTNAME=$(read_valid_hostname "Enter hostname for TBPAM-VAULT" "$DEFAULT_TBPAM_VAULT_HOSTNAME")
    NOTIFICATION_HOSTNAME=$(read_valid_hostname "Enter hostname for Notification Engine" "$DEFAULT_NOTIFICATION_HOSTNAME")
    CYBERSIO_HOSTNAME=$(read_valid_hostname "Enter hostname for CyberSIO" "$DEFAULT_CYBERSIO_HOSTNAME")

    echo ""
    TBPAM_IP=$(read_valid_ip "Enter IP for ${TBPAM_HOSTNAME}")
    TBPAM_CORE_IP=$(read_valid_ip "Enter IP for ${TBPAM_CORE_HOSTNAME}")
    TBPAM_VAULT_IP=$(read_valid_ip "Enter IP for ${TBPAM_VAULT_HOSTNAME}")
    NOTIFICATION_IP=$(read_valid_ip "Enter IP for ${NOTIFICATION_HOSTNAME}")
    CYBERSIO_IP=$(read_valid_ip "Enter IP for ${CYBERSIO_HOSTNAME}")

    if ask_yes_no "Do you want to update /etc/hosts"; then
        upsert_host_entry "$TBPAM_IP" "$TBPAM_HOSTNAME"
        upsert_host_entry "$TBPAM_CORE_IP" "$TBPAM_CORE_HOSTNAME"
        upsert_host_entry "$TBPAM_VAULT_IP" "$TBPAM_VAULT_HOSTNAME"
        upsert_host_entry "$NOTIFICATION_IP" "$NOTIFICATION_HOSTNAME"
        upsert_host_entry "$CYBERSIO_IP" "$CYBERSIO_HOSTNAME"
        log "/etc/hosts updated"
    fi
}

collect_core_inputs() {
    echo ""
    echo "======================================"
    echo " TBPAM CORE CONFIGURATION"
    echo "======================================"
    echo ""
    TBPAM_CORE_USERNAME="guacadmin"
    TBPAM_CORE_PASSWORD="guacadmin"

    PGPORT=$(read_valid_port "Enter TBPAM PostgreSQL port" "5432")

    log "Using default TBPAM Core credentials: guacadmin:guacadmin"
    log "TBPAM PostgreSQL port set to: $PGPORT"
}

collect_cybersio_db_config() {
    echo ""
    echo "======================================"
    echo " CYBERSIO API GATEWAY DATABASE CONFIGURATION"
    echo "======================================"
    echo ""

    CYBERSIO_API_GATEWAY_PGHOST=$(read_valid_ip "Enter Cybersio API Gateway PostgreSQL host IP")
    CYBERSIO_API_GATEWAY_PGUSER=$(read_non_empty "Enter Cybersio API Gateway PostgreSQL username")
    CYBERSIO_API_GATEWAY_PGPASSWORD=$(read_secret "Enter Cybersio API Gateway PostgreSQL password")
    CYBERSIO_API_GATEWAY_PGDATABASE=$(read_non_empty "Enter Cybersio API Gateway PostgreSQL database name")
    CYBERSIO_API_GATEWAY_PGPORT=$(read_optional "Enter Cybersio API Gateway PostgreSQL port" "5432")

    echo ""
    log "Cybersio API Gateway Database configuration collected"
}

collect_core_urls() {
    echo ""
    echo "======================================"
    echo " TBPAM CORE URLS CONFIGURATION"
    echo "======================================"
    echo ""
    echo "IMPORTANT: TBPAM Core URLs format"
    echo "----------------------------------------"
    echo "1. For SINGLE Core instance:"
    echo "   Format: https://<core-ip>:<port>/tbPAM"
    echo "   Example: https://192.168.0.236:4003/tbPAM"
    echo ""
    echo "2. For MULTIPLE Core instances (HA/Clustering):"
    echo "   Format: url1,url2,url3 (comma-separated, no spaces)"
    echo "   Example: https://192.168.0.236:4003/tbPAM,https://192.168.0.237:4003/tbPAM"
    echo ""
    echo "   Note: Different protocols (http/https) and ports are supported"
    echo "         for different core instances."
    echo "----------------------------------------"
    echo ""

    local default_core_urls="https://192.168.0.236:4003/tbPAM"

    while true; do
        echo "Enter TBPAM Core URLs (comma-separated, no spaces):"
        read -r -p " [$default_core_urls]: " TBPAM_CORE_URLS
        TBPAM_CORE_URLS="${TBPAM_CORE_URLS:-$default_core_urls}"

        TBPAM_CORE_URLS=$(echo "$TBPAM_CORE_URLS" | tr -d ' ')

        if [[ -n "${TBPAM_CORE_URLS// }" ]]; then
            local valid=true
            IFS=',' read -ra urls <<< "$TBPAM_CORE_URLS"
            if [[ ${#urls[@]} -eq 0 ]]; then
                echo "Error: At least one URL is required." >&2
                valid=false
            else
                for url in "${urls[@]}"; do
                    if [[ ! "$url" =~ ^https?:// ]]; then
                        echo "Error: '$url' is not a valid URL (must start with http:// or https://)" >&2
                        valid=false
                        break
                    fi
                done
            fi

            if [[ "$valid" == true ]]; then
                echo ""
                log "TBPAM Core URLs configured with ${#urls[@]} core instance(s):"
                for i in "${!urls[@]}"; do
                    echo "  Core $((i+1)): ${urls[$i]}"
                done
                break
            else
                echo "Please re-enter the URLs correctly." >&2
                echo ""
            fi
        else
            echo "Value cannot be empty. Please try again." >&2
        fi
    done
}

replace_compose_values() {
    log "Updating docker-compose.yaml with provided values..."
    local backup_file="${DOCKER_COMPOSE_FILE}.old.$(date +%Y%m%d%H%M%S)"
    cp "$DOCKER_COMPOSE_FILE" "$backup_file"
    log "Backup created: $backup_file"

    PGHOST="localhost"
    PGPORT="${PGPORT:-5432}"
    PGUSER="tbpam"
    PGPASSWORD="Admin@123"
    PGDATABASE="tbpam"

    ESCAPED_TBPAM_HOSTNAME=$(escape_sed_replacement "${TBPAM_HOSTNAME:-tbpam.tech-bridge.biz}")
    ESCAPED_TBPAM_IP=$(escape_sed_replacement "${TBPAM_IP:-192.168.0.205}")
    ESCAPED_TBPAM_CORE_HOSTNAME=$(escape_sed_replacement "${TBPAM_CORE_HOSTNAME:-tbpam-core.tech-bridge.biz}")
    ESCAPED_TBPAM_CORE_IP=$(escape_sed_replacement "${TBPAM_CORE_IP:-192.168.0.16}")
    ESCAPED_TBPAM_VAULT_HOSTNAME=$(escape_sed_replacement "${TBPAM_VAULT_HOSTNAME:-tbpam-vault.tech-bridge.biz}")
    ESCAPED_TBPAM_VAULT_IP=$(escape_sed_replacement "${TBPAM_VAULT_IP:-192.168.0.225}")
    ESCAPED_NOTIFICATION_HOSTNAME=$(escape_sed_replacement "${NOTIFICATION_HOSTNAME:-notification-eng.tech-bridge.biz}")
    ESCAPED_NOTIFICATION_IP=$(escape_sed_replacement "${NOTIFICATION_IP:-192.168.1.23}")
    ESCAPED_CYBERSIO_HOSTNAME=$(escape_sed_replacement "${CYBERSIO_HOSTNAME:-cybersio.tech-bridge.biz}")
    ESCAPED_CYBERSIO_IP=$(escape_sed_replacement "${CYBERSIO_IP:-192.169.9.1}")
    ESCAPED_PGHOST=$(escape_sed_replacement "${PGHOST:-localhost}")
    ESCAPED_PGPASSWORD=$(escape_sed_replacement "${PGPASSWORD:-Admin@123}")
    ESCAPED_TBPAM_CORE_USERNAME=$(escape_sed_replacement "${TBPAM_CORE_USERNAME:-guacadmin}")
    ESCAPED_TBPAM_CORE_PASSWORD=$(escape_sed_replacement "${TBPAM_CORE_PASSWORD:-guacadmin}")

    ESCAPED_CYBERSIO_API_GATEWAY_PGHOST=$(escape_sed_replacement "${CYBERSIO_API_GATEWAY_PGHOST:-192.168.0.19}")
    ESCAPED_CYBERSIO_API_GATEWAY_PGUSER=$(escape_sed_replacement "${CYBERSIO_API_GATEWAY_PGUSER:-admin}")
    ESCAPED_CYBERSIO_API_GATEWAY_PGPASSWORD=$(escape_sed_replacement "${CYBERSIO_API_GATEWAY_PGPASSWORD:-1234}")
    ESCAPED_CYBERSIO_API_GATEWAY_PGDATABASE=$(escape_sed_replacement "${CYBERSIO_API_GATEWAY_PGDATABASE:-auth-totp}")
    ESCAPED_CYBERSIO_API_GATEWAY_PGPORT=$(escape_sed_replacement "${CYBERSIO_API_GATEWAY_PGPORT:-5432}")
    ESCAPED_TBPAM_CORE_URLS=$(escape_sed_replacement "${TBPAM_CORE_URLS:-https://192.168.0.236:4003/tbPAM}")

    LDAP_DOMAIN=$(echo "${TBPAM_HOSTNAME:-tbpam.tech-bridge.biz}" | cut -d. -f2-)
    ESCAPED_LDAP_DOMAIN=$(escape_sed_replacement "$LDAP_DOMAIN")

    sed -i "/^  tb-pam-ui:/,/^  tbpam-backend:/ s|^      HOST_IP:.*|      HOST_IP: ${ESCAPED_TBPAM_HOSTNAME}|g" "$DOCKER_COMPOSE_FILE"

    sed -i "/^  tbpam-backend:/,\$ s|^      HOST:.*|      HOST: ${ESCAPED_TBPAM_HOSTNAME}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      HOST_IP:.*|      HOST_IP: ${ESCAPED_TBPAM_IP}|g" "$DOCKER_COMPOSE_FILE"

    sed -i "/^  tbpam-backend:/,\$ s|^      PGHOST:.*|      PGHOST: ${ESCAPED_PGHOST}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      PGPORT:.*|      PGPORT: ${PGPORT:-5432}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      PGUSER:.*|      PGUSER: ${PGUSER:-tbpam}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      PGPASSWORD:.*|      PGPASSWORD: ${ESCAPED_PGPASSWORD}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      PGDATABASE:.*|      PGDATABASE: ${PGDATABASE:-tbpam}|g" "$DOCKER_COMPOSE_FILE"

    sed -i "/^  tbpam-backend:/,\$ s|^      TBPAM_CORE_HOST:.*|      TBPAM_CORE_HOST: ${ESCAPED_TBPAM_CORE_HOSTNAME}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      TBPAM_CORE_IP:.*|      TBPAM_CORE_IP: ${ESCAPED_TBPAM_CORE_IP}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      TBPAM_CORE_USERNAME:.*|      TBPAM_CORE_USERNAME: ${ESCAPED_TBPAM_CORE_USERNAME}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      TBPAM_CORE_PASSWORD:.*|      TBPAM_CORE_PASSWORD: ${ESCAPED_TBPAM_CORE_PASSWORD}|g" "$DOCKER_COMPOSE_FILE"

    # Update Vault IPs in docker-compose
    sed -i "/^  tbpam-backend:/,\$ s|^      TBPAM_VAULT_BASE_URL:.*|      TBPAM_VAULT_BASE_URL: http://${ESCAPED_TBPAM_VAULT_HOSTNAME}:8200|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      TBPAM_VAULT_IP:.*|      TBPAM_VAULT_IP: ${ESCAPED_TBPAM_VAULT_IP}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      VAULT_VM_HOST:.*|      VAULT_VM_HOST: ${ESCAPED_TBPAM_VAULT_IP}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      VAULT_ADDR:.*|      VAULT_ADDR: http://${ESCAPED_TBPAM_VAULT_IP}:8200|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      HASHICORP_VAULT_BASE_URL:.*|      HASHICORP_VAULT_BASE_URL: http://${ESCAPED_TBPAM_VAULT_HOSTNAME}:8200/v1/|g" "$DOCKER_COMPOSE_FILE"

    sed -i "/^  tbpam-backend:/,\$ s|^      NOTIFICATION_ENGINE_URL:.*|      NOTIFICATION_ENGINE_URL: https://${ESCAPED_NOTIFICATION_HOSTNAME}:9443|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      NOTIFICATION_ENGINE_IP:.*|      NOTIFICATION_ENGINE_IP: ${ESCAPED_NOTIFICATION_IP}|g" "$DOCKER_COMPOSE_FILE"

    sed -i "/^  tbpam-backend:/,\$ s|^      CYBERSIO_API_URL:.*|      CYBERSIO_API_URL: https://${ESCAPED_CYBERSIO_HOSTNAME}:9007|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      CYBERSIO_IP:.*|      CYBERSIO_IP: ${ESCAPED_CYBERSIO_IP}|g" "$DOCKER_COMPOSE_FILE"

    sed -i "/^  tbpam-backend:/,\$ s|^      CYBERSIO_API_GATEWAY_PGHOST:.*|      CYBERSIO_API_GATEWAY_PGHOST: ${ESCAPED_CYBERSIO_API_GATEWAY_PGHOST}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      CYBERSIO_API_GATEWAY_PGUSER:.*|      CYBERSIO_API_GATEWAY_PGUSER: ${ESCAPED_CYBERSIO_API_GATEWAY_PGUSER}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      CYBERSIO_API_GATEWAY_PGPASSWORD:.*|      CYBERSIO_API_GATEWAY_PGPASSWORD: ${ESCAPED_CYBERSIO_API_GATEWAY_PGPASSWORD}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      CYBERSIO_API_GATEWAY_PGDATABASE:.*|      CYBERSIO_API_GATEWAY_PGDATABASE: ${ESCAPED_CYBERSIO_API_GATEWAY_PGDATABASE}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,\$ s|^      CYBERSIO_API_GATEWAY_PGPORT:.*|      CYBERSIO_API_GATEWAY_PGPORT: ${ESCAPED_CYBERSIO_API_GATEWAY_PGPORT}|g" "$DOCKER_COMPOSE_FILE"

    sed -i "/^  tbpam-backend:/,\$ s|^      TBPAM_CORE_URLS:.*|      TBPAM_CORE_URLS: ${ESCAPED_TBPAM_CORE_URLS}|g" "$DOCKER_COMPOSE_FILE"

    sed -i "/^  tbpam-backend:/,\$ s|^      LDAP_DOMAIN:.*|      LDAP_DOMAIN: ${ESCAPED_LDAP_DOMAIN}|g" "$DOCKER_COMPOSE_FILE"

    sed -i "/^  tbpam-core:/,/^  tbpam-vault:/ s|^      INIT_DATABASE:.*|      INIT_DATABASE: \"false\"|g" "$DOCKER_COMPOSE_FILE"

    log "docker-compose.yaml updated successfully"
    echo ""
    echo "======================================"
    echo " UPDATED CONFIGURATION VALUES"
    echo "======================================"
    echo "      - HOST_IP (UI) = $TBPAM_HOSTNAME"
    echo "      - HOST (Backend) = $TBPAM_HOSTNAME"
    echo "      - HOST_IP (Backend) = $TBPAM_IP"
    echo "      - PGHOST = $PGHOST (localhost)"
    echo "      - PGPORT = ${PGPORT:-5432}"
    echo "      - PGUSER = $PGUSER"
    echo "      - PGPASSWORD = $PGPASSWORD"
    echo "      - PGDATABASE = $PGDATABASE"
    echo "      - TBPAM_CORE_HOST = $TBPAM_CORE_HOSTNAME"
    echo "      - TBPAM_CORE_IP = $TBPAM_CORE_IP"
    echo "      - TBPAM_CORE_USERNAME = $TBPAM_CORE_USERNAME"
    echo "      - TBPAM_CORE_PASSWORD = $TBPAM_CORE_PASSWORD"
    echo "      - TBPAM_VAULT_BASE_URL = http://$TBPAM_VAULT_HOSTNAME:8200"
    echo "      - TBPAM_VAULT_IP = $TBPAM_VAULT_IP"
    echo "      - NOTIFICATION_ENGINE_URL = https://$NOTIFICATION_HOSTNAME:9443"
    echo "      - NOTIFICATION_ENGINE_IP = $NOTIFICATION_IP"
    echo "      - CYBERSIO_API_URL = https://$CYBERSIO_HOSTNAME:9007"
    echo "      - CYBERSIO_IP = $CYBERSIO_IP"
    echo "      - CYBERSIO_API_GATEWAY_PGHOST = $CYBERSIO_API_GATEWAY_PGHOST"
    echo "      - CYBERSIO_API_GATEWAY_PGUSER = $CYBERSIO_API_GATEWAY_PGUSER"
    echo "      - CYBERSIO_API_GATEWAY_PGPASSWORD = $CYBERSIO_API_GATEWAY_PGPASSWORD"
    echo "      - CYBERSIO_API_GATEWAY_PGDATABASE = $CYBERSIO_API_GATEWAY_PGDATABASE"
    echo "      - CYBERSIO_API_GATEWAY_PGPORT = $CYBERSIO_API_GATEWAY_PGPORT"
    echo "      - TBPAM_CORE_URLS = $TBPAM_CORE_URLS"
    echo "      - LDAP_DOMAIN = $LDAP_DOMAIN"
    echo "======================================"
}

run_certificates() {
    echo ""
    echo "======================================"
    echo " SSL CERTIFICATE CONFIGURATION"
    echo "======================================"
    echo ""
    echo "Certificates are required for HTTPS access to TBPAM."
    echo "You can either:"
    echo "  1. Generate self-signed certificates (for testing)"
    echo "  2. Skip if you already have certificates in ./certs/"
    echo ""

    if [[ -f "$CURRENT_DIR/certificate.sh" ]] && ask_yes_no "Do you want to generate self-signed certificates"; then
        log "Generating self-signed certificates..."

        # Create certs directory if it doesn't exist
        mkdir -p "$CURRENT_DIR/certs"

        # Generate certificates using openssl directly (more reliable)
        log "Generating certificates using openssl..."
        cd "$CURRENT_DIR/certs"

        # Generate private key
        openssl genrsa -out key.pem 2048 2>/dev/null

        # Generate certificate
        openssl req -new -x509 -sha256 -days 3650 -key key.pem -out certificate.pem \
            -subj "/C=IN/ST=NA/L=NA/O=Local/OU=Dev/CN=${TBPAM_IP}" 2>/dev/null

        if [[ -f "$CURRENT_DIR/certs/certificate.pem" && -f "$CURRENT_DIR/certs/key.pem" ]]; then
            log "✅ Self-signed certificates generated successfully"
            log "   Certificate: $CURRENT_DIR/certs/certificate.pem"
            log "   Private Key: $CURRENT_DIR/certs/key.pem"
            log "   Common Name: ${TBPAM_IP}"
        else
            log "⚠️  Certificate generation failed. Please generate manually."
        fi
        cd "$CURRENT_DIR"
    else
        log "Skipping certificate generation"
        if [[ -f "$CURRENT_DIR/certs/certificate.pem" && -f "$CURRENT_DIR/certs/key.pem" ]]; then
            log "Existing certificates found in ./certs/"
        else
            log "NOTE: No certificates found. HTTPS may not work."
            log "You can place your certificates in ./certs/certificate.pem and ./certs/key.pem"
        fi
    fi
}

# Function to update guacadmin password
update_guacadmin_password() {
    log "Updating guacadmin password to Admin@12345..."

    # Wait for PostgreSQL to be ready
    local retries=0
    while ! docker exec tbpam-postgres pg_isready -U tbpam > /dev/null 2>&1; do
        retries=$((retries + 1))
        if [[ $retries -gt 60 ]]; then
            log "⚠️  PostgreSQL not ready after 60 retries. Skipping password update."
            return 1
        fi
        sleep 2
    done

    # Enable pgcrypto extension first
    log "Enabling pgcrypto extension..."
    docker exec tbpam-postgres psql -U tbpam -d tbpam -c "CREATE EXTENSION IF NOT EXISTS pgcrypto;" 2>/dev/null || true

    sleep 2

    # Check if guacadmin exists
    USER_EXISTS=$(docker exec tbpam-postgres psql -U tbpam -d tbpam -t -c "SELECT COUNT(*) FROM guacamole_entity WHERE name = 'guacadmin' AND type = 'USER';" 2>/dev/null | xargs)

    log "User check: guacadmin exists = $USER_EXISTS"

    if [[ "$USER_EXISTS" == "0" ]] || [[ -z "$USER_EXISTS" ]]; then
        log "⚠️  User guacadmin not found. Creating user..."
        docker exec tbpam-postgres psql -U tbpam -d tbpam <<'EOF'
INSERT INTO guacamole_entity (name, type)
VALUES ('guacadmin', 'USER')
ON CONFLICT (name, type) DO NOTHING;

INSERT INTO guacamole_user (entity_id, password_hash, password_salt, password_date)
SELECT
    e.entity_id,
    digest(convert_to('guacadmin' || upper(encode(gen_random_bytes(32), 'hex')), 'UTF8'), 'sha256'),
    gen_random_bytes(32),
    CURRENT_TIMESTAMP
FROM guacamole_entity e
WHERE e.name = 'guacadmin' AND e.type = 'USER'
ON CONFLICT (entity_id) DO NOTHING;
EOF
    fi

    # Update password using SQL
    log "Updating guacadmin password to Admin@12345..."
    docker exec tbpam-postgres psql -U tbpam -d tbpam <<'EOF'
DO $$
DECLARE
    new_salt bytea;
    new_hash bytea;
    user_id_val integer;
BEGIN
    SELECT u.user_id INTO user_id_val
    FROM guacamole_user u
    JOIN guacamole_entity e ON e.entity_id = u.entity_id
    WHERE e.name = 'guacadmin';

    IF user_id_val IS NULL THEN
        RAISE NOTICE '❌ User guacadmin not found. Skipping password update.';
        RETURN;
    END IF;

    new_salt := gen_random_bytes(32);
    new_hash := digest(
        convert_to('Admin@12345', 'UTF8') ||
        convert_to(upper(encode(new_salt, 'hex')), 'UTF8'),
        'sha256'
    );

    UPDATE guacamole_user
    SET
        password_salt = new_salt,
        password_hash = new_hash,
        password_date = CURRENT_TIMESTAMP
    WHERE user_id = user_id_val;

    RAISE NOTICE '✅ Password for guacadmin updated successfully to Admin@12345';
END
$$;
EOF

    if [[ $? -eq 0 ]]; then
        log "✅ guacadmin password updated to Admin@12345"
        return 0
    else
        log "⚠️  Failed to update guacadmin password"
        return 1
    fi
}

# Function to configure Vault completely
configure_vault() {
    log "Starting Vault configuration..."

    # Wait for Vault to be ready
    log "Waiting for Vault to be ready..."
    sleep 10

    # Check if vault-init.json exists and has content
    if [[ ! -f "$CURRENT_DIR/vault-init.json" ]] || [[ ! -s "$CURRENT_DIR/vault-init.json" ]]; then
        log "vault-init.json not found or empty. Initializing Vault..."

        VAULT_INIT=$(curl -s http://127.0.0.1:8200/v1/sys/health 2>/dev/null | jq -r '.initialized' 2>/dev/null || echo "false")

        if [[ "$VAULT_INIT" == "true" ]]; then
            log "Vault is already initialized but vault-init.json is missing."
            log "Trying to reinitialize Vault..."
            clean_vault_data
            docker compose up -d tbpam-vault
            sleep 15
        fi

        if ! docker exec tbpam-vault vault operator init -format=json > "$CURRENT_DIR/vault-init.json" 2>/dev/null; then
            log "⚠️  Vault initialization failed."
            return 1
        fi

        docker cp "$CURRENT_DIR/vault-init.json" tbpam-vault:/vault/data/vault-init.json 2>/dev/null || true
    fi

    if [[ ! -s "$CURRENT_DIR/vault-init.json" ]]; then
        log "❌ vault-init.json is empty. Please initialize Vault manually."
        return 1
    fi

    # Get keys and token
    KEY1=$(jq -r '.unseal_keys_b64[0]' "$CURRENT_DIR/vault-init.json" 2>/dev/null)
    KEY2=$(jq -r '.unseal_keys_b64[1]' "$CURRENT_DIR/vault-init.json" 2>/dev/null)
    KEY3=$(jq -r '.unseal_keys_b64[2]' "$CURRENT_DIR/vault-init.json" 2>/dev/null)
    ROOT_TOKEN=$(jq -r '.root_token' "$CURRENT_DIR/vault-init.json" 2>/dev/null)

    if [[ -z "$KEY1" ]] || [[ -z "$ROOT_TOKEN" ]]; then
        log "❌ Failed to read vault-init.json"
        return 1
    fi

    log "Unsealing Vault..."
    docker exec tbpam-vault vault operator unseal "$KEY1" > /dev/null 2>&1
    docker exec tbpam-vault vault operator unseal "$KEY2" > /dev/null 2>&1
    docker exec tbpam-vault vault operator unseal "$KEY3" > /dev/null 2>&1

    sleep 2

    log "Logging in to Vault..."
    docker exec tbpam-vault vault login "$ROOT_TOKEN" > /dev/null 2>&1

    # Enable AppRole
    log "Enabling AppRole authentication..."
    docker exec -e VAULT_TOKEN="$ROOT_TOKEN" tbpam-vault vault auth enable approle > /dev/null 2>&1 || true

    # Create vault-broker policy
    log "Creating vault-broker policy..."
    log "Enabling Transit (escrow ciphertext)..."
    docker exec -e VAULT_TOKEN="$ROOT_TOKEN" tbpam-vault vault secrets enable transit > /dev/null 2>&1 || true
    docker exec -e VAULT_TOKEN="$ROOT_TOKEN" tbpam-vault vault write -f transit/keys/EscrowKey > /dev/null 2>&1 || true

    docker exec -i -e VAULT_TOKEN="$ROOT_TOKEN" tbpam-vault vault policy write vault-broker - <<'EOF' > /dev/null 2>&1
path "secret/data/linux/*" {
  capabilities = ["read", "update", "create", "delete"]
}
path "secret/metadata/linux/*" {
  capabilities = ["list", "read"]
}
path "secret/data/escrow/*" {
  capabilities = ["read", "update", "create", "delete"]
}
path "secret/metadata/escrow/*" {
  capabilities = ["list", "read"]
}
path "secret/data/tbpam/*" {
  capabilities = ["read", "update", "create", "delete"]
}
path "secret/metadata/tbpam/*" {
  capabilities = ["list", "read"]
}
path "transit/encrypt/EscrowKey" {
  capabilities = ["update"]
}
path "transit/decrypt/EscrowKey" {
  capabilities = ["update"]
}
EOF

    # Create linux-role
    log "Creating linux-role..."
    docker exec -e VAULT_TOKEN="$ROOT_TOKEN" tbpam-vault vault write auth/approle/role/linux-role \
        secret_id_ttl=0 \
        token_ttl=1h \
        token_max_ttl=4h \
        policies=vault-broker > /dev/null 2>&1

    # Get Role ID and Secret ID
    ROLE_ID=$(docker exec -e VAULT_TOKEN="$ROOT_TOKEN" tbpam-vault vault read -format=json auth/approle/role/linux-role/role-id | jq -r '.data.role_id')
    SECRET_ID_OUTPUT=$(docker exec -e VAULT_TOKEN="$ROOT_TOKEN" tbpam-vault vault write -f -format=json auth/approle/role/linux-role/secret-id)
    SECRET_ID=$(echo "$SECRET_ID_OUTPUT" | jq -r '.data.secret_id')

    log "Role ID: $ROLE_ID"
    log "Secret ID: $SECRET_ID"

    # Enable KV secrets engine
    log "Enabling KV secrets engine..."
    docker exec -e VAULT_TOKEN="$ROOT_TOKEN" tbpam-vault vault secrets enable -path=secret kv-v2 > /dev/null 2>&1 || true

    # Create test secrets
    log "Creating test secrets..."
    docker exec -e VAULT_TOKEN="$ROOT_TOKEN" tbpam-vault vault kv put secret/linux/test \
        username=admin \
        password=test123 \
        environment=development > /dev/null 2>&1

    docker exec -e VAULT_TOKEN="$ROOT_TOKEN" tbpam-vault vault kv put secret/tbpam/config \
        app_name=tbpam \
        environment=production \
        version=2.0.10 > /dev/null 2>&1

    # Encrypt token for docker-compose - AFTER ALL VAULT CONFIG IS DONE
    ENCRYPTED_TOKEN=$(echo -n "$ROOT_TOKEN" | base64 | tr -d '\n')
    ENCRYPTED_TOKEN_WITH_PREFIX="b64:${ENCRYPTED_TOKEN}"
    log "Encrypted root token: $ENCRYPTED_TOKEN_WITH_PREFIX"

    # Update docker-compose with encrypted token and IP - AFTER ALL VAULT CONFIG
    log "Updating docker-compose.yaml with Vault configuration..."
    sed -i "/^  tbpam-backend:/,/^  tbpam-core:/ s|^      X_VAULT_TOKEN:.*|      X_VAULT_TOKEN: ${ENCRYPTED_TOKEN_WITH_PREFIX}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,/^  tbpam-core:/ s|^      VAULT_ENABLED:.*|      VAULT_ENABLED: true|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,/^  tbpam-core:/ s|^      VAULT_ROLE_ID:.*|      VAULT_ROLE_ID: ${ROLE_ID}|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,/^  tbpam-core:/ s|^      VAULT_SECRET_ID:.*|      VAULT_SECRET_ID: ${SECRET_ID}|g" "$DOCKER_COMPOSE_FILE"

    # Ensure all other Vault variables are set
    sed -i "/^  tbpam-backend:/,/^  tbpam-core:/ s|^      LINUX_MOUNT:.*|      LINUX_MOUNT: linux|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,/^  tbpam-core:/ s|^      ESCROW_DIR:.*|      ESCROW_DIR: /opt/escrow|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,/^  tbpam-core:/ s|^      SOFTHSM2_CONF:.*|      SOFTHSM2_CONF: /etc/softhsm/softhsm2.conf|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,/^  tbpam-core:/ s|^      HSM_CONTAINER_NAME:.*|      HSM_CONTAINER_NAME: tbpam-hsm|g" "$DOCKER_COMPOSE_FILE"
    sed -i "/^  tbpam-backend:/,/^  tbpam-core:/ s|^      VAULT_BROKER_ENABLED:.*|      VAULT_BROKER_ENABLED: true|g" "$DOCKER_COMPOSE_FILE"

    mkdir -p "${CURRENT_DIR}/Infra/tbpam-backend"
    if [ -f /root/.ssh/vaultsvc_key ]; then
        cp -f /root/.ssh/vaultsvc_key "${CURRENT_DIR}/Infra/tbpam-backend/vaultsvc_key"
        chmod 600 "${CURRENT_DIR}/Infra/tbpam-backend/vaultsvc_key"
        log "vaultsvc_key copied for tbpam-backend container mount"
    else
        warn "/root/.ssh/vaultsvc_key missing — vault linux-rotate will fail in Docker until added"
    fi
    if ! grep -q 'Infra/tbpam-backend/vaultsvc_key' "$DOCKER_COMPOSE_FILE" 2>/dev/null; then
        sed -i '/tbpam-backend:/,/^  [a-z]/ {
            /^      - \.\/certs\/key\.pem:/a\
      - ./Infra/tbpam-backend/vaultsvc_key:/root/.ssh/vaultsvc_key:ro
        }' "$DOCKER_COMPOSE_FILE"
        log "docker-compose: added vaultsvc_key bind mount for tbpam-backend"
    fi

    # Save credentials
    cat > "$CURRENT_DIR/vault-credentials.txt" <<EOF
====================================
VAULT CREDENTIALS - TBPAM
====================================
Root Token: $ROOT_TOKEN
Encrypted Token (with b64: prefix): $ENCRYPTED_TOKEN_WITH_PREFIX
Role ID: $ROLE_ID
Secret ID: $SECRET_ID
====================================
AppRole Configuration:
  - Auth Method: approle
  - Role: linux-role
  - Policy: vault-broker
  - KV Engine: secret/
====================================
Unseal Keys (keep these safe!):
$(jq -r '.unseal_keys_b64[]' "$CURRENT_DIR/vault-init.json" | nl)
====================================
Docker Compose Updates:
  - VAULT_ENABLED: true
  - X_VAULT_TOKEN: $ENCRYPTED_TOKEN_WITH_PREFIX
  - VAULT_ROLE_ID: $ROLE_ID
  - VAULT_SECRET_ID: $SECRET_ID
====================================
EOF

    log "Vault credentials saved to vault-credentials.txt"

    # Test AppRole authentication
    log "Testing AppRole authentication..."
    TEST_LOGIN=$(docker exec tbpam-vault vault write -format=json auth/approle/login \
        role_id="$ROLE_ID" \
        secret_id="$SECRET_ID" 2>/dev/null | jq -r '.auth.client_token' || echo "")

    if [[ -n "$TEST_LOGIN" && "$TEST_LOGIN" != "null" ]]; then
        log "✅ AppRole authentication test successful"
    else
        log "⚠️  AppRole authentication test failed"
    fi

    # Restart containers to apply new configuration
    log "Restarting containers to apply Vault configuration..."
    docker compose restart tbpam-backend tbpam-core > /dev/null 2>&1

    log "✅ Vault configuration completed successfully!"
}

start_containers() {
    echo ""
    log "Starting Docker containers..."
    docker compose -f "$DOCKER_COMPOSE_FILE" up -d

    echo ""
    echo "======================================"
    echo " CONTAINER STATUS"
    echo "======================================"
    docker compose -f "$DOCKER_COMPOSE_FILE" ps

    echo ""
    log "Waiting for services to be ready..."
    sleep 15

    echo ""
    echo "======================================"
    echo " SERVICE HEALTH CHECK"
    echo "======================================"

    if docker exec tbpam-postgres pg_isready -U tbpam > /dev/null 2>&1; then
        echo "✅ PostgreSQL is healthy"
    else
        echo "❌ PostgreSQL is not ready"
    fi

    if curl -k -s -o /dev/null -w "%{http_code}" "https://localhost:4003/tbPAM" 2>/dev/null | grep -q "200\|302"; then
        echo "✅ TBPAM Core is accessible"
    else
        echo "⚠️  TBPAM Core may not be ready yet (waiting for startup)"
    fi

    echo ""
    log "Checking Vault status..."
    sleep 5

    VAULT_INITIALIZED=$(curl -s http://127.0.0.1:8200/v1/sys/health 2>/dev/null | jq -r '.initialized' 2>/dev/null || echo "false")

    if [[ "$VAULT_INITIALIZED" == "true" ]]; then
        echo "ℹ️  Vault is already initialized"

        VAULT_SEALED=$(curl -s http://127.0.0.1:8200/v1/sys/health 2>/dev/null | jq -r '.sealed' 2>/dev/null || echo "true")

        if [[ "$VAULT_SEALED" == "true" ]]; then
            echo "⚠️  Vault is sealed."
            if ask_yes_no "Do you want to unseal and configure Vault"; then
                configure_vault
            else
                log "Skipping Vault configuration"
            fi
        else
            echo "✅ Vault is already unsealed"
            if ask_yes_no "Do you want to configure Vault (AppRole, policies, etc.)"; then
                configure_vault
            else
                log "Skipping Vault configuration"
            fi
        fi
    else
        echo "⚠️  Vault is not initialized - this is a fresh installation"

        if ask_yes_no "Do you want to initialize and configure Vault automatically"; then
            log "Initializing Vault..."

            docker exec tbpam-vault vault operator init -format=json > "$CURRENT_DIR/vault-init.json" 2>/dev/null
            docker cp "$CURRENT_DIR/vault-init.json" tbpam-vault:/vault/data/vault-init.json 2>/dev/null

            if [[ -f "$CURRENT_DIR/vault-init.json" ]] && [[ -s "$CURRENT_DIR/vault-init.json" ]]; then
                log "Vault initialized successfully"
                configure_vault
            else
                log "❌ Vault initialization failed. Please initialize manually."
            fi
        else
            log "Skipping Vault initialization"
        fi
    fi

    # Update guacadmin password
    echo ""
    log "Waiting for database to be fully ready before password update..."
    sleep 20

    log "Updating default guacadmin password..."
    update_guacadmin_password

    echo ""
}

show_summary() {
    local version=$(get_version)
    echo ""
    echo "======================================"
    echo " TBPAM DEPLOYMENT COMPLETED"
    echo "======================================"
    echo ""
    echo "Access TBPAM:"
    echo "  URL: https://$TBPAM_HOSTNAME:4003/tbPAM"
    echo "  Username: guacadmin"
    echo "  Password: Admin@12345"
    echo ""
    echo "Docker Commands:"
    echo "  View logs: docker compose -f $DOCKER_COMPOSE_FILE logs -f"
    echo "  Stop:      docker compose -f $DOCKER_COMPOSE_FILE down"
    echo "  Restart:   docker compose -f $DOCKER_COMPOSE_FILE restart"
    echo "  Status:    docker compose -f $DOCKER_COMPOSE_FILE ps"
    echo ""
    echo "Configuration File: $DOCKER_COMPOSE_FILE"
    echo ""
    echo "======================================"
    echo " DEPLOYMENT SUMMARY"
    echo "======================================"
    echo "TBPAM Core URL: $TBPAM_CORE_URLS"
    echo "PostgreSQL: localhost:${PGPORT} (database: $PGDATABASE)"
    echo "Vault: http://$TBPAM_VAULT_HOSTNAME:8200"

    if [[ -f "$CURRENT_DIR/vault-credentials.txt" ]]; then
        echo ""
        echo "✅ Vault Credentials saved to: vault-credentials.txt"
        echo "   - Root Token: $(jq -r '.root_token' "$CURRENT_DIR/vault-init.json" 2>/dev/null || echo "Not available")"
        echo "   - Role ID: $(grep "Role ID:" "$CURRENT_DIR/vault-credentials.txt" 2>/dev/null | cut -d: -f2- | xargs || echo "Not available")"
    fi
    echo "======================================"
}

main() {
    check_root_user

    # Initialize all variables with defaults
    TBPAM_HOSTNAME=""
    TBPAM_IP=""
    TBPAM_CORE_HOSTNAME=""
    TBPAM_CORE_IP=""
    TBPAM_VAULT_HOSTNAME=""
    TBPAM_VAULT_IP=""
    NOTIFICATION_HOSTNAME=""
    NOTIFICATION_IP=""
    CYBERSIO_HOSTNAME=""
    CYBERSIO_IP=""
    PGHOST="localhost"
    PGPORT="5432"
    PGUSER="tbpam"
    PGPASSWORD="Admin@123"
    PGDATABASE="tbpam"
    TBPAM_CORE_USERNAME="guacadmin"
    TBPAM_CORE_PASSWORD="guacadmin"
    LDAP_DOMAIN=""

    CYBERSIO_API_GATEWAY_PGHOST=""
    CYBERSIO_API_GATEWAY_PGUSER=""
    CYBERSIO_API_GATEWAY_PGPASSWORD=""
    CYBERSIO_API_GATEWAY_PGDATABASE=""
    CYBERSIO_API_GATEWAY_PGPORT=""
    TBPAM_CORE_URLS=""
    NOTIFICATION_ENGINE_API_KEY=""

    local version=$(get_version)

    echo ""
    echo "======================================"
    echo " TBPAM OFFLINE INSTALLER v${version}"
    echo "======================================"
    echo ""
    echo "This installer will:"
    echo "  1. Install Docker"
    echo "  2. Load Docker images"
    echo "  3. Check for existing Vault and offer to clean it"
    echo "  4. Configure hostnames and IPs"
    echo "  5. Generate certificates (optional)"
    echo "  6. Start all containers"
    echo "  7. Initialize and configure Vault (optional)"
    echo "  8. Update guacadmin password to Admin@12345"
    echo "======================================"
    echo ""

    install_docker_if_needed
    load_images
    check_vault_and_ask
    collect_hostnames
    collect_core_inputs
    collect_cybersio_db_config
    collect_core_urls
    replace_compose_values
    run_certificates
    start_containers

    touch "$INSTALL_MARKER"
    show_summary
}

main "$@"
