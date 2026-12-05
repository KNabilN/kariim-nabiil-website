# Section 7 — RAG
## Integration
Inspect existing quiz and mission components, content schemas and verified student persistence. Adapt supplied data to those schemas without changing prior sections. Map by exact chapter and lesson title, then stable ID; fail closed on ambiguity. Do not create a new auth or database architecture. Keep first-attempt scoring separate from mastery, preserve individual choice feedback and actual review intervals. If the video player cannot seek, show the time range and scroll to player; never fake seek.

| Website lesson | Transcript stem |
|---|---|
| 7.1 RAG Introduction | 1 RAG Intro |
| 7.2 Retrieval | 2 - Retrieval |
| 7.3 Fixed Size Chunking | 3 Fixed Size |
| 7.4 Semantic Chunking | 4 Semantic Chunking |
| 7.5 How Vector Database Works | 7 Indexing and Reranking |

The last mapping is inferred from content, NOT a verified video ID. Compare the full actual video to the source before publishing any 7.5 quiz. The last three questions are specifically flagged review_video_mapping: query enhancement and reranking may belong in a separate website lesson; leave inactive unless footage confirms their presence. Never map to another lesson by guessing. Report actual mapping and count.

## Mission
Mount RAG Rescue after the confirmed final Section 7 lesson. Use existing design and mission engine, stable stage IDs, bilingual RTL/LTR, keyboard-accessible reorder/group controls and persisted selections, current stage and mastery. Localize every visible label, error, and hint. No live calls, credentials, external storage or arbitrary code execution. Use fictional policies only. Reference engine is Node-only because of file loading; import JSON statically in browser and reuse pure functions, not node:fs. Do not expose correct answers via UI before submission; local simulation is educational, not secure certification.

1. Drag/reorder pipeline cards.
2. Filter document cards by region/date, inspect old/new source and choose applicable policy.
3. Display word-indexed colored chunk windows, sliders for size 2–12 and overlap 0–size-1, duplicated word count, and highlight phrase coverage. Words are a proxy, not actual tokens. Keep fixed English specimen in both languages with Arabic explanation.
4. Group source sentence cards into topic buckets; show full original source and optional generated context label. Preserve original text; do not use summaries as evidence.
5. Compare all three modes using supplied normalized mock scores, weight slider, sorted table and top result; keep visited modes in stage state. Do not claim scores are real BM25 or embeddings.
6. Plot supplied 2D vectors and query with selectable points, show cosine scores and rank; explain illustration, not actual embeddings.
7. Show initial candidate list, slider K 1–4, rerank output and exclusion reasons. In this fixture rerank combines relevance and explicit applicability filtering; real reranking does not itself enforce legal validity. Show failure if current policy absent. This stage is supplemental if footage does not cover reranking.
8. Run six fixed cases one by one, show retrieved source card or explicit abstention; student must select expected source or no evidence. Persist completed cases and prevent duplicate completion. No timer or penalties for retries.

Use supplied hints, feedback and source lesson mapping; stage-specific labels can be localized with existing i18n. Show an optional supplementary badge for stage 7 if not in video. Use deterministic results, not free-form LLM simulation. Do not publish until lesson mapping and bilingual UI verified.

## Acceptance
Run node test-mission.mjs, existing tests, build, and actual player review links. Test reload/language switching mid-stage, wrong selections and retries, no cross-student access, immutable first answer and idempotent submissions under existing secure backend. Report what actually ran. Do not claim database tests passed if not run.
