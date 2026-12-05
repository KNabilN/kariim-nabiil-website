import { useLanguage } from "@/i18n/LanguageProvider";
import { modelMetrics, type MissionState } from "@/lib/missions/engine";
import type { MissionPack } from "@/lib/missions/schema";
import { cn } from "@/lib/utils";

type ModelStep = Extract<MissionPack["steps"][number], { id: "model" }>;

type Props = {
  mission: MissionPack;
  step: ModelStep;
  state: MissionState;
  onChange: (modelId: string) => void;
};

export default function ModelScene({ mission, step, state, onChange }: Props) {
  const { t } = useLanguage();
  const copy = t.course.mission;
  const req = step.requirements;
  const requiredContext = req.inputTokens + req.outputTokens;

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{step.notice}</p>
      <p className="text-xs text-muted-foreground">
        {copy.budget}:{" "}
        <bdi dir="ltr" className="tabular-nums">
          ${req.budgetUsdPerRequest.toFixed(2)}
        </bdi>{" "}
        · {copy.context}:{" "}
        <bdi dir="ltr" className="tabular-nums">
          {requiredContext.toLocaleString()}
        </bdi>
      </p>
      <div className="grid gap-2" role="radiogroup" aria-label={step.title}>
        {step.models.map((model) => {
          const metrics = modelMetrics(mission, model.id);
          const selected = state.modelId === model.id;
          return (
            <button
              key={model.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(model.id)}
              className={cn(
                "rounded-xl border p-3 text-start transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                selected ? "border-primary bg-primary/5" : "border-border/70 bg-background hover:bg-secondary/50",
              )}
            >
              <p className="font-semibold">{model.name}</p>
              <div className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-3">
                <span>
                  {copy.images}: {model.supportsImages ? copy.supportsYes : copy.supportsNo}
                </span>
                <span>
                  {copy.context}:{" "}
                  <bdi dir="ltr" className="tabular-nums">
                    {model.contextTokens.toLocaleString()}
                  </bdi>
                </span>
                <span>
                  {copy.cost}:{" "}
                  <bdi dir="ltr" className="tabular-nums">
                    ${metrics ? metrics.cost.toFixed(3) : "—"}
                  </bdi>
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
