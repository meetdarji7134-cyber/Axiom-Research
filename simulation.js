(function () {
  "use strict";

  const defaults = Object.freeze({horizon: 252, paths: 3000, blockLength: 20, seed: 125});
  const checkpoints = [["p05", 0.05], ["p25", 0.25], ["p50", 0.5], ["p75", 0.75], ["p95", 0.95]];
  const tieTolerance = 1e-12;

  function boundedInteger(name, value, min, max) {
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new RangeError(name + " must be a whole number from " + min + " to " + max + ".");
    }
    return value;
  }

  function datesAreAligned(dates) {
    for (let i = 0; i < dates.length; i++) {
      const date = dates[i];
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
      const parsed = new Date(date + "T00:00:00Z");
      if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date ||
          (i > 0 && date <= dates[i - 1])) return false;
    }
    return true;
  }

  function prepare(dates, series) {
    if (!Array.isArray(dates) || dates.length < 2 || dates.length > 10001 || !datesAreAligned(dates)) {
      throw new TypeError("Supply two to 10,001 unique closing dates in ascending order.");
    }
    if (!Array.isArray(series) || series.length < 2 || series.length > 3) {
      throw new TypeError("Supply a candidate and one or two benchmark series.");
    }
    const names = new Set();
    return Array.from(series, item => {
      if (!item || typeof item.id !== "string" || !item.id.trim() || names.has(item.id) ||
          typeof item.label !== "string" || !item.label.trim() ||
          !Array.isArray(item.values) || item.values.length !== dates.length) {
        throw new TypeError("Each series needs a unique ID, a label and one value per closing date.");
      }
      names.add(item.id);
      const gross = new Float64Array(dates.length - 1);
      let previous = item.values[0];
      let peak = previous;
      let maxDrawdown = 0;
      if (!Number.isFinite(previous) || previous <= 0) {
        throw new RangeError("Account values must be finite and positive.");
      }
      for (let i = 1; i < dates.length; i++) {
        const current = item.values[i];
        if (!Number.isFinite(current) || current <= 0) {
          throw new RangeError("Account values must be finite and positive.");
        }
        const factor = current / previous;
        if (!Number.isFinite(factor) || factor <= 0) {
          throw new RangeError("A daily growth factor is outside the supported numeric range.");
        }
        gross[i - 1] = factor;
        previous = current;
        peak = Math.max(peak, current);
        maxDrawdown = Math.max(maxDrawdown, 1 - current / peak);
      }
      const terminalReturn = previous / item.values[0] - 1;
      if (!Number.isFinite(terminalReturn)) {
        throw new RangeError("The observed ending return is outside the supported numeric range.");
      }
      const {id, label} = item;
      return {id, label, gross, terminalReturn, maxDrawdown};
    });
  }

  function describe(dates, prepared) {
    return {
      start: dates[0],
      end: dates[dates.length - 1],
      sessions: dates.length - 1,
      series: prepared.map(({id, label, terminalReturn, maxDrawdown}) => ({
        id, label, terminalReturn, maxDrawdown
      }))
    };
  }

  function fromStudy(study, {includeAllTen = true} = {}) {
    const curve = study?.books?.[0]?.curve;
    const equal = includeAllTen ? study?.books?.[5]?.curve : null;
    if (!Array.isArray(curve) || curve.length < 3 ||
        (includeAllTen && (!Array.isArray(equal) || equal.length !== curve.length)) ||
        curve.some((row, i) => !Array.isArray(row) ||
          (includeAllTen && (!Array.isArray(equal[i]) || equal[i][0] !== row[0])))) {
      throw new TypeError("The continuous replay must supply aligned Axiom 7, SOXX and selected equal-weight closes.");
    }
    if (includeAllTen && curve.some((row, i) => equal[i][2] !== row[2])) {
      throw new TypeError("The Axiom 7 and equal-weight replays must carry identical SOXX account values.");
    }
    const fullDates = curve.map(row => row[0]);
    const fullSeries = [
      {id: "axiom", label: "Axiom 7", values: curve.map(row => row[1])},
      {id: "soxx", label: "SOXX", values: curve.map(row => row[2])}
    ];
    if (includeAllTen) {
      fullSeries.push({id: "equal", label: "All ten, equal weight", values: equal.map(row => row[1])});
    }
    const replay = describe(fullDates, prepare(fullDates, fullSeries));
    // study8 puts the pre-entry anchor on the preceding date. The first close
    // reflects initial charges, while subsequent closes preserve normal costs.
    return {
      dates: fullDates.slice(1),
      series: fullSeries.map(({id, label, values}) => ({id, label, values: values.slice(1)})),
      replay
    };
  }

  function seededRandom(seed) {
    // Mulberry32, for repeatable simulation with a numeric seed.
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6D2B79F5) >>> 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function percentiles(samples) {
    samples.sort();
    return Object.fromEntries(checkpoints.map(([name, probability]) => {
      const position = probability * (samples.length - 1);
      const lower = Math.floor(position);
      const upper = Math.ceil(position);
      const fraction = position - lower;
      return [name, (1 - fraction) * samples[lower] + fraction * samples[upper]];
    }));
  }

  function gapHistogram(samples, benchmarkId) {
    const sideBins = 10;
    let bound = 0.005;
    for (const gap of samples) bound = Math.max(bound, Math.abs(gap));
    const width = bound / sideBins;
    const bins = Array.from({length: sideBins * 2}, (_, index) => ({
      from: (index - sideBins) * width,
      to: (index + 1 - sideBins) * width,
      count: 0
    }));
    for (const gap of samples) {
      const index = Math.min(bins.length - 1, Math.max(0, Math.floor(gap / width) + sideBins));
      bins[index].count++;
    }
    return {benchmarkId, min: bins[0].from, max: bins[bins.length - 1].to, bins};
  }

  function run({dates, series, replay = null, ...options} = {}) {
    const prepared = prepare(dates, series);
    const observations = dates.length - 1;
    const settings = {...defaults, ...options};
    const horizon = boundedInteger("Horizon", settings.horizon, 1, 756);
    const paths = boundedInteger("Path count", settings.paths, 1, 10000);
    const blockLength = boundedInteger("Average block length", settings.blockLength, 1, Math.min(observations, 126));
    const seed = boundedInteger("Seed", settings.seed, 0, 4294967295);
    if (horizon * paths > 3500000) {
      throw new RangeError("Choose a shorter horizon or fewer paths.");
    }

    const random = seededRandom(seed);
    const restartProbability = 1 / blockLength;
    const length = prepared.length;
    const wealth = new Float64Array(length);
    const peak = new Float64Array(length);
    const drawdown = new Float64Array(length);
    const terminals = prepared.map(() => new Float64Array(paths));
    const drawdowns = prepared.map(() => new Float64Array(paths));
    const gaps = prepared.slice(1).map(() => new Float64Array(paths));
    const losses = prepared.map(() => 0);
    const counts = gaps.map(() => ({below: 0, above: 0, tied: 0}));

    for (let path = 0; path < paths; path++) {
      wealth.fill(1);
      peak.fill(1);
      drawdown.fill(0);
      let index = Math.floor(random() * observations);
      for (let day = 0; day < horizon; day++) {
        for (let j = 0; j < length; j++) {
          wealth[j] *= prepared[j].gross[index];
          peak[j] = Math.max(peak[j], wealth[j]);
          drawdown[j] = Math.max(drawdown[j], 1 - wealth[j] / peak[j]);
        }
        if (day + 1 < horizon) {
          index = random() < restartProbability
            ? Math.floor(random() * observations)
            : (index + 1) % observations;
        }
      }
      for (let j = 0; j < length; j++) {
        if (!Number.isFinite(wealth[j]) || wealth[j] <= 0) {
          throw new RangeError("A simulated account left the supported numeric range.");
        }
        terminals[j][path] = wealth[j] - 1;
        drawdowns[j][path] = drawdown[j];
        if (wealth[j] < 1) losses[j]++;
      }
      for (let j = 1; j < length; j++) {
        const gap = wealth[0] - wealth[j];
        const tied = Math.abs(gap) <= tieTolerance * Math.max(1, wealth[0], wealth[j]);
        gaps[j - 1][path] = tied ? 0 : gap;
        counts[j - 1][tied ? "tied" : gap < 0 ? "below" : "above"]++;
      }
    }

    return {
      settings: {horizon, paths, blockLength, seed},
      observed: describe(dates, prepared),
      replay,
      series: prepared.map(({id, label}, i) => ({
        id, label,
        terminalReturn: percentiles(terminals[i]),
        maxDrawdown: percentiles(drawdowns[i]),
        lossRate: losses[i] / paths
      })),
      comparisons: prepared.slice(1).map(({id, label}, i) => {
        const {below, above, tied} = counts[i];
        return {
          id, label, gap: percentiles(gaps[i]), below, above, tied,
          belowRate: below / paths, aboveRate: above / paths, tieRate: tied / paths
        };
      }),
      histogram: gapHistogram(gaps[0], prepared[1].id)
    };
  }

  globalThis.AxiomStress = Object.freeze({defaults, fromStudy, run});
}());
