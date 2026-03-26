# ⚡ BuildAI Backend

Node.js + Express + SQLite backend for the BuildAI platform.

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy environment file
cp .env.example .env
# Edit .env and set a strong JWT_SECRET

# 3. Start the server
npm start
# or for development with auto-reload:
npm run dev
```

Server starts at **http://localhost:3001**

---

## 📁 Project Structure

```
buildai-backend/
├── src/
│   ├── server.js                  # Entry point
│   ├── db.js                      # SQLite setup + schema
│   ├── controllers/
│   │   └── authController.js      # Register, login, refresh, etc.
│   ├── middleware/
│   │   ├── auth.js                # JWT requireAuth guard
│   │   └── validate.js            # Input validation
│   ├── routes/
│   │   └── auth.js                # Auth route definitions
│   └── utils/
│       └── jwt.js                 # Token sign/verify helpers
├── test/
│   └── auth.test.js               # Full API test suite
├── data/
│   └── buildai.db                 # SQLite DB (auto-created)
├── .env                           # Your environment config
├── .env.example                   # Template
└── README.md
```

---

## 🔑 Environment Variables

| Variable        | Default                          | Description                        |
|-----------------|----------------------------------|------------------------------------|
| `PORT`          | `3001`                           | Server port                        |
| `JWT_SECRET`    | *(required)*                     | Secret for signing JWTs            |
| `JWT_EXPIRES_IN`| `7d`                             | Refresh token expiry               |
| `DB_PATH`       | `./data/buildai.db`              | SQLite database file path          |

---

## 📡 API Reference

### Base URL: `http://localhost:3001/api`

---

### 🔓 Public Endpoints

#### `POST /auth/register`
Create a new account.

**Request body:**
```json
{
  "name": "Alex Chen",
  "email": "alex@example.com",
  "password": "securepassword123",
  "groq_api_key": "gsk_..."   // optional
}
```

**Response `201`:**
```json
{
  "message": "Account created successfully",
  "accessToken": "eyJ...",
  "refreshToken": "abc123...",
  "user": { "id": 1, "name": "Alex Chen", "email": "alex@example.com", "plan": "starter" }
}
```

---

#### `POST /auth/login`
Sign in with email and password.

**Request body:**
```json
{
  "email": "alex@example.com",
  "password": "securepassword123"
}
```

**Response `200`:**
```json
{
  "message": "Logged in successfully",
  "accessToken": "eyJ...",
  "refreshToken": "abc123...",
  "user": { "id": 1, "name": "Alex Chen", "email": "alex@example.com", "plan": "starter" }
}
```

---

#### `POST /auth/refresh`
Get a new access token using a refresh token.

**Request body:**
```json
{ "refreshToken": "abc123..." }
```

**Response `200`:**
```json
{ "accessToken": "eyJ..." }
```

---

#### `POST /auth/logout`
Revoke a refresh token.

**Request body:**
```json
{ "refreshToken": "abc123..." }
```

---

### 🔒 Protected Endpoints
All require `Authorization: Bearer <accessToken>` header.

---

#### `GET /auth/me`
Get the current user's profile.

**Response `200`:**
```json
{
  "id": 1,
  "name": "Alex Chen",
  "email": "alex@example.com",
  "plan": "starter",
  "hasGroqKey": true,
  "createdAt": "2026-03-25T10:00:00.000Z"
}
```

---

#### `PUT /auth/me`
Update profile. All fields optional.

**Request body:**
```json
{
  "name": "Alex Chen Updated",
  "email": "newemail@example.com",
  "groq_api_key": "gsk_new...",
  "currentPassword": "oldpass",
  "newPassword": "newpass123"
}
```

---

#### `DELETE /auth/me`
Permanently delete account. Requires password confirmation.

**Request body:**
```json
{ "password": "securepassword123" }
```

---

### 🏥 Health Check

#### `GET /health`
```json
{
  "status": "ok",
  "service": "BuildAI API",
  "version": "1.0.0",
  "timestamp": "2026-03-25T10:00:00.000Z"
}
```

---

## 🧪 Running Tests

```bash
# Make sure server is running first
npm start

# In another terminal:
npm test
```

---

## 🔐 Auth Flow

```
1. Register / Login  →  receive { accessToken, refreshToken }
2. Store both tokens in your frontend (localStorage or memory)
3. Send accessToken in every request header:
     Authorization: Bearer <accessToken>
4. When you get 401 TOKEN_EXPIRED:
     POST /auth/refresh  →  { refreshToken }  →  new accessToken
5. On logout:
     POST /auth/logout   →  { refreshToken }  →  token revoked
```

Access tokens expire in **15 minutes**.
Refresh tokens expire in **7 days**.

---

## 🌐 Connecting the Frontend

In your BuildAI frontend (`buildai-v2.html`), update the API calls:

```js
const API = 'http://localhost:3001/api';

// Register
const res = await fetch(`${API}/auth/register`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name, email, password, groq_api_key })
});
const { accessToken, refreshToken, user } = await res.json();

// Login
const res = await fetch(`${API}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password })
});

// Protected request
const res = await fetch(`${API}/auth/me`, {
  headers: { Authorization: `Bearer ${accessToken}` }
});
```
