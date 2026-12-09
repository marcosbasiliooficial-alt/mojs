// Renderiza motion.html quadro a quadro e mixa narração (voz do Marcos) + trilha.
// Uso: node render.cjs fases|omni|cara            -> <id>.mp4
//      node render.cjs fases --stills             -> stills/<id>_tXX.jpg  (TS="1,2,3")
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');

const FPS = 30;
const dir = __dirname;
const id = process.argv[2] || 'fases';
const stills = process.argv.includes('--stills');
const NARR = { fases: 'narr_5_fases.mp3', omni: 'narr_omni.mp3', cara: 'narr_cara_de_ia.mp3' };
const OUT = { fases: '5_fases.mp4', omni: 'adeus_veo_omni.mp4', cara: 'cara_de_ia.mp4' };
const TYPES = { '.html': 'text/html', '.png': 'image/png', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

(async () => {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('#')[0].split('?')[0]);
    const f = path.join(dir, url);
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  }).listen(0);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('pageerror', e => console.error('PAGE ERROR', e));
  await page.goto(`http://127.0.0.1:${server.address().port}/motion.html?v=${id}#render`);
  await page.evaluate(() => window.ready);
  const info = await page.evaluate(() => window.VIDEO_INFO);
  const grab = t => page.evaluate(async t => { await window.renderFrame(t); return document.getElementById('c').toDataURL('image/jpeg', 0.94).split(',')[1]; }, t);

  if (stills) {
    const sd = path.join(dir, 'stills'); fs.mkdirSync(sd, { recursive: true });
    const ts = (process.env.TS || '1').split(',').map(Number);
    for (const t of ts) fs.writeFileSync(path.join(sd, `${id}_t${t.toFixed(2).padStart(5, '0')}.jpg`), Buffer.from(await grab(t), 'base64'));
    await browser.close(); server.close(); return;
  }

  const D = info.duration;
  const frames = fs.mkdtempSync(path.join(os.tmpdir(), `frames-${id}-`));
  const total = Math.round(FPS * D);
  for (let f = 0; f < total; f++) {
    fs.writeFileSync(path.join(frames, `f${String(f).padStart(5, '0')}.jpg`), Buffer.from(await grab(f / FPS), 'base64'));
    if (f % 300 === 0) console.log(`${id}: frame ${f}/${total}`);
  }
  await browser.close(); server.close();

  // mix: voz acelerada entra após o LEAD; trilha baixa com ducking quando a voz fala
  const voice = path.join(dir, 'audio', NARR[id]), music = path.join(dir, 'audio', 'trilha_sport_rock.mp3');
  const fc = [
    `[1:a]aresample=48000,atempo=${info.tempo},adelay=${Math.round(info.lead * 1000)}:all=1,loudnorm=I=-15:TP=-1.5:LRA=9,apad=whole_dur=${D}[v]`,
    `[v]asplit=2[vm][vs]`,
    `[2:a]aresample=48000,volume=0.22,afade=t=in:d=0.4,afade=t=out:st=${(D - 1.2).toFixed(2)}:d=1.2,atrim=0:${D}[m]`,
    `[m][vs]sidechaincompress=threshold=0.04:ratio=5:attack=15:release=350[md]`,
    `[vm][md]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]`,
  ].join(';');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(frames, 'f%05d.jpg'),
    '-i', voice, '-i', music, '-filter_complex', fc, '-map', '0:v', '-map', '[a]',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-c:a', 'aac', '-b:a', '192k',
    '-movflags', '+faststart', '-t', String(D), path.join(dir, OUT[id])]);
  fs.rmSync(frames, { recursive: true, force: true });
  console.log('ok', OUT[id]);
})();
