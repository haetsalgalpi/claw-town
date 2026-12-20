const { chromium } = require('playwright-core'),
  assert = require('assert');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  let w = +process.argv[2] || 390;
  const p = await b.newPage({
    viewport: { width: w, height: w === 390 ? 844 : 800 },
    reducedMotion: w === 390 ? 'no-preference' : 'reduce',
  });
  const errors = [];
  p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (e) => {
    if (e.type() === 'warning') console.log(e.text().slice(0, 100));
  });
  await p.route('http://127.0.0.1:8086/**', (r) =>
    r
      .fulfill({
        path:
          require('node:path').resolve(__dirname, '..') +
          (new URL(r.request().url()).pathname === '/'
            ? '/index.html'
            : decodeURIComponent(new URL(r.request().url()).pathname)),
      })
      .catch(() => r.abort()),
  );
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  const sleep = (ms) => p.waitForTimeout(ms),
    click = async (s) => {
      await p.locator(s).first().click();
      await sleep(165);
    };
  const snap = async (s) =>
    process.env.TOUR_SCREENSHOTS &&
    p.screenshot({ path: require('node:path').join(process.env.TOUR_SCREENSHOTS, s + w + '.png') });
  try {
    await p.goto('http://127.0.0.1:8086/', { timeout: 20000 });
    await click('#dailyBannerDismiss');
    const read=()=>p.evaluate(()=>structuredClone(ClawGarden.garden()));
    const enter=async()=>{await p.evaluate(()=>ClawGarden.open());await sleep(400)};
    const next=async(n)=>{
      for(let i=0;i<n;i++) {
        await p.waitForSelector('.rt-guest .rt-talk');
        await p.evaluate(()=>{
          const el=document.querySelector('.rt-guest .rt-talk');
          const s=el.getAttribute('aria-label');
          el.click();
          if(el.closest('.rt-guest')&&el.getAttribute('aria-label')===s)el.click();
        });
        await sleep(240);
      }
    };
    await enter();
    const balance=await p.evaluate(()=>ClawTown.game.coins());
    await next(3);
    await snap('gift');
    await next(1);
    await click('#egAction');
    await next(2);
    await snap('plant');
    await click('#egAction');
    await click('.gd-plot.eg-focus');
    assert.equal((await read()).seeds[1],2);
    await p.reload(); await enter();
    await next(3);
    await click('.gd-plot.eg-focus');
    assert.equal(Object.keys((await read()).dex).length,1);
    const bloomed=await read();
    assert(bloomed.discoveredAt[bloomed.plots[0].plant]);
    assert.equal(bloomed.harvests,0);
    await next(4);
    await click('.gd-plot.eg-focus');
    await click('dialog[open] form button');
    const stock=await p.evaluate(()=>ClawTown.game.state.workshop.stock);
    assert(stock.cotton>0);
    await p.reload();await enter();
    assert.deepEqual(await p.evaluate(()=>ClawTown.game.state.workshop.stock),stock);
    assert.equal(await p.evaluate(()=>ClawTown.game.coins()),balance);
    await next(3);
    await click('#gdDexBtn');
    await click('#gdDexSheet [data-dismiss]');
    await next(3);
    await click('#egAction');
    await next(2);
    assert((await p.getAttribute('.rt-talk','aria-label')).includes('이웃이잖아요, 우리.'));
    await next(1);
    assert((await read()).tour.completed);
    assert.equal((await read()).harvests,1);
    await p.evaluate(()=>{const g=ClawGarden.garden();g.can=10;g.unlocked=9;GardenData.PLANTS.forEach(x=>g.dex[x.id]=1)});
    await next(10);
    assert.equal(Object.keys((await read()).tour.events).length,5);
    await p.reload(); await enter();
    assert(!await p.isVisible('.rt-guest'));
    await p.evaluate(()=>{const g=ClawGarden.garden();delete g.tour;g.seeds[1]=0;g.dex={};g.unlocked=3;g.can=1});
    await click('.rt-guest .rt-skip');
    assert.equal((await read()).seeds[1],3);
    await p.reload();await enter();
    assert.equal((await read()).seeds[1],3);
    await p.evaluate(()=>ClawGarden.plant(1,0));
    const seed=(await read()).plots[0];
    await click('[data-plot="0"]');
    const watered=(await read()).plots[0];
    assert(watered.readyAt> Date.now() && watered.readyAt<seed.readyAt);
    assert.equal((await read()).seeds[1],2);
    // Resume a planted tutorial plot, skip before watering, then simulate an offline bloom.
    await p.evaluate(()=>{
      const g=ClawGarden.garden();
      g.tour={started:true,currentStep:5,tutorialPlotId:0,seedGiftClaimed:true,events:{}};
      g.plots[0].mentored=true;
      g.plots[0].wateredAt=null;
      g.plots[0].plant=GardenData.plantsByGrade('secret')[0].id;
      ClawGarden.save();
    });
    await click('.rt-guest .rt-skip');
    assert.equal((await read()).seeds[1],2);
    await click('[data-plot="0"]');
    assert((await read()).plots[0].readyAt>Date.now());
    await p.evaluate(()=>{ClawGarden.garden().plots[0].readyAt=Date.now()-1;ClawGarden.save()});
    await p.reload();await enter();
    await next(2);
    assert((await read()).tour.events.first_secret_plant);
    assert.equal(Object.keys((await read()).dex).length,1);
    assert.deepEqual(errors,[]);
    console.log('PASS Ethan',w);
  }catch(e){console.log(errors,await p.evaluate(()=>[document.querySelector('.screen.active')?.id,window.ClawGarden?.garden(),document.querySelector('.rt-talk')?.getAttribute('aria-label')]));throw e}
  finally{await b.close()}
})();
