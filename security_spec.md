# Security Specification — CNTT 4.0 Quiz Application

## 1. Data Invariants
1. **Identity & Email Verification**: Every user read/write requires a signed-in Google account with `request.auth.token.email_verified == true`.
2. **Admin Privilege**: Only `quocnb3@fpt.edu.vn` (with `email_verified == true`) or a trusted UID in `/admins/{uid}` has admin privileges. No user can set or modify role/admin fields on `/users/{userId}`.
3. **PII Isolation**: `/users/{userId}` and `/submissions/{submissionId}` contain student emails, full names, and student codes (`MSSV`). Non-admin users may only `get` and `list` documents where `ownerId == request.auth.uid` / `userId == request.auth.uid`.
4. **Submission Integrity & Immutability**: Students can create a submission for themselves with exactly 50 answers, valid score bounds (`0..10`), `correctCount + wrongCount + unansweredCount == 50`, `durationSeconds` in `0..2700`, and server timestamp `request.time`. Students cannot update or delete submissions after creation.
5. **Strict Key & Size Bounds**: Every string field enforces explicit `.size()` min/max bounds matching `firebase-blueprint.json`; `keys().hasAll(...) && keys().hasOnly(...)` blocks shadow fields.

## 2. Dirty Dozen Malicious Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Admin Spoof**: Sign in with `email: "quocnb3@fpt.edu.vn"`, `email_verified: false` -> attempt `list /submissions`.
2. **Student Reads Other Student's Profile**: Student A calls `get /users/studentB`.
3. **Student Lists All Submissions**: Student A calls `list /submissions` without `where('userId', '==', studentA)`.
4. **Shadow Field Injection on Profile**: Student A creates `/users/studentA` with extra field `isAdmin: true` or `role: "admin"`.
5. **Shadow Field Injection on Submission**: Student A creates `/submissions/sub1` with extra field `verifiedScore: 10`.
6. **Score Tampering / Out-of-Bounds**: Student A creates submission with `score10: 15`, `correctCount: 51`, or mismatched sum `correctCount + wrongCount + unansweredCount != 50`.
7. **Identity Spoofing on Submission**: Student A creates submission with `userId: "studentB"` or `email: "other@fpt.edu.vn"`.
8. **Score Update After Submit**: Student A attempts `update /submissions/sub1` to change `score10` or `correctCount`.
9. **Submission Deletion by Student**: Student A attempts `delete /submissions/sub1`.
10. **Client-Forged Timestamp**: Student A creates submission with hardcoded `createdAt` not equal to `request.time`.
11. **Resource Poisoning via Oversized String / Bad ID**: Create `/users/bad!id` or `fullName` with 5000 chars or `answers` list of length 5000.
12. **Self-Elevation to Admin Directory**: Student A attempts `create /admins/studentA`.
