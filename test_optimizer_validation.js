const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const {optimizerLatest55} = require('./optimizer-plan.cjs');

const source = require('./snapshot.json');
const scripts = ['engine.js', 'factors.js', 'optimizer.js', 'optimizer-validation.js'];
const {data55, optimizerValidation55, optimizerRollingRisk55} = new Function(
  scripts.map(file => fs.readFileSync(path.join(__dirname, file), 'utf8')).join('\n') +
  '\nreturn {data55, optimizerValidation55, optimizerRollingRisk55};',
)();
const model = data55(source);
const report = optimizerValidation55(model);
const {policy} = report;
const dateIndex = new Map(source.history.map((row, i) => [row[0], i]));
const close = (a, b, epsilon = 1e-8) => assert(Math.abs(a - b) <= epsilon, `${a} differs from ${b}`);
const total = values => values.reduce((sum, number) => sum + number, 0);

function independentRisk(decision) {
  const anchor = dateIndex.get(decision.estimateAnchor);
  const last = dateIndex.get(decision.estimateEnd);
  const returns = source.history.slice(anchor + 1, last + 1).map((row, i) =>
    row.slice(1, 11).map((price, k) => price / source.history[anchor + i][k + 1] - 1),
  );
  assert.equal(returns.length, policy.lookback);
  const means = decision.weights.map((_, j) => total(returns.map(row => row[j])) / returns.length);
  const covariance = means.map((a, i) => means.map((b, j) =>
    total(returns.map(row => (row[i] - a) * (row[j] - b))) / (returns.length - 1) *
      (i === j ? 1 : 1 - policy.shrinkage),
  ));
  const variance = weights => total(weights.map((weight, i) =>
    weight * total(weights.map((other, j) => other * covariance[i][j])),
  ));
  const equal = decision.weights.map(() => 1 / decision.weights.length);
  close(decision.estimatedVolatility, Math.sqrt(252 * variance(decision.weights)), 1e-12);
  close(decision.estimatedEqualVolatility, Math.sqrt(252 * variance(equal)), 1e-12);
  if (decision.estimatedVolatility > 0) close(total(decision.assets.map(asset => asset.riskShare)), 1);
}

test('monthly estimates use only the 126 prior returns, obey constraints and reproduce covariance risk', () => {
  assert.equal(report.reference.decisions.length, 36);
  assert.equal(report.evaluation.decisions.length, 47);
  for (const period of [report.reference, report.evaluation]) {
    for (const decision of period.decisions) {
      assert.equal(decision.fill, model.dates[dateIndex.get(decision.signal) + 1]);
      assert.equal(decision.estimateEnd, decision.signal);
      assert.equal(dateIndex.get(decision.estimateStart), dateIndex.get(decision.estimateAnchor) + 1);
      assert.equal(decision.observations, policy.lookback);
      assert(decision.weights.every(weight => weight >= 0 && weight <= policy.cap + 1e-12));
      close(total(decision.weights), 1, 1e-12);
      assert(decision.kktGap <= decision.kktTolerance);
      assert(decision.estimatedVolatility <= decision.estimatedEqualVolatility + 1e-10);
      independentRisk(decision);
    }
  }
});

test('both strategies agree every day with independently reconstructed share ledgers and costs', () => {
  for (const period of [report.reference, report.evaluation]) {
    const decisions = new Map(period.decisions.map(decision => [decision.fill, decision]));
    for (const [b, book] of period.books.entries()) {
      let shares = Array(10).fill(0);
      let cash = policy.seed;
      let costs = 0;
      let traded = 0;
      let turnover = 0;
      for (const [i, date] of period.dates.entries()) {
        const prices = source.history[dateIndex.get(date)].slice(1, 11);
        const decision = decisions.get(date);
        if (decision) {
          const oldShares = shares;
          const weights = b === 0 ? decision.weights : prices.map(() => 1 / prices.length);
          const wealth = cash + total(shares.map((count, k) => count * prices[k]));
          const net = wealth - decision.fees[b];
          shares = weights.map((weight, k) => weight * net / prices[k]);
          cash = 0;
          const dollars = total(shares.map((count, k) => Math.abs(count - oldShares[k]) * prices[k]));
          close(dollars * policy.costBp / 10000, decision.fees[b], 1e-8);
          close(dollars / wealth, decision.turnover[b]);
          costs += decision.fees[b];
          traded += dollars;
          turnover += dollars / wealth;
        }
        close(cash + total(shares.map((count, k) => count * prices[k])), book.nav[i], 1e-7);
      }
      close(costs, book.cost);
      close(traded, book.traded, 1e-7);
      close(turnover, book.turnover);
      close(period.years.reduce((factor, year) => factor * (1 + year.books[b].stats.total), 1) - 1, book.stats.total);
      close(total(period.years.map(year => year.books[b].cost)), book.cost);
    }
  }
});

