import { useState } from 'react';
import { ExternalLink, Plus, Search } from 'lucide-react';
import { DeckId, PlaylistCrate, Track } from '../types/dj';
import { checkCamelotCompatibility, PLAYLIST_CRATES } from '../data/djCatalog';

interface PlaylistsViewProps {
  tracks: Track[];
  deckATrack: Track;
  deckBTrack: Track;
  onLoadTrack: (deckId: DeckId, track: Track) => void;
  onOpenImporter: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function PlaylistsView({
  tracks,
  deckATrack,
  deckBTrack,
  onLoadTrack,
  onOpenImporter,
}: PlaylistsViewProps) {
  const [selectedCrateId, setSelectedCrateId] = useState<string>('all');
  const [query, setQuery] = useState('');

  const filteredTracks = tracks.filter((t) => {
    const matchesCrate = selectedCrateId === 'all' || t.crateId === selectedCrateId;
    const q = query.trim().toLowerCase();
    const matchesSearch =
      !q ||
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.genre.toLowerCase().includes(q) ||
      t.camelotKey.toLowerCase().includes(q);
    return matchesCrate && matchesSearch;
  });

  const activeCrate: PlaylistCrate | undefined = PLAYLIST_CRATES.find(
    (c) => c.id === selectedCrateId
  );

  return (
    <div className="space-y-6">
      {/* Header & Search */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#222730] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Major DJ Playlists &amp; Suno Crates
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Browse curated crates modeled on Beatport, SoundCloud, Rekordbox, Serato, and your imported Suno links.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter tracks, BPM, or key..."
              className="w-60 rounded-md border border-[#2A303C] bg-[#14171D] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onOpenImporter}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#303845] bg-[#1A1F28] px-3 py-2 text-xs font-medium text-slate-100 hover:bg-[#232A36] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Link
          </button>
        </div>
      </div>

      {/* Connected Platform Crate Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
        {PLAYLIST_CRATES.map((crate) => {
          const isSelected = selectedCrateId === crate.id;
          const count = tracks.filter((t) => t.crateId === crate.id).length;
          return (
            <div
              key={crate.id}
              className={`flex flex-col justify-between rounded-lg border p-3.5 transition-colors ${
                isSelected
                  ? 'border-amber-400/70 bg-[#1B2029]'
                  : 'border-[#242933] bg-[#14171D] hover:border-[#353D4B]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span className="font-semibold text-slate-200">{crate.platform}</span>
                  <span className="font-mono tabular-nums">{count} tracks</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedCrateId(isSelected ? 'all' : crate.id)
                  }
                  className="mt-1.5 text-left font-display text-sm font-semibold text-white hover:text-amber-300 transition-colors"
                >
                  {crate.name}
                </button>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  {crate.description}
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#222730] pt-2.5 text-xs">
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {crate.bpmRange}
                </span>
                <a
                  href={crate.platformUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-300 hover:text-amber-300 whitespace-nowrap"
                >
                  Open
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter Bar & Reference Deck Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-md border border-[#242933] bg-[#14171D] p-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSelectedCrateId('all')}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              selectedCrateId === 'all'
                ? 'bg-[#252C37] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All Crates ({tracks.length})
          </button>
          {PLAYLIST_CRATES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCrateId(c.id)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedCrateId === c.id
                  ? 'bg-[#252C37] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {c.platform}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span>Active Decks:</span>
          <span className="font-mono text-amber-400 tabular-nums">
            A: {deckATrack.camelotKey} · {deckATrack.bpm} BPM
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-sky-400 tabular-nums">
            B: {deckBTrack.camelotKey} · {deckBTrack.bpm} BPM
          </span>
        </div>
      </div>

      {activeCrate && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
          <span>
            Showing <strong className="text-white">{activeCrate.name}</strong> · Curated by {activeCrate.curator}
          </span>
          <a
            href={activeCrate.platformUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300"
          >
            Browse live charts on {activeCrate.platform}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      )}

      {/* High-Density Track Table */}
      <div className="overflow-x-auto rounded-lg border border-[#242933] bg-[#14171D]">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#242933] bg-[#101318] text-slate-400">
              <th className="px-4 py-3 font-medium">Track</th>
              <th className="px-4 py-3 font-medium">Artist</th>
              <th className="px-4 py-3 font-medium">Genre</th>
              <th className="px-4 py-3 font-medium text-right">BPM</th>
              <th className="px-4 py-3 font-medium">Key / Fit</th>
              <th className="px-4 py-3 font-medium text-right">Length</th>
              <th className="px-4 py-3 font-medium text-right">Load to Studio</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#20252F]">
            {filteredTracks.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  No tracks match your filter. Clear search or import a Suno / audio link.
                </td>
              </tr>
            ) : (
              filteredTracks.map((track) => {
                const keyFit = checkCamelotCompatibility(deckATrack.camelotKey, track.camelotKey);
                const isLoadedA = deckATrack.id === track.id;
                const isLoadedB = deckBTrack.id === track.id;

                return (
                  <tr
                    key={track.id}
                    className="transition-colors hover:bg-[#191E26]"
                  >
                    <td className="px-4 py-2.5 font-medium text-slate-100">
                      <div className="flex items-center gap-2">
                        <span>{track.title}</span>
                        {track.externalUrl && (
                          <a
                            href={track.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-slate-500 hover:text-slate-200"
                            title="Open external track source"
                          >
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-300">{track.artist}</td>
                    <td className="px-4 py-2.5 text-slate-400">{track.genre}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-200 tabular-nums">
                      {track.bpm}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-mono text-slate-200 tabular-nums">
                        {track.camelotKey}
                      </span>
                      <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                      <span
                        className={
                          keyFit === 'matched' || keyFit === 'compatible'
                            ? 'text-emerald-400'
                            : 'text-slate-500'
                        }
                      >
                        {keyFit === 'matched'
                          ? 'Exact A'
                          : keyFit === 'compatible'
                            ? 'Harmonic'
                            : 'Contrast'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-400 tabular-nums">
                      {formatDuration(track.durationSec)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLoadTrack('A', track)}
                          className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            isLoadedA
                              ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                              : 'border-[#2E3643] bg-[#1A1F28] text-slate-200 hover:border-amber-400/60 hover:text-amber-300'
                          }`}
                        >
                          {isLoadedA ? 'On A' : 'Deck A'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onLoadTrack('B', track)}
                          className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            isLoadedB
                              ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                              : 'border-[#2E3643] bg-[#1A1F28] text-slate-200 hover:border-sky-400/60 hover:text-sky-300'
                          }`}
                        >
                          {isLoadedB ? 'On B' : 'Deck B'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
