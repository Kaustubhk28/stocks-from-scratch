-- Each three-month period. Growth uses one filing's numbers for both years, so it always compares like for like.
create or replace table quarters as
with firsts as (
    select ticker, measure, end_day, quarters, arg_min(value, (filed, filing)) as first_value,
           arg_max(value, (filed, filing)) as value, arg_min(filing, (filed, filing)) as filing, min(filed) as filed
    from reported
    where quarters in (1, 3, 4)
    group by ticker, measure, end_day, quarters
),
compared as (
    select f.*, p.value as year_ago
    from firsts f
    left join reported p on p.ticker = f.ticker and p.measure = f.measure and p.quarters = f.quarters
        and p.filing = f.filing and p.end_day between f.end_day - 378 and f.end_day - 350
),
last_quarters as (
    -- Companies don't report their last quarter on its own: it's the full year minus the first nine months.
    select y.ticker, y.measure, y.end_day, y.first_value - n.first_value as value, y.year_ago - n.year_ago as year_ago,
           y.filing, y.filed
    from compared y
    join years using (ticker, measure, end_day)
    join compared n on n.ticker = y.ticker and n.measure = y.measure and n.quarters = 3
        and n.end_day between y.end_day - 105 and y.end_day - 80
    where y.quarters = 4
)
select ticker, measure, end_day, value, value / year_ago - 1 as growth, filing, filed from last_quarters
union all
select ticker, measure, end_day, value, first_value / year_ago - 1, filing, filed
from compared c
where quarters = 1 and not exists (
    select 1 from last_quarters l where l.ticker = c.ticker and l.measure = c.measure and l.end_day = c.end_day);
