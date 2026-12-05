import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { fitMetrics, modelMetrics, promptText, type MissionState } from "@/lib/missions/engine";
import type { MissionPack } from "@/lib/missions/schema";

type Props = {
  mission: MissionPack;
  state: MissionState;
  onRetry: () => void;
};

export default function MissionSummary({ mission, state, onRetry }: Props) {
  const { t } = useLanguage();
  const copy = t.course.mission;
  const route = mission.steps.find((s) => s.id === "route");
  const fit = mission.steps.find((s) => s.id === "fit");
  const generation = mission.steps.find((s) => s.id === "generation");
  const prompt = mission.steps.find((s) => s.id === "prompt");
  const metrics = fitMetrics(mission, state);
  const model = modelMetrics(mission, state.modelId);

  return (
    <div className="space-y-4">
      <div>
        <h4 className="text-lg font-semibold">{mission.story.finishTitle}</h4>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{mission.story.finishMessage}</p>
        <p className="mt-2 text-xs text-muted-foreground">{mission.story.finishNotice}</p>
      </div>

      <div className="space-y-3 text-sm">
        {route ? (
          <div className="rounded-xl border border-border/60 p-3">
            <p className="font-semibold">{route.title}</p>
            <ul className="mt-2 space-y-1 text-muted-foreground">
              {route.tasks.map((task) => {
                const choice = route.choices.find((c) => c.id === state.routes[task.id]);
                return (
                  <li key={task.id}>
                    {task.text} → {choice?.label ?? "—"}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {fit && metrics ? (
          <div className="rounded-xl border border-border/60 p-3">
            <p className="font-semibold">{fit.title}</p>
            <p className="mt-2 text-muted-foreground">
              M=<bdi dir="ltr">{state.m}</bdi>, K=<bdi dir="ltr">{state.k}</bdi>, MAE=
              <bdi dir="ltr">{metrics.mae.toFixed(2)}</bdi>,{" "}
              {copy.newEstimate.replace("{area}", String(fit.newArea))}:{" "}
              <bdi dir="ltr">{metrics.newPrediction.toFixed(1)}</bdi>
            </p>
          </div>
        ) : null}

        {generation ? (
          <div className="rounded-xl border border-border/60 p-3">
            <p className="font-semibold">{generation.title}</p>
            <ol className="mt-2 list-decimal space-y-1 ps-5 text-muted-foreground">
              {state.order.map((id) => {
                const card = generation.cards.find((c) => c.id === id);
                return <li key={id}>{card?.text}</li>;
              })}
            </ol>
          </div>
        ) : null}

        {prompt ? (
          <div className="rounded-xl border border-border/60 p-3">
            <p className="font-semibold">{prompt.title}</p>
            <pre className="mt-2 whitespace-pre-wrap text-muted-foreground" dir="auto" style={{ unicodeBidi: "plaintext" }}>
              {promptText(mission, state)}
            </pre>
          </div>
        ) : null}

        {model ? (
          <div className="rounded-xl border border-border/60 p-3">
            <p className="font-semibold">{mission.steps.find((s) => s.id === "model")?.title}</p>
            <p className="mt-2 text-muted-foreground">
              {model.model.name} · {copy.cost}{" "}
              <bdi dir="ltr">${model.cost.toFixed(3)}</bdi>
            </p>
          </div>
        ) : null}
      </div>

      <p className="text-sm font-medium text-primary">{mission.completion.completionText}</p>

      <Button type="button" variant="outline" onClick={onRetry}>
        {copy.retry}
      </Button>
    </div>
  );
}
