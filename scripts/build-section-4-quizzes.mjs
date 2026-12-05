import fs from "node:fs";

const raw = JSON.parse(
  fs.readFileSync("Quizzes/Section_4_Quizzes_and_Mission_Cursor_Pack/section-4-quizzes.ar.json", "utf8"),
);

/** Match by source lesson id → exact website chapter/lesson titles (not pack ordinals). */
const LESSON_MAP = {
  "s4-l1": {
    lessonNumber: "4.1",
    title: "What is an AI Agent?",
    quizId: "s4-ai-agent",
    sourceVideoFilename: "AI Agent.mp4",
  },
  "s4-l2": {
    lessonNumber: "4.2",
    title: "Agentic System Mindset",
    quizId: "s4-mindset",
    sourceVideoFilename: "Lecture 2 - Agentic System Mindset and Types.mp4",
  },
  "s4-l3": {
    lessonNumber: "4.3",
    title: "Prompt Chaining",
    quizId: "s4-prompt-chaining",
    sourceVideoFilename: "Design Patterns - Prompt Chaining.mp4",
  },
  "s4-l4": {
    lessonNumber: "4.4",
    title: "Router",
    quizId: "s4-router",
    sourceVideoFilename: "Router.mp4",
  },
  "s4-l5": {
    lessonNumber: "4.5",
    title: "Parallelization",
    quizId: "s4-parallelization",
    sourceVideoFilename: "Parallelization.mp4",
  },
  "s4-l6": {
    lessonNumber: "4.6",
    title: "Orchestration",
    quizId: "s4-orchestration",
    sourceVideoFilename: "Orch.mp4",
  },
  "s4-l7": {
    lessonNumber: "4.7",
    title: "Reviewer Optimizer",
    quizId: "s4-reviewer-optimizer",
    sourceVideoFilename: "2 - Reviewer Optimizer.mp4",
  },
  "s4-l8": {
    lessonNumber: "4.8",
    title: "Async",
    quizId: "s4-async",
    sourceVideoFilename: "3 - Async.mp4",
  },
  "s4-l9": {
    lessonNumber: "4.9",
    title: "Gradio",
    quizId: "s4-gradio",
    sourceVideoFilename: "4 - gradio.mp4",
  },
  "s4-l10": {
    lessonNumber: "4.10",
    title: "Practice",
    quizId: "s4-practice",
    sourceVideoFilename: "5 - Practice.mp4",
  },
};

const SECTION_TITLE = "Agentic Design Patterns";

function formatRange(start, end) {
  const fmt = (s) => {
    const total = Math.max(0, Math.floor(s));
    const m = Math.floor(total / 60);
    const sec = total % 60;
    return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };
  return `${fmt(start)}–${fmt(end)}`;
}

function toOptionId(choiceId) {
  return String(choiceId).trim().toLowerCase();
}

function convertLesson(src, locale) {
  const meta = LESSON_MAP[src.id];
  if (!meta) throw new Error(`Unknown lesson mapping: ${src.id}`);
  if (src.sourceVideo !== meta.sourceVideoFilename) {
    throw new Error(
      `Source video mismatch for ${src.id}: pack=${src.sourceVideo} map=${meta.sourceVideoFilename}`,
    );
  }

  return {
    quizId: meta.quizId,
    lessonId: null,
    title: meta.title,
    kind: "formative",
    sourceVideoFilename: meta.sourceVideoFilename,
    sourceSrtFilename: `${meta.sourceVideoFilename}.srt`,
    questions: src.questions.map((q) => {
      const options = q.choices.map((opt) => ({
        id: toOptionId(opt.id),
        text: opt.text,
        feedback: opt.feedback,
      }));
      const correctOptionId = toOptionId(q.correctChoiceId);
      if (!options.some((o) => o.id === correctOptionId)) {
        throw new Error(`Missing correct option for ${q.id}`);
      }
      return {
        id: q.id,
        type: "single_choice",
        prompt: q.question,
        options,
        correctOptionId,
        explanation: q.explanation,
        review: {
          sourceVideoFilename: meta.sourceVideoFilename,
          sourceSrtFilename: `${meta.sourceVideoFilename}.srt`,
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
    sectionNumber: "4",
    sectionTitle: SECTION_TITLE,
    enabled: true,
    mappingStatus: "website_labels_matched",
  };
}

const arLessons = raw.lessons.map((lesson) => convertLesson(lesson, "ar"));
const arPack = {
  schemaVersion: 1,
  contentVersion: "section-4-design-patterns-v1",
  language: "ar-EG",
  direction: "rtl",
  courseTitle: "Agentic Engineering",
  sectionNumber: "4",
  sectionTitle: SECTION_TITLE,
  purpose: "formative_learning",
  lessons: arLessons,
};

fs.mkdirSync("src/data/quizzes", { recursive: true });
fs.writeFileSync("src/data/quizzes/section-4.ar.json", JSON.stringify(arPack, null, 2) + "\n");
console.log(
  "wrote section-4.ar.json",
  arLessons.length,
  "quizzes",
  arLessons.reduce((n, l) => n + l.questions.length, 0),
  "questions",
);
