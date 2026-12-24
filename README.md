# Phosphate Misr - IT Help Desk & Ticketing System

Enterprise IT Help Desk / ITSM web application for Phosphate Misr.  
Built as a full-stack, self-hosted system (React + Node.js/Express + SQLite).

## Features (implemented)

- **Authentication & RBAC**: Employee, Technician, Team Leader, IT Manager, Admin roles.
- **Ticketing**: Create, track, comment, attach files, status lifecycle, reopen/confirm resolution.
- **Automatic routing engine**: Tickets auto-assigned to the responsible IT team based on category/subcategory (configurable rules).
- **Teams**: IT Support, Network, System Administration, Security, IT Management.
- **Approval workflow**: Service/procurement requests go to IT Manager approval (approve/reject + procurement status).
- **SLA management**: Configurable response/resolution targets per priority, breach detection, auto-close resolved tickets.
- **Dashboards**: Role-based dashboards with real DB stats and charts.
- **Knowledge base**: Articles with search/category filter; suggested articles on ticket creation.
- **Asset management**: IT assets registry linked to users/tickets.
- **Notifications**: In-app notifications + optional SMTP email notifications.
- **Audit log**: Key actions recorded.
- **Admin panel**: Users, teams, categories/subcategories, assignment rules, SLA, settings, audit.
- **i18n/UI**: English/Arabic toggle, RTL support for Arabic, dark mode, responsive layout.
- **Branding**: Phosphate Misr logo used in UI.

## Tech Stack

- **Frontend**: React + Vite + Tailwind CSS + Recharts + lucide-react
- **Backend**: Node.js + Express
- **Database**: SQLite (Node.js built-in `node:sqlite`) — relational, file-based, easy self-hosted deployment
- **Auth**: JWT + bcrypt password hashing
- **Uploads**: Local disk (`server/uploads`)
- **Email**: Nodemailer (SMTP configurable)

## Project Structure

```text
it support/
  client/                 # React frontend
  server/                 # Express API + SQLite DB
    src/
      db.js               # schema + seed + helpers
      index.js            # server entry
      auth.js             # JWT auth middleware
      routing.js          # automatic assignment engine
      notify.js           # in-app + email notifications
      sla.js              # SLA breach monitor / auto-close
      routes/             # API routes
    data/                 # SQLite DB (created on first run)
    uploads/              # ticket attachments
  .env.example
  README.md
```

## Setup (Windows / internal deployment)

### 1) Prerequisites
- Node.js 18+ (recommended 20+)
- npm

### 2) Install dependencies

```powershell
cd "E:\Open Code\IT Support\server"
npm install

cd "E:\Open Code\IT Support\client"
npm install
```

### 3) Configure environment

Copy `.env.example` values into a real `.env` in `server/` (or set system env vars):

```powershell
cd "E:\Open Code\IT Support\server"
Copy-Item ..\.env.example .env
```

Edit `.env` as needed:
- `JWT_SECRET` (required for production)
- `SMTP_*` (optional; if empty, emails are skipped but in-app notifications still work)

### 4) Run in development

Terminal 1 (API):
```powershell
cd "E:\Open Code\IT Support\server"
npm run dev
```

Terminal 2 (Frontend):
```powershell
cd "E:\Open Code\IT Support\client"
npm run dev
```

Open: http://localhost:5173

### 5) Production build (self-hosted)

```powershell
cd "E:\Open Code\IT Support\client"
npm run build

cd "E:\Open Code\IT Support\server"
npm start
```

The server serves the built frontend from `client/dist` when present.  
Default URL: http://localhost:5000

### 6) Publishing with GitHub Pages + Cloudflare Tunnel

GitHub Pages hosts only static files, so the built frontend can be published on `gh-pages` while the Express/SQLite backend runs on your machine and is exposed over HTTPS with a Cloudflare quick tunnel.

1. Keep the server running: `cd server; npm start` (port 5000).
2. Start the tunnel: `cloudflared tunnel --url http://localhost:5000 --no-autoupdate`.
3. Copy `client/dist/*` to a temporary folder, set `config.js` to
   `window.ITSM_CONFIG = { API_BASE: 'https://<your-tunnel>.trycloudflare.com' };`,
   add an empty `.nojekyll`, and push that folder to the `gh-pages` branch.
