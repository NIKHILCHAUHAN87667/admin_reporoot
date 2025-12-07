// icd-test-api/utils/auth.js
// Lightweight auth helper for ICD test API.
// Avoids depending on main app's User model; only provides getToken().

const fetch = require('node-fetch');

const TOKEN_URL = process.env.TOKEN_URL;
const ICD_CLIENT_ID = process.env.ICD_CLIENT_ID;
const ICD_CLIENT_SECRET = process.env.ICD_CLIENT_SECRET;

async function getToken() {
  if (!TOKEN_URL || !ICD_CLIENT_ID || !ICD_CLIENT_SECRET) {
    throw new Error('TOKEN_URL / ICD_CLIENT_ID / ICD_CLIENT_SECRET must be set in env');
  }

  const body = new URLSearchParams();
  body.append('grant_type', 'client_credentials');
  body.append('client_id', ICD_CLIENT_ID);
  body.append('client_secret', ICD_CLIENT_SECRET);

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    body,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    }
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Token endpoint returned ${res.status}: ${text}`);
  }

  const data = await res.json();
  if (!data.access_token) throw new Error('Invalid token response from TOKEN_URL');
  return data.access_token;
}

// Minimal middleware stub
function requireAuth(req, res, next) {
  return next();
}

module.exports = {
  getToken,
  requireAuth,
};
