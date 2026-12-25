import { useEffect, useRef, useState } from 'react';
import { createStudio, Studio } from '../vr/studio';

/** Stand-in for the player's webcam. A real stream, so the screen is already on the path live video will use. */
function testCard(): { stream: MediaStream; stop: () => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const c = canvas.getContext('2d')!;
  const draw = () => {
    c.fillStyle = '#160b24';
    c.fillRect(0, 0, 1280, 720);
    c.fillStyle = '#22d3ee';
    c.fillRect(((performance.now() / 5) % 1400) - 120, 600, 120, 24);
    c.fillStyle = '#f8fafc';
    c.textAlign = 'center';
    c.font = 'bold 110px sans-serif';
    c.fillText("LARRY'S SCREEN", 640, 330);
    c.font = '48px sans-serif';
    c.fillText('Test video. Live webcam goes here.', 640, 430);
  };
  draw();
  const timer = setInterval(draw, 1000 / 30);
  const stream = canvas.captureStream(30);
  return { stream, stop: () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); } };
}

export default function VrStudioView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const studioRef = useRef<Studio | null>(null);
  const [status, setStatus] = useState<string | null>('Loading the studio…');
  const [vr, setVr] = useState(false);

  useEffect(() => {
    let live = true;
    const studio = createStudio(containerRef.current!);
    const card = testCard();
    studioRef.current = studio;
    studio.showOnScreen(card.stream);
    studio.loaded.then(
      () => live && setStatus(null),
      () => live && setStatus('Could not load the studio model. Copy music_machine_vr_studio.glb into the public folder, then rebuild.'),
    );
    void navigator.xr?.isSessionSupported('immersive-vr').then((ok) => live && setVr(ok), () => {});
    return () => {
      live = false;
      card.stop();
      studio.dispose();
    };
  }, []);

  return (
    <div className="relative h-[calc(100vh-6rem)] overflow-hidden bg-black">
      <div ref={containerRef} className="absolute inset-0 touch-none" />
      <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-4 rounded-xl bg-[#12151A]/90 px-4 py-3 text-sm text-slate-200">
        {status ?? (
          <>
            <button
              type="button"
              disabled={!vr}
              onClick={() => studioRef.current?.enterVr().catch((e: Error) => setStatus(`Could not start VR: ${e.message}`))}
              className="whitespace-nowrap rounded-md bg-amber-500 px-4 py-2 font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
            >
              {vr ? 'Enter VR' : 'No headset found'}
            </button>
            <span>{vr ? 'Left stick walks, right stick turns' : 'Drag to look, W A S D to walk'}</span>
          </>
        )}
      </div>
    </div>
  );
}
