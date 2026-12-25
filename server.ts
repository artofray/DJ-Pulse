import express from 'express';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    return (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80') ||
      normalized.startsWith('::ffff:127.') ||
      normalized.startsWith('::ffff:10.') ||
      normalized.startsWith('::ffff:192.168.') ||
      normalized.startsWith('::ffff:169.254.')
    );
  }
  return true;
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http and https URLs are supported.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('Local or internal hostnames are not permitted.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error('Private IP addresses are not permitted.');
    }
    return parsed;
  }
  const records = await dns.lookup(hostname, { all: true });
  if (records.length === 0) {
    throw new Error('Unable to resolve hostname.');
  }
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error('Resolved address is not a public host.');
    }
  }
  return parsed;
}

/** fetch() that checks every redirect too, so a public link cannot bounce us into the local network. */
async function fetchExternal(url: URL, init: RequestInit): Promise<Response> {
  let current = url;
  for (let hop = 0; hop < 6; hop++) {
    const resp = await fetch(current.href, { ...init, redirect: 'manual' });
    const location = resp.headers.get('location');
    if (resp.status < 300 || resp.status >= 400 || !location) return resp;
    await resp.body?.cancel();
    current = await validateExternalUrl(new URL(location, current).href);
  }
  throw new Error('Too many redirects.');
}

function extractMetaContent(html: string, key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patternA = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
    'i'
  );
  const patternB = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
    'i'
  );
  const match = html.match(patternA) || html.match(patternB);
  return match ? decodeHtmlEntities(match[1].trim()) : null;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function detectPlatform(url: URL): {
  platform: 'suno' | 'beatport' | 'soundcloud' | 'spotify' | 'tidal' | 'direct-audio' | 'web';
  sunoUuid: string | null;
} {
  const host = url.hostname.toLowerCase();
  const full = url.href;
  const uuidMatch = full.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);

  if (host.includes('suno.com') || host.includes('suno.ai')) {
    return { platform: 'suno', sunoUuid: uuidMatch ? uuidMatch[0] : null };
  }
  if (host.includes('beatport.com')) {
    return { platform: 'beatport', sunoUuid: null };
  }
  if (host.includes('soundcloud.com')) {
    return { platform: 'soundcloud', sunoUuid: null };
  }
  if (host.includes('spotify.com')) {
    return { platform: 'spotify', sunoUuid: null };
  }
  if (host.includes('tidal.com')) {
    return { platform: 'tidal', sunoUuid: null };
  }
  if (/\.(mp3|wav|ogg|m4a|flac|aac)(\?.*)?$/i.test(url.pathname)) {
    return { platform: 'direct-audio', sunoUuid: null };
  }
  return { platform: 'web', sunoUuid: null };
}

app.post('/api/resolve-link', async (req, res) => {
  try {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Please provide a music or Suno URL.' });
      return;
    }

    const parsed = await validateExternalUrl(rawUrl);
    const { platform, sunoUuid } = detectPlatform(parsed);

    let title = '';
    let artist = '';
    let audioUrl: string | null = null;
    let artworkUrl: string | null = null;
    let note = '';

    if (platform === 'direct-audio') {
      const fileName = decodeURIComponent(parsed.pathname.split('/').pop() || 'Imported Track');
      title = fileName.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ');
      artist = parsed.hostname.replace(/^www\./, '');
      audioUrl = `/api/audio-proxy?url=${encodeURIComponent(parsed.href)}`;
      note = 'Direct audio stream linked and routed through mixer EQ & Crowd Passthrough.';
    } else {
      // Try fetching lightweight HTML metadata with strict timeout
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const pageResp = await fetchExternal(parsed, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; PulseDeckImporter/1.0)',
            Accept: 'text/html,application/xhtml+xml,audio/*',
          },
        });
        clearTimeout(timeout);

        const finalUrl = new URL(pageResp.url || parsed.href);
        const finalInfo = detectPlatform(finalUrl);
        const resolvedSunoUuid = finalInfo.sunoUuid || sunoUuid;

        const contentType = (pageResp.headers.get('content-type') || '').toLowerCase();
        if (contentType.startsWith('audio/')) {
          const fileName = decodeURIComponent(finalUrl.pathname.split('/').pop() || 'Imported Audio');
          title = fileName.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ');
          artist = finalUrl.hostname.replace(/^www\./, '');
          audioUrl = `/api/audio-proxy?url=${encodeURIComponent(finalUrl.href)}`;
          note = 'Audio stream detected and ready to play on decks.';
        } else {
          const html = (await pageResp.text()).slice(0, 120_000);
          const ogTitle = extractMetaContent(html, 'og:title');
          const ogAudio = extractMetaContent(html, 'og:audio') || extractMetaContent(html, 'og:audio:secure_url');
          const ogImage = extractMetaContent(html, 'og:image');
          const titleTag = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];

          title = (ogTitle || (titleTag ? decodeHtmlEntities(titleTag.trim()) : '') || '').replace(/\s*\|\s*Suno$/i, '').trim();
          artworkUrl = ogImage;

          if (ogAudio) {
            audioUrl = `/api/audio-proxy?url=${encodeURIComponent(ogAudio)}`;
            note = 'Playable audio stream extracted from link metadata.';
          } else if (resolvedSunoUuid) {
            const cdnAudio = `https://cdn1.suno.ai/${resolvedSunoUuid}.mp3`;
            audioUrl = `/api/audio-proxy?url=${encodeURIComponent(cdnAudio)}`;
            note = 'Suno track ID resolved to CDN stream for direct deck mixing.';
          }
        }
      } catch {
        // Fallback when remote host blocks metadata scraping
        if (sunoUuid) {
          const cdnAudio = `https://cdn1.suno.ai/${sunoUuid}.mp3`;
          audioUrl = `/api/audio-proxy?url=${encodeURIComponent(cdnAudio)}`;
          note = 'Suno track UUID detected and linked to audio stream.';
        }
      }
    }

    if (!title) {
      const slug = parsed.pathname
        .split('/')
        .filter(Boolean)
        .pop();
      title = slug ? decodeURIComponent(slug).replace(/[-_]+/g, ' ').slice(0, 48) : 'Imported Track';
    }

    if (!artist) {
      const labels: Record<string, string> = {
        suno: 'Suno Studio',
        beatport: 'Beatport Crate',
        soundcloud: 'SoundCloud Artist',
        spotify: 'Spotify DJ Link',
        tidal: 'Tidal DJ Link',
        'direct-audio': parsed.hostname.replace(/^www\./, ''),
        web: parsed.hostname.replace(/^www\./, ''),
      };
      artist = labels[platform] || 'External Source';
    }

    if (!audioUrl) {
      note =
        'Link metadata imported. Streaming platforms protect raw audio streams; deck will pair with a tempo-synced practice groove unless you attach a local MP3/WAV or direct Suno audio link.';
    }

    res.json({
      platform,
      title,
      artist,
      audioUrl,
      artworkUrl,
      externalUrl: parsed.href,
      note,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to resolve URL.';
    res.status(400).json({ error: message });
  }
});

