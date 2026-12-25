"use strict";

const assert = require("node:assert/strict");
const {resolve} = require("node:path");
const {pathToFileURL} = require("node:url");
const {chromium} = require(process.env.AXIOM_PLAYWRIGHT_PATH || "playwright");
const file = process.argv[2] || "Axiom_125.html";
const expectBaseline = process.argv.includes("--baseline");
const usesSyntheticPrices = !expectBaseline && require("./snapshot.json").data_fixture === "synthetic-market-v1";

async function saveStressReport(page) {
  const started = page.waitForEvent("download");
  await page.locator("#stress-export").click();
  const download = await started;
  let text = "";
  for await (const chunk of await download.createReadStream()) text += chunk;
  return {filename: download.suggestedFilename(), report: JSON.parse(text)};
}

async function stressOutcomeChart(page, report) {
  const chart = page.locator("#stress-outcome-rows");
  const format = new Intl.NumberFormat("en-US", {
    style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1
  });
  const pc = value => format.format(value).replace("-", "−");
  const checkMetric = async metric => {
    for (const {id, label, [metric]: range} of report.series) {
      const row = chart.locator(`li[data-series="${id}"]`);
      assert.match(await row.locator(".stress-outcome-label").textContent(), new RegExp(label));
      assert.equal(await row.locator("strong").textContent(), pc(range.p50));
      assert.equal(await row.locator("svg").getAttribute("aria-label"),
        `Middle 90% from ${pc(range.p05)} to ${pc(range.p95)}. Middle 50% from ${pc(range.p25)} to ${pc(range.p75)}.`);
      const center = Number(await row.locator("circle").getAttribute("cx"));
      assert.ok(center >= 6 && center <= 314, "Median marker is outside its scale.");
    }
  };
  const returning = page.getByRole("radio", {name: "Ending return", exact: true});
  const drawdown = page.getByRole("radio", {name: "Largest decline", exact: true});
  const workers = await page.evaluate(() => window.stressWorkersStarted);
  assert.ok(await returning.isChecked());
  await checkMetric("terminalReturn");
  await returning.press("ArrowRight");
  assert.ok(await drawdown.isChecked());
  assert.equal(await page.evaluate(() => window.stressWorkersStarted), workers);
  await checkMetric("maxDrawdown");
  assert.equal(await page.locator("#stress-outcome-min").textContent(), "0.0%");
  const table = page.locator("#stress-table");
  assert.ok(await table.isHidden(), "Exact values should start collapsed.");
  await page.getByText("View exact results").click();
  assert.ok(await table.isVisible());
  assert.equal(await table.locator("tbody tr").count(), report.series.length);
  await page.getByText("View exact results").click();
  const original = page.viewportSize();
  await page.setViewportSize({width: 320, height: 760});
  assert.ok(await chart.evaluate(element => element.scrollWidth <= element.clientWidth),
    "Outcome chart overflowed the mobile view.");
  await page.setViewportSize(original);
  await drawdown.press("ArrowLeft");
  assert.ok(await returning.isChecked());
  console.log("PASS stress: keyboard metric switching, saved percentile agreement, exact values, and mobile layout.");
}

