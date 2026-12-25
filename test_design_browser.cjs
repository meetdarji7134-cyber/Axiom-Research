'use strict';

const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const landing = pathToFileURL(resolve(__dirname, 'site/index.html')).href;
const app = pathToFileURL(resolve(__dirname, 'Axiom_125.html')).href;

function observeOffline(page) {
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/^https?:/.test(request.url())) requests.push(request.url());
  });
  return () => {
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
  };
}

async function checkLanding(browser, width, reducedMotion) {
  const page = await browser.newPage({offline:true,viewport:{width,height:820},reducedMotion});
  const verifyOffline = observeOffline(page);
  try {
    await page.goto(landing);
    const inputs = page.getByRole('tab', {name:'Inputs',exact:true});
    const weights = page.getByRole('tab', {name:'Weights',exact:true});
    const replay = page.getByRole('tab', {name:'Replay',exact:true});
    const notebook = page.locator('[data-trace]');
    const instrument = page.locator('[data-instrument]');
    const firstBand = instrument.locator('[data-instrument-bar]').first();
    const firstHeight = await notebook.evaluate(el => el.offsetHeight);
    assert.equal(await inputs.getAttribute('aria-selected'), 'true');
    assert.equal(await notebook.evaluate(el => el.getAnimations({subtree:true}).length), 0);
    assert.equal(await instrument.getAttribute('data-cue'), 'returns');
    assert.equal(await firstBand.evaluate(el => Number(el.style.getPropertyValue('--length'))), 1);
    await firstBand.evaluate(el => { window.firstLandingBand = el; });
    await inputs.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await weights.getAttribute('aria-selected'), 'true');
    assert.equal(await weights.evaluate(el => document.activeElement === el), true);
    assert.equal(await page.getByRole('tabpanel').getAttribute('id'), 'weights');
    const estimates = await page.locator('#weights [data-estimate]').allTextContents();
    assert.equal(await instrument.getAttribute('data-cue'), 'estimate');
    assert.equal(await firstBand.evaluate(el => el === window.firstLandingBand), true);
    assert.equal(await instrument.getAttribute('data-in-motion'), reducedMotion === 'reduce' ? null : '');
    await page.waitForFunction(() => !document.querySelector('[data-instrument]').hasAttribute('data-in-motion'));
    assert.equal(await firstBand.evaluate(el => Number(el.style.getPropertyValue('--length'))), Number.parseFloat(estimates[0]) / 16);

    // A sequence interrupted by new input must land directly on the final tab.
    await page.keyboard.press('End');
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await replay.getAttribute('aria-selected'), 'true');
    assert.equal(await page.getByRole('tabpanel').getAttribute('id'), 'replay');
    const replayValues = await page.locator('#replay [data-replay]').allTextContents();
    assert.equal(await instrument.getAttribute('data-cue'), 'replay');
    assert.equal(await notebook.evaluate(el => el.offsetHeight), firstHeight);
    await page.waitForFunction(() => !document.querySelector('[data-instrument]').hasAttribute('data-in-motion'));
    const replayBands = await instrument.locator('[data-instrument-bar]').evaluateAll(bands =>
      bands.map(el => Number(el.style.getPropertyValue('--length'))),
    );
    assert.deepEqual(replayBands, [
      Number.parseFloat(replayValues[0]) / 16, Number.parseFloat(replayValues[2]) / 16,
      Number.parseFloat(replayValues[1]) / 100, Number.parseFloat(replayValues[3]) / 100,
    ]);
    await page.getByRole('button', {name:'Read from the start'}).click();
    assert.equal(await inputs.getAttribute('aria-selected'), 'true');
    assert.equal(await page.locator('#inputs').evaluate(el => document.activeElement === el), true);

    const preview = page.locator('img[src$="stress-preview.jpg"]');
    await preview.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => {
      const img = document.querySelector('img[src$="stress-preview.jpg"]');
      return img.complete && img.naturalWidth > 0;
    });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width);
    if (require('./snapshot.json').data_fixture === 'synthetic-market-v1') {
      await page.getByRole('link', {name:'Open Validation',exact:true}).click();
      assert.equal(page.url(),app+'#optimizer');
      await page.getByRole('button',{name:'Run historical optimizer test',exact:true}).click();
      await page.locator('#optimizer-results').waitFor({state:'visible'});
      assert.equal(await page.locator('#optimizer-signal-date').textContent(),'Oct 30, 2026');
      assert.equal(await page.locator('#optimizer-fill-date').textContent(),'Nov 2, 2026');
      assert.equal(await page.locator('#optimizer-signal-inputs').textContent(),'126 completed daily returns');
      assert.equal(await page.locator('#optimizer-decision-holdings').textContent(),'5 of 10 stocks');
      assert.equal(await page.locator('#optimizer-decision-cap').textContent(),'Up to 35.00% per stock');
      assert.deepEqual((await page.locator('#optimizer-weight-summary').textContent()).match(/\d+\.\d+%/g), estimates);
      const comparison = page.locator('#optimizer-comparison tr');
      const cells = await Promise.all([comparison.nth(0),comparison.nth(1)].map(row => row.locator('td').allTextContents()));
      assert.deepEqual([cells[0][1],cells[0][0],cells[1][1],cells[1][0]],replayValues);
      await page.goto(landing);
    }
    await page.getByRole('link', {name:'Compare stress outcomes',exact:true}).click();
    assert.equal(page.url(),app+'#stress');
    await page.locator('#stress-results').waitFor({state:'visible'});
    verifyOffline();
  } finally {
    await page.close();
  }
}

