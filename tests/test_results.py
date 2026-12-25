"""Checks the numbers against known results, and the rules that every company should follow."""
import datetime
import pathlib
import re
import sys

import pytest

sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from build import COMPANIES, build, yearly  # noqa: E402


@pytest.fixture(scope="session")
def built():
    return build()


@pytest.fixture(scope="session")
def db(built):
    return built[0]


def one(db, sql):
    return db.execute(sql).fetchone()[0]


# From the companies' own announcements, in billions of dollars. Each is a last quarter, so it has to be worked out.
@pytest.mark.parametrize("ticker, end, sales, profit", [
    ("AAPL", "2024-09-28", 94.930, 14.736),
    ("MSFT", "2024-06-30", 64.727, 22.036),
    ("NVDA", "2025-01-26", 39.331, 22.091),
    ("WMT", "2025-01-31", 180.554, 5.254),
])
def test_last_quarters(db, ticker, end, sales, profit):
    got = dict(db.execute("select measure, value / 1e9 from quarters where ticker = ? and end_day = ?", [ticker, end]).fetchall())
    assert got == pytest.approx({"sales": sales, "profit": profit}, abs=0.001)


def test_total_sales_not_a_part(db):
    sales = dict(db.execute("select ticker, value / 1e9 from years where measure = 'sales' and year(end_day) = 2021").fetchall())
    assert sales["MA"] == pytest.approx(18.884)  # After rebates, not the $29.8 billion before them
    assert sales["BRK-B"] == pytest.approx(276.094, abs=0.3)  # With insurance


def test_first_and_latest_numbers(db):
    first, now = db.execute("""select first_value / 1e9, value / 1e9 from years
        where ticker = 'JNJ' and measure = 'sales' and end_day = '2023-01-01'""").fetchone()
    assert (first, now) == pytest.approx((94.943, 79.990))


def test_no_missing_or_repeated_years(db):
    for ticker in COMPANIES:
        for measure in ("sales", "profit"):
            days = [d for d, in db.execute("select end_day from years where ticker = ? and measure = ? order by 1", [ticker, measure]).fetchall()]
            assert len(days) >= 10, (ticker, measure)
            assert all(350 <= (b - a).days <= 380 for a, b in zip(days, days[1:])), (ticker, measure)


def test_no_missing_recent_quarters(db):
    for ticker in COMPANIES:
        for measure in ("sales", "profit"):
            found = db.execute("""select end_day, growth from quarters where ticker = ? and measure = ?
                order by 1 desc limit 12""", [ticker, measure]).fetchall()
            days = [d for d, _ in found]
            assert len(days) == 12 and all(80 <= (a - b).days <= 105 for a, b in zip(days, days[1:])), (ticker, measure)
            assert all(growth is not None for _, growth in found), (ticker, measure)


def test_quarters_add_up_to_the_year(db):
    # Companies sometimes adjust a quarter later, so allow 3%. A wrong label or a missing quarter is out by far more.
    wrong = db.execute("""
        select y.ticker, y.measure, y.end_day, y.first_value, y.value, sum(q.value) as four_quarters
        from years y join quarters q on q.ticker = y.ticker and q.measure = y.measure and q.end_day between y.end_day - 300 and y.end_day
        where y.end_day > current_date - 1200
        group by all
        having count(*) <> 4 or least(abs(sum(q.value) - y.first_value), abs(sum(q.value) - y.value)) > 0.03 * abs(y.value)""").fetchall()
    assert not wrong


def test_sales_are_positive_and_companies_are_up_to_date(db):
    assert one(db, "select count(*) from years where measure = 'sales' and value <= 0") == 0
    for ticker, latest in db.execute("select ticker, max(end_day) from quarters group by 1").fetchall():
        assert (datetime.date.today() - latest).days < 200, ticker


def test_every_number_written_on_the_page(db):
    """The page marks each real number with where it came from, such as <data value="AAPL|sales|year|2026-09-26">."""
    page = (pathlib.Path(__file__).parents[1] / "index.html").read_text(encoding="utf-8")
    tags = re.findall(r'<data value="([^"]+)">([^<]+)</data>', page)
    assert len(tags) == page.count("<data ") > 5
    found = {}
    for where, text in tags:
        ticker, measure, period, end = where.split("|")
        if measure == "shares":
            assert text == f"{yearly(db, ticker, measure, end) / 1e9:.1f} billion", where
        else:
            number, = db.execute(f"select value from {period}s where ticker = ? and measure = ? and end_day = ?", [ticker, measure, end]).fetchone()
            assert text == f"${number / 1e9:,.1f} billion", where
            found[ticker, measure] = number
    # The opening question: Walmart sold 14 times as much as Coca-Cola and made 1.2 times the profit
    assert round(found["WMT", "sales"] / found["KO", "sales"]) == 14 and "sold 14 times as much" in page
    assert round(found["WMT", "profit"] / found["KO", "profit"], 1) == 1.2 and "data-right>1.2 times" in page


def test_example_prices():
    """The price report's example has no repeated, missing or out-of-order days."""
    lines = (pathlib.Path(__file__).parent.parent / "example-prices.csv").read_text().split()
    rows = [line.split(",") for line in lines[1:]]
    days = [datetime.date.fromisoformat(day) for day, _ in rows]
    assert lines[0] == "Date,Close"
    assert days == sorted(set(days))
    assert max(b - a for a, b in zip(days, days[1:])) <= datetime.timedelta(days=5)
    assert (days[-1] - days[0]).days > 5 * 365
    assert all(float(price) > 0 for _, price in rows)
