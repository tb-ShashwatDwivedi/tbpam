import dgram from 'dgram';
import { hostAuthConfig } from '../config/hostAuthConfig.js';
import { hostAuthPipeline } from '../pipeline/hostAuthPipeline.js';

let udpServer = null;

export const startUdpListener = () => {
    if (udpServer) return udpServer;
    if (hostAuthConfig.listenProtocol !== 'udp') {
        console.warn('[HostAuth][UDP] listener disabled — protocol is not udp');
        return null;
    }

    udpServer = dgram.createSocket('udp4');

    udpServer.on('error', (err) => {
        console.error('[HostAuth][UDP] server error:', err.message);
        try {
            udpServer.close();
        } catch (_) { /* noop */ }
        udpServer = null;
    });

    udpServer.on('message', (msg, rinfo) => {
        const payload = msg.toString('utf8');
        hostAuthPipeline.enqueue(payload, {
            sourceOs: 'linux',
            collectorType: 'rsyslog_udp',
            receivedAt: new Date(),
            remote: rinfo,
        });
    });

    udpServer.on('listening', () => {
        const address = udpServer.address();
        console.log('[HostAuth][UDP] listening', {
            address: address.address,
            port: address.port,
        });
    });

    udpServer.bind(hostAuthConfig.listenPort, hostAuthConfig.listenHost);
    return udpServer;
};

export const stopUdpListener = () => new Promise((resolve) => {
    if (!udpServer) return resolve();
    udpServer.close(() => {
        udpServer = null;
        resolve();
    });
});

export default startUdpListener;
