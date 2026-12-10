/**
 * PAM asset connections: session-ended UI after admin kill; block reconnect on refresh.
 * Patches angular.module('client') and registers index bootstrap checks (same as sftp-scan-gate).
 */
angular.module('client')
.config(['$provide', function pamSessionTerminateConfig($provide) {

    $provide.decorator('guacClientManager', ['$delegate', '$injector',
        function pamSessionTerminateClientManager($delegate, $injector) {

        var pamModeService = $injector.get('pamModeService');
        var $rootScope = $injector.get('$rootScope');
        var $window = $injector.get('$window');

        var originalGet = $delegate.getManagedClient;
        var originalReplace = $delegate.replaceManagedClient;

        var blocked = function blocked() {
            if (!pamModeService.isPamMode() || !pamSessionTerminate.isMarked($window))
                return false;
            pamSessionTerminate.emitSessionEnded($injector);
            return true;
        };

        var stubClient = function stubClient(id) {
            var managed = originalGet(id);
            try {
                if (managed && managed.client)
                    managed.client.disconnect();
            } catch (e) { /* already down */ }
            return managed;
        };

        $delegate.getManagedClient = function getManagedClient(id) {
            if (blocked()) return stubClient(id);
            var managed = originalGet(id);
            pamSessionTerminate.attachClientHooks(managed, $injector);
            return managed;
        };

        $delegate.replaceManagedClient = function replaceManagedClient(id) {
            if (blocked()) return stubClient(id);
            var managed = originalReplace(id);
            pamSessionTerminate.attachClientHooks(managed, $injector);
            return managed;
        };

        return $delegate;
    }]);

}])
.run(['$injector', function pamSessionTerminateClientRun($injector) {
    pamSessionTerminate.installIndexGuards($injector);
}]);