async function checkMotion(browser, reducedMotion) {
  const page = await browser.newPage({offline:true,viewport:{width:1280,height:900},reducedMotion});
  const verifyOffline = observeOffline(page);
  try {
    await page.goto(app+'#optimizer');
    const run = page.getByRole('button',{name:'Run historical optimizer test',exact:true});
    const arrow = page.locator('.optimizer-action-arrow');
    await run.hover();
    if (reducedMotion === 'reduce') {
      assert.equal(await arrow.evaluate(el=>getComputedStyle(el).transform), 'none');
    } else {
      await page.waitForFunction(() => new DOMMatrix(getComputedStyle(document.querySelector('.optimizer-action-arrow')).transform).m41 >= 2.9);
    }
    await run.click();
    await page.locator('#optimizer-results').waitFor({state:'visible'});
    await page.locator('#optimizer-month').selectOption({index:0});
    assert.equal(await page.locator('#optimizer-signal-date').textContent(),'Dec 30, 2022');
    assert.equal(await page.locator('#optimizer-fill-date').textContent(),'Jan 3, 2023');
    const bars = page.locator('.optimizer-allocation-bar');
    assert.equal(await bars.count(), 10);
    assert.equal(await page.evaluate(() => typeof globalThis.anime?.animate), 'function');
    const targetGrid = await page.locator('#optimizer-allocation-bars > div').evaluateAll(rows => rows.map(row => [
      row.firstElementChild.textContent, row.lastElementChild.textContent,
    ]));
    const weightTable = await page.locator('#optimizer-weights tr').evaluateAll(rows => rows.map(row => [
      row.cells[0].textContent, row.cells[1].textContent,
    ]));
    assert.deepEqual(targetGrid, weightTable);
    const replay = page.getByRole('button',{name:'Replay from equal weight',exact:true});
    if (reducedMotion === 'reduce') {
      assert.equal(await replay.isVisible(), false);
      assert.ok(await bars.evaluateAll(elements => elements.every(el => !el.style.transform)));
    } else {
      const moved = await replay.evaluate(async button => {
        button.click();
        const elements = [...document.querySelectorAll('.optimizer-allocation-bar')];
        await new Promise(resolve => requestAnimationFrame(resolve));
        return elements.some(el => el.style.transform && Math.abs(
          new DOMMatrix(getComputedStyle(el).transform).m11 - Number(el.style.getPropertyValue('--allocation-target'))
        ) > .01);
      });
      assert.equal(moved, true, 'Anime.js must move at least one bar away from its final value during replay');
      await page.locator('#optimizer-month').selectOption({index:1});
      await page.locator('#optimizer-month').selectOption({index:0});
      await page.waitForFunction(() => [...document.querySelectorAll('.optimizer-allocation-bar')].every(el =>
        !el.style.transform && Math.abs(new DOMMatrix(getComputedStyle(el).transform).m11 -
          Number(el.style.getPropertyValue('--allocation-target'))) < .001
      ));
      assert.equal(await page.locator('#optimizer-fill-date').textContent(),'Jan 3, 2023');
    }
    if (reducedMotion === 'reduce') {
      assert.equal(await page.locator('#optimizer-weight-dates').evaluate(el=>el.getAnimations({subtree:true}).length),0);
    }
    const primary = page.locator('#workspace-primary');
    const attribution = primary.getByRole('button',{name:'Attribution',exact:true});
    const headingMotion = await attribution.evaluate(button => {
      button.click();
      return document.querySelector('#s8 .hero8 h2')?.getAnimations().length || 0;
    });
    assert.equal(headingMotion, reducedMotion === 'reduce' ? 0 : 1);
    await page.locator('#table8').waitFor({state:'visible'});
    assert.equal(new URL(page.url()).hash,'#attribution');
    await primary.getByRole('button',{name:'Stress Test',exact:true}).click();
    await page.locator('#stress-results').waitFor({state:'visible'});
    await page.getByRole('button',{name:'Run stress test',exact:true}).hover();
    if (reducedMotion === 'reduce') {
      assert.equal(await page.locator('.stress-action-arrow').evaluate(el=>getComputedStyle(el).transform),'none');
    } else {
      await page.waitForFunction(() => new DOMMatrix(getComputedStyle(document.querySelector('.stress-action-arrow')).transform).m41 >= 2.9);
    }
    await page.setViewportSize({width:390,height:860});
    await primary.evaluate(nav => {
      [...nav.querySelectorAll('button')].forEach(button => button.click());
    });
    assert.equal(new URL(page.url()).hash,'#optimizer');
    assert.deepEqual(await primary.locator('[aria-pressed="true"]').allTextContents(),
      ['ValidationBacktest and locked study']);
    await page.waitForFunction(() => {
      const marker = document.querySelector('.workspace-active-marker');
      const selected = document.querySelector('#workspace-primary button[aria-pressed="true"]');
      const cursor = marker.getBoundingClientRect();
      const button = selected.getBoundingClientRect();
      return Math.abs(cursor.left - button.left) < 1 && Math.abs(cursor.top - button.top - 8) < 1;
    });
    assert.equal(await page.locator('#s8 h2').first().evaluate(el => el.getAnimations().length),0);
    verifyOffline();
  } finally {
    await page.close();
  }
}

