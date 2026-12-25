;(() => {
  'use strict';

  const sessionsPerYear = 252;
  const weightTolerance = 1e-12;
  const optimalityTolerance = 1e-10;
  const maxIterations = 20000;
  const sum = xs => xs.reduce((total, x) => total + x, 0);
  const dot = (xs, ys) => xs.reduce((total, x, i) => total + x * ys[i], 0);
  const annualized = variance => Math.sqrt(Math.max(0, variance)) * Math.sqrt(sessionsPerYear);

  function estimate(returns, {shrinkage = .20} = {}) {
    const width = returns?.[0]?.length;
    if (!Array.isArray(returns) || returns.length < 2 || !width || Array.from(returns).some(row =>
      !Array.isArray(row) || row.length !== width || Array.from(row).some(value => !Number.isFinite(value)))) {
      throw new TypeError('Provide at least two complete, date-aligned return rows.');
    }
    if (!Number.isFinite(shrinkage) || shrinkage < 0 || shrinkage > 1) {
      throw new RangeError('Covariance shrinkage must be between zero and one.');
    }
    const columns = returns[0].map((_, i) => returns.map(row => row[i]));
    const centered = columns.map(column => {
      const mean = sum(column) / column.length;
      return column.map(value => value - mean);
    });
    const covariance = centered.map((column, i) => centered.map((other, j) =>
      dot(column, other) / (returns.length - 1) * (i === j ? 1 : 1 - shrinkage)));
    if (covariance.some(row => row.some(value => !Number.isFinite(value)))) {
      throw new RangeError('The return observations exceed the supported numerical range.');
    }
    return {covariance, observations: returns.length, shrinkage};
  }

  function prepare(covariance, cap) {
    if (!Array.isArray(covariance) || !covariance.length || Array.from(covariance).some(row =>
      !Array.isArray(row) || row.length !== covariance.length || Array.from(row).some(value => !Number.isFinite(value)))) {
      throw new TypeError('Provide a finite, square covariance matrix.');
    }
    if (!Number.isFinite(cap) || cap < 1 / covariance.length || cap > 1) {
      throw new RangeError('The position cap must allow the portfolio to be fully invested.');
    }
    let scale = 0;
    for (const row of covariance) for (const value of row) scale = Math.max(scale, Math.abs(value));
    scale ||= 1;
    const matrix = covariance.map((row, i) => row.map((value, j) => {
      const a = value / scale;
      const b = covariance[j][i] / scale;
      if (Math.abs(a - b) > weightTolerance || (i === j && value < 0)) {
        throw new RangeError('Covariance must be symmetric with nonnegative variances.');
      }
      return (a + b) / 2;
    }));
    checkConvexity(matrix);
    return {matrix, scale};
  }

  // A Cholesky check rejects indefinite inputs and permits zero-variance directions.
  function checkConvexity(matrix) {
    const lower = matrix.map(row => row.map(() => 0));
    for (let i = 0; i < matrix.length; i++) {
      for (let j = 0; j <= i; j++) {
        let residual = matrix[i][j];
        for (let k = 0; k < j; k++) residual -= lower[i][k] * lower[j][k];
        if (i === j) {
          if (residual < -weightTolerance) throw new RangeError('Covariance must be positive semidefinite.');
          lower[i][j] = Math.sqrt(Math.max(0, residual));
        } else if (lower[j][j] > 0) {
          lower[i][j] = residual / lower[j][j];
        } else if (Math.abs(residual) > weightTolerance) {
          throw new RangeError('Covariance must be positive semidefinite.');
        }
      }
    }
  }

  // For 1/2 wᵀΣw, Σw is the gradient. At the constrained minimum no feasible
  // transfer from a high-gradient position to a low-gradient position helps.
  function transfer(weights, gradient, cap) {
    let donor = -1, receiver = -1;
    for (let i = 0; i < weights.length; i++) {
      if (weights[i] > weightTolerance && (donor === -1 || gradient[i] > gradient[donor])) donor = i;
      if (weights[i] < cap - weightTolerance && (receiver === -1 || gradient[i] < gradient[receiver])) receiver = i;
    }
    const gap = receiver === -1 ? 0 : Math.max(0, gradient[donor] - gradient[receiver]);
    return {donor, receiver, gap};
  }

  function checkWeights(weights, count, cap) {
    if (!Array.isArray(weights) || weights.length !== count || Array.from(weights).some(weight =>
      !Number.isFinite(weight) || weight < -weightTolerance || weight > cap + weightTolerance) ||
      Math.abs(sum(weights) - 1) > weightTolerance) {
      throw new RangeError('Weights must be long-only, fully invested and within the position cap.');
    }
  }

  function solve(covariance, {cap = .35} = {}) {
    const {matrix, scale} = prepare(covariance, cap);
    const weights = matrix.map(() => 1 / matrix.length);
    for (let iterations = 0; iterations <= maxIterations; iterations++) {
      const gradient = matrix.map(row => dot(row, weights));
      const {donor, receiver, gap} = transfer(weights, gradient, cap);
      if (gap <= optimalityTolerance) {
        checkWeights(weights, matrix.length, cap);
        const variance = Math.max(0, dot(weights, gradient)) * scale;
        return {weights, variance, annualizedVolatility: annualized(variance), iterations,
          kktGap: gap * scale, kktTolerance: optimalityTolerance * scale, converged: true};
      }
      if (iterations === maxIterations) break;
      const curvature = matrix[donor][donor] + matrix[receiver][receiver] - 2 * matrix[donor][receiver];
      const limit = Math.min(weights[donor], cap - weights[receiver]);
      const amount = curvature > 0 ? Math.min(limit, gap / curvature) : limit;
      weights[donor] -= amount;
      weights[receiver] += amount;
    }
    throw new Error('The minimum-variance calculation did not satisfy its optimality check.');
  }

  function explain(covariance, weights, {cap = .35} = {}) {
    const {matrix, scale} = prepare(covariance, cap);
    checkWeights(weights, matrix.length, cap);
    const gradient = matrix.map(row => dot(row, weights));
    const normalizedVariance = Math.max(0, dot(weights, gradient));
    const variance = normalizedVariance * scale;
    const {donor, receiver, gap} = transfer(weights, gradient, cap);
    const threshold = receiver < 0 || gap > optimalityTolerance
      ? null : (gradient[donor] + gradient[receiver]) / 2;
    const assets = weights.map((weight, i) => {
      const contribution = weight * gradient[i];
      const volatilityProduct = Math.sqrt(matrix[i][i]) * Math.sqrt(normalizedVariance);
      const correlation = volatilityProduct ? gradient[i] / volatilityProduct : null;
      const relativeMarginal = threshold === null ? null : gradient[i] - threshold;
      let marginalDirection = null;
      if (relativeMarginal !== null) {
        if (relativeMarginal > optimalityTolerance) marginalDirection = 'above';
        else if (relativeMarginal < -optimalityTolerance) marginalDirection = 'below';
        else marginalDirection = 'level';
      }
      return {
        weight,
        annualizedVolatility: annualized(matrix[i][i] * scale),
        marginalVariance: 2 * gradient[i] * scale,
        marginalDifference: relativeMarginal === null ? null : 2 * relativeMarginal * scale,
        marginalDirection,
        varianceContribution: contribution * scale,
        riskShare: normalizedVariance ? contribution / normalizedVariance : null,
        portfolioCorrelation: correlation === null ? null : Math.max(-1, Math.min(1, correlation)),
        constraint: weight <= weightTolerance ? 'minimum' : weight >= cap - weightTolerance ? 'maximum' : 'interior'
      };
    });
    return {variance, annualizedVolatility: annualized(variance),
      marginalThreshold: threshold === null ? null : 2 * threshold * scale, assets};
  }

  const optimizer = Object.freeze({estimate, solve, explain});
  globalThis.AxiomOptimizer = optimizer;
  if (typeof module !== 'undefined' && module.exports) module.exports = optimizer;
})();