async function stressProvenance(browser, staticUrl) {
  const page = await browser.newPage({offline: staticUrl.startsWith("file:")});
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    window.stressWorkersStarted = 0;
    window.Worker = class HeldWorker {
      constructor(...args) {
        window.stressWorkersStarted++;
        this.native = new NativeWorker(...args);
      }
      set onmessage(callback) {
        this.native.onmessage = event => {
          window.releaseStressWorker = () => {
            window.releaseStressWorker = undefined;
            callback(event);
          };
        };
      }
      set onerror(callback) { this.native.onerror = callback; }
      terminate() { this.native.terminate(); }
      postMessage(data) { this.native.postMessage(data); }
    };
  });
  await page.goto(staticUrl);
  const release = async () => {
    await page.waitForFunction(() => !!window.releaseStressWorker);
    await page.evaluate(() => window.releaseStressWorker());
  };
  await page.waitForFunction(() => !!window.releaseStressWorker);
  if (!expectBaseline && staticUrl.startsWith("file:")) {
    assert.equal(await page.locator("#table8 tbody tr").count(), 0,
      "Opening Stress Test also populated the hidden Attribution report.");
  }
  await page.locator("#stress-window").evaluate(select => {
    select.value = "4";
    select.dispatchEvent(new Event("change", {bubbles: true}));
  });
  await release();
  const results = page.locator("#stress-results");
  const run = page.locator("#stress-run");
  if (!expectBaseline) {
    assert.ok(await results.isHidden(), "Change-only event allowed the held stale result through.");
    console.log("PASS stress: changing the period canceled the old worker.");

    await run.focus();
    await run.press("Enter");
    await page.waitForFunction(() => window.stressWorkersStarted === 2);
    await run.press("Enter");
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(() => window.stressWorkersStarted), 2, "Pending keyboard submit started another worker.");
    await release();
    await results.waitFor({state: "visible"});
    assert.equal(await page.evaluate(() => document.activeElement.id), "stress-run", "Run lost keyboard focus.");
    const {filename, report} = await saveStressReport(page);
    assert.equal(filename, "Axiom-Stress-2022-01-to-2022-12-h252-b20-n3000-seed125.json");
    assert.equal(report.observed.sessions, 250);
    assert.deepEqual(report.input.referenceWindow, ["2022-01", "2022-12"]);
    assert.match(report.input.period, /^Jan 2022 to Dec 2022$/);
    assert.equal(report.input.dataFixture, usesSyntheticPrices ? "synthetic-market-v1" : null);
    assert.equal(report.input.source, usesSyntheticPrices
      ? "Synthetic prices on bundled session dates" : "Bundled historical snapshot");
    assert.ok((await page.locator("#stress-sample").textContent()).endsWith(usesSyntheticPrices
      ? "synthetic daily returns" : "historical daily returns"));
    console.log("PASS stress: keyboard focus, duplicate submit, and captured 2022 metadata.");
    await stressOutcomeChart(page, report);

    await page.locator("#stress-horizon").selectOption("63");
    assert.ok(await results.isHidden(), "Native input/change left old results visible.");
    const attribution = page.getByRole("button", {name: /Attribution$/});
    await attribution.click();
    await page.locator("#window8").selectOption("4");
    await page.locator("#from-attribution-stress").click();
    await page.waitForFunction(() => window.stressWorkersStarted === 3);
    assert.equal(await page.evaluate(() => document.activeElement.id), "stress-title", "Attribution handoff failed to focus Stress Test.");
    await attribution.click();
    await page.locator("#from-attribution-stress").click();
    await release();
    assert.equal(await page.evaluate(() => window.stressWorkersStarted), 3, "Same-period Attribution CTA replaced matching in-flight work.");
    await results.waitFor({state: "visible"});
    const next = await saveStressReport(page);
    assert.equal(next.filename, "Axiom-Stress-2022-01-to-2022-12-h63-b20-n3000-seed125.json");
    assert.equal(next.report.settings.horizon, 63);
    console.log("PASS stress: same-period CTA reruns stale settings, reuses matching pending work and distinguishes results on export.");

    await page.locator("#stress-block").selectOption("40");
    await run.click();
    await page.waitForFunction(() => !!window.releaseStressWorker);
    await page.locator("#stress-window").evaluate(select => { select.value = "8"; });
    await release();
    assert.ok(await results.isHidden(), "Silent control change allowed a mismatched result through.");
    await page.locator("#stress-window").evaluate(select => { select.value = ""; });
    await run.focus();
    await run.press("Enter");
    assert.ok(await results.isHidden(), "Blank period was treated as the default.");
    assert.equal(await page.evaluate(() => window.stressWorkersStarted), 4, "Blank period launched simulation.");
    console.log("PASS stress: silent mutation and missing period cannot yield a stale or default report.");
  } else {
    const {report} = await saveStressReport(page);
    assert.equal(report.observed.sessions, 1483);
    assert.deepEqual(report.input.referenceWindow, ["2022-01", "2022-12"]);
    console.log("REPRO stress: 2021–2026 replay downloaded with 2022-only reference window.");
  }
  await page.close();
}

