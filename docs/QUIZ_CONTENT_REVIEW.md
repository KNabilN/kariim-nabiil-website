# Quiz Content Review

Reviewed all Arabic and English quiz files in `src/data/quizzes/` and the UI/dialogue wording in `src/data/missions/section-11.bilingual.json`.

## Changes

- `src/data/quizzes/lecture-1.ar.json` — `l01-llms-q01` — `prompt` — `لو اسم جديد مش موجود ككلمة كاملة في مفردات الـTokenizer، إيه الفكرة اللي شرحها مثال Iworkspace؟` → `لو اسم جديد زي Iworkspace مش موجود ككلمة كاملة في مفردات الـTokenizer، إزاي ممكن يتعامل معاه؟` — Makes the example and the requested action explicit.
- `src/data/quizzes/lecture-1.en.json` — `l01-llms-q01` — `prompt` — `If a new name is not present as a whole word in the Tokenizer vocabulary, what idea does the Iworkspace example explain?` → `If a new name such as Iworkspace is not present as a whole word in the Tokenizer vocabulary, how can the Tokenizer handle it?` — Matches the clearer Arabic wording and asks a direct question.
- `src/data/quizzes/lecture-1.en.json` — `l01-ai-foundations-q05` — `options[d].text` — `The target output, while the other information are input features.` → `The target output, while the other information is made up of input features.` — Fixes English grammar without changing meaning.
- `src/data/quizzes/section-2.ar.json` — `s2-1-08` — `prompt` — `ما القيم التي يمر عليها for i in range(3)؟` → `إيه القيم اللي بيمر عليها for i in range(3)؟` — Uses clear Egyptian Arabic while retaining the code term.
- `src/data/quizzes/section-2.ar.json` — `s2-1-10` — `options[c].feedback` — `تعريف الدالة لا ينفذ جسمها تلقائيًا.` → `صح. بتنادي على الـfunction باسمها وبعده أقواس؛ تعريفها بـdef لوحده مش بيشغّل جسمها.` — Explains why the selected option is correct.
- `src/data/quizzes/section-2.ar.json` — `s2-1-10` — `explanation` — `تعريف الدالة لا ينفذ جسمها تلقائيًا.` → `بعد تعريف الـfunction بـdef، بتشغّلها عن طريق اسمها وبعده أقواس؛ كتابة الاسم لوحده بتشير للـfunction من غير ما تستدعيها.` — States the required call syntax and distinguishes reference from invocation.
- `src/data/quizzes/section-4.ar.json` — `s4-l2-q01` — `explanation` — `زيادة المهام والأدوات قد تعقد عمل النموذج.` → `لما كل مكون يركز على مسؤولية محددة، بيقل حجم المهام والسياق والأدوات اللي محتاج يتعامل معاها.` — Directly explains the benefit asked about.
- `src/data/quizzes/section-4.en.json` — `s4-l2-q01` — `explanation` — `Giving one component more tasks and tools can make the model's work more complex.` → `When each component focuses on one responsibility, it handles fewer tasks, less context, and fewer tools.` — Matches the improved Arabic explanation.
- `src/data/quizzes/section-4.ar.json` — `s4-l9-q03` — `explanation` — `مثال الدرس يستخدم حقول نص.` → `inputs بتحدد مكونات إدخال البيانات، وoutputs بتحدد المكونات اللي هتعرض النتيجة.` — Explains both UI fields instead of only naming the example.
- `src/data/quizzes/section-4.en.json` — `s4-l9-q03` — `explanation` — `The lesson example uses text fields.` → `inputs defines the data-entry components, while outputs defines the components that display the result.` — Matches the improved Arabic explanation.
- `src/data/quizzes/section-8.ar.json` — `s8-l5-q08` — `options[3].feedback` — `الجزء ده مقدمة مش تنفيذ كامل.` → `صح. Hybrid Search بيدمج إشارات البحث الدلالي والبحث بالكلمات عشان يرتب النتائج باستخدام الطريقتين.` — Explains why the option is correct.
- `src/data/quizzes/section-8.ar.json` — `s8-l5-q08` — `explanation` — `الجزء ده مقدمة مش تنفيذ كامل.` → `Hybrid Search بيدمج نتائج أو درجات البحث الدلالي والبحث بالكلمات بدل الاعتماد على طريقة واحدة.` — Defines the concept rather than commenting only on lesson scope.
- `src/data/quizzes/section-8.en.json` — `s8-l5-q08` — `options[3].feedback` — `This part is an introduction, not a complete implementation.` → `Correct. Hybrid Search combines semantic and keyword signals so ranking can use both approaches.` — Matches the improved Arabic feedback.
- `src/data/quizzes/section-8.en.json` — `s8-l5-q08` — `explanation` — `This part is an introduction, not a complete implementation.` → `Hybrid Search combines semantic and keyword results or scores instead of relying on only one retrieval method.` — Matches the improved Arabic explanation.
- `src/data/quizzes/section-11.ar.json` — `s11-l7-q03` — `prompt` — `إيه دور style job description في المثال؟` → `إيه دور أداة style_job_description في المثال؟` — Identifies the code symbol as a tool and preserves its exact technical name.
- `src/data/quizzes/section-11.en.json` — `s11-l7-q03` — `prompt` — `What is the role of style job description in the example?` → `What is the role of the style_job_description tool in the example?` — Identifies the code symbol precisely and matches Arabic.
- `src/data/missions/section-11.bilingual.json` — stage `task` — `title.ar` — `حدد عقد المخرجات` → `حدد عقد المهمة` — Aligns the Arabic title with “task contract,” not only output format.
- `src/data/missions/section-11.bilingual.json` — stage `tools` — `instruction.ar` — `اربط أداة البحث التجريبية بالباحث وشغل مثال البحث.` → `اربط أداة البحث التجريبية بالباحث وشغّل بيانات البحث التجريبية.` — Clarifies that the learner runs the supplied search fixture.

## Packs with no content changes

- `src/data/quizzes/section-2.en.json` — no content changes.
- `src/data/quizzes/section-3.ar.json` — no content changes.
- `src/data/quizzes/section-3.en.json` — no content changes.
- `src/data/quizzes/section-6.ar.json` — no content changes.
- `src/data/quizzes/section-6.en.json` — no content changes.
- `src/data/quizzes/section-7.ar.json` — no content changes.
- `src/data/quizzes/section-7.en.json` — no content changes.

## Parity result

No mismatches were found in paired AR/EN `quizId` values, question IDs, option IDs, `correctOptionId` values, or review start/end seconds. No schema or content versions were changed.
