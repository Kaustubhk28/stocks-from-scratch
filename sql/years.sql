-- Each business year: the number as first reported, and as last reported.
create or replace table years as
with year_ends as (
    -- Amazon's quarterly reports also give 12-month totals, so only annual reports decide when a year ends.
    select distinct ticker, end_day from reported where quarters = 4 and form in ('10-K', '10-K/A')
),
versions as (
    select r.* from reported r join year_ends using (ticker, end_day) where r.quarters = 4
)
select
    ticker, measure, end_day,
    arg_min(value, (filed, filing)) as first_value,
    min(filed) as first_filed,
    arg_max(value, (filed, filing)) as value,
    -- Filings with data start in 2009, so the first one we have isn't always the original.
    min(filed) - end_day < 120 as first_is_original
from versions
group by ticker, measure, end_day;
