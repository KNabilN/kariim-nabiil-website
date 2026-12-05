import { useLanguage } from "@/i18n/LanguageProvider";
import { evaluateStep, promptText, type MissionState } from "@/lib/missions/engine";
import type { MissionPack } from "@/lib/missions/schema";
import { cn } from "@/lib/utils";

type PromptStep = Extract<MissionPack["steps"][number], { id: "prompt" }>;

type Props = {
  mission: MissionPack;
  step: PromptStep;
  state: MissionState;
  stepIndex: number;
  onChange: (promptCards: string[]) => void;
};

export default function PromptScene({ mission, step, state, stepIndex, onChange }: Props) {
  const { t } = useLanguage();
  const copy = t.course.mission;
  const preview = promptText(mission, state);
  const passed = state.validated[stepIndex] && evaluateStep(mission, state, stepIndex).ok;

  const toggle = (id: string) => {
    if (state.promptCards.includes(id)) {
      onChange(state.promptCards.filter((x) => x !== id));
    } else {
      onChange([...state.promptCards, id]);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2">
        {step.cards.map((card) => {
          const selected = state.promptCards.includes(card.id);
          return (
            <button
              key={card.id}
              type="button"
              aria-pressed={selected}
              onClick={() => toggle(card.id)}
              className={cn(
                "rounded-xl border p-3 text-start transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                selected ? "border-primary bg-primary/5" : "border-border/70 bg-background hover:bg-secondary/50",
              )}
            >
              <p className="text-xs font-semibold text-muted-foreground">
                {card.label} · {selected ? copy.selected : copy.notSelected}
              </p>
              <p className="mt-1 text-sm leading-relaxed" dir="auto" style={{ unicodeBidi: "plaintext" }}>
                {card.text}
              </p>
            </button>
          );
        })}
      </div>

      {preview ? (
        <div className="rounded-xl border border-border/60 bg-secondary/30 p-3">
          <p className="mb-2 text-xs font-semibold text-muted-foreground">{copy.promptPreview}</p>
          <pre className="whitespace-pre-wrap text-sm leading-relaxed" dir="auto" style={{ unicodeBidi: "plaintext" }}>
            {preview}
          </pre>
        </div>
      ) : null}

      {passed ? (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
          <p className="mb-2 text-xs font-semibold text-emerald-800">{copy.authoredOutputTitle}</p>
          <p className="font-semibold" dir="auto" style={{ unicodeBidi: "plaintext" }}>
            {step.authoredOutput.title}
          </p>
          <p className="mt-1 text-sm" dir="auto" style={{ unicodeBidi: "plaintext" }}>
            {step.authoredOutput.description}
          </p>
          <p className="mt-1 text-sm font-medium" dir="auto" style={{ unicodeBidi: "plaintext" }}>
            {step.authoredOutput.cta}
          </p>
        </div>
      ) : null}
    </div>
  );
}
