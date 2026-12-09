const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
(async () => {
  const [,, mode, outDir, file = 'index.html', tl] = process.argv;
  const b = await chromium.launch({ args:['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport:{ width:1080, height:1920 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + path.resolve(__dirname, file));
  await p.evaluate(() => window.ready);
  fs.mkdirSync(outDir, { recursive:true });
  const DUR = await p.evaluate(() => window.DUR || 20000);
  const times = mode === 'preview' ? tl.split(',').map(Number) : [...Array(Math.round(DUR*30/1000)).keys()].map(i => i * 1000/30);
  let i = 0;
  for (const t of times) {
    await p.evaluate(t => window.seek(t), t);
    await p.screenshot({ path: path.join(outDir, `f${String(i++).padStart(4,'0')}.` + (mode==='preview'?'png':'jpg')), type: mode==='preview'?'png':'jpeg', quality: mode==='preview'?undefined:95 });
  }
  await b.close();
})();
