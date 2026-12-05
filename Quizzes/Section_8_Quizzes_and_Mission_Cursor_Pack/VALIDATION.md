# Validation
- 29 questions, 116 options, unique IDs; counts: {'8.1': 4, '8.2': 6, '8.3': 5, '8.4': 6, '8.5': 8}.
- All 29 review intervals checked against exact SRT cue boundaries; actual playback not checked. Some windows intentionally broad due to ASR noise.
- Node reference tests: 95 assertions passed. Includes structural, bilingual stage-field and simulation assertions; not browser or DB tests.
- Mapping inferred by transcript content: Indexing is 8.2, 12 Part 2 is 8.3; confirm video IDs.
- Mission core content is bilingual; final UI localization and accessibility require Cursor verification.
- No actual FAISS, LlamaParse, or LLM calls. Synthetic vectors and CV fixtures.
- Hybrid search is introductory in 8.5; no full hybrid implementation implied.
- Website integration, production build, auth, progress persistence, and playback alignment remain pending.
