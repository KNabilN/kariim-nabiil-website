# Section 11 — CrewAI integration

Inspect the existing Section 8 quiz and mission implementation first. Reuse its components, attempt tracking, persistence, authorization, styling, RTL/LTR and routes. Do not change previous sections. Map by exact section and lesson title/number, resolving actual database IDs. Abort on ambiguous mappings. Import the 26 questions idempotently using their stable IDs; retain per-option explanations, first-attempt scoring, eventual mastery and timestamp links. Confirm SRT offsets against actual video playback before publishing.

## Crew Command: The Hiring Desk

Add after 11.8 Memory. Use the bilingual mission JSON as the content source. Estimated duration 15 minutes; no timer, hints and retries permitted. Build a visual simulated notebook with agent cards, task contracts, a process graph, execution traces and final draft preview. Persist stable IDs, selections, completed stages, attempts and current stage using existing per-student storage; language switching only changes presentation. Localize all UI and feedback, keep code LTR, provide keyboard alternatives for ordering.

Stage interaction contracts (expected values in JSON are reference answers, not UI defaults):
1. Drag/reorder business deliverables; show dependency connections.
2. Match role/goal/backstory; show three agent cards (evaluator, researcher, writer) with localized responsibilities. Role/goal/backstory are conceptual configuration fields, not an actual model invocation.
3. Assign evaluation task and construct schema; show valid fixture plus invalid field-type example. Render localized fixture text as plain strings before validation.
4. Build a crew with ordered tasks and selected process; kickoff reveals evaluator output, research fixture and writer draft in sequence. Explain hierarchical mode conceptually, do not claim it is necessarily parallel.
5. Attach mock search to researcher; show local market fixture, with salary unavailable. Show tool error when missing or incorrectly assigned. No real Serper account, credentials or network.
6. Arrange Python lines and assign custom tool to writer; code is illustrative, not executable. Use existing safe local formatting function; never execute arbitrary student code.
7. Select JSON for evaluation, text for description, safe HTML preview for formatting. Escape all text and render with trusted components; do not inject arbitrary HTML or publish anything. Show source fixture and explicit human review requirement.
8. Simulate short-term session context, durable approved facts across sessions and entity relationships; provide switch-user and clear-session controls, no real personal data. Entity relationship display is conceptual, not a claim about physical storage. Keep simulation separate from production student memory.
9. Run all six acceptance cases; require successful test traces, not just selecting case IDs. Show status, evidence availability and failure reasons in both languages. No successful completion if a case fails.

The reference engine uses Node fs only for loading fixture JSON in tests. In browser code import JSON using the existing build system; do not bundle Node fs. Use validateStage for configuration checks; additionally enforce actual run state for kickoff/search/acceptance cases. All examples are deterministic fixed fixtures, not general-purpose AI. Never call CrewAI, LLM, search or publishing APIs. No keys or new subscriptions. Use a separate fixture state namespace per mission/student; validate completion and attempts using existing trusted application architecture.

Run `node test-mission.mjs`, existing repo tests and production build. Test Arabic and English, refresh/retry, keyboard operation, two students, wrong answers, timestamp seeking and duplicate import. Keep mission in preview until approved. No claims about actual CrewAI package APIs beyond lecture examples: memory APIs and storage vary by installed version; do not install/update CrewAI for this mission.
