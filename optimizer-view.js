function optimizerWeightReason(asset, cap) {
  if (asset.constraint === 'maximum') {
    return asset.marginalDirection === 'below'
      ? `At the ${pc(cap)} cap. More weight would lower modeled risk.`
      : `At the ${pc(cap)} cap.`;
  }
  if (asset.constraint === 'minimum') {
    return asset.marginalDirection === 'above'
      ? 'No allocation. Adding weight would raise modeled risk.'
      : 'No allocation at the constrained optimum.';
  }
  return 'A small weight change has the same risk effect as for other uncapped positions.';
}

;(() => {
  const panel = $('optimizer-validation');
  const run = $('optimizer-run');
  const status = $('optimizer-status');
  const results = $('optimizer-results');
  const chart = $('optimizer-chart');
  const chartView = $('optimizer-chart-view');
  const riskSession = $('optimizer-risk-session');
  const month = $('optimizer-month');
  const tickers = source55.names.slice(0, 10);
  const local = location.protocol === 'http:' && location.hostname === '127.0.0.1';
  const number = new Intl.NumberFormat('en-US', {maximumFractionDigits: 1});
  const dollars = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', maximumFractionDigits: 0});
  const date = new Intl.DateTimeFormat('en-US', {year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
  const shortDate = new Intl.DateTimeFormat('en-US', {month:'short',day:'numeric',timeZone:'UTC'});
  const day = iso => date.format(new Date(iso + 'T00:00:00Z'));
  const moneyText = n => dollars.format(n);
  const pct = n => n === null ? '—' : pc(Math.abs(n) < 1e-9 ? 0 : n);
  function fillRows(id, data) {
    $(id).replaceChildren(...data.map(([label, ...cells]) => {
      const row = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = label;
      row.append(heading);
      for (const value of cells) row.insertCell().textContent = value;
      return row;
    }));
  }
  let historyResult;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const allocationPlot = $('optimizer-allocation-plot');
  const allocationBars = $('optimizer-allocation-bars');
  const replayAllocation = $('optimizer-replay-allocation');
  const anime = globalThis.anime;
  const equalTarget = 1 / tickers.length;
  let allocationAnimation;
  let allocationWeights;
  const allocationRows = tickers.map(ticker => {
    const row = document.createElement('div');
    const label = document.createElement('span');
    const track = document.createElement('span');
    const bar = document.createElement('span');
    const value = document.createElement('strong');
    label.textContent = ticker;
    track.className = 'optimizer-allocation-track';
    bar.className = 'optimizer-allocation-bar';
    track.append(bar);
    row.append(label, track, value);
    allocationBars.append(row);
    return {bar, value};
  });

  function stopAllocationMotion() {
    allocationAnimation?.revert();
    allocationAnimation = undefined;
  }

  function paintAllocation(decision, cap) {
    stopAllocationMotion();
    allocationWeights = decision.weights.map(weight => weight / cap);
    allocationPlot.style.setProperty('--equal-reference', (equalTarget / cap) * 100 + '%');
    $('optimizer-allocation-reference').textContent = pct(equalTarget);
    $('optimizer-allocation-note').textContent = `Target weights for ${day(decision.fill)}. Each stock can hold up to ${pct(cap)} of the portfolio.`;
    const ticks = [...new Set([0, equalTarget, 2 * equalTarget, 3 * equalTarget, cap].filter(weight => weight <= cap))];
    $('optimizer-allocation-ticks').replaceChildren(...ticks.map(weight => {
      const tick = document.createElement('span');
      tick.textContent = number.format(100 * weight) + '%';
      tick.style.setProperty('--tick', (weight / cap) * 100 + '%');
      return tick;
    }));
    for (const [index, {bar, value}] of allocationRows.entries()) {
      bar.style.setProperty('--allocation-target', allocationWeights[index]);
      bar.classList.toggle('at-cap', Math.abs(decision.weights[index] - cap) < 1e-8);
      value.textContent = pct(decision.weights[index]);
    }
  }

  function playAllocation() {
    if (!allocationWeights || !anime?.animate || reduceMotion.matches) return;
    stopAllocationMotion();
    const equalFraction = equalTarget / historyResult.policy.cap;
    allocationAnimation = anime.animate(allocationRows.map(({bar}) => bar), {
      scaleX: (_, index) => [equalFraction, allocationWeights[index]],
      duration: 760,
      ease: 'outQuint',
      onComplete: stopAllocationMotion,
    });
  }

  function syncAllocationControl() {
    replayAllocation.hidden = !anime?.animate || reduceMotion.matches;
    if (replayAllocation.hidden) stopAllocationMotion();
  }

  $('optimizer-show-allocation').addEventListener('click', () => {
    const title = $('optimizer-allocation-title');
    title.focus({preventScroll:true});
    title.closest('section').scrollIntoView({block:'start'});
    playAllocation();
  });
  replayAllocation.addEventListener('click', playAllocation);
  reduceMotion.addEventListener('change', syncAllocationControl);
  syncAllocationControl();

  function showDecision() {
    const {policy, evaluation} = historyResult;
    const decision = evaluation.decisions[Number(month.value)];
    $('optimizer-signal-date').textContent = day(decision.signal);
    $('optimizer-signal-inputs').textContent = `${decision.observations} completed daily returns`;
    $('optimizer-decision-holdings').textContent = `${decision.weights.filter(weight => weight > 1e-9).length} of ${tickers.length} stocks`;
    $('optimizer-decision-cap').textContent = `Up to ${pct(policy.cap)} per stock`;
    $('optimizer-fill-date').textContent = day(decision.fill);
    $('optimizer-weight-summary').textContent = `Estimated annual volatility at the signal was ${pct(decision.estimatedVolatility)} for these weights and ${pct(decision.estimatedEqualVolatility)} for equal weight.`;
    paintAllocation(decision, policy.cap);
    fillRows('optimizer-weights', decision.assets.map((asset,i) => [
      tickers[i], pct(asset.weight), pct(asset.riskShare), optimizerWeightReason(asset, policy.cap),
    ]));
  }

  function drawComparison(svg, dates, series, format, selected) {
    if (!svg.clientWidth || !dates.length) return;
    const width = Math.max(206, Math.round(svg.clientWidth));
    const height = 210, left = 61, right = width - 10, bottom = 177, top = 13;
    const values = series.flat();
    const low = Math.min(...values), high = Math.max(...values);
    const pad = high > low ? (high - low) * .045 : Math.max(Math.abs(high) * .005, .0001);
    const min = Math.max(0, low - pad), range = high + pad - min;
    const x = index => dates.length === 1 ? (left + right) / 2 : left + index * (right - left) / (dates.length - 1);
    const y = value => bottom - (value - min) * (bottom - top) / range;
    const colors = ['#087965','#805120'];
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const grid = [0, 1, 2, 3].map(index => {
      const value = min + range * index / 3;
      const yy = y(value);
      return `<path d="M${left} ${yy}H${right}" class="optimizer-gridline"/><text x="${left - 6}" y="${yy + 4}" text-anchor="end">${format(value)}</text>`;
    });
    const paths = series.map((points,index) => {
      const coords = points.map((value,i) => `${x(i).toFixed(1)},${y(value).toFixed(1)}`).join(' ');
      return `<polyline fill="none" stroke="${colors[index]}" stroke-width="${index ? 1.8 : 2.4}" ${index ? 'stroke-dasharray="5 4"' : ''} points="${coords}"/>`;
    });
    const selection = Number.isInteger(selected) && selected >= 0 && selected < dates.length
      ? [`<path d="M${x(selected)} ${top}V${bottom}" class="optimizer-cursor"/>`, ...series.map((points,i) => `<circle cx="${x(selected)}" cy="${y(points[selected])}" r="${i ? 6 : 3.5}" fill="${i ? 'none' : colors[i]}" stroke="${colors[i]}" stroke-width="2" ${i ? 'stroke-dasharray="3 2"' : ''}/>`)]
      : [];
    const labelIndices = dates.length === 1 ? [0] : width < 360 || dates.length <= 5
      ? [0, dates.length - 1] : [0, Math.floor(dates.length / 2), dates.length - 1];
    const dateLabels = labelIndices.map((index,i) => {
      const anchor = dates.length === 1 ? 'middle' : i === 0 ? 'start' : index === dates.length - 1 ? 'end' : 'middle';
      const label = dates.length <= 21 ? shortDate.format(new Date(dates[index] + 'T00:00:00Z')) : dates[index].slice(0,7);
      return `<text x="${x(index)}" y="200" text-anchor="${anchor}">${label}</text>`;
    });
    svg.innerHTML = [...grid, ...paths, ...selection, ...dateLabels].join('');
  }

  function drawChart() {
    if (!historyResult || results.hidden || panel.getClientRects().length === 0) return;
    const {books, dates, rollingRisk} = historyResult.evaluation;
    if (chartView.value === 'risk') {
      const index = Number(riskSession.value);
      const window = rollingRisk.windows[index];
      if (!window) return;
      const reading = `${day(window.day)} · Minimum variance ${pct(window.optimizedVolatility)} · Equal weight ${pct(window.equalVolatility)}`;
      riskSession.setAttribute('aria-valuetext', reading);
      $('optimizer-risk-reading').textContent = reading;
      drawComparison(chart, rollingRisk.windows.map(window => window.day), [
        rollingRisk.windows.map(window => window.optimizedVolatility),
        rollingRisk.windows.map(window => window.equalVolatility)
      ], pct, index);
    } else {
      drawComparison(chart, dates, books.map(book => book.nav), value => `$${number.format(value / 1000)}k`);
    }
  }

  function paintChartView() {
    const {policy, evaluation} = historyResult;
    const [minimum, equal] = evaluation.books;
    const risk = chartView.value === 'risk';
    $('optimizer-risk-inspect').hidden = !risk;
    $('optimizer-chart-title').textContent = risk ? 'Annualized volatility over the previous 63 sessions' : 'Portfolio value after costs';
    $('optimizer-chart-note').textContent = risk
      ? `Minimum variance had lower realized volatility in ${evaluation.rollingRisk.lowerRiskWindows} of ${evaluation.rollingRisk.comparableWindows} overlapping windows. Each window uses after-fee daily returns.`
      : `Starting with ${moneyText(policy.seed)} each, minimum variance ended at ${moneyText(minimum.nav.at(-1))} and equal weight ended at ${moneyText(equal.nav.at(-1))}.`;
    drawChart();
  }

  function showHistory() {
    const {reference, evaluation} = historyResult;
    const [minimum, equal] = evaluation.books;
    const compare = (value, benchmark) => Math.abs(value - benchmark) < .00005
      ? 'similar' : value < benchmark ? 'lower' : 'higher';
    const risk = compare(minimum.stats.vol, equal.stats.vol);
    const returns = compare(minimum.stats.total, equal.stats.total);
    $('optimizer-verdict').textContent = `${risk[0].toUpperCase() + risk.slice(1)} realized volatility, with ${returns} net returns.`;
    $('optimizer-window').textContent = `${day(evaluation.decisions[0].fill)} to ${day(evaluation.dates.at(-1))} · ${evaluation.decisions.length} monthly allocations · same stocks and trading fee rate.`;
    fillRows('optimizer-comparison', evaluation.books.map(book => [book.label, pct(book.stats.total), pct(book.stats.vol), pct(Math.abs(book.stats.dd)), moneyText(book.cost)]));
    fillRows('optimizer-yearly', evaluation.years.map(({year,books}) => [year, pct(books[0].stats.total), pct(books[1].stats.total), pct(books[0].stats.vol), pct(books[1].stats.vol)]));
    $('optimizer-proof').textContent = `The same settings were also replayed from ${day(reference.decisions[0].fill)} to ${day(reference.dates.at(-1))}. Annualized volatility in that earlier reference was ${pct(reference.books[0].stats.vol)} versus ${pct(reference.books[1].stats.vol)}. Each allocation passed the weight and optimality checks. The evaluation re-estimates risk as new days become available, using only data up to each signal.`;
    month.replaceChildren(...evaluation.decisions.map(({fill}, index) => new Option(day(fill), String(index))));
    month.value = String(evaluation.decisions.length - 1);
    showDecision();
    results.hidden = false;
    riskSession.max = Math.max(0, evaluation.rollingRisk.windows.length - 1);
    riskSession.value = riskSession.max;
    paintChartView();
  }

  run.addEventListener('click', () => {
    if (run.getAttribute('aria-disabled') === 'true') return;
    status.textContent = 'Checking each monthly allocation and replaying what happened next…';
    run.setAttribute('aria-disabled', 'true');
    results.hidden = true;
    setTimeout(() => {
      try {
        historyResult = optimizerValidation55(fm);
        showHistory();
        status.textContent = 'Historical comparison complete.';
      } catch (error) {
        status.textContent = 'The optimizer test could not finish. ' + error.message;
      } finally {
        run.removeAttribute('aria-disabled');
      }
    }, 25);
  });
  month.addEventListener('change', () => {
    showDecision();
    playAllocation();
  });
  chartView.addEventListener('change', paintChartView);
  riskSession.addEventListener('input', drawChart);
  if (source55.data_fixture) {
    $('optimizer-notice').textContent = 'This replay uses synthetic prices on the original session dates. Each decision uses only prices available at its signal close.';
  }

  const freshStatus = $('optimizer-fresh-status');
  const freshSync = $('optimizer-fresh-sync');
  const freshCollector = $('optimizer-fresh-collector');
  const closeAlert = $('optimizer-fresh-close-alert');
  const closeAlertTitle = $('optimizer-fresh-close-title');
  const closeAlertDetail = $('optimizer-fresh-close-detail');
  const freshIndependent = $('optimizer-fresh-independent');
  const feedSetup = $('optimizer-fresh-feed-setup');
  const feedLabel = $('optimizer-fresh-feed-label');
  const feedForm = $('optimizer-fresh-feed-form');
  const feedResult = $('optimizer-fresh-feed-result');
  const connectFeed = $('optimizer-fresh-feed-connect');
  const register = $('optimizer-fresh-register');
  const read = $('optimizer-fresh-read');
  const exportStudy = $('optimizer-fresh-export');
  const selection = $('optimizer-fresh-selection');
  const receiptDate = $('optimizer-fresh-receipt-date');
  const receiptPanel = $('optimizer-fresh-prices');
  const auditButton = $('optimizer-fresh-verify');
  const auditStatus = $('optimizer-fresh-audit');
  const driverPanel = $('optimizer-fresh-drivers');
  const observedFigure = $('optimizer-fresh-figure');
  const observedChart = $('optimizer-fresh-chart');
  const marketTime = new Intl.DateTimeFormat('en-US', {
    timeZone:'America/New_York', month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short'
  });
  const auctionTime = new Intl.DateTimeFormat('en-US', {
    timeZone:'America/New_York', hour:'numeric', minute:'2-digit', second:'2-digit', timeZoneName:'short'
  });
  const closeTime = seconds => Number.isFinite(seconds) ? marketTime.format(new Date(seconds * 1000)) : '';
  const preciseMoney = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'});
  const closePrice = new Intl.NumberFormat('en-US', {minimumFractionDigits:2, maximumFractionDigits:6});
  const signedMoney = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', signDisplay:'exceptZero'});
  const signed = new Intl.NumberFormat('en-US', {signDisplay:'exceptZero', minimumFractionDigits:2, maximumFractionDigits:2});
  const gapText = (basket, benchmark, seed) => `${signed.format(100 * (basket - benchmark) / seed)} pp`;
  const independentSource = 'alpaca-sip-closing-auction';
  const feedName = source => source === independentSource ? 'Alpaca SIP closing auction' : source;
  function priceSource(observation) {
    const provider = typeof observation.source === 'string' && feedName(observation.source.trim());
    if (!provider) return 'Source not recorded';
    return observation.reference_session
      ? `${provider} · Reference session ${day(observation.reference_session)}` : provider;
  }
  const isActive = study => ['waiting','observing'].includes(study?.status);
  let studies = [];
  let collector;
  let expectedSession;
  let rendered;
  let pending = false;
  let queuedRegistration = false;
  let queuedRead = false;

  function selectedStudy() {
    return studies.find(study => study.hash === selection.value) ?? studies[0];
  }

  function drawForwardChart() {
    const marks = selectedStudy()?.marks ?? [];
    if (observedFigure.hidden || marks.length === 0) return;
    const index = marks.findIndex(mark => mark.day === receiptDate.value);
    drawComparison(observedChart, marks.map(mark => mark.day), [
      marks.map(mark => mark.basket), marks.map(mark => mark.benchmark)
    ], moneyText, index === -1 ? marks.length - 1 : index);
  }

  const pricedTickers = mark => tickers.filter(ticker => Number.isFinite(mark.prices?.[ticker]) && mark.prices[ticker] > 0);

  function showGapDrivers(saved, mark) {
    driverPanel.hidden = true;
    const entry = saved.marks[0];
    if (mark === entry || ![entry, mark].every(close => pricedTickers(close).length === tickers.length)) return;

    const rows = tickers.map(ticker => {
      const move = mark.prices[ticker] / entry.prices[ticker] - 1;
      const initialGap = entry.basket * saved.config.allocation[ticker] - entry.benchmark / tickers.length;
      return {ticker, move, contribution:move * initialGap};
    });
    const total = rows.reduce((sum, row) => sum + row.contribution, 0);
    const gap = (mark.basket - mark.benchmark) - (entry.basket - entry.benchmark);
    if (!Number.isFinite(total) || Math.abs(total - gap) > .005) return;

    rows.sort((a,b) => Math.abs(b.contribution) - Math.abs(a.contribution));
    fillRows('optimizer-fresh-driver-rows', rows.map(({ticker,move,contribution}) => [
      ticker, pct(move), signedMoney.format(contribution),
    ]));
    $('optimizer-fresh-drivers-note').textContent = `${day(entry.day)} to ${day(mark.day)}. Each contribution is the stock's price return times the difference in starting dollars invested. Total gap from price moves: ${signedMoney.format(total)}.`;
    driverPanel.hidden = false;
  }

  function showSavedPrices() {
    const saved = selectedStudy();
    const mark = saved?.marks.find(observation => observation.day === receiptDate.value);
    if (!mark) return;
    const priced = pricedTickers(mark);
    const recorded = closeTime(mark.observed_at);
    const auctions = mark.source === independentSource;
    $('optimizer-fresh-receipt-auction').hidden = !auctions;
    $('optimizer-fresh-receipt-summary').textContent = `${priced.length} of ${tickers.length} closing prices saved · ${priceSource(mark)}${recorded ? ` · Recorded ${recorded}` : ''}.`;
    $('optimizer-fresh-receipt-lock').textContent = `Locked study ID ${saved.hash}`;
    $('optimizer-fresh-receipt-region').hidden = priced.length === 0;
    fillRows('optimizer-fresh-receipt-rows', priced.map(ticker => {
      const row = [ticker, closePrice.format(mark.prices[ticker])];
      if (auctions) {
        const timestamp = Date.parse(mark.auction_times?.[ticker]);
        row.push(Number.isFinite(timestamp) ? auctionTime.format(timestamp) : 'Time unavailable');
      }
      return row;
    }));
    showGapDrivers(saved, mark);
    drawForwardChart();
  }

  function showProgress(marks, sessions) {
    const strip = $('optimizer-fresh-sessions');
    strip.style.setProperty('--session-count', sessions);
    strip.replaceChildren(...Array.from({length: sessions}, (_, index) => {
      const segment = document.createElement('span');
      if (index < marks.length) segment.className = 'recorded';
      return segment;
    }));
  }

  receiptDate.addEventListener('change', showSavedPrices);
  addEventListener('resize', () => {
    drawChart();
    drawForwardChart();
  });

  function describePlan(plan) {
    const registered = closeTime(Date.parse(plan.registered) / 1000);
    $('optimizer-fresh-registered').hidden = !registered;
    $('optimizer-fresh-registered').textContent = registered ? `Registered ${registered}.` : '';
    $('optimizer-fresh-cutoff').textContent = `Weight estimates use daily returns through ${day(plan.weight_date)}.`;
    $('optimizer-fresh-dated-spec').textContent = `${plan.training_sessions} daily returns ending ${day(plan.weight_date)} · ${pct(plan.cap)} maximum target weight.`;
    $('optimizer-fresh-weights').textContent = Object.entries(plan.allocation).map(([ticker,weight]) => `${ticker} ${pct(weight)}`).join(' · ');
  }
  describePlan(optimizerForwardPlan);

  function showIndependent(backup) {
    const connected = backup?.state === 'ready';
    const session = connected && backup.verified_session ? ` for the ${day(backup.verified_session)} close` : '';
    const status = {
      not_configured:'A provider API key is required.',
      unverified:'Configured. Waiting for a live check of all 10 tickers.',
      ready:`All 10 tickers verified${session}.`,
      unavailable:'The latest live check failed.'
    }[backup?.state];
    freshIndependent.hidden = !status || !backup?.provider;
    feedSetup.hidden = freshIndependent.hidden || backup.provider !== independentSource;
    if (feedSetup.hidden && feedSetup.open) {
      feedSetup.open = false;
      feedForm.reset();
    }
    if (freshIndependent.hidden) return;
    feedLabel.textContent = connected ? 'Manage Alpaca backup' : 'Set up Alpaca backup';
    const checked = closeTime(backup.checked_at);
    freshIndependent.dataset.state = backup.state;
    freshIndependent.dataset.warning = String(['not_configured','unavailable'].includes(backup.state));
    const providerName = backup.provider === independentSource ? 'Alpaca' : feedName(backup.provider);
    const label = connected ? `${providerName} backup connected.` : `Independent backup · ${feedName(backup.provider)}.`;
    const text = `${label} ${status}${checked ? ` Checked ${checked}.` : ''}`;
    if (freshIndependent.textContent !== text) freshIndependent.textContent = text;
  }

  function showCloseAlert(alert) {
    closeAlert.hidden = !['delayed','missed'].includes(alert?.state);
    if (closeAlert.hidden) return;

    const missed = alert.state === 'missed';
    const title = `Close ${alert.state} · ${day(alert.session)}`;
    const missing = alert.missing?.length ? ` Missing prices for ${alert.missing.join(', ')}.` : '';
    const retry = closeTime(alert.retry_at);
    const deadline = closeTime(alert.deadline_at);
    const detail = missed
      ? 'The collection window expired. Use Export study to save its record.'
      : 'Axiom is waiting for a complete set of 10 prices.' + missing
        + (retry ? ` Next retry eligible ${retry}.` : ' Keep the Mac awake and online for collection.')
        + (deadline ? ` Collection window ends ${deadline}.` : '');
    closeAlert.dataset.state = alert.state;
    // Keep a repeat poll from announcing identical alert text again.
    if (closeAlertTitle.textContent !== title) closeAlertTitle.textContent = title;
    if (closeAlertDetail.textContent !== detail) closeAlertDetail.textContent = detail;
  }

  function showCollector(saved) {
    freshCollector.hidden = !isActive(saved) || saved !== studies[0];
    const current = collector ?? saved?.collector;
    showCloseAlert(saved === studies[0] ? current?.close_alert : null);
    showIndependent(freshCollector.hidden ? null : current?.independent);
    if (freshCollector.hidden) return;
    const heartbeat = current?.heartbeat_at ?? current?.checked_at;
    if (!heartbeat) {
      freshCollector.dataset.warning = 'true';
      freshCollector.textContent = 'Background collection unverified. No collector check has been recorded for this study.';
      return;
    }
    const descriptions = {scheduled:'Waiting for the next close', fetching:'Checking prices', retry:'Collection will retry', observed:'Close recorded', complete:'Collection complete', incomplete:'Collection stopped', idle:'Collector idle'};
    const checked = closeTime(heartbeat);
    const eligibleAt = closeTime(current.next_eligible_at);
    const next = eligibleAt ? ` Collection opens ${eligibleAt}.`
      : current.next_session ? ` Next scheduled close ${day(current.next_session)}.` : '';
    const detail = current.detail || descriptions[current.status] || 'Collector check';
    const retry = current.status === 'retry' && current.retry_at
      ? ` Eligible to retry ${closeTime(current.retry_at)}.` : '';
    const missing = current.missing?.length ? ` Missing: ${current.missing.join(', ')}.` : '';
    const feed = current.provider ? ` ${current.fallback ? 'Backup' : 'Primary'} feed ${feedName(current.provider)}.` : '';
    const backupWindow = current.status === 'retry' && current.backup_window
      ? ` ${current.backup_provider}. ${current.backup_window}` : '';
    const missedCheck = /^\d{4}-\d{2}-\d{2}$/.test(expectedSession) && current.next_session &&
      current.next_session <= expectedSession && current.session < current.next_session;
    const stale = Date.now() / 1000 - heartbeat > 12 * 60;
    const followUp = missedCheck ? ' The next close is eligible and the collector has yet to check it.' : '';
    const warning = stale ? ' Collector heartbeat is overdue. Check the Mac and launcher service.' : '';
    freshCollector.dataset.warning = String(stale || Boolean(missedCheck) || ['retry','incomplete','idle'].includes(current.status));
    freshCollector.textContent = current.status === 'scheduled'
      ? `Collector checked ${checked}.${warning}${next}${followUp}`
      : `Collector checked ${checked}.${warning} ${detail}${feed}${next}${retry}${missing}${backupWindow}${followUp}`;
  }

  function showStudy() {
    const saved = selectedStudy();
    exportStudy.disabled = !saved;
    register.disabled = isActive(studies[0]);
    showCollector(saved);
    const last = saved?.marks.at(-1);
    const key = saved ? [saved.hash,saved.status,saved.reason,saved.marks.length,last?.observed_at,last?.source].join('|') : '';
    if (key === rendered) return;
    rendered = key;
    describePlan(saved?.config ?? optimizerForwardPlan);
    const marks = saved?.marks ?? [];
    const mark = marks.at(-1);
    $('optimizer-fresh-progress').hidden = !saved;
    $('optimizer-fresh-history').hidden = !mark;
    receiptPanel.hidden = !mark;
    driverPanel.hidden = true;
    auditStatus.hidden = true;
    observedFigure.hidden = !mark;
    $('optimizer-fresh-summary').hidden = !mark;
    $('optimizer-fresh-summary').replaceChildren();
    $('optimizer-fresh-evidence').hidden = !mark;
    $('optimizer-fresh-entry-cash').hidden = !mark;
    $('optimizer-fresh-context').hidden = !saved;
    fillRows('optimizer-fresh-observations', []);
    if (!saved) {
      freshStatus.textContent = 'No optimizer study registered.';
      receiptDate.replaceChildren();
      return;
    }
    const {config, reason} = saved;
    const count = `${marks.length} of ${config.sessions} closes observed`;
    $('optimizer-fresh-count').textContent = count;
    $('optimizer-fresh-progress-bar').max = config.sessions;
    $('optimizer-fresh-progress-bar').value = marks.length;
    showProgress(marks, config.sessions);
    const studyStatus = {waiting:'Waiting for first close',observing:'Collecting closes',complete:'Study complete',incomplete:'Study stopped'};
    freshStatus.textContent = `${studyStatus[saved.status] ?? saved.status} · Entry ${day(config.start)}.${reason ? ' ' + reason : ''}`;
    $('optimizer-fresh-context').textContent = 'The first close sets both starting balances. Price changes show up from the second close.';
    if (!mark) {
      receiptDate.replaceChildren();
      return;
    }
    const recorded = closeTime(mark.observed_at);
    $('optimizer-fresh-close-heading').textContent = `${marks.length === 1 ? 'Entry' : 'Latest'} close · ${day(mark.day)}`;
    $('optimizer-fresh-latest').textContent = `${pricedTickers(mark).length} of ${tickers.length} prices saved · ${priceSource(mark)}${recorded ? ` · Recorded ${recorded}` : ''}.`;
    const entry = marks[0];
    const entryCash = $('optimizer-fresh-entry-cash');
    entryCash.hidden = ![entry.basket,entry.benchmark,config.seed].every(Number.isFinite)
      || Math.abs(entry.basket - entry.benchmark) > .005;
    if (!entryCash.hidden) {
      entryCash.textContent = `Each portfolio started with ${preciseMoney.format(config.seed)}, paid ${preciseMoney.format(config.seed - entry.basket)} in entry fees, and invested ${preciseMoney.format(entry.basket)}.`;
    }
    const keepDate = receiptDate.dataset.study === saved.hash && receiptDate.value !== receiptDate.options[receiptDate.options.length - 1]?.value
      ? receiptDate.value : '';
    receiptDate.dataset.study = saved.hash;
    receiptDate.replaceChildren(...marks.map(observation => new Option(day(observation.day), observation.day)));
    receiptDate.value = marks.some(observation => observation.day === keepDate) ? keepDate : mark.day;
    $('optimizer-fresh-chart-note').textContent = `Latest saved balances on ${day(mark.day)}. Minimum variance ${preciseMoney.format(mark.basket)}. Equal weight ${preciseMoney.format(mark.benchmark)}.`;
    showSavedPrices();
    fillRows('optimizer-fresh-observations', marks.map(observation => [day(observation.day), preciseMoney.format(observation.basket), preciseMoney.format(observation.benchmark), gapText(observation.basket,observation.benchmark,config.seed), priceSource(observation)]));
    const balanceDetail = value => marks.length === 1
      ? `Starting balance after entry fee · ${pct(value / config.seed - 1)} net return`
      : `${pct(value / config.seed - 1)} net return`;
    const figures = [
      ['Minimum variance',preciseMoney.format(mark.basket),balanceDetail(mark.basket)],
      ['Equal weight',preciseMoney.format(mark.benchmark),balanceDetail(mark.benchmark)],
      ['Return gap vs equal weight',gapText(mark.basket,mark.benchmark,config.seed),signedMoney.format(mark.basket-mark.benchmark)],
    ];
    for (const [label, value, dollars] of figures) {
      const item = document.createElement('div');
      const title = document.createElement('small');
      const change = document.createElement('strong');
      title.textContent = label;
      change.textContent = value;
      item.append(title, change);
      if (dollars) {
        const cashGap = document.createElement('small');
        cashGap.textContent = dollars;
        item.append(cashGap);
      }
      $('optimizer-fresh-summary').append(item);
    }
    $('optimizer-fresh-context').textContent = marks.length === 1
      ? 'The initial net returns reflect entry fees. The second close shows the first price changes.'
      : `Net returns use the original ${moneyText(config.seed)} in each paper portfolio. A positive return gap means minimum variance is ahead. ${marks.length - 1} post-entry daily return intervals observed.`;
    if (saved.status === 'complete') {
      const volatility = key => sd(marks.slice(1).map((mark,i) => mark[key] / marks[i][key] - 1))*Math.sqrt(252);
      $('optimizer-fresh-context').textContent += ` Annualized volatility across ${marks.length-1} daily changes was ${pct(volatility('basket'))} for minimum variance and ${pct(volatility('benchmark'))} for equal weight.`;
    }
  }

  function setStudies(records, selectLatest) {
    const previous = selectLatest ? '' : selection.value;
    const signature = records.map(record => record.hash).join('|');
    if (selection.dataset.signature !== signature) {
      selection.replaceChildren(...records.map((record,i) => new Option(
        `${day(record.config.start)}${i === 0 ? ' · Latest' : ''}`, record.hash
      )));
      selection.dataset.signature = signature;
    }
    if (previous && records.some(record => record.hash === previous)) selection.value = previous;
    else selection.selectedIndex = records.length ? 0 : -1;
    $('optimizer-fresh-archive').hidden = records.length < 2;
    studies = records;
    showStudy();
  }

  function serviceRequest(path, body, signal) {
    return fetch(path, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body), signal});
  }

  async function readStudy(op, quiet = false) {
    if (!local) return;
    if (pending) {
      if (op === 'register') queuedRegistration = true;
      else if (!quiet) queuedRead = true;
      return;
    }
    pending = true;
    if (!quiet) read.disabled = register.disabled = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(),10000);
    try {
      const response = await serviceRequest('/forward', {op, study:'optimizer'}, controller.signal);
      if (!response.ok) throw Error(`Local service error (${response.status}).`);
      const body = await response.json();
      if (body.error) throw Error(body.error);
      collector = body.collector;
      expectedSession = body.expected;
      setStudies(body.studies, op === 'register');
      freshSync.dataset.error = 'false';
      freshSync.textContent = `Report checked ${closeTime(Date.now()/1000)}.`;
      freshSync.hidden = false;
    } catch (error) {
      freshSync.dataset.error = 'true';
      freshSync.textContent = controller.signal.aborted ? 'Report check timed out. Use Refresh report to try again.' : `Report check failed. ${error.message}`;
      freshSync.hidden = false;
    } finally {
      clearTimeout(timeout);
      pending = false;
      read.disabled = false;
      register.disabled = isActive(studies[0]);
      if (queuedRegistration) {
        queuedRegistration = false;
        if (!register.disabled) {
          queuedRead = false;
          readStudy('register');
        }
      }
      if (queuedRead) {
        queuedRead = false;
        readStudy('read',true);
      }
    }
  }

  async function verifySavedCloses() {
    const saved = selectedStudy();
    if (!saved?.marks.length || auditButton.disabled) return;
    const count = saved.marks.length;
    const selectionIsCurrent = () => selectedStudy()?.hash === saved.hash
      && selectedStudy()?.status === saved.status && selectedStudy()?.marks.length === count;
    auditButton.disabled = true;
    auditStatus.hidden = false;
    auditStatus.dataset.error = 'false';
    auditStatus.textContent = 'Verifying the saved prices, lock, and balances…';
    try {
      const response = await serviceRequest('/forward', {op:'verify',study:'optimizer',study_hash:saved.hash}, AbortSignal.timeout(10000));
      if (!response.ok) throw Error(`Local service error (${response.status}).`);
      const verdict = await response.json();
      if (!selectionIsCurrent()) return;
      if (verdict.status === 'invalid') throw Error(verdict.error || 'The saved study failed verification.');
      if (verdict.study_hash !== saved.hash || verdict.study_status !== saved.status || verdict.verified_closes !== count) {
        throw Error('The saved report changed. Refresh it and verify again.');
      }
      if (!['verified','incomplete'].includes(verdict.status)) throw Error('No saved close could be verified.');
      const noun = count === 1 ? 'close' : 'closes';
      auditStatus.textContent = `Ultimate verifier checked ${count} saved ${noun} against this lock. All ten prices, feed provenance, and both balances passed.`
        + (verdict.status === 'incomplete' ? ' This study ended before all 21 closes.' : '');
    } catch (error) {
      if (!selectionIsCurrent()) return;
      auditStatus.dataset.error = 'true';
      auditStatus.textContent = `Verification failed. ${error.name === 'TimeoutError' ? 'The local service took too long.' : error.message}`;
    } finally {
      auditButton.disabled = false;
    }
  }

  async function connectIndependent(event) {
    event.preventDefault();
    if (feedSetup.hidden || connectFeed.disabled) return;
    const payload = {
      op:'connect',
      key_id:$('optimizer-fresh-feed-key').value.trim(),
      secret:$('optimizer-fresh-feed-secret').value.trim()
    };
    const restoreFocus = feedSetup.contains(document.activeElement);
    feedForm.reset();
    feedResult.hidden = false;
    feedResult.dataset.error = 'false';
    feedResult.textContent = 'Checking Alpaca market data…';
    connectFeed.disabled = true;
    try {
      const response = await serviceRequest('/optimizer-feed', payload, AbortSignal.timeout(75000));
      const body = await response.json();
      if (!response.ok || body.error || !body.independent) {
        feedResult.dataset.error = 'true';
        feedResult.textContent = body.error || 'Axiom could not connect Alpaca.';
        return;
      }
      collector = {...collector, independent:body.independent};
      feedSetup.open = false;
      feedResult.hidden = true;
      showStudy();
      if (restoreFocus && !feedSetup.hidden) feedLabel.focus();
      readStudy('read');
    } catch {
      feedResult.dataset.error = 'true';
      feedResult.textContent = 'Axiom could not confirm the connection. Refresh the report and try again if needed.';
    } finally {
      connectFeed.disabled = false;
    }
  }

  if (local) {
    const freshPanel = $('optimizer-fresh');
    panel.prepend(freshPanel);
    freshPanel.hidden = false;
    $('optimizer-open-history').addEventListener('click', () => $('optimizer-title').focus());
    freshStatus.textContent = 'Checking the saved forward study…';
    register.addEventListener('click', () => {
      if (confirm('Register fixed optimizer and equal-weight allocations for 21 future closes in the paper study?')) readStudy('register');
    });
    read.addEventListener('click', () => readStudy('read'));
    auditButton.addEventListener('click', verifySavedCloses);
    $('optimizer-fresh-show-prices').addEventListener('click', () => {
      receiptDate.value = selectedStudy().marks.at(-1).day;
      receiptPanel.open = true;
      showSavedPrices();
      receiptPanel.querySelector('summary').focus();
    });
    feedForm.addEventListener('submit', connectIndependent);
    selection.addEventListener('change', showStudy);
    exportStudy.addEventListener('click', () => {
      const saved = selectedStudy();
      if (!saved) return;
      const link = document.createElement('a');
      const url = URL.createObjectURL(new Blob([JSON.stringify(saved,null,2)], {type:'application/json'}));
      link.href = url;
      link.download = `Axiom-optimizer-study-${saved.config.start}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    });
    const refreshVisible = () => {
      if (!document.hidden && !$('validation12').hidden) readStudy('read',true);
    };
    setInterval(refreshVisible, 30000);
    document.addEventListener('visibilitychange', refreshVisible);
  }

  bar.addEventListener('click', event => {
    if (event.target.id !== 'validation-tab') return;
    drawChart();
    drawForwardChart();
    if (local) readStudy('read',true);
  });
  $('from-factor-optimizer').addEventListener('click', () => {
    $('validation-tab').click();
    $('optimizer-title').focus();
  });
})();
