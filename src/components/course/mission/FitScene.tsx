import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useLanguage } from "@/i18n/LanguageProvider";
import { fitMetrics, type MissionState } from "@/lib/missions/engine";
import type { MissionPack } from "@/lib/missions/schema";

type FitStep = Extract<MissionPack["steps"][number], { id: "fit" }>;

type Props = {
  mission: MissionPack;
  step: FitStep;
  state: MissionState;
  onChange: (next: { m: number; k: number }) => void;
};

function LtrNum({ children }: { children: ReactNode }) {
  return (
    <bdi dir="ltr" className="tabular-nums">
      {children}
    </bdi>
  );
}

export default function FitScene({ mission, step, state, onChange }: Props) {
  const { t } = useLanguage();
  const copy = t.course.mission;
  const metrics = fitMetrics(mission, state);

  return (
    <div className="space-y-4">
      <p className="rounded-lg bg-secondary/50 px-3 py-2 text-xs font-medium">
        <span dir="ltr">{step.formula}</span>
      </p>

      <div className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-sm">
            <Label htmlFor="mission-m">{copy.parameterM}</Label>
            <LtrNum>{state.m}</LtrNum>
          </div>
          <Slider
            id="mission-m"
            min={step.parameterM.min}
            max={step.parameterM.max}
            step={step.parameterM.step}
            value={[state.m]}
            onValueChange={([m]) => onChange({ m, k: state.k })}
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-sm">
            <Label htmlFor="mission-k">{copy.parameterK}</Label>
            <LtrNum>{state.k}</LtrNum>
          </div>
          <Slider
            id="mission-k"
            min={step.parameterK.min}
            max={step.parameterK.max}
            step={step.parameterK.step}
            value={[state.k]}
            onValueChange={([k]) => onChange({ m: state.m, k })}
          />
        </div>
      </div>

      {metrics ? (
        <>
          <div className="overflow-x-auto rounded-xl border border-border/60">
            <table className="w-full min-w-[20rem] text-sm">
              <thead className="bg-secondary/40 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-start font-medium">{copy.area}</th>
                  <th className="px-3 py-2 text-start font-medium">{copy.price}</th>
                  <th className="px-3 py-2 text-start font-medium">{copy.predicted}</th>
                  <th className="px-3 py-2 text-start font-medium">{copy.error}</th>
                </tr>
              </thead>
              <tbody>
                {metrics.rows.map((row) => (
                  <tr key={row.area} className="border-t border-border/50">
                    <td className="px-3 py-2">
                      <LtrNum>{row.area}</LtrNum>
                    </td>
                    <td className="px-3 py-2">
                      <LtrNum>{row.price}</LtrNum>
                    </td>
                    <td className="px-3 py-2">
                      <LtrNum>{row.predicted.toFixed(1)}</LtrNum>
                    </td>
                    <td className="px-3 py-2">
                      <LtrNum>{row.error.toFixed(1)}</LtrNum>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <p className="rounded-lg border border-border/60 px-3 py-2">
              {copy.maeLabel}:{" "}
              <LtrNum>
                <strong>{metrics.mae.toFixed(2)}</strong>
              </LtrNum>
            </p>
            <p className="rounded-lg border border-border/60 px-3 py-2">
              {copy.newEstimate.replace("{area}", String(step.newArea))}:{" "}
              <LtrNum>
                <strong>{metrics.newPrediction.toFixed(1)}</strong>
              </LtrNum>
            </p>
          </div>
        </>
      ) : null}
    </div>
  );
}
