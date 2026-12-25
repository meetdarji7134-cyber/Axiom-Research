"use strict";

const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
require('./optimizer.js');

const {all10, optimizerDecision55, optimizerPolicy55: policy} = new Function([
  'engine.js', 'factors.js', 'optimizer-validation.js',
].map(file => fs.readFileSync(path.join(__dirname, file), 'utf8')).join('\n') +
  '\nreturn {all10, optimizerDecision55, optimizerPolicy55};')();

function optimizerLatest55(source) {
  const {lookback} = policy;
  const closes = source.history.slice(-lookback - 1);
  const dates = closes.map(row => row[0]);
  const returns = closes.map((row, i) => all10.map(k => i ? row[k + 1] / closes[i - 1][k + 1] - 1 : 0));
  const decision = optimizerDecision55(dates, returns, dates.length - 1);
  const tickers = source.names.slice(0, all10.length);
  const allocation = Object.fromEntries(tickers.map((ticker, i) => [ticker, decision.weights[i]]));
  return {...decision, tickers, allocation};
}

if (require.main === module) {
  const source = require('./snapshot.json');
  const decision = optimizerLatest55(source);
  assert.equal(decision.signal, source.history.at(-1)[0]);
  assert.equal(decision.observations, policy.lookback);
  assert.ok(decision.kktGap <= decision.kktTolerance);
  assert.ok(decision.weights.every(weight => weight >= 0 && weight <= policy.cap + 1e-12));
  assert.ok(Math.abs(decision.weights.reduce((a, b) => a + b, 0) - 1) < 1e-12);
  process.stdout.write(JSON.stringify({
    weight_date: decision.signal,
    estimate_start: decision.estimateStart,
    training_sessions: policy.lookback,
    shrinkage: policy.shrinkage,
    cap: policy.cap,
    allocation: decision.allocation,
  }));
}

module.exports = {optimizerLatest55};
