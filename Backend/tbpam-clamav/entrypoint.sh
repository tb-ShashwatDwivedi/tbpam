#!/bin/bash
set -e

echo "[clamav-container] starting (air-gapped mode)..."

# Ensure directories exist
mkdir -p /var/run/clamav /var/run/c-icap /var/log/c-icap
chown -R clamav:clamav /var/run/clamav /var/log/clamav
chown -R c-icap:c-icap /var/run/c-icap /var/log/c-icap

# --- Verify the local database is present --------------------------------
if ! { [ -f /var/lib/clamav/main.cvd ] || [ -f /var/lib/clamav/main.cld ]; }; then
    echo "[clamav-container] ERROR: no main database in /var/lib/clamav."
    echo "[clamav-container]        Bake it into the image or mount a prepared volume."
    exit 1
fi

if ! { [ -f /var/lib/clamav/daily.cvd ] || [ -f /var/lib/clamav/daily.cld ]; }; then
    echo "[clamav-container] WARNING: daily database missing — signatures will be stale."
fi

echo "[clamav-container] local database OK:"
ls -1 /var/lib/clamav/*.cvd /var/lib/clamav/*.cld 2>/dev/null || true

# --- Start clamd ----------------------------------------------------------
echo "[clamav-container] starting clamd..."
su -s /bin/bash clamav -c "/usr/sbin/clamd --foreground=true" &

echo "[clamav-container] waiting for clamd on 3310..."
for i in $(seq 1 60); do
    if nc -z 127.0.0.1 3310 2>/dev/null; then
        echo "[clamav-container] clamd ready after ${i}s"
        break
    fi
    sleep 1
done

if printf 'zVERSION\0' | nc -w2 127.0.0.1 3310 | grep -q ClamAV; then
    echo "[clamav-container] clamd VERSION OK"
else
    echo "[clamav-container] WARNING: clamd VERSION not responding"
fi

# --- Start c-icap ---------------------------------------------------------
echo "[clamav-container] starting c-icap..."
/usr/bin/c-icap -N -D -D -f /etc/c-icap/c-icap.conf &

echo "[clamav-container] waiting for c-icap on 1344..."
for i in $(seq 1 30); do
    if nc -z 127.0.0.1 1344 2>/dev/null; then
        echo "[clamav-container] c-icap ready after ${i}s"
        break
    fi
    sleep 1
done

# --- HTTP wrapper in foreground ------------------------------------------
echo "[clamav-container] starting HTTP wrapper on 8088..."
exec python3 /opt/wrapper/wrapper.py
