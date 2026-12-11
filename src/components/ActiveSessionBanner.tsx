import { AlertTriangle, CheckCircle2, Circle, X } from 'lucide-react';
import { ScenarioChallenge, TutorialLesson } from '../types/dj';

interface ActiveSessionBannerProps {
  activeTutorial: TutorialLesson | null;
  tutorialCompletedSteps: string[];
  activeScenario: ScenarioChallenge | null;
  scenarioCompletedObjectives: string[];
  scenarioTwistAlert: string | null;
  onDismiss: () => void;
}

export function ActiveSessionBanner({
  activeTutorial,
  tutorialCompletedSteps,
  activeScenario,
  scenarioCompletedObjectives,
  scenarioTwistAlert,
  onDismiss,
}: ActiveSessionBannerProps) {
  if (!activeTutorial && !activeScenario) return null;

  if (activeTutorial) {
    const allDone = activeTutorial.steps.every((s) =>
      tutorialCompletedSteps.includes(s.id)
    );
    const currentStep =
      activeTutorial.steps.find((s) => !tutorialCompletedSteps.includes(s.id)) ||
      activeTutorial.steps[activeTutorial.steps.length - 1];

    return (
      <div className="rounded-lg border border-amber-500/40 bg-[#171B22] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-amber-400 font-medium">
              <span>Active Tutorial</span>
              <span aria-hidden="true">·</span>
              <span>
                {tutorialCompletedSteps.length} / {activeTutorial.steps.length} steps complete
              </span>
            </div>
            <h3 className="mt-0.5 font-display text-base font-semibold text-white">
              {activeTutorial.number}. {activeTutorial.title}
            </h3>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex items-center gap-1 rounded border border-[#2D3440] px-2.5 py-1 text-xs text-slate-300 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Exit Lesson
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {activeTutorial.steps.map((step, idx) => {
            const done = tutorialCompletedSteps.includes(step.id);
            const isNext = !allDone && currentStep.id === step.id;
            return (
              <div
                key={step.id}
                className={`rounded border p-2.5 text-xs ${
                  done
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                    : isNext
                      ? 'border-amber-400/60 bg-[#1E242E] text-slate-100'
                      : 'border-[#252B36] bg-[#11141A] text-slate-400'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                  )}
                  <span>Step {idx + 1}</span>
                </div>
                <p className="mt-1 leading-relaxed">{step.instruction}</p>
                {isNext && (
                  <p className="mt-1.5 text-[11px] text-amber-300">Hint: {step.hint}</p>
                )}
              </div>
            );
          })}
        </div>

        {allDone && (
          <div className="mt-3 flex items-center justify-between rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
            <span className="font-semibold">
              Lesson complete! Your progress has been saved — keep mixing or pick another tutorial.
            </span>
          </div>
        )}
      </div>
    );
  }

  if (activeScenario) {
    const allCleared = activeScenario.objectives.every((o) =>
      scenarioCompletedObjectives.includes(o.id)
    );

    return (
      <div className="rounded-lg border border-sky-500/40 bg-[#171B22] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-sky-400 font-medium">
              <span>Live Gig Scenario</span>
              <span aria-hidden="true">·</span>
              <span>{activeScenario.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span>
                {scenarioCompletedObjectives.length} / {activeScenario.objectives.length} objectives
              </span>
            </div>
            <h3 className="mt-0.5 font-display text-base font-semibold text-white">
              {activeScenario.title}
            </h3>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex items-center gap-1 rounded border border-[#2D3440] px-2.5 py-1 text-xs text-slate-300 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            End Scenario
          </button>
        </div>

        {scenarioTwistAlert && (
          <div className="mt-3 flex items-center gap-2 rounded border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs font-medium text-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>Live Venue Alert: {scenarioTwistAlert}</span>
          </div>
        )}

        <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {activeScenario.objectives.map((obj) => {
            const done = scenarioCompletedObjectives.includes(obj.id);
            return (
              <div
                key={obj.id}
                className={`rounded border p-2.5 text-xs ${
                  done
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                    : 'border-[#252B36] bg-[#11141A] text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                  )}
                  <span>{obj.label}</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{obj.detail}</p>
              </div>
            );
          })}
        </div>

        {allCleared && (
          <div className="mt-3 rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200">
            Scenario cleared! The crowd is locked in — keep performing or choose your next venue gig.
          </div>
        )}
      </div>
    );
  }

  return null;
}
