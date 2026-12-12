const path = require("path");
const webpack = require("webpack");
const { mergeWithRules } = require("webpack-merge");
const singleSpaDefaults = require("webpack-config-single-spa-react");

const pamSharedShim = path.resolve(__dirname, "src/platform-shared/pam-shim.js");

const resolveSharedOriginal = () => {
  try {
    return require.resolve("@tb/cybersio-platform-shared");
  } catch {
    return null;
  }
};

module.exports = (webpackConfigEnv = {}, argv) => {
  const isStandalone = webpackConfigEnv.standalone === "true";
  const sharedOriginalPath = isStandalone ? resolveSharedOriginal() : null;

  const defaultConfig = singleSpaDefaults({
    orgName: "tb",
    projectName: "pam-ui",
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
        // Fix ESM resolution for deps (e.g. canvg → @babel/runtime) under webpack 5
        {
          test: /\.m?js$/,
          include: /node_modules/,
          resolve: {
            fullySpecified: false,
          },
        },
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

    plugins: [
      new webpack.DefinePlugin({
        "process.env.PAM_SESSION_GATEWAY_ENABLED": JSON.stringify(
          process.env.PAM_SESSION_GATEWAY_ENABLED ?? "true",
        ),
      }),
    ],

    resolve: {
      alias: {
        "@tb/cybersio-platform-shared": pamSharedShim,
        ...(sharedOriginalPath
          ? { "@tb/cybersio-shared-original": sharedOriginalPath }
          : {}),
      },
    },

    // Externalize React; platform shared is loaded at runtime via @tb/cybersio-shared-original
    externals: isStandalone
      ? {}
      : {
        react: "react",
        "react-dom": "react-dom",
        "react-dom/client": "react-dom/client",
        "react/jsx-runtime": "react/jsx-runtime",
        "@tb/cybersio-shared-original": "@tb/cybersio-platform-shared",
      },

    // Development server configuration
    devServer: {
      server,
      port: 8083,
      host: "0.0.0.0",
      client: {
        webSocketURL: {
          hostname: "0.0.0.0",
          port: 8083,
        },
      },
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, PATCH, OPTIONS",
        "Access-Control-Allow-Headers": "X-Requested-With, content-type, Authorization",
        "Content-Security-Policy": "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; connect-src *; script-src 'self' 'unsafe-inline' 'unsafe-eval' *; style-src 'self' 'unsafe-inline' *; img-src 'self' data: blob: *; font-src 'self' data: *;"
      },
      allowedHosts: "all",
      hot: true,
      historyApiFallback: true,
    }
  });

  return finalConfig;
};
