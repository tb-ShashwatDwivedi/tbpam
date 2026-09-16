const path = require('path');
const webpack = require('webpack');
const CopyWebpackPlugin = require('copy-webpack-plugin');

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

  ignoreWarnings: [
    /Critical dependency: the request of a dependency is an expression/,
    /Can't resolve 'pg-native'/,
  ],

  module: {
    rules: [
      {
        test: /\.node$/,
        use: 'node-loader',
        include: /node_modules/,
      },
    ],
  },

  plugins: [
    new webpack.IgnorePlugin({
      resourceRegExp: /^pg-native$/,
    }),
    new webpack.EnvironmentPlugin({
      NODE_ENV: process.env.NODE_ENV || 'production',
    }),
    new CopyWebpackPlugin({
      patterns: [
        { from: '.env', to: '.env', noErrorOnMissing: true, toType: 'file' },
        { from: 'package.json', to: 'package.json', noErrorOnMissing: true },
        { from: 'src/docs/swagger', to: 'docs/swagger', noErrorOnMissing: true },
      ],
    }),
  ],

  optimization: {
    minimize: false,
    splitChunks: false,
  },

  resolve: {
    extensions: ['.js', '.json', '.node'],
  },

  stats: {
    colors: true,
    warnings: false,
  },

  node: {
    __dirname: false,
    __filename: false,
  },

  devtool: 'source-map',
};
