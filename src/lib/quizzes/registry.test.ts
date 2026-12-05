import { describe, expect, it } from "vitest";
import {
  getEnabledQuizIds,
  getPackByContentVersion,
  getPackValidationErrors,
  getQuizForLesson,
  getUnassignedQuizIds,
} from "./registry";
import { applyLocalSubmit, scoreFirstAttempt, scoreMastered } from "./scoring";
import { parseQuizPack } from "./schema";
import lecture1Ar from "@/data/quizzes/lecture-1.ar.json";
import lecture1En from "@/data/quizzes/lecture-1.en.json";
import section2Ar from "@/data/quizzes/section-2.ar.json";
import section2En from "@/data/quizzes/section-2.en.json";
import section3Ar from "@/data/quizzes/section-3.ar.json";
import section3En from "@/data/quizzes/section-3.en.json";
import section4Ar from "@/data/quizzes/section-4.ar.json";
import section4En from "@/data/quizzes/section-4.en.json";
import section6Ar from "@/data/quizzes/section-6.ar.json";
import section6En from "@/data/quizzes/section-6.en.json";
import section7Ar from "@/data/quizzes/section-7.ar.json";
import section7En from "@/data/quizzes/section-7.en.json";
import section8Ar from "@/data/quizzes/section-8.ar.json";
import section8En from "@/data/quizzes/section-8.en.json";
import section11Ar from "@/data/quizzes/section-11.ar.json";
import section11En from "@/data/quizzes/section-11.en.json";

