import { cn } from "@/lib/utils";
import type { MissionPack } from "@/lib/missions/schema";
import type { MissionState } from "@/lib/missions/engine";

type RouteStep = Extract<MissionPack["steps"][number], { id: "route" }>;

type Props = {
  step: RouteStep;
  state: MissionState;
  onChange: (routes: Record<string, string>) => void;
};

export default function RouteScene({ step, state, onChange }: Props) {
  return (
    <div className="space-y-4">
      {step.tasks.map((task) => {
        const selected = state.routes[task.id];
        return (
          <div key={task.id} className="space-y-2">
            <p className="text-sm font-medium leading-relaxed" dir="auto" style={{ unicodeBidi: "plaintext" }}>
              {task.text}
            </p>
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={task.text}>
              {step.choices.map((choice) => {
                const isSelected = selected === choice.id;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => onChange({ ...state.routes, [task.id]: choice.id })}
                    className={cn(
                      "rounded-xl border px-3 py-3 text-start text-sm font-medium transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                      isSelected
                        ? "border-primary bg-primary/5 text-foreground"
                        : "border-border/70 bg-background hover:bg-secondary/60",
                    )}
                  >
                    {choice.label}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
