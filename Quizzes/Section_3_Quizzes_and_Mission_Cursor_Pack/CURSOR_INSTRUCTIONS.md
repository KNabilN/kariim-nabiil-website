# Section 3 — Agentic System
Implement the supplied content in the existing course website. Inspect the current Section 1 and 2 quiz and mission code first; adapt these reference schemas to existing types rather than creating parallel engines. Preserve existing lesson data and progress.

## Exact mapping
Match chapter `Agentic System` (section 3) and exact numbered display labels below. If the stored title omits the display number, resolve by chapter plus normalized title and verify ordinal/ID; fail closed on ambiguity. The source filename numbering is not the website numbering.
- 3.1 Code Flow → Lecture 2 - Code Flow.mp4.srt
- 3.2 LLM Flow Control - Part 1 → Lecture 2 - LLM Flow Control - Part 1.mp4.srt
- 3.3 LLM Flow Control - Part 2 → Lecture 2 - Part 3 - LLM Flow.mp4.srt
- 3.4 LLM Flow Control - Part 3 → Lecture 2 - Part 4 - LLM Flow.mp4.srt

## Quizzes
Import 30 Arabic questions (7/8/8/7). Each has four options, individual feedback, stable IDs, answer key, explanation and SRT review interval. Use existing RTL layout, attempt lifecycle, first-answer score vs eventual mastery, and existing authorized persistence. Never loosen access policies or duplicate the schema. Preserve existing versions and records. Shuffle display only if stable option IDs remain unchanged. For incorrect answers show specific feedback and review link. With Drive embed, scroll to the video and display mm:ss range; seek only if the actual player supports it. Verify the uploaded videos match the supplied timestamps.

## Story mission: Router Rescue
One section-end mission after 3.4, in preview until instructor approval. Reuse existing styling, navigation and persistence. The JSON is the content contract; mission-engine.mjs is a reference, not a separate production app. All stages are deterministic, no external API, no real credentials, no eval or arbitrary dispatch. Show a visible simulation label and use fictional client Marwan. Do not claim free-text understanding: only the predefined fixtures have simulated model responses.
- legacyTrace: present three selectable requests, execute legacy() on Run, show branch and result/error, record each executed case. Require all three plus correct diagnosis. Explain that defaulting to division is the deliberately flawed lecture example.
- order: provide rearrangeable cards (keyboard-accessible up/down or selection alternatives), validate on submit.
- match: one select/drop target per item, unique stable keys; validate mappings.
- fields: render one select per field; show preview of assembled messages and mock response_format, use code display LTR.
- acceptance: let learner predict result/error for each fixture BEFORE Run; reveal dispatch result and trace only after prediction; allow retry, store successful predictions and run history. Never expose expected answers in visible UI ahead of attempts. Display parse → validate → dispatch → result or error. Use numeric input or result/error options, normalize numeric predictions to canonical string; do not allow arbitrary code.
- Show hints, incorrect/success feedback, review lesson links, progress and completion screen. Require stage validation, not just Next clicks. No timer or punitive scoring. Keep selections and stage progress across language switches (Arabic RTL/English LTR) and reloads using existing student-scoped storage. Keep code/JSON LTR. Localize generated status, traces and all controls; stable IDs are language-neutral.
- Mark allowlisted dispatch, malformed JSON, missing operands and division-by-zero checks as engineering safeguards extending the lecture, not claims that these were taught verbatim. Preserve `root` key used in lecture, despite route being the conventional spelling. Do not implement actual tool calling here; next lecture introduces tools.

## Tests and publishing
Run `node test-mission.mjs` in this package for reference checks, then repository tests and build. Add UI integration tests for all stages, wrong-answer retries, language changes, reload, section isolation, lesson mapping, missing/unsupported player behavior and student data isolation. Check mobile and keyboard interaction. Verify no model API requests are made. Review with instructor before publishing mission. Report executed tests separately from blocked/unexecuted tests; do not deploy security changes automatically.
