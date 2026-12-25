const $ = id => document.getElementById(id)
const DAY = 864e5

// What the dotted words mean

const MEANINGS = {
  dotted: 'Just like this. Tap anywhere else to close it.',
  shares: 'Small, equal pieces of a company. Owning even one makes you a part owner.',
  dividend: 'Money a company pays its shareholders, often every quarter. It can cut or stop it at any time.',
  quarter: 'Three months. Companies report their results every quarter.',
  yearAgo: 'Many companies sell more at certain times, such as the holidays. So the fair comparison is the same quarter a year before.',
  margin: 'How much of each $1 of sales is left as profit. A small one can still add up when a company sells a lot.',
  pe: 'The share price divided by a year of profit per share. A high one often means people expect fast growth. A low one can mean a bargain, or a company in trouble.',
  move: 'Rising means up more than 5% over the period, and people call that bullish. Falling means down more than 5%, or bearish. Anything between is steady.',
  volume: 'This is called volume. Traders often take a price move on a busy day more seriously than one on a quiet day.',
  average: 'The average price over the last 50 or 200 days. It smooths out the daily jumps, so the direction is easier to see.',
  bands: 'A range around the 20-day average price. It’s wide when the price has been jumping around, and narrow when it’s been calm.',
  median: 'The middle price. Half the days were higher and half were lower.',
  trend: 'How closely the price followed a straight line, from 0 to 1. Near 1 is a steady climb or fall.',
  volatility: 'How much the price usually moves in a day. A higher number means bigger swings, both up and down.',
  rsi: 'Relative Strength Index. It compares the last 14 days of rises and falls, from 0 to 100. Above 70 is called overbought, because the price rose fast. Below 30 is called oversold, because it fell fast.',
  fund: 'A fund that holds the companies on a list, such as the S&P 500, so you buy them all in one go. It can still lose money when the whole market falls.',
  broker: 'The company that buys and sells stocks for you, usually through an app.',
}
const word = (key, text) => `<button type="button" class="word" popovertarget="meaning" data-word="${key}">${text}</button>`

// The browser opens and closes the box. This fills it in and puts it next to the word.
document.addEventListener('click', e => {
  const button = e.target.closest('.word')
  if (!button) return
  const box = $('meaning'), at = button.getBoundingClientRect(), page = document.documentElement, above = at.bottom > page.clientHeight - 180
  box.textContent = MEANINGS[button.dataset.word]
  box.style.left = Math.max(12, Math.min(at.left, page.clientWidth - 332)) + 'px'
  box.style.top = above ? 'auto' : at.bottom + scrollY + 8 + 'px'
  box.style.bottom = above ? page.clientHeight - at.top - scrollY + 8 + 'px' : 'auto'
})

// Writing numbers and dates

const showDay = (when, style = { month: 'short', day: 'numeric', year: 'numeric' }) => new Date(when).toLocaleDateString('en-US', { ...style, timeZone: 'UTC' })
const percent = x => (Math.abs(x) * 100).toFixed(1) + '%'
const signed = x => (x < 0 ? '−' : '') + percent(x)
const dollars = x => (x < 0 ? '−$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const count = x => Math.round(x).toLocaleString('en-US')

function money(x, short) {
  const [size, name, letter] = Math.abs(x) >= 1e9 ? [1e9, 'billion', 'B'] : [1e6, 'million', 'M'], n = Math.abs(x) / size
  const digits = short ? (n % 1 ? 1 : 0) : size === 1e9 ? 1 : 0
  return (x < 0 ? '−$' : '$') + n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + (short ? letter : ' ' + name)
}

// Parts that every chart uses

function ticks(low, high, wanted) {
  const rough = (high - low) / wanted, power = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 2.5, 5, 10].map(m => m * power).find(s => s >= rough), marks = []
  for (let k = Math.floor(low / step); ; k++) {
    marks.push(+(k * step).toPrecision(12))
    if (k * step >= high) return marks
  }
}