test('a fill-day and later shock changes realized outcomes but cannot change earlier estimates', () => {
  const shockDate = report.evaluation.decisions[18].fill;
  const shockIndex = dateIndex.get(shockDate);
  const shocked = {...model, R: model.R.map((row, i) => {
    if (i < shockIndex) return row;
    const copy = [...row];
    copy[0] += .2;
    return copy;
  })};
  const revised = optimizerValidation55(shocked);
  assert.deepEqual(revised.reference, report.reference);
  for (const [i, decision] of report.evaluation.decisions.entries()) {
    if (decision.fill > shockDate) break;
    assert.deepEqual(revised.evaluation.decisions[i].weights, decision.weights);
  }
  const beforeShock = window => window.day < shockDate;
  assert.deepEqual(revised.evaluation.rollingRisk.windows.filter(beforeShock),
    report.evaluation.rollingRisk.windows.filter(beforeShock));
  assert.notEqual(revised.evaluation.books[1].nav.at(-1), report.evaluation.books[1].nav.at(-1));
});

test('rolling risk uses 63 realized session changes from aligned after-cost portfolio values', () => {
  for (const period of [report.reference, report.evaluation]) {
    const [optimized, equal] = period.books;
    const {sessions, windows, lowerRiskWindows, comparableWindows} = period.rollingRisk;
    assert.equal(sessions, 63);
    assert.equal(comparableWindows, period.dates.length - sessions);
    assert.deepEqual(windows.map(window => window.day), period.dates.slice(sessions));
    let independentlyLower = 0;
    for (const [index, window] of windows.entries()) {
      const [optimizedRisk, equalRisk] = [optimized, equal].map(book => {
        const changes = [];
        for (let i = index + 1; i <= index + sessions; i++) changes.push(book.nav[i] / book.nav[i - 1] - 1);
        const sumOfSquares = total(changes.map(change => change ** 2));
        const variance = (sumOfSquares - total(changes) ** 2 / sessions) / (sessions - 1);
        return Math.sqrt(Math.max(0, variance) * 252);
      });
      close(window.optimizedVolatility, optimizedRisk, 1e-12);
      close(window.equalVolatility, equalRisk, 1e-12);
      if (equalRisk - optimizedRisk > 1e-12) independentlyLower++;
    }
    assert.equal(lowerRiskWindows, independentlyLower);
  }
});

test('rolling risk shows when the lower-risk strategy changes and excludes ties', () => {
  const sessions = policy.rollingRiskSessions;
  const dates = model.dates.slice(0, 2 * sessions + 1);
  const optimized = [100];
  const equal = [100];
  for (let i = 1; i < dates.length; i++) {
    const sign = i % 2 ? 1 : -1;
    optimized.push(optimized.at(-1) * (i > sessions ? 1 + sign * .04 : 1));
    equal.push(equal.at(-1) * (i <= sessions ? 1 + sign * .01 : 1));
  }
  const trend = optimizerRollingRisk55(dates, optimized, equal);
  assert(trend.windows[0].optimizedVolatility < trend.windows[0].equalVolatility);
  assert(trend.windows.at(-1).optimizedVolatility > trend.windows.at(-1).equalVolatility);
  assert(trend.lowerRiskWindows > 0 && trend.lowerRiskWindows < trend.comparableWindows);
  assert.equal(optimizerRollingRisk55(dates, equal, equal).lowerRiskWindows, 0);
  assert.equal(optimizerRollingRisk55(dates.slice(0, 10), optimized.slice(0, 10), equal.slice(0, 10)).comparableWindows, 0);
});

test('the evaluation is deterministic and retains the risk and return trade-off', () => {
  assert.deepEqual(optimizerValidation55(model), report);
  const [optimized, equal] = report.evaluation.books;
  const expected = source.data_fixture === 'synthetic-market-v1'
    ? [.11003054, .14628597, -.08393834, -.13318399, .56557931, .97316119]
    : [.33051061, .39667587, -.37861399, -.42924609, 1.19086074, 3.55943699];
  const actual = [optimized.stats.vol, equal.stats.vol, optimized.stats.dd,
    equal.stats.dd, optimized.stats.total, equal.stats.total];
  actual.forEach((value, index) => close(value, expected[index], 1e-6));
  assert(optimized.cost > equal.cost);
});

test('the latest optimizer vintage uses exactly the final bundled window', () => {
  const latest = optimizerLatest55(source);
  assert.equal(latest.signal, source.history.at(-1)[0]);
  assert.equal(latest.estimateStart, source.history.at(-policy.lookback)[0]);
  assert.deepEqual(latest.tickers, source.names.slice(0, 10));
  assert.deepEqual(Object.values(latest.allocation), latest.weights);
  assert.deepEqual(optimizerLatest55({...source, history: source.history.slice(-policy.lookback - 1)}), latest);
  independentRisk(latest);
});
