# syntax=docker/dockerfile:1.7

FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive \
    TZ=UTC \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

COPY system-packages.txt /tmp/system-packages.txt
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    apt-get update && \
    grep -vE '^\s*(#|$)' /tmp/system-packages.txt \
        | xargs -r apt-get install -y --no-install-recommends && \
    rm -f /tmp/system-packages.txt

# Bake the CVD snapshot (was: builder stage + RUN freshclam)
COPY clamav-db/ /var/lib/clamav/

RUN mkdir -p /var/log/c-icap /var/run/c-icap /var/run/clamav /var/log/clamav /opt/wrapper \
 && chown -R clamav:clamav /var/log/clamav /var/run/clamav /var/lib/clamav

COPY clamd.conf        /etc/clamav/clamd.conf
COPY freshclam.conf    /etc/clamav/freshclam.conf
COPY c-icap.conf       /etc/c-icap/c-icap.conf
COPY clamd_mod.conf    /etc/c-icap/clamd_mod.conf

COPY wrapper.py    /opt/wrapper/wrapper.py
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

EXPOSE 3310 1344 8088

HEALTHCHECK --interval=30s --timeout=5s --start-period=120s \
    CMD nc -z 127.0.0.1 3310 && nc -z 127.0.0.1 1344 || exit 1

ENTRYPOINT ["/entrypoint.sh"]