const grid = (marks, y, left, W, name) => marks.map(m => `<line x1="${left}" x2="${W}" y1="${y(m)}" y2="${y(m)}" stroke="${m ? '#e6eaf1' : '#8a96ab'}"/><text x="${left - 8}" y="${y(m) + 4}" text-anchor="end">${name(m)}</text>`).join('')

// Reads one bar or day with the mouse, a finger or the arrow keys. "show" gets null when nothing is chosen.
function reader(element, total, nearest, show) {
  let at = null
  const go = i => { at = i === null ? null : Math.min(total - 1, Math.max(0, i)); show(at) }
  element.tabIndex = 0
  element.setAttribute('role', 'group')
  element.onpointermove = element.onpointerdown = e => go(nearest(e.clientX - element.getBoundingClientRect().left))
  element.onpointerleave = e => { if (e.pointerType === 'mouse') go(null) }
  element.onkeydown = e => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (step) { e.preventDefault(); go((at ?? total - 1) + step) }
  }
  go(null)
}

// Buttons where one is always chosen
function choose(id, change) {
  $(id).onclick = e => {
    if (!e.target.value) return
    for (const b of $(id).children) b.setAttribute('aria-pressed', b === e.target)
    change(e.target.value)
  }
}

// How is the company doing?

let companies, company, by = 'years'
const margin = c => c[by].at(-1).profit / c[by].at(-1).sales
const changed = d => d.first_sales && Math.abs(d.sales / d.first_sales - 1) > 0.0005

function drawCompany() {
  const years = by === 'years', now = company[by].at(-1), growth = years ? now.sales / company.years.at(-2).sales - 1 : now.growth
  const cents = Math.round(margin(company) * 100), more = companies.filter(c => margin(c) > margin(company)).length
  $('name').innerHTML = `${company.name}, the ${years ? 'year' : word('quarter', 'quarter')} to ${showDay(now.end_day)}`
  $('sales').textContent = money(now.sales)
  $('sales-why').innerHTML = `All the money it brought in. That’s ${Math.abs(growth) < 0.0005 ? 'the same as' : `${growth > 0 ? 'up' : 'down'} ${percent(growth)} from`} ${years ? 'the year before' : word('yearAgo', 'a year earlier')}.`
  $('profit').textContent = money(now.profit)
  $('profit-why').innerHTML = now.profit < 0 ? 'It spent more than it brought in, so it lost money.'
    : `What’s left after every cost and tax. It kept ${cents < 1 ? 'less than 1¢' : cents + '¢'} of each $1, its ${word('margin', 'profit margin')}. ${more ? `Of the 20 companies here, ${more} kept more.` : 'No other company here kept more.'}`
  drawPriceTag()
  $('report').innerHTML = `<a href="${company.report.link}">See the newest official report</a>, filed ${showDay(company.report.filed)}.`
  drawResults()
}

function drawPriceTag() {
  const price = $('price').valueAsNumber, earned = company.profit_per_share
  $('price-why').innerHTML = !earned ? 'This one splits its profit between different kinds of shares, so it can’t be worked out here.'
    : earned < 0 ? 'It lost money last year, so the price can’t be compared with profit.'
    : price > 0 ? `You’d pay <b>${dollars(price / earned)}</b> for each $1 of its yearly profit. That’s its ${word('pe', 'P/E ratio')}.`
    : 'Look it up and type it in, to see what you’d pay for each $1 of yearly profit.'
}

