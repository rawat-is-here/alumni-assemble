# IIIT Nagpur T&P Alumni Portal — Version 0.0 Specification

> **Status:** Draft v0.0 (MVP / Foundation)  
> **Target Stack:** React Native (Expo Go for dev/preview) · JavaScript/TypeScript Backend (Node.js + PostgreSQL + Redis) · AI Assistive Layer  
> **Source Alignment:** Synthesizes `Alumni Portal Feature Plan.pdf`, `Alumni Portal User Flow.pdf`, and engagement/status notes (`WhatsApp Image`), with the confirmed rule that **alumni without matching/valid records verify via Transcript/Degree/Old ID upload + LinkedIn login + Admin approval**.

---

## 1. Objective of Version 0.0

Version 0.0 delivers the **core trust, discovery, and protected-communication loop** so students can safely reach verified seniors and alumni can help without getting spammed.

Three non-negotiable rules guide v0.0:
1. **Verify once, tie to real identity:** Seniors never verify other seniors; T&P records + OTP + Admin review form the trust layer.
2. **Protect seniors by default:** No public emails/phones, structured first requests, 1 pending request per senior, auto-expiry, and cooldowns.
3. **Log signals from Day 1:** Quietly record response times and request outcomes in the backend so v0.1/Phase 2 features (Earned Titles, Alumni Wrapped, Auto-Routing) have real data immediately.

---

## 2. User Roles & Access Matrix (v0.0)

| Role | Verification State | Access in v0.0 |
| :--- | :--- | :--- |
| **Visitor (Public)** | Unauthenticated | Public Dashboard (aggregate stats only) + Login / Sign-up |
| **Pending / Unverified** | Logged in, awaiting OTP or Admin review | Status screen (pending / rejected with reason + re-upload) + Public Dashboard only |
| **Student** | Verified via college email (`BT ID` + OTP) | Alumni directory & filters, send Lock Chat requests, active 1:1 chats, Graduation Checkout |
| **Alumnus** | Verified via Records OTP, Graduation Checkout, or Admin Queue | Edit alumni profile, `"Open to Referrals"` toggle, availability & monthly caps, accept/decline/block/report requests, active 1:1 chats |
| **Admin (T&P / Student Team)** | Role-based admin login | Upload batch CSV, review transcript + LinkedIn verification queue, handle block/report cases, suspend accounts |

---

## 3. Version 0.0 User Flow

```mermaid
flowchart TD
    Start["Open App -> Public Dashboard (Aggregated Stats)"] --> LoginChoice{"Select Login Role"}

    %% Student Flow
    LoginChoice -->|Student| StuEmail["Enter College Email (BT ID)"]
    StuEmail --> StuOTP["Enter OTP sent to College Email"]
    StuOTP --> StuHome["Student Home (Verified)"]
    StuHome --> GradCheck{"Final Semester? Graduation Checkout"}
    GradCheck -->|Yes| GradForm["Link Personal Email + Phone (OTP) + Optional LinkedIn + Post-Grad Info"]
    GradForm --> FutureAlum["Seamless Alumni Transition Post-Graduation"]
    StuHome --> DirSearch["Search & Filter Alumni Directory"]
    DirSearch --> ReqForm["Submit Structured Lock Chat Request"]
    ReqForm --> AIHint["Pre-Send Check (Clarity & Anti-Spam)"]
    AIHint --> PendingReq["Pending Request (7-day TTL, max 1 per senior)"]
    PendingReq -->|Accepted| ChatOpen["1:1 Chat Unlocked"]
    PendingReq -->|Ignored 7d or Declined| Cooldown["Request Closed -> 30-day Cooldown"]

    %% Alumni Flow
    LoginChoice -->|Alumni| AlumLookup["Enter Old College Email / Roll No. + Name + Batch"]
    AlumLookup --> RecFound{"Found in T&P Records CSV?"}
    RecFound -->|Yes| MaskedCheck{"Masked Phone/Email Shown: Is it yours (not parents')?"}
    MaskedCheck -->|Yes| RecOTP["Enter OTP sent to Contact on Record"]
    RecOTP --> LinkOAuth["Link Google or LinkedIn for Future Logins"]
    LinkOAuth --> AlumHome["Alumni Home (Verified)"]

    RecFound -->|No| FallbackDoc["Upload Transcript / Degree / Old ID + Login with LinkedIn"]
    MaskedCheck -->|No| FallbackDoc
    FallbackDoc --> AIScan["AI OCR Pre-Check (Name/Roll/Batch vs CSV & LinkedIn)"]
    AIScan --> AdminQueue["Admin Review Queue"]
    AdminQueue -->|Approved| AlumHome
    AdminQueue -->|Rejected| RejectLoop["Show Rejection Reason -> Re-upload Allowed"]

    AlumHome --> AlumControls["Set Availability (Open/Busy/Off), Help Tags, Monthly Cap, Open to Referrals"]
    AlumHome --> Inbox["Review Incoming Lock Chat Requests"]
    Inbox -->|Accept| ChatOpen
    Inbox -->|Decline| Cooldown
    Inbox -->|Block / Report| AdminMod["Sent to Admin Moderation Queue"]

    %% Admin Flow
    LoginChoice -->|Admin| AdminLogin["Admin Role-Based Login"]
    AdminLogin --> AdminHome["Admin Home"]
    AdminHome --> UploadCSV["Upload / Update Batch Records CSV"]
    AdminHome --> ReviewDocs["Approve / Reject Alumni Transcripts + LinkedIn"]
    AdminHome --> HandleReports["Review Abuse Reports & Suspend Repeat Offenders"]
```