async function offlineWorkspaces(browser, fileUrl) {
  const page = await browser.newPage({offline: true, viewport: {width: 390, height: 844}});
  const requests = [], errors = [];
  page.on('request', request => { if (request.method() === 'POST') requests.push(request.url()); });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(fileUrl);
  assert.ok(await page.locator('#explore12').isVisible());
  assert.deepEqual(await page.locator('#workspace-primary button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label'))),
    ['Company explorer', 'Attribution', 'Stress Test', 'Validation']);
  const tickers = page.locator('#quick12 button');
  assert.equal(await tickers.count(), 10);
  for (const ticker of await tickers.allTextContents()) {
    await page.locator('#quick12').getByRole('button', {name: ticker, exact: true}).click();
    assert.match(await page.locator('#company12').textContent(), new RegExp('^' + ticker + ' ·'));
    assert.equal(await page.locator('#annual12 a[href^="https://www.sec.gov/"]').count(), 6);
  }
  assert.ok(await page.locator('#liveexplore12').isHidden());
  assert.ok(await page.locator('#askpanel12').isHidden());
  await page.getByRole('button', {name: 'Validation', exact: true}).click();
  assert.equal(new URL(page.url()).hash,'#optimizer');
  await page.reload();
  assert.ok(await page.locator('#validation12').isVisible());
  assert.ok(await page.locator('#register12').isHidden());
  await page.locator('#walk12').click();
  const selectedReturn = usesSyntheticPrices ? '133.12%' : '105.53%';
  await page.waitForFunction(expected => document.getElementById('walknote12').textContent.includes(expected), selectedReturn);
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  await page.close();
  console.log('PASS workspace: ten bundled issuers, filing links, and historical validation in standalone mode.');
}

async function offlineAttribution(browser, fileUrl) {
  const page = await browser.newPage({offline: true});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const attribution = page.getByRole('button', {name: 'Attribution', exact: true});
  const company = page.getByRole('button', {name: 'Company explorer', exact: true});
  const panel = page.locator('#s8');
  const studyWindow = page.locator('#window8');
  const strategy = page.locator('#which8');
  const month = page.locator('#period8');
  const rows = page.locator('#table8 tbody tr');
  try {
    await page.goto(fileUrl);
    assert.ok(await page.locator('#explore12').isVisible());
    assert.ok(await panel.isHidden());
    assert.equal(await rows.count(), 0, 'Attribution was rendered before being opened.');
    assert.equal(await month.locator('option').count(), 0, 'Attribution months were populated at startup.');

    await attribution.click();
    await rows.last().waitFor({state: 'visible'});
    assert.equal(new URL(page.url()).hash, '#attribution');
    assert.equal(await rows.count(), 7);
    assert.equal(await page.locator('#split8 tbody tr').count(), 7);
    assert.equal(await month.locator('option').count(), 71);
    assert.equal(await page.locator('#curve8 svg').count(), 1);
    const balances = await page.locator('#legend8').textContent();
    assert.ok(balances.includes(usesSyntheticPrices ? '$213,271' : '$247,903'));
    assert.ok(balances.includes(usesSyntheticPrices ? '$289,492' : '$343,154'));

    await studyWindow.selectOption('4');
    await strategy.selectOption('2');
    await month.selectOption('0');
    const report = await page.locator('#report8').textContent();
    assert.match(report, /Momentum/);
    await company.click();
    await attribution.click();
    assert.equal(await studyWindow.inputValue(), '4');
    assert.equal(await strategy.inputValue(), '2');
    assert.equal(await month.inputValue(), '0');
    assert.equal(await page.locator('#report8').textContent(), report);

    await page.reload();
    await rows.last().waitFor({state: 'visible'});
    assert.equal(new URL(page.url()).hash, '#attribution');
    assert.equal(await rows.count(), 7);
    assert.equal(await page.locator('#curve8 svg').count(), 1);
    assert.deepEqual(errors, []);
    console.log('PASS attribution: lazy first open, audited balances, preserved selections, and direct-link reload.');
  } finally {
    await page.close();
  }
}