describe("lecture-1 quiz pack", () => {
  it("validates Arabic and English packs with 28 enabled questions across 5 quizzes", () => {
    expect(getPackValidationErrors()).toEqual([]);
    const ar = parseQuizPack(lecture1Ar);
    const en = parseQuizPack(lecture1En);
    expect(ar.contentVersion).toBe("lecture-1-ai-v2-website-names");
    expect(en.contentVersion).toBe(ar.contentVersion);
    expect(en.language).toBe("en");
    expect(en.direction).toBe("ltr");
    expect(getEnabledQuizIds("ar")).toEqual([
      "l01-ai-preview",
      "l01-ai-foundations",
      "l01-llms",
      "l01-prompt-engineering",
      "l01-models",
      "s2-programming-basics",
      "s2-api",
      "s2-environment",
      "s2-google-colab",
      "s2-first-genai-app",
      "s2-ai-generated-code",
      "s3-code-flow",
      "s3-llm-flow-part-1",
      "s3-llm-flow-part-2",
      "s3-llm-flow-part-3",
      "s4-ai-agent",
      "s4-mindset",
      "s4-prompt-chaining",
      "s4-router",
      "s4-parallelization",
      "s4-orchestration",
      "s4-reviewer-optimizer",
      "s4-async",
      "s4-gradio",
      "s4-practice",
      "s6-llm-limitations",
      "s6-what-are-tools",
      "s6-openrouter",
      "s6-tools-description",
      "s6-not-that-smart",
      "s6-tool-decision",
      "s6-tool-calling",
      "s6-push-notification",
      "s7-rag-introduction",
      "s7-retrieval",
      "s7-fixed-size-chunking",
      "s7-semantic-chunking",
      "s7-vector-database",
      "s8-pre-processing",
      "s8-rag-coding-part-1",
      "s8-rag-coding-part-2",
      "s8-rag-coding-part-3",
      "s8-rag-coding-part-4",
      "s11-crewai-introduction",
      "s11-agent",
      "s11-task",
      "s11-crew",
      "s11-tools",
      "s11-custom-tools",
      "s11-output-style",
      "s11-memory",
    ]);
    expect(getEnabledQuizIds("en")).toEqual(getEnabledQuizIds("ar"));
    const enabledCount = ar.lessons
      .filter((l) => l.enabled)
      .reduce((sum, l) => sum + l.questions.length, 0);
    expect(enabledCount).toBe(28);
    expect(getUnassignedQuizIds("ar")).toEqual([
      "l01-prompt-preview",
      "s7-vector-database-held",
      "s7-vector-database-held",
      "s7-vector-database-held",
    ]);
    expect(getUnassignedQuizIds("en")).toEqual(getUnassignedQuizIds("ar"));
  });

  it("keeps identical quiz/question/option IDs, correctOptionId, and review seconds across locales", () => {
    const ar = getPackByContentVersion("ar", "lecture-1-ai-v2-website-names");
    const en = getPackByContentVersion("en", "lecture-1-ai-v2-website-names");
    expect(ar).toBeTruthy();
    expect(en).toBeTruthy();

    for (let i = 0; i < ar!.lessons.length; i++) {
      const arLesson = ar!.lessons[i];
      const enLesson = en!.lessons[i];
      expect(enLesson.quizId).toBe(arLesson.quizId);
      expect(enLesson.enabled).toBe(arLesson.enabled);
      expect(enLesson.questions).toHaveLength(arLesson.questions.length);

      for (let q = 0; q < arLesson.questions.length; q++) {
        const aq = arLesson.questions[q];
        const eq = enLesson.questions[q];
        expect(eq.id).toBe(aq.id);
        expect(eq.correctOptionId).toBe(aq.correctOptionId);
        expect(eq.review.startSeconds).toBe(aq.review.startSeconds);
        expect(eq.review.endSeconds).toBe(aq.review.endSeconds);
        expect(eq.options.map((o) => o.id)).toEqual(aq.options.map((o) => o.id));
        expect(eq.prompt).not.toBe(aq.prompt);
      }
    }
  });

  it("maps by chapter+lesson title and ignores Programming Basics Section Introduction", () => {
    const mappedAr = getQuizForLesson("Let's Learn More About AI!", "Section Introduction", "ar");
    const mappedEn = getQuizForLesson("Let's Learn More About AI!", "Section Introduction", "en");
    expect(mappedAr?.quizId).toBe("l01-ai-preview");
    expect(mappedEn?.quizId).toBe("l01-ai-preview");
    expect(mappedAr?.questions).toHaveLength(1);
    expect(mappedEn?.questions[0].prompt).not.toBe(mappedAr?.questions[0].prompt);

    expect(getQuizForLesson("Programming Basics", "Section Introduction", "en")).toBeNull();
    expect(getQuizForLesson("Let's Learn More About AI!", "What are LLMs", "en")?.quizId).toBe("l01-llms");
    expect(getQuizForLesson("Let's Learn More About AI!", "LLMs Models", "ar")?.questions).toHaveLength(5);
  });

  it("never exposes unassigned Prompt Engineering intro as a mapped lesson quiz", () => {
    expect(getQuizForLesson("Let's Learn More About AI!", "تمهيد Prompt Engineering", "ar")).toBeNull();
    expect(getEnabledQuizIds("en")).not.toContain("l01-prompt-preview");
  });
});

describe("section-2 quiz pack", () => {
  it("validates 47 questions across 6 Programming Basics lessons", () => {
    const ar = parseQuizPack(section2Ar);
    const en = parseQuizPack(section2En);
    expect(ar.contentVersion).toBe("section-2-programming-v1");
    expect(en.contentVersion).toBe(ar.contentVersion);
    expect(ar.lessons).toHaveLength(6);
    expect(ar.lessons.reduce((n, l) => n + l.questions.length, 0)).toBe(47);
    expect(getQuizForLesson("Programming Basics", "API", "ar")?.quizId).toBe("s2-api");
    expect(getQuizForLesson("Programming Basics", "Google Colab", "en")?.questions).toHaveLength(5);
    expect(getQuizForLesson("Programming Basics", "AI Generated Code", "ar")?.quizId).toBe(
      "s2-ai-generated-code",
    );
    expect(getQuizForLesson("Programming Basics", "AI Agent Code", "ar")).toBeNull();
  });

  it("keeps AR/EN id parity for section 2", () => {
    const ar = getPackByContentVersion("ar", "section-2-programming-v1")!;
    const en = getPackByContentVersion("en", "section-2-programming-v1")!;
    for (let i = 0; i < ar.lessons.length; i++) {
      expect(en.lessons[i].quizId).toBe(ar.lessons[i].quizId);
      expect(en.lessons[i].questions.map((q) => q.id)).toEqual(ar.lessons[i].questions.map((q) => q.id));
      expect(en.lessons[i].questions.map((q) => q.correctOptionId)).toEqual(
        ar.lessons[i].questions.map((q) => q.correctOptionId),
      );
    }
  });
});

