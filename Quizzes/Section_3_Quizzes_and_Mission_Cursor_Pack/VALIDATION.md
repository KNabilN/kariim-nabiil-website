# Validation
- PASS: 30 questions, 120 distinct-per-question options with individual feedback, exactly one correct choice per question.
- PASS: all 30 timestamp intervals derived from actual matching SRT cue start/end values; source text reviewed against the relevant lesson topics. Actual website player/video alignment not tested.
- PASS: bilingual object completeness (Arabic and English nonempty).
- PASS: Node reference logic — 7 stages, 8 acceptance fixtures, 3 legacy traces, 5 additional safety checks.
- NOT RUN: repository UI, database, security, deployment and actual student persistence tests (repository not available here).

## Source clarifications
- Part 2 transcript describes choices[0] as if it controls the number of attempts. It actually reads the first returned choice. The corresponding question explicitly teaches this correction.
- JSON mode requests syntactically structured output on supported models, not guaranteed correct keys/values. Parsing is distinct from schema/value validation.
- The last lesson demonstrates dispatch by function name; exact Python helper name is unclear in transcription. No guess is made about that helper. Reference implementation intentionally uses an allowlisted mapping, not unrestricted name lookup.
- Legacy fallback to division is intentionally flawed and is simulated only for teaching. Missing/invalid operands, unknown route, division by zero and malformed JSON are engineering extensions for safe implementation.
- Transcript references are to four supplied videos. All four screenshot lessons are covered; actual site IDs and existing component contracts remain to be verified by Cursor.
