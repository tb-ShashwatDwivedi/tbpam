# syntax=docker/dockerfile:1.7

# =============================================================================
# Stage 1: fetch ClamAV signatures on a connected builder.
#
# Requires freshclam.conf in the build context with (recommended for networks
# behind a TLS-inspecting proxy):
#     DatabaseMirror http://database.clamav.net
#
# If your network forces HTTPS, replace the mirror back to the default and add
# your corporate/proxy root CA in this stage instead:
#     COPY company-ca.crt /usr/local/share/ca-certificates/company-ca.crt
#     RUN update-ca-certificates
# (placed AFTER apt-get install ca-certificates, BEFORE RUN freshclam)
# =============================================================================
FROM ubuntu:24.04 AS clamav-db
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update \
 && apt-get install -y --no-install-recommends clamav-freshclam ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# >>> this COPY is what makes the mirror / log paths in the config take effect
COPY freshclam.conf /etc/clamav/freshclam.conf

# Create the log dir before running freshclam so UpdateLogFile can be opened.
RUN mkdir -p /var/lib/clamav /var/log/clamav \
 && freshclam --datadir=/var/lib/clamav --foreground \
 && ls -l /var/lib/clamav/main.cv*

# =============================================================================
# Stage 2: runtime
# =============================================================================
FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive \
    TZ=UTC \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# Install runtime packages from system-packages.txt
COPY system-packages.txt /tmp/system-packages.txt
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    apt-get update && \
    grep -vE '^\s*(#|$)' /tmp/system-packages.txt \
        | xargs -r apt-get install -y --no-install-recommends && \
    rm -f /tmp/system-packages.txt

# >>> bake the signature database into the image <<<
COPY --from=clamav-db /var/lib/clamav/ /var/lib/clamav/

# Create runtime dirs and fix ownership
RUN mkdir -p /var/log/c-icap /var/run/c-icap /var/run/clamav /var/log/clamav /opt/wrapper \
 && chown -R clamav:clamav /var/log/clamav /var/run/clamav /var/lib/clamav

# Configs (change rarely → cached)
COPY clamd.conf        /etc/clamav/clamd.conf
COPY freshclam.conf    /etc/clamav/freshclam.conf
COPY c-icap.conf       /etc/c-icap/c-icap.conf
COPY clamd_mod.conf    /etc/c-icap/clamd_mod.conf

# App code last (changes most often)
COPY wrapper.py    /opt/wrapper/wrapper.py
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

EXPOSE 3310 1344 8088

HEALTHCHECK --interval=30s --timeout=5s --start-period=120s \
    CMD nc -z 127.0.0.1 3310 && nc -z 127.0.0.1 1344 || exit 1

ENTRYPOINT ["/entrypoint.sh"]
