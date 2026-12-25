'use strict';

// Browser integration with a fully intercepted local API. No service or ledger is used.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.AXIOM_PLAYWRIGHT_PATH ?? 'playwright');

const documentPath = resolve(process.argv[2] ?? 'Axiom_125.html');
const screenshotDir = process.env.AXIOM_REPORT_SCREENSHOTS;
const base = 'http://127.0.0.1:38123';
const ts = text => Date.parse(text) / 1000;
const seed = 100000;
const entry = seed / 1.0005;
const config = {
  registered:'2026-12-23T11:00:00-05:00', start:'2026-12-24', weight_date:'2026-11-30',
  training_sessions:126, cap:.35, sessions:21, seed,
  allocation:{AMD:0,NVDA:.1959,INTC:0,MU:0,ON:0,TXN:.3406,QCOM:.2555,ADI:.208,AMAT:0,LRCX:0}
};
const primarySource = 'Yahoo Finance daily closing prices';
const backupProvider = 'Fixture Backup';
const backupSource = backupProvider + ' daily closing prices';
const independentProvider = 'alpaca-sip-closing-auction';
const independentLabel = 'Alpaca SIP closing auction';
const fixtureCredentials = {op:'connect',key_id:'fixture-api-key',secret:'fixture-api-secret'};
const backupWindow = 'The backup can verify a close during the next regular session, before the following close becomes eligible.';
const entryPrices = Object.fromEntries(Object.keys(config.allocation).map(ticker => [ticker,100]));
const first = {day:'2026-12-24',observed_at:ts('2026-12-24T19:22:00Z'),basket:entry,benchmark:entry,source:primarySource,prices:entryPrices};
const nvdaMove = (101500 / entry - 1) / config.allocation.NVDA;
const amdMove = 10 * (100400 / entry - 1) - nvdaMove;
const second = {day:'2026-12-28',observed_at:ts('2026-12-29T15:12:00Z'),basket:101500,benchmark:100400,source:backupSource,reference_session:'2026-12-29',
  prices:{...entryPrices,AMD:100*(1+amdMove),NVDA:100*(1+nvdaMove)}};

const third = {day:'2026-12-29',observed_at:ts('2026-12-30T15:12:00Z'),basket:102000,benchmark:100700,source:independentProvider,
  prices:{AMD:203.04,NVDA:175.25,INTC:35.79,MU:150.21,ON:54.38,TXN:185.94,QCOM:152.04,ADI:212.11,AMAT:231.46,LRCX:164.89},
  auction_times:{AMD:'2026-12-29T21:00:01Z'}};
const independent = (state,checked_at) => ({provider:independentProvider,state,checked_at});
const prior = {
  hash:'fixture-prior', status:'incomplete', reason:'A scheduled observation was missed: 2026-12-17.',
  config:{...config,start:'2026-12-16',weight_date:'2026-11-27',allocation:{...config.allocation,TXN:.33}},
  marks:[{...first,day:'2026-12-16',observed_at:ts('2026-12-16T21:20:00Z'),source:undefined}],
};
const study = (status,marks) => ({hash:'fixture-latest', status, config, marks, reason:''});

