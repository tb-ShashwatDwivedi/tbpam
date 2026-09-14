const { merge } = require("webpack-merge");
const singleSpaDefaults = require("webpack-config-single-spa");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const CopyWebpackPlugin = require("copy-webpack-plugin");
const fs = require('fs');
const path = require('path');

// Read config.json to get general config
const configPath = path.join(__dirname, 'public', 'config.json');
const configContent = fs.readFileSync(configPath, 'utf8');
const config = JSON.parse(configContent);

// Read microfrontends.json to get microfrontend URLs
const mfePath = path.join(__dirname, 'public', 'microfrontends.json');
const mfeContent = fs.readFileSync(mfePath, 'utf8');
const mfe = JSON.parse(mfeContent);

module.exports = (webpackConfigEnv, argv) => {
  const orgName = "tb";
  const defaultConfig = singleSpaDefaults({
    orgName,
    projectName: "root-config",
    webpackConfigEnv,
    argv,
    disableHtmlGeneration: true,
  });

  // Configure HTTPS server options if env vars are provided
  const sslKeyPath = process.env.SSL_KEY_FILE || '/opt/key.pem';
  const sslCertPath = process.env.SSL_CRT_FILE || '/opt/certificate.pem';

  /** @type {import('webpack-dev-server').Configuration['server'] | undefined} */
  let server;

  try {
    const key = fs.readFileSync(sslKeyPath);
    const cert = fs.readFileSync(sslCertPath);
    server = {
      type: 'https',
      options: {
        key,
        cert,
      },
    };
  } catch (err) {
    // Fall back to HTTP if certs are not readable; log a concise message
    // eslint-disable-next-line no-console
    console.warn(`HTTPS requested but certificates not readable at key: ${sslKeyPath}, cert: ${sslCertPath}. Falling back to HTTP.`);
    server = { type: 'http' };
  }

  return merge(defaultConfig, {
    devServer: {
      server,
      port: 9000,
      devMiddleware: {
        // Ensure .mjs is served with the correct MIME type for ESM
        mimeTypes: {
          'text/javascript': ['mjs']
        }
      },
      host: '0.0.0.0',
      client: {
        webSocketURL: {
          hostname: '0.0.0.0',
          port: 9000,
        },
      },
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, PATCH, OPTIONS",
        "Access-Control-Allow-Headers": "X-Requested-With, content-type, Authorization",
        "X-Frame-Options": "DENY",
        "Content-Security-Policy": "default-src * 'unsafe-inline' 'unsafe-eval' data: blob:; script-src * 'unsafe-inline' 'unsafe-eval' data: blob:; connect-src * 'unsafe-inline' data: blob:; style-src * 'unsafe-inline' data: blob:; object-src 'none'; frame-ancestors 'none'"
      },
      allowedHosts: "all",
      hot: true,
      historyApiFallback: true,
    },

    plugins: [
      new HtmlWebpackPlugin({
        inject: false,
        template: "src/index.ejs",
        templateParameters: {
          isLocal: webpackConfigEnv && webpackConfigEnv.isLocal,
          orgName,
          TB_CYBERSIO_PLATFORM_SHARED_URL: mfe.TB_CYBERSIO_PLATFORM_SHARED_URL,
          TB_SIEM_UI_URL: mfe.TB_SIEM_UI_URL,
          TB_PAM_UI_URL: mfe.TB_PAM_UI_URL,
          TB_RBAC_URL: mfe.TB_RBAC_URL,
          TB_VA_URL: mfe.TB_VA_URL,
          TB_ROOT_CONTAINER_CYBERSIO_URL: mfe.TB_ROOT_CONTAINER_CYBERSIO_URL,
          TB_ROOT_CONFIG_URL: mfe.TB_ROOT_CONFIG_URL,
          TB_UEBA_UI_URL: mfe.TB_UEBA_UI_URL,
          TB_SYSLOG_UI_URL: mfe.TB_SYSLOG_UI_URL,
          TB_IAM_UI_URL: mfe.TB_IAM_UI_URL,
          TB_IAMUSER_UI_URL: mfe.TB_IAMUSER_UI_URL,
          TB_NAC_UI_URL: mfe.TB_NAC_UI_URL,
          TB_SOAR_UI_URL: mfe.TB_SOAR_UI_URL,
          TB_PATCH_UI_URL: mfe.TB_PATCH_UI_URL,
          TB_THIRD_PARTY_UI_URL: mfe.TB_THIRD_PARTY_UI_URL,
          TB_CYBERSIO_UI_URL: mfe.TB_CYBERSIO_UI_URL,
          TB_CHATBOT_UI_URL: mfe.TB_CHATBOT_UI_URL,
          TB_PATCHMANAGER_UI_URL: mfe.TB_PATCHMANAGER_UI_URL,
          // pass non-MFE config for potential future use
          CONFIG: config,
        },
      }),
      new CopyWebpackPlugin({
        patterns: [
          {
            from: "public/config.json",
            to: "config.json"
          },
          {
            from: "public/map/world-110m.json",
            to: "map/world-110m.json"
          },
          {
            from: "public/microfrontends.json",
            to: "microfrontends.json"
          },
          {
            from: "public/ha-resolve.js",
            to: "ha-resolve.js"
          },
          {
            from: "react@18.3.1/**",
            context: "public",
            noErrorOnMissing: true,
          },
          {
            from: "react-dom@18.3.1/**",
            context: "public",
            noErrorOnMissing: true,
          },
          { from: "scheduler@*/**", context: "public", noErrorOnMissing: true },
          {
            from: "vendor/**",
            context: "public",
            noErrorOnMissing: true,
          },
          {
            from: "public/favicon.ico",
            to: "favicon.ico",
            noErrorOnMissing: true
          },
          {
            from: "public/favicon-tb.ico",
            to: "favicon-tb.ico",
            noErrorOnMissing: true
          },
          {
            from: "public/logo.png",
            to: "logo.png",
            noErrorOnMissing: true
          },
          {
            from: "public/location.png",
            to: "location.png",
            noErrorOnMissing: true
          },
        ]
      }),
    ],
  });
};
