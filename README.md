# Online Court Case Management System (OCCMS)

A full-stack digital judiciary management portal built with **React (Vite)**, **Tailwind CSS**, **Lucide React**, **React Router**, and **Supabase** (PostgreSQL, Authentication, Row Level Security, and Storage).

---

## Key Features & Modules

### 1. Role-Based Access Control (5 User Roles)
- **Admin (`admin`)**: Full system oversight, user role administration (`/users`), full CRUD across cases, hearings, judges, lawyers, and documents.
- **Judge (`judge`)**: Bench docket overview, upcoming hearings presided, case status & judicial remark updates, and document review.
- **Lawyer (`lawyer`)**: Represented cases, upcoming court appearances, case filing, document uploads, and bar directory.
- **Court Staff (`court_staff`)**: Case registration, judge & lawyer assignment, courtroom allocation, hearing scheduling, and document indexing.
- **Citizen / Case Applicant (`citizen`)**: Application filing, personal case tracking, hearing dates, and public case tracking portal (`/track`).

### 2. Core Functional Modules
- **Dashboard (`/dashboard`)**: Live PostgreSQL KPI cards (Total, Pending/Review, Ongoing, Completed cases), category distribution, upcoming hearings, recent activity feed (`case_history`), and quick navigation.
- **Case Management (`/cases`, `/cases/:id`)**: Register cases with automatic unique Case ID generation (`OCCMS-YYYY-XXXX`), search by Case ID/party/type, filter by category/status, assign judges and lawyers, update case status, and view complete case audit trails.
- **Hearing Management (`/hearings`)**: Schedule hearings, assign courtrooms and presiding judges, switch between Upcoming and Previous/Completed tabs, and update hearing statuses & judicial remarks.
- **Lawyer Management (`/lawyers`)**: Add/edit bar advocates, search by Bar Registration No./specialization/firm, and view lawyer profiles with assigned cases.
- **Judge Management (`/judges`)**: Manage judicial bench members, search by judge code/court/specialization, and view assigned case dockets and hearing schedules.
- **Document Management (`/documents`)**: Upload case files to the private Supabase Storage bucket (`case-documents`), link metadata to cases, mark confidential files, and generate secure signed download URLs.
- **Citizen Case Tracking (`/track`)**: Public and authenticated search via PostgreSQL RPC (`track_case_public`) showing live case stage stepper, presiding bench, next hearing date, hearing history, and activity timeline.
- **User & Role Management (`/users`)**: Admin interface to view registered users, change roles, and activate/deactivate portal accounts.

---

## Project Structure

```text
OCCMS/
├── .env.example                # Frontend environment variable template
├── .gitignore
├── index.html
├── package.json
├── postcss.config.js
├── tailwind.config.js
├── vercel.json                 # SPA routing rewrite config for Vercel
├── vite.config.js
├── supabase/
│   ├── schema.sql              # Tables, constraints, triggers, RPC & storage bucket
│   ├── rls.sql                 # Row Level Security & Storage policies
│   └── seed.sql                # Sample demonstration data (5 judges, 10 lawyers, 16 cases, 16 hearings)
└── src/
    ├── App.jsx
    ├── main.jsx
    ├── index.css
    ├── context/
    │   ├── AuthContext.jsx
    │   └── ToastContext.jsx
    ├── lib/
    │   ├── constants.js
    │   ├── formatters.js
    │   └── supabaseClient.js
    ├── components/
    │   ├── common/
    │   │   ├── ConfirmDialog.jsx
    │   │   ├── EmptyState.jsx
    │   │   ├── LoadingSpinner.jsx
    │   │   ├── Modal.jsx
    │   │   ├── Pagination.jsx
    │   │   ├── ProtectedRoute.jsx
    │   │   └── StatusBadge.jsx
    │   └── layout/
    │       └── AppLayout.jsx
    └── pages/
        ├── auth/
        │   ├── LoginPage.jsx
        │   └── RegisterPage.jsx
        ├── cases/
        │   ├── CaseDetailPage.jsx
        │   └── CasesPage.jsx
        ├── dashboard/
        │   └── DashboardPage.jsx
        ├── documents/
        │   └── DocumentsPage.jsx
        ├── hearings/
        │   └── HearingsPage.jsx
        ├── judges/
        │   └── JudgesPage.jsx
        ├── lawyers/
        │   └── LawyersPage.jsx
        ├── tracking/
        │   └── CaseTrackingPage.jsx
        └── users/
            └── UsersPage.jsx
```

---

## Prerequisites

- **Node.js** (v18+ or LTS) and **npm**
- A free **Supabase** account and project ([https://supabase.com](https://supabase.com))
- Optional: **GitHub** & **Vercel** accounts for deployment

---

## Step 1: Supabase Backend Setup

1. Create a new project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. Open the **SQL Editor** in your Supabase project and execute the three SQL scripts **in exact order**:
   1. `supabase/schema.sql` — creates all 8 tables (`profiles`, `judges`, `lawyers`, `cases`, `case_assignments`, `hearings`, `documents`, `case_history`), triggers, `track_case_public` RPC, and the `case-documents` storage bucket.
   2. `supabase/rls.sql` — enables Row Level Security (RLS) on all tables and storage objects and configures role-based policies.
   3. `supabase/seed.sql` — inserts clearly labeled `[DEMO]` demonstration records: 5 judges, 10 lawyers, 16 court cases, case assignments, 16 hearings, and case history entries.
3. **(Optional for quick email testing)** In Supabase Dashboard → **Authentication → Providers → Email**, you can disable **Confirm email** during local development/presentation so newly registered accounts can sign in immediately.
4. Go to **Project Settings → API** and copy:
   - **Project URL** (`VITE_SUPABASE_URL`)
   - **anon public** key (`VITE_SUPABASE_ANON_KEY`)

> **Security Note:** Never place the Supabase `service_role` key in `.env` or anywhere in frontend code.

---

## Step 2: Local Development Setup

1. Clone or open this project folder, then install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file in the project root from `.env.example`:
   ```bash
   cp .env.example .env
   ```
   On Windows PowerShell:
   ```powershell
   Copy-Item .env.example .env
   ```

3. Update `.env` with your Supabase credentials:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-public-key
   ```

4. Start the local Vite development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:5173](http://localhost:5173) in your browser.

5. Create your first Admin user:
   - Click **Register New Account** on `/register`.
   - Select **Administrator** (or register as Citizen and update your `role` to `'admin'` in Supabase Table Editor → `profiles`).
   - Sign in and access all modules including **User Management** (`/users`).

---

## Step 3: Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit: Online Court Case Management System (OCCMS)"
git branch -M main
git remote add origin https://github.com/<your-username>/occms.git
git push -u origin main
```

---

## Step 4: Deploy Frontend to Vercel

1. Log in to [Vercel](https://vercel.com) and click **Add New → Project**.
2. Import your GitHub `occms` repository.
3. Configure the build settings (auto-detected by Vite):
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Under **Environment Variables**, add:
   - `VITE_SUPABASE_URL` = your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase `anon` public key
5. Click **Deploy**. The included `vercel.json` automatically configures SPA rewrites so React Router paths (`/dashboard`, `/cases`, `/track`, etc.) work on page refresh.
6. After deployment, add your Vercel production URL (e.g., `https://occms-app.vercel.app`) to **Supabase Dashboard → Authentication → URL Configuration → Site URL / Redirect URLs**.