async function checkReport(browser, html) {
  const page = await browser.newPage({viewport:{width:320,height:800}});
  const errors = [], unexpected = [];
  let records = [], collector = null, registerCount = 0, checks = 0, shouldFail = false;
  let connectChecks = 0;
  let auditMismatch = false;
  let expected = '2026-12-23';
  page.on('pageerror',error => errors.push(error.message));
  const field = id => page.locator('#' + id);
  const hidden = async id => assert.ok(await field(id).isHidden(), `${id} should be hidden`);
  const starts = (id,text) => page.waitForFunction(([key,value]) => document.getElementById(key).textContent.includes(value),[id,text]);
  const refresh = () => field('optimizer-fresh-read').click();
  async function exportReport() {
    const event = page.waitForEvent('download');
    await field('optimizer-fresh-export').click();
    const download = await event;
    return JSON.parse(await fs.readFile(await download.path(),'utf8'));
  }
  await page.route('**/*',async route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) {
      unexpected.push(url.href);
      return route.abort();
    }
    switch (url.pathname) {
      case '/': return route.fulfill({contentType:'text/html',body:html});
      case '/monitor': return route.fulfill({json:{error:'Monitor disabled in the report fixture'}});
      case '/history': return route.fulfill({json:{items:[]}});
      case '/optimizer-feed': {
        connectChecks++;
        assert.equal(route.request().method(),'POST');
        assert.deepEqual(route.request().postDataJSON(),fixtureCredentials);
        if (connectChecks === 1) return route.fulfill({status:403,contentType:'text/html',body:'<p>Forbidden</p>'});
        if (connectChecks === 2) return route.fulfill({json:{error:'Alpaca denied access to the requested market data.'}});
        collector = {...collector, independent:{...independent('ready',ts('2026-12-23T16:00:00Z')),verified_session:'2026-12-22',verified_count:10}};
        return route.fulfill({json:{independent:collector.independent}});
      }
      case '/forward': {
        const {study:kind,op,study_hash:lock} = route.request().postDataJSON();
        if (kind !== 'optimizer') return route.fulfill({json:{studies:[]}});
        if (op === 'verify') {
          assert.equal(lock,records[0].hash);
          return route.fulfill({json:{status:'verified',study_hash:lock,study_status:records[0].status,
            verified_closes:records[0].marks.length + Number(auditMismatch)}});
        }
        checks++;
        if (shouldFail) return route.fulfill({status:503,json:{error:'Fixture unavailable'}});
        if (op === 'register') {
          registerCount++;
          assert.equal(records.length,0);
          records = [study('waiting',[])];
        }
        return route.fulfill({json:{studies:records,collector,expected}});
      }
      default: unexpected.push(url.href); return route.abort();
    }
  });
  await page.clock.install({time:new Date('2026-12-23T16:00:00Z')});
  await page.goto(base + '/#optimizer');
  await starts('optimizer-fresh-status','No optimizer study registered');
  const cards = await page.locator('#optimizer-validation > section').evaluateAll(sections => sections.map(section => section.id));
  assert.deepEqual(cards, ['optimizer-fresh', 'optimizer-history']);
  await field('optimizer-open-history').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'optimizer-title');
  assert.equal(new URL(page.url()).hash, '#optimizer');
  await hidden('optimizer-fresh-summary');
  await hidden('optimizer-fresh-prices');
  await hidden('optimizer-fresh-progress');
  page.once('dialog', dialog => dialog.dismiss());
  await field('optimizer-fresh-register').click();
  assert.equal(registerCount,0);

  page.once('dialog', dialog => dialog.accept());
  await field('optimizer-fresh-register').click();
  await starts('optimizer-fresh-status','Waiting for first close');
  await starts('optimizer-fresh-count','0 of 21 closes observed');
  await starts('optimizer-fresh-context','Price changes show up from the second close.');
  await starts('optimizer-fresh-collector','Background collection unverified');
  await hidden('optimizer-fresh-close-alert');
  await hidden('optimizer-fresh-independent');
  await hidden('optimizer-fresh-feed-setup');
  await hidden('optimizer-fresh-summary');
  assert.ok(await field('optimizer-fresh-register').isDisabled());
  await field('optimizer-fresh-plan').locator('summary').click();
  await starts('optimizer-fresh-registered','Registered Dec 23, 11:00 AM EST');

  collector = {status:'scheduled',session:'2026-12-23',checked_at:ts('2026-12-23T15:46:00Z'),next_session:'2026-12-24',next_eligible_at:ts('2026-12-24T19:00:00Z'),backup_provider:backupProvider,backup_window:backupWindow,
    independent:independent('not_configured')};
  await refresh();
  await starts('optimizer-fresh-collector','Collector heartbeat is overdue');
  await starts('optimizer-fresh-collector','Collection opens Dec 24, 2:00 PM EST.');
  await hidden('optimizer-fresh-close-alert');
  assert.ok(!(await field('optimizer-fresh-collector').textContent()).includes(backupProvider));
  assert.equal(await field('optimizer-fresh-collector').getAttribute('data-warning'),'true');
  await starts('optimizer-fresh-independent',`${independentLabel}. A provider API key is required.`);
  assert.equal(await field('optimizer-fresh-independent').getAttribute('data-warning'),'true');
  await field('optimizer-fresh-feed-setup').locator('summary').click();
  const setup = field('optimizer-fresh-feed-setup');
  assert.equal(await setup.getByRole('link',{name:'Alpaca Paper Trading dashboard'}).getAttribute('href'),
    'https://app.alpaca.markets/paper/dashboard/overview');
  assert.equal(await field('optimizer-fresh-feed-secret').getAttribute('type'),'password');
  const connect = async () => {
    await setup.getByLabel('API key ID').fill(fixtureCredentials.key_id);
    await setup.getByLabel('API secret key').fill(fixtureCredentials.secret);
    await setup.getByRole('button',{name:'Connect Alpaca'}).click();
    assert.equal(await field('optimizer-fresh-feed-key').inputValue(),'');
    assert.equal(await field('optimizer-fresh-feed-secret').inputValue(),'');
  };
  await connect();
  await starts('optimizer-fresh-feed-result','Axiom could not confirm the connection.');
  assert.equal(await field('optimizer-fresh-feed-result').getAttribute('data-error'),'true');
  await connect();
  await starts('optimizer-fresh-feed-result','Alpaca denied access to the requested market data.');
  assert.equal(await field('optimizer-fresh-feed-result').getAttribute('data-error'),'true');
  const checksBeforeConnection = checks;
  const refreshedReport = page.waitForResponse(response => new URL(response.url()).pathname === '/forward');
  await connect();
  await refreshedReport;
  await starts('optimizer-fresh-independent','Alpaca backup connected. All 10 tickers verified for the Dec 22, 2026 close.');
  await starts('optimizer-fresh-feed-label','Manage Alpaca backup');
  assert.ok(!(await setup.evaluate(element => element.open)));
  await hidden('optimizer-fresh-feed-result');
  assert.ok(checks > checksBeforeConnection);
  assert.equal(connectChecks,3);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),320);
  await page.reload();
  await starts('optimizer-fresh-independent','Alpaca backup connected. All 10 tickers verified for the Dec 22, 2026 close.');
  await hidden('optimizer-fresh-feed-result');
  assert.equal(await field('optimizer-fresh-feed-secret').inputValue(),'');

  collector = {status:'scheduled',session:'2026-12-23',checked_at:ts('2026-12-24T18:05:00Z'),next_session:'2026-12-24',independent:independent('unverified')};
  await refresh();
  await starts('optimizer-fresh-collector','Dec 24, 1:05 PM EST');
  assert.equal(await field('optimizer-fresh-collector').getAttribute('data-warning'),'false');
  await starts('optimizer-fresh-independent','Waiting for a live check of all 10 tickers.');
  assert.equal(await field('optimizer-fresh-independent').getAttribute('data-warning'),'false');
  expected = '2026-12-24';
  await page.clock.fastForward(30001);
  await starts('optimizer-fresh-collector','has yet to check');
  assert.equal(await field('optimizer-fresh-collector').getAttribute('data-warning'),'true');

  collector = {status:'retry',checked_at:ts('2026-12-24T18:15:00Z'),next_session:'2026-12-24',
    session:'2026-12-24',retry_at:ts('2026-12-24T18:18:00Z'),missing:['AMAT'],detail:'Waiting for validated closing prices.',
    provider:backupProvider,fallback:true,backup_provider:backupProvider,backup_window:backupWindow,
    independent:independent('unavailable',ts('2026-12-24T18:15:00Z'))};
  await page.clock.fastForward(30001);
  await starts('optimizer-fresh-collector','Missing: AMAT');
  await starts('optimizer-fresh-collector','1:18 PM EST');
  await starts('optimizer-fresh-collector',`Backup feed ${backupProvider}`);
  await starts('optimizer-fresh-collector',backupWindow);
  await starts('optimizer-fresh-independent','The latest live check failed. Checked Dec 24, 1:15 PM EST.');
  assert.equal(await field('optimizer-fresh-independent').getAttribute('data-warning'),'true');
  await hidden('optimizer-fresh-close-alert');
  await hidden('optimizer-fresh-summary');

  const alert = field('optimizer-fresh-close-alert');
  const firstGate = ts('2026-12-24T19:00:00Z');
  const firstDeadline = ts('2026-12-28T22:00:00Z');
  collector = {...collector,checked_at:ts('2026-12-24T19:16:00Z'),retry_at:ts('2026-12-24T19:18:00Z'),
    close_alert:{state:'delayed',session:'2026-12-24',eligible_at:firstGate,deadline_at:firstDeadline}};
  await page.clock.setSystemTime(new Date('2026-12-24T19:16:00Z'));
  await page.clock.fastForward(30001);
  await starts('optimizer-fresh-close-title','Close delayed · Dec 24, 2026');
  assert.ok(await alert.isVisible());
  assert.equal(await alert.getAttribute('role'),'alert');
  await starts('optimizer-fresh-close-detail','Keep the Mac awake and online');
  await starts('optimizer-fresh-close-detail','Collection window ends Dec 28, 5:00 PM EST.');
  collector = {...collector,close_alert:{...collector.close_alert,retry_at:collector.retry_at,missing:['AMAT']}};
  await refresh();
  await starts('optimizer-fresh-close-detail','Missing prices for AMAT.');
  await starts('optimizer-fresh-close-detail','Next retry eligible Dec 24, 2:18 PM EST.');
  await starts('optimizer-fresh-count','0 of 21 closes observed');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),320);

  records = [study('observing',[first])];
  collector = {status:'observed',checked_at:first.observed_at,next_session:'2026-12-28'};
  await page.clock.fastForward(30001);
  await starts('optimizer-fresh-count','1 of 21 closes observed');
  await hidden('optimizer-fresh-close-alert');
  await starts('optimizer-fresh-context','initial net returns reflect entry fees');
  await starts('optimizer-fresh-close-heading','Entry close');
  await starts('optimizer-fresh-latest','10 of 10 prices saved');
  await starts('optimizer-fresh-entry-cash','started with $100,000.00, paid $49.98 in entry fees, and invested $99,950.02');
  await hidden('optimizer-fresh-drivers');
  await field('optimizer-fresh-verify').click();
  await starts('optimizer-fresh-audit','Ultimate verifier checked 1 saved close');
  await field('optimizer-fresh-show-prices').click();
  await starts('optimizer-fresh-receipt-summary','10 of 10 closing prices saved');
  assert.equal(await field('optimizer-fresh-prices').locator('summary').evaluate(el => el === document.activeElement),true);
  await field('optimizer-fresh-prices').locator('summary').click();

  await starts('optimizer-fresh-latest','2:22 PM EST');
  await starts('optimizer-fresh-latest',primarySource);
  await starts('optimizer-fresh-summary','-0.05%');
  await starts('optimizer-fresh-summary','0.00 pp');
  await starts('optimizer-fresh-summary','$99,950.02');
  assert.equal(await field('optimizer-fresh-sessions').locator('.recorded').count(),1);
  assert.equal(await field('optimizer-fresh-chart').locator('circle').count(),2);
  await hidden('optimizer-fresh-independent');

  records = [study('observing',[first,second])];
  collector = {status:'observed',checked_at:second.observed_at,next_session:'2026-12-29',provider:backupProvider,fallback:true};
  await refresh();
  await starts('optimizer-fresh-summary','+1.10 pp');
  await starts('optimizer-fresh-summary','+$1,100.00');
  await starts('optimizer-fresh-context','1 post-entry daily return interval');
  await hidden('optimizer-fresh-audit');
  await field('optimizer-fresh-drivers').locator('summary').click();
  await starts('optimizer-fresh-drivers-note','Total gap from price moves: +$1,100.00');
  assert.equal(await field('optimizer-fresh-driver-rows').locator('tr').count(),10);
  auditMismatch = true;
  await field('optimizer-fresh-verify').click();
  await starts('optimizer-fresh-audit','The saved report changed');
  auditMismatch = false;
  await starts('optimizer-fresh-latest',backupSource);
  await starts('optimizer-fresh-latest','Reference session Dec 29, 2026');
  await field('optimizer-fresh-history').locator('summary').click();
  assert.equal(await field('optimizer-fresh-observations').locator('tr').count(),2);
  await starts('optimizer-fresh-observations','$101,500.00');
  const recordedSources = await field('optimizer-fresh-observations').locator('tr td:last-child').allTextContents();
  assert.deepEqual(recordedSources,[primarySource,backupSource + ' · Reference session Dec 29, 2026']);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),320);
  const active = await exportReport();
  assert.deepEqual(active,study('observing',[first,second]));

  records = [study('observing',[first,second,third])];
  collector = {status:'observed',checked_at:third.observed_at,next_session:'2026-12-30',provider:independentProvider,fallback:true,
    independent:independent('ready',third.observed_at)};
  await page.clock.fastForward(30001);
  await starts('optimizer-fresh-count','3 of 21 closes observed');
  await starts('optimizer-fresh-independent','Alpaca backup connected. All 10 tickers verified. Checked Dec 30, 10:12 AM EST.');
  assert.equal(await field('optimizer-fresh-independent').getAttribute('data-warning'),'false');
  await starts('optimizer-fresh-latest',independentLabel);
  await starts('optimizer-fresh-summary','+1.30 pp');
  await starts('optimizer-fresh-summary','+$1,300.00');
  await starts('optimizer-fresh-observations','$100,700.00');
  assert.equal(await field('optimizer-fresh-observations').locator('tr').count(),3);
  await field('optimizer-fresh-prices').locator('summary').click();
  await starts('optimizer-fresh-receipt-summary','10 of 10 closing prices saved');
  await starts('optimizer-fresh-receipt-summary',independentLabel);
  await starts('optimizer-fresh-receipt-lock','fixture-latest');
  await starts('optimizer-fresh-receipt-rows','4:00:01 PM EST');
  assert.equal(await field('optimizer-fresh-receipt-rows').locator('tr').count(),10);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),320);
  await field('optimizer-fresh-receipt-date').selectOption(second.day);
  await starts('optimizer-fresh-receipt-summary','Reference session Dec 29, 2026');
  assert.ok(await field('optimizer-fresh-receipt-region').isVisible());
  assert.ok(await field('optimizer-fresh-drivers').isVisible());
  const independentExport = await exportReport();
  assert.equal(independentExport.hash,active.hash);
  assert.deepEqual(independentExport.config,active.config);
  assert.deepEqual(independentExport.marks,[first,second,third]);
  assert.deepEqual(Object.keys(independentExport.marks[2].prices),Object.keys(config.allocation));

  shouldFail = true;
  await refresh();
  await starts('optimizer-fresh-sync','Report check failed');
  await starts('optimizer-fresh-summary','+1.30 pp');
  shouldFail = false;

  records = [{...study('incomplete',[first,second,third]),reason:'A scheduled observation was missed: 2026-12-30.'},prior];
  collector = {status:'incomplete',checked_at:ts('2026-12-31T22:01:00Z'),
    close_alert:{state:'missed',session:'2026-12-30',eligible_at:ts('2026-12-30T22:00:00Z'),deadline_at:ts('2026-12-31T22:00:00Z')}};
  await refresh();
  await starts('optimizer-fresh-close-title','Close missed · Dec 30, 2026');
  assert.ok(await alert.isVisible());
  assert.equal(await alert.getAttribute('data-state'),'missed');
  await starts('optimizer-fresh-close-detail','The collection window expired. Use Export study');
  await starts('optimizer-fresh-count','3 of 21 closes observed');
  await starts('optimizer-fresh-summary','+1.30 pp');
  assert.deepEqual((await exportReport()).marks,independentExport.marks);
  await field('optimizer-fresh-selection').selectOption(prior.hash);
  await hidden('optimizer-fresh-close-alert');
  await field('optimizer-fresh-selection').selectOption(records[0].hash);
  assert.ok(await alert.isVisible());

  const closes = [first,second,third,...Array.from({length:18},(_,index) => {
    const mark = new Date(Date.UTC(2026,11,30+index,21,22));
    return {day:mark.toISOString().slice(0,10), observed_at:mark.getTime()/1000, basket:102100+100*index, benchmark:100750+50*index};
  })];
  records = [study('complete',closes),prior];
  collector = {status:'complete',checked_at:closes.at(-1).observed_at};
  await refresh();
  await starts('optimizer-fresh-count','21 of 21 closes observed');
  await starts('optimizer-fresh-context','Annualized volatility across 20 daily changes');
  await hidden('optimizer-fresh-close-alert');
  await hidden('optimizer-fresh-independent');
  await hidden('optimizer-fresh-feed-setup');
  assert.ok(await field('optimizer-fresh-register').isEnabled());
  await field('optimizer-fresh-selection').selectOption(prior.hash);
  await starts('optimizer-fresh-status','A scheduled observation was missed');
  await starts('optimizer-fresh-cutoff','Nov 27, 2026');
  await starts('optimizer-fresh-latest','Source not recorded');
  await page.clock.fastForward(30001);
  assert.equal(await field('optimizer-fresh-selection').inputValue(),prior.hash);
  assert.equal((await exportReport()).hash,prior.hash);

  const bounds = await field('optimizer-fresh').boundingBox();
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 321);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),320);
  if (screenshotDir) await field('optimizer-fresh').screenshot({path:resolve(screenshotDir,'forward-archived-320.png')});
  await page.setViewportSize({width:390,height:844});
  const reportWidth = await field('optimizer-fresh').evaluate(element => element.scrollWidth);
  assert.ok(reportWidth < 390);
  if (screenshotDir) {
    await field('optimizer-fresh-selection').selectOption(records[0].hash);
    await field('optimizer-fresh-history').locator('summary').click();
    await field('optimizer-fresh').screenshot({path:resolve(screenshotDir,'forward-complete-390.png')});
  }
  await page.locator('#workspace-nav').getByRole('button',{name:'Attribution',exact:true}).click();
  const countBefore = checks;
  await page.clock.fastForward(30001);
  assert.equal(checks,countBefore);
  records = [];
  await page.locator('#workspace-nav').getByRole('button',{name:'Validation',exact:true}).click();
  await starts('optimizer-fresh-status','No optimizer study registered');
  await hidden('optimizer-fresh-summary');
  await hidden('optimizer-fresh-history');
  assert.deepEqual(errors,[]);
  assert.deepEqual(unexpected,[]);
  assert.equal(registerCount,1);
  await page.close();
}

