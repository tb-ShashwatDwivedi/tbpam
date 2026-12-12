/*
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

package com.tbpam.pam;

import javax.inject.Inject;
import javax.inject.Singleton;
import javax.servlet.http.HttpServletRequest;
import org.apache.guacamole.GuacamoleException;
import org.apache.guacamole.GuacamoleUnauthorizedException;
import org.apache.guacamole.net.GuacamoleTunnel;
import org.apache.guacamole.net.InetGuacamoleSocket;
import org.apache.guacamole.net.SimpleGuacamoleTunnel;
import org.apache.guacamole.protocol.ConfiguredGuacamoleSocket;
import org.apache.guacamole.protocol.GuacamoleClientInformation;
import org.apache.guacamole.protocol.GuacamoleConfiguration;
import org.apache.guacamole.servlet.GuacamoleHTTPTunnelServlet;
import org.apache.guacamole.tunnel.TunnelRequest;
import org.apache.guacamole.tunnel.http.HTTPTunnelRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * PAM launch-grant tunnel endpoint. Does not require a Guacamole authToken.
 */
@Singleton
public class PamLaunchTunnelServlet extends GuacamoleHTTPTunnelServlet {

    private static final Logger logger = LoggerFactory.getLogger(PamLaunchTunnelServlet.class);

  private static final String PAM_LAUNCH_GRANT_PARAM = "pam_launch_grant";

    @Inject
    private PamLaunchGrantDao grantDao;

    @Inject
    private PamLaunchConnectionLoader connectionLoader;

    @Override
    protected GuacamoleTunnel doConnect(HttpServletRequest request) throws GuacamoleException {

        HTTPTunnelRequest tunnelRequest = new HTTPTunnelRequest(request);

        String grant = tunnelRequest.getParameter(PAM_LAUNCH_GRANT_PARAM);
        if (grant == null || grant.isBlank()) {
            grant = request.getHeader("X-PAM-Launch-Grant");
        }
        if (grant == null || grant.isBlank()) {
            throw new GuacamoleUnauthorizedException("PAM launch grant required");
        }

        String id = tunnelRequest.getIdentifier();
        String typeCode = tunnelRequest.getParameter(TunnelRequest.TYPE_PARAMETER);
        if (!"c".equalsIgnoreCase(typeCode)) {
            throw new GuacamoleUnauthorizedException("Only connection tunnels are supported");
        }

        int connectionId;
        try {
            connectionId = Integer.parseInt(id);
        }
        catch (NumberFormatException e) {
            throw new GuacamoleUnauthorizedException("Invalid connection identifier");
        }

        PamLaunchGrantRecord grantRecord = grantDao.consumeGrant(grant, connectionId, "ssh");
        if (grantRecord == null) {
            throw new GuacamoleUnauthorizedException("Invalid, expired, or already used launch grant");
        }

        GuacamoleConfiguration config = connectionLoader.loadConfiguration(grantRecord);

        GuacamoleClientInformation info = new GuacamoleClientInformation();
        Integer width = parseInt(tunnelRequest.getParameter(TunnelRequest.WIDTH_PARAMETER));
        Integer height = parseInt(tunnelRequest.getParameter(TunnelRequest.HEIGHT_PARAMETER));
        Integer dpi = parseInt(tunnelRequest.getParameter(TunnelRequest.DPI_PARAMETER));
        if (width != null) {
            info.setOptimalScreenWidth(width);
        }
        if (height != null) {
            info.setOptimalScreenHeight(height);
        }
        if (dpi != null) {
            info.setOptimalResolution(dpi);
        }
        info.setName(grantRecord.getUsername());

        ConfiguredGuacamoleSocket socket = new ConfiguredGuacamoleSocket(
                new InetGuacamoleSocket(
                        connectionLoader.getGuacdHostname(),
                        connectionLoader.getGuacdPort()),
                config,
                info);

        logger.info("PAM launch tunnel established for user={} pamSessionId={} connectionId={}",
                grantRecord.getUsername(), grantRecord.getPamSessionId(), connectionId);

        return new SimpleGuacamoleTunnel(socket);
    }

    private static Integer parseInt(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return Integer.parseInt(raw);
        }
        catch (NumberFormatException e) {
            return null;
        }
    }

}