// Simple mock for crypto-js
module.exports = {
  AES: {
    encrypt: jest.fn(() => ({
      toString: jest.fn(() => 'mocked-encrypted')
    }))
  },
  enc: {
    Utf8: {
      parse: jest.fn(() => 'mocked-key')
    }
  },
  mode: {
    CBC: 'CBC'
  },
  pad: {
    Pkcs7: 'Pkcs7'
  }
};