app.get('/api/audio-proxy', async (req, res) => {
  try {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing url parameter.' });
      return;
    }

    const parsed = await validateExternalUrl(rawUrl);
    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (compatible; PulseDeckAudio/1.0)',
    };
    if (typeof req.headers.range === 'string') {
      headers.Range = req.headers.range;
    }

    const upstream = await fetchExternal(parsed, {
      headers,
    });

    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status).json({ error: 'Upstream audio could not be retrieved.' });
      return;
    }

    const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
    if (
      !contentType.toLowerCase().startsWith('audio/') &&
      !contentType.toLowerCase().includes('octet-stream') &&
      !contentType.toLowerCase().includes('mpeg') &&
      !contentType.toLowerCase().includes('ogg') &&
      !contentType.toLowerCase().includes('wav')
    ) {
      res.status(415).json({ error: 'URL did not return a playable audio stream.' });
      return;
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    const contentLength = upstream.headers.get('content-length');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);

    if (!upstream.body) {
      res.end();
      return;
    }

    const reader = upstream.body.getReader();
    const pump = async (): Promise<void> => {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          res.write(Buffer.from(value));
        }
      }
      res.end();
    };
    await pump();
  } catch (err) {
    if (!res.headersSent) {
      const message = err instanceof Error ? err.message : 'Audio proxy error.';
      res.status(502).json({ error: message });
    }
  }
});

// Jam rooms: two people per room, and everything one sends is passed to the other untouched.
function startJamRelay(server: import('node:http').Server) {
  const rooms = new Map<string, Set<WebSocket>>();
  const wss = new WebSocketServer({ server, path: '/jam', maxPayload: 64 * 1024 });
  wss.on('connection', (ws, req) => {
    const code = new URL(req.url ?? '', 'http://localhost').searchParams.get('room') ?? '';
    if (!/^[A-Z0-9]{8}$/.test(code)) {
      ws.close(1008, 'Bad room code');
      return;
    }
    const room = rooms.get(code) ?? new Set<WebSocket>();
    if (room.size >= 2) {
      ws.send(JSON.stringify({ type: 'full' }));
      ws.close();
      return;
    }
    rooms.set(code, room);
    room.add(ws);
    const toOthers = (data: Parameters<WebSocket['send']>[0], binary = false) => {
      for (const other of room) if (other !== ws && other.readyState === WebSocket.OPEN) other.send(data, { binary });
    };
    if (room.size === 2) for (const c of room) c.send(JSON.stringify({ type: 'peer', present: true }));
    ws.on('message', (data, isBinary) => toOthers(data as Buffer, isBinary));
    ws.on('error', () => ws.terminate());
    ws.on('close', () => {
      room.delete(ws);
      toOthers(JSON.stringify({ type: 'peer', present: false }));
      if (!room.size) rooms.delete(code);
    });
  });
}

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`PulseDeck server listening on http://0.0.0.0:${port}`);
  });
  startJamRelay(server);
}

startServer();
