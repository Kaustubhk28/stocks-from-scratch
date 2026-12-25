# Stocks from Scratch

One page for people new to stocks. It shows real numbers from 20 big companies and explains them as you go.

- **How is the company doing?** Pick a company to see its sales and profit, with each number explained in a sentence. Type in a share price to see what you'd pay for each $1 of profit.
- **What has the price done?** Open a price file you downloaded to get the charts from my 2024 report: price and volume, moving averages, Bollinger Bands, RSI and key numbers, over six time periods. The file stays in your browser.
- **Dotted words** show what they mean when you tap them.

Company numbers come from the reports companies file with the SEC. The example price file is the daily price of US oil. There are no live prices, and none of this is investment advice.

## How it works

1. `load.py` downloads each company's numbers from the [SEC's free data service](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) and loads them into DuckDB.
2. The files in `sql/` clean them: `reported.sql` picks one sales and one profit number per report, `years.sql` keeps the first and latest version of each year, and `quarters.sql` works out single quarters.
3. `build.py` runs those steps and writes `data/results.json`, which the page reads.
4. The tests check everything before the page is published. That includes every real number written into the page.

Nothing runs on a schedule. To refresh the numbers, open **Actions**, choose **Update the page** and press **Run workflow**.

## What makes the numbers tricky

- **Five labels for sales.** Companies have switched between them, and some use two at once. Mastercard's contract sales are before the rebates it gives its customers, and Berkshire Hathaway's leave out insurance.
- **No last quarter.** Yearly reports only give the full year, so the last quarter is the year minus the first nine months, with both numbers taken as first reported.
- **Totals that look like years.** Amazon's quarterly reports also include rolling 12-month totals.
- **Old numbers that change.** Johnson & Johnson first reported $94.9 billion of sales for 2022, then updated it to $80.0 billion after splitting off a business. The page shows the updated number and marks the first one in red.

## What changed since the 2024 version

This replaces my [daily stock report](https://github.com/Kaustubhk28/Stock-Market-Analysis), which emailed charts of 20 stocks every day.

| 2024 | Now | Why |
|---|---|---|
| DynamoDB | Gone | It was a whole database for a handful of email addresses |
| EventBridge and SES | Gone | A report every day was more than anyone needed |
| Lambda in a container, stored in ECR | Lambda in a zip file | The code is now small enough to upload directly |
| Prices from Alpha Vantage | Company reports from the SEC | The price history it needed is now a paid feature, and SEC data is free to share |
| Price charts made on a server and emailed | The same charts, made in your browser from your own file | Most price data can't be republished, and this way nobody has to |
| "Bearish" whenever there was no 200-day average | Says how many days of prices are missing | The old code compared against an empty number, so every short report got the same warning |
| No tests | Tests before anything is published | A wrong number is worse than an old one |

## The AWS version

The website doesn't use AWS, so visitors can't cost anything. `aws/` holds the same job for Lambda, which saves the results to a private S3 bucket. Nothing starts it except you.

```
pip install duckdb==2.0.1 --target package --platform manylinux_2_28_x86_64 --python-version 3.12 --only-binary=:all:
cp -r *.py companies.json sql aws/handler.py package/
aws cloudformation package --template-file aws/template.yaml --s3-bucket YOUR-UPLOAD-BUCKET --output-template-file package/ready.yaml
aws cloudformation deploy --template-file package/ready.yaml --stack-name stocks-from-scratch --capabilities CAPABILITY_IAM
```

Run it with `aws lambda invoke`, using the function name from the stack's outputs. To remove everything, empty the bucket and delete the stack.

## Run it on your computer

```
pip install -r requirements.txt
python build.py --fresh
python -m pytest
python -m http.server
```

Then open http://localhost:8000.

## Limits

- The SEC's data starts in 2009, so older years may not show the number as first reported.
- Years are each company's own business year. Walmart's 2026 ended in January 2026.
- Profit is after tax and includes one-off gains and costs.

Data: SEC EDGAR. Example prices: [U.S. Energy Information Administration](https://github.com/datasets/oil-prices), in the public domain. Font: [Public Sans](https://github.com/uswds/public-sans), under the SIL Open Font License.
