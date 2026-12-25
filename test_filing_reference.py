"""Offline check across an original XBRL instance and SEC Company Facts shapes."""

from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import Axiom_125 as app


CIK = 9999999
ORIGINAL = "0009999999-26-000001"
AMENDMENT = "0009999999-26-000002"
QUARTERLY = "0009999999-26-000003"
YEAR_START, YEAR_END, FILED = "2025-01-01", "2025-12-31", "2026-02-25"
QUARTER_START, AMENDED_AT = "2025-10-01", "2026-05-20"
REVENUE = "RevenueFromContractWithCustomerExcludingAssessedTax"

# Synthetic filing instance. No remote schema, keys, or real issuer data.
ORIGINAL_XBRL = f"""<?xml version="1.0" encoding="UTF-8"?>
<xbrli:xbrl xmlns:xbrli="http://www.xbrl.org/2003/instance"
    xmlns:iso4217="http://www.xbrl.org/2003/iso4217"
    xmlns:us-gaap="http://fasb.org/us-gaap/2025">
  <xbrli:context id="fy">
    <xbrli:entity><xbrli:identifier scheme="http://www.sec.gov/CIK">{CIK:010d}</xbrli:identifier></xbrli:entity>
    <xbrli:period><xbrli:startDate>{YEAR_START}</xbrli:startDate><xbrli:endDate>{YEAR_END}</xbrli:endDate></xbrli:period>
  </xbrli:context>
  <xbrli:context id="q4">
    <xbrli:entity><xbrli:identifier scheme="http://www.sec.gov/CIK">{CIK:010d}</xbrli:identifier></xbrli:entity>
    <xbrli:period><xbrli:startDate>{QUARTER_START}</xbrli:startDate><xbrli:endDate>{YEAR_END}</xbrli:endDate></xbrli:period>
  </xbrli:context>
  <xbrli:context id="year-end">
    <xbrli:entity><xbrli:identifier scheme="http://www.sec.gov/CIK">{CIK:010d}</xbrli:identifier></xbrli:entity>
    <xbrli:period><xbrli:instant>{YEAR_END}</xbrli:instant></xbrli:period>
  </xbrli:context>
  <xbrli:unit id="usd"><xbrli:measure>iso4217:USD</xbrli:measure></xbrli:unit>
  <xbrli:unit id="eur"><xbrli:measure>iso4217:EUR</xbrli:measure></xbrli:unit>
  <xbrli:unit id="usd-per-share">
    <xbrli:divide>
      <xbrli:unitNumerator><xbrli:measure>iso4217:USD</xbrli:measure></xbrli:unitNumerator>
      <xbrli:unitDenominator><xbrli:measure>xbrli:shares</xbrli:measure></xbrli:unitDenominator>
    </xbrli:divide>
  </xbrli:unit>
  <us-gaap:{REVENUE} contextRef="fy" unitRef="usd" decimals="0">1040000</us-gaap:{REVENUE}>
  <us-gaap:{REVENUE} contextRef="q4" unitRef="usd" decimals="0">250000</us-gaap:{REVENUE}>
  <us-gaap:{REVENUE} contextRef="fy" unitRef="eur" decimals="0">975000</us-gaap:{REVENUE}>
  <us-gaap:OperatingIncomeLoss contextRef="fy" unitRef="usd" decimals="0">156000</us-gaap:OperatingIncomeLoss>
  <us-gaap:NetCashProvidedByUsedInOperatingActivities contextRef="fy" unitRef="usd" decimals="0">200000</us-gaap:NetCashProvidedByUsedInOperatingActivities>
  <us-gaap:PaymentsToAcquirePropertyPlantAndEquipment contextRef="fy" unitRef="usd" decimals="0">55000</us-gaap:PaymentsToAcquirePropertyPlantAndEquipment>
  <us-gaap:Assets contextRef="year-end" unitRef="usd" decimals="0">3025000</us-gaap:Assets>
  <us-gaap:EarningsPerShareDiluted contextRef="fy" unitRef="usd-per-share" decimals="2">2.35</us-gaap:EarningsPerShareDiluted>
</xbrli:xbrl>
"""


