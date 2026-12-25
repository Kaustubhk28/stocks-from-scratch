"""Downloads each company's reported numbers from the SEC and loads them into DuckDB."""
import csv
import json
import os
import pathlib
import sys
import time
import urllib.request

import duckdb

HERE = pathlib.Path(__file__).parent
RAW = pathlib.Path(os.environ.get("RAW_DIR", HERE / "raw"))
COMPANIES = json.loads((HERE / "companies.json").read_text(encoding="utf-8"))
URL = "https://data.sec.gov/api/xbrl/companyfacts/CIK{:010d}.json"

# Companies have used different labels for total sales over the years, and some use two at once.
SALES = [
    "Revenues",
    "RevenuesNetOfInterestExpense",
    "RevenueFromContractWithCustomerExcludingAssessedTax",
    "SalesRevenueNet",
    "SalesRevenueGoodsNet",
]
PROFIT = ["NetIncomeLoss", "ProfitLoss"]
MEASURES = {
    "sales": ("USD", SALES),
    "profit": ("USD", PROFIT),
    "profit per share": ("USD/shares", ["EarningsPerShareDiluted"]),
    "shares": ("shares", ["WeightedAverageNumberOfDilutedSharesOutstanding"]),
}


def download():
    RAW.mkdir(exist_ok=True)
    for ticker, (_, cik) in COMPANIES.items():
        request = urllib.request.Request(URL.format(cik), headers={"User-Agent": "company-filings-research/0.1"})
        with urllib.request.urlopen(request, timeout=60) as reply:
            (RAW / f"{ticker}.json").write_bytes(reply.read())
        time.sleep(0.2)  # The SEC allows 10 requests a second


def rows():
    for ticker in COMPANIES:
        facts = json.loads((RAW / f"{ticker}.json").read_text(encoding="utf-8"))["facts"]["us-gaap"]
        for measure, (unit, labels) in MEASURES.items():
            for label, r in ((label, r) for label in labels for r in facts.get(label, {}).get("units", {}).get(unit, [])):
                if "start" in r:
                    yield (ticker, measure, label, r["start"], r["end"], r["val"], r["accn"], r["form"], r["filed"])


def load(fresh=False):
    if fresh or not all((RAW / f"{t}.json").exists() for t in COMPANIES):
        download()
    with open(RAW / "facts.csv", "w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows(rows())
    db = duckdb.connect()
    db.execute("""create table facts (ticker text, measure text, label text, start_day date, end_day date,
                  value double, filing text, form text, filed date)""")
    db.execute("copy facts from '" + (RAW / "facts.csv").as_posix() + "'")
    return db


if __name__ == "__main__":
    for row in load("--fresh" in sys.argv).execute("select ticker, count(*), max(filed) from facts group by 1 order by 1").fetchall():
        print(*row)
