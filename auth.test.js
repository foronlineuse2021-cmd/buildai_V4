/**
 * BuildAI Backend — Auth API Test
 * Run: node test/auth.test.js
 * Make sure the server is running first: npm start
 */

const BASE = 'http://localhost:3001/api';

let accessToken  = '';
let refreshToken = '';
const testEmail  = `test_${Date.now()}@buildai.test`;
const testPass   = 'TestPassword123';

async function req(method, path, body, token) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  return { status: res.status, data };
}

function pass(label) { console.log(`  \x1b[32m✓\x1b[0m ${label}`); }
function fail(label, info) { console.error(`  \x1b[31m✗\x1b[0m ${label}`, info || ''); process.exitCode = 1; }

async function run() {
  console.log('\n\x1b[36m⚡ BuildAI Auth API Tests\x1b[0m\n');

  // ── Health ──
  console.log('\x1b[33mHealth\x1b[0m');
  const health = await req('GET', '/health');
  health.status === 200 ? pass('GET /health → 200') : fail('GET /health', health);

  // ── Register ──
  console.log('\n\x1b[33mRegister\x1b[0m');

  const reg = await req('POST', '/auth/register', { name: 'Test User', email: testEmail, password: testPass });
  if (reg.status === 201 && reg.data.accessToken) {
    accessToken  = reg.data.accessToken;
    refreshToken = reg.data.refreshToken;
    pass('POST /auth/register → 201 with tokens');
  } else {
    fail('POST /auth/register', reg);
  }

  const regDup = await req('POST', '/auth/register', { name: 'Test User', email: testEmail, password: testPass });
  regDup.status === 409 ? pass('Duplicate email → 409') : fail('Duplicate email check', regDup);

  const regBad = await req('POST', '/auth/register', { name: 'x', email: 'bad', password: '123' });
  regBad.status === 400 ? pass('Invalid input → 400') : fail('Validation check', regBad);

  // ── Login ──
  console.log('\n\x1b[33mLogin\x1b[0m');

  const login = await req('POST', '/auth/login', { email: testEmail, password: testPass });
  if (login.status === 200 && login.data.accessToken) {
    accessToken  = login.data.accessToken;
    refreshToken = login.data.refreshToken;
    pass('POST /auth/login → 200 with tokens');
  } else {
    fail('POST /auth/login', login);
  }

  const loginBad = await req('POST', '/auth/login', { email: testEmail, password: 'WrongPass!' });
  loginBad.status === 401 ? pass('Wrong password → 401') : fail('Wrong password check', loginBad);

  // ── Protected: /me ──
  console.log('\n\x1b[33mProtected Routes\x1b[0m');

  const me = await req('GET', '/auth/me', null, accessToken);
  me.status === 200 && me.data.email === testEmail ? pass('GET /auth/me → 200 with user data') : fail('GET /auth/me', me);

  const meNoAuth = await req('GET', '/auth/me');
  meNoAuth.status === 401 ? pass('No token → 401') : fail('Auth guard check', meNoAuth);

  // ── Refresh ──
  console.log('\n\x1b[33mToken Refresh\x1b[0m');

  const ref = await req('POST', '/auth/refresh', { refreshToken });
  ref.status === 200 && ref.data.accessToken ? pass('POST /auth/refresh → 200 with new access token') : fail('POST /auth/refresh', ref);

  const refBad = await req('POST', '/auth/refresh', { refreshToken: 'invalid-token' });
  refBad.status === 401 ? pass('Invalid refresh token → 401') : fail('Invalid refresh token check', refBad);

  // ── Update Profile ──
  console.log('\n\x1b[33mProfile Update\x1b[0m');

  const upd = await req('PUT', '/auth/me', { name: 'Updated Name' }, accessToken);
  upd.status === 200 ? pass('PUT /auth/me → 200') : fail('PUT /auth/me', upd);

  // ── Logout ──
  console.log('\n\x1b[33mLogout\x1b[0m');

  const logout = await req('POST', '/auth/logout', { refreshToken });
  logout.status === 200 ? pass('POST /auth/logout → 200') : fail('POST /auth/logout', logout);

  // Refresh token should now be invalid
  const refAfterLogout = await req('POST', '/auth/refresh', { refreshToken });
  refAfterLogout.status === 401 ? pass('Refresh after logout → 401 (token revoked)') : fail('Token revocation check', refAfterLogout);

  // ── Delete Account ──
  console.log('\n\x1b[33mAccount Deletion\x1b[0m');

  // Re-login to get a fresh token after logout
  const relogin = await req('POST', '/auth/login', { email: testEmail, password: testPass });
  accessToken = relogin.data.accessToken;

  const del = await req('DELETE', '/auth/me', { password: testPass }, accessToken);
  del.status === 200 ? pass('DELETE /auth/me → 200') : fail('DELETE /auth/me', del);

  // Should no longer be able to log in
  const loginAfterDel = await req('POST', '/auth/login', { email: testEmail, password: testPass });
  loginAfterDel.status === 401 ? pass('Login after delete → 401') : fail('Post-delete login check', loginAfterDel);

  console.log('\n' + (process.exitCode ? '\x1b[31mSome tests failed.\x1b[0m' : '\x1b[32mAll tests passed! ✓\x1b[0m') + '\n');
}

run().catch(err => { console.error('Test runner error:', err); process.exit(1); });
