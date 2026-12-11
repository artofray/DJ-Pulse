import { ArrowRight, CheckCircle2, PlayCircle } from 'lucide-react';
import { TutorialLesson } from '../types/dj';
import { TUTORIAL_LESSONS } from '../data/djCatalog';

interface TutorialsViewProps {
  completedTutorialIds: string[];
  activeTutorialId: string | null;
  onStartTutorial: (lesson: TutorialLesson) => void;
}

export function TutorialsView({
  completedTutorialIds,
  activeTutorialId,
  onStartTutorial,
}: TutorialsViewProps) {
  const completedCount = completedTutorialIds.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#222730] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Interactive DJ Tutorials
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Practice core club mixing techniques directly on the live console. Each step verifies your actual EQ, BPM, and crossfader actions in real time.
          </p>
        </div>
        <div className="font-mono text-xs text-slate-300 tabular-nums shrink-0">
          Completed {completedCount} / {TUTORIAL_LESSONS.length}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {TUTORIAL_LESSONS.map((lesson) => {
          const isCompleted = completedTutorialIds.includes(lesson.id);
          const isActive = activeTutorialId === lesson.id;

          return (
            <article
              key={lesson.id}
              className={`flex flex-col justify-between rounded-lg border p-5 transition-colors ${
                isActive
                  ? 'border-amber-400/70 bg-[#191E27]'
                  : 'border-[#242933] bg-[#14171D]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                  <div className="flex items-center gap-2">
                    <span>{lesson.level}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{lesson.durationMin} min</span>
                    <span aria-hidden="true">·</span>
                    <span>{lesson.steps.length} interactive steps</span>
                  </div>
                  {isCompleted && (
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Completed
                    </span>
                  )}
                </div>

                <h2 className="mt-2 font-display text-lg font-semibold text-white">
                  {lesson.number}. {lesson.title}
                </h2>
                <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                  {lesson.summary}
                </p>

                <ol className="mt-4 space-y-2 border-t border-[#222730] pt-4 text-xs text-slate-300">
                  {lesson.steps.map((step, idx) => (
                    <li key={step.id} className="flex items-start gap-2.5">
                      <span className="font-mono text-slate-500 tabular-nums shrink-0">
                        0{idx + 1}
                      </span>
                      <span>{step.instruction}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-[#222730] pt-4">
                <span className="text-xs text-slate-400">
                  Auto-loads recommended tracks &amp; room acoustics
                </span>
                <button
                  type="button"
                  onClick={() => onStartTutorial(lesson)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
                >
                  <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {isActive ? 'Resume Lesson' : isCompleted ? 'Practice Again' : 'Start Lesson'}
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
