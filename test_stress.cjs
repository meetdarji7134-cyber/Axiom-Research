"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

require("./simulation.js");
const {fromStudy, run} = globalThis.AxiomStress;
const start = Date.UTC(2021, 0, 1);
const checkpoints = ["p05", "p25", "p50", "p75", "p95"];

function levels(factors) {
  const values = [1];
  for (const factor of factors) values.push(values.at(-1) * factor);
  return values;
}

function input(a, b, c) {
  const dates = Array.from({length: a.length + 1}, (_, index) =>
    new Date(start + index * 86400000).toISOString().slice(0, 10));
  const series = [a, b, c].filter(Boolean).map((factors, index) => ({
    id: ["a", "b", "c"][index], label: ["Candidate", "Benchmark", "Equal"][index],
    values: levels(factors)
  }));
  return {dates, series};
}

function close(actual, expected, tolerance = 1e-11) {
  assert.ok(Number.isFinite(actual), `Expected a finite value, got ${actual}`);
  assert.ok(Math.abs(actual - expected) <= tolerance,
    `Expected ${expected} ± ${tolerance}, got ${actual}`);
}

function allQuantiles(quantiles, expected) {
  assert.deepEqual(Object.keys(quantiles), checkpoints);
  for (const value of Object.values(quantiles)) close(value, expected);
}

function sortedQuantiles(quantiles) {
  assert.deepEqual(Object.keys(quantiles), checkpoints);
  const values = checkpoints.map(key => quantiles[key]);
  assert.ok(values.every(Number.isFinite));
  assert.ok(values.every((value, index) => index === 0 || value >= values[index - 1]));
}

function histogramConserved(result) {
  const {min, max, bins} = result.histogram;
  assert.ok(Number.isFinite(min) && Number.isFinite(max) && min < 0 && max > 0);
  assert.equal(min, bins[0].from);
  assert.equal(max, bins.at(-1).to);
  assert.ok(bins.some(bin => bin.to === 0));
  assert.ok(bins.every((bin, index) => bin.to > bin.from && Number.isInteger(bin.count) &&
    bin.count >= 0 && (index === 0 || bin.from === bins[index - 1].to)));
  assert.equal(bins.reduce((sum, item) => sum + item.count, 0), result.settings.paths);
}

function compareCounts(comparison, expected) {
  assert.deepEqual([comparison.below, comparison.above, comparison.tied], expected);
  close(comparison.belowRate + comparison.aboveRate + comparison.tieRate, 1);
}

test("constant return paths compound and draw down from the opening peak", () => {
  const horizon = 252;
  const ceiling = 1.01 ** horizon - 1;
  const floor = 0.99 ** horizon - 1;
  const data = input([1.01, 1.01], [1, 1], [0.99, 0.99]);
  const result = run({...data, horizon, paths: 64, blockLength: 2, seed: 0});
  assert.equal(result.observed.sessions, 2);
  assert.equal(result.settings.horizon, 252);
  allQuantiles(result.series[0].terminalReturn, ceiling);
  allQuantiles(result.series[0].maxDrawdown, 0);
  allQuantiles(result.series[1].terminalReturn, 0);
  allQuantiles(result.series[1].maxDrawdown, 0);
  allQuantiles(result.series[2].terminalReturn, floor);
  allQuantiles(result.series[2].maxDrawdown, -floor);
  assert.deepEqual(result.series.map(item => item.lossRate), [0, 0, 1]);
  allQuantiles(result.comparisons[0].gap, ceiling);
  allQuantiles(result.comparisons[1].gap, ceiling - floor);
  for (const comparison of result.comparisons) compareCounts(comparison, [0, 64, 0]);
  histogramConserved(result);
});

test("identical varying series always tie and conserve the zero-gap histogram", () => {
  const daily = [1.2, 0.9, 1.03, 0.8, 1.15, 0.75];
  const result = run({...input(daily, daily, daily), horizon: 21, paths: 200,
    blockLength: 3, seed: 4294967295});
  assert.deepEqual(result.series[0].terminalReturn, result.series[1].terminalReturn);
  assert.deepEqual(result.series[0].maxDrawdown, result.series[1].maxDrawdown);
  for (const comparison of result.comparisons) {
    compareCounts(comparison, [0, 0, 200]);
    allQuantiles(comparison.gap, 0);
  }
  histogramConserved(result);
  assert.equal(result.histogram.bins.find(bin => bin.from === 0).count, 200);
});

