# Builds the SPORT SPIN version of the site from the LUCKY SLIP pages: same pages, same accounts, same rules, new name and a slot-style reveal.
# Run after make-lucky.py:  python3 fivefold/make-spin.py
# Output: spin.html, spin-account.html, spin-support.html, spin-rules.html, spin-terms.html, spin-privacy.html, spin-free-entry.html
import os, re, math
d = os.path.dirname(os.path.abspath(__file__))
PAGES = {'lucky.html': 'spin.html', 'account.html': 'spin-account.html', 'support.html': 'spin-support.html', 'ls-rules.html': 'spin-rules.html',
         'ls-terms.html': 'spin-terms.html', 'ls-privacy.html': 'spin-privacy.html', 'ls-free-entry.html': 'spin-free-entry.html'}

def keep(m, to):
    w = m.group(0); return to.upper() if w.isupper() else to.capitalize() if w[0].isupper() else to
def words(t):
    t = t.replace('LUCKY SLIP', 'SPORT SPIN').replace('LUCKYSLIP', 'SPORTSPIN').replace('Lucky Slip', 'Sport Spin').replace('Lucky slip', 'Sport Spin').replace('lucky slip', 'Sport Spin')
    t = re.sub(r'\bslips\b', lambda m: keep(m, 'spins'), t, flags=re.I)
    return re.sub(r'\bslip\b', lambda m: keep(m, 'spin'), t, flags=re.I)
def text_only(html):     # reword only the text between tags, never scripts, styles or attributes
    parts = re.split(r'(<style[\s\S]*?</style>|<script[\s\S]*?</script>|<!--[\s\S]*?-->|<[^>]+>)', html)
    return ''.join(p if p.startswith('<') else words(p) for p in parts)

# the logo: a spinning-arrows tile in the same family as the slip icon, and the SPORTSPIN wordmark
def pt(a, r=10.4, cx=28, cy=32.5): return (cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a)))
def arc(a0, a1): (x0, y0), (x1, y1) = pt(a0), pt(a1); return 'M%.2f %.2fA10.4 10.4 0 0 1 %.2f %.2f' % (x0, y0, x1, y1)
def head(a):      # arrow head at angle a on the circle, pointing clockwise
    (x, y) = pt(a); t = math.radians(a + 90); n = math.radians(a)
    tip = (x + 4.6 * math.cos(t), y + 4.6 * math.sin(t)); l = (x + 3.6 * math.cos(n), y + 3.6 * math.sin(n)); r = (x - 3.6 * math.cos(n), y - 3.6 * math.sin(n))
    return 'M%.2f %.2fL%.2f %.2fL%.2f %.2fZ' % (tip[0], tip[1], l[0], l[1], r[0], r[1])
MARK = ('<svg class="mark" viewBox="0 0 56 56" aria-hidden="true"><defs>'
  '<linearGradient id="sl-p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e3eaff"/></linearGradient>'
  '<linearGradient id="sl-r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a76"/><stop offset="1" stop-color="#d8002f"/></linearGradient>'
  '<radialGradient id="sl-g" cx="34%" cy="26%" r="78%"><stop offset="0" stop-color="#fffbd6"/><stop offset=".5" stop-color="#ffd21a"/><stop offset="1" stop-color="#f08a00"/></radialGradient></defs>'
  '<g transform="rotate(-9 28 28)">'
  '<rect x="9" y="6" width="38" height="44" rx="8" fill="rgba(0,5,60,.35)" transform="translate(1.5 2)"/>'
  '<rect x="9" y="6" width="38" height="44" rx="8" fill="url(#sl-p)"/>'
  '<path d="M17 6h22a8 8 0 018 8v2H9v-2a8 8 0 018-8z" fill="url(#sl-r)"/>'
  '<g fill="#fff"><circle cx="20" cy="11" r="1.3"/><circle cx="24" cy="11" r="1.3"/><circle cx="28" cy="11" r="1.3"/><circle cx="32" cy="11" r="1.3"/><circle cx="36" cy="11" r="1.3"/></g>'
  '<g fill="none" stroke="#0a1f8f" stroke-width="3.1" stroke-linecap="round"><path d="' + arc(-165, -50) + '"/><path d="' + arc(15, 130) + '"/></g>'
  '<path d="' + head(-40) + head(140) + '" fill="#0a1f8f"/>'
  '<circle cx="28" cy="32.5" r="5.4" fill="url(#sl-g)" stroke="#b86a00" stroke-width=".8"/>'
  '<path d="M28 29.2l.95 2.1 2.3.25-1.7 1.55.47 2.25L28 34.2l-2.02 1.15.47-2.25-1.7-1.55 2.3-.25z" fill="#7a4300"/>'
  '</g></svg>')