def company_facts_fixture():
    # Independently shaped JSON response with a later amendment, an interim
    # filing, and wrong-duration or wrong-currency rows in the original filing.
    def row(value, **overrides):
        return {"accn": ORIGINAL, "start": YEAR_START, "end": YEAR_END,
                "filed": FILED, "form": "10-K", "val": value, **overrides}

    def metric(value, unit="USD", **overrides):
        return {"units": {unit: [row(value, **overrides)]}}

    assets = row(3025000)
    del assets["start"]
    gaap = {
        REVENUE: {"units": {
            "USD": [
                row(1900000, accn=AMENDMENT, form="10-K/A", filed=AMENDED_AT),
                row(450000, accn=QUARTERLY, form="10-Q", filed="2026-04-24",
                    start="2026-01-01", end="2026-03-31"),
                row(250000, start=QUARTER_START),
                row(1040000),
            ],
            "EUR": [row(975000)],
        }},
        "OperatingIncomeLoss": metric(156000),
        "NetCashProvidedByUsedInOperatingActivities": metric(200000),
        "PaymentsToAcquirePropertyPlantAndEquipment": metric(55000),
        "Assets": {"units": {"USD": [row(2900000, start=QUARTER_START), assets]}},
        "EarningsPerShareDiluted": {"units": {"USD": [row(235)], "USD/shares": [row(2.35)]}},
    }
    submissions = {"cik": str(CIK), "filings": {"recent": {
        "form": ["10-K/A", "10-Q", "10-K"],
        "accessionNumber": [AMENDMENT, QUARTERLY, ORIGINAL],
        "reportDate": [YEAR_END, "2026-03-31", YEAR_END],
        "filingDate": [AMENDED_AT, "2026-04-24", FILED],
    }}}
    return submissions, {"cik": CIK, "facts": {"us-gaap": gaap}}


class FilingReference(unittest.TestCase):
    def test_original_annual_figures_match_independent_xbrl_parser(self):
        with TemporaryDirectory() as directory:
            local = Path(directory)
            filing = local / f"{ORIGINAL}.xml"
            filing.write_text(ORIGINAL_XBRL, encoding="utf-8")
            with patch.dict("os.environ", {
                "EDGAR_LOCAL_DATA_DIR": str(local / "data"),
                "EDGAR_CACHE_DIR": str(local / "cache"),
            }), patch("socket.socket.connect", side_effect=AssertionError("The filing fixture is offline.")):
                from edgar.xbrl import XBRL

                xbrl = XBRL.from_files(instance_file=filing)
                self.assertEqual(
                    {context.entity["identifier"] for context in xbrl.contexts.values()},
                    {str(CIK).zfill(10)},
                )
                rows = xbrl.facts.query().to_dataframe().to_dict("records")

        submissions, company_facts = company_facts_fixture()
        results = app.annual12(submissions, company_facts, "2026-06-01")
        self.assertEqual(len(results), 1)
        annual = results[0]
        self.assertEqual((annual["accession"], annual["period"], annual["filed"]), (ORIGINAL, YEAR_END, FILED))
        self.assertTrue(annual["url"].endswith(f"/{ORIGINAL.replace('-', '')}/{ORIGINAL}-index.htm"))
        metrics = annual["metrics"]
        for label, concept, expression, sec_unit, period_type in (
            ("revenue", REVENUE, "iso4217:USD", "USD", "duration"),
            ("operating_income", "OperatingIncomeLoss", "iso4217:USD", "USD", "duration"),
            ("operating_cash_flow", "NetCashProvidedByUsedInOperatingActivities", "iso4217:USD", "USD", "duration"),
            ("capex", "PaymentsToAcquirePropertyPlantAndEquipment", "iso4217:USD", "USD", "duration"),
            ("assets", "Assets", "iso4217:USD", "USD", "instant"),
            ("diluted_eps", "EarningsPerShareDiluted", "iso4217:USD/xbrli:shares", "USD/shares", "duration"),
        ):
            with self.subTest(metric=label):
                originals = [
                    row for row in rows
                    if row["concept"] == f"us-gaap:{concept}" and row["period_type"] == period_type
                    and xbrl.units[row["unit_ref"]]["definition"]["expression"] == expression
                    and (
                        (row["period_start"], row["period_end"]) == (YEAR_START, YEAR_END)
                        if period_type == "duration" else row["period_instant"] == YEAR_END
                    )
                ]
                self.assertEqual(len(originals), 1)
                self.assertEqual(metrics[label], {
                    "value": originals[0]["numeric_value"], "unit": sec_unit, "tag": concept,
                })
        self.assertAlmostEqual(metrics["operating_margin"]["value"], .15)
        self.assertEqual(metrics["fcf"]["value"], 145000)
