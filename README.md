# SUARON AUCTION — Real-Time Draft & Auction Arena

Two-player real-time interactive auction & squad-building web and Windows desktop application. Teams compete with virtual credits (`CR`) across curated card pools and dynamic match scenarios until reaching a balanced final roster (e.g., `5v5`).

> Built with **React 19**, **TypeScript (strict mode)**, **Vite 8**, **Tailwind CSS v4**, **Express 5**, **Socket.IO**, **Node 24 built-in SQLite (`node:sqlite`)**, **Electron 45**, and **Docker**.

---

## Interface Preview

| Desktop Broadcast Arena (`1280×800`) | Mobile-First Arena (`390×664`) |
| :---: | :---: |
| ![Desktop Broadcast Arena](docs/screenshots/desktop-arena.png) | ![Mobile-First Arena](docs/screenshots/mobile-arena.png) |

---

## Architecture Overview

```mermaid
flowchart LR
  Browser["React 19 + Vite 8 + Tailwind v4"] <-->|"REST & Socket.IO (16 KB frame cap)"| Express["Express 5 + Helmet CSP + Rate Limiters"]
  Desktop["Electron 45 Desktop App"] -->|"Embedded 127.0.0.1 Server"| Express
  Express --> Gate["AccessGate (HMAC-SHA256 HttpOnly Cookie)"]
  Express --> Engine["RoomManager + Deterministic 5v5 AuctionEngine"]
  Express --> Portraits["PortraitResolver (SSRF Allowlist + Disk LRU Cache)"]
  Engine --> DB["SqliteRepository (node:sqlite WAL) / IRepository"]
```

---

## Core Features

- **Dual Play Modes**:
  - **Same-Screen Broadcast / Local Mode**: Interactive arena view with 3D holographic foil cards, pauseable live broadcast ticker, Match Scorebug, and round history undo.
  - **Real-Time Online Room Mode (Socket.IO)**: 6-character room code & `?join=` deep links, token-authenticated reconnects, spectator support, and automatic rematch rotation.
- **Balanced 5v5 Auction Engine**: Enforces end-game equal squad completion guards (automatically locking a full roster and transferring remaining pool slots fairly so both squads finish equal).
- **10 Categories × 1,000 Cards (10,000 Cards Total) + 90+ Scenarios**: Non-repeating deck selection (`selectDiverseDeck` + per-category history tracking) across *Historical Leaders, Nature & Predators, Ancient Mythology, World Cities, World Cuisine, Sports Arena (athlete-based), Classic Literature, Historical Inventions, Professions, Space & Cosmos*.
- **SSRF-Hardened Broadcast SVG Portraits**: Fetches and disk-caches Wikimedia portraits locally with base64 inline SVG embedding, top/bottom vignettes, and automatic crest fallback when offline.
- **Mobile-First Responsive Arena**: Container-query stage showcase (`@container stage`), dynamic viewport bounds (`dvh`/`dvw`), `44px` touch targets (`pointer: coarse`), safe-area insets, and zero-overlap mobile layout verified at `390×664` without breaking the 3-column desktop arena.
- **Multi-Target Delivery**: Runs natively on Web, Docker / Render.com, Windows Desktop (`.exe` NSIS + Portable via Electron), or private friend play (`Arkadasla-Oyna.cmd`).

---

## Security & Defense-in-Depth Highlights

- **Constant-Time Auth & Seat Integrity**: Uses `crypto.timingSafeEqual` over SHA-256 digests for `ADMIN_API_KEY`, `ACCESS_PASSCODE`, HMAC cookie tokens, and Socket.IO player tokens. Claimed seats remain locked to their token holder even during temporary disconnects, preventing seat hijacking and privilege escalation.
- **SQL Injection & DoS Mitigation**: Zero raw string interpolation in SQLite queries (`SqliteRepository` uses parameterized prepared statements), `LIKE ... ESCAPE '\'` wildcard sanitization, and HTTP pagination capped at `200` rows per request.
- **Strict XSS, SVG CSP & SSRF Controls**: Helmet CSP (`default-src 'self'`), per-portrait strict SVG sandbox headers (`Content-Security-Policy: default-src 'none'; img-src data:; style-src 'unsafe-inline'`, `X-Content-Type-Options: nosniff`), XML escaping on card text, strict single-segment path regex + private/loopback/metadata IP blocking on URLs, and magic-byte verification on uploaded files.
- **Private Deployment Gate & Crawler Lockout**: Optional `ACCESS_PASSCODE` enforces stateless 30-day HMAC-SHA256 `HttpOnly; SameSite=Lax` cookies across HTTP, `/api/portraits`, `/uploads`, and Socket.IO handshakes, backed by login brute-force rate limiting and `X-Robots-Tag: noindex, nofollow, noarchive` + `robots.txt`.
- **Clean Production Supply Chain**: Verified `0` high/critical vulnerabilities in `npm audit --omit=dev` (including patched `ws@^8.23.1`).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Frontend | React 19, TypeScript 7 (strict), Vite 8, Tailwind CSS v4, Lucide Icons, PWA |
| Real-Time & API | Node.js 24, Express 5, Socket.IO 4, Zod 4, Helmet 8, `express-rate-limit` 8 |
| Persistence | `node:sqlite` (WAL mode) behind async `IRepository` abstraction |
| Desktop | Electron 45 (`contextIsolation`, `sandbox: true`, `nodeIntegration: false`) |
| Testing & CI | Vitest 5 (unit, API, Socket.IO & adversarial security suite), GitHub Actions |
| Containers | Multi-stage `node:24-slim` `Dockerfile` (non-root `node` user) + `render.yaml` |

---

## Quick Start

### 1. Local Web Development (Node.js >= 24 recommended)

```bash
npm install
npm run dev
```

- Frontend (Vite): `http://localhost:5173`
- Backend API & Socket.IO: `http://localhost:3001`

### 2. Typecheck, Build, Tests & Security Audit

```bash
npm run typecheck
npm run build
npm test
npm audit --omit=dev
```

### 3. Docker / Render Deployment

See [CANLIYA_ALMA_REHBERI.md](CANLIYA_ALMA_REHBERI.md) and [.env.example](.env.example):

```bash
docker build -t suaron-auction .
docker run -d -p 3001:3001 -v suaron-data:/data \
  -e ACCESS_PASSCODE="your-private-passcode" \
  -e ADMIN_API_KEY="replace-with-32-plus-char-secret" \
  suaron-auction
```

### 4. Windows Desktop App (Electron)

```bash
npm --prefix desktop install
npm run build
npm run desktop:build
npm run desktop:shortcut
```

---

> **Portfolio Note:** Personal & educational portfolio project built to demonstrate full-stack TypeScript architecture, real-time WebSocket state synchronization, desktop packaging, and application security hardening. Uses virtual credits (`CR`) strictly for gameplay; contains no real-money wagering.
