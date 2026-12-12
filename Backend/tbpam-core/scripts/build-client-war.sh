#!/usr/bin/env bash
# Intent: Maven guacamole.war -> client/tbPAM.war + SFTP scan gate + session-terminate patch
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-21-openjdk-amd64}"
cd "$ROOT/client/guacamole-common-js"
if [[ ! -f node/node_modules/npm/bin/npx-cli.js ]]; then
  echo "Installing frontend-maven-plugin node/npm for guacamole-common-js..."
  mvn -q com.github.eirslett:frontend-maven-plugin:1.12.1:install-node-and-npm
fi

cd "$ROOT/client"
mvn -pl guacamole -am clean package -DskipTests -Dmaven.javadoc.skip=true -Dapache.rat.skip=true
cp guacamole/target/guacamole-*.war "$ROOT/client/tbPAM.war"
"$ROOT/client/extensions/sftp-scan-gate/build-and-patch-war.sh"
"$ROOT/scripts/patch-tbpam-war.sh"
echo "Built $ROOT/client/tbPAM.war"