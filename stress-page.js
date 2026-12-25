;(() => {
  "use strict";

  const engine = globalThis.AxiomStress;
  const pane = $("stress");
  const form = $("stress-form");
  const period = $("stress-window");
  const status = $("stress-status");
  const results = $("stress-results");
  const runButton = $("stress-run");
  const exportButton = $("stress-export");
  const outcomePicker = $("stress-outcome-picker");
  const header = document.querySelector("header small");
  const priorTabHandler = bar.onclick;
  const tab = document.createElement("button");
  const integer = new Intl.NumberFormat("en-US");
  const percent = new Intl.NumberFormat("en-US", {
    style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1
  });
  const month = new Intl.DateTimeFormat("en-US", {
    month: "short", year: "numeric", timeZone: "UTC"
  });
  const day = new Intl.DateTimeFormat("en-US", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC"
  });
  let opened = false;
  let activeRun;
  let worker;
  let activeReport;

  const whole = n => integer.format(n);
  const pc = n => percent.format(n).replace("-", "−");
  const pp = n => {
    if (Math.abs(n) < .0005) return "0 pp";
    return (n < 0 ? "−" : "+") + (Math.abs(n) * 100).toFixed(1) + " pp";
  };
  const monthName = date => month.format(new Date(date + "-01T00:00:00Z"));
  const dayName = date => day.format(new Date(date + "T00:00:00Z"));
  const span = (start, end) => dayName(start) + " to " + dayName(end);
  const selectedLabel = () => period.selectedOptions[0]?.text || "Choose a reference period";
  const heading = $("stress-title");
  const dataFixture = source55.data_fixture ?? null;
  const replayLabel = dataFixture ? "bundled synthetic price replay" : "bundled historical replay";

  tab.type = "button";
  tab.id = "stress-tab";
  tab.textContent = "Stress Test";
  tab.setAttribute("aria-controls", "stress");
  tab.setAttribute("aria-pressed", "false");
  bar.append(tab);

  researchPeriods8.forEach(([from, to], i) => {
    period.add(new Option(monthName(from) + " to " + monthName(to), String(i)));
  });

  const inputIds = {
    horizon: "stress-horizon", blockLength: "stress-block", paths: "stress-paths", seed: "stress-seed"
  };
  for (const [key, id] of Object.entries(inputIds)) $(id).value = String(engine.defaults[key]);
  const controlValues = () => [period.value, ...Object.values(inputIds).map(id => $(id).value)];
  let currentControls = JSON.stringify(controlValues());

  function setSample(text) {
    $("stress-sample").textContent = text;
  }

  function cancelRun() {
    activeRun = undefined;
    worker?.terminate();
    worker = undefined;
    runButton.removeAttribute("aria-disabled");
    form.removeAttribute("aria-busy");
  }

  function clearResults(message) {
    cancelRun();
    activeReport = undefined;
    results.hidden = true;
    setSample(selectedLabel() + " · " + replayLabel);
    status.textContent = message;
    delete status.dataset.state;
  }

  function setWorking() {
    form.setAttribute("aria-busy", "true");
    runButton.setAttribute("aria-disabled", "true");
    status.textContent = "Running the paired simulation…";
    status.dataset.state = "working";
  }

  function syncControls(key = JSON.stringify(controlValues())) {
    if (key === currentControls) return false;
    currentControls = key;
    clearResults("Settings changed. Run the test to update the results.");
    return true;
  }

  function showError(error) {
    cancelRun();
    status.textContent = error instanceof Error ? error.message : String(error);
    status.dataset.state = "error";
  }

  function fillTable(summary) {
    const rows = summary.series.map(series => {
      const row = document.createElement("tr");
      const name = document.createElement("th");
      name.scope = "row";
      name.textContent = series.label;
      row.append(name);
      const range = pc(series.terminalReturn.p05) + " to " + pc(series.terminalReturn.p95);
      const cells = [pc(series.terminalReturn.p50), range,
        pc(series.maxDrawdown.p50), pc(series.maxDrawdown.p95)];
      for (const [i, value] of cells.entries()) {
        const cell = document.createElement("td");
        cell.textContent = value;
        cell.dataset.label = ["Median net return", "Middle 90% net return",
          "Median max drawdown", "95th percentile max drawdown"][i];
        row.append(cell);
      }
      return row;
    });
    $("stress-table").tBodies[0].replaceChildren(...rows);
  }

  function plotMark(tag, attrs) {
    const mark = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) mark.setAttribute(key, value);
    return mark;
  }

  function fillOutcomes(series) {
    const metric = outcomePicker.querySelector("input:checked").value;
    const distributions = series.map(portfolio => portfolio[metric]);
    const low = Math.min(0, ...distributions.map(range => range.p05));
    const high = Math.max(0, ...distributions.map(range => range.p95));
    const width = high - low || .01;
    const x = value => 6 + (308 * ((value - low) / width));
    const rows = series.map(({id, label}, index) => {
      const {p05, p25, p50, p75, p95} = distributions[index];
      const row = document.createElement("li");
      row.className = "stress-outcome-row";
      row.dataset.series = id;
      const header = document.createElement("div");
      header.className = "stress-outcome-label";
      const name = document.createElement("span");
      name.textContent = label;
      const median = document.createElement("strong");
      median.textContent = pc(p50);
      header.append(name, median);

      const chart = plotMark("svg", {
        viewBox: "0 0 320 24",
        preserveAspectRatio: "none",
        role: "img",
        "aria-label": "Middle 90% from " + pc(p05) + " to " + pc(p95) +
          ". Middle 50% from " + pc(p25) + " to " + pc(p75) + "."
      });
      chart.append(
        plotMark("line", {x1: 6, x2: 314, y1: 12, y2: 12, class: "stress-outcome-track"}),
        plotMark("line", {x1: x(0), x2: x(0), y1: 1, y2: 23, class: "stress-outcome-zero"}),
        plotMark("line", {x1: x(p05), x2: x(p95), y1: 12, y2: 12, class: "stress-outcome-whisker"}),
        plotMark("line", {x1: x(p25), x2: x(p75), y1: 12, y2: 12, class: "stress-outcome-middle"}),
        plotMark("circle", {cx: x(p50), cy: 12, r: 4.5, class: "stress-outcome-median"})
      );
      row.append(header, chart);
      return row;
    });

    $("stress-outcome-message").textContent = metric === "maxDrawdown"
      ? "Each path contributes its deepest drop from a prior peak. Farther right means a larger loss."
      : "The dashed mark is break-even. Returns include the ongoing trading costs sampled from the replay.";
    $("stress-outcome-min").textContent = pc(low);
    $("stress-outcome-max").textContent = pc(low + width);
    $("stress-outcome-rows").replaceChildren(...rows);
  }

  function fillHistogram({histogram, comparisons}) {
    const {gap, below, above, tied} = comparisons.find(item => item.id === histogram.benchmarkId);
    const bins = histogram.bins.map(bin => ({
      ...bin, count: bin.count - (bin.from === 0 ? tied : 0)
    }));
    const scale = Math.max(1, ...bins.map(bin => bin.count));
    const bars = bins.map(bin => {
      const el = document.createElement("span");
      el.className = "stress-bin";
      el.dataset.side = bin.to <= 0 ? "negative" : bin.from >= 0 ? "positive" : "crossing";
      el.style.setProperty("--stress-height", (100 * bin.count / scale) + "%");
      el.title = pp(bin.from) + " to " + pp(bin.to) + ": " + whole(bin.count) + " paths";
      return el;
    });
    $("stress-bars").replaceChildren(...bars);
    $("stress-zero").style.setProperty("--stress-zero",
      (-histogram.min / (histogram.max - histogram.min) * 100) + "%");
    $("stress-min").textContent = pp(histogram.min);
    $("stress-max").textContent = pp(histogram.max);
    $("stress-distribution").textContent =
      "Median gap " + pp(gap.p50) + ". Middle 90% " + pp(gap.p05) + " to " + pp(gap.p95) + ". " +
      whole(below) + " behind, " + whole(above) + " ahead, " + whole(tied) + " tied." +
      (tied ? " Ties at zero are listed separately from the bars." : "");
  }

  function complete(summary, runSpec) {
    if (runSpec !== activeRun || syncControls()) return;
    activeReport = {
      schema: "axiom-stress-report-v1",
      method: "Paired stationary block bootstrap of daily net account returns",
      input: {
        project: "Axiom 12.5 continuous Attribution replay",
        period: runSpec.label,
        referenceWindow: runSpec.referenceWindow,
        source: dataFixture ? "Synthetic prices on bundled session dates" : "Bundled historical snapshot",
        dataFixture,
        modeledCostBpsPerSide: 5,
        openingFeeIntervalResampled: false,
        rebalancingCostsInSample: true
      },
      assumptions: [
        "Every portfolio uses the same sampled dates on each path.",
        "The fixed retrospective semiconductor universe and original portfolio decisions are inherited from the replay.",
        "Frequencies describe resampled outcomes conditional on the selected reference sample."
      ],
      ...summary
    };
    const {observed, replay, settings, comparisons} = summary;
    setSample(runSpec.label + " · " + whole(observed.sessions) +
      (dataFixture ? " synthetic daily returns" : " historical daily returns"));
    $("stress-soxx").textContent = pc(comparisons.find(item => item.id === "soxx").belowRate);
    $("stress-allten").textContent = pc(comparisons.find(item => item.id === "equal").belowRate);
    $("stress-scenario").textContent = whole(settings.paths) + " paths · " + settings.horizon +
      " sessions per path · " + settings.blockLength + "-session mean block · seed " + whole(settings.seed);
    const ending = replay.series.map(item => item.label + " " + pc(item.terminalReturn)).join(" · ");
    $("stress-history").textContent =
      span(replay.start, replay.end) + " · Total net returns include the opening trading fee. " + ending + ".";
    fillTable(summary);
    fillOutcomes(summary.series);
    fillHistogram(summary);
    results.hidden = false;
    const limited = settings.horizon > observed.sessions;
    status.textContent = limited
      ? "Path length exceeds the reference sample. Each path reuses days from " +
        whole(observed.sessions) + " observed daily returns."
      : "Completed " + whole(settings.paths) + " paths.";
    status.dataset.state = limited ? "warning" : "complete";
    cancelRun();
  }

  function simulate(input, runSpec) {
    const local = () => {
      if (runSpec !== activeRun || syncControls()) return;
      try { complete(engine.run(input), runSpec); }
      catch (error) { showError(error); }
    };
    let url;
    try {
      url = URL.createObjectURL(new Blob([stressWorkerSource], {type: "text/javascript"}));
      worker = new Worker(url);
      worker.onmessage = event => {
        if (runSpec !== activeRun || syncControls()) return;
        try {
          if (event.data.error) showError(event.data.error);
          else complete(event.data.summary, runSpec);
        } catch (error) { showError(error); }
      };
      worker.onerror = event => {
        event.preventDefault();
        if (runSpec !== activeRun || syncControls()) return;
        worker.terminate();
        worker = undefined;
        local();
      };
      worker.postMessage(input);
    } catch {
      worker?.terminate();
      worker = undefined;
      local();
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  }

  function run() {
    const values = controlValues();
    const key = JSON.stringify(values);
    syncControls(key);
    if (activeRun || !form.reportValidity()) return;
    clearResults("");
    const [periodValue, ...optionValues] = values;
    const index = Number(periodValue);
    const range = researchPeriods8[index];
    if (periodValue === "" || !range) {
      showError("Choose an available reference period.");
      return;
    }
    if (optionValues.some(value => value === "")) {
      showError("Choose a value for each simulation setting.");
      return;
    }
    const settings = Object.freeze(Object.fromEntries(Object.keys(inputIds)
      .map((name, i) => [name, Number(optionValues[i])])));
    const runSpec = Object.freeze({
      index,
      label: selectedLabel(),
      referenceWindow: Object.freeze([...range]),
      settings
    });
    activeRun = runSpec;
    setWorking();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (runSpec !== activeRun || syncControls()) return;
      try {
        const study = historicalReplay8(runSpec.index);
        simulate({...engine.fromStudy(study), ...runSpec.settings}, runSpec);
      } catch (error) {
        showError(error);
      }
    }));
  }

  function setLocation(active) {
    if (active === (location.hash === "#stress")) return;
    const url = new URL(location.href);
    url.hash = active ? "stress" : "";
    history.replaceState(null, "", url);
  }

  bar.onclick = event => {
    if (event.target.tagName !== "BUTTON") return;
    priorTabHandler(event);
    const active = event.target === tab;
    pane.hidden = !active;
    tab.setAttribute("aria-pressed", String(active));
    if (active) {
      document.querySelector("nav").style.display = "none";
      $("period").parentNode.style.display = "none";
      document.querySelector("footer").hidden = true;
      header.textContent = "Research · Portfolio stress test";
      const edge = tab.getBoundingClientRect().right - bar.getBoundingClientRect().right;
      if (edge > 0) bar.scrollLeft += edge;
      setLocation(true);
      syncControls();
      if (!opened) {
        opened = true;
        run();
      }
    } else if (location.hash === "#stress") {
      setLocation(false);
    }
  };

  $("from-attribution-stress").addEventListener("click", () => {
    const wasOpened = opened;
    period.value = $("window8").value;
    tab.click();
    if (wasOpened && !activeReport && !activeRun) run();
    heading.tabIndex = -1;
    heading.focus();
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    run();
  });
  form.addEventListener("input", () => syncControls());
  form.addEventListener("change", () => syncControls());
  outcomePicker.addEventListener("change", () => {
    if (activeReport) fillOutcomes(activeReport.series);
  });
  exportButton.addEventListener("click", () => {
    if (syncControls() || !activeReport) return;
    const text = JSON.stringify(activeReport, null, 2) + "\n";
    const url = URL.createObjectURL(new Blob([text], {type: "application/json"}));
    const link = document.createElement("a");
    link.href = url;
    const [from, to] = activeReport.input.referenceWindow;
    const {horizon, blockLength, paths, seed} = activeReport.settings;
    link.download = `Axiom-Stress-${from}-to-${to}-h${horizon}-b${blockLength}-n${paths}-seed${seed}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });
  addEventListener("hashchange", () => {
    if (location.hash === "#stress" && pane.hidden) tab.click();
  });
  setSample(selectedLabel() + " · " + replayLabel);
  if (location.hash === "#stress" || document.querySelector('meta[name="axiom-entry"][content="stress"]')) tab.click();
})();
