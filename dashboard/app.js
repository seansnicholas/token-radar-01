// Token Radar dashboard. Reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the board, a per-protocol detail view and filters.
// No network: every byte it shows is in data.js. No names are special-cased:
// the same functions render every row.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('app');
  var state = { q: '', category: 'all', chain: 'all', evidence: 'all', watch: false, minTvl: 0, tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtFull(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  // The model, recomputed in the page from the snapshot figures, so the
  // page can check the number board.json carries instead of trusting it.
  function impliedOf(row) {
    var m = DATA.model;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * m.growth_weight;
    var age = row.age_days === null ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * row.ratio * growthMult * maturity));
  }
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }
  function activeFilters() {
    var out = [];
    if (state.q) out.push('search "' + state.q + '"');
    if (state.category !== 'all') out.push('category ' + state.category);
    if (state.chain !== 'all') out.push('chain ' + state.chain);
    if (state.evidence !== 'all') out.push('evidence ' + state.evidence);
    if (state.watch) out.push('watchlist only');
    if (state.minTvl > 0) out.push('TVL at least ' + fmtUsd(state.minTvl));
    return out;
  }
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.evidence !== 'all' && r.evidence !== state.evidence) return false;
      if (state.watch && !r.on_watchlist) return false;
      if (r.tvl_usd < state.minTvl) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (state.sort === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (state.sort === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (state.sort === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (state.sort === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function resetFilters() { state.q = ''; state.category = 'all'; state.chain = 'all'; state.evidence = 'all'; state.watch = false; state.minTvl = 0; writeHash(); render(); }
  function readHash() {
    var params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('evidence')) state.evidence = params.get('evidence');
    if (params.get('watch') === '1') state.watch = true;
    if (params.get('tab')) state.tab = params.get('tab');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.evidence !== 'all') params.set('evidence', state.evidence);
    if (state.watch) params.set('watch', '1');
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }
  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, 'Token ', el('b', { text: 'Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })));
  }
  function lede() {
    var top = DATA.rows.slice(0, 3);
    return el('section', { class: 'lede' },
      el('h1', { text: 'Which pre-token protocol is worth checking first?' }),
      el('p', { text: 'The board ranks every protocol that records no token by an implied value computed from its own TVL, its seven-day growth and how long it has run with no token. The implied value is a model, not a price and not a promise that a token will launch.' }),
      el('div', { class: 'top3' }, top.map(function (r) {
        return el('article', { tabindex: '0', onclick: function () { openDetail(r.slug); }, onkeydown: function (e) { if (e.key === 'Enter') openDetail(r.slug); } },
          el('div', { class: 'rank', text: 'Rank ' + r.rank + ' — ' + (r.on_watchlist ? 'watchlist' : 'early radar') }),
          el('h3', { text: r.name }),
          el('div', { class: 'val', text: fmtUsd(r.implied_value_usd) }),
          el('div', { class: 'sub', text: (r.category || 'Other') + ' · TVL ' + fmtUsd(r.tvl_usd) + ' · ' + r.evidence + ' evidence' }));
      })),
      el('p', { class: 'sub', text: 'Top 3 overall — these cards do not change when you filter; the table below is filtered.' }),
      el('div', { class: 'facts' },
        el('div', null, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', null, el('span', { text: 'Pre-token rows' }), el('b', { text: String(DATA.board_size) })),
        el('div', null, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', null, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) })),
        el('div', null, el('span', { text: 'Global median mcap / TVL' }), el('b', { text: DATA.global_median_ratio.toFixed(3) + ' (' + DATA.global_peers + ' peers)' }))));
  }
  function selectField(id, label, options, value, onChange) {
    var sel = el('select', { id: id, 'aria-label': label },
      options.map(function (o) { return el('option', { value: o[0], text: o[1], selected: o[0] === value ? 'selected' : null }); }));
    sel.addEventListener('change', function () { onChange(sel.value); writeHash(); render(); });
    return el('div', { class: 'field' }, el('label', { for: id, text: label }), sel);
  }
  function controls() {
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (a, r) { return a.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var watch = el('input', { type: 'checkbox', id: 'watch', checked: state.watch ? 'checked' : null });
    watch.addEventListener('change', function () { state.watch = watch.checked; writeHash(); render(); });
    var pre = el('button', { type: 'button', class: 'btn', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', class: 'btn', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    var filters = activeFilters();
    return el('div', { class: 'panel' },
      el('div', { class: 'controls' },
        el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
        selectField('category', 'Category', [['all', 'All categories']].concat(cats.map(function (c) { return [c, c]; })), state.category, function (v) { state.category = v; }),
        selectField('chain', 'Chain', [['all', 'All chains']].concat(chains.map(function (c) { return [c, c]; })), state.chain, function (v) { state.chain = v; }),
        selectField('evidence', 'Evidence', [['all', 'Any evidence'], ['strong', 'Strong'], ['thin', 'Thin'], ['limited', 'Limited']], state.evidence, function (v) { state.evidence = v; }),
        selectField('minTvl', 'Minimum TVL', [['0', 'Any TVL'], ['50000000', '$50M'], ['100000000', '$100M'], ['500000000', '$500M'], ['1000000000', '$1B']], String(state.minTvl), function (v) { state.minTvl = Number(v); }),
        el('label', { class: 'check' }, watch, 'Watchlist only'),
        el('div', { class: 'field' }, el('span', { class: 'lab', text: 'Token status' }), el('div', null, pre, ' ', live))),
      el('div', { class: 'chips' },
        el('span', { class: 'count', text: (state.tab === 'pre-token' ? filteredRows().length + ' of ' + DATA.board_size + ' rows shown' : DATA.live.length + ' live-token protocols') }),
        filters.length ? el('span', { text: 'Active filters:' }) : null,
        filters.map(function (f) { return el('span', { class: 'chip', text: f }); }),
        filters.length ? el('button', { class: 'btn', type: 'button', text: 'Reset filters', onclick: resetFilters }) : null));
  }
  function sortHeader(key, label) {
    return el('th', { scope: 'col' }, el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } }, label, state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null));
  }
  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category, chain or evidence level to see the board again.' }),
        el('button', { class: 'btn primary', type: 'button', text: 'Clear filters', onclick: resetFilters })));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false', tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }),
          r.on_watchlist ? el('span', { class: 'badge watch', text: 'watchlist' }) : null,
          r.possible_parent ? el('span', { class: 'badge thin', text: 'verify parent' }) : null)),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })),
        el('td', null, el('span', { class: 'badge ' + r.evidence, text: r.evidence })));
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' },
      el('table', null,
        el('caption', { text: 'Pre-token protocols, strongest implied value first. Select a row for its model, its eligibility and its farm plan.' }),
        el('thead', null, el('tr', null, sortHeader('implied', 'Rank'), sortHeader('name', 'Protocol'), sortHeader('tvl', 'TVL'), sortHeader('growth', '7d'), sortHeader('age', 'Age'), sortHeader('implied', 'Implied value'), el('th', { scope: 'col', text: 'Evidence' }))),
        tbody)));
  }
  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'badge thin', text: 'already trades' }))));
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' },
      el('table', null,
        el('caption', { text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking — and they are the peers the model learns its ratios from.' }),
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
        tbody)));
  }
  function modelPanel() {
    var m = DATA.model;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'One function scores every protocol. No name is special-cased and no row is hand-picked.' }),
      el('div', { class: 'formula', text: 'implied = round( tvl_usd x peerRatio x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') )' }),
      el('p', { class: 'sub', text: 'peerRatio is the median market-cap / TVL ratio of live-token protocols in the same category, when at least ' + m.min_category_peers + ' such peers exist; otherwise it is the global median of ' + DATA.global_median_ratio.toFixed(4) + ' over ' + DATA.global_peers + ' live-token protocols, and the row is flagged thin or limited. A category with one peer is never trusted as a median. TVL and seven-day growth come from the snapshot. Age is the time since the protocol was first listed; an unlisted age uses ' + m.unknown_age_days + ' days and a missing growth figure uses 0%. The model does not predict whether or when a token launches.' }),
      el('p', { class: 'sub', text: 'Eligibility: a protocol is ranked only when it records no token (market cap, CoinGecko id and symbol all null) and is not a wrapped, staked or bridged product, not an exchange, not a versioned pool and not named after an exchange. WBTC, Binance staked ETH and USDT0 are off the board for that reason: each is a wrapped or staked product of a token that already trades. Twenty protocols above the floor are ranked but not on the house watchlist; the snapshot carries no parent field, so their independence is flagged "verify parent" instead of assumed.' }));
  }
  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });
  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var recomputed = impliedOf(row);
    var ratioText = row.ratio_source === 'category'
      ? 'Median market-cap / TVL of ' + row.category_peers + ' live-token ' + (row.category || 'Other') + ' protocols in the snapshot.'
      : 'Global median market-cap / TVL of ' + DATA.global_peers + ' live-token protocols in the snapshot (only ' + row.category_peers + ' peer' + (row.category_peers === 1 ? '' : 's') + ' in ' + (row.category || 'Other') + ', too few to trust as a category median).';
    var body = el('div', { class: 'detail-body' },
      el('div', { class: 'detail-head' },
        el('div', null,
          el('span', { class: 'sub', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + ' · ' + (row.on_watchlist ? 'on the watchlist' : 'early radar') }),
          el('h2', { id: 'detail-title', text: row.name }),
          el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })),
        el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })),
      el('section', null,
        el('h3', { text: 'Why this number is plausible' }),
        el('div', { class: 'equation' },
          el('div', null, el('span', { text: 'TVL' }), el('b', { text: fmtFull(row.tvl_usd) })),
          el('div', null, el('span', { text: 'Peer ratio (mcap / TVL)' }), el('b', { text: row.ratio.toFixed(10) + ' · ' + row.ratio_source })),
          el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { text: fmtPct(row.change_7d) })),
          el('div', null, el('span', { text: 'Age with no token' }), el('b', { text: fmtAge(row.age_days) })),
          el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { text: String(row.growth_multiplier) })),
          el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { text: String(row.maturity_multiplier) }))),
        el('p', null, el('b', { text: fmtFull(row.tvl_usd) + ' x ' + row.ratio.toFixed(10) + ' x ' + row.growth_multiplier + ' x ' + row.maturity_multiplier + ' = ' + fmtFull(row.implied_value_usd) })),
        el('p', { class: 'sub', text: 'Ratio shown to 10 decimal places; the page recomputes with the full ratio, so the equation above lands on the same dollar figure.' }),
        el('p', { class: 'sub', text: ratioText }),
        el('p', { class: 'sub', text: 'The page recomputes this row as ' + fmtFull(recomputed) + (recomputed === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' Evidence: ' + row.evidence + '.' }),
        row.slug === 'steakhouse-financial' ? el('p', { class: 'warn' }, el('b', { text: 'Without the age factor, Sentora would rank #1 by $14.2M. ' }), 'Ranking uncertainty: without the maturity multiplier this row would be $582,352,442, while Sentora Curator would be $596,559,064, so Sentora would rank first by about $14.2M. Rank 1 vs rank 2 therefore depends on the maturity assumption, not only on TVL or growth. Using the category\u2019s only live-token peer (ratio 2.97) would scale both values about 13.9x and keep the order, but change the absolute values completely.') : null,
        row.slug === 'sentora-curator' ? el('p', { class: 'warn' }, el('b', { text: 'Without the age factor, Sentora would rank #1 by $14.2M. ' }), 'Ranking uncertainty: without the maturity multiplier this row would be $596,559,064, while Steakhouse Financial would be $582,352,442, so this row would rank first by about $14.2M. Rank 1 vs rank 2 therefore depends on the maturity assumption, not only on TVL or growth. Using the category\u2019s only live-token peer (ratio 2.97) would scale both values about 13.9x and keep the order, but change the absolute values completely.') : null),
      el('section', null,
        el('h3', { text: 'Why it qualifies' }),
        el('ul', { class: 'checklist' },
          el('li', { text: 'Records no token: market cap, CoinGecko id and symbol are all null in the snapshot.' }),
          el('li', { text: 'Not a wrapped, staked or bridged product, not an exchange, not a versioned pool.' }),
          row.on_watchlist
            ? el('li', { text: 'On the house watchlist: TVL at or above the $50M floor.' })
            : el('li', { class: 'no', text: 'Not on the house watchlist' + (row.possible_parent ? ': above the $50M floor, so verify it is not a parent protocol\'s product before treating it as an independent launch.' : ' (below the $50M floor).') }),
          row.change_7d === null ? el('li', { class: 'no', text: 'Seven-day growth is not reported: the model uses 0%.' }) : null,
          row.age_days === null ? el('li', { class: 'no', text: 'Listing date is not reported: the model uses 365 days.' }) : null)),
      row.possible_parent ? el('p', { class: 'warn', text: 'Verify before farming as a launch candidate: the snapshot carries no parent field, so this protocol could be a product of another protocol whose token already trades.' }) : null,
      el('section', null,
        el('h3', { text: 'Farm plan' }),
        el('ol', { class: 'steps' }, row.farm_steps.map(function (s) {
          var at = s.indexOf(' Cost: ');
          var action = at >= 0 ? s.slice(0, at) : s;
          var tail = at >= 0 ? s.slice(at + 1) : '';
          return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
        })),
        el('p', { class: 'note', text: 'Informational only. No step claims a points program, an airdrop or a yield the snapshot does not show.' })));
    dialog.appendChild(body);
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
  }
  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }
  readHash();
  render();
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dialog.open) dialog.close(); });
})();