describe("section-3 quiz pack", () => {
  it("validates 30 questions across 4 Agentic System lessons", () => {
    const ar = parseQuizPack(section3Ar);
    const en = parseQuizPack(section3En);
    expect(ar.contentVersion).toBe("section-3-agentic-system-v1");
    expect(en.contentVersion).toBe(ar.contentVersion);
    expect(ar.lessons).toHaveLength(4);
    expect(ar.lessons.reduce((n, l) => n + l.questions.length, 0)).toBe(30);
    expect(getQuizForLesson("Agentic System", "Code Flow", "ar")?.quizId).toBe("s3-code-flow");
    expect(getQuizForLesson("Agentic System", "LLM Flow Control - Part 1", "en")?.questions).toHaveLength(8);
    expect(getQuizForLesson("Agentic System", "LLM Flow Control - Part 2", "ar")?.quizId).toBe(
      "s3-llm-flow-part-2",
    );
    expect(getQuizForLesson("Agentic System", "LLM Flow Control - Part 3", "en")?.quizId).toBe(
      "s3-llm-flow-part-3",
    );
  });

  it("keeps AR/EN id parity for section 3", () => {
    const ar = getPackByContentVersion("ar", "section-3-agentic-system-v1")!;
    const en = getPackByContentVersion("en", "section-3-agentic-system-v1")!;
    for (let i = 0; i < ar.lessons.length; i++) {
      expect(en.lessons[i].quizId).toBe(ar.lessons[i].quizId);
      expect(en.lessons[i].questions.map((q) => q.id)).toEqual(
        ar.lessons[i].questions.map((q) => q.id),
      );
      expect(en.lessons[i].questions.map((q) => q.correctOptionId)).toEqual(
        ar.lessons[i].questions.map((q) => q.correctOptionId),
      );
      expect(en.lessons[i].questions.map((q) => q.prompt)).not.toEqual(
        ar.lessons[i].questions.map((q) => q.prompt),
      );
    }
  });
});

describe("section-4 quiz pack", () => {
  it("validates 42 questions across Agentic Design Patterns lessons", () => {
    const ar = parseQuizPack(section4Ar);
    const en = parseQuizPack(section4En);
    expect(ar.contentVersion).toBe("section-4-design-patterns-v1");
    expect(en.contentVersion).toBe(ar.contentVersion);
    expect(ar.lessons).toHaveLength(10);
    expect(ar.lessons.reduce((n, l) => n + l.questions.length, 0)).toBe(42);
    expect(getQuizForLesson("Agentic Design Patterns", "What is an AI Agent?", "ar")?.quizId).toBe(
      "s4-ai-agent",
    );
    expect(getQuizForLesson("Agentic Design Patterns", "Agentic System Mindset", "en")?.quizId).toBe(
      "s4-mindset",
    );
    expect(getQuizForLesson("Agentic Design Patterns", "Orchestration", "ar")?.quizId).toBe(
      "s4-orchestration",
    );
    expect(getQuizForLesson("Agentic Design Patterns", "Practice", "en")?.questions).toHaveLength(5);
    expect(getQuizForLesson("Agentic Design Patterns", "AI Agent", "ar")).toBeNull();
  });

  it("keeps AR/EN id parity for section 4", () => {
    const ar = getPackByContentVersion("ar", "section-4-design-patterns-v1")!;
    const en = getPackByContentVersion("en", "section-4-design-patterns-v1")!;
    for (let i = 0; i < ar.lessons.length; i++) {
      expect(en.lessons[i].quizId).toBe(ar.lessons[i].quizId);
      expect(en.lessons[i].title).toBe(ar.lessons[i].title);
      expect(en.lessons[i].questions.map((q) => q.id)).toEqual(
        ar.lessons[i].questions.map((q) => q.id),
      );
      expect(en.lessons[i].questions.map((q) => q.correctOptionId)).toEqual(
        ar.lessons[i].questions.map((q) => q.correctOptionId),
      );
    }
  });
});

