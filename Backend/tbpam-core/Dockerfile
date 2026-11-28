# tbpam-core: Tomcat 9 / JDK17 / Guacamole. Single-stage is correct here —
# the .war is a checked-in pre-built artifact, no build-stage compilation happens.

FROM tomcat:9-jdk17-temurin-noble

ARG POSTGRESQL_JDBC_VERSION=42.7.4

ENV GUACAMOLE_HOME=/etc/guacamole
ENV LD_LIBRARY_PATH=/usr/local/lib
ENV DEBIAN_FRONTEND=noninteractive
ENV TOMCAT_HOME=/usr/local/tomcat
ENV CATALINA_HOME=/usr/local/tomcat

COPY system-packages-runtime.txt /tmp/system-packages-runtime.txt

RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    apt-get update && \
    apt-get install -y --no-install-recommends \
        $(grep -vE '^\s*(#|$)' /tmp/system-packages-runtime.txt | tr '\n' ' ') && \
    rm -f /tmp/system-packages-runtime.txt

COPY server/prebuilt/usr/ /usr/
RUN if [ -f /usr/local/sbin/guacd ]; then chmod +x /usr/local/sbin/guacd; fi && \
    echo "/usr/local/lib" > /etc/ld.so.conf.d/guacamole.conf && \
    echo "/usr/lib/x86_64-linux-gnu" >> /etc/ld.so.conf.d/guacamole.conf && \
    ldconfig 2>/dev/null || true

RUN mkdir -p \
    /etc/guacamole \
    /var/lib/guacamole/recordings \
    /var/lib/guacamole/scan-hold \
    /var/log/guacamole \
    /var/run/guacd \
    /usr/local/tomcat/.guacamole/lib \
    /usr/local/tomcat/ssl \
    && chmod 700 /var/lib/guacamole/scan-hold

# NOTE: keystore password hardcoded — preserved from original, needs remediation
# (see tracking ticket on secrets rotation).
RUN keytool -genkeypair \
    -alias tbpam \
    -keyalg RSA \
    -keysize 4096 \
    -storetype PKCS12 \
    -keystore /usr/local/tomcat/ssl/tbpam-keystore.p12 \
    -validity 3650 \
    -storepass ChangeMe@123 \
    -keypass ChangeMe@123 \
    -dname "CN=localhost, OU=TBPAM, O=Company, L=City, ST=State, C=IN" \
    && chmod 600 /usr/local/tomcat/ssl/tbpam-keystore.p12

COPY config/guacamole/ /etc/guacamole/

RUN mkdir -p /usr/local/tomcat/.guacamole/lib && \
    PG_JAR="/etc/guacamole/lib/postgresql.jar" && \
    MIN_JAR_BYTES=512000 && \
    is_valid_postgresql_jar() { \
        local f="$1"; \
        [ -f "$f" ] && [ ! -L "$f" ] && [ "$(stat -c%s "$f" 2>/dev/null || echo 0)" -ge "$MIN_JAR_BYTES" ]; \
    } && \
    if ! is_valid_postgresql_jar "$PG_JAR"; then \
        echo "postgresql.jar missing or invalid, attempting download..."; \
        wget -q --timeout=60 "https://repo1.maven.org/maven2/org/postgresql/postgresql/${POSTGRESQL_JDBC_VERSION}/postgresql-${POSTGRESQL_JDBC_VERSION}.jar" -O "$PG_JAR" || \
        curl -fsSL --connect-timeout 60 "https://repo1.maven.org/maven2/org/postgresql/postgresql/${POSTGRESQL_JDBC_VERSION}/postgresql-${POSTGRESQL_JDBC_VERSION}.jar" -o "$PG_JAR" || true; \
    fi && \
    if ! is_valid_postgresql_jar "$PG_JAR"; then \
        echo "ERROR: Valid postgresql.jar required (regular file, >= ${MIN_JAR_BYTES} bytes)."; \
        ls -la /etc/guacamole/lib/ 2>/dev/null || true; \
        exit 1; \
    fi && \
    cp "$PG_JAR" /usr/local/tomcat/.guacamole/lib/postgresql.jar && \
    cp "$PG_JAR" /usr/local/tomcat/lib/postgresql.jar && \
    if [ -f "/etc/guacamole/extensions/tbpam-auth-totp-1.6.0.jar" ]; then \
        rm -f "/etc/guacamole/extensions/tbpam-auth-totp-1.6.0.jar"; \
    fi && \
    echo "Available extensions:" && \
    ls -la /etc/guacamole/extensions/ 2>/dev/null || echo "No extensions found"

