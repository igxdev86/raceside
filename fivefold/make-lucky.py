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
# logo: a lucky clover on the ball in place of the 5, and the LUCKY SLIP wordmark
i = h.index('<path d="M22.9 19.6'); j = h.index('/>', i) + 2
clover = ('<g fill="url(#lg-5)" stroke="#8f001f" stroke-width=".5"><path d="M28 28c-1-4.2-7.600-5.400-7.600-9.400a3.900 3.900 0 017.600-1.300 3.900 3.900 0 017.600 1.300c0 4-6.600 5.200-7.600 9.400z"/>'
          '<path d="M28 28c1 4.200 7.600 5.400 7.600 9.400a3.900 3.900 0 01-7.600 1.300 3.900 3.900 0 01-7.600-1.300c0-4 6.600-5.200 7.600-9.400z" transform="rotate(0 28 28)"/>'
          '<path d="M28 28c-4.200 1-5.400 7.600-9.400 7.600a3.900 3.900 0 01-1.300-7.600 3.900 3.900 0 011.300-7.600c4 0 5.200 6.600 9.400 7.600z"/>'
          '<path d="M28 28c4.200-1 5.400-7.600 9.400-7.600a3.900 3.900 0 011.300 7.600 3.900 3.900 0 01-1.300 7.600c-4 0-5.200-6.600-9.400-7.600z"/></g>')
h = h[:i] + clover + h[j:]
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
