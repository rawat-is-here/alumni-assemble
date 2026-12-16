IIIT Nagpur T&P Alumni Portal - Backend (Phase 1 / v0.0)

This is the Node.js + TypeScript backend for the college T&P Alumni Portal (built to pair with the Expo Go mobile app).

What has been done till now:

1. Project Setup & Config
- Express + TypeScript server setup with Socket.io for live chat
- PostgreSQL database schema and seed script using Prisma
- Redis setup for OTPs, rate limiting, request cooldowns, and session revocation
- S3-compatible private bucket setup for uploaded verification files
- Google and LinkedIn OAuth setup, Resend email OTPs, and SMS OTP integration

2. Verification & Login
- Current students log in and verify using their @iiitn.ac.in college email OTP
- Final-semester students have a graduation checkout flow to link and verify their personal email and phone before their college ID expires
- Passed-out alumni can match against T&P batch CSV records and verify via OTP sent to the masked phone/email on record
- Alumni without records (or with parent contact details on file) can upload a transcript, degree, or old ID along with LinkedIn login for manual T&P admin approval (and re-upload if rejected)

3. Core App Features (v0.0)
- Public dashboard endpoint showing verified alumni counts by batch, top companies, cities, and higher studies
- Alumni directory with filters (company, role, city, batch, branch, help tags, availability, open to referrals) while hiding personal phone numbers and emails
- Lock Chat system to prevent spam: only 1 pending request per senior, structured request form, 7-day auto-expiry, 30-day cooldown after decline/expiry, and monthly acceptance caps
- Real-time 1:1 chat over Socket.io (plus REST fallback) unlocked only after the senior accepts a request
- Block and report flow for seniors to stop spam/abuse immediately and send cases to admins
- Admin routes to import batch CSVs, review uploaded verification docs via expiring signed URLs, approve/reject submissions, resolve reports, and suspend accounts

4. Background Jobs & AI Helpers
- Hourly cron job to expire pending requests older than 7 days and apply 30-day cooldowns
- Monthly cron job to reset each alumnus's monthly accepted-request counter
- Daily cron job to delete finalized verification documents from S3 after 30 days
- Optional Groq AI helpers (with regular code fallbacks) to pre-check uploaded docs for admins, give feedback on vague draft requests, and catch spam/copy-paste flooding

5. Tests
- Vitest + Supertest tests in Vibed/tests/ covering auth/verification, Lock Chat rules, and admin routes (running against mocked DB, Redis, and external services)

How to run locally:
1. Copy .env.example to .env and fill in databaseurl, redisurl, jwtaccesssecret, jwtrefreshsecret, and any optional email/SMS/S3/OAuth/AI keys.
2. Run: npm install
3. Run: npm run prisma:generate
4. Run: npm run prisma:migrate
5. (Optional) Seed test users and sample CSV records: npm run prisma:seed
6. Start dev server: npm run dev
7. Run typecheck and tests: npm run typecheck && npm test

Still pending (Phase 2+):
- Office hours booking, AMA threads, mock interview marketplace, earned badges / Alumni Wrapped cards, and the Expo Go frontend.
