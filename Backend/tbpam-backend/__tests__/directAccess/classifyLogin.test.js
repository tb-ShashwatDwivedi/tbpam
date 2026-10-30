import {
  classifyLogin,
  isThisCollectSession,
  resolveCollectorSourceIps,
  shouldSkipCollectorSshLine,
  isPamVaultBrokerNoiseLine,
  isCoLocatedWinRmCollectorNoise,
  loginDedupeWallSecond,
} from '../../src/directAccess/correlation/directAccessCorrelator.js';

const gatewayIps = ['192.168.0.168'];
const collectorIps = ['192.168.0.54', '192.168.0.168'];

describe('classifyLogin', () => {
  it('labels workstation ssh as direct access even when a PAM session is open', () => {
    const result = classifyLogin({
      sourceIp: '192.168.7.56',
      authResult: 'accepted',
      hasSession: true,
      gatewayIps,
      collectorIps,
    });
    expect(result.outcome).toBe('direct_access');
  });

  it('labels ssh from the PAM host as PAM access even without a history row', () => {
    const result = classifyLogin({
      sourceIp: '192.168.0.168',
      authResult: 'accepted',
      hasSession: false,
      gatewayIps,
      collectorIps,
    });
    expect(result.outcome).toBe('pam_brokered');
  });

  it('labels ssh from the PAM host during a session as PAM access', () => {
    const result = classifyLogin({
      sourceIp: '192.168.0.168/32',
      authResult: 'accepted',
      hasSession: true,
      gatewayIps,
      collectorIps,
    });
    expect(result.outcome).toBe('pam_brokered');
  });

  it('keeps a login from the backend host as direct access when it is not the PAM core', () => {
    const result = classifyLogin({
      sourceIp: '192.168.0.54',
      authResult: 'accepted',
      hasSession: true,
      gatewayIps,
      collectorIps,
    });
    expect(result.outcome).toBe('direct_access');
  });

  it('skips only the collect session port, not another login from the same IP', () => {
    const pull = { ip: '192.168.0.54', port: '55916' };
    const collectLine = 'Accepted password for root from 192.168.0.54 port 55916 ssh2';
    const realLine = 'Accepted password for root from 192.168.0.54 port 49872 ssh2';
    expect(isThisCollectSession('192.168.0.54', collectLine, pull)).toBe(true);
    expect(isThisCollectSession('192.168.0.54', realLine, pull)).toBe(false);
    expect(isThisCollectSession('192.168.0.168', collectLine, pull)).toBe(false);
  });
});

describe('resolveCollectorSourceIps', () => {
  it('uses SSH_CLIENT of the live pull as the collector address', () => {
    const ips = resolveCollectorSourceIps({
      pullIp: '192.168.0.54',
      configuredIps: [],
      gatewayIps,
    });
    expect([...ips]).toEqual(['192.168.0.54']);
  });

  it('never treats the PAM gateway as the collector, even when HOST_IP says so', () => {
    const ips = resolveCollectorSourceIps({
      pullIp: '192.168.0.54',
      configuredIps: ['192.168.0.168'],
      gatewayIps,
    });
    expect(ips.has('192.168.0.168')).toBe(false);
    expect(ips.has('192.168.0.54')).toBe(true);
  });

  it('ignores entries with a netmask suffix', () => {
    const ips = resolveCollectorSourceIps({
      pullIp: '192.168.0.54/32',
      configuredIps: [''],
      gatewayIps,
    });
    expect([...ips]).toEqual(['192.168.0.54']);
  });

  it('returns nothing when no pull address is known', () => {
    const ips = resolveCollectorSourceIps({ gatewayIps });
    expect(ips.size).toBe(0);
  });
});

describe('shouldSkipCollectorSshLine (co-located core + backend)', () => {
  const gatewayIps = ['192.168.0.168'];
  const emptyCollector = new Set();

  it('skips a known collect port from the gateway IP without IP-based collector set', () => {
    const line = 'Accepted password for root from 192.168.0.168 port 55916 ssh2';
    expect(
      shouldSkipCollectorSshLine({
        sourceIp: '192.168.0.168',
        message: line,
        collectorIps: emptyCollector,
        gatewayIps,
        knownCollectorPorts: new Set(['55916']),
        pullSession: null,
      }),
    ).toBe(true);
  });

  it('keeps PAM ssh from gateway when the client port was never used for collect', () => {
    const line = 'Accepted password for root from 192.168.0.168 port 49872 ssh2';
    expect(
      shouldSkipCollectorSshLine({
        sourceIp: '192.168.0.168',
        message: line,
        collectorIps: emptyCollector,
        gatewayIps,
        knownCollectorPorts: new Set(['55916']),
        pullSession: null,
      }),
    ).toBe(false);
  });
});

describe('isPamVaultBrokerNoiseLine', () => {
  const gatewayIps = ['192.168.0.168'];

  it('skips Invalid user vault-ssh from gateway during rotation probe', () => {
    expect(
      isPamVaultBrokerNoiseLine({
        sourceIp: '192.168.0.168',
        message: 'Invalid user vault-ssh from 192.168.0.168 port 51486',
        username: 'vault-ssh',
        authResult: 'failed',
        gatewayIps,
        vaultSshUser: 'vault-ssh',
      }),
    ).toBe(true);
  });

  it('does not skip failed auth from non-gateway IP', () => {
    expect(
      isPamVaultBrokerNoiseLine({
        sourceIp: '10.0.0.5',
        message: 'Invalid user vault-ssh from 10.0.0.5 port 22',
        username: 'vault-ssh',
        authResult: 'failed',
        gatewayIps,
        vaultSshUser: 'vault-ssh',
      }),
    ).toBe(false);
  });
});

describe('loginDedupeWallSecond', () => {
  it('maps two gateway Accepteds one second apart into one bucket', () => {
    const a = loginDedupeWallSecond({
      wallSecond: 1_730_000_000,
      sourceIp: '192.168.0.168',
      authResult: 'accepted',
      gatewayIps,
      burstSec: 30,
    });
    const b = loginDedupeWallSecond({
      wallSecond: 1_730_000_001,
      sourceIp: '192.168.0.168',
      authResult: 'accepted',
      gatewayIps,
      burstSec: 30,
    });
    expect(a).toBe(b);
  });

  it('does not bucket workstation ssh', () => {
    expect(
      loginDedupeWallSecond({
        wallSecond: 100,
        sourceIp: '192.168.7.41',
        authResult: 'accepted',
        gatewayIps,
        burstSec: 30,
      }),
    ).toBe(100);
  });
});

describe('isCoLocatedWinRmCollectorNoise', () => {
  it('flags network logon type as WinRM collect noise', () => {
    expect(isCoLocatedWinRmCollectorNoise({ authMethod: 'network' })).toBe(true);
  });

  it('keeps rdp logon type', () => {
    expect(isCoLocatedWinRmCollectorNoise({ authMethod: 'rdp' })).toBe(false);
  });
});