function drawResults() {
  const years = by === 'years', points = years ? company.years : company.quarters.slice(-12), W = $('results').clientWidth, left = 50, slot = (W - left) / points.length, bar = Math.min(slot * 0.78, 44)
  const x = i => left + slot * (i + 0.5), first = d => years && changed(d)
  // A quarter that ends on July 1 is still the June quarter
  const name = d => years ? d.year : showDay(Date.parse(d.end_day) - 7 * DAY, { month: 'short', year: 'numeric' })
  let svg = '', bottom = 0

  for (const [key, title, height] of [['sales', 'Sales', 180], ['profit', 'Profit', 105]]) {
    const top = bottom + (bottom ? 50 : 30), values = points.flatMap(d => key === 'sales' && first(d) ? [d.sales, d.first_sales] : [d[key]]), low = Math.min(0, ...values)
    const marks = ticks(low, Math.max(0, ...values), key === 'sales' ? 4 : 3).filter(m => m >= low), high = marks.at(-1), y = v => top + (high - v) / (high - low) * height
    svg += `<text class="title" x="0" y="${top - 14}">${title}</text>` + grid(marks, y, left, W, m => m ? money(m, true) : '$0')
    points.forEach((d, i) => {
      const v = d[key], a = x(i) - bar / 2, tall = Math.max(Math.abs(y(v) - y(0)), 1)
      svg += `<rect class="bar" data-i="${i}" x="${a}" y="${v < 0 ? y(0) : y(0) - tall}" width="${bar}" height="${tall}" rx="${Math.min(3, tall / 2)}" fill="var(--${v < 0 ? 'red' : key})"/>`
      if (key === 'sales' && first(d) && Math.abs(y(d.first_sales) - y(d.sales)) >= 1.5) {
        for (const [color, thick] of [['#fff', 5], ['var(--red)', 2.5]]) svg += `<line x1="${a - 2}" x2="${a + bar + 2}" y1="${y(d.first_sales)}" y2="${y(d.first_sales)}" stroke="${color}" stroke-width="${thick}"/>`
      }
    })
    bottom = top + height
  }

  const every = Math.ceil((years ? 40 : 66) / slot)
  points.forEach((d, i) => {
    if ((points.length - 1 - i) % every === 0) svg += `<text x="${Math.min(x(i), W - (years ? 16 : 30))}" y="${bottom + 20}" text-anchor="middle">${name(d)}</text>`
  })
  $('results').innerHTML = `<svg viewBox="0 0 ${W} ${bottom + 26}" height="${bottom + 26}" aria-hidden="true">${svg}</svg>`
  $('key').hidden = !svg.includes('stroke-width="2.5"')

  reader($('results'), points.length, place => Math.floor((place - left) / slot), at => {
    const d = points.at(at ?? -1)
    for (const b of $('results').querySelectorAll('.bar')) b.style.opacity = at === null || +b.dataset.i === at ? 1 : 0.32
    $('result').innerHTML = `<span>${years ? 'Year' : 'Quarter'} to ${showDay(d.end_day)}</span> <span>Sales ${first(d) ? `<s>${money(d.first_sales)}</s> ` : ''}<b>${money(d.sales)}</b></span> <span>${d.profit < 0 ? 'Loss' : 'Profit'} <b>${money(Math.abs(d.profit))}</b></span>`
  })
  $('table').innerHTML = `<thead><tr><th>${years ? 'Year' : 'Quarter'} to</th><th>Sales</th><th>Profit</th></tr></thead><tbody>`
    + [...points].reverse().map(d => `<tr><td>${showDay(d.end_day)}</td><td>${first(d) ? `<s>${money(d.first_sales)}</s> ` : ''}${money(d.sales)}</td><td>${money(d.profit)}</td></tr>`).join('') + '</tbody>'
}

// What has the price done? First, reading a price file.

