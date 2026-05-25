import path from 'path';
import { fileURLToPath } from 'url';
import CopyPlugin from 'copy-webpack-plugin';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default {
    target: 'node',
    mode: 'production',
    entry: './index.js',
    output: {
        filename: 'bundle.js',
        path: path.resolve(__dirname, 'dist'),
    },
    experiments: {
        outputModule: true,
    },
    resolve: {
        fallback: {
            "@swc/core": false,
            "@swc/wasm": false,
            "esbuild": false,
            "uglify-js": false
        }
    },
    optimization: {
        minimize: false,
    },
    module: {
        rules: [
            {
                test: /\.node$/,
                loader: 'node-loader',
            },
            {
                test: /\.d\.ts$/,
                use: 'ignore-loader'
            }
        ],
    },
    plugins: [
        new CopyPlugin({
            patterns: [
                {
                    from: path.resolve(__dirname, 'node_modules/pdfkit/js/data'),
                    to: path.resolve(__dirname, 'dist/data'),
                },
                {
                    from: path.resolve(__dirname, 'node_modules/@heroku/socksv5/lib/auth'),
                    to: path.resolve(__dirname, 'dist/lib/auth'),
                },
            ],
        }),
    ],
    externals: {
        'pg-native': 'commonjs pg-native',
        'pg-cloudflare': 'commonjs pg-cloudflare',
        '@swc/core': 'commonjs @swc/core',
        '@swc/wasm': 'commonjs @swc/wasm',
        'esbuild': 'commonjs esbuild',
        'uglify-js': 'commonjs uglify-js',
    }
}