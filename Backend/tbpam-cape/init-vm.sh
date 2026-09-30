#!/bin/bash
# Idempotent: isolated guest network + cuckoo1 guest + clean snapshot (guide §5-6).
# Runs fully offline from the baked base image, so each host builds a snapshot for its own CPU.
set -euo pipefail
VM=cuckoo1 IP=192.168.122.88 MAC=52:54:00:ca:9e:01
IMG=/var/lib/libvirt/images DISK=/var/lib/libvirt/images/cuckoo1.qcow2 SEED=/var/lib/libvirt/images/cuckoo1-seed.iso
V="virsh -q -c qemu:///system"

# Isolated network (no <forward>): guest reaches only the resultserver, never the LAN/internet
if ! $V net-info cape >/dev/null 2>&1; then
  $V net-define /dev/stdin <<EOF
<network>
  <name>cape</name>
  <bridge name="virbr0"/>
  <ip address="192.168.122.1" netmask="255.255.255.0">
    <dhcp>
      <range start="192.168.122.100" end="192.168.122.200"/>
      <host mac="$MAC" name="$VM" ip="$IP"/>
    </dhcp>
  </ip>
</network>
EOF
  $V net-autostart cape
fi
$V net-start cape 2>/dev/null || true  # autostart may already have started it

if $V snapshot-info $VM snapshot0 >/dev/null 2>&1; then
  echo "[init-vm] $VM/snapshot0 present"
  exit 0
fi

echo "[init-vm] building $VM (first start, ~5 min)"
$V destroy $VM 2>/dev/null || true
$V undefine $VM --snapshots-metadata 2>/dev/null || true
mkdir -p $IMG
qemu-img convert -O qcow2 /opt/cape-base/jammy.img $DISK
qemu-img resize -q $DISK 20G

W=$(mktemp -d)
cat > $W/meta-data <<EOF
instance-id: $VM-iid
local-hostname: $VM
EOF
cat > $W/user-data <<EOF
#cloud-config
hostname: $VM
users:
  - name: cape
    groups: [sudo]
    sudo: ALL=(ALL) NOPASSWD:ALL
    shell: /bin/bash
    lock_passwd: false
ssh_pwauth: true
chpasswd:
  expire: false
  users:
    - {name: root, password: cape, type: text}
    - {name: cape, password: cape, type: text}
write_files:
  - path: /opt/cape-agent/agent.py
    permissions: '0755'
    encoding: b64
    content: $(base64 -w0 /opt/CAPEv2/agent/agent.py)
  - path: /usr/lib/python3/dist-packages/pyinotify.py  # linux analyzer filecollector; guest is offline
    encoding: b64
    content: $(base64 -w0 /usr/lib/python3/dist-packages/pyinotify.py)
  - path: /etc/systemd/system/cape-agent.service
    content: |
      [Unit]
      Description=CAPE Agent
      After=network-online.target
      Wants=network-online.target
      [Service]
      ExecStart=/usr/bin/python3 /opt/cape-agent/agent.py
      Restart=on-failure
      RestartSec=10
      User=root
      [Install]
      WantedBy=multi-user.target
runcmd:
  - [systemctl, daemon-reload]
  - [systemctl, enable, --now, cape-agent]
EOF
cloud-localds $SEED $W/user-data $W/meta-data
rm -rf $W

virt-install --connect qemu:///system --name $VM --memory "${GUEST_RAM_MB:-1024}" --vcpus 2 \
  --cpu host-passthrough --os-variant ubuntu22.04 --import \
  --disk path=$DISK,format=qcow2,bus=virtio --disk path=$SEED,device=cdrom \
  --network network=cape,model=virtio,mac=$MAC \
  --graphics none --noautoconsole

for _ in $(seq 120); do
  curl -s -m 3 "http://$IP:8000/" | grep -q "CAPE" && break
  sleep 5
done
curl -s -m 3 "http://$IP:8000/" | grep -q "CAPE" || { echo "[init-vm] agent never answered on $IP:8000"; exit 1; }
sleep 30  # let first-boot jobs settle before freezing state
$V snapshot-create-as $VM snapshot0 "clean baseline $(date -u +%FT%TZ)" --atomic
echo "[init-vm] snapshot0 created"