4. Enable Pages in repository settings with source = `gh-pages` / root.
5. If the temporary tunnel URL changes, update it without rebuilding by opening
   `https://<user>.github.io/IT-Support/?api=https://<new-tunnel>.trycloudflare.com`
   (or log in as Admin -> Profile -> Backend Server URL -> Save & Reload).

The frontend uses hash-based routes and reads `config.js` at runtime, so the same
`client/dist` build works both on localhost:5000 (same-origin `/api`) and on GitHub Pages.

## Default Seed Accounts

The database is auto-seeded on first run.

| Role | Email | Password |
|---|---|---|
| Admin (App Admin) | admin@phosphatemisr.com | Admin@123 |
| IT Manager | it.manager@phosphatemisr.com | Manager@123 |
| Support Team Leader | support.lead@phosphatemisr.com | Support@123 |
| Support Engineer | support1@phosphatemisr.com | Support@123 |
| Network Engineer | network1@phosphatemisr.com | Network@123 |
| System Admin Engineer | sys1@phosphatemisr.com | Sysadmin@123 |
| Employee | fatma.mostafa@phosphatemisr.com | Employee@123 |

> Change passwords after first login.

## Automatic Assignment (default rules)

- Hardware / Printers / Software / Meeting Rooms / Telephony -> **IT Support Team**
- Network / Wi-Fi / VPN / Firewall -> **Network Team**
- Email/Exchange / AD / User Accounts / File Servers / Servers & Infra -> **System Administration Team**
- Security incidents -> **Information Security Team**
- New PC/Laptop/Printer/Software License/Procurement/Infrastructure requests -> **IT Manager** (approval workflow)

Rules are configurable from **Admin > Assignment Rules**.

## Test Scenarios

1. **Printer problem (employee)** -> creates ticket auto-assigned to **IT Support Team**.
2. **Network connectivity problem** -> auto-assigned to **Network Team**.
3. **Exchange/email problem** -> auto-assigned to **System Administration Team**.
4. **New laptop request** -> assigned to **IT Manager** with status **Pending IT Manager Approval**.
5. **Password problem** -> auto-assigned to **System Administration Team**.
6. **Support cannot resolve printer issue** -> Team Leader/Manager can reassign to another team (history preserved).
7. **Engineer resolves ticket** -> requester gets in-app/email notification and can confirm closure (or it auto-closes after configured window).
8. **Critical ticket exceeds SLA** -> SLA monitor marks breach and notifies assignee/team leader/IT managers.

## Background Photography Credits

The portal uses high-resolution phosphate-mining photographs as a subtle, crossfading
full-site background (`client/public/photos/`) and in the login/sidebar branding:

| File | Source (Wikimedia Commons) | Author | License |
|---|---|---|---|
| `phosphate-panorama.jpg` | Phosphate Mine Panorama | Jason Parker-Burlingham | CC BY 2.0 |
| `phosphate-vernal.jpg` | Simplot Vernal Phosphate Ore Mine in Utah | Tony Webster | CC BY-SA 4.0 |
| `phosphate-quarry.jpg`, `phosphate-equipment.jpg` | Smoky Canyon Mine (USDA Region 4) | Intermountain Forest Service | Public domain |
| `phosphate-oron.jpg` | Phosphorite Mine Oron Israel | Wilson44691 | CC0 |
| `phosphate-tunisia.jpg` | Phosphate mine de Redeyef, Gafsa, Tunisia | Edit de Montagne | Public domain |

## Notes

- SQLite DB file: `server/data/itsm.sqlite` (back up this file + `server/uploads`).
- For corporate SMTP, set SMTP settings in `.env` or Admin > Settings.
- Assignment rules and SLA are editable from the Admin panel (no code changes).
- This is a production-style foundation; for internet exposure add HTTPS reverse proxy, hardened secrets, and SSO/AD integration as needed.
