"""Works out every number on the page from the SEC filings, and writes them to data/results.json."""
import datetime
import json
import sys

from load import COMPANIES, HERE, load

FILING = "https://www.sec.gov/Archives/edgar/data/{}/{}/{}-index.htm"


def connect(fresh=False):
    db = load(fresh)
    for step in ("reported", "years", "quarters"):
        db.execute((HERE / "sql" / f"{step}.sql").read_text(encoding="utf-8"))
    return db


def rows(db, sql, *values):
    result = db.execute(sql, values)
    names = [c[0] for c in result.description]
    return [dict(zip(names, (v.isoformat() if isinstance(v, datetime.date) else v for v in r))) for r in result.fetchall()]


def link(ticker, filing):
    return FILING.format(COMPANIES[ticker][1], filing.replace("-", ""), filing)


def yearly(db, ticker, measure, end_day):
    """A number per share, or of shares, for one business year. None when the company doesn't report one."""
    found = db.execute("""select arg_max(value, filed) from facts where ticker = ? and measure = ? and end_day = ?
        and form = '10-K' and end_day - start_day > 350""", [ticker, measure, end_day]).fetchone()
    return found[0]


def company(db, ticker):
    years = rows(db, """
        select s.end_day, year(s.end_day - 7) as year, s.value as sales, p.value as profit,
               case when s.first_is_original then s.first_value end as first_sales
        from years s join years p using (ticker, end_day)
        where ticker = ? and s.measure = 'sales' and p.measure = 'profit' order by end_day""", ticker)
    quarters = rows(db, """
        select s.end_day, s.value as sales, round(s.growth, 5) as growth, p.value as profit, s.filing, s.filed
        from quarters s join quarters p using (ticker, end_day)
        where ticker = ? and s.measure = 'sales' and p.measure = 'profit' order by end_day""", ticker)
    newest = quarters[-1]
    report = {"link": link(ticker, newest["filing"]), "filed": newest["filed"]}
    for q in quarters:
        del q["filing"], q["filed"]
    return {
        "ticker": ticker, "name": COMPANIES[ticker][0], "years": years, "quarters": quarters, "report": report,
        "profit_per_share": yearly(db, ticker, "profit per share", years[-1]["end_day"]),
        "shares": yearly(db, ticker, "shares", years[-1]["end_day"]),
    }


def build(fresh=False):
    db = connect(fresh)
    companies = [company(db, t) for t in COMPANIES]
    results = {"companies": companies, "newest": max(c["report"]["filed"] for c in companies)}
    for c in companies:
        if len(c["years"]) < 10 or len(c["quarters"]) < 12 or c["quarters"][-1]["growth"] is None:
            raise ValueError(f"{c['name']} is missing numbers")
    return db, results


def save(results):
    out = HERE / "data"
    out.mkdir(exist_ok=True)
    (out / "results.json").write_text(json.dumps(results, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    _, results = build("--fresh" in sys.argv)
    save(results)
    for c in results["companies"]:
        q = c["quarters"][-1]
        print(f"{c['name']:20} quarter to {q['end_day']}  ${q['sales'] / 1e9:6.1f}bn  {q['growth']:+7.1%}  profit ${q['profit'] / 1e9:5.1f}bn"
              f"  filed {c['report']['filed']}  per share {c['profit_per_share']}  {len(c['quarters'])} quarters")
