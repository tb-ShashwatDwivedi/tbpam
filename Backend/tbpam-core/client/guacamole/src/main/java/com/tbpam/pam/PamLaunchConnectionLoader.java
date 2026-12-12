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

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.HashMap;
import java.util.Map;
import javax.inject.Inject;
import javax.inject.Singleton;
import org.apache.guacamole.GuacamoleException;
import org.apache.guacamole.GuacamoleServerException;
import org.apache.guacamole.environment.Environment;
import org.apache.guacamole.protocol.GuacamoleConfiguration;
import org.apache.guacamole.properties.IntegerGuacamoleProperty;
import org.apache.guacamole.properties.StringGuacamoleProperty;

@Singleton
public class PamLaunchConnectionLoader {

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

    private static final StringGuacamoleProperty GUACD_HOSTNAME = new StringGuacamoleProperty() {
        @Override
        public String getName() { return "guacd-hostname"; }
    };

    private static final IntegerGuacamoleProperty GUACD_PORT = new IntegerGuacamoleProperty() {
        @Override
        public String getName() { return "guacd-port"; }
    };

    private final Environment environment;

    @Inject
    public PamLaunchConnectionLoader(Environment environment) {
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

    public GuacamoleConfiguration loadConfiguration(PamLaunchGrantRecord grant)
            throws GuacamoleException {

        String protocolSql = ""
                + "SELECT protocol FROM guacamole_connection WHERE connection_id = ? LIMIT 1";

        String paramSql = ""
                + "SELECT parameter_name, parameter_value "
                + "FROM guacamole_connection_parameter WHERE connection_id = ?";

        try (Connection conn = openConnection()) {

            String protocol;
            try (PreparedStatement stmt = conn.prepareStatement(protocolSql)) {
                stmt.setInt(1, grant.getConnectionId());
                try (ResultSet rs = stmt.executeQuery()) {
                    if (!rs.next()) {
                        throw new GuacamoleServerException("Connection not found");
                    }
                    protocol = rs.getString(1);
                }
            }

            Map<String, String> parameters = new HashMap<>();
            try (PreparedStatement stmt = conn.prepareStatement(paramSql)) {
                stmt.setInt(1, grant.getConnectionId());
                try (ResultSet rs = stmt.executeQuery()) {
                    while (rs.next()) {
                        parameters.put(rs.getString(1), rs.getString(2));
                    }
                }
            }

            GuacamoleConfiguration config = new GuacamoleConfiguration();
            config.setProtocol(protocol);
            String connectionIdentifier = Integer.toString(grant.getConnectionId());
            config.setConnectionID(connectionIdentifier);

            for (Map.Entry<String, String> entry : parameters.entrySet()) {
                config.setParameter(entry.getKey(), entry.getValue());
            }

            // Match JDBC tunnel semantics for native command monitoring (see AbstractGuacamoleTunnelService).
            config.setParameter("asset-id", connectionIdentifier);
            config.setParameter("connection_session_id", grant.getPamSessionId());
            config.setParameter("session_id", grant.getPamSessionId());

            return config;
        }
        catch (SQLException e) {
            throw new GuacamoleServerException("Failed to load connection configuration", e);
        }
    }

    public String getGuacdHostname() throws GuacamoleException {
        return environment.getProperty(GUACD_HOSTNAME, "localhost");
    }

    public int getGuacdPort() throws GuacamoleException {
        return environment.getProperty(GUACD_PORT, 4822);
    }

}