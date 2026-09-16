const axios = require('axios');
const config = require('../config/config');

/**
 * Simple test utility to verify gateway functionality
 */
class GatewayTester {
  constructor(baseUrl = `http://localhost:${config.port}`) {
    this.baseUrl = baseUrl;
  }

  /**
   * Test gateway health endpoint
   */
  async testHealth() {
    try {
      const response = await axios.get(`${this.baseUrl}/api/v1/health`);
      console.log('✅ Gateway health check passed:', response.data.status);
      return true;
    } catch (error) {
      console.error('❌ Gateway health check failed:', error.message);
      return false;
    }
  }

  /**
   * Test gateway root endpoint
   */
  async testRoot() {
    try {
      const response = await axios.get(`${this.baseUrl}/`);
      console.log('✅ Gateway root endpoint passed:', response.data.service);
      return true;
    } catch (error) {
      console.error('❌ Gateway root endpoint failed:', error.message);
      return false;
    }
  }

  /**
   * Test API documentation endpoint
   */
  async testDocs() {
    try {
      const response = await axios.get(`${this.baseUrl}/api/docs`);
      console.log('✅ API documentation endpoint passed');
      return true;
    } catch (error) {
      console.error('❌ API documentation endpoint failed:', error.message);
      return false;
    }
  }

  /**
   * Test service health check
   */
  async testServiceHealth(serviceName) {
    try {
      const response = await axios.get(`${this.baseUrl}/api/v1/health/${serviceName}`);
      console.log(`✅ Service health check for ${serviceName} passed:`, response.data.status);
      return true;
    } catch (error) {
      console.error(`❌ Service health check for ${serviceName} failed:`, error.message);
      return false;
    }
  }

  /**
   * Run all tests
   */
  async runAllTests() {
    console.log('🧪 Running Gateway Tests...\n');

    const tests = [
      { name: 'Gateway Health', test: () => this.testHealth() },
      { name: 'Gateway Root', test: () => this.testRoot() },
      { name: 'API Documentation', test: () => this.testDocs() },
      { name: 'RBAC Service Health', test: () => this.testServiceHealth('rbac') },
      { name: 'User Service Health', test: () => this.testServiceHealth('user') },
      { name: 'Notification Service Health', test: () => this.testServiceHealth('notification') },
      { name: 'File Service Health', test: () => this.testServiceHealth('file') }
    ];

    let passed = 0;
    let failed = 0;

    for (const { name, test } of tests) {
      try {
        const result = await test();
        if (result) {
          passed++;
        } else {
          failed++;
        }
      } catch (error) {
        console.error(`❌ ${name} test error:`, error.message);
        failed++;
      }
    }

    console.log(`\n📊 Test Results: ${passed} passed, ${failed} failed`);
    return failed === 0;
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  const tester = new GatewayTester();
  tester.runAllTests()
    .then(success => {
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      console.error('Test runner error:', error);
      process.exit(1);
    });
}

module.exports = GatewayTester;
