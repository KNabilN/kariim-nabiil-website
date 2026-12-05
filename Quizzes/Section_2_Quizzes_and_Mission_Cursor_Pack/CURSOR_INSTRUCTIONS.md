# Section 2 — Cursor implementation brief

## Scope and placement
Implement the six active Arabic quizzes from `section-2-quizzes.ar.json` using the EXISTING lesson quiz UI, persistence, versioning, and scoring. Inspect Section 1 files and adapt the supplied content schema to the existing contract; do not create a parallel quiz system. Resolve exact chapter title and lesson IDs from the actual repository, matching section number and exact displayed title/number (some repositories store the number separately). Never match by video upload order or fuzzy title. Stop and report any ambiguous mapping. 2.5 Google Colab comes from source file 6; 2.6 comes from source 4 and 2.7 from source 5. No source was provided for 2.8 AI Agent Code or 2.1; leave them untouched. Do not modify Section 1.

## Quiz behavior
- Render after lesson resources, with existing design and Arabic RTL. Show four choices, one correct. Display the selected option's specific feedback on submission and a review range on wrong answers.
- Use supplied stable question IDs and choice IDs. Scope choice IDs to question. Adapt IDs to repository conventions without collisions; preserve question versions and prior attempts. Shuffle once if existing behavior supports it, not on rerender.
- Persist first answer, latest answer, attempt count and sticky mastery using existing authorized, atomic, idempotent backend. Do not weaken RLS, token issuance or RPC restrictions; never add public table writes. Existing security verification is not assumed complete. Report any blocker instead of bypassing it.
- Review times are seconds relative to each source video; use the actual player seek capability if available; otherwise scroll to the video and display start/end as MM:SS. Never pretend Google Drive embeds can seek when unsupported. Do not rebase timestamps across lessons.
- Keep explanations learner-friendly. Do not present API pricing, model availability, or provider-specific settings from old recordings as current facts. Do not display real API keys.
- Do not automatically gate course progression or replace the existing quiz completion logic.

## Mission — one connected story
Read `section-2-story-mission.bilingual.json`. Reuse the existing Section 1 mission framework, visual style, components and locale selector. This is a new versioned mission, not a replacement. Final placement is after 2.8 AI Agent Code, but content is explicitly DRAFT: expose only a developer preview, never a student-facing completion requirement or published mission until instructor supplies 2.8 and approves coverage. Preview after 2.7 only in development. Add a stage for 2.8 after source arrives, if appropriate.

Create a fictional HR support scenario, not an automated hiring decision. Use the provided fictional CV, no actual user data. Give the student a persistent story header, stage count, client dialogue, interactive workbench and review button. Seven stages: workflow ordering, Python data mapping, local setup command ordering, Colab portability checklist, mock API request assembly, AI-generated-code review, and test/delivery. Make interactions visual rather than seven quiz cards: movable sequence cards with accessible up/down controls, matching dropdowns or connectors, simulated terminal, mock request panel and simulated chat test console. Never execute learner input as code or make external requests. Use pure deterministic checks from `mission-engine.mjs` or equivalent. For match tasks use stable IDs. Initial order must not be correct by default; shuffle stable per attempt. For multi-select show feedback on missing and extra selections without revealing unrelated solutions; for match/order highlight erroneous positions and show stage hint. After success show the provided success dialogue and allow advancing; back navigation retains answers. Completion requires all stages validated. No countdown, lives, or penalty. Restart requires intentional confirmation and affects only this mission.

### Test console
Display fictional CV and fixed simulated inputs/outputs from final stage. On matching successfully, render a transcript in selected language: question about skills -> Python and SQL; question about university -> not stated; exit -> conversation closed (no further request). No network, keys, actual PDF upload, external services, runtime code execution or LLM calls. No real candidate evaluation. Show the simulation label throughout.

### Bilingual requirements
All mission text, including client dialogue, stages, labels, hints, feedback, success, fixture and completion, comes from locale fields. Localize any additional UI labels (move up/down, confirmation, errors, accessibility names). Arabic RTL and English LTR; code, paths and identifiers remain LTR. Switching language must preserve current stage, selections/order, success flags and progress; use stable IDs, not translated strings. Keep mission state scoped to student + mission ID + version with the existing safe persistence mechanism where available; for preview use in-memory state or appropriately scoped local state without claiming backend persistence. Do not store real secrets or personal documents.

## Acceptance checks
1. Exactly 47 active questions mapped to six existing lesson IDs; Section 1 untouched; 2.8/2.1 untouched. Verify each source range on the correct lesson.
2. Every choice has feedback; incorrect choice opens correct time range; first-attempt score and mastery remain separate. Test reload, repeated submission, two tabs and retry after lost response. Run existing security tests where environment allows, report not-run tests separately.
3. All seven mission stage types pass valid inputs and reject incorrect, empty, duplicate or incomplete input. Verify no stage skipping or false completion.
4. Switch Arabic/English mid-order, mid-match, after validation and at completion; state remains unchanged and direction correct. Test keyboard navigation and mobile layout.
5. No new external service or AI calls. Check network requests from mission during interactions.
6. Production build and test suite pass; student route never exposes pending mission until explicit approval. Provide changed files, screenshots of preview in both languages, and actual test results. Do not deploy database changes or alter unrelated site functionality without approval.

## Important distinction
Source timestamps were extracted from SRT cues, with some broad ranges because transcription is noisy; verify player alignment against actual videos. The synthetic mission scenario and safety improvements are authored instructional material, not a verbatim lecture transcript.