function readFile(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim())
  const cells = line => (line.match(/("([^"]|"")*"|[^,;\t]*)([,;\t]|$)/g) || []).map(c => c.replace(/[,;\t]$/, '').replace(/^"|"$/g, '').trim())
  const find = (names, wanted) => { for (const w of wanted) { const i = names.findIndex(n => w.test(n)); if (i >= 0) return i } return -1 }
  let start = -1, date, close, volume
  for (let i = 0; i < Math.min(lines.length, 20) && start < 0; i++) {
    const names = cells(lines[i])
    date = find(names, [/^(date|timestamp|time)$/i])
    close = find(names, [/^close(\/last)?\*?$/i, /^(price|last)$/i, /^adj\.? ?close/i])
    volume = find(names, [/^volume$/i])
    if (date >= 0 && close >= 0) start = i + 1
  }
  if (start < 0) throw Error('This file needs a column called Date and a column called Close. Check that you chose the price history download.')

  const rows = lines.slice(start).map(cells), parts = rows.map(r => (r[date] || '').match(/^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})/))
  const dayFirst = parts.some(p => p && p[1].length < 3 && +p[1] > 12)
  const number = text => text && /\d/.test(text) ? parseFloat(text.replace(/[$,\s]/g, '')) : NaN
  const found = new Map()
  rows.forEach((r, i) => {
    const p = parts[i], value = number(r[close])
    if (!p || !Number.isFinite(value)) return
    const [year, month, day] = p[1].length === 4 ? [p[1], p[2], p[3]] : dayFirst ? [p[3], p[2], p[1]] : [p[3], p[1], p[2]]
    const time = Date.UTC(+year < 100 ? 2000 + +year : +year, month - 1, day)
    found.set(time, { time, close: value, volume: volume >= 0 ? number(r[volume]) : NaN })
  })
  const sorted = [...found.values()].sort((a, b) => a.time - b.time)
  if (sorted.length < 20) throw Error(`This file has ${sorted.length} ${sorted.length === 1 ? 'day' : 'days'} of prices. The report needs at least 20.`)
  return sorted
}

// The calculations. Each uses the whole file, so a 200-day average is right even when only 30 days are shown.

const mean = list => list.reduce((a, b) => a + b, 0) / list.length
const spread = list => { const m = mean(list); return Math.sqrt(list.reduce((a, b) => a + (b - m) ** 2, 0) / (list.length - 1)) }
const middle = list => { const s = [...list].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2 }
const rolling = (list, size, work) => list.map((_, i) => i < size - 1 ? null : work(list.slice(i - size + 1, i + 1)))

function addCalculations(list) {
  const closes = list.map(p => p.close)
  const average50 = rolling(closes, 50, mean), average200 = rolling(closes, 200, mean), average20 = rolling(closes, 20, mean), spread20 = rolling(closes, 20, spread)
  list.forEach((p, i) => Object.assign(p, {
    average50: average50[i], average200: average200[i], average20: average20[i],
    upper: average20[i] === null ? null : average20[i] + 2 * spread20[i],
    lower: average20[i] === null ? null : average20[i] - 2 * spread20[i],
    change: i ? p.close / closes[i - 1] - 1 : null,
  }))
  const moves = closes.slice(-15).map((c, i, a) => i ? c - a[i - 1] : 0)
  const rises = moves.reduce((a, m) => a + Math.max(m, 0), 0), falls = moves.reduce((a, m) => a + Math.max(-m, 0), 0)
  list.rsi = rises + falls === 0 ? 50 : 100 * rises / (rises + falls)
  return list
}

// How closely the prices follow a straight line, from 0 to 1, and which way it slopes
function trend(closes) {
  const x = closes.map((_, i) => i), mx = mean(x), my = mean(closes)
  const together = x.reduce((a, v, i) => a + (v - mx) * (closes[i] - my), 0)
  const size = Math.sqrt(x.reduce((a, v) => a + (v - mx) ** 2, 0) * closes.reduce((a, v) => a + (v - my) ** 2, 0))
  return size ? together / size : 0
}

function figures(days) {
  const closes = days.map(d => d.close), moves = days.slice(1).map(d => d.change), traded = days.filter(d => d.volume > 0).sort((a, b) => a.volume - b.volume)
  return {
    first: days[0], last: days.at(-1), change: closes.at(-1) / closes[0] - 1, follow: trend(closes),
    highest: Math.max(...closes), lowest: Math.min(...closes), average: mean(closes), median: middle(closes),
    swing: moves.length > 1 ? spread(moves) : null, best: Math.max(...moves), worst: Math.min(...moves),
    volume: traded.length ? { total: traded.reduce((a, d) => a + d.volume, 0), median: middle(traded.map(d => d.volume)), most: traded.at(-1), least: traded[0] } : null,
  }
}