async function checkFilingReview(browser, width) {
  const page = await browser.newPage({viewport:{width,height:860}});
  const origin = 'http://127.0.0.1:48133';
  const html = await readFile(resolve(__dirname,'Axiom_125.html'),'utf8');
  const requests = [];
  const batches = [];
  let heldSecond;
  let secondArrived;
  const secondStarted = new Promise(resolve => { secondArrived = resolve; });
  let heldBatch;
  let batchArrived;
  const batchStarted = new Promise(resolve => { batchArrived = resolve; });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/') return route.fulfill({contentType:'text/html',body:html});
    if (url.pathname !== '/draft') return route.fulfill({json:{error:'Fixture covers only filing review.'}});
    const body = route.request().postDataJSON();
    if (body.op === 'batch') {
      batches.push(body.items);
      await new Promise(resolve => { heldBatch = resolve; batchArrived(); });
      return route.fulfill({json:{results:body.items.map(({ticker,query}) => ({
        ticker, query, primary:'<b>Primary fixture</b>', secondary:'Second fixture',
      }))}});
    }
    requests.push(body);
    if (requests.length === 3) {
      await new Promise(resolve => { heldSecond = resolve; secondArrived(); });
    }
    return route.fulfill({json:{
      draft: body.reviewer === 'primary' ? 'Primary citation fixture' : 'Second citation fixture',
      second_reviewer: true,
    }});
  });

  try {
    await page.goto(origin + '/#company');
    await page.locator('#workspace-advanced-toggle').click();
    await page.getByRole('button',{name:'Filing analyst',exact:true}).click();
    await page.locator('#doc').selectOption('10-Q');
    await page.locator('#query').fill('gross margin');
    await page.locator('#ask').getByRole('button',{name:'Search',exact:true}).click();
    const second = page.locator('#review-secondary');
    assert.ok(await second.isHidden());
    await page.locator('#generate').click();
    await page.getByText('Primary citation fixture',{exact:true}).waitFor();
    assert.ok(await second.isVisible());
    await second.click();
    await page.getByText('Second citation fixture',{exact:true}).waitFor();
    assert.equal(await page.locator('#reply').textContent(),'Primary citation fixture');
    assert.ok(await page.getByRole('heading',{name:'Primary review · Ollama',exact:true}).isVisible());
    assert.ok(await page.getByRole('heading',{name:'Second review · Neutrino-2',exact:true}).isVisible());
    const primaryBox = await page.locator('#filing-review-primary').boundingBox();
    const secondaryBox = await page.locator('#filing-review-secondary').boundingBox();
    if (width === 390) {
      assert.equal(primaryBox.x,secondaryBox.x);
      assert.ok(secondaryBox.y >= primaryBox.y + primaryBox.height);
    } else {
      assert.equal(primaryBox.y,secondaryBox.y);
      assert.ok(secondaryBox.x >= primaryBox.x + primaryBox.width);
    }
    assert.equal(requests[0].filing_type,'10-Q');
    assert.equal(requests[0].filed_by,await page.locator('#cut').inputValue());
    assert.ok(requests[0].refs.every(([kind])=>kind==='10-Q'));
    assert.deepEqual(requests[1],{...requests[0],reviewer:'second'});

    const response = page.waitForResponse(response => new URL(response.url()).pathname === '/draft');
    await second.click();
    await secondStarted;
    await page.locator('#query').fill('net income');
    assert.ok(heldSecond);
    heldSecond();
    await response;
    assert.equal(await page.locator('#reply').textContent(),'');
    assert.equal(await page.locator('#reply-secondary').textContent(),'');
    assert.ok(await second.isHidden());

    const queue = page.getByRole('button',{name:'Queue filing review',exact:true});
    const run = page.getByRole('button',{name:'Run queued reviews',exact:true});
    const rows = page.locator('#filing-review-queue-list > li');
    const results = page.locator('#filing-review-results > article');
    const search = page.locator('#ask').getByRole('button',{name:'Search',exact:true});
    assert.ok(await queue.isHidden());
    await search.click();
    await queue.click();
    assert.ok(await queue.isDisabled(), 'The same evidence snapshot cannot be queued twice');
    await page.locator('nav').getByRole('button',{name:'NVDA',exact:true}).click();
    await page.locator('#query').fill('gross margin');
    await search.click();
    await queue.click();
    assert.equal(await rows.count(),2);
    await run.click();
    await batchStarted;
    assert.ok(await run.isDisabled());
    assert.ok(await page.locator('#generate').isDisabled());
    assert.ok(await rows.first().getByRole('button').isDisabled());
    await page.locator('#query').fill('risk');
    await search.click();
    assert.equal(batches.length,1);
    assert.deepEqual(batches[0].map(({ticker,query,filing_type}) => [ticker,query,filing_type]), [
      ['AMD','net income','10-Q'], ['NVDA','gross margin','10-Q'],
    ]);
    assert.ok(batches[0].every(item => item.refs.length && item.refs.every(([kind]) => kind === '10-Q')));
    heldBatch();
    await results.last().waitFor();
    assert.equal(await results.count(),2);
    assert.equal(await results.last().locator('[data-review=primary] pre').textContent(),'<b>Primary fixture</b>');
    assert.equal(await results.last().locator('[data-review=secondary] pre').textContent(),'Second fixture');
    assert.equal(await results.last().locator('pre b').count(),0);
    await rows.first().getByRole('button').click();
    assert.equal(await rows.count(),1);
    assert.equal(await results.count(),0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width);
  } finally {
    if (heldSecond) heldSecond();
    if (heldBatch) heldBatch();
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.TEST_BROWSER,args:['--no-sandbox']});
  try {
    await checkLanding(browser,320,'reduce');
    await checkLanding(browser,1280,'no-preference');
    await checkMotion(browser,'no-preference');
    await checkMotion(browser,'reduce');
    await checkFilingReview(browser,390);
    await checkFilingReview(browser,1280);
    console.log('PASS design: offline landing scenes, exact chart ratios, responsive view transitions, keyboard navigation, reduced motion, and filing reviewer routing.');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
