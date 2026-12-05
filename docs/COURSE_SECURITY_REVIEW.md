# Course security and permissions review

Report only — no permission or login changes were applied in this pass.  
Recommended follow-up is emailed one-time login plus token-checked RPCs for progress, certificates, and devices.

## Critical

| Finding | Where | Impact | Recommended fix |
|---|---|---|---|
| Email-only student login | `src/components/course/DeviceGate.tsx` | Anyone who knows a registered email can sign in until the device limit is hit. | Emailed OTP / magic link (Supabase Auth or custom). |
| Editable localStorage session | `src/lib/studentSession.ts` (`course_student_session`) | Editing `{ id, email }` impersonates another student. Session restore only checks `is_active`. | Bound session to a server-issued opaque token; reject client-supplied `student_id` without proof. |
| Open `course_students` SELECT | migration `20260403152030…` ~L84–86 | Anon can dump every student email and name (UUIDs for impersonation). | Restrict SELECT to the owning student (token/RPC) or admin/team. |
| Open `course_students` UPDATE | migration `20261122170000…` ~L4–9 | Anon can change any student’s name, email, or `is_active`. | Remove anon UPDATE; use a checked RPC for name updates. |
| Open progress / certificates / devices | `lesson_progress`, `course_certificates`, `student_devices` policies `USING (true)` | Forge progress, forge certificates, register/delete any device. | Token-checked RPCs; revoke direct anon write. |
| Paid content readable without enrolment | `course_lessons` / `course_chapters` published SELECT; `chapter_resources`; storage `course-resources` | Video URLs and resources are public with the anon key. | Enrolment-gated policies or signed URLs via RPC. |

## High

| Finding | Where | Impact | Recommended fix |
|---|---|---|---|
| Anon INSERT on `payment_submissions` with any status | `20260403152030…` | Fake `approved` payments. | Force `status='pending'` in CHECK / trigger; no client-chosen status. |
| Public `payment-screenshots` bucket | same migration | Screenshots readable by anyone. | Private bucket + signed URLs for admin/team. |
| Public SELECT on `course_feedback` | `20261122160000…` | Student emails and comments exposed. | Admin/team SELECT only. |
| Spoofable `course_questions.student_id` | `20261128210000…` | Questions attributed to other students. | Derive `student_id` from access token in an RPC. |

## Medium

| Finding | Where | Impact | Recommended fix |
|---|---|---|---|
| Token minting after device insert | `issue_student_access_token` + open `student_devices` | Anon inserts a device row, then mints a quiz token. | Require OTP-proven identity before device/token writes. |
| Client-trusted quiz correctness | `submit_quiz_answer` `p_is_correct` | Scores can be faked. | Evaluate against server-side quiz content or a signed answer key. |
| Quiz attempts not scoped by course | quiz RPCs | Cross-course progress bleed if quiz IDs collide. | Include `course_id` in attempt uniqueness and lookups. |
| Internal SECURITY DEFINER helpers | quiz migration helpers | `REVOKE … FROM PUBLIC` may leave direct `anon`/`authenticated` EXECUTE grants. | Explicit `REVOKE EXECUTE ON FUNCTION … FROM anon, authenticated`. Confirm on live DB. |

## Already sound

- Admin / team UI gated by Supabase Auth + `RequireRole` + `has_role` RLS.
- Quiz attempt tables: no direct anon table access; writes go through RPCs (modulo client-trusted `p_is_correct` above).
- `src/integrations/supabase/types.ts` matches migrations for public tables and RPCs.

## Follow-ups noted during this polish pass

- Mission engine state and mission lesson completion are **localStorage only**. Certificate logic was adjusted so incomplete mission lessons do not block the certificate; syncing missions to the DB remains a follow-up.
- Feedback dialog used `upsert` without an UPDATE policy; client now inserts and treats unique conflicts as already submitted (no migration).