test("the aligned path uses the same sampled day for every portfolio", () => {
  const day = [0.65, 1.7, 0.94, 1.17, 1.01, 0.87];
  const above = day.map(factor => factor * 1.002);
  const below = day.map(factor => factor * 0.998);
  const result = run({...input(day, above, below), horizon: 21, paths: 1200,
    blockLength: 4, seed: 125});
  compareCounts(result.comparisons[0], [1200, 0, 0]);
  compareCounts(result.comparisons[1], [0, 1200, 0]);
  assert.ok(result.comparisons[0].gap.p95 < 0);
  assert.ok(result.comparisons[1].gap.p05 > 0);
  histogramConserved(result);
});

test("stationary continuation wraps and changes the distribution by the expected amount", () => {
  const data = input([1.1, 0.95], [1, 1]);
  const one = run({...data, horizon: 2, paths: 6000, blockLength: 1, seed: 2021});
  const two = run({...data, horizon: 2, paths: 6000, blockLength: 2, seed: 2021});
  // Two losing draws require the loss observation first and a restart to that
  // observation. Continuing from the last observation wraps to the gain.
  close(one.comparisons[0].belowRate, 1 / 4, 0.03);
  close(two.comparisons[0].belowRate, 1 / 8, 0.03);
  close(two.series[0].lossRate, two.comparisons[0].belowRate);
  sortedQuantiles(two.comparisons[0].gap);
  histogramConserved(two);
});

test("seeded runs are repeatable and leave the input unchanged", () => {
  const setup = {...input([1.12, 0.88, 0.95, 1.07, 1.08], [1.03, 1.04, 0.94, 1.07, 0.98]),
    horizon: 31, paths: 300, blockLength: 3, seed: 125};
  const original = structuredClone(setup);
  const output = run(setup);
  assert.deepEqual(output, run(setup));
  assert.deepEqual(setup, original);
  assert.notDeepEqual(output.histogram, run({...setup, seed: 126}).histogram);
  assert.deepEqual(JSON.parse(JSON.stringify(output)), output);
  histogramConserved(output);
});

test("invalid dates, values, shapes, options and oversized work stop before simulation", () => {
  const base = {...input([1.2, 0.9], [1, 1.1]), horizon: 2, paths: 12, blockLength: 1, seed: 125};
  const dates = base.dates;
  const [a, b] = base.series;
  const badInputs = [
    [{dates: null}, /closing dates/],
    [{dates: [dates[1], dates[0], dates[2]]}, /ascending/],
    [{dates: [dates[0], dates[0], dates[2]]}, /unique/],
    [{dates: [dates[0], dates[1], "2021-02-29"]}, /closing dates/],
    [{dates: [dates[0], dates[1], ,]}, /closing dates/],
    [{series: [a]}, /benchmark/],
    [{series: [a, b, {}, {}]}, /benchmark/],
    [{series: [a, ,]}, /unique ID/],
    [{series: [a, a]}, /unique ID/],
    [{series: [a, {...b, values: [1, 2]}]}, /one value/],
    [{series: [a, {...b, values: [1, -1, 2]}]}, /positive/],
    [{series: [a, {...b, values: [1, Infinity, 2]}]}, /finite/],
    [{series: [a, {...b, values: [Number.MIN_VALUE, Number.MAX_VALUE, 2]}]}, /numeric range/],
    [{horizon: 0}, /Horizon/],
    [{horizon: 757}, /Horizon/],
    [{horizon: 1.5}, /Horizon/],
    [{blockLength: 3}, /block length/],
    [{blockLength: 0}, /block length/],
    [{paths: 10001}, /Path count/],
    [{seed: -1}, /Seed/],
    [{seed: 4294967296}, /Seed/],
    [{horizon: 756, paths: 10000}, /shorter horizon/]
  ];
  for (const [override, reason] of badInputs) assert.throws(() => run({...base, ...override}), reason);
});

test("the study adapter drops its entry from the sample and keeps it in the replay", () => {
  const points = [
    ["2020-12-31", 100, 100], ["2021-01-04", 95, 90],
    ["2021-01-05", 95, 90], ["2021-01-06", 95, 90]
  ];
  const study = {books: [{curve: points}, null, null, null, null,
    {curve: points.map(([date, a, b], i) => [date, i === 0 ? 100 : 80, b])}]};
  const prepared = fromStudy(study);
  assert.deepEqual(prepared.dates, points.slice(1).map(row => row[0]));
  assert.equal(prepared.replay.start, "2020-12-31");
  assert.equal(prepared.replay.sessions, 3);
  const result = run({...prepared, horizon: 21, paths: 22, blockLength: 2, seed: 125});
  for (const [index, entryReturn] of [-0.05, -0.1, -0.2].entries()) {
    close(result.replay.series[index].terminalReturn, entryReturn);
    close(result.replay.series[index].maxDrawdown, -entryReturn);
    close(result.observed.series[index].terminalReturn, 0);
    allQuantiles(result.series[index].terminalReturn, 0);
    allQuantiles(result.series[index].maxDrawdown, 0);
  }
  assert.equal(fromStudy(study, {includeAllTen: false}).series.length, 2);
  const malformed = structuredClone(study);
  malformed.books[5].curve[2][0] = "2021-01-07";
  assert.throws(() => fromStudy(malformed), /aligned/);
});

