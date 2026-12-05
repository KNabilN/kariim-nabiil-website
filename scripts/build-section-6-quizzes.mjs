import fs from "node:fs";

const raw = JSON.parse(
  fs.readFileSync("Quizzes/Section_6_Quizzes_and_Mission_Cursor_Pack/section-6-quizzes.ar.json", "utf8"),
);

const SECTION_TITLE = "Agent Tools";

const QUIZ_IDS = {
  "s6-l1": "s6-llm-limitations",
  "s6-l2": "s6-what-are-tools",
  "s6-l3": "s6-openrouter",
  "s6-l4": "s6-tools-description",
  "s6-l5": "s6-not-that-smart",
  "s6-l6": "s6-tool-decision",
  "s6-l7": "s6-tool-calling",
  "s6-l8": "s6-push-notification",
};

function parseTimestamp(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const text = String(value || "").trim().replace(",", ".");
  const parts = text.split(":");
  if (parts.length !== 3) throw new Error(`Bad timestamp: ${value}`);
  const [hh, mm, ss] = parts.map(Number);
  if (![hh, mm, ss].every(Number.isFinite)) throw new Error(`Bad timestamp: ${value}`);
  return hh * 3600 + mm * 60 + ss;
}

function formatRange(start, end) {
  const fmt = (s) => {
    const total = Math.max(0, Math.floor(s));
    const m = Math.floor(total / 60);
    const sec = total % 60;
    return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };
  return `${fmt(start)}–${fmt(end)}`;
}

function videoFromSrt(source) {
  return String(source || "").replace(/\.srt$/i, "");
}

function convertLesson(src, locale) {
  const quizId = QUIZ_IDS[src.id];
  if (!quizId) throw new Error(`Unknown lesson id ${src.id}`);
  const sourceSrt = src.questions[0]?.review?.source;
  if (!sourceSrt) throw new Error(`Missing review source for ${src.id}`);
  const sourceVideoFilename = videoFromSrt(sourceSrt);

  return {
    quizId,
    lessonId: null,
    title: src.lessonTitle,
    kind: "formative",
    sourceVideoFilename,
    sourceSrtFilename: sourceSrt,
    questions: src.questions.map((q) => {
      const options = q.options.map((opt) => ({
        id: opt.id,
        text: opt.text,
        feedback: opt.feedback,
      }));
      const correct = q.options.find((o) => o.isCorrect) || q.options.find((o) => o.id === q.correctOptionId);
      if (!correct) throw new Error(`No correct option for ${q.id}`);
      const startSeconds = parseTimestamp(q.review.startSeconds ?? q.review.start);
      const endSeconds = parseTimestamp(q.review.endSeconds ?? q.review.end);
      return {
        id: q.id,
        type: "single_choice",
        prompt: q.question,
        options,
        correctOptionId: correct.id,
        explanation: q.explanation || correct.feedback,
        review: {
          sourceVideoFilename: videoFromSrt(q.review.source),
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
    }),
    lessonNumber: src.lessonNumber,
    displayTitle: `${src.lessonNumber} ${src.lessonTitle}`,
    sectionNumber: "6",
    sectionTitle: SECTION_TITLE,
    enabled: true,
    mappingStatus: "website_labels_matched",
  };
}

const arLessons = raw.map((lesson) => convertLesson(lesson, "ar"));
const arPack = {
  schemaVersion: 1,
  contentVersion: "section-6-agent-tools-v1",
  language: "ar-EG",
  direction: "rtl",
  courseTitle: "Agentic Engineering",
  sectionNumber: "6",
  sectionTitle: SECTION_TITLE,
  purpose: "formative_learning",
  lessons: arLessons,
};

fs.mkdirSync("src/data/quizzes", { recursive: true });
fs.writeFileSync("src/data/quizzes/section-6.ar.json", JSON.stringify(arPack, null, 2) + "\n");
console.log(
  "wrote section-6.ar.json",
  arLessons.length,
  "quizzes",
  arLessons.reduce((n, l) => n + l.questions.length, 0),
  "questions",
);
