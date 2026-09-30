#!/bin/bash
set -euo pipefail
# ponytail: libvirtd runs outside supervisord (guest must exist before CAPE starts); qemu guests survive a libvirtd crash, a container restart recovers it.
libvirtd -d
until virsh -q -c qemu:///system version >/dev/null 2>&1; do sleep 1; done
init-vm.sh

chown -R cape:cape /opt/CAPEv2/storage
cd /opt/CAPEv2/web && su cape -s /bin/bash -c "/opt/CAPEv2/.venv/bin/python manage.py migrate --noinput" >/dev/null
exec supervisord -n -c /etc/supervisor/cape.conf
