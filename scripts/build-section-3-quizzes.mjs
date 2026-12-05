import fs from "node:fs";

const raw = JSON.parse(
  fs.readFileSync("Quizzes/Section_3_Quizzes_and_Mission_Cursor_Pack/section-3-quizzes.ar.json", "utf8"),
);

const LESSON_MAP = {
  "3.1 Code Flow": {
    lessonNumber: "3.1",
    title: "Code Flow",
    quizId: "s3-code-flow",
    sourceVideoFilename: "Lecture 2 - Code Flow.mp4",
  },
  "3.2 LLM Flow Control - Part 1": {
    lessonNumber: "3.2",
    title: "LLM Flow Control - Part 1",
    quizId: "s3-llm-flow-part-1",
    sourceVideoFilename: "Lecture 2 - LLM Flow Control - Part 1.mp4",
  },
  "3.3 LLM Flow Control - Part 2": {
    lessonNumber: "3.3",
    title: "LLM Flow Control - Part 2",
    quizId: "s3-llm-flow-part-2",
    sourceVideoFilename: "Lecture 2 - Part 3 - LLM Flow.mp4",
  },
  "3.4 LLM Flow Control - Part 3": {
    lessonNumber: "3.4",
    title: "LLM Flow Control - Part 3",
    quizId: "s3-llm-flow-part-3",
    sourceVideoFilename: "Lecture 2 - Part 4 - LLM Flow.mp4",
  },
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

function letters() {
  return ["a", "b", "c", "d"];
}

function convertQuiz(src, locale) {
  const meta = LESSON_MAP[src.websiteLessonTitle];
  if (!meta) throw new Error(`Unknown lesson mapping: ${src.websiteLessonTitle}`);

  return {
    quizId: meta.quizId,
    lessonId: null,
    title: meta.title,
    kind: "formative",
    sourceVideoFilename: meta.sourceVideoFilename,
    sourceSrtFilename: src.sourceFile,
    questions: src.questions.map((q) => {
      const ids = letters();
      const options = q.options.map((opt, i) => ({
        id: ids[i],
        text: opt.text,
        feedback: opt.feedback,
      }));
      const correctIndex = q.options.findIndex((o) => o.id === q.correctOptionId);
      if (correctIndex < 0) throw new Error(`Missing correct option for ${q.id}`);
      return {
        id: q.id,
        type: "single_choice",
        prompt: q.question,
        options,
        correctOptionId: ids[correctIndex],
        explanation: q.explanation,
        review: {
          sourceVideoFilename: meta.sourceVideoFilename,
          sourceSrtFilename: src.sourceFile,
          startSeconds: q.review.startSeconds,
          endSeconds: q.review.endSeconds,
          displayRange: formatRange(q.review.startSeconds, q.review.endSeconds),
          buttonLabel:
            locale === "en"
              ? `Review around ${formatRange(q.review.startSeconds, q.review.startSeconds)}`
              : `راجع النقطة دي عند ${formatRange(q.review.startSeconds, q.review.startSeconds)}`,
        },
      };
    }),
    lessonNumber: meta.lessonNumber,
    displayTitle: `${meta.lessonNumber} ${meta.title}`,
    sectionNumber: "3",
    sectionTitle: "Agentic System",
    enabled: true,
    mappingStatus: "website_labels_matched",
  };
}

const arLessons = raw.quizzes.map((q) => convertQuiz(q, "ar"));
const arPack = {
  schemaVersion: 1,
  contentVersion: "section-3-agentic-system-v1",
  language: "ar-EG",
  direction: "rtl",
  courseTitle: "Agentic Engineering",
  sectionNumber: "3",
  sectionTitle: "Agentic System",
  purpose: "formative_learning",
  lessons: arLessons,
};

fs.mkdirSync("src/data/quizzes", { recursive: true });
fs.writeFileSync("src/data/quizzes/section-3.ar.json", JSON.stringify(arPack, null, 2) + "\n");
console.log(
  "wrote section-3.ar.json",
  arLessons.length,
  "quizzes",
  arLessons.reduce((n, l) => n + l.questions.length, 0),
  "questions",
);