const PERIODS = [
  ['7 days', end => end - 7 * DAY],
  ['30 days', end => end - 30 * DAY],
  ['6 months', end => end - 182 * DAY],
  ['1 year', end => end - 365 * DAY],
  // Measured from the last price of the year before, which is how it's usually quoted
  ['Year to date', end => { const january = Date.UTC(new Date(end).getUTCFullYear(), 0, 1); return prices.findLast(p => p.time < january)?.time ?? january }],
  ['5 years', end => end - 5 * 365.25 * DAY],
]
let prices

// Finishes a price chart: the dates below it, and the line and numbers that follow the pointer
function finish(element, W, days, svg, bottom, x, nearest, describe) {
  const wanted = Math.min(days.length, W < 500 ? 3 : 5), long = days.at(-1).time - days[0].time > 400 * DAY
  const labels = [...new Set(Array.from({ length: wanted }, (_, i) => Math.round(i * (days.length - 1) / (wanted - 1))))]
  svg += labels.map((i, n) => `<text x="${x(i)}" y="${bottom + 20}" text-anchor="${n === labels.length - 1 ? 'end' : n ? 'middle' : 'start'}">${showDay(days[i].time, long ? { month: 'short', year: 'numeric' } : { month: 'short', day: 'numeric' })}</text>`).join('')
  element.innerHTML = `<p class="day" aria-live="polite"></p><svg viewBox="0 0 ${W} ${bottom + 26}" height="${bottom + 26}" aria-hidden="true">${svg}<line class="pointer" y1="10" y2="${bottom}" stroke="#55617a"/></svg>`
  const pointer = element.querySelector('.pointer')
  reader(element, days.length, nearest, at => {
    const d = days.at(at ?? -1)
    pointer.setAttribute('visibility', at === null ? 'hidden' : 'visible')
    for (const end of ['x1', 'x2']) pointer.setAttribute(end, x(at ?? 0))
    element.querySelector('.day').innerHTML = [showDay(d.time), ...describe(d)].map(t => `<span>${t}</span>`).join(' ')
  })
}