var pamSessionTerminate = (function() {

    var TERMINATED_PREFIX = 'GUAC_PAM_SESSION_TERMINATED';
    var LAUNCH_KEY = 'GUAC_PAM_LAUNCH_TOKEN';
    var TUNNEL_UUID_KEY = 'GUAC_PAM_TUNNEL_UUID';
    var SESSION_CLOSED = 0x020B;
    var CONNECT_GRACE_MS = 12000;
    var POLL_MS = 2000;

    var launchTokenFromUrl = function($location, $window) {
        var search = $location.search() || {};
        if (search.token) return 't:' + search.token;
        if (search.key) return 'k:' + search.key;
        var href = $window.location.href || '';
        var m = href.match(/[?&#]token=([^&]+)/);
        if (m) return 't:' + decodeURIComponent(m[1]);
        m = href.match(/[?&#]key=([^&]+)/);
        if (m) return 'k:' + decodeURIComponent(m[1]);
        return '';
    };

    var storageGet = function($window, key) {
        try { return $window.sessionStorage.getItem(key); }
        catch (e) { return null; }
    };

    var storageSet = function($window, key, value) {
        try { $window.sessionStorage.setItem(key, value); }
        catch (e) { /* private mode */ }
    };

    var storageRemove = function($window, key) {
        try { $window.sessionStorage.removeItem(key); }
        catch (e) { /* private mode */ }
    };

    var terminatedKeyForLaunch = function(launch) {
        return launch ? (TERMINATED_PREFIX + ':' + launch) : TERMINATED_PREFIX;
    };

    var getLaunchContext = function($window, $location) {
        var launch = storageGet($window, LAUNCH_KEY) || launchTokenFromUrl($location, $window);
        return { launch: launch, terminatedKey: terminatedKeyForLaunch(launch) };
    };

    var activeConnectionsBody = function(body) {
        if (!body || typeof body !== 'object') return null;
        if (body.activeConnections && typeof body.activeConnections === 'object')
            return body.activeConnections;
        return body;
    };

    var activeMapHasTunnel = function(body, uuid) {
        var map = activeConnectionsBody(body);
        if (!map || !uuid) return false;
        if (Object.prototype.hasOwnProperty.call(map, uuid)) return true;
        var values = Object.keys(map).map(function(key) { return map[key]; });
        for (var i = 0; i < values.length; i++) {
            var row = values[i];
            if (!row) continue;
            if (row.identifier === uuid || row.connectionIdentifier === uuid)
                return true;
            if (row.uuid === uuid || row.tunnelUuid === uuid)
                return true;
        }
        return false;
    };

    return {
        isMarked: function($window) {
            var launch = storageGet($window, LAUNCH_KEY);
            if (launch && storageGet($window, terminatedKeyForLaunch(launch)) === '1')
                return true;
            return storageGet($window, TERMINATED_PREFIX) === '1';
        },

        markTerminated: function($window, launch) {
            var key = terminatedKeyForLaunch(launch || storageGet($window, LAUNCH_KEY));
            storageSet($window, key, '1');
            storageSet($window, TERMINATED_PREFIX, '1');
        },

        emitSessionEnded: function($injector) {
            var $rootScope = $injector.get('$rootScope');
            var $timeout = $injector.get('$timeout');
            $rootScope.$broadcast('guacPamSessionEnded');
            // indexController may register after client .run — retry briefly.
            $timeout(function() { $rootScope.$broadcast('guacPamSessionEnded'); }, 0);
            $timeout(function() { $rootScope.$broadcast('guacPamSessionEnded'); }, 250);
        },

        syncLaunchContext: function($window, $location, pamModeService) {
            if (!pamModeService.isPamMode()) return;
            var launch = launchTokenFromUrl($location, $window);
            var previous = storageGet($window, LAUNCH_KEY);
            if (launch) {
                if (previous && launch !== previous) {
                    storageRemove($window, terminatedKeyForLaunch(previous));
                    storageRemove($window, TERMINATED_PREFIX);
                    storageRemove($window, TUNNEL_UUID_KEY);
                }
                storageSet($window, LAUNCH_KEY, launch);
            }
        },

        installIndexGuards: function($injector) {
            var $rootScope = $injector.get('$rootScope');
            var $location = $injector.get('$location');
            var $timeout = $injector.get('$timeout');
            var pamModeService = $injector.get('pamModeService');
            var $window = $injector.get('$window');

            var guardTerminated = function guardTerminated() {
                if (!pamModeService.isPamMode()) return;
                if (!pamSessionTerminate.isMarked($window)) return;
                pamSessionTerminate.emitSessionEnded($injector);
            };

            pamSessionTerminate.syncLaunchContext($window, $location, pamModeService);
            guardTerminated();
            $timeout(guardTerminated, 0);
            $timeout(guardTerminated, 300);

            $rootScope.$on('guacPamSessionEnded', function pamSessionEndedPersisted() {
                var launch = storageGet($window, LAUNCH_KEY) || launchTokenFromUrl($location, $window);
                pamSessionTerminate.markTerminated($window, launch);
            });

            $rootScope.$on('$locationChangeStart', function blockReconnect(event, next) {
                if (!pamModeService.isPamMode() || !pamSessionTerminate.isMarked($window))
                    return;
                if (next && (next.indexOf('/client/') !== -1 || next.indexOf('%2Fclient%2F') !== -1)) {
                    event.preventDefault();
                    pamSessionTerminate.emitSessionEnded($injector);
                }
            });

            $rootScope.$on('$locationChangeSuccess', guardTerminated);
        },

        attachClientHooks: function(managedClient, $injector) {
            if (!managedClient || !managedClient.tunnel) return;

            var pamModeService = $injector.get('pamModeService');
            var $rootScope = $injector.get('$rootScope');
            var $window = $injector.get('$window');
            var $interval = $injector.get('$interval');
            var ManagedClientState = $injector.get('ManagedClientState');
            var authenticationService = $injector.get('authenticationService');

            if (!pamModeService.isPamMode()) return;
            if (managedClient.__pamTerminateHooks) return;
            managedClient.__pamTerminateHooks = true;

            var connectedAt = null;
            var wasConnected = false;
            var seenInActiveList = false;
            var missingPolls = 0;
            var finishing = false;

            var markConnected = function markConnected() {
                wasConnected = true;
                if (!connectedAt) connectedAt = Date.now();
            };

            if (managedClient.clientState &&
                managedClient.clientState.connectionState === ManagedClientState.ConnectionState.CONNECTED) {
                markConnected();
            }

            var stopStateWatch = $rootScope.$watch(
                function() {
                    return managedClient.clientState && managedClient.clientState.connectionState;
                },
                function(state) {
                    if (state === ManagedClientState.ConnectionState.CONNECTED) {
                        markConnected();
                    }
                }
            );

            var finish = function finish() {
                if (finishing) return;
                finishing = true;
                if (stopStateWatch) stopStateWatch();
                var launch = storageGet($window, LAUNCH_KEY);
                pamSessionTerminate.markTerminated($window, launch);
                try {
                    if (managedClient.client)
                        managedClient.client.disconnect();
                } catch (e) { /* already down */ }
                try {
                    if (managedClient.tunnel && managedClient.tunnel.disconnect)
                        managedClient.tunnel.disconnect();
                } catch (e2) { /* already down */ }
                pamSessionTerminate.emitSessionEnded($injector);
            };

            var priorTunnelError = managedClient.tunnel.onerror;
            managedClient.tunnel.onerror = function tunnelError(status) {
                if (priorTunnelError) priorTunnelError(status);
                if (!pamModeService.isPamMode()) return;
                if (wasConnected || (status && status.code === SESSION_CLOSED))
                    $rootScope.$evalAsync(finish);
            };

            var priorTunnelState = managedClient.tunnel.onstatechange;
            managedClient.tunnel.onstatechange = function tunnelStateChanged(state) {
                if (priorTunnelState) priorTunnelState(state);
                if (!pamModeService.isPamMode()) return;
                if (typeof Guacamole === 'undefined') return;
                if (state === Guacamole.Tunnel.State.OPEN) {
                    markConnected();
                    return;
                }
                if (state !== Guacamole.Tunnel.State.CLOSED) return;
                if (!wasConnected) return;
                $rootScope.$evalAsync(finish);
            };

            var priorClientError = managedClient.client.onerror;
            managedClient.client.onerror = function clientError(status) {
                if (priorClientError) priorClientError(status);
                if (!pamModeService.isPamMode()) return;
                if (wasConnected || (status && status.code === SESSION_CLOSED))
                    $rootScope.$evalAsync(finish);
            };

            var priorUuid = managedClient.tunnel.onuuid;
            managedClient.tunnel.onuuid = function tunnelUuid(uuid) {
                if (priorUuid) priorUuid(uuid);
                storageSet($window, TUNNEL_UUID_KEY, uuid);
            };

            var pollStop = $interval(function pollActiveConnections() {
                if (!pamModeService.isPamMode()) return;
                var uuid = storageGet($window, TUNNEL_UUID_KEY);
                if (!uuid) return;

                var state = managedClient.clientState.connectionState;
                if (state === ManagedClientState.ConnectionState.CONNECTED && !connectedAt)
                    connectedAt = Date.now();

                if (state !== ManagedClientState.ConnectionState.CONNECTED)
                    return;

                var pastGrace = connectedAt && (Date.now() - connectedAt) >= CONNECT_GRACE_MS;

                authenticationService.request({
                    method: 'GET',
                    url: 'api/session/data/postgresql/activeConnections',
                }).then(function activeList(res) {
                    var body = res && res.data;
                    if (activeMapHasTunnel(body, uuid)) {
                        seenInActiveList = true;
                        missingPolls = 0;
                        return;
                    }
                    if (!pastGrace) return;
                    if (!seenInActiveList) return;
                    missingPolls += 1;
                    if (missingPolls >= 1)
                        $rootScope.$evalAsync(finish);
                }, angular.noop);
            }, POLL_MS);

            $rootScope.$on('$destroy', function() {
                if (pollStop) $interval.cancel(pollStop);
            });
        },
    };
})();