RUN rm -rf /usr/local/tomcat/webapps/*
# Always bake pam-session-terminate into the WAR at image build (admin kill → session-ended UI).
WORKDIR /opt/tbpam-core
# client/tbPAM.war must already include sftp-scan-gate (build-client-war.sh). Re-apply session-terminate here.
COPY client/tbPAM.war client/tbPAM.war
COPY frontend-patches/pam-session-terminate.js frontend-patches/pam-session-terminate.js
COPY scripts/patch-tbpam-war.sh scripts/patch-tbpam-war.sh
RUN chmod +x scripts/patch-tbpam-war.sh && ./scripts/patch-tbpam-war.sh
COPY client/tbPAM.war /usr/local/tomcat/webapps/tbPAM.war

COPY schema/ /opt/schema/

RUN cat > /usr/local/tomcat/conf/server.xml << 'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<Server port="8005" shutdown="SHUTDOWN">
    <Listener className="org.apache.catalina.startup.VersionLoggerListener"/>
    <Listener className="org.apache.catalina.core.AprLifecycleListener" SSLEngine="on"/>
    <Listener className="org.apache.catalina.core.JreMemoryLeakPreventionListener"/>
    <Listener className="org.apache.catalina.mbeans.GlobalResourcesLifecycleListener"/>
    <Listener className="org.apache.catalina.core.ThreadLocalLeakPreventionListener"/>

    <GlobalNamingResources>
        <Resource name="UserDatabase" auth="Container"
                  type="org.apache.catalina.UserDatabase"
                  description="User database that can be updated and saved"
                  factory="org.apache.catalina.users.MemoryUserDatabaseFactory"
                  pathname="conf/tomcat-users.xml"/>
    </GlobalNamingResources>

    <Service name="Catalina">
        <Connector port="8080" protocol="HTTP/1.1"
                   connectionTimeout="20000"
                   redirectPort="4003"
                   maxThreads="200"
                   acceptCount="100"/>

        <Connector port="4003" protocol="org.apache.coyote.http11.Http11NioProtocol"
                   SSLEnabled="true"
                   maxThreads="200"
                   scheme="https"
                   secure="true"
                   keystoreFile="/usr/local/tomcat/ssl/tbpam-keystore.p12"
                   keystorePass="ChangeMe@123"
                   keystoreType="PKCS12"
                   keyAlias="tbpam"
                   clientAuth="false"
                   sslProtocol="TLS"
                   sslEnabledProtocols="TLSv1.2,TLSv1.3"/>

        <Engine name="Catalina" defaultHost="localhost">
            <Realm className="org.apache.catalina.realm.LockOutRealm">
                <Realm className="org.apache.catalina.realm.UserDatabaseRealm"
                       resourceName="UserDatabase"/>
            </Realm>

            <Host name="localhost" appBase="webapps"
                  unpackWARs="true" autoDeploy="true"
                  deployOnStartup="true">
                <Valve className="org.apache.catalina.valves.AccessLogValve"
                       directory="logs"
                       prefix="localhost_access_log"
                       suffix=".txt"
                       pattern="%h %l %u %t &quot;%r&quot; %s %b"
                       rotatable="true"/>
            </Host>
        </Engine>
    </Service>
</Server>
EOF

RUN ls -la /etc/guacamole/ && \
    if [ ! -f "/etc/guacamole/guacamole.properties" ]; then \
        echo "WARNING: guacamole.properties not found in /etc/guacamole/"; \
    fi

COPY docker-entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -k -f https://localhost:4003/tbPAM || curl -f http://localhost:8080/tbPAM || exit 1

EXPOSE 8080 4003 4822
ENTRYPOINT ["/entrypoint.sh"]
