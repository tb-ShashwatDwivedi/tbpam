const axios = require('axios');
const logger = require('../src/utils/logger');

/**
 * Initialize TBSIEM-specific RBAC policies
 * This script adds the necessary policies for TBSIEM routes to the RBAC service
 */

const RBAC_SERVICE_URL = 'http://localhost:8081';

/**
 * Add TBSIEM policies to the RBAC service
 */
async function initializeTbsiemPolicies() {
  console.log('🚀 Initializing TBSIEM RBAC Policies\n');
  
  try {
    // Test RBAC service connectivity
    console.log('Testing RBAC service connectivity...');
    const healthResponse = await axios.get(`${RBAC_SERVICE_URL}/api/docs`, {
      timeout: 5000
    });
    console.log('✅ RBAC service is healthy\n');
    
    // Define TBSIEM-specific policies
    const tbsiemPolicies = [
      // User role policies (read-only access)
      {
        subject: 'user',
        object: '/tbsiem/*',
        action: 'GET',
        effect: 'allow'
      },
      
      // Admin role policies (full access)
      {
        subject: 'admin',
        object: '/tbsiem/*',
        action: 'GET|POST|PUT|PATCH|DELETE',
        effect: 'allow'
      }
    ];
    
    console.log('Adding TBSIEM policies...');
    
    for (const policy of tbsiemPolicies) {
      try {
        const response = await axios.post(`${RBAC_SERVICE_URL}/api/v1/rbac/permissions`, {
          subject: policy.subject,
          object: policy.object,
          action: policy.action,
          effect: policy.effect
        }, {
          timeout: 10000
        });
        
        console.log(`✅ Added policy: ${policy.subject} -> ${policy.object} -> ${policy.action}`);
      } catch (error) {
        if (error.response?.status === 409) {
          console.log(`⚠️  Policy already exists: ${policy.subject} -> ${policy.object} -> ${policy.action}`);
        } else {
          console.log(`❌ Failed to add policy: ${policy.subject} -> ${policy.object} -> ${policy.action}`);
          console.log(`   Error: ${error.response?.data?.error || error.message}`);
        }
      }
    }
    
    console.log('\n🔍 Verifying policies...');
    
    // Verify policies were added
    for (const policy of tbsiemPolicies) {
      try {
        const testResponse = await axios.post(`${RBAC_SERVICE_URL}/api/v1/auth/check`, {
          subject: policy.subject,
          object: '/tbsiem/cloudSecurity/awsAggs',
          action: policy.action.includes('GET') ? 'GET' : 'POST'
        }, {
          timeout: 5000
        });
        
        const result = testResponse.data.authorized;
        const statusIcon = result ? '✅' : '❌';
        console.log(`${statusIcon} Policy verification: ${policy.subject} -> ${policy.object} -> ${policy.action.includes('GET') ? 'GET' : 'POST'} = ${result}`);
      } catch (error) {
        console.log(`❌ Policy verification failed: ${policy.subject} -> ${policy.object}`);
        console.log(`   Error: ${error.response?.data?.error || error.message}`);
      }
    }
    
    console.log('\n✨ TBSIEM policies initialization completed!');
    
  } catch (error) {
    console.error('❌ Failed to initialize TBSIEM policies:', error.message);
    
    if (error.code === 'ECONNREFUSED') {
      console.error('💡 Make sure the RBAC service is running on port 8081');
    }
    
    process.exit(1);
  }
}

/**
 * Test TBSIEM policies with sample requests
 */
async function testTbsiemPolicies() {
  console.log('\n🧪 Testing TBSIEM Policies\n');
  
  const testCases = [
    {
      name: 'User GET access to TBSIEM',
      subject: 'user',
      object: '/tbsiem/cloudSecurity/awsAggs',
      action: 'GET',
      expectedResult: true
    },
    {
      name: 'User POST access to TBSIEM (should be denied)',
      subject: 'user',
      object: '/tbsiem/cloudSecurity/awsAggs',
      action: 'POST',
      expectedResult: false
    },
    {
      name: 'Admin GET access to TBSIEM',
      subject: 'admin',
      object: '/tbsiem/cloudSecurity/awsAggs',
      action: 'GET',
      expectedResult: true
    },
    {
      name: 'Admin POST access to TBSIEM',
      subject: 'admin',
      object: '/tbsiem/cloudSecurity/awsAggs',
      action: 'POST',
      expectedResult: true
    },
    {
      name: 'Admin DELETE access to TBSIEM',
      subject: 'admin',
      object: '/tbsiem/download/csv/history/123',
      action: 'DELETE',
      expectedResult: true
    },
    {
      name: 'User DELETE access to TBSIEM (should be denied)',
      subject: 'user',
      object: '/tbsiem/download/csv/history/123',
      action: 'DELETE',
      expectedResult: false
    }
  ];
  
  for (const testCase of testCases) {
    try {
      const response = await axios.post(`${RBAC_SERVICE_URL}/api/v1/auth/check`, {
        subject: testCase.subject,
        object: testCase.object,
        action: testCase.action
      }, {
        timeout: 5000
      });
      
      const result = response.data.authorized === testCase.expectedResult;
      const statusIcon = result ? '✅' : '❌';
      
      console.log(`${statusIcon} ${testCase.name}: ${response.data.authorized} (expected: ${testCase.expectedResult})`);
      
    } catch (error) {
      console.log(`❌ ${testCase.name}: Request failed - ${error.message}`);
    }
  }
}

/**
 * Main execution
 */
async function main() {
  try {
    await initializeTbsiemPolicies();
    await testTbsiemPolicies();
  } catch (error) {
    console.error('Script execution failed:', error.message);
    process.exit(1);
  }
}

// Run if this file is executed directly
if (require.main === module) {
  main();
}

module.exports = {
  initializeTbsiemPolicies,
  testTbsiemPolicies
};
