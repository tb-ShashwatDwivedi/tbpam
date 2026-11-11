# syntax=docker/dockerfile:1.7
# tbpam-hsm: SoftHSM2 on Ubuntu. Single-stage is correct — no build artifact.

FROM ubuntu:22.04

RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    apt-get update && \
    apt-get install -y --no-install-recommends \
        softhsm2 opensc gnutls-bin jq curl wget && \
    rm -rf /tmp/*

RUN mkdir -p /var/lib/softhsm/tokens /etc/softhsm && \
    chmod 755 /var/lib/softhsm/tokens

RUN echo "directories.tokendir = /var/lib/softhsm/tokens/" > /etc/softhsm/softhsm2.conf && \
    echo "objectstore.backend = file" >> /etc/softhsm/softhsm2.conf && \
    echo "log.level = INFO" >> /etc/softhsm/softhsm2.conf

EXPOSE 2345
CMD ["tail", "-f", "/dev/null"]
