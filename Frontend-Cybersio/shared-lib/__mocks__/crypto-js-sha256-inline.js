// Simple mock for crypto-js/sha256
module.exports = {
  default: jest.fn(() => ({
    toString: jest.fn(() => 'mocked-hash')
  }))
};
