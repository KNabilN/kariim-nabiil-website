// Pure local rules for a practice simulation. No network, secrets, inference or persistence.
export function initialState(mission) {
  const fit = mission.steps.find(s => s.id === 'fit');
  const generation = mission.steps.find(s => s.id === 'generation');
  return { missionId: mission.id, version: mission.version, screen: -1,
    routes: {}, m: fit.parameterM.initial, k: fit.parameterK.initial,
    order: [...generation.initialOrder], promptCards: [], modelId: '',
    temperature: generation.samplingDemo.temperature.initial, samples: 0,
    lastToken: '', validated: Array(mission.steps.length).fill(false) };
}

export function fitMetrics(mission, state) {
  const cfg = mission.steps.find(s => s.id === 'fit');
  if (!Number.isFinite(state.m) || !Number.isFinite(state.k) ||
      state.m < cfg.parameterM.min || state.m > cfg.parameterM.max ||
      state.k < cfg.parameterK.min || state.k > cfg.parameterK.max) return null;
  const rows = cfg.dataset.map(p => {
    const predicted = state.m + state.k * p.area;
    return { ...p, predicted, error: Math.abs(predicted - p.price) };
  });
  return { rows, mae: rows.reduce((sum, r) => sum + r.error, 0) / rows.length,
    newPrediction: state.m + state.k * cfg.newArea };
}

export function modelMetrics(mission, modelId) {
  const cfg = mission.steps.find(s => s.id === 'model');
  const model = cfg.models.find(m => m.id === modelId);
  if (!model) return null;
  const req = cfg.requirements;
  const requiredContext = req.inputTokens + req.outputTokens;
  const cost = (req.inputTokens * model.inputUsdPerMillion + req.outputTokens * model.outputUsdPerMillion) / 1e6;
  return { model, requiredContext, cost,
    imagesOk: !req.needsImages || model.supportsImages,
    contextOk: model.contextTokens >= requiredContext,
    budgetOk: cost <= req.budgetUsdPerRequest + 1e-10 };
}

export function promptText(mission, state) {
  const cfg = mission.steps.find(s => s.id === 'prompt');
  return cfg.cards.filter(c => state.promptCards.includes(c.id)).map(c => c.text).join('\n');
}

export function tokenProbabilities(mission, temperature) {
  const cfg = mission.steps.find(s => s.id === 'generation').samplingDemo;
  const t = Number.isFinite(temperature) ? Math.min(cfg.temperature.max, Math.max(cfg.temperature.min, temperature)) : cfg.temperature.initial;
  const max = Math.max(...cfg.logits);
  const values = cfg.logits.map(l => Math.exp((l - max) / t));
  const total = values.reduce((a, b) => a + b, 0);
  return values.map(v => v / total);
}

export function sampleToken(mission, state) {
  const cfg = mission.steps.find(s => s.id === 'generation').samplingDemo;
  const probabilities = tokenProbabilities(mission, state.temperature);
  const sampleNumber = Number.isSafeInteger(state.samples) && state.samples >= 0 ? state.samples : 0;
  let draw = cfg.draws[sampleNumber % cfg.draws.length];
  let index = probabilities.length - 1;
  for (let i = 0; i < probabilities.length; i++) {
    draw -= probabilities[i];
    if (draw < 0) { index = i; break; }
  }
  return { token: cfg.tokens[index], probabilities, nextSamples: sampleNumber + 1 };
}

