const { mergeWithRules } = require("webpack-merge");
const singleSpaDefaults = require("webpack-config-single-spa");

module.exports = (webpackConfigEnv = {}, argv) => {
  const defaultConfig = singleSpaDefaults({
    orgName: "tb",
    projectName: "shared",
    webpackConfigEnv,
    argv,
    outputSystemJS: false,
  });

  // Configure HTTPS server options if env vars are provided
  const fs = require("fs");
  const sslKeyPath = process.env.SSL_KEY_FILE || "/opt/key.pem";
  const sslCertPath = process.env.SSL_CRT_FILE || "/opt/certificate.pem";

  /** @type {import('webpack-dev-server').Configuration['server'] | undefined} */
  let server;
  try {
    const key = fs.readFileSync(sslKeyPath);
    const cert = fs.readFileSync(sslCertPath);
    server = {
      type: "https",
      options: { key, cert },
    };
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(
      `HTTPS requested but certificates not readable at key: ${sslKeyPath}, cert: ${sslCertPath}. Falling back to HTTP.`
    );
    server = { type: "http" };
  }

  return mergeWithRules({
    module: {
      rules: {
        test: "match",
        use: "replace",
      },
    },
  })(defaultConfig, {
    entry: "./src/tb-shared.js",
    optimization: {
      usedExports: true,
      minimize: true,
    },
    devServer: {
      server,
      port:8080,
      host: "0.0.0.0",
      client: {
        webSocketURL: {
          hostname: "0.0.0.0",
          port: 8080,
        },
      },
      devMiddleware: {
        // Ensure .mjs is served with the correct MIME type for ESM
        mimeTypes: {
          "text/javascript": ["mjs"],
        },
      },
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods":
          "GET, POST, PUT, DELETE, PATCH, OPTIONS",
        "Access-Control-Allow-Headers":
          "X-Requested-With, content-type, Authorization",
        "X-Frame-Options": "DENY",
        "Content-Security-Policy":
          "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' *; style-src 'self' 'unsafe-inline' *; img-src 'self' data: *; font-src 'self' *; connect-src *; frame-src *; object-src 'none'; frame-ancestors 'none'",
      },
      allowedHosts: "all",
      hot: true,
      historyApiFallback: true,
    },

    module: {
      rules: [
        {
          test: /\.css$/i,
          exclude: /\.module\.css$/i,
          use: [
            require.resolve("style-loader", {
              paths: [require.resolve("webpack-config-single-spa")],
            }),
            require.resolve("css-loader", {
              paths: [require.resolve("webpack-config-single-spa")],
            }),
            "postcss-loader",
          ],
        },
        {
          test: /\.module\.css$/i,
          use: [
            require.resolve("style-loader", {
              paths: [require.resolve("webpack-config-single-spa")],
            }),
            {
              loader: require.resolve("css-loader", {
                paths: [require.resolve("webpack-config-single-spa")],
              }),
              options: {
                modules: true,
              },
            },
            "postcss-loader",
          ],
        },
        {
          test: /\.(png|jpe?g|gif|svg)$/i,
          type: "asset/resource",
        },
      ],
    },

    // Externalize React to prevent multiple React instances
    externals: {
      react: "react",
      "react-dom/client": "react-dom/client",
      "react-dom": "react-dom",
      "react/jsx-runtime": "react/jsx-runtime",
      "@tb/chatBot-ui": "@tb/chatBot-ui",
    },

    // Shared lib is intentionally one large MFE chunk; default 244 KiB always warns.
    performance: {
      maxEntrypointSize: 6 * 1024 * 1024,
      maxAssetSize: 6 * 1024 * 1024,
    },
  });
};
