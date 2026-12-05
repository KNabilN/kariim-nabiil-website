import fs from "node:fs";

const ar = JSON.parse(fs.readFileSync("src/data/missions/lecture-1.ar.json", "utf8"));
const en = structuredClone(ar);
en.language = "en";
en.direction = "ltr";
en.title = "Your First Client";
en.subtitle = "Set up the real-estate office assistant";
en.runtime.displayNotice = "Educational simulation — situations and outcomes are pre-authored.";
en.runtime.costExplanation =
  "No AI calls or in-activity payments. Page files still load through the site host as usual.";
en.story.clientName = "Sara";
en.story.clientRole = "Real-estate office manager";
en.story.intro =
  "I have a new apartment and want a price estimate and an ad ready. Help me assign the work correctly, understand how the assistant works, and prepare the request and model before we try the system.";
en.story.brief = [
  "The apartment is 150 m² in Dokki with two bedrooms.",
  "The trial includes a details file and photos; garage information is unavailable.",
  "The price estimate is for training only, and the ad must use confirmed facts.",
];
en.story.introCta = "Accept the mission";
en.story.finishTitle = "Mission delivered to Sara";
en.story.finishMessage =
  "You assigned the work, reduced estimate error, ordered the generation loop, defined the request, and chose a setup that matches the client needs. In a real project the next step is testing output quality on real examples.";
en.story.finishNotice =
  "Results here are for the training simulation only. They are not a property appraisal or real model performance.";

const steps = {
  route: {
    title: "Assign the office work",
    clientMessage: "I have 3 tasks. Which tool fits each one?",
    instruction: "Connect each task to the most suitable approach for this scenario.",
    choices: [
      { id: "rules", label: "Fixed rules calculation" },
      { id: "ml", label: "A model that learns from past prices" },
      { id: "llm", label: "A language model for generating text" },
    ],
    tasks: [
      {
        id: "commission",
        text: "Calculate a fixed commission: 2% of price",
        feedback: "Commission has a clear formula: price × 0.02. That is a defined calculation task.",
      },
      {
        id: "estimate",
        text: "Estimate an apartment price from past sales",
        feedback:
          "In this scenario we have examples: area and price. We use them to learn an approximate relationship between input and output.",
      },
      {
        id: "advert",
        text: "Draft an ad from the apartment details",
        feedback:
          "Here we need to draft text from context and instructions — a suitable role for a language model.",
      },
    ],
    hint: "Separate a known formula, a relationship learned from examples, and a text-generation task. An LLM is itself a kind of machine-learning model; here we separate tool roles in the project.",
    success: "Every task went to the right tool. Sara: let’s start estimating price from the data.",
  },
  fit: {
    title: "Tune the price estimate",
    clientMessage: "The current estimate fits one apartment but errs on the others. Can we reduce the error?",
    instruction: "Move M and K until mean absolute error is 12 or less on the three examples.",
    hint: "M shifts the overall level of estimates, and K changes how much area matters. Look at all three errors together. A nearby starting point to try: M = 0 and K = 0.70.",
    success:
      "You reduced mean error on the training examples. That shows the goal of tuning parameters; any real model still needs testing on new data.",
    editorialNote:
      "The data comes from the spoken example. Using MAE and a success threshold of 12 is an educational choice for this activity, not a criterion attributed to the instructor or proof of generalization.",
  },
  generation: {
    title: "Assemble the ad-writing loop",
    clientMessage: "Does the assistant return a full ready-made ad, or generate the text step by step?",
    instruction:
      "Reorder the stages with the buttons, then try a short illustrative generation after the order is correct.",
    cards: [
      { id: "tokens", text: "Split the text into tokens" },
      {
        id: "process",
        text: "Turn tokens into numeric representations and process them with context and positions",
      },
      { id: "sample", text: "Compute next-token probabilities and choose a token" },
      { id: "append", text: "Append the token to the context and repeat generation until stopping" },
    ],
    samplingDemo: {
      prefix: "Apartment",
      tokens: ["for sale", "available", "spacious"],
      notice:
        "Simulation with a fixed distribution and draw sequence for illustration; not a model output. Word splitting here is simplified.",
      takeaway:
        "Temperature changes the probability distribution; more variety does not mean more factual correctness.",
    },
    hint: "Start with tokens, then their representations and processing. After choosing the next token, it enters the context for the next step. These stages are a review simplification.",
    success:
      "You assembled the loop in the right order. Sara: now I see why I need to provide clear context and instructions.",
  },
  prompt: {
    title: "Prepare Sara’s request",
    clientMessage:
      "I want a short Arabic ad: title, description, and a call to contact. Use only the file details; we do not have garage information.",
    instruction: "Pick the instruction pieces that assemble the prompt, then preview the delivery.",
    cards: [
      {
        id: "role",
        label: "Role",
        text: "Act as a real-estate copywriter and use a clear, direct tone.",
      },
      {
        id: "context",
        label: "Context",
        text: "Apartment for sale: 150 m² in Dokki with two bedrooms. Use only these facts and do not add an unstated feature.",
      },
      {
        id: "task",
        label: "Task",
        text: "Write a short Arabic ad introducing the apartment and inviting interested people to get in touch.",
      },
      {
        id: "format",
        label: "Delivery format",
        text: "Show the output in 3 fields: title, short description, and call to contact.",
      },
      {
        id: "invent",
        label: "Add a feature",
        text: "Mention that the apartment has a private garage even if that information is missing.",
      },
      {
        id: "poem",
        label: "Change the text type",
        text: "Turn the request into a long poem instead of a short ad.",
      },
    ],
    authoredOutput: {
      title: "Apartment for sale in Dokki — 150 m²",
      description: "A 150 m² apartment in Dokki with two bedrooms.",
      cta: "Contact the office for details and to schedule a viewing.",
    },
    hint: "Define role, context, task, and delivery format. Any instruction that adds an unconfirmed fact or changes the client request needs fixing. Completing these pieces is an exercise condition, not a general prompt-quality score.",
    success:
      "The request is specific and matches the file facts. Sara: that is the shape I needed; now let’s pick a model setup for the task.",
  },
  model: {
    title: "Approve the task setup",
    clientMessage:
      "The version we try must accept the photos and the full file, and stay within the training budget.",
    instruction: "Compare the fictional model traits and choose a setup that meets all three requirements.",
    models: [
      { id: "text", name: "Text-only" },
      { id: "small", name: "Small vision" },
      { id: "vision", name: "Wide vision" },
    ],
    notice: "Names and prices are fictional. The budget is part of the story; no real spend happens.",
    hint: "Check image support, then the required context size: 12k input + 2k output. Cost = (input tokens × input price + output tokens × output price) ÷ 1,000,000.",
    success:
      "The setup matches image support, context, and budget in the scenario. This is an initial choice; real model quality needs a separate trial.",
  },
};

