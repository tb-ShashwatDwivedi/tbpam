const path = require('path');
const webpack = require('webpack');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const nodeExternals = require('webpack-node-externals'); // ✅ add this

module.exports = {
  target: 'node',
  mode: process.env.WEBPACK_MODE || 'production',
  entry: './src/index.js',
  
  output: {
    filename: 'bundle.js',
    path: path.resolve(__dirname, 'dist'),
    clean: true,
    libraryTarget: 'commonjs2',
  },

  externalsPresets: { node: true },

  // ✅ Exclude node_modules from bundling
  externals: [nodeExternals()],

  ignoreWarnings: [
    /Critical dependency: the request of a dependency is an expression/,
    /Module not found: Error: Can't resolve 'encoding'/,
    /Can't resolve 'fs'/,
    /Can't resolve 'path'/,
  ],

  module: {
    rules: [
      {
        test: /\.node$/,
        loader: 'node-loader',
      },
      {
        test: /\.js$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: [
              ['@babel/preset-env', {
                targets: {
                  node: '18'
                },
                modules: 'commonjs'
              }]
            ],
            plugins: [
              '@babel/plugin-transform-class-properties',
              '@babel/plugin-transform-object-rest-spread'
            ]
          }
        }
      }
    ],
  },

  plugins: [
    new webpack.EnvironmentPlugin({
      NODE_ENV: process.env.NODE_ENV || 'production',
      LOG_TO_CONSOLE: process.env.LOG_TO_CONSOLE || 'true'
    }),
    new CopyWebpackPlugin({
      patterns: [
        { from: '.env', to: '.env', noErrorOnMissing: true, toType: 'file' },
        { from: 'config', to: 'config', noErrorOnMissing: true },
        { from: 'package.json', to: 'package.json', noErrorOnMissing: true }
      ]
    })
  ],

  optimization: {
    minimize: false,
    splitChunks: false,
    usedExports: false,
  },

  resolve: {
    extensions: ['.js', '.json'],
    alias: {
      '@': path.resolve(__dirname, 'src'),
    }
  },

  stats: {
    colors: true,
    modules: false,
    children: false,
    chunks: false,
    chunkModules: false,
    warnings: false
  },

  node: {
    __dirname: false,
    __filename: false,
    global: false
  },

  devtool: 'source-map'
};
