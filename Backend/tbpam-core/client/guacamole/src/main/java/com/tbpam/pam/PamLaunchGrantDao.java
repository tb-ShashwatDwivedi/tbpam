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

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import javax.inject.Inject;
import javax.inject.Singleton;
import org.apache.guacamole.GuacamoleException;
import org.apache.guacamole.GuacamoleServerException;
import org.apache.guacamole.environment.Environment;
import org.apache.guacamole.properties.IntegerGuacamoleProperty;
import org.apache.guacamole.properties.StringGuacamoleProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Validates single-use PAM launch grants stored by tbPAM backend (pam_launch_grants).
 */
@Singleton
public class PamLaunchGrantDao {

    private static final Logger logger = LoggerFactory.getLogger(PamLaunchGrantDao.class);

    private static final StringGuacamoleProperty POSTGRESQL_HOSTNAME = new StringGuacamoleProperty() {
        @Override
        public String getName() { return "postgresql-hostname"; }
    };

    private static final IntegerGuacamoleProperty POSTGRESQL_PORT = new IntegerGuacamoleProperty() {
        @Override
        public String getName() { return "postgresql-port"; }
    };

    private static final StringGuacamoleProperty POSTGRESQL_DATABASE = new StringGuacamoleProperty() {
        @Override
        public String getName() { return "postgresql-database"; }
    };

    private static final StringGuacamoleProperty POSTGRESQL_USERNAME = new StringGuacamoleProperty() {
        @Override
        public String getName() { return "postgresql-username"; }
    };

    private static final StringGuacamoleProperty POSTGRESQL_PASSWORD = new StringGuacamoleProperty() {
        @Override
        public String getName() { return "postgresql-password"; }
    };

    private final Environment environment;

    @Inject
    public PamLaunchGrantDao(Environment environment) {
        this.environment = environment;
    }

    private Connection openConnection() throws GuacamoleException, SQLException {
        String host = environment.getProperty(POSTGRESQL_HOSTNAME, "localhost");
        int port = environment.getProperty(POSTGRESQL_PORT, 5432);
        String database = environment.getProperty(POSTGRESQL_DATABASE, "guacamole_db");
        String user = environment.getProperty(POSTGRESQL_USERNAME, "guacamole_user");
        String password = environment.getProperty(POSTGRESQL_PASSWORD, "");

        String url = String.format("jdbc:postgresql://%s:%d/%s", host, port, database);
        return DriverManager.getConnection(url, user, password);
    }

    private static String sha256Hex(String value) throws GuacamoleException {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        }
        catch (Exception e) {
            throw new GuacamoleServerException("Unable to hash launch grant", e);
        }
    }

    public PamLaunchGrantRecord consumeGrant(String grantSecret, int connectionId, String protocol)
            throws GuacamoleException {

        if (grantSecret == null || grantSecret.isBlank()) {
            return null;
        }

        String grantHash = sha256Hex(grantSecret);
        String proto = protocol == null ? "" : protocol.trim().toLowerCase();

        String sql = ""
                + "UPDATE pam_launch_grants g "
                + "SET consumed_at = NOW() "
                + "FROM pam_sessions s "
                + "WHERE g.grant_hash = ? "
                + "  AND g.consumed_at IS NULL "
                + "  AND g.expires_at > NOW() "
                + "  AND g.connection_id = ? "
                + "  AND g.protocol = ? "
                + "  AND s.id = g.pam_session_id "
                + "RETURNING g.pam_session_id::text, g.tenant_id, g.username";

        try (Connection conn = openConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {

            stmt.setString(1, grantHash);
            stmt.setInt(2, connectionId);
            stmt.setString(3, proto);

            boolean hasResult = stmt.execute();
            if (!hasResult || stmt.getResultSet() == null) {
                return null;
            }
            try (ResultSet rs = stmt.getResultSet()) {
                if (!rs.next()) {
                    return null;
                }

                PamLaunchGrantRecord record = new PamLaunchGrantRecord();
                record.setPamSessionId(rs.getString(1));
                record.setTenantId(rs.getString(2));
                record.setUsername(rs.getString(3));
                record.setConnectionId(connectionId);
                record.setProtocol(proto);

                updateSessionConnecting(conn, record.getPamSessionId());
                return record;
            }
        }
        catch (SQLException e) {
            logger.error("PAM launch grant validation failed: {}", e.getMessage());
            throw new GuacamoleServerException("Launch grant validation failed", e);
        }
    }

    private void updateSessionConnecting(Connection conn, String pamSessionId) throws SQLException {
        String sql = "UPDATE pam_sessions SET status = 'connecting', updated_at = NOW() WHERE id = ?::uuid";
        try (PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, pamSessionId);
            stmt.executeUpdate();
        }
    }

}