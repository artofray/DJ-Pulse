import { Plus } from 'lucide-react';
import { AppSection } from '../types/dj';

interface TopBarProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onOpenImporter: () => void;
}

const NAV_ITEMS: { id: AppSection; label: string }[] = [
  { id: 'studio', label: 'Studio' },
  { id: 'stems', label: 'Stem Stack' },
  { id: 'vr', label: 'VR Studio' },
  { id: 'playlists', label: 'Playlists' },
  { id: 'tutorials', label: 'Tutorials' },
  { id: 'scenarios', label: 'Scenarios' },
];

export function TopBar({ activeSection, onSelectSection, onOpenImporter }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#242933] bg-[#0D0F12]/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => onSelectSection('studio')}
          className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400"
        >
          PulseDeck
        </button>

        <nav aria-label="Primary navigation" className="flex items-center gap-5 sm:gap-7 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                  active ? 'text-slate-100' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-amber-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenImporter}
            className="inline-flex items-center gap-2 rounded-md bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Import Link
          </button>
        </div>
      </div>
    </header>
  );
}
