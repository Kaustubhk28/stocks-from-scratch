-- One row for each number a company reported: which period it covers, and which filing it came from.
create or replace table reported as
with labelled as (
    select *, round((end_day - start_day) / 91.3)::int as quarters  -- 3, 6, 9 or 12 months, including 53-week years
    from facts
    where measure in ('sales', 'profit') and form in ('10-K', '10-K/A', '10-Q', '10-Q/A', '8-K')
),
side_by_side as (
    select
        ticker, measure, end_day, quarters, filing, form, filed,
        max(value) filter (label in ('Revenues', 'RevenuesNetOfInterestExpense', 'SalesRevenueNet')) as total_sales,
        max(value) filter (label = 'RevenueFromContractWithCustomerExcludingAssessedTax') as contract_sales,
        max(value) filter (label = 'SalesRevenueGoodsNet') as goods_sales,
        max(value) filter (label = 'NetIncomeLoss') as shareholders_profit,
        max(value) filter (label = 'ProfitLoss') as all_profit
    from labelled
    where quarters between 1 and 4
    group by ticker, measure, end_day, quarters, filing, form, filed
)
select
    ticker, measure, end_day, quarters, filing, form, filed,
    -- Contract sales aren't always all sales. Berkshire's leave out insurance, and Mastercard's are before
    -- the rebates it gives its customers. So they only count when a filing has no total.
    case measure
        when 'sales' then coalesce(total_sales, contract_sales, goods_sales)
        else coalesce(shareholders_profit, all_profit)
    end as value
from side_by_side;