export function evaluateStep(mission, state, index) {
  const cfg = mission.steps[index];
  if (!cfg) return { ok: false, code: 'unknown_step', messages: ['المرحلة غير موجودة.'] };
  const messages = [];
  if (cfg.id === 'route') {
    for (const task of cfg.tasks) {
      if (!state.routes[task.id]) messages.push('لسه محتاج توزّع مهمة: ' + task.text + '.');
      else if (state.routes[task.id] !== task.correct) messages.push(task.feedback);
    }
  } else if (cfg.id === 'fit') {
    const values = fitMetrics(mission, state);
    if (!values) messages.push('اختار قيمًا داخل نطاق المعاملات المعروض.');
    else if (values.mae > cfg.successThresholdMae + 1e-9)
      messages.push('متوسط الخطأ لسه ' + values.mae.toFixed(1) + '. استهدف ١٢ أو أقل، وراجع كل الأمثلة معًا.');
  } else if (cfg.id === 'generation') {
    if (state.order.length !== cfg.correctOrder.length || cfg.correctOrder.some((id, i) => state.order[i] !== id))
      messages.push('الدورة لسه مش بالترتيب: جهّز تمثيل النص أولًا، ثم اختار التوكن التالي وأضفه للسياق.');
    else if (state.samples < 1) messages.push('الترتيب مضبوط. جرّب زر «ولّد توكن» مرة واحدة، ثم اعتمد المرحلة.');
  } else if (cfg.id === 'prompt') {
    const selected = new Set(state.promptCards);
    if (selected.has('invent')) messages.push('سارة: ما عندناش معلومة عن جراج خاص. شيل التعليمة اللي بتضيف ميزة غير مؤكدة.');
    if (selected.has('poem')) messages.push('سارة طلبت إعلانًا قصيرًا، والقصيدة تغيّر نوع التسليم.');
    const missing = cfg.requiredCardIds.filter(id => !selected.has(id));
    if (missing.length) messages.push('الطلب محتاج: ' + missing.map(id => cfg.cards.find(c => c.id === id).label).join('، ') + '.');
    if ([...selected].some(id => !cfg.cards.some(c => c.id === id))) messages.push('فيه قطعة تعليمات غير معروفة.');
  } else if (cfg.id === 'model') {
    const values = modelMetrics(mission, state.modelId);
    if (!values) messages.push('اختار موديلًا للمقارنة أولًا.');
    else {
      if (!values.imagesOk) messages.push('سارة: الملف فيه صور، والموديل ده لا يدعمها.');
      if (!values.contextOk) messages.push('سعة السياق لا تكفي ١٤ ألف توكن للإدخال والإخراج في السيناريو.');
      if (!values.budgetOk) messages.push('التكلفة التقديرية أعلى من الميزانية التدريبية.');
    }
  }
  return { ok: messages.length === 0, code: messages.length ? 'needs_revision' : 'passed',
    messages: messages.length ? messages : [cfg.success] };
}

export function isComplete(mission, state) {
  return mission.steps.every((_, i) => state.validated[i] === true && evaluateStep(mission, state, i).ok);
}

// This restores convenience state only. Never use it as evidence for a grade/certificate.
export function restoreState(mission, value) {
  const base = initialState(mission);
  if (!value || value.missionId !== mission.id || value.version !== mission.version) return base;
  const route = mission.steps.find(s => s.id === 'route');
  for (const task of route.tasks) {
    if (route.choices.some(c => c.id === value.routes?.[task.id])) base.routes[task.id] = value.routes[task.id];
  }
  if (fitMetrics(mission, { m: value.m, k: value.k })) { base.m = value.m; base.k = value.k; }
  const generation = mission.steps.find(s => s.id === 'generation');
  if (Array.isArray(value.order) && value.order.length === generation.cards.length &&
      new Set(value.order).size === generation.cards.length && value.order.every(id => generation.cards.some(c => c.id === id))) base.order = [...value.order];
  const prompt = mission.steps.find(s => s.id === 'prompt');
  if (Array.isArray(value.promptCards)) base.promptCards = [...new Set(value.promptCards.filter(id => prompt.cards.some(c => c.id === id)))];
  const model = mission.steps.find(s => s.id === 'model');
  if (model.models.some(m => m.id === value.modelId)) base.modelId = value.modelId;
  const t = generation.samplingDemo.temperature;
  if (Number.isFinite(value.temperature)) base.temperature = Math.min(t.max, Math.max(t.min, value.temperature));
  if (Number.isSafeInteger(value.samples) && value.samples >= 0 && value.samples < 1e7) base.samples = value.samples;
  if (generation.samplingDemo.tokens.includes(value.lastToken)) base.lastToken = value.lastToken;
  base.validated = mission.steps.map((_, i) => value.validated?.[i] === true && evaluateStep(mission, base, i).ok);
  const firstUnvalidated = base.validated.findIndex(ok => !ok);
  const maxScreen = firstUnvalidated < 0 ? mission.steps.length : firstUnvalidated;
  if (Number.isInteger(value.screen)) base.screen = Math.max(-1, Math.min(maxScreen, value.screen));
  return base;
}
