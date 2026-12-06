// Token Radar dashboard: reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the board ranked by EXPECTED VALUE: EV = implied FDV x P(launch) x 7.5% share.
// No network: every byte shown is in data.js. Plain HTML/CSS/JS, no libraries.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', minEv: 0, tab: 'pre-token', sort: 'implied', dir: -1, selected: null, showAll: false, focusQ: false };
  var SHARE = DATA.model.airdrop_share;

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtP(n) { return (n * 100).toFixed(1) + '%'; }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  // The recompute check: the page recomputes EV from the stored fields and checks the
  // number data.js carries, so the page's code and the board's data are visibly the same arithmetic.
  function recomputeEV(row) { return Math.max(1, Math.round(row.implied_fdv_usd * row.p_launch * SHARE)); }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The farm plan is the same derivation main.ts writes to board.json: category, chains, TVL and age
  // decide the action, the capital, the hold and every cost and time. No name is special-cased.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function topReason(r) {
    var c = [
      ['size', r.p_size, 'largest TVL tier'],
      ['growth', r.p_growth, 'strongest 7d growth'],
      ['age', r.p_age, 'longest no-token tenure'],
      ['chains', r.p_chains, 'widest chain spread'],
      ['category', r.p_category, 'highest category launch rate']
    ];
    var best = c[0];
    c.forEach(function (x) { if (x[1] > best[1]) best = x; });
    return best[2];
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (r.implied_value_usd < state.minEv) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'plaunch') { av = a.p_launch; bv = b.p_launch; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: DATA.model_version + ' model' }),
        el('span', { text: DATA.board_size + ' pre-token rows' })
      )
    );
  }

  function lede() {
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: 'Pre-token protocols ranked by expected airdrop value' }),
        el('p', { text: 'Ranked by expected airdrop value = implied FDV x P(launch) x ' + (SHARE * 100) + '% community share. Not by TVL: a smaller protocol that is likelier to launch can outrank a giant that probably never will. Expected value is a model, not a promise.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Top expected value' }), el('b', { text: fmtUsd(DATA.rows[0] ? DATA.rows[0].implied_value_usd : 0) })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: String(DATA.watchlist_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Global median multiple' }), el('b', { text: DATA.global_median_multiple.toFixed(4) }))
      )
    );
  }

  function top10() {
    var top = DATA.rows.slice().sort(function (a, b) { return b.implied_value_usd - a.implied_value_usd; }).slice(0, 10);
    var ol = el('ol', { class: 'top10' });
    top.forEach(function (r) {
      var li = el('li', {
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('b', { text: '#' + r.rank + ' ' + r.name }),
        el('span', { text: ' EV ' + fmtUsd(r.implied_value_usd) + ' · P(launch) ' + fmtP(r.p_launch) + ' · ' + topReason(r) })
      );
      ol.appendChild(li);
    });
    return el('section', { class: 'panel shortlist', 'aria-label': 'Top 10 must-farm protocols' },
      el('h2', { text: 'Top 10 Must-Farm' }),
      el('p', { class: 'sub', text: 'The ten highest expected airdrop values. Select one for its full breakdown and farm plan.' }),
      ol
    );
  }

  function quadrant() {
    var rs = DATA.rows;
    var logs = rs.map(function (r) { return Math.log10(Math.max(1, r.implied_fdv_usd)); });
    var minL = Math.min.apply(null, logs), maxL = Math.max.apply(null, logs);
    var ps = rs.map(function (r) { return r.p_launch; }).sort(function (a, b) { return a - b; });
    var medP = ps[Math.floor(ps.length / 2)];
    var ls = logs.slice().sort(function (a, b) { return a - b; });
    var medL = ls[Math.floor(ls.length / 2)];
    function X(p) { return 48 + p * 504; }
    function Y(l) { return 300 - ((l - minL) / (maxL - minL || 1)) * 280; }
    var s = '<svg viewBox="0 0 560 340" role="img" aria-label="Scatter plot of implied FDV against P launch for every pre-token protocol">';
    s += '<line x1="48" y1="300" x2="552" y2="300" stroke="#d8e2dc"/><line x1="48" y1="20" x2="48" y2="300" stroke="#d8e2dc"/>';
    s += '<line x1="' + X(medP).toFixed(1) + '" y1="20" x2="' + X(medP).toFixed(1) + '" y2="300" stroke="#0f7a5a" stroke-dasharray="4 4"/>';
    s += '<line x1="48" y1="' + Y(medL).toFixed(1) + '" x2="552" y2="' + Y(medL).toFixed(1) + '" stroke="#0f7a5a" stroke-dasharray="4 4"/>';
    s += '<text x="540" y="34" text-anchor="end" font-size="13" font-weight="600" fill="#0f7a5a">farm now</text>';
    [0, 0.25, 0.5, 0.75, 1].forEach(function (p) { s += '<text x="' + (p === 1 ? 550 : X(p).toFixed(0)) + '" y="318" text-anchor="' + (p === 1 ? 'end' : 'middle') + '" font-size="11" fill="#5f6f67">' + p.toFixed(2) + '</text>'; });
    [1e6, 1e7, 1e8, 1e9].forEach(function (v) {
      var l = Math.log10(v);
      if (l < minL || l > maxL) return;
      s += '<text x="44" y="' + (Y(l) + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="#5f6f67">' + fmtUsd(v) + '</text>';
    });
    s += '<text x="300" y="336" text-anchor="middle" font-size="11" fill="#5f6f67">P(launch)</text>';
    rs.forEach(function (r) {
      s += '<circle cx="' + X(r.p_launch).toFixed(1) + '" cy="' + Y(Math.log10(Math.max(1, r.implied_fdv_usd))).toFixed(1) + '" r="' + (r.rank <= 10 ? 5 : 3.5) + '" data-slug="' + esc(r.slug) + '" tabindex="0" role="button" aria-label="' + esc(r.name) + ', EV ' + fmtUsd(r.implied_value_usd) + '" fill="#0f7a5a" fill-opacity="' + (r.rank <= 10 ? 1 : 0.6) + '"><title>' + esc(r.name) + ' — EV ' + fmtUsd(r.implied_value_usd) + ', P(launch) ' + fmtP(r.p_launch) + '</title></circle>';
    });
    s += '</svg>';
    var box = el('section', { class: 'panel quad', 'aria-label': 'Radar quadrant' },
      el('h2', { text: 'Radar quadrant' }),
      el('p', { class: 'sub', text: 'Each dot is a pre-token protocol. Right means likelier to launch; higher means a larger implied FDV (log scale). Top-right is farm now. Select a dot for its detail.' }),
      el('div', { html: s })
    );
    box.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.getAttribute) { var slug = t.getAttribute('data-slug'); if (slug) openDetail(slug); }
    });
    box.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.getAttribute) {
        var slug = e.target.getAttribute('data-slug');
        if (slug) { e.preventDefault(); openDetail(slug); }
      }
    });
    return box;
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (a, r) { return a.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, slug, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; state.focusQ = true; writeHash(); render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); render(); });
    var chainSel = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; render(); });
    var evSel = el('select', { id: 'minev', 'aria-label': 'Minimum expected value' },
      [[0, 'Any EV'], [1e6, 'EV over $1M'], [5e6, 'EV over $5M'], [1e7, 'EV over $10M']].map(function (o) { return el('option', { value: String(o[0]), text: o[1], selected: state.minEv === o[0] ? 'selected' : null }); })
    );
    evSel.addEventListener('change', function () { state.minEv = Number(evSel.value); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSel),
      el('div', { class: 'field' }, el('label', { for: 'minev', text: 'Min EV' }), evSel),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' rows shown' : DATA.live.length + ' live-token protocols' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category, chain or minimum EV to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.minEv = 0; writeHash(); render(); } })
      ));
    }
    var shown = state.showAll ? list : list.slice(0, 100);
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    shown.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: fmtP(r.p_launch) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', null, el('span', { class: 'status', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    var foot = list.length > 100 ? el('div', { class: 'showall' },
      el('button', { class: 'button', type: 'button', text: state.showAll ? 'Show first 100 rows' : 'Show all ' + list.length + ' rows', onclick: function () { state.showAll = !state.showAll; render(); } }),
      el('span', { class: 'sub', text: 'Showing ' + shown.length + ' of ' + list.length + ' rows' })
    ) : null;
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest expected value first. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('plaunch', 'P(launch)'),
            sortHeader('implied', 'Expected value'),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      ),
      foot
    );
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
        el('td', null, el('span', { class: 'status', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model, w = m.weights, ex = DATA.excluded;
    function wRow(label, v) { return el('div', null, el('span', { text: label }), el('b', { class: 'num', text: Math.round(v * 100) + '% weight' })); }
    return el('section', { class: 'panel model' },
      el('h2', { text: 'Methodology — expected value, not TVL' }),
      el('div', { class: 'formula' }, 'EV = implied FDV x P(launch) x ' + (SHARE * 100) + '% community share'),
      el('p', { class: 'sub', text: 'Implied FDV = TVL x comp multiple. The multiple is the median mcap/TVL of launched peers in the same category. A category needs at least ' + m.peer_min + ' launched peers; with fewer, the global median multiple (' + DATA.global_median_multiple.toFixed(4) + ', from ' + DATA.comp_peer_count + ' launched peers) is used instead and the row is flagged.' }),
      el('p', { class: 'sub', text: 'The ' + (SHARE * 100) + '% community share is an assumption, not a measured fact: it assumes 7.5% of a launched token supply goes to the community. P(launch) is clamped between ' + m.p_floor + ' and ' + m.p_cap + '.' }),
      el('div', { class: 'equation' },
        wRow('Size (TVL)', w.size), wRow('7d growth', w.growth), wRow('Age with no token', w.age), wRow('Chain count', w.chains), wRow('Category launch rate', w.category),
        el('div', null, el('span', { text: 'P(launch)' }), el('b', { class: 'num', text: 'weighted sum of the five components' }))
      ),
      el('p', { class: 'sub', text: 'Excluded below the floor, by first matching reason: versioned names ' + ex.versioned + ', CEX ' + ex.cex + ', excluded categories (Bridge, Liquid Staking, Liquid Restaking, Restaked BTC) ' + ex.category + ', wrapped / staked / staking or exchange-prefixed names ' + ex.name + ' — ' + ex.total + ' in total.' })
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = farmSteps(row);
    var recomputed = recomputeEV(row);
    var ok = recomputed === row.implied_value_usd;
    var risks = [];
    if (row.age_days !== null && row.age_days > 1095) risks.push('Long no-token tenure: listed ' + fmtAge(row.age_days) + ' ago with no token yet.');
    if (row.p_category < 0.4) risks.push('Low category launch rate: P(category) is only ' + row.p_category.toFixed(2) + ' — few protocols in this category ever launch a token.');
    if (row.comp_fallback) risks.push('Fallback multiple used: the category had too few launched peers, so the global median multiple stands in for a category median.');
    if (risks.length === 0) risks.push('No flagged risk from these three checks.');
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Expected value, step by step' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Comp multiple' }), el('b', { class: 'num', text: row.comp_multiple.toFixed(4) + (row.comp_fallback ? ' (global median)' : '') })),
        el('div', null, el('span', { text: 'Implied FDV = TVL x multiple' }), el('b', { class: 'num', text: fmtUsd(row.implied_fdv_usd) })),
        el('div', null, el('span', { text: 'P(launch)' }), el('b', { class: 'num', text: fmtP(row.p_launch) })),
        el('div', null, el('span', { text: 'Community share (assumed)' }), el('b', { class: 'num', text: (SHARE * 100) + '%' })),
        el('div', null, el('span', { text: 'Expected value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) }))
      ),
      el('p', { class: ok ? 'sub' : 'flag', text: ok ? 'The page recomputes EV as ' + fmtUsd(recomputed) + ' — the same number board.json carries.' : 'Mismatch: the page recomputes EV as ' + fmtUsd(recomputed) + ', but board.json carries ' + fmtUsd(row.implied_value_usd) + '.' }),
      el('p', { class: 'sub', text: 'No token on record: market cap (mcap_usd) is null, and the snapshot carries no gecko_id, no symbol and no market cap for this protocol. This is an estimate, not a price.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Comparables' }),
      el('div', { class: 'equation' }, row.comps.map(function (c) {
        return el('div', null, el('span', { text: c.name }), el('b', { class: 'num', text: c.multiple.toFixed(4) + 'x' }));
      })),
      row.comp_fallback ? el('p', { class: 'flag', text: 'Global median used — category had too few peers (fewer than ' + DATA.model.peer_min + ' launched peers).' }) : el('p', { class: 'sub', text: 'Category median multiple from launched peers in this category.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'P(launch) components' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Size — ' + Math.round(DATA.model.weights.size * 100) + '%' }), el('b', { class: 'num', text: row.p_size.toFixed(2) })),
        el('div', null, el('span', { text: 'Growth — ' + Math.round(DATA.model.weights.growth * 100) + '%' }), el('b', { class: 'num', text: row.p_growth.toFixed(2) })),
        el('div', null, el('span', { text: 'Age — ' + Math.round(DATA.model.weights.age * 100) + '%' }), el('b', { class: 'num', text: row.p_age.toFixed(2) })),
        el('div', null, el('span', { text: 'Chains — ' + Math.round(DATA.model.weights.chains * 100) + '%' }), el('b', { class: 'num', text: row.p_chains.toFixed(2) })),
        el('div', null, el('span', { text: 'Category — ' + Math.round(DATA.model.weights.category * 100) + '%' }), el('b', { class: 'num', text: row.p_category.toFixed(2) })),
        el('div', null, el('span', { text: 'P(launch) total' }), el('b', { class: 'num', text: fmtP(row.p_launch) }))
      )
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Value per effort' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Farm capital' }), el('b', { class: 'num', text: fmtUsd(row.capital_usd) })),
        el('div', null, el('span', { text: 'EV per $1 of capital' }), el('b', { class: 'num', text: fmtUsd(row.ev_per_dollar) }))
      ),
      el('p', { class: 'sub', text: 'Expected value per dollar of farm capital: ' + fmtUsd(row.ev_per_dollar) + ' of EV for each $1 deployed.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Risk notes' }),
      el('ul', { class: 'risks' }, risks.map(function (t) { return el('li', { text: t }); }))
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(top10());
    shell.appendChild(quadrant());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.focusQ) {
      var q = document.getElementById('q');
      if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
      state.focusQ = false;
    }
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