const topicMap = {
  "التعلّم من أمثلة": "Learning from examples",
  "توقّع التوكن التالي": "Next-token prediction",
  "تقليل الخطأ أثناء التدريب": "Reducing error during training",
  "الـParameters والمدخلات": "Parameters and inputs",
  التوكنات: "Tokens",
  "التمثيلات الرقمية": "Numeric representations",
  "استكمال التوليد": "Continuing generation",
  Temperature: "Temperature",
  الدور: "Role",
  السياق: "Context",
  المهمة: "Task",
  "شكل الناتج": "Output format",
  "أنواع المدخلات": "Input types",
  "تكلفة الإدخال والإخراج": "Input and output cost",
  "سعة السياق": "Context window",
};

for (const step of en.steps) {
  const t = steps[step.id];
  step.title = t.title;
  step.clientMessage = t.clientMessage;
  step.instruction = t.instruction;
  step.hint = t.hint;
  step.success = t.success;
  if (step.id === "route") {
    step.choices = t.choices;
    step.tasks = step.tasks.map((task) => {
      const tt = t.tasks.find((x) => x.id === task.id);
      return { ...task, text: tt.text, feedback: tt.feedback };
    });
  }
  if (step.id === "fit") {
    step.editorialNote = t.editorialNote;
    step.priceUnit = "fictional price unit";
  }
  if (step.id === "generation") {
    step.cards = t.cards;
    step.samplingDemo.prefix = t.samplingDemo.prefix;
    step.samplingDemo.tokens = t.samplingDemo.tokens;
    step.samplingDemo.notice = t.samplingDemo.notice;
    step.samplingDemo.takeaway = t.samplingDemo.takeaway;
  }
  if (step.id === "prompt") {
    step.cards = t.cards;
    step.authoredOutput = t.authoredOutput;
  }
  if (step.id === "model") {
    step.models = step.models.map((model) => {
      const mm = t.models.find((x) => x.id === model.id);
      return { ...model, name: mm.name };
    });
    step.notice = t.notice;
  }
  for (const r of step.reviews) {
    if (topicMap[r.topic]) r.topic = topicMap[r.topic];
  }
}

en.completion.completionText = "You finished the practice mission";
en.sourceNotes = [
  "The story and feedback wording are new, built on core ideas from the earlier transcripts; they are not a verbatim quote from the instructor.",
  "1.1 Section Introduction is represented in the mission intro; no separate station is needed for the short opener video.",
  "Timestamps come from the quiz pack based on SRT. Confirm the site video matches before seeking.",
  "The mission covers the lecture’s core themes. Extra details such as Few-shot, System/User, OpenRouter, and Ollama stay in the quiz and review so the mission stays short.",
  "Do not use a language model to grade this mission, and do not score free writing by keyword matching. The attached criteria apply to clearly defined interactions.",
];
en.messages = {
  unknownStep: "This stage was not found.",
  missingRoute: "You still need to assign: {task}.",
  maeOutOfRange: "Pick values inside the shown parameter ranges.",
  maeTooHigh: "Mean error is still {mae}. Aim for 12 or less, and review all examples together.",
  orderWrong:
    "The loop is still out of order: prepare the text representation first, then choose the next token and append it to the context.",
  needSample: 'The order is correct. Try "Generate token" once, then approve the stage.',
  inventCard:
    "Sara: we do not have private-garage information. Remove the instruction that adds an unconfirmed feature.",
  poemCard: "Sara asked for a short ad; a poem changes the delivery type.",
  missingCards: "The request still needs: {labels}.",
  unknownCard: "There is an unknown instruction piece.",
  pickModel: "Choose a model to compare first.",
  noImages: "Sara: the file includes photos, and this model does not support them.",
  contextShort: "Context capacity is not enough for 14k tokens of input and output in this scenario.",
  overBudget: "Estimated cost is above the training budget.",
};

fs.writeFileSync("src/data/missions/lecture-1.en.json", JSON.stringify(en, null, 2) + "\n");
console.log("wrote lecture-1.en.json");
