import fs from "node:fs";

const raw = JSON.parse(
  fs.readFileSync("Quizzes/Section_2_Quizzes_and_Mission_Cursor_Pack/section-2-quizzes.ar.json", "utf8"),
);

const LESSON_MAP = {
  "2.2 Programming Basics": {
    lessonNumber: "2.2",
    title: "Programming Basics",
    quizId: "s2-programming-basics",
    sourceVideoFilename: "1 - Programming Basics.mp4",
  },
  "2.3 API": {
    lessonNumber: "2.3",
    title: "API",
    quizId: "s2-api",
    sourceVideoFilename: "2 - API.mp4",
  },
  "2.4 Environment": {
    lessonNumber: "2.4",
    title: "Environment",
    quizId: "s2-environment",
    sourceVideoFilename: "3 - Environment.mp4",
  },
  "2.5 Google Colab": {
    lessonNumber: "2.5",
    title: "Google Colab",
    quizId: "s2-google-colab",
    sourceVideoFilename: "6 - Google Colab.mp4",
  },
  "2.6 Your First GenAI Application": {
    lessonNumber: "2.6",
    title: "Your First GenAI Application",
    quizId: "s2-first-genai-app",
    sourceVideoFilename: "4 - Your First GenAI Application.mp4",
  },
  "2.7 AI Generated Code": {
    lessonNumber: "2.7",
    title: "AI Generated Code",
    quizId: "s2-ai-generated-code",
    sourceVideoFilename: "5 - AI Generated Code.mp4",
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
    sectionNumber: "2",
    sectionTitle: "Programming Basics",
    enabled: true,
    mappingStatus: "website_labels_matched",
  };
}

const arLessons = raw.quizzes.map((q) => convertQuiz(q, "ar"));
const arPack = {
  schemaVersion: 1,
  contentVersion: "section-2-programming-v1",
  language: "ar-EG",
  direction: "rtl",
  courseTitle: "Agentic Engineering",
  sectionNumber: "2",
  sectionTitle: "Programming Basics",
  purpose: "formative_learning",
  lessons: arLessons,
};

fs.mkdirSync("src/data/quizzes", { recursive: true });
fs.writeFileSync("src/data/quizzes/section-2.ar.json", JSON.stringify(arPack, null, 2) + "\n");
console.log(
  "wrote section-2.ar.json",
  arLessons.length,
  "quizzes",
  arLessons.reduce((n, l) => n + l.questions.length, 0),
  "questions",
);
