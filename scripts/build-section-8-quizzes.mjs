import fs from "node:fs";

const raw = JSON.parse(
  fs.readFileSync("Quizzes/Section_8_Quizzes_and_Mission_Cursor_Pack/section-8-quizzes.ar.json", "utf8"),
);

const SECTION_TITLE = "RAG in Code";

const QUIZ_IDS = {
  "8.1": "s8-pre-processing",
  "8.2": "s8-rag-coding-part-1",
  "8.3": "s8-rag-coding-part-2",
  "8.4": "s8-rag-coding-part-3",
  "8.5": "s8-rag-coding-part-4",
};

function formatRange(start, end) {
  const fmt = (s) => {
    const total = Math.max(0, Math.floor(s));
    const m = Math.floor(total / 60);
    const sec = total % 60;
    return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };
  return `${fmt(start)}–${fmt(end)}`;
}

function parseTimestamp(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const text = String(value || "").trim().replace(",", ".");
  const parts = text.split(":");
  if (parts.length !== 3) throw new Error(`Bad timestamp: ${value}`);
  const [hh, mm, ss] = parts.map(Number);
  if (![hh, mm, ss].every(Number.isFinite)) throw new Error(`Bad timestamp: ${value}`);
  return hh * 3600 + mm * 60 + ss;
}

function videoFromSrt(source) {
  return String(source || "").replace(/\.srt$/i, "");
}

function convertQuestion(q, locale, sourceVideoFilename) {
  const options = q.options.map((opt) => ({
    id: String(opt.id),
    text: opt.text,
    feedback: opt.feedback,
  }));
  const correct =
    q.options.find((o) => o.isCorrect) ||
    q.options.find((o) => String(o.id) === String(q.correctOptionId));
  if (!correct) throw new Error(`No correct option for ${q.id}`);
  const startSeconds = parseTimestamp(q.review.startSeconds ?? q.review.start);
  const endSeconds = parseTimestamp(q.review.endSeconds ?? q.review.end);
  return {
    id: q.id,
    type: "single_choice",
    prompt: q.question,
    options,
    correctOptionId: String(correct.id),
    explanation: q.explanation || correct.feedback,
    review: {
      sourceVideoFilename,
      sourceSrtFilename: q.review.source,
      startSeconds,
      endSeconds,
      displayRange: formatRange(startSeconds, endSeconds),
      buttonLabel:
        locale === "en"
          ? `Review around ${formatRange(startSeconds, startSeconds)}`
          : `راجع النقطة دي عند ${formatRange(startSeconds, startSeconds)}`,
    },
  };
}

const lessons = raw.lessons.map((lesson) => {
  const quizId = QUIZ_IDS[lesson.number];
  if (!quizId) throw new Error(`Unknown lesson ${lesson.number}`);
  if (lesson.title !== raw.questions.find((q) => q.lessonNumber === lesson.number)?.lessonTitle) {
    // titles should match website; pack lessons already use website titles
  }
  const qs = raw.questions.filter((q) => q.lessonNumber === lesson.number);
  if (!qs.length) throw new Error(`No questions for ${lesson.number}`);
  const sourceVideoFilename = videoFromSrt(lesson.source);
  return {
    quizId,
    lessonId: null,
    title: lesson.title,
    kind: "formative",
    sourceVideoFilename,
    sourceSrtFilename: lesson.source,
    questions: qs.map((q) => convertQuestion(q, "ar", sourceVideoFilename)),
    lessonNumber: lesson.number,
    displayTitle: `${lesson.number} ${lesson.title}`,
    sectionNumber: "8",
    sectionTitle: SECTION_TITLE,
    enabled: true,
    mappingStatus: "website_labels_matched",
  };
});

const arPack = {
  schemaVersion: 1,
  contentVersion: "section-8-rag-in-code-v1",
  language: "ar-EG",
  direction: "rtl",
  courseTitle: "Agentic Engineering",
  sectionNumber: "8",
  sectionTitle: SECTION_TITLE,
  purpose: "formative_learning",
  lessons,
};

fs.mkdirSync("src/data/quizzes", { recursive: true });
fs.writeFileSync("src/data/quizzes/section-8.ar.json", JSON.stringify(arPack, null, 2) + "\n");
console.log(
  "wrote section-8.ar.json",
  lessons.length,
  "quizzes",
  lessons.reduce((n, l) => n + l.questions.length, 0),
  "questions",
);
