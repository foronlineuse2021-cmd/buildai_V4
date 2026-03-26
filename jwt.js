const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const SECRET = process.env.JWT_SECRET || 'fallback-secret';
const EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

/**
 * Sign a short-lived access token (15 minutes)
 */
function signAccessToken(payload) {
  return jwt.sign(payload, SECRET, { expiresIn: '15m' });
}

/**
 * Sign a longer-lived refresh token (7 days)
 */
function signRefreshToken(payload) {
  return jwt.sign(payload, SECRET, { expiresIn: EXPIRES_IN });
}

/**
 * Verify any JWT token
 */
function verifyToken(token) {
  return jwt.verify(token, SECRET);
}

/**
 * Generate a secure opaque refresh token string
 */
function generateOpaqueToken() {
  return crypto.randomBytes(64).toString('hex');
}

module.exports = { signAccessToken, signRefreshToken, verifyToken, generateOpaqueToken };