test("the paired stress sample rejects different SOXX account values on the same closes", () => {
  const dates = ["2021-01-01", "2021-01-04", "2021-01-05"];
  const strategy = dates.map((date, index) => [date, 100 + index, 100 + index]);
  const equal = dates.map((date, index) => [date, 100 - index, 100 + index]);
  const study = {books: [{curve: strategy}, null, null, null, null, {curve: equal}]};
  assert.equal(fromStudy(study).series.length, 3);
  for (const row of equal) {
    const original = row[2];
    row[2] = original + 1;
    assert.throws(() => fromStudy(study), /identical SOXX account values/);
    assert.equal(fromStudy(study, {includeAllTen: false}).series.length, 2);
    row[2] = original;
  }
});

test("the original continuous replay windows retain dated samples and audited wealth", () => {
  const app = __dirname;
  const read = name => fs.readFileSync(path.join(app, name), "utf8");
  const source = JSON.parse(read("snapshot.json"));
  const revenue = JSON.parse(read("revenue.json"));
  const windows = [
    ["2021-01", "2026-11", 1483], ["2021-01", "2024-12", 1004],
    ["2025-01", "2026-11", 478], ["2021-01", "2021-12", 251],
    ["2022-01", "2022-12", 250], ["2023-01", "2023-12", 249],
    ["2024-01", "2024-12", 251], ["2025-01", "2025-12", 249],
    ["2026-01", "2026-11", 228]
  ];
  const code = ["engine.js", "factors.js", "book.js", "research.js"].map(read).join("\n");
  const studies = vm.runInNewContext(code + `
    const scratchModel = data55(source);
    windows.map(([from, to]) => study8(scratchModel, source, revenue, from, to));
  `, {source, revenue, windows}, {timeout: 15000, codeGeneration: {strings: false, wasm: false}});
  assert.equal(studies.length, 9);
  for (const [index, study] of studies.entries()) {
    const axiom = study.books[0].curve;
    const allTen = study.books[5].curve;
    assert.equal(axiom.length, allTen.length);
    assert.ok(axiom.every((row, i) => row[0] === allTen[i][0] && row[2] === allTen[i][2]));
    assert.equal(axiom[0][1], 100000);
    assert.equal(axiom[0][2], 100000);
    const prepared = fromStudy(study);
    assert.equal(prepared.dates.length - 1, windows[index][2]);
    assert.equal(prepared.replay.sessions, windows[index][2] + 1);
    assert.equal(prepared.dates[0], axiom[1][0]);
    assert.equal(prepared.dates.at(-1), axiom.at(-1)[0]);
  }
  const study = studies[0];
  const axiom = study.books[0].curve;
  const allTen = study.books[5].curve;
  assert.equal(axiom[1][0], "2021-01-04");
  close(axiom[1][1], 99952.5225517879, 1e-9);
  close(axiom[1][2], 100000 / 1.0005, 1e-9);
  close(allTen[1][1], 100000 / 1.0005, 1e-9);
  const expected = source.data_fixture === "synthetic-market-v1"
    ? [213271.2901716609, 289491.6674969012, 211055.57244765767]
    : [247903.2038024161, 343154.40902821266, 450732.7451535712];
  for (const [index, wealth] of [axiom.at(-1)[1], axiom.at(-1)[2], allTen.at(-1)[1]].entries()) {
    close(wealth, expected[index], 0.0001);
  }
  const result = run(fromStudy(study));
  assert.equal(result.observed.sessions, 1483);
  assert.equal(result.observed.start, "2021-01-04");
  assert.equal(result.observed.end, "2026-11-30");
  for (const [index, series] of result.replay.series.entries()) {
    close(series.terminalReturn, expected[index] / 100000 - 1, 1e-9);
  }
  for (const portfolio of result.series) {
    sortedQuantiles(portfolio.terminalReturn);
    sortedQuantiles(portfolio.maxDrawdown);
    assert.ok(portfolio.maxDrawdown.p05 >= 0 && portfolio.maxDrawdown.p95 < 1);
    assert.ok(portfolio.lossRate >= 0 && portfolio.lossRate <= 1);
  }
  for (const comparison of result.comparisons) {
    sortedQuantiles(comparison.gap);
    assert.equal(comparison.below + comparison.above + comparison.tied, result.settings.paths);
  }
  histogramConserved(result);
});