function drawLines(element, W, days, lines, band) {
  const H = 260, left = 54, top = 16, right = 6
  const values = days.flatMap(d => [...lines.map(l => d[l.key]), ...(band ? [d.upper, d.lower] : [])]).filter(v => v !== null), flat = Math.min(...values) === Math.max(...values) ? 1 : 0
  const marks = ticks(Math.min(...values) - flat, Math.max(...values) + flat, 4), low = marks[0], high = marks.at(-1), wide = (W - left - right) / (days.length - 1)
  const x = i => left + i * wide, y = v => top + (high - v) / (high - low) * H, at = (i, v) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`
  let svg = grid(marks, y, left, W - right, m => '$' + m.toLocaleString('en-US', { minimumFractionDigits: marks[1] % 1 || marks[2] % 1 ? 2 : 0 }))
  const inside = band ? days.map((d, i) => [d, i]).filter(([d]) => d.upper !== null) : []
  if (inside.length) svg += `<path d="M${inside.map(([d, i]) => at(i, d.upper)).join('L')}L${inside.reverse().map(([d, i]) => at(i, d.lower)).join('L')}Z" fill="#dce7fb"/>`
  for (const l of lines) svg += `<path d="${days.reduce((s, d, i) => d[l.key] === null ? s : `${s}${s ? 'L' : 'M'}${at(i, d[l.key])}`, '')}" fill="none" stroke="${l.color}" stroke-width="${l.width || 2}" stroke-linejoin="round"/>`
  finish(element, W, days, svg, top + H, x, place => Math.round((place - left) / wide), d => [
    ...lines.filter(l => d[l.key] !== null).map(l => `<i style="background:${l.color}"></i>${l.name} <b>${dollars(d[l.key])}</b>`),
    ...(band && d.upper !== null ? [`<i class="area"></i>Band <b>${dollars(d.lower)} to ${dollars(d.upper)}</b>`] : []),
  ])
}

function drawVolume(element, W, days) {
  const H = 90, left = 54, top = 14, slot = (W - left) / days.length, high = Math.max(...days.map(d => d.volume || 0))
  const [size, letter] = high >= 1e9 ? [1e9, 'B'] : high >= 1e6 ? [1e6, 'M'] : high >= 1e3 ? [1e3, 'K'] : [1, ''], marks = ticks(0, high, 2), y = v => top + (1 - v / marks.at(-1)) * H
  const svg = grid(marks, y, left, W, m => +(m / size).toFixed(1) + (m ? letter : ''))
    + days.map((d, i) => `<rect x="${left + slot * i}" y="${y(d.volume || 0)}" width="${Math.max(slot * 0.8, 0.6)}" height="${y(0) - y(d.volume || 0)}" fill="#7f9fe0"/>`).join('')
  finish(element, W, days, svg, top + H, i => left + slot * (i + 0.5), place => Math.floor((place - left) / slot), d => [`Shares traded <b>${d.volume >= 0 ? count(d.volume) : 'not in the file'}</b>`])
}

function drawPrices() {
  const end = prices.at(-1).time, start = PERIODS[$('period').value][1](end), days = prices.filter(p => p.time >= start)
  if (days.length < 2) days.unshift(prices.at(-2))
  const f = figures(days), now = f.last, W = $('views').clientWidth, line = { key: 'close', name: 'Price', color: '#14213d' }
  $('short').hidden = prices[0].time <= start + 7 * DAY
  $('short').textContent = `This file starts on ${showDay(prices[0].time)}, so it doesn’t cover the whole period.`

  $('price-text').innerHTML = `${word('move', f.change > 0.05 ? 'Rising' : f.change < -0.05 ? 'Falling' : 'Steady')}. The price went from <b>${dollars(f.first.close)}</b> on ${showDay(f.first.time)} to <b>${dollars(now.close)}</b> on ${showDay(now.time)}, `
    + (Math.abs(f.change) < 0.0005 ? 'almost no change.' : `${f.change > 0 ? 'up' : 'down'} <b>${percent(f.change)}</b>.`)
  drawLines($('price-chart'), W, days, [line])
  $('volume').hidden = !f.volume
  if (f.volume) drawVolume($('volume-chart'), W, days)

  const higher = now.average50 > now.average200
  $('averages-text').innerHTML = now.average200 === null
    ? `A 200-day ${word('average', 'moving average')} needs 200 days of prices, and this file has ${prices.length}.`
    : `The 50-day ${word('average', 'moving average')} is ${higher ? 'above' : 'below'} the 200-day one, so recent prices are ${higher ? 'higher' : 'lower'} than over the longer run. Many traders see that as a ${higher ? 'good' : 'bad'} sign.`
  drawLines($('averages-chart'), W, days, [{ ...line, width: 1.3 }, { key: 'average50', name: '50-day', color: '#2a5fd0', width: 2.6 }, { key: 'average200', name: '200-day', color: '#c46a10', width: 2.6 }])

  $('bands-text').innerHTML = `The latest price is ${now.close > now.upper ? 'above' : now.close < now.lower ? 'below' : 'inside'} the ${word('bands', 'Bollinger Bands')}, ${now.close > now.upper ? 'an unusually big rise' : now.close < now.lower ? 'an unusually big fall' : 'which is normal'}. The shaded area shows how far it usually strays from its 20-day average.`
  drawLines($('bands-chart'), W, days, [line, { key: 'average20', name: '20-day', color: '#2a5fd0', width: 1.6 }], true)

  const close = Math.abs(f.follow), rsi = Math.round(prices.rsi)
  $('numbers').innerHTML = [
    ['Highest price', dollars(f.highest)], ['Lowest price', dollars(f.lowest)], ['Average price', dollars(f.average)], [word('median', 'Median price'), dollars(f.median)],
    ['Best day', signed(f.best)], ['Worst day', signed(f.worst)],
    [word('volatility', 'Volatility'), f.swing === null ? 'Needs more days' : percent(f.swing)],
    [word('trend', 'Trend'), `${f.follow > 0 ? 'Up' : 'Down'}, ${close > 0.8 ? 'steady' : close > 0.4 ? 'uneven' : 'weak'} (${close.toFixed(2)})`],
    [word('rsi', 'RSI'), `${rsi}, ${prices.rsi > 70 ? 'overbought' : prices.rsi < 30 ? 'oversold' : 'normal'}`],
    ...(f.volume ? [['Shares traded', count(f.volume.total)], ['On a typical day', count(f.volume.median)], ['Busiest day', showDay(f.volume.most.time)], ['Quietest day', showDay(f.volume.least.time)]] : []),
  ].map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')
}

function showPrices(text, source) {
  prices = addCalculations(readFile(text))
  $('source').textContent = source
  $('problem').hidden = true
  drawPrices()
}

// Starting up

$('answers').onclick = e => {
  if (e.target.type !== 'button') return
  const right = $('answers').querySelector('[data-right]')
  for (const b of $('answers').children) b.disabled = true
  right.classList.add('right')
  if (e.target !== right) e.target.classList.add('wrong')
  $('reply').innerHTML = `<b>${e.target === right ? 'Right.' : 'Not quite.'}</b> ${$('answer').innerHTML}`
}

choose('by', value => { by = value; drawCompany() })
choose('view', value => { $('views').dataset.show = value })
$('views').dataset.show = 'price'
$('pick').onchange = () => { company = companies.find(c => c.ticker === $('pick').value); $('price').value = ''; $('price').disabled = !company.profit_per_share; drawCompany() }
$('price').oninput = drawPriceTag
$('period').innerHTML = PERIODS.map(([name], i) => `<option value="${i}" ${i === 3 ? 'selected' : ''}>${name}</option>`).join('')
$('period').onchange = drawPrices
$('file').onchange = async e => {
  const file = e.target.files[0]
  if (!file) return
  try {
    showPrices(await file.text(), `Showing ${file.name}`)
  } catch (error) {
    $('problem').textContent = error.message
    $('problem').hidden = false
  }
  e.target.value = ''
}
$('print').onclick = () => { document.body.classList.add('only-prices'); print() }
addEventListener('afterprint', () => document.body.classList.remove('only-prices'))

const redraw = () => { if (company) drawResults(); if (prices) drawPrices() }
const get = async (file, kind) => { const r = await fetch(file); if (!r.ok) throw Error(r.status); return r[kind]() }
let width = innerWidth
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; redraw() } })
document.fonts.ready.then(redraw)

get('data/results.json', 'json').then(data => {
  companies = data.companies
  company = companies[0]
  $('pick').innerHTML = [...companies].sort((a, b) => a.name.localeCompare(b.name)).map(c => `<option value="${c.ticker}">${c.name}</option>`).join('')
  $('pick').value = company.ticker
  $('newest').textContent = `, the newest on ${showDay(data.newest)}`
  drawCompany()
}).catch(error => {
  console.error(error)
  document.querySelector('#company .look').innerHTML = '<p class="failed">The company numbers didn’t load. Refresh the page to try again.</p>'
})
get('example-prices.csv', 'text').then(text => showPrices(text, 'Example: a barrel of US oil. Stock prices usually can’t be shared for free, so open a file to see a stock.'))
  .catch(error => { console.error(error); $('source').textContent = 'The example didn’t load. Open a price file to start.' })
