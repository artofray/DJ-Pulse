import { ArrowRight, CheckCircle2, Radio } from 'lucide-react';
import { ScenarioChallenge } from '../types/dj';
import { SCENARIO_CHALLENGES, VENUE_PROFILES } from '../data/djCatalog';

interface ScenariosViewProps {
  completedScenarioIds: string[];
  activeScenarioId: string | null;
  onLaunchScenario: (scenario: ScenarioChallenge) => void;
}

export function ScenariosView({
  completedScenarioIds,
  activeScenarioId,
  onLaunchScenario,
}: ScenariosViewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#222730] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Real-World Gig Scenarios
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Step into live venue acoustics with realistic crowd pressure, tempo drift events, and floor recovery objectives.
          </p>
        </div>
        <div className="font-mono text-xs text-slate-300 tabular-nums shrink-0">
          Cleared {completedScenarioIds.length} / {SCENARIO_CHALLENGES.length}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {SCENARIO_CHALLENGES.map((scenario) => {
          const venue =
            VENUE_PROFILES.find((v) => v.id === scenario.venueId) || VENUE_PROFILES[0];
          const isCompleted = completedScenarioIds.includes(scenario.id);
          const isActive = activeScenarioId === scenario.id;

          return (
            <article
              key={scenario.id}
              className={`overflow-hidden rounded-lg border bg-[#14171D] flex flex-col justify-between ${
                isActive ? 'border-amber-400/70' : 'border-[#242933]'
              }`}
            >
              <div>
                {/* Venue Photograph Banner */}
                <div className="relative h-44 w-full overflow-hidden bg-[#0E1116]">
                  <img
                    src={venue.image}
                    alt={`${venue.name} live stage`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#14171D] via-[#14171D]/45 to-transparent"
                  />
                  <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-200">
                        <span>{venue.name}</span>
                        <span aria-hidden="true">·</span>
                        <span>{scenario.difficulty}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{scenario.durationLabel}</span>
                      </div>
                      <h2 className="mt-0.5 font-display text-lg font-semibold text-white">
                        {scenario.title}
                      </h2>
                    </div>

                    {isCompleted && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#0D0F12]/80 px-2 py-1 text-xs font-medium text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Cleared
                      </span>
                    )}
                  </div>
                </div>

                {/* Briefing & Objectives */}
                <div className="p-5">
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {scenario.briefing}
                  </p>
                  <p className="mt-2 text-xs text-slate-400">
                    Acoustics: {venue.acousticSummary}
                  </p>

                  <ul className="mt-4 space-y-2 border-t border-[#222730] pt-4 text-xs text-slate-300">
                    {scenario.objectives.map((obj, idx) => (
                      <li key={obj.id} className="flex items-start gap-2.5">
                        <span className="font-mono text-amber-400/90 tabular-nums shrink-0">
                          0{idx + 1}
                        </span>
                        <div>
                          <div className="font-medium text-slate-100">{obj.label}</div>
                          <div className="text-slate-400">{obj.detail}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-[#222730] px-5 py-3.5 bg-[#101318]">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-400 tabular-nums">
                  <Radio className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  Start Floor: {scenario.startingEnergy}%
                </span>
                <button
                  type="button"
                  onClick={() => onLaunchScenario(scenario)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
                >
                  {isActive ? 'Return to Stage' : 'Launch Scenario'}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
