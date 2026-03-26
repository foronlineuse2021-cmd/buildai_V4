const bcrypt = require('bcryptjs');
const db = require('../db');
const { signAccessToken, signRefreshToken, verifyToken, generateOpaqueToken } = require('../utils/jwt');

const SALT_ROUNDS = 12;

// ─── REGISTER ───────────────────────────────────────────────────
async function register(req, res) {
  try {
    const { name, email, password, groq_api_key } = req.body;

    // Check if email already exists
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    // Hash password
    const hashed = await bcrypt.hash(password, SALT_ROUNDS);

    // Insert user
    const insert = db.prepare(`
      INSERT INTO users (name, email, password, groq_api_key)
      VALUES (?, ?, ?, ?)
    `);
    const result = insert.run(name.trim(), email.toLowerCase(), hashed, groq_api_key || null);
    const userId = result.lastInsertRowid;

    // Issue tokens
    const payload = { id: userId, email: email.toLowerCase(), name: name.trim(), plan: 'starter' };
    const accessToken = signAccessToken(payload);
    const refreshToken = generateOpaqueToken();

    // Store refresh token
    const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)').run(userId, refreshToken, expires);

    return res.status(201).json({
      message: 'Account created successfully',
      accessToken,
      refreshToken,
      user: { id: userId, name: name.trim(), email: email.toLowerCase(), plan: 'starter' }
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ─── LOGIN ──────────────────────────────────────────────────────
async function login(req, res) {
  try {
    const { email, password } = req.body;

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Issue tokens
    const payload = { id: user.id, email: user.email, name: user.name, plan: user.plan };
    const accessToken = signAccessToken(payload);
    const refreshToken = generateOpaqueToken();

    // Store refresh token (clean old ones for this user first)
    const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('DELETE FROM refresh_tokens WHERE user_id = ? AND expires_at < datetime("now")').run(user.id);
    db.prepare('INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)').run(user.id, refreshToken, expires);

    return res.json({
      message: 'Logged in successfully',
      accessToken,
      refreshToken,
      user: { id: user.id, name: user.name, email: user.email, plan: user.plan }
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ─── REFRESH TOKEN ───────────────────────────────────────────────
function refresh(req, res) {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(400).json({ error: 'Refresh token required' });

    // Look up token
    const stored = db.prepare(`
      SELECT rt.*, u.id as uid, u.email, u.name, u.plan
      FROM refresh_tokens rt
      JOIN users u ON u.id = rt.user_id
      WHERE rt.token = ? AND rt.expires_at > datetime('now')
    `).get(refreshToken);

    if (!stored) {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    // Issue new access token
    const payload = { id: stored.uid, email: stored.email, name: stored.name, plan: stored.plan };
    const newAccessToken = signAccessToken(payload);

    return res.json({ accessToken: newAccessToken });
  } catch (err) {
    console.error('Refresh error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ─── LOGOUT ─────────────────────────────────────────────────────
function logout(req, res) {
  try {
    const { refreshToken } = req.body;
    if (refreshToken) {
      db.prepare('DELETE FROM refresh_tokens WHERE token = ?').run(refreshToken);
    }
    return res.json({ message: 'Logged out successfully' });
  } catch (err) {
    console.error('Logout error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ─── GET CURRENT USER ────────────────────────────────────────────
function me(req, res) {
  try {
    const user = db.prepare('SELECT id, name, email, plan, groq_api_key, created_at FROM users WHERE id = ?').get(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Mask Groq API key — only return whether it's set, not the actual value
    return res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      plan: user.plan,
      hasGroqKey: !!user.groq_api_key,
      createdAt: user.created_at
    });
  } catch (err) {
    console.error('Me error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ─── UPDATE PROFILE ──────────────────────────────────────────────
async function updateProfile(req, res) {
  try {
    const { name, email, groq_api_key, currentPassword, newPassword } = req.body;
    const userId = req.user.id;

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Build update fields
    const updates = {};
    if (name) updates.name = name.trim();
    if (email) {
      const emailTaken = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email.toLowerCase(), userId);
      if (emailTaken) return res.status(409).json({ error: 'Email already in use' });
      updates.email = email.toLowerCase();
    }
    if (groq_api_key !== undefined) updates.groq_api_key = groq_api_key || null;

    // Password change
    if (newPassword) {
      if (!currentPassword) return res.status(400).json({ error: 'Current password required to set a new one' });
      const match = await bcrypt.compare(currentPassword, user.password);
      if (!match) return res.status(401).json({ error: 'Current password is incorrect' });
      if (newPassword.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
      updates.password = await bcrypt.hash(newPassword, SALT_ROUNDS);
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    updates.updated_at = new Date().toISOString();

    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    const values = [...Object.values(updates), userId];
    db.prepare(`UPDATE users SET ${setClauses} WHERE id = ?`).run(...values);

    return res.json({ message: 'Profile updated successfully' });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ─── DELETE ACCOUNT ──────────────────────────────────────────────
async function deleteAccount(req, res) {
  try {
    const { password } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ error: 'Incorrect password' });

    db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
    return res.json({ message: 'Account deleted successfully' });
  } catch (err) {
    console.error('Delete account error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { register, login, refresh, logout, me, updateProfile, deleteAccount };