describe("section-6 quiz pack", () => {
  it("validates 32 questions across Agent Tools lessons", () => {
    const ar = parseQuizPack(section6Ar);
    const en = parseQuizPack(section6En);
    expect(ar.contentVersion).toBe("section-6-agent-tools-v1");
    expect(en.contentVersion).toBe(ar.contentVersion);
    expect(ar.lessons).toHaveLength(8);
    expect(ar.lessons.reduce((n, l) => n + l.questions.length, 0)).toBe(32);
    expect(getQuizForLesson("Agent Tools", "OpenRouter", "ar")?.quizId).toBe("s6-openrouter");
    expect(getQuizForLesson("Agent Tools", "Push Notification Project", "en")?.questions).toHaveLength(
      4,
    );
    expect(getQuizForLesson("Agent Tools", "What are Tools?", "ar")?.quizId).toBe("s6-what-are-tools");
  });

  it("keeps AR/EN id parity for section 6", () => {
    const ar = getPackByContentVersion("ar", "section-6-agent-tools-v1")!;
    const en = getPackByContentVersion("en", "section-6-agent-tools-v1")!;
    for (let i = 0; i < ar.lessons.length; i++) {
      expect(en.lessons[i].quizId).toBe(ar.lessons[i].quizId);
      expect(en.lessons[i].title).toBe(ar.lessons[i].title);
      expect(en.lessons[i].questions.map((q) => q.id)).toEqual(
        ar.lessons[i].questions.map((q) => q.id),
      );
      expect(en.lessons[i].questions.map((q) => q.correctOptionId)).toEqual(
        ar.lessons[i].questions.map((q) => q.correctOptionId),
      );
    }
  });
});

describe("section-7 quiz pack", () => {
  it("validates ready RAG questions and holds flagged video-mapping items", () => {
    const ar = parseQuizPack(section7Ar);
    const en = parseQuizPack(section7En);
    expect(ar.contentVersion).toBe("section-7-rag-v1");
    expect(en.contentVersion).toBe(ar.contentVersion);
    expect(ar.lessons).toHaveLength(5);
    expect(ar.lessons.reduce((n, l) => n + l.questions.length, 0)).toBe(31);
    expect(getQuizForLesson("RAG", "RAG Introduction", "ar")?.quizId).toBe("s7-rag-introduction");
    expect(getQuizForLesson("RAG", "How Vector Database Works", "en")?.questions).toHaveLength(5);
    expect(getUnassignedQuizIds("ar")).toContain("s7-vector-database-held");
  });

  it("keeps AR/EN id parity for section 7", () => {
    const ar = getPackByContentVersion("ar", "section-7-rag-v1")!;
    const en = getPackByContentVersion("en", "section-7-rag-v1")!;
    for (let i = 0; i < ar.lessons.length; i++) {
      expect(en.lessons[i].quizId).toBe(ar.lessons[i].quizId);
      expect(en.lessons[i].title).toBe(ar.lessons[i].title);
      expect(en.lessons[i].questions.map((q) => q.id)).toEqual(
        ar.lessons[i].questions.map((q) => q.id),
      );
      expect(en.lessons[i].questions.map((q) => q.correctOptionId)).toEqual(
        ar.lessons[i].questions.map((q) => q.correctOptionId),
      );
    }
  });
});

