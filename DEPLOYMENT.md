# iTask – Local Windows Office Server Deployment Guide

iTask is structured with clean separation between:

- **Frontend UI** (`src/components/`, `src/context/AppContext.tsx`, `src/services/dataService.ts`)
- **PIN Authentication & Session Service** (`server/services/authService.ts`) — zero external auth dependencies
- **Database Service Layer** (`server/services/dataService.ts`) — swap-ready for SQLite, PostgreSQL, or SQL Server
- **Reminder & Web Push Scheduler** (`server/services/reminderService.ts`)
- **Express API Server** (`server.ts`)

## Running on a Windows Office Server

1. Install **Node.js 22 LTS** on the Windows server.
2. Copy the project folder to your server (for example `C:\iTask`).
3. Install dependencies and build the production bundle:

   ```powershell
   npm install
   npm run build
   ```

4. Optionally configure `.env` (copy from `.env.example`) to choose a custom `DATA_DIR` (for example `C:\iTaskData`) or `PORT`.
5. Start the server in production mode:

   ```powershell
   $env:NODE_ENV="production"
   npm start
   ```

6. Open `http://<server-ip>:3000` on any office desktop or mobile browser and complete the one-time **Initial Admin Setup** (Admin Name + unique 6-digit PIN).
7. Add employees from **Settings → Employee Management** (Name, unique 6-digit PIN, Role, Active/Inactive status).

## Migrating to SQLite Later

Because `server/services/authService.ts` and `server.ts` interact with persistence strictly through `DataService` methods (`listEmployeeRecords`, `findEmployeeById`, `createEmployee`, `updateEmployee`, `saveSession`, `findSessionByTokenHash`, `deleteSessionByTokenHash`, `deleteSessionsForUser`, and the task/comment/notification/push methods), you can replace the JSON file implementation in `server/services/dataService.ts` with SQLite (`better-sqlite3` or `node:sqlite`) without changing any authentication logic or UI components.