### Step-by-Step Summary of Core Flows

#### A. Public Entry (No Login Required)
1. User opens the app and lands on the **Public Dashboard**.
2. Views high-level institute alumni stats: alumni count by batch, top companies, cities, and higher studies breakdown (MS / MBA / PhD).
3. Taps **Sign In / Get Verified** and chooses **Student**, **Alumni**, or **Admin**.

#### B. Student Flow
1. **Verify:** Enters college email (`BT ID` format) → receives email OTP → enters OTP → marked **Verified Student**.
2. **Discover:** Browses the Alumni Directory using filters (company, role area, batch, city, help topics, `Open to Referrals`, `Available`).
3. **Request (Lock Chat):** Selects an alumnus → picks request category (`Referral`, `Resume Review`, `Mock Interview`, `Career Advice`) → fills the structured prompt (e.g., target role, resume link/context, specific ask).
4. **Communicate:** Request enters `PENDING` state. Student cannot send follow-ups until accepted.
   - If **Accepted**: Full 1:1 chat opens.
   - If **Ignored for 7 days** or **Declined**: Request closes and a **30-day cooldown** prevents requesting the same senior again.
5. **Graduation Checkout (Final Semester):** Student links personal email + phone number (both OTP-verified), optionally links LinkedIn, and sets post-grad display name, company, and city so their account automatically works as an Alumni account after college email deactivation.

#### C. Alumni Flow
1. **Identify:** Enters old college email (or roll number + name + batch).
2. **Primary Path (Records Match):**
   - System checks `records_import` CSV.
   - If matched, displays masked phone/email (`*******421` / `a***@gmail.com`) and asks: *"Is this yours, and not your parents'?"*
   - If **Yes**: Sends OTP to the stored contact (never a user-typed one). Upon verification, alumnus links Google or LinkedIn for future one-tap logins.
