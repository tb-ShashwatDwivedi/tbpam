# syntax=docker/dockerfile:1.7

# CAPEv2 + libvirt/KVM in one image. Host only needs Docker and /dev/kvm.

# =============================================================================
# base — runtime system packages, shared by builder and final
# =============================================================================
FROM ubuntu:24.04 AS base

ARG CAPE_COMMIT=e30f2d61e030dfe19389785bcdd692f5d53d4bda
ENV DEBIAN_FRONTEND=noninteractive LANG=C.UTF-8 \
    UV_PYTHON_PREFERENCE=only-system UV_LINK_MODE=copy \
    PATH=/opt/CAPEv2/.venv/bin:$PATH

COPY system-packages.txt /tmp/system-packages.txt
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    apt-get update \
 && xargs -a /tmp/system-packages.txt apt-get install -y --no-install-recommends \
 && rm -f /tmp/system-packages.txt

# =============================================================================
# builder — build tools + CAPE source + venv
# =============================================================================
FROM base AS builder

COPY build-packages.txt /tmp/build-packages.txt
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    apt-get update \
 && xargs -a /tmp/build-packages.txt apt-get install -y --no-install-recommends \
 && rm -f /tmp/build-packages.txt

COPY --from=ghcr.io/astral-sh/uv:0.5.11 /uv /usr/local/bin/uv

# CAPE source at a pinned commit
RUN mkdir -p /opt/CAPEv2 \
 && curl -fsSL "https://github.com/kevoreilly/CAPEv2/archive/${CAPE_COMMIT}.tar.gz" \
    | tar xz --strip-components=1 -C /opt/CAPEv2

WORKDIR /opt/CAPEv2

# Python deps — single layer, uv cache mount
RUN --mount=type=cache,target=/root/.cache/uv \
    uv venv \
 && uv sync --no-install-project \
 && uv pip install "libvirt-python==$(pkg-config --modversion libvirt)" uwsgi \
 && python utils/community.py -waf -cr

# Source patches (Linux-only, DMZ fixes, DEBUG off, .git/HEAD for commit id)
RUN sed -i 's/        retval = "windows"/        retval = "linux"  # Linux-only deployment/' lib/cuckoo/common/objects.py \
 && grep -q 'retval = "linux"  # Linux-only' lib/cuckoo/common/objects.py \
 && sed -i 's|{% url "submission" task_id sha256 %}|{% if sha256 %}{% url "submission" task_id sha256 %}{% else %}#{% endif %}|' web/templates/submission/status.html \
 && sed -i 's/    filename_lower_bytes = filename_bytes.lower()/    filename_lower_bytes = b""  # never skip a top-level submission by name/' lib/cuckoo/common/demux.py \
 && grep -q 'b""  # never skip' lib/cuckoo/common/demux.py \
 && sed -i 's/^DEBUG = True/DEBUG = False/' web/web/local_settings.py \
 && grep -q '^DEBUG = False' web/web/local_settings.py \
 && mkdir -p .git/refs/heads \
 && echo "ref: refs/heads/master" > .git/HEAD \
 && echo "${CAPE_COMMIT}" > .git/refs/heads/master

# Community YARA rules, pre-filtered to ones that compile
COPY clean-yara.py /usr/local/bin/clean-yara.py
RUN --mount=type=cache,target=/root/.cache/git \
    git clone -q --depth 1 https://github.com/Yara-Rules/rules.git /tmp/yr \
 && python /usr/local/bin/clean-yara.py /tmp/yr custom/yara/CAPE | tail -3 \
 && rm -rf /tmp/yr \
 && sed -i 's/ fullword ascii/ ascii/' custom/yara/CAPE/MALW_Eicar.yar \
 && ! grep -q fullword custom/yara/CAPE/MALW_Eicar.yar

# =============================================================================
# final — runtime image
# =============================================================================
FROM base AS final

# Offline guest bootstrap: base image baked in (guide §5.1)
# TODO: pin to a dated release and add --checksum=sha256:… for reproducibility
ADD https://cloud-images.ubuntu.com/jammy/current/jammy-server-cloudimg-amd64.img \
    /opt/cape-base/jammy.img

# Users, groups, libvirt-in-container config (stable layer, kept early)
RUN useradd -m -s /bin/bash cape \
 && usermod -aG kvm,libvirt cape \
 && groupadd -r pcap \
 && usermod -aG pcap cape \
 && printf '%s\n' 'user = "root"' 'group = "root"' 'security_driver = "none"' \
      'cgroup_controllers = [ ]' 'stdio_handler = "file"' 'remember_owner = 0' >> /etc/libvirt/qemu.conf \
 && rm -f /etc/libvirt/qemu/networks/default.xml \
          /etc/libvirt/qemu/networks/autostart/default.xml \
 && chgrp pcap /usr/bin/tcpdump \
 && setcap cap_net_raw,cap_net_admin=eip /usr/bin/tcpdump

# CAPE tree (including .venv) from the builder — chown applied at COPY time
COPY --from=builder --chown=cape:cape /opt/CAPEv2 /opt/CAPEv2

WORKDIR /opt/CAPEv2

# Generate default configs and enable taskdelete in api.conf
USER cape
RUN cd /opt/CAPEv2 \
    && bash conf/copy_configs.sh \
    && sed -i '/^\[taskdelete\]/,/^\[/ s/^enabled = no/enabled = yes/' conf/api.conf
USER root

# Runtime config overlays (most volatile → last)
COPY --chown=cape:cape custom/conf/ custom/conf/
COPY --chown=cape:cape verdict.py modules/reporting/verdict.py

COPY supervisord.conf /etc/supervisor/cape.conf
COPY entrypoint.sh init-vm.sh /usr/local/bin/

EXPOSE 8000
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
