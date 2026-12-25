"""Independent skfolio audit of Axiom's monthly policy on synthetic returns."""

import json
from pathlib import Path
import subprocess
import unittest

import numpy as np
import pandas as pd
from skfolio.model_selection import WalkForward
from skfolio.moments import EmpiricalCovariance
from skfolio.optimization import MeanRisk, ObjectiveFunction
from skfolio.prior import EmpiricalPrior
from skfolio import RiskMeasure


LOOKBACK = 126
SHRINKAGE = .20
CAP = .35
FEE_RATE = .0005
MONTHS = ("2026-01", "2026-06")
APP = Path(__file__).resolve().parent

JS_REPORT = r"""
const fs = require('node:fs');
require('./optimizer.js');
const payload = JSON.parse(fs.readFileSync(0, 'utf8'));
const load = new Function(
  ['engine.js', 'factors.js', 'optimizer-validation.js']
    .map(file => fs.readFileSync(file, 'utf8')).join('\n') +
  '\nreturn optimizerPeriod55;'
);
const run = load();
process.stdout.write(JSON.stringify(run({dates: payload.dates, R: payload.returns}, ...payload.months)));
"""


class AxiomCovariance(EmpiricalCovariance):
    def fit(self, X, y=None, **fit_params):
        super().fit(X, y, **fit_params)
        sample = self.covariance_
        # The policy keeps each asset variance and shrinks cross-asset covariance.
        self.covariance_ = (1 - SHRINKAGE) * sample + SHRINKAGE * np.diag(np.diag(sample))
        return self


def synthetic_returns():
    dates = pd.bdate_range("2025-01-01", "2026-06-30")
    dates = dates.drop(pd.to_datetime(["2026-01-01", "2026-05-01"]))
    random = np.random.default_rng(125)
    returns = (
        random.normal(size=(len(dates), 10)) * np.linspace(.003, .022, 10)
        + random.normal(0, .007, (len(dates), 1)) * np.linspace(.1, 1, 10)
    )
    returns[0] = 0  # Equivalent to the price anchor in Axiom's browser input.
    # A large January fill-day move makes an early application visible in NAV.
    returns[dates.get_loc("2026-01-02")] += np.linspace(-.25, .30, 10)
    return pd.DataFrame(returns, index=dates)


class OptimizerReference(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        calendar = synthetic_returns()
        payload = {"dates": calendar.index.strftime("%Y-%m-%d").tolist(),
                   "returns": calendar.to_numpy().tolist(), "months": MONTHS}
        result = subprocess.run(
            ["node", "-e", JS_REPORT], cwd=APP, input=json.dumps(payload),
            text=True, capture_output=True, check=True, timeout=20,
        )
        cls.output = json.loads(result.stdout)
        cls.returns = calendar.iloc[1:]  # 126 genuine returns, excluding the anchor.
        splitter = WalkForward(test_size=1, train_size=LOOKBACK, purged_size=1)
        cls.folds = {cls.returns.index[test[0] - 1].strftime("%Y-%m-%d"): (train, test)
                     for train, test in splitter.split(cls.returns)}
        cls.weights = {}
        cls.covariances = {}
        for decision in cls.output["decisions"]:
            train, _ = cls.folds[decision["fill"]]
            window = cls.returns.iloc[train]
            solver = MeanRisk(
                objective_function=ObjectiveFunction.MINIMIZE_RISK,
                risk_measure=RiskMeasure.VARIANCE, min_weights=0, max_weights=CAP, budget=1,
                prior_estimator=EmpiricalPrior(covariance_estimator=AxiomCovariance(ddof=1, nearest=False)),
                scale_objective=100_000,
                solver_params={"tol_gap_abs": 1e-10, "tol_gap_rel": 1e-10, "tol_feas": 1e-10},
            ).fit(window)
            cls.weights[decision["fill"]] = solver.weights_
            cls.covariances[decision["fill"]] = solver.prior_estimator_.return_distribution_.covariance

    def test_monthly_fill_is_purged_after_126_training_returns(self):
        period = self.returns.loc[MONTHS[0]:MONTHS[1]]
        first_of_month = period.index[~period.index.to_period("M").duplicated()]
        decisions = self.output["decisions"]
        self.assertEqual([row["fill"] for row in decisions], first_of_month.strftime("%Y-%m-%d").tolist())
        for row in decisions:
            with self.subTest(fill=row["fill"]):
                train, test = self.folds[row["fill"]]
                first = self.returns.index[train[0]].strftime("%Y-%m-%d")
                signal = self.returns.index[train[-1]].strftime("%Y-%m-%d")
                self.assertEqual((row["estimateStart"], row["estimateEnd"], row["signal"]), (first, signal, signal))
                self.assertEqual(len(train), LOOKBACK)
                self.assertEqual(row["observations"], LOOKBACK)
                self.assertEqual(train[-1] + 2, test[0])

    def test_independent_capped_solution_matches_browser_weights_and_risk(self):
        for row in self.output["decisions"]:
            with self.subTest(fill=row["fill"]):
                weights = self.weights[row["fill"]]
                covariance = self.covariances[row["fill"]]
                np.testing.assert_allclose(row["weights"], weights, rtol=0, atol=2e-6)
                self.assertAlmostEqual(sum(weights), 1.0, places=8)
                self.assertTrue(np.all(weights >= -1e-9) and np.all(weights <= CAP + 1e-9))
                reference_volatility = np.sqrt(252 * float(weights @ covariance @ weights))
                self.assertAlmostEqual(row["estimatedVolatility"], reference_volatility, places=7)

    def test_entry_is_funded_at_fill_and_earns_the_first_subsequent_return(self):
        first = self.output["decisions"][0]
        _, test = self.folds[first["fill"]]
        priced_day = self.returns.index[test[0]].strftime("%Y-%m-%d")
        market_return = self.returns.iloc[test[0]].to_numpy()
        dates = self.output["dates"]
        self.assertEqual(dates[1:3], [first["fill"], priced_day])
        initial = 100_000 / (1 + FEE_RATE)
        for book, weights in zip(self.output["books"], (self.weights[first["fill"]], np.full(10, .1))):
            with self.subTest(book=book["id"]):
                self.assertAlmostEqual(book["nav"][1], initial, places=7)
                expected = initial * (1 + float(weights @ market_return))
                self.assertAlmostEqual(book["nav"][2], expected, delta=.02)
