require('dotenv').config();

const express = require('express');
const cors    = require('cors');
const path    = require('path');

// Initialize DB (runs schema migrations on first start)
require('./db');

const authRoutes = require('./routes/auth');

const app  = express();
const PORT = process.env.PORT || 3001;

// ── MIDDLEWARE ──────────────────────────────────────────────────
app.use(cors({
  origin: [
    'http://localhost:3000',
    'http://localhost:5500',
    'http://127.0.0.1:5500',
    'http://localhost:8080',
    // Add your production domain here, e.g. 'https://yourdomain.com'
  ],
  credentials: true
}));

app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true }));

// ── SECURITY HEADERS ────────────────────────────────────────────
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
});

// ── REQUEST LOGGER ──────────────────────────────────────────────
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    const color = res.statusCode >= 400 ? '\x1b[31m' : '\x1b[32m';
    console.log(`${color}${req.method}\x1b[0m ${req.path} ${res.statusCode} — ${ms}ms`);
  });
  next();
});

// ── ROUTES ──────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'BuildAI API',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ── START ────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('\x1b[36m');
  console.log('  ⚡ BuildAI Backend');
  console.log('  ─────────────────────────────');
  console.log(`  🚀 Server running at http://localhost:${PORT}`);
  console.log(`  🗄️  Database: ${process.env.DB_PATH || './data/buildai.db'}`);
  console.log(`  📡 Auth API: http://localhost:${PORT}/api/auth`);
  console.log('  ─────────────────────────────');
  console.log('\x1b[0m');
});

module.exports = app;
