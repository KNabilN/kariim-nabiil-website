import { useRef } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useLanguage } from "@/i18n/LanguageProvider";
import { sampleToken, tokenProbabilities, type MissionState } from "@/lib/missions/engine";
import type { MissionPack } from "@/lib/missions/schema";
import { cn } from "@/lib/utils";

type GenerationStep = Extract<MissionPack["steps"][number], { id: "generation" }>;

type Props = {
  mission: MissionPack;
  step: GenerationStep;
  state: MissionState;
  onOrderChange: (order: string[]) => void;
  onTemperatureChange: (temperature: number) => void;
  onSample: (next: { samples: number; lastToken: string }) => void;
};

export default function GenerationScene({
  mission,
  step,
  state,
  onOrderChange,
  onTemperatureChange,
  onSample,
}: Props) {
  const { t } = useLanguage();
  const copy = t.course.mission;
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const orderCorrect =
    state.order.length === step.correctOrder.length &&
    step.correctOrder.every((id, i) => state.order[i] === id);
  const probabilities = orderCorrect ? tokenProbabilities(mission, state.temperature) : [];

  const move = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= state.order.length) return;
    const next = [...state.order];
    const [item] = next.splice(index, 1);
    next.splice(nextIndex, 0, item);
    onOrderChange(next);
    requestAnimationFrame(() => {
      cardRefs.current[item]?.focus();
    });
  };

  return (
    <div className="space-y-4">
      <ol className="space-y-2">
        {state.order.map((id, index) => {
          const card = step.cards.find((c) => c.id === id);
          if (!card) return null;
          return (
            <li key={id}>
              <div
                ref={(el) => {
                  cardRefs.current[id] = el;
                }}
                tabIndex={-1}
                className="flex items-start gap-2 rounded-xl border border-border/70 bg-background p-3 outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold">
                  {index + 1}
                </span>
                <p className="min-w-0 flex-1 text-sm leading-relaxed" dir="auto" style={{ unicodeBidi: "plaintext" }}>
                  {card.text}
                </p>
                <div className="flex shrink-0 flex-col gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-10 w-10"
                    aria-label={copy.moveUp}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ChevronUp className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-10 w-10"
                    aria-label={copy.moveDown}
                    disabled={index === state.order.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {orderCorrect ? (
        <div className="space-y-3 rounded-xl border border-border/60 p-3">
          <p className="text-xs text-muted-foreground">{step.samplingDemo.notice}</p>
          <p className="text-sm font-medium">
            <span dir="ltr">{step.samplingDemo.prefix}</span>
            {state.lastToken ? (
              <>
                {" "}
                <span dir="ltr" className="text-primary">
                  {state.lastToken}
                </span>
              </>
            ) : null}
          </p>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-sm">
              <Label htmlFor="mission-temp">Temperature</Label>
              <bdi dir="ltr" className="tabular-nums">
                {state.temperature.toFixed(1)}
              </bdi>
            </div>
            <Slider
              id="mission-temp"
              min={step.samplingDemo.temperature.min}
              max={step.samplingDemo.temperature.max}
              step={step.samplingDemo.temperature.step}
              value={[state.temperature]}
              onValueChange={([temperature]) => onTemperatureChange(temperature)}
            />
          </div>
          <div className="space-y-2">
            {step.samplingDemo.tokens.map((token, i) => (
              <div key={token} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span dir="ltr">{token}</span>
                  <bdi dir="ltr" className="tabular-nums">
                    {(probabilities[i] * 100).toFixed(1)}%
                  </bdi>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-secondary">
                  <div
                    className={cn("h-full bg-primary transition-[width] duration-200 motion-reduce:transition-none")}
                    style={{ width: `${Math.max(2, probabilities[i] * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const result = sampleToken(mission, state);
              onSample({ samples: result.nextSamples, lastToken: result.token });
            }}
          >
            {copy.generateToken}
          </Button>
          <p className="text-xs text-muted-foreground">{step.samplingDemo.takeaway}</p>
        </div>
      ) : null}
    </div>
  );
}
