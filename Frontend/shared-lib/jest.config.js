module.exports = {
  rootDir: "src",
  testEnvironment: "jsdom",
  transform: {
    "^.+\\.(j|t)sx?$": "babel-jest",
  },
  moduleNameMapper: {
    "\\.(css|less|scss|sass)$": "identity-obj-proxy",
    "\\.(jpg|jpeg|png|gif|eot|otf|webp|svg|ttf|woff|woff2|mp4|webm|wav|mp3|m4a|aac|oga)$": "identity-obj-proxy",
    "single-spa-react/parcel": "single-spa-react/lib/cjs/parcel.cjs",
    "^@/(.*)$": "<rootDir>/$1",
    // Mock problematic ES module dependencies
    "^axios$": "<rootDir>/../__mocks__/axios-inline.js",
    "^exceljs$": "<rootDir>/../__mocks__/exceljs-inline.js",
    "^file-saver$": "<rootDir>/../__mocks__/file-saver-inline.js",
    "^crypto-js/sha256$": "<rootDir>/../__mocks__/crypto-js-sha256-inline.js",
    "^crypto-js$": "<rootDir>/../__mocks__/crypto-js-inline.js",
    "^@radix-ui/react-icons$": "<rootDir>/../__mocks__/radix-ui-icons-inline.js",
    "^../themes/default$": "<rootDir>/../__mocks__/themes-default-inline.js",
    "^../themes/commonStyle$": "<rootDir>/../__mocks__/themes-commonStyle-inline.js",
    "^../config/Config$": "<rootDir>/../__mocks__/config-Config-inline.js",
  },
  setupFilesAfterEnv: ["<rootDir>/../test-setup.js"],
  collectCoverageFrom: [
    "**/*.{js,jsx}",
    "!**/node_modules/**",
    "!**/coverage/**",
    "!**/*.config.js",
    "!**/index.js",
    "!**/test-setup.js"
  ],
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70
    }
  },
  testMatch: [
    "<rootDir>/**/__tests__/**/*.{js,jsx}",
    "<rootDir>/**/*.{test,spec}.{js,jsx}"
  ],
  testPathIgnorePatterns: [
    "/node_modules/",
    "/coverage/"
  ],
  transformIgnorePatterns: [
    "node_modules/(?!(axios|exceljs|file-saver|crypto-js)/)"
  ],
  moduleFileExtensions: ["js", "jsx", "json"],
  verbose: true,
  clearMocks: true,
  restoreMocks: true
};
