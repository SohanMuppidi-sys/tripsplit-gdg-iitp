# TripSplit (NomadLedger) — Collaborative Multi-Stop Trip Planner & Smart Expense Settler

Built for the **GDG IIT Patna x Hack2Skill** solo 1-day hackathon. TripSplit combines multi-stop route planning, mid-trip member join/leave time windows, deterministic split rounding, live running balances, and debt-simplified trip settlement.

## Key Features
- **Trip & Group Management:** Create trips with name, currency, shareable join code, `Admin` vs. `Member` roles, mid-trip join days, and early-exit (`leftDay`) tracking.
- **Multi-Stop Route Planner:** Supports origin, destination, and unlimited intermediate stops with mid-route insertion, reordering (`↑`/`↓`), removal, notes, stay durations, and travel modes (`Car/Cab`, `Bus`, `Train`, `Flight`, `Bike/Two-Wheeler`, `Walking`).
- **Deterministic Expense & Time-Window Logic:** Supports equal and exact splits, upfront fixed costs, late-joiner/early-leaver exclusion by default, Admin override toggles, and exact minor-unit (`paise`/`cents`) rounding so splits always match the total.
- **Live Balances & End-of-Trip Settlement:** Displays running net balances during the trip and generates total/per-person spend, category breakdowns, day-wise spending trends, paid vs. consumed summaries, and a minimized settlement transfer plan.
- **Pre-Loaded Demo Trip:** Opens with the **Rajasthan Trip** (`Delhi -> Jaipur -> Ajmer -> Pushkar -> Udaipur`) with Aman, Riya, Karan, and Day-4 joiner Neha so evaluators can test edge cases immediately.

## Tech Stack
- **Frontend & Framework:** Next.js 14 (React, TypeScript, Tailwind CSS)
- **Persistence:** Supabase (PostgreSQL) with `localStorage` fallback
- **Deployment:** Vercel / Render

## How Late-Joiner & Settlement Logic Works
1. **Active Membership Filtering:** Each member has `joinedDay` and optional `leftDay`. By default, a member is eligible for an expense on `day` only if `day >= joinedDay` and `(leftDay === null || day <= leftDay)`, unless explicitly included by an Admin override.
2. **Exact Rounding:** Amounts are converted to integer minor units (`Math.round(amount * 100)`) before splitting. Equal splits distribute `totalMinor % k` by `+1` minor unit across the first `remainder` participants, ensuring the sum of shares equals the expense total with zero floating-point drift.
3. **Debt Simplification:** Net balances (`paid - consumed`) separate debtors and creditors, greedily matching largest debtor with largest creditor to minimize total settlement transfers and eliminate circular debts.

## Setup & Environment Variables
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your Supabase keys (optional—app includes automatic `localStorage` fallback):
   ```bash
   cp .env.example .env.local
   ```
3. Run `supabase/schema.sql` in your Supabase SQL Editor if using Supabase.
4. Start the dev server:
   ```bash
   npm run dev
   ```

## Extra Features Implemented
- **Deterministic Leg & Local Food Hints:** Suggests practical leg tips and local food ideas per route segment without using an LLM for any financial math.
- **Role Toggle & Admin Overrides:** Switch between `Admin` and `Member` views to test permissioned actions and explicit expense overrides.
- **1-Click Rounding Edge-Case Tester:** Verifies non-divisible split totals (`1000 / 3`) and self-paid shares directly on the live page.