WORD = '<span class="word"><b class="w1">' + ''.join('<i style="--i:%d">%s</i>' % (i, c) for i, c in enumerate('SPORT')) + '</b><b>' + ''.join('<i style="--i:%d">%s</i>' % (i + 5, c) for i, c in enumerate('SPIN')) + '</b></span>'

def brand(h):
    n_mark = len(re.findall(r'<svg class="mark"[\s\S]*?</svg>', h)); assert n_mark == 1, n_mark
    h = re.sub(r'<svg class="mark"[\s\S]*?</svg>', lambda m: MARK, h, count=1)
    assert len(re.findall(r'<span class="word">[\s\S]*?</span>', h)) == 1
    h = re.sub(r'<span class="word">[\s\S]*?</span>', lambda m: WORD, h, count=1)
    h = h.replace('aria-label="Lucky Slip home"', 'aria-label="Sport Spin home"').replace('aria-label="Lucky Slip"', 'aria-label="Sport Spin"')
    for a, b in PAGES.items(): h = h.replace('href="%s"' % a, 'href="%s"' % b)
    h = re.sub(r'\b(content|aria-label|title|alt|placeholder)="([^"]*)"', lambda m: m.group(1) + '="' + words(m.group(2)) + '"', h)   # wording that lives in attributes
    return text_only(h)

