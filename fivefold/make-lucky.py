# Builds lucky.html (the LUCKY SLIP try-out) from blue.html. Run after changing blue.html:  python3 fivefold/make-lucky.py
# Same app, same data. Only the brand, the logo and the words change: ticket -> slip, pick -> selection.
import re, os
d = os.path.dirname(os.path.abspath(__file__))
h = open(os.path.join(d, 'blue.html')).read()
def rep(a, b, n=1):
    global h
    assert h.count(a) == n, (a[:60], h.count(a)); h = h.replace(a, b)
rep('<title>5 PICKS — Five Picks, One Ticket</title>', '<title>LUCKY SLIP — Five selections, one slip</title>')
rep("Five random picks from today's sport on one ticket. Every pick shows what it pays if it wins,", "Five random selections from today's sport on one Lucky Slip. Every selection shows what it pays if it wins,")
rep('<h1>Five picks.<br><em>One ticket.</em></h1>', '<h1 class="lk">Five selections.<br><em>One Lucky Slip.</em></h1>')
rep('<button class="cta" id="open">Buy a ticket</button>', '<button class="cta" id="open">Get your Lucky Slip</button>')
rep('<span>Random picks. You choose the sports, not the selections.</span>', '<span>Random selections. You choose the sports, we draw the rest.</span>')
rep('<a href="./">Try the dark design</a>', '<a href="blue.html">See it as 5 PICKS</a>')
# logo: a paper betting slip (torn bottom edge, five selection lines, a gold lucky clover stamp) in place of the ball
m = re.search(r'<svg class="mark".*?</svg>', h, re.S); assert m
slip = """<svg class="mark" viewBox="0 0 56 56" aria-hidden="true">
      <defs>
        <linearGradient id="sl-p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e3eaff"/></linearGradient>
        <linearGradient id="sl-r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a76"/><stop offset="1" stop-color="#d8002f"/></linearGradient>
        <radialGradient id="sl-g" cx="34%" cy="26%" r="78%"><stop offset="0" stop-color="#fffbd6"/><stop offset=".5" stop-color="#ffd21a"/><stop offset="1" stop-color="#f08a00"/></radialGradient>
      </defs>
      <g transform="rotate(-9 28 28)">
        <path d="M13 5h30a2 2 0 012 2v41l-4.250 4-4.250-4-4.250 4-4.250-4-4.250 4-4.250-4-4.250 4L11 48V7a2 2 0 012-2z" fill="rgba(0,5,60,.35)" transform="translate(1.500 2)"/>
        <path d="M13 5h30a2 2 0 012 2v41l-4.250 4-4.250-4-4.250 4-4.250-4-4.250 4-4.250-4-4.250 4L11 48V7a2 2 0 012-2z" fill="url(#sl-p)"/>
        <path d="M13 5h30a2 2 0 012 2v8H11V7a2 2 0 012-2z" fill="url(#sl-r)"/>
        <g fill="#fff"><circle cx="16" cy="10" r="1.300"/><circle cx="20" cy="10" r="1.300"/><circle cx="24" cy="10" r="1.300"/><circle cx="28" cy="10" r="1.300"/><circle cx="32" cy="10" r="1.300"/></g>
        <g stroke="#b7c4ea" stroke-width="2.200" stroke-linecap="round"><path d="M15.500 20.500h13M15.500 26h17M15.500 31.500h11M15.500 37h15M15.500 42.500h9"/></g>
        <g class="stamp"><circle cx="35.500" cy="35" r="8.200" fill="url(#sl-g)" stroke="#b86a00" stroke-width=".7"/>
          <g fill="#fff" stroke="#b86a00" stroke-width=".35" transform="translate(35.500 35) scale(.36) translate(-28 -28)">
            <path d="M28 28c-1-4.200-7.600-5.400-7.600-9.400a3.900 3.900 0 017.600-1.300 3.900 3.900 0 017.600 1.300c0 4-6.600 5.200-7.600 9.400z"/><path d="M28 28c1 4.200 7.600 5.400 7.600 9.400a3.900 3.900 0 01-7.600 1.300 3.900 3.900 0 01-7.600-1.300c0-4 6.600-5.200 7.600-9.400z"/>
            <path d="M28 28c-4.200 1-5.400 7.600-9.400 7.600a3.900 3.900 0 01-1.300-7.600 3.900 3.900 0 011.300-7.600c4 0 5.200 6.600 9.400 7.600z"/><path d="M28 28c4.200-1 5.400-7.600 9.400-7.600a3.900 3.900 0 011.300 7.600 3.900 3.900 0 01-1.300 7.600c-4 0-5.200-6.600-9.400-7.600z"/></g></g>
      </g>
    </svg>"""
