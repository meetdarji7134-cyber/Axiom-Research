const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const {join} = require('node:path');
const {estimate, solve, explain} = require('./optimizer.js');

const close = (a, b, tolerance = 1e-8) => assert.ok(Math.abs(a - b) <= tolerance, `${a} should be within ${tolerance} of ${b}`);
const expectWeights = (actual, expected) => expected.forEach((value, i) => close(actual[i], value));
const sum = xs => xs.reduce((total, x) => total + x, 0);

test('sample covariance keeps variances and shrinks the cross-term', () => {
  const result = estimate([[1, 2], [2, 0], [3, 1]]);
  assert.equal(result.observations, 3);
  assert.equal(result.shrinkage, .2);
  assert.deepEqual(result.covariance, [[1, -.4], [-.4, 1]]);
  assert.deepEqual(estimate([[1, 2], [2, 0], [3, 1]], {shrinkage: 1}).covariance, [[1, -0], [-0, 1]]);
});

test('minimum variance allocates residual weight in inverse proportion to variance', () => {
  const variances = [1, 4, 9, 16];
  const covariance = variances.map((variance, i) => variances.map((_, j) => i === j ? variance : 0));
  const result = solve(covariance);
  expectWeights(result.weights, [.35, .35, .192, .108]);
  close(result.variance, .35**2 + 4*.35**2 + 9*.192**2 + 16*.108**2);
  assert.ok(result.converged && result.kktGap <= result.kktTolerance);
  const explanation = explain(covariance, result.weights);
  assert.deepEqual(explanation.assets.map(asset => asset.constraint), ['maximum', 'maximum', 'interior', 'interior']);
  assert.deepEqual(explanation.assets.map(asset => asset.marginalDirection), ['below', 'below', 'level', 'level']);
});

test('equally volatile but correlated assets receive smaller weights', () => {
  const covariance = [[1, .9, 0, 0], [.9, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  const result = solve(covariance);
  expectWeights(result.weights, [1/5.8, 1/5.8, 1.9/5.8, 1.9/5.8]);
  const explanation = explain(covariance, result.weights);
  assert.deepEqual(explanation.assets.map(asset => asset.marginalDirection), Array(4).fill('level'));
  close(sum(explanation.assets.map(asset => asset.varianceContribution)), result.variance);
  close(sum(explanation.assets.map(asset => asset.riskShare)), 1);
});

test('a redundant asset can be excluded without removing it from the universe', () => {
  const covariance = [[1, 0, 2], [0, 1, 2], [2, 2, 10]];
  const result = solve(covariance, {cap: .6});
  expectWeights(result.weights, [.5, .5, 0]);
  const explanation = explain(covariance, result.weights, {cap: .6});
  const asset = explanation.assets[2];
  assert.equal(asset.constraint, 'minimum');
  assert.equal(asset.marginalDirection, 'above');
  close(asset.varianceContribution, 0);
});

test('risk shares preserve negative diversification contributions', () => {
  const result = explain([[1, -1.5], [-1.5, 4]], [.5, .5], {cap: .6});
  assert.ok(result.assets[0].portfolioCorrelation < 0);
  close(result.assets[0].riskShare, -.25);
  close(result.assets[1].riskShare, 1.25);
  close(result.variance, .5);
});

test('flat and fully capped problems have well-defined feasible outcomes', () => {
  const zero = [[0, 0], [0, 0]];
  const result = solve(zero, {cap: .5});
  expectWeights(result.weights, [.5, .5]);
  assert.equal(result.variance, 0);
  assert.equal(explain(zero, result.weights, {cap: .5}).assets[0].riskShare, null);
  const rankOne = [[1, 2], [2, 4]];
  expectWeights(solve(rankOne, {cap: .8}).weights, [.8, .2]);
});

test('the solver rejects malformed or nonconvex inputs explicitly', () => {
  assert.throws(() => estimate([[.01, .02], [.01]]), /date-aligned/);
  assert.throws(() => estimate([[.01], [.02]], {shrinkage: -1}), /shrinkage/);
  assert.throws(() => solve([[1, 0], [0, 1]]), /fully invested/);
  assert.throws(() => solve([[1, 0], [.1, 1]], {cap: 1}), /symmetric/);
  assert.throws(() => solve([[1, 2], [2, 1]], {cap: 1}), /semidefinite/);
  assert.throws(() => solve([[1, NaN], [0, 1]], {cap: 1}), /finite, square/);
  assert.throws(() => explain([[1, 0], [0, 1]], [.8, .2], {cap: .6}), /position cap/);
});

test('historical 126-session estimates match the Factor Lab covariance inputs', () => {
  const read = name => fs.readFileSync(join(__dirname, name), 'utf8');
  const {data55} = new Function(read('engine.js') + '\n' + read('factors.js') + '\nreturn {data55}')();
  const {R, plan} = data55(JSON.parse(read('snapshot.json')));
  assert.ok(plan.size > 50);
  for (const [index, frame] of plan) {
    const observed = R.slice(index - 126, index).map(row => row.slice(0, 10));
    assert.equal(observed.length, 126);
    const result = estimate(observed);
    assert.deepEqual(result.covariance, frame.cov);
    const optimal = solve(result.covariance);
    close(sum(optimal.weights), 1, 1e-12);
    assert.ok(optimal.weights.every(weight => weight >= 0 && weight <= .35 + 1e-12));
    assert.ok(optimal.kktGap <= optimal.kktTolerance);
    assert.ok(optimal.variance <= explain(result.covariance, Array(10).fill(.1)).variance + 1e-14);
  }
});