describe("section-8 quiz pack", () => {
  it("validates 29 questions across RAG in Code lessons", () => {
    const ar = parseQuizPack(section8Ar);
    const en = parseQuizPack(section8En);
    expect(ar.contentVersion).toBe("section-8-rag-in-code-v1");
    expect(en.contentVersion).toBe(ar.contentVersion);
    expect(ar.lessons).toHaveLength(5);
    expect(ar.lessons.reduce((n, l) => n + l.questions.length, 0)).toBe(29);
    expect(getQuizForLesson("RAG in Code", "Pre-processing", "ar")?.quizId).toBe(
      "s8-pre-processing",
    );
    expect(getQuizForLesson("RAG in Code", "RAG Coding - Part 4", "en")?.questions).toHaveLength(8);
  });

  it("keeps AR/EN id parity for section 8", () => {
    const ar = getPackByContentVersion("ar", "section-8-rag-in-code-v1")!;
    const en = getPackByContentVersion("en", "section-8-rag-in-code-v1")!;
    for (let i = 0; i < ar.lessons.length; i++) {
      expect(en.lessons[i].quizId).toBe(ar.lessons[i].quizId);
      expect(en.lessons[i].title).toBe(ar.lessons[i].title);
      expect(en.lessons[i].questions.map((q) => q.id)).toEqual(
        ar.lessons[i].questions.map((q) => q.id),
      );
      expect(en.lessons[i].questions.map((q) => q.correctOptionId)).toEqual(
        ar.lessons[i].questions.map((q) => q.correctOptionId),
      );
    }
  });
});

describe("section-11 quiz pack", () => {
  it("validates 26 questions across CrewAI lessons", () => {
    const ar = parseQuizPack(section11Ar);
    const en = parseQuizPack(section11En);
    expect(ar.contentVersion).toBe("section-11-crewai-v1");
    expect(en.contentVersion).toBe(ar.contentVersion);
    expect(ar.lessons).toHaveLength(8);
    expect(ar.lessons.reduce((n, l) => n + l.questions.length, 0)).toBe(26);
    expect(getQuizForLesson("CrewAI", "CrewAI Introduction", "ar")?.quizId).toBe(
      "s11-crewai-introduction",
    );
    expect(getQuizForLesson("CrewAI", "Memory", "en")?.questions).toHaveLength(3);
  });

  it("keeps AR/EN id parity for section 11", () => {
    const ar = getPackByContentVersion("ar", "section-11-crewai-v1")!;
    const en = getPackByContentVersion("en", "section-11-crewai-v1")!;
    for (let i = 0; i < ar.lessons.length; i++) {
      expect(en.lessons[i].quizId).toBe(ar.lessons[i].quizId);
      expect(en.lessons[i].title).toBe(ar.lessons[i].title);
      expect(en.lessons[i].questions.map((q) => q.id)).toEqual(
        ar.lessons[i].questions.map((q) => q.id),
      );
      expect(en.lessons[i].questions.map((q) => q.correctOptionId)).toEqual(
        ar.lessons[i].questions.map((q) => q.correctOptionId),
      );
    }
  });
});

describe("quiz scoring rules", () => {
  const quiz = {
    questions: [{ id: "q1" }, { id: "q2" }],
  } as never;

  it("keeps first attempt wrong after a later correction while mastery increases", () => {
    let row = applyLocalSubmit(undefined, { questionId: "q1", optionId: "a", isCorrect: false });
    expect(row.firstAttemptCorrect).toBe(false);
    expect(row.attemptCount).toBe(1);

    row = applyLocalSubmit(row, { questionId: "q1", optionId: "b", isCorrect: true });
    expect(row.firstAttemptCorrect).toBe(false);
    expect(row.firstSubmittedOptionId).toBe("a");
    expect(row.answeredCorrectly).toBe(true);
    expect(row.attemptCount).toBe(2);

    const answers = [row];
    expect(scoreFirstAttempt(quiz, answers)).toBe(0);
    expect(scoreMastered(quiz, answers)).toBe(1);

    row = applyLocalSubmit(row, { questionId: "q1", optionId: "c", isCorrect: false });
    expect(row.answeredCorrectly).toBe(true);
    expect(row.attemptCount).toBe(3);
  });

  it("ignores selection changes that are not submitted (no local reducer call)", () => {
    const row = applyLocalSubmit(undefined, { questionId: "q1", optionId: "a", isCorrect: false });
    expect(row.attemptCount).toBe(1);
    expect(row.lastSubmittedOptionId).toBe("a");
  });
});