async function offlineOptimizer(browser, fileUrl) {
  const page = await browser.newPage({offline: true, viewport: {width: 320, height: 760}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(fileUrl + '#optimizer');
  await page.locator('#optimizer-run').click();
  await page.locator('#optimizer-results').waitFor({state:'visible',timeout:5000});
  const comparison = await page.locator('#optimizer-comparison').textContent();
  const expected = usesSyntheticPrices
    ? ['56.56%', '97.32%', '11.00%', '14.63%']
    : ['119.09%', '355.94%', '33.05%', '39.67%'];
  for (const value of expected) assert.ok(comparison.includes(value));
  assert.equal(await page.locator('#optimizer-weights tr').count(), 10);
  assert.equal(await page.locator('#optimizer-yearly tr').count(), 4);
  assert.equal(await page.locator('#optimizer-month option').count(), 47);
  const weightsContainment = await page.locator('.optimizer-weights').evaluate(table =>
    table.getBoundingClientRect().right <= table.closest('#optimizer-validation').getBoundingClientRect().right);
  assert.ok(weightsContainment, 'Weight explanations overflowed the 320-pixel view.');
  const recentWeights = await page.locator('#optimizer-weights').textContent();
  await page.locator('#optimizer-month').selectOption('0');
  assert.equal(await page.locator('#optimizer-signal-date').innerText(),'Dec 30, 2022');
  assert.equal(await page.locator('#optimizer-fill-date').innerText(),'Jan 3, 2023');
  assert.equal(await page.locator('#optimizer-signal-inputs').innerText(),'126 completed daily returns');
  assert.notEqual(await page.locator('#optimizer-weights').textContent(), recentWeights);
  assert.ok(await page.locator('#optimizer-fresh-register').isHidden());
  await page.locator('#workspace-advanced-toggle').click();
  await page.getByRole('button',{name:'Factor lab',exact:true}).click();
  await page.locator('#strategy55').selectOption('4');
  assert.match(await page.locator('#rank55').textContent(), /Correlation with portfolio/);
  await page.locator('#from-factor-optimizer').click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'optimizer-title');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS optimizer: evaluation, date-specific weights, mobile layout, and Factor Lab handoff.');
}

async function validationImport(browser, staticUrl) {
  const page = await browser.newPage({offline: staticUrl.startsWith("file:")});
  await page.addInitScript(() => {
    const text = File.prototype.text;
    File.prototype.text = function() {
      if (!this.name.startsWith("older")) return text.call(this);
      return new Promise((resolve, reject) => {
        window.releaseValidationCSV = () => {
          window.releaseValidationCSV = undefined;
          if (this.name === "older-error.csv") {
            reject(Error("Read failed."));
            return;
          }
          return text.call(this).then(resolve);
        };
      });
    };
  });
  await page.goto(staticUrl);
  await page.getByRole("button", {name: /Validation$/}).click();
  const input = page.locator("#comparefile12");
  const type = "text/csv";
  await input.setInputFiles({
    name: "older.csv", mimeType: type,
    buffer: Buffer.from("date,ticker,adjusted_close\n2021-01-04,AMD,80"),
  });
  await page.waitForFunction(() => !!window.releaseValidationCSV);
  await input.setInputFiles({
    name: "newer.csv", mimeType: type,
    buffer: Buffer.from("date,ticker,adjusted_close\n2021-01-04,NVDA,80\n2021-01-05,NVDA,82"),
  });
  await page.waitForFunction(() => document.querySelector("#comparestatus12").textContent.startsWith("2 rows"));
  await page.evaluate(async () => {
    await window.releaseValidationCSV();
    await new Promise(requestAnimationFrame);
  });
  const status = await page.locator("#comparestatus12").innerText();
  if (expectBaseline) {
    assert.ok(status.startsWith("1 rows"));
    console.log("REPRO validation: slow older upload overwrote newer selection and results.");
  } else {
    assert.ok(status.startsWith("2 rows"));
    assert.match(await page.locator("#compareresults12").innerText(), /NVDA/);
    console.log("PASS validation: a slow older upload did not overwrite the current result.");

    await input.setInputFiles({
      name: "older-error.csv", mimeType: type,
      buffer: Buffer.from("date,ticker,adjusted_close\n2021-01-04,AMD,80"),
    });
    await page.waitForFunction(() => !!window.releaseValidationCSV);
    await input.setInputFiles([]);
    await page.evaluate(async () => {
      await window.releaseValidationCSV();
      await new Promise(requestAnimationFrame);
    });
    assert.equal(await page.locator("#comparestatus12").innerText(), "");
    assert.equal(await page.locator("#compareresults12").innerText(), "");
    console.log("PASS validation: a late read failure left the cleared upload empty.");
  }
  await page.close();
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.TEST_BROWSER,
    args: ["--no-sandbox"],
  });
  try {
    const localServer = /^http:\/\/127\.0\.0\.1:/.test(file);
    const url = localServer ? file : pathToFileURL(resolve(file)).href;
    await stressProvenance(browser, localServer ? url : url + '#stress');
    await validationImport(browser, url);
    if (!localServer && !expectBaseline) {
      await offlineWorkspaces(browser, url);
      await offlineAttribution(browser, url);
      await offlineOptimizer(browser, url);
    }
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