3. **Fallback Path (Missing Record or Parent's Contact):**
   - Alumnus uploads a **transcript, degree certificate, or old college ID** and signs in with **LinkedIn** (providing verified name + profile URL).
   - AI extracts document fields and matches them against the LinkedIn profile & CSV to assist the admin.
   - T&P Admin reviews and either **Approves** (account verified) or **Rejects with a reason** (alumnus sees the exact reason and can re-upload).
4. **Alumni Controls & Inbox:**
   - Sets availability (`Open`, `Busy`, `Off` / Do Not Disturb), Help Tags (e.g., Backend, Product, MS Abroad, Resume Review), monthly cap on accepted requests, and toggles **"Open to Referrals at [Company]"**.
   - Views structured requests → **Accept** (opens chat), **Decline**, or **Block & Report** (routes to Admin).

#### D. Admin Flow
1. Logs in with T&P / student-admin role credentials.
2. **Batch CSV Management:** Uploads student/alumni batch CSVs (`roll_no`, `name`, `batch`, `branch`, `contact_on_record`) with validation.
3. **Verification Queue:** Reviews fallback submissions (uploaded document + LinkedIn link + AI pre-check summary) → Approve or Reject with feedback.
4. **Safety & Moderation:** Reviews reported requests/messages and suspends repeat offenders.

---

## 4. Version 0.0 Feature List

### 4.1 Public Dashboard (Basic)
- [ ] Aggregate batch counts (verified alumni + imported batch stats)
- [ ] Breakdown widgets: Top hiring companies, alumni by city, higher studies (`MS / MBA / PhD`)
- [ ] Login / Onboarding CTA (Student, Alumni, Admin)

### 4.2 Authentication & Verification Engine
- [ ] **Student Auth:** College email (`BT ID`) domain validation + Email OTP
- [ ] **Graduation Checkout:** Link & OTP-verify personal email + phone, optional LinkedIn, post-grad profile setup
- [ ] **Alumni Path A (Records OTP):** Lookup by roll no. / old email + name + batch; masked contact confirmation ("not parents'"); OTP delivery only to contact on record
- [ ] **Alumni Path B (Fallback Queue):** Secure private upload for transcript / degree / old ID + LinkedIn OAuth sign-in + re-upload flow on rejection
- [ ] **Persistent Login Linking:** Link Google or LinkedIn OAuth after verification + JWT / Refresh Token rotation
- [ ] **Access Guardrails:** Read-only/pending lock for unverified accounts; zero leakage of contact details

### 4.3 Alumni Directory & Profiles
- [ ] **Alumni Profile:** Name, batch, branch, company, role, city, higher studies tag, LinkedIn link, help tags, availability status, `"Open to Referrals at [Company]"` one-tap toggle
- [ ] **Directory Search & Filters:** Search by name/company/role; filter by company, city, batch, branch, help tags, `Open to Referrals`, and availability (`Open`)
- [ ] **Privacy:** Phone numbers and personal emails are **never** exposed in directory or profile APIs

### 4.4 Lock Chat & Anti-Spam System
- [ ] **1-Pending-Request Rule:** At most 1 pending request per `(student_id, alumnus_id)` pair
- [ ] **Structured First-Request Form:** Mandatory type (`Referral`, `Resume Review`, `Mock Interview`, `Career Advice`) + structured fields (target company/role, brief background, specific question)
- [ ] **7-Day Request Expiry:** Automated expiration for unanswered requests
- [ ] **30-Day Cooldown:** Enforced in Redis/DB per `(student_id, alumnus_id)` after expiry or decline
- [ ] **Senior Controls:** Availability (`Open` / `Busy` / `Off` / DND), monthly acceptance cap (auto-pauses incoming requests once hit), and customizable help tags
- [ ] **1:1 Chat (Unlocked on Accept):** Real-time or near-real-time messaging inside the app once a request is accepted
- [ ] **Block & Report:** Seniors can block a student and attach a reason/report for admin review

### 4.5 Admin Portal Features
- [ ] **CSV Importer:** Parse, validate, preview, and upsert batch records into `records_import`
- [ ] **Verification Approval Queue:** View uploaded document (signed expiring URL), LinkedIn profile link, CSV partial matches, and AI verification summary; one-click Approve or Reject (with mandatory reason)
- [ ] **Abuse & Moderation Queue:** Inspect reported requests/chats, issue warnings, or suspend/unverify accounts

### 4.6 Silent Activity Logging (Prepping for v0.1+ Retention)
- [ ] Track `request_created_at`, `first_responded_at`, `status_updated_at`, and `monthly_accepted_count` in backend logs so future **Earned Titles** (*First Responder* <24h, *Rainmaker*, *Career Architect*) and **Alumni Wrapped Impact Cards** can be computed cleanly later.

---

## 5. AI & Backend Scope (Your Role in v0.0)

Since your ownership is **Backend (JavaScript/TypeScript)** and **AI**, here is the cleanest split for v0.0 so AI adds real leverage without slowing down launch or introducing risk:

### 5.1 Where AI Adds Value in v0.0 (Assistive, Not Autonomous)
1. **Transcript / ID Verification Copilot (Admin Queue)**
   - **What it does:** When an alumnus uploads a transcript/degree/old ID, an OCR / Vision LLM step extracts `full_name`, `roll_no`, `institute_name`, `degree`, and `batch_year` into structured JSON.
   - **Output for Admin:** Cross-checks extracted text against the alumnus's LinkedIn OAuth name and any partial `records_import` match, displaying a **Match Summary & Discrepancy Flags** (e.g., *"Name matches LinkedIn; Roll No. matches 2021 batch CSV"*).
   - **Safety Rule:** AI **never auto-approves** documents; a human admin always makes the final call.
2. **Lock Chat Request Quality Coach (Pre-Send Guardrail)**
   - **What it does:** Runs a fast check on the student's structured request before submission to detect low-effort/vague asks (e.g., *"hi sir pls refer"* with no role or context) and returns 1–2 concrete prompts to improve it, plus suggests relevant senior help tags.
3. **Spam & Abuse Classifier**
   - **What it does:** Scores incoming request text for spam, copy-paste flooding across multiple seniors, or abusive language, flagging suspicious requests in the Admin moderation queue.

### 5.2 Backend Architecture (JS/TS + Expo Go Friendly)
- **API Server:** Node.js + Express or Fastify (TypeScript recommended for shared request/response types).
- **Database:** PostgreSQL (via Prisma or Drizzle ORM) for core relational tables:
  - `users` (`id`, `name`, `roll_no`, `batch`, `branch`, `college_email`, `personal_email`, `phone`, `role`, `verification_status`, `is_suspended`)
  - `records_import` (`id`, `roll_no`, `name`, `batch`, `branch`, `contact_email`, `contact_phone`, `batch_import_id`)
  - `verification_submissions` (`id`, `user_id`, `doc_storage_key`, `linkedin_id`, `linkedin_url`, `ai_extracted_json`, `status`, `rejection_reason`, `reviewed_by`)
  - `alumni_profiles` (`user_id`, `company`, `role`, `city`, `higher_studies`, `open_to_referrals`, `availability`, `help_tags`, `monthly_cap`)
  - `requests` (`id`, `from_student_id`, `to_alumnus_id`, `type`, `payload_json`, `status`, `created_at`, `expires_at`, `responded_at`)
  - `messages` (`id`, `request_id`, `sender_id`, `body`, `created_at`)
  - `reports` (`id`, `reporter_id`, `reported_user_id`, `request_id`, `reason`, `status`, `resolved_by`)
- **Redis:**
  - OTP storage & rate limiting (prevents OTP brute force/spam)
  - Request expiry / 30-day cooldown tracking & monthly cap counters
  - Session / refresh token revocation & WebSocket pub/sub
- **File Storage:** Private object storage (S3 / Cloudflare R2 / Supabase Storage) with **short-lived signed URLs** for transcript uploads and an auto-delete policy (e.g., purge raw ID/transcript files 30 days after final approval).
- **Real-time Chat:** WebSockets (`Socket.io` or `ws`) for active accepted chats.

### 5.3 Practical Notes for Expo Go Integration
- **Dev vs. Hosting:** Expo Go is ideal for rapid development and testing on physical devices, while production distribution requires **EAS Build** (APK/IPA) or **Expo Web**.
- **Admin UI:** Reviewing transcripts and uploading batch CSVs is cumbersome on mobile; expose the Admin endpoints so a lightweight **Expo Web** or **React web view** can consume the exact same backend APIs.
- **Push Notifications:** Newer Expo Go versions limit remote push notifications on Android — rely on WebSockets + in-app notifications during Expo Go dev, and wire `expo-notifications` with an EAS Dev Build before release.
- **OAuth Redirects:** Ensure Google/LinkedIn OAuth routes use Expo AuthSession-compatible redirect URIs proxied cleanly through your backend.

---

## 6. Explicitly Deferred Out of v0.0 (Roadmap)

To keep v0.0 shippable quickly, the following items from the PDFs and retention notes are **deferred to v0.1 / Phase 2+**:

| Target Phase | Deferred Features |
| :--- | :--- |
| **v0.1 / Phase 2** | Office Hours booking (calendar + meeting links), AMA Threads & Q&A Board, Mock Interview Marketplace, **AI Auto-Routing Assistant** (answering common queries from AMAs/FAQs before reaching seniors), Interactive Alumni Map, Events & RSVPs, **Earned Titles & Alumni Wrapped Impact Cards** (powered by v0.0 logs) |
| **Phase 3** | Full Job/Referral Board with ranked applicant shortlists, Interview Experience Vault, Structured Mentorship Cohorts (e.g., 6-week matching), Batch Reunions & Giving-Back / Sponsorship modules |
