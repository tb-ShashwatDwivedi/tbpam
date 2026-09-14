const { mergeWithRules } = require("webpack-merge");
const singleSpaDefaults = require("webpack-config-single-spa-react");

module.exports = (webpackConfigEnv = {}, argv) => {
  const isStandalone = webpackConfigEnv.standalone === "true";

  const defaultConfig = singleSpaDefaults({
    orgName: "tb",
    projectName: "cybersio-ui",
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
    console.warn(`HTTPS requested but certificates not readable at key: ${sslKeyPath}, cert: ${sslCertPath}. Falling back to HTTP.`);
    server = { type: "http" };
  }

  // Use mergeWithRules so only CSS rules get replaced
  const finalConfig = mergeWithRules({
    module: {
      rules: {
        test: "match",
        use: "replace",
      },
    },
  })(defaultConfig, {
    module: {
      rules: [
        {
          test: /\.css$/i,
          exclude: /\.module\.css$/i, // Prevent double-processing of CSS modules
          use: [
            require.resolve("style-loader", {
              paths: [require.resolve("webpack-config-single-spa")],
            }),
            require.resolve("css-loader", {
              paths: [require.resolve("webpack-config-single-spa")],
            }),
            {
              loader: "postcss-loader",
              options: {
                postcssOptions: {
                  plugins: [
                    require("tailwindcss"),
                    require("autoprefixer"),
                  ],
                },
              },
            },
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
            {
              loader: "postcss-loader",
              options: {
                postcssOptions: {
                  plugins: [
                    require("tailwindcss"),
                    require("autoprefixer"),
                  ],
                },
              },
            },
          ],
        },
        {
          test: /\.(png|jpe?g|gif|svg)$/i,
          type: 'asset/resource',
        },
      ],
    },

    // resolve: {
    //   alias: {
    //     "@tb/cybersio-platform-shared": sharedLibUrl,
    //   },
    // },

    // Externalize React and shared package to prevent multiple React instances
    externals: isStandalone
      ? {}
      : {
        react: "react",
        "react-dom": "react-dom",
        "react-dom/client": "react-dom/client",
        "@tb/cybersio-platform-shared": "@tb/cybersio-platform-shared",
      },

    // Development server configuration
    devServer: {
      server,
      port: 8090,
      devMiddleware: {
        // Ensure .mjs is served with the correct MIME type for ESM
        mimeTypes: {
          'text/javascript': ['mjs']
        }
      },
      host: "0.0.0.0",
      client: {
        webSocketURL: {
          hostname: "0.0.0.0",
          port: 8090,
        },
      },
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, PATCH, OPTIONS",
        "Access-Control-Allow-Headers": "X-Requested-With, content-type, Authorization",
        "X-Frame-Options": "DENY",
        "Content-Security-Policy": "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; connect-src *; script-src 'self' 'unsafe-inline' 'unsafe-eval' *; style-src 'self' 'unsafe-inline' *; img-src 'self' data: blob: *; font-src 'self' data: *; frame-ancestors 'none'"
      },
      allowedHosts: "all",
      hot: true,
      historyApiFallback: true,
    },

    performance: {
      maxEntrypointSize: 512 * 1024,
      maxAssetSize: 512 * 1024,
    },
  });

  return finalConfig;
};
