const optimizerPolicy55 = Object.freeze({
  lookback: 126,
  shrinkage: .20,
  cap: .35,
  costBp: 5,
  seed: 100000,
  rollingRiskSessions: 63,
  referenceFrom: '2020-01',
  referenceTo: '2022-12',
  evaluationFrom: '2023-01',
  evaluationTo: '2026-11',
});

function optimizerDecision55(dates, returns, signalIndex) {
  const {lookback, shrinkage, cap} = optimizerPolicy55;
  const start = signalIndex - lookback + 1;
  if (start < 1) throw Error('The optimizer requires 126 completed daily returns.');
  const window = returns.slice(start, signalIndex + 1).map(row => row.slice(0, all10.length));
  const signal = dates[signalIndex];
  const {covariance, observations} = AxiomOptimizer.estimate(window, {shrinkage});
  const {weights, annualizedVolatility, kktGap, kktTolerance} = AxiomOptimizer.solve(covariance, {cap});
  const optimized = AxiomOptimizer.explain(covariance, weights, {cap});
  const equal = AxiomOptimizer.explain(covariance, all10.map(() => 1 / all10.length), {cap});
  return {
    signal, estimateAnchor: dates[start - 1], estimateStart: dates[start], estimateEnd: signal, observations,
    estimatedVolatility: annualizedVolatility, estimatedEqualVolatility: equal.annualizedVolatility,
    weights, assets: optimized.assets, kktGap, kktTolerance,
  };
}

function optimizerRollingRisk55(dates, optimized, equal) {
  const {rollingRiskSessions: sessions} = optimizerPolicy55;
  const returns = [optimized, equal].map(values =>
    values.slice(1).map((value, index) => value / values[index] - 1),
  );
  const windows = dates.slice(sessions).map((day, start) => {
    const [optimizedVolatility, equalVolatility] = returns.map(series =>
      sd(series.slice(start, start + sessions)) * Math.sqrt(252),
    );
    return {day, optimizedVolatility, equalVolatility};
  });
  // Treat floating-point ties as equal.
  const lowerRiskWindows = windows.filter(window =>
    window.optimizedVolatility + 1e-12 < window.equalVolatility,
  ).length;
  return {sessions, windows, lowerRiskWindows, comparableWindows: windows.length};
}

function optimizerPeriod55(model, from, to) {
  const {dates, R: returns} = model;
  const first = dates.findIndex(day => day.slice(0, 7) === from);
  const last = dates.findLastIndex(day => day.slice(0, 7) === to);
  if (first < optimizerPolicy55.lookback + 1 || last <= first) {
    throw Error('The bundled daily prices do not cover the optimizer study dates.');
  }
  const equal = all10.map(() => 1 / all10.length);
  const decisions = [];
  const books = [['minimum-variance', 'Minimum variance'], ['equal-weight', 'Equal weight']].map(([id, label]) => ({
    id, label, nav: [optimizerPolicy55.seed], positions: all10.map(() => 0), cost: 0, traded: 0, turnover: 0,
  }));
  for (let i = first; i <= last; i++) {
    const day = dates[i];
    const rebalance = day.slice(0, 7) !== dates[i - 1].slice(0, 7);
    const decision = rebalance ? {...optimizerDecision55(dates, returns, i - 1), fill: day, fees: [], turnover: []} : null;
    for (const [index, book] of books.entries()) {
      // Positions from the prior close earn today's return before the new close orders.
      book.positions = book.positions.map((position, k) => position * (1 + returns[i][k]));
      if (decision) {
        const wealth = i === first ? optimizerPolicy55.seed : sum(book.positions);
        const weights = index === 0 ? decision.weights : equal;
        const {positions, traded, fee} = fundAllocation55(book.positions, wealth, weights, optimizerPolicy55.costBp);
        book.positions = positions;
        book.traded += traded;
        book.cost += fee;
        book.turnover += traded / wealth;
        decision.fees.push(fee);
        decision.turnover.push(traded / wealth);
      }
      book.nav.push(sum(book.positions));
    }
    if (decision) decisions.push(decision);
  }

  const observedDates = dates.slice(first - 1, last + 1);
  const equalValues = books[1].nav;
  const results = books.map(({positions, ...book}) => ({...book, stats: stats(book.nav, equalValues, observedDates)}));
  const rollingRisk = optimizerRollingRisk55(observedDates, books[0].nav, equalValues);
  const years = [...new Set(observedDates.slice(1).map(day => day.slice(0, 4)))].map(year => {
    const start = observedDates.findIndex((day, i) => i > 0 && day.startsWith(year));
    const end = observedDates.findLastIndex(day => day.startsWith(year)) + 1;
    const yearDates = observedDates.slice(start - 1, end);
    const yearEqual = equalValues.slice(start - 1, end);
    const yearDecisions = decisions.filter(decision => decision.fill.startsWith(year));
    const yearBooks = results.map(({id, label, nav}, i) => ({
      id, label,
      stats: stats(nav.slice(start - 1, end), yearEqual, yearDates),
      cost: sum(yearDecisions.map(decision => decision.fees[i])),
      turnover: sum(yearDecisions.map(decision => decision.turnover[i])),
    }));
    return {year, dates: yearDates, books: yearBooks};
  });
  return {from, to, dates: observedDates, books: results, decisions, years, rollingRisk};
}

function optimizerValidation55(model) {
  const policy = optimizerPolicy55;
  return {
    policy,
    reference: optimizerPeriod55(model, policy.referenceFrom, policy.referenceTo),
    evaluation: optimizerPeriod55(model, policy.evaluationFrom, policy.evaluationTo),
  };
}