slip = re.sub(r'(\d)\.(\d)00\b', r'\1.\2', slip).replace('.250', '.25')
h = h.replace(m.group(0), slip)
m = re.search(r'<span class="word"><b>.*?</b></span>', h, re.S); assert m
letters = lambda w, k0: ''.join('<i style="--i:%d">%s</i>' % (k0 + k, c) for k, c in enumerate(w))
h = h.replace(m.group(0), '<span class="word"><b class="w1">' + letters('LUCKY', 0) + '</b><b>' + letters('SLIP', 5) + '</b></span>')
h = h.replace('aria-label="5 Picks"', 'aria-label="Lucky Slip"')
css = '''
/* LUCKY SLIP try-out */
.logo .word{font-size:23px;display:inline-flex;gap:.22em}
.logo .word b.w1 i{background:linear-gradient(180deg,#fff,#dfe8ff);-webkit-background-clip:text;background-clip:text}
.hero h1.lk{font-size:clamp(31px,9.4vw,54px)}
@media (max-width:359px){.logo .word{font-size:18px}}

/* paper slips instead of balls */
.logo{gap:5px}
.logo .mark{width:46px;height:46px;filter:drop-shadow(0 5px 9px rgba(0,5,60,.5))}
.logo .mark .stamp{transform-origin:35.5px 35px;animation:stamp 5.5s cubic-bezier(.2,1.8,.4,1) infinite}
@keyframes stamp{0%,62%,100%{transform:none}70%{transform:scale(1.35) rotate(-14deg)}78%{transform:scale(.92)}}
.balls{filter:drop-shadow(0 10px 12px rgba(0,5,60,.5));align-items:flex-start;margin-bottom:22px}
html .balls i{--st:#ff1f44;width:clamp(44px,14.5vw,62px);height:auto;aspect-ratio:3/4;box-sizing:border-box;border-radius:7px 7px 0 0;box-shadow:none;padding:0;display:flex;align-items:center;justify-content:center;
  background:linear-gradient(180deg,var(--st) 0 17%,#fff 17%,#e6ecff)!important;
  -webkit-clip-path:polygon(0 0,100% 0,100% 92%,91.7% 100%,83.3% 92%,75% 100%,66.7% 92%,58.3% 100%,50% 92%,41.7% 100%,33.3% 92%,25% 100%,16.7% 92%,8.3% 100%,0 92%);clip-path:polygon(0 0,100% 0,100% 92%,91.7% 100%,83.3% 92%,75% 100%,66.7% 92%,58.3% 100%,50% 92%,41.7% 100%,33.3% 92%,25% 100%,16.7% 92%,8.3% 100%,0 92%)}
html .balls i::before,html .balls i::after{content:none}
html .balls i:nth-child(odd){rotate:-6deg}
html .balls i:nth-child(even){rotate:5deg;margin-top:6px}
html .balls i:nth-child(2){--st:#ffd21a}html .balls i:nth-child(3){--st:#0a1f8f}html .balls i:nth-child(4){--st:#39b8ff}html .balls i:nth-child(5){--st:#ff4fa3}
html .balls i svg,html .balls i:nth-child(1) svg,html .balls i:nth-child(5) svg{color:#0a1f6e;width:56%;height:auto;aspect-ratio:1;flex:none;margin-top:8%}
html .pick .ic,html .ev .ic,html .ic{--st:#39b8ff;width:34px;height:42px;border-radius:5px 5px 0 0;box-shadow:none;padding-top:7px;color:#0a1f6e!important;
  background:linear-gradient(180deg,var(--st) 0 7px,#fff 7px,#e6ecff)!important;-webkit-clip-path:polygon(0 0,100% 0,100% 92%,91.7% 100%,83.3% 92%,75% 100%,66.7% 92%,58.3% 100%,50% 92%,41.7% 100%,33.3% 92%,25% 100%,16.7% 92%,8.3% 100%,0 92%);clip-path:polygon(0 0,100% 0,100% 92%,91.7% 100%,83.3% 92%,75% 100%,66.7% 92%,58.3% 100%,50% 92%,41.7% 100%,33.3% 92%,25% 100%,16.7% 92%,8.3% 100%,0 92%)}
html .ic::before,html .ic::after{content:none}
html .ic svg{width:64%;height:auto}
html .ic.s-racing{--st:#ffd21a}html .ic.s-football{--st:#2ee6a8}html .ic.s-basketball{--st:#ff8a1f}html .ic.s-americanfootball{--st:#ff1f44}html .ic.s-icehockey{--st:#39b8ff}
html .ic.s-baseball{--st:#ff4fa3}html .ic.s-rugby{--st:#08a56f}html .ic.s-tennis{--st:#c6f21a}html .ic.s-handball{--st:#9a5cff}
html .tpicks .pick .ic{width:30px;height:37px}
html .tsheet .tinst .pwball{border-radius:8px 8px 0 0;width:52px;height:64px;box-shadow:none;-webkit-clip-path:polygon(0 0,100% 0,100% 92%,91.7% 100%,83.3% 92%,75% 100%,66.7% 92%,58.3% 100%,50% 92%,41.7% 100%,33.3% 92%,25% 100%,16.7% 92%,8.3% 100%,0 92%);clip-path:polygon(0 0,100% 0,100% 92%,91.7% 100%,83.3% 92%,75% 100%,66.7% 92%,58.3% 100%,50% 92%,41.7% 100%,33.3% 92%,25% 100%,16.7% 92%,8.3% 100%,0 92%);background:linear-gradient(180deg,#fff7b8,#ffd21a 50%,#f08a00)}
html .tsheet .tinst .pwball::after{content:none}
html .tsheet .tinst .pw{width:52px;height:64px;filter:drop-shadow(0 0 14px rgba(255,210,26,.8))}
@media (prefers-reduced-motion:reduce){.logo .mark .stamp{animation:none}}
'''
rep('</style>', css + '</style>')
# words: every piece of text the app writes is put through this, so the shared app.js needs no changes
words = r'''<script>
(function(){
  var R = [[/5 PICKS/g, 'LUCKY SLIP'], [/\btickets\b/gi, 'slips'], [/\bticket\b/gi, 'slip'], [/\bpicks\b/gi, 'selections'], [/\bpick\b/gi, 'selection']];
  var keep = function(m, to){ return m === m.toUpperCase() ? to.toUpperCase() : m[0] === m[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to; };
  var fix = function(s){ R.forEach(function(r){ s = s.replace(r[0], function(m){ return r[1] === 'LUCKY SLIP' ? r[1] : keep(m, r[1]); }); }); return s; };
  var walk = function(n){
    if (n.nodeType === 3) { var v = fix(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return; }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(n.nodeName)) return;
    for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
  };
  walk(document.body);
  new MutationObserver(function(ms){ ms.forEach(function(m){ if (m.type === 'characterData') walk(m.target); else [].forEach.call(m.addedNodes, walk); }); })
    .observe(document.body, { childList: true, subtree: true, characterData: true });
})();
</script>
'''
k = h.index('<script src="app.js'); h = h[:k] + words + h[k:]
open(os.path.join(d, 'lucky.html'), 'w').write(h)
print('lucky.html written')
