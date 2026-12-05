import fs from "node:fs";

const raw = JSON.parse(
  fs.readFileSync("Quizzes/Section_7_Quizzes_and_Mission_Cursor_Pack/section-7-quizzes.ar.json", "utf8"),
);

const SECTION_TITLE = "RAG";

const LESSON_MAP = {
  "7.1 RAG Introduction": {
    lessonNumber: "7.1",
    title: "RAG Introduction",
    quizId: "s7-rag-introduction",
  },
  "7.2 Retrieval": {
    lessonNumber: "7.2",
    title: "Retrieval",
    quizId: "s7-retrieval",
  },
  "7.3 Fixed Size Chunking": {
    lessonNumber: "7.3",
    title: "Fixed Size Chunking",
    quizId: "s7-fixed-size-chunking",
  },
  "7.4 Semantic Chunking": {
    lessonNumber: "7.4",
    title: "Semantic Chunking",
    quizId: "s7-semantic-chunking",
  },
  "7.5 How Vector Database Works": {
    lessonNumber: "7.5",
    title: "How Vector Database Works",
    quizId: "s7-vector-database",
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

function videoFromSrt(source) {
  return String(source || "").replace(/\.srt$/i, "");
}

function toOptionId(id) {
  return String(id).trim().toLowerCase();
}

function convertQuestion(q, locale, sourceVideoFilename) {
  const options = q.choices.map((c) => ({
    id: toOptionId(c.id),
    text: c.text,
    feedback: c.feedback,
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
      sourceVideoFilename,
      sourceSrtFilename: q.review.source,
      startSeconds: q.review.startSeconds,
      endSeconds: q.review.endSeconds,
      displayRange: formatRange(q.review.startSeconds, q.review.endSeconds),
      buttonLabel:
        locale === "en"
          ? `Review around ${formatRange(q.review.startSeconds, q.review.startSeconds)}`
          : `راجع النقطة دي عند ${formatRange(q.review.startSeconds, q.review.startSeconds)}`,
    },
  };
}

function convertLesson(src, locale) {
  const meta = LESSON_MAP[src.lessonTitle];
  if (!meta) throw new Error(`Unknown lesson mapping: ${src.lessonTitle}`);
  const ready = src.questions.filter((q) => q.status === "ready");
  const held = src.questions.filter((q) => q.status !== "ready");
  const sourceSrt = ready[0]?.review?.source || src.source;
  const sourceVideoFilename = videoFromSrt(sourceSrt);

  const lesson = {
    quizId: meta.quizId,
    lessonId: null,
    title: meta.title,
    kind: "formative",
    sourceVideoFilename,
    sourceSrtFilename: sourceSrt,
    questions: ready.map((q) => convertQuestion(q, locale, sourceVideoFilename)),
    lessonNumber: meta.lessonNumber,
    displayTitle: `${meta.lessonNumber} ${meta.title}`,
    sectionNumber: "7",
    sectionTitle: SECTION_TITLE,
    enabled: true,
    mappingStatus: held.length
      ? "website_labels_matched_partial_video_review"
      : "website_labels_matched",
  };

  const unassigned = held.map((q) => ({
    quizId: `${meta.quizId}-held`,
    lessonId: null,
    title: `${meta.title} (held)`,
    kind: "formative",
    sourceVideoFilename: videoFromSrt(q.review.source),
    sourceSrtFilename: q.review.source,
    questions: [convertQuestion(q, locale, videoFromSrt(q.review.source))],
    lessonNumber: meta.lessonNumber,
    displayTitle: `${meta.lessonNumber} ${meta.title}`,
    sectionNumber: "7",
    sectionTitle: SECTION_TITLE,
    enabled: false,
    mappingStatus: "review_video_mapping",
    mappingNote: "Inactive until video coverage is confirmed for query enhancement/reranking topics.",
  }));

  return { lesson, unassigned };
}

const converted = raw.quizzes.map((qz) => convertLesson(qz, "ar"));
const arLessons = converted.map((c) => c.lesson);
const unassignedSources = converted.flatMap((c) => c.unassigned);

const arPack = {
  schemaVersion: 1,
  contentVersion: "section-7-rag-v1",
  language: "ar-EG",
  direction: "rtl",
  courseTitle: "Agentic Engineering",
  sectionNumber: "7",
  sectionTitle: SECTION_TITLE,
  purpose: "formative_learning",
  lessons: arLessons,
  unassignedSources,
};

fs.mkdirSync("src/data/quizzes", { recursive: true });
fs.writeFileSync("src/data/quizzes/section-7.ar.json", JSON.stringify(arPack, null, 2) + "\n");
console.log(
  "wrote section-7.ar.json",
  arLessons.length,
  "quizzes",
  arLessons.reduce((n, l) => n + l.questions.length, 0),
  "ready questions",
  "held",
  unassignedSources.reduce((n, l) => n + l.questions.length, 0),
);
