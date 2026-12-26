IIIT Nagpur T&P Alumni Portal - Backend (Phase 1 / v0.1)

This is the Node.js + TypeScript backend for the college T&P Alumni Portal (built to pair with the Expo Go mobile app).

What is implemented:

1. Project Setup & Config
- Express + TypeScript server setup with Socket.io (supports comma-separated multiple CORS origins)
- PostgreSQL database schema and migrations using Prisma (including partial unique index to prevent duplicate active requests)
- Redis for OTPs (atomic Lua verification), login lockouts, rate limiting, request cooldowns, OAuth state, and session revocation
- S3-compatible private bucket setup for uploaded verification files
- Single admin account bootstrap from `ADMIN_EMAIL` on startup (OTP login only)
- Resend email OTPs and LinkedIn OAuth linking (with server-verified state and validated `linkedin.com/in/` URLs; LinkedIn does not verify alumni status)

2. Authentication & Verification
- Student signup: student roll-number college email (`bt23cse001@iiitn.ac.in`) OTP + name + password (bcrypt, min 8 chars). No personal email accepted at signup.
- Password login: BT ID or email (college or verified backup email) + password. Atomic Redis lockout after 8 failures per account+IP or 50 per account for 15 minutes.
- Forgot / reset password: OTP to college email or VERIFIED backup email. Uniform responses (never reveals account existence) and revokes all sessions on reset (via `tokenVersion` + Redis refresh deletion).
- Profile backup email: verify a non-college backup email with current password + OTP.
- Graduation upload: logged-in verified students upload a degree. They stay a verified student until admin approves (same account becomes alumni). If rejected, they stay a verified student and can re-upload.
- Older alumni (no college email): personal email OTP + password + name + roll number + batch + branch + degree/old ID. Always creates a new pending account (never touches existing accounts). Roll number is stored on `submission_onboard.claimedRollNo` until approval; approval refuses if another account already holds that roll number.
- Lost both emails: admin recovery route (`PATCH /api/admin/users/:id/backup-email`) sets a verified backup email after offline verification and revokes sessions.
- Admin login: single email from `ADMIN_EMAIL` keeps OTP login.
- Google login, CSV-record OTP login, graduation checkout, and SMS have been removed.

3. Core App Features
- Public dashboard endpoint showing verified alumni counts by batch, company, city, and higher studies. Groups under 5 alumni are combined into `"Others"`, and `"Others"` is hidden if its total is under 5.
- Alumni directory with filters (company, role, city, batch, branch, help tags, availability, open to referrals). Personal emails, phones, and roll numbers are hidden.
- Unified topic list for BOTH profile `helpTags` and request `type`:
  - `Resume Reviews`
  - `Placement Preparation`
  - `Higher Studies`
  - `Startups & Entrepreneurship`
  - `Open for Hiring`
  - `Domain / Career Switch`
- Lock Chat rules: 1 active request/chat per student–alumnus pair (DB partial unique index + transaction), 300-character request note limit, 7-day auto-expiry, 30-day cooldown enforced from BOTH Redis and PostgreSQL, race-safe monthly acceptance cap, and expired requests commit properly instead of rolling back.
- Real-time 1:1 chat over Socket.io (plus REST fallback): checks access on `chat:typing` as well, evicts blocked users from chat rooms, enforces shared 30/min per-user rate limit across REST & socket, and uses local spam rules only (never external AI).
- Mutual reporting & blocking: students can report alumni and alumni can report students. Reporting creates a `block` record and evicts blocked users from chat rooms. Dismissing a report closes the case only; blocks stay until the blocker calls Unblock (`DELETE /api/reports/blocks/:blockedUserId`).
- Admin report chat access: when a user is reported (open or closed), admins can read THAT report's chat only (`GET /api/admin/reports/:id/chat`) and every access is logged in `activity`.
- AI precheck (`POST /api/requests/precheck`) is rate-limited to 10/hour per user. ID/degree documents are never sent to any AI service.
- Campus Wi-Fi friendly rate limits: strict per-account/email, loose per-IP.
- Verified users cannot change their name.

4. Background Jobs
- Hourly cron job to expire pending requests older than 7 days and apply 30-day cooldowns
- Monthly cron job to reset each alumnus's monthly accepted-request counter
- Daily cron job to delete finalized verification documents from S3 after 30 days

5. Tests
- Vitest + Supertest tests in `backend/Vibed/tests/` covering auth/verification (including account takeover attempts, rejected degree, lockout), Lock Chat rules (including parallel accept), chat/typing/blocking/unblocking, admin report chat logging, and dashboard thresholds.

How to run locally:
1. Copy `backend/.env.example` to `backend/.env` and fill in `databaseurl`, `redisurl`, `jwtaccesssecret`, `jwtrefreshsecret`, `ADMIN_EMAIL`, and any optional email/S3/LinkedIn/AI keys.
2. Run inside `backend/`: `npm install`
3. Run: `npm run prisma:generate`
4. Run: `npm run prisma:migrate` (or `npx prisma migrate deploy` for production)
5. (Optional, development only — refused in production) Seed sample data: `npm run prisma:seed`
6. Start dev server: `npm run dev`
7. Run typecheck and tests: `npm run typecheck && npm test`
