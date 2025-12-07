// test-reports-api.js
require('dotenv').config();
const axios = require('axios');

async function testReportsAPI() {
  console.log('📡 Testing Reports API Endpoint...\n');
  
  const API_URL = 'http://localhost:4000/api/report';
  const TEST_TOKEN = 'your-jwt-token-here'; // You need a valid JWT token
  
  try {
    console.log(`1. Testing GET ${API_URL}?limit=5`);
    
    const response = await axios.get(`${API_URL}?limit=5`, {
      headers: {
        'Authorization': `Bearer ${TEST_TOKEN}`
      }
    });
    
    console.log('   ✅ API Response Status:', response.status);
    console.log('   📦 Response Data:', JSON.stringify(response.data, null, 2));
    
    if (response.data.success) {
      console.log(`\n2. Report Count: ${response.data.data?.length || 0}`);
      console.log('   Pagination:', response.data.pagination);
      
      if (response.data.data && response.data.data.length > 0) {
        console.log('\n3. First Report Sample:');
        console.log('   Fields:', Object.keys(response.data.data[0]));
        console.log('   Data:', JSON.stringify(response.data.data[0], null, 2));
      }
    }
    
  } catch (error) {
    console.log('❌ API Error:');
    console.log('   Status:', error.response?.status);
    console.log('   Message:', error.response?.data?.error || error.message);
    console.log('   Headers sent:', error.config?.headers);
  }
}

// If you don't have axios installed, use this version:
async function testReportsAPISimple() {
  console.log('📡 Testing Reports API (simple version)...\n');
  
  // Get a valid JWT token first (login)
  console.log('1. Getting JWT token...');
  
  try {
    const loginResponse = await fetch('http://localhost:4000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: process.env.ADMIN_USER || 'admin@example.com',
        password: process.env.ADMIN_PASS || 'Admin@123'
      })
    });
    
    const loginData = await loginResponse.json();
    
    if (!loginData.success) {
      console.log('❌ Login failed:', loginData.error);
      return;
    }
    
    const token = loginData.token;
    console.log('   ✅ Got JWT token');
    
    // Test reports endpoint
    console.log('\n2. Testing /api/report endpoint...');
    const reportsResponse = await fetch('http://localhost:4000/api/report?limit=5', {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    const reportsData = await reportsResponse.json();
    console.log('   Status:', reportsResponse.status);
    console.log('   Response:', JSON.stringify(reportsData, null, 2));
    
  } catch (error) {
    console.log('❌ Error:', error.message);
  }
}

// Run the test
testReportsAPISimple();