async function main() {
  const browser = await chromium.launch({executablePath:process.env.TEST_BROWSER, args:['--no-sandbox']});
  try {
    await checkReport(browser,await fs.readFile(documentPath,'utf8'));
    const page = await browser.newPage({offline:true,viewport:{width:390,height:840}});
    const posts = [];
    page.on('request',req => {if(req.method()==='POST')posts.push(req.url());});
    await page.goto(pathToFileURL(documentPath).href + '#optimizer');
    assert.ok(await page.locator('#optimizer-fresh').isHidden());
    await page.locator('#optimizer-history #optimizer-run').click();
    await page.locator('#optimizer-history #optimizer-results').waitFor({state:'visible'});
    assert.match(await page.locator('#optimizer-verdict').textContent(),/Lower realized volatility/);
    assert.deepEqual(await page.locator('#optimizer-comparison th').allTextContents(),['Minimum variance','Equal weight']);
    assert.deepEqual(await page.locator('#optimizer-weights th').allTextContents(),Object.keys(config.allocation));
    await page.locator('#optimizer-chart-view').selectOption('risk');
    assert.match(await page.locator('#optimizer-chart-note').textContent(),/overlapping windows/);
    const slider = page.locator('#optimizer-risk-session');
    const before = await slider.getAttribute('aria-valuetext');
    await slider.press('Home');
    const after = await slider.getAttribute('aria-valuetext');
    assert.notEqual(before,after);
    assert.match(after,/Minimum variance .*%.*Equal weight .*%/);
    assert.equal(await page.locator('#optimizer-chart circle').count(),2);
    const headers = page.locator('#optimizer-validation table th:first-child');
    for (const width of [390,1120,1440]) {
      await page.setViewportSize({width,height:840});
      assert.ok(await headers.evaluateAll(elements => elements.every(element => getComputedStyle(element).position === 'static')));
      const gap = await page.evaluate(() => {
        const nav = document.getElementById('workspace-nav');
        return getComputedStyle(nav).position === 'fixed'
          ? document.getElementById('optimizer-validation').getBoundingClientRect().left - nav.getBoundingClientRect().right : null;
      });
      if (gap !== null) assert.ok(gap >= 0 && gap < 90, `Unexpected sidebar gap at ${width}px: ${gap}px`);
    }
    assert.ok(await page.locator('#optimizer-fresh-controls').isHidden());
    assert.ok(await page.locator('#optimizer-fresh-close-alert').isHidden());
    assert.ok(await page.locator('#optimizer-fresh-independent').isHidden());
    assert.ok(await page.locator('#optimizer-fresh-feed-setup').isHidden());
    assert.deepEqual(posts,[]);
    await page.close();
    console.log('PASS forward report: registration, polling and retries, delayed and missed-close alerts, recovery, independent feed readiness and receipts, locked study and equal-weight updates, archive export, responsive layout and offline history.');
  } finally {
    await browser.close();
  }
}
main().catch(error => {console.error(error);process.exitCode=1;});
