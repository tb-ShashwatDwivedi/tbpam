#!/bin/bash
set -e

echo "[clamav-container] starting..."

# Ensure directories exist
mkdir -p /var/run/clamav /var/run/c-icap /var/log/c-icap
chown -R clamav:clamav /var/run/clamav /var/log/clamav
chown -R c-icap:c-icap /var/run/c-icap /var/log/c-icap

# First run: download signatures (blocking)
if [ ! -f /var/lib/clamav/main.cvd ] && [ ! -f /var/lib/clamav/main.cld ]; then
    echo "[clamav-container] downloading initial signatures..."
    freshclam --foreground --stdout || echo "freshclam failed — continuing with whatever DB exists"
fi

# Start clamd in background
echo "[clamav-container] starting clamd..."
su -s /bin/bash clamav -c "/usr/sbin/clamd --foreground=true" &

# Wait for clamd to be ready
echo "[clamav-container] waiting for clamd on 3310..."
for i in $(seq 1 60); do
    if nc -z 127.0.0.1 3310 2>/dev/null; then
        echo "[clamav-container] clamd ready after ${i}s"
        break
    fi
    sleep 1
done

# Verify clamd responds to VERSION
echo "[clamav-container] testing clamd VERSION..."
if printf 'zVERSION\0' | nc -w2 127.0.0.1 3310 | grep -q ClamAV; then
    echo "[clamav-container] clamd VERSION OK"
else
    echo "[clamav-container] WARNING: clamd VERSION not responding"
fi

# Start freshclam daemon in background
echo "[clamav-container] starting freshclam daemon..."
su -s /bin/bash clamav -c "/usr/bin/freshclam -d --foreground=true" &

# Start c-icap
echo "[clamav-container] starting c-icap..."
/usr/bin/c-icap -N -D -D -f /etc/c-icap/c-icap.conf &

# Wait for c-icap to be ready
echo "[clamav-container] waiting for c-icap on 1344..."
for i in $(seq 1 30); do
    if nc -z 127.0.0.1 1344 2>/dev/null; then
        echo "[clamav-container] c-icap ready after ${i}s"
        break
    fi
    sleep 1
done

# Start the HTTP wrapper in foreground
echo "[clamav-container] starting HTTP wrapper on 8088..."
exec python3 /opt/wrapper/wrapper.py