# runs on every Sport Spin page: rewords anything the page writes later (from scripts) and keeps links inside the Sport Spin pages
LIVE = r'''<script>
(function(){
  var MAP = { 'lucky.html': 'spin.html', 'account.html': 'spin-account.html', 'support.html': 'spin-support.html', 'ls-rules.html': 'spin-rules.html', 'ls-terms.html': 'spin-terms.html', 'ls-privacy.html': 'spin-privacy.html', 'ls-free-entry.html': 'spin-free-entry.html',
    'rules.html': 'spin-rules.html', 'terms.html': 'spin-terms.html', 'privacy.html': 'spin-privacy.html', 'free-entry.html': 'spin-free-entry.html' };
  var keep = function(m, to){ return m === m.toUpperCase() ? to.toUpperCase() : m[0] === m[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to; };
  var fix = function(s){
    return s.replace(/LUCKY ?SLIP/g, function(m){ return m.indexOf(' ') < 0 ? 'SPORTSPIN' : 'SPORT SPIN'; }).replace(/Lucky Slip/gi, 'Sport Spin').replace(/5 PICKS/g, 'SPORT SPIN')
      .replace(/\bBuy another\b/g, 'Spin again').replace(/\b(tickets|slips)\b/gi, function(m){ return keep(m, 'spins'); }).replace(/\b(ticket|slip)\b/gi, function(m){ return keep(m, 'spin'); })
      .replace(/\bpicks\b/gi, function(m){ return keep(m, 'selections'); }).replace(/\bpick\b/gi, function(m){ return keep(m, 'selection'); });
  };
  var walk = function(n){
    if (n.nodeType === 3) { var v = fix(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return; }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(n.nodeName)) return;
    if (n.nodeName === 'A') { var hr = n.getAttribute('href') || '', f = hr.split(/[?#]/)[0]; if (MAP[f]) n.setAttribute('href', MAP[f] + hr.slice(f.length)); }
    for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
  };
  walk(document.body);
  new MutationObserver(function(ms){ ms.forEach(function(m){ if (m.type === 'characterData') walk(m.target); else [].forEach.call(m.addedNodes, walk); }); })
    .observe(document.body, { childList: true, subtree: true, characterData: true });
})();
</script>
'''
REEL_CSS = '''
/* SPORT SPIN: the slot-style reveal of the five selections */
.reel{--rh:64px;position:relative;height:var(--rh);overflow:hidden;border-radius:16px;margin:0 0 8px;border:1px solid rgba(255,255,255,.28);background:linear-gradient(180deg,rgba(0,6,60,.55),rgba(20,40,170,.35) 50%,rgba(0,6,60,.55));box-shadow:inset 0 10px 14px -8px rgba(0,0,30,.8),inset 0 -10px 14px -8px rgba(0,0,30,.8)}
.reel::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(180deg,rgba(5,15,74,.85),transparent 28%,transparent 72%,rgba(5,15,74,.85))}
.reel .strip{animation:reelspin var(--t) cubic-bezier(.13,.7,.16,1) var(--w) both;will-change:transform}
.reel .cell{height:var(--rh);display:flex;align-items:center;overflow:hidden}
.reel .cell .pick{flex:1;margin:0;border:0;background:none;box-shadow:none;animation:none!important;padding-top:0;padding-bottom:0;min-width:0}
.reel .cell .pick .tx b,.reel .cell .pick .tx span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
@keyframes reelspin{from{transform:translateY(0)}to{transform:translateY(calc(-1 * var(--n) * var(--rh)))}}
.tpicks .pick.landed{animation:reelland .42s cubic-bezier(.2,1.7,.4,1) 0s both!important}
@keyframes reelland{0%{transform:scale(.94);box-shadow:0 0 0 0 rgba(255,210,26,0)}45%{transform:scale(1.025);box-shadow:0 0 0 3px rgba(255,210,26,.9),0 0 26px rgba(255,210,26,.7)}100%{transform:none;box-shadow:0 0 0 0 rgba(255,210,26,0)}}
.tmodal .tcould,.tmodal .tbtns{transition:opacity .35s ease}
.tmodal.spinning .tcould,.tmodal.spinning .tbtns{opacity:0;pointer-events:none}
'''

for src, out in PAGES.items():
    h = open(os.path.join(d, src)).read()
    if src == 'lucky.html':
        def rep(a, b, n=1):
            global h
            assert h.count(a) == n, (a[:60], h.count(a)); h = h.replace(a, b)
        rep('<button class="cta" id="open">Generate my Lucky Slip', '<button class="cta" id="open">Spin now')
        rep('Generate <span data-stake>£2</span> slip', 'Spin <span data-stake>£2</span>')
        rep("window.FF_TICKET = 'Lucky Slip';", "window.FF_TICKET = 'Spin'; window.FF_SPIN = true; window.FF_ACCOUNT_URL = 'spin-account.html';")
        i = h.index("var R = [[/5 PICKS/g, 'LUCKY SLIP']"); j = h.index('</script>', i) + len('</script>')
        i = h.rfind('<script>', 0, i); h = h[:i] + LIVE.strip() + h[j:]            # the Lucky Slip word-swap script is replaced by the Sport Spin one
        rep('</style>', REEL_CSS + '</style>', h.count('</style>')) if h.count('</style>') == 1 else None
        if REEL_CSS not in h: k = h.rindex('</style>'); h = h[:k] + REEL_CSS + h[k:]
        h = brand(h)
    else:
        h = brand(h); k = h.rindex('</body>'); h = h[:k] + LIVE + h[k:]
    assert 'Lucky Slip' not in re.sub(r'<script[\s\S]*?</script>', '', h), out
    open(os.path.join(d, out), 'w').write(h)
print('Sport Spin pages written:', ', '.join(PAGES.values()))
