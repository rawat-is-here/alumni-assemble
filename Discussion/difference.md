# Version 0.0 Backend vs. User Flow

Comparison of our **v0.0 backend** implementation against [Alumni Portal User Flow.pdf](./Alumni%20Portal%20User%20Flow.pdf):

### 1. Public Dashboard (No Login Needed)
- **Implemented (`GET /api/public/dashboard`):**
  - Where alumni work now / Top hiring companies (`top_comp`)
  - Higher studies MS / MBA / PhD (`high_study_breakdown`)
  - Alumni by city (`city_breakdown`)
  - Alumni count by batch (`batch_count` + `ache_wale_alumni`)
- **Deferred (Phase 2+):** Top placements list, Top mentors & badges, Upcoming events.

### 2. Login & Verify
- **Student Login — 100% Implemented:** BT ID (`@iiitn.ac.in`) email OTP → verified student (`studetotp`, `studentverifyotp`), plus final-semester **Graduation Checkout** (`gradotp`, `graddone`).
- **Alumni Login — 100% Implemented:**
  - Records CSV lookup (`alumnisearch`) → masked phone/email ownership check → OTP to contact on record (`alumniotp`, `alumniverifyotp`) → link Google or LinkedIn (`authurl`, `oauthlink`, `oauthlogin`).
  - Fallback path (no record / parent's contact): upload transcript/degree/old ID + LinkedIn login (`alumnifallback`) → AI OCR pre-check (`checker.ai.ts`) → Admin approval/rejection with reason + re-upload (`me`, `reviewVerification`).
- **Admin Login — 100% Implemented:** Role-based email OTP login (`adminlogin`, `adminguard`).

### 3. Use the Portal
| Flow Section | Implemented in v0.0 | Deferred (v0.1 / Phase 2+) |
| :--- | :--- | :--- |
| **Student Home** | Search & filter alumni (`alumni.khalnaayak.ts`), Lock Chat requests + AI pre-check (`requests.khalnaayak.ts`), `"Open to Referrals"` discovery | Dedicated job/referral application board, RSVP to events |
| **Alumni Home** | Set help tags, availability (`open`/`busy`/`gone`), monthly cap, `"Open to Referrals"` toggle, accept/decline requests, block & report abuse (`reports.khalnaayak.ts`) | Post job listings, Earned Badges & Alumni Wrapped UI *(note: response times & `respondedWithin24h` are already logged silently in `activity`)* |
| **Students + Alumni** | Real-time 1:1 Chat after request is accepted (`chat.gateway.ts` + `chat.khalnaayak.ts`) | AMA threads + Q&A board, Office hours (host or book) |
| **Admin Home** | Approve/reject alumni docs (with signed S3 URLs), upload batch CSV (`csv_padh.ts`), handle block/report cases & suspend users (`admin.khalnaayak.ts`) | Moderate AMA/Q&A, Publish events, Yearly rollover + Wrapped |

In short: **every authentication/verification path, core directory, Lock Chat + real-time chat, block/report safety flow, and admin verification/CSV/moderation flow from the User Flow is implemented**, while Phase 2+ engagement features (AMA, Office Hours, Events, Job Board, Badges/Wrapped UI) are cleanly deferred.
