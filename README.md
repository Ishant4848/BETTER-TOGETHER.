# BETTER TOGETHER. — Peer Skill-Exchange & Time-Credit Platform

**Roll No: 2601040048**

A responsive, multi-page web application with a **SQLite database backend (`server.py` + `better_together.db`)** and automatic browser **`localStorage` (`skillswap_state_v1`)** fallback for pure static hosting.

## Project Structure

```
.
├── server.py           # Python 3 SQLite database backend & HTTP server (stdlib only)
├── better_together.db  # Auto-initialized SQLite database (created on first run)
├── index.html          # Page 1: Skill Marketplace
├── wallet.html         # Page 2: Credit Wallet & Transaction Ledger
├── sessions.html       # Page 3: My Sessions (cancel, refund, rate)
├── mentor.html         # Page 4: Mentor Desk (offers, bookings, completion)
├── css/
│   └── styles.css      # ReGrowth forest-green palette & rounded editorial design system
├── js/
│   ├── storage.js      # Seed data, localStorage helpers, balance/slot/refund calculations
│   ├── app.js          # SkillSwapCore business logic + SkillSwapDB REST API client
│   ├── navigation.js   # Shared navbar, member switcher, Reset Demo, modals, DB sync
│   ├── marketplace.js  # Marketplace page & booking modal controller
│   ├── wallet.js       # Wallet summary & ledger page controller
│   ├── sessions.js     # My Sessions page controller
│   └── mentor.js       # Mentor Desk page controller
└── README.md
```

## Running Locally with SQLite Database

Requires Python 3 (no third-party packages):

```bash
python3 server.py 8091
```

Then open **http://127.0.0.1:8091/index.html**. All bookings, cancellations, completions, ratings, created offers, and member switches persist atomically in `better_together.db`.

## Static Hosting Fallback (GitHub Pages / Netlify / Vercel)

If deployed as static files without `server.py`, the app automatically falls back to `localStorage` (`skillswap_state_v1`) so all 4 pages remain functional.
