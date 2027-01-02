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
rep('<button class="cta" id="open">Buy a ticket</button>', '<button class="cta" id="open">Generate my Lucky Slip</button>')
rep('<span>Random picks. You choose the sports, not the selections.</span>', '<span>Random selections. You choose the sports, we draw the rest.</span>')
rep('<a href="./">Try the dark design</a>', '')   # a customer site does not link to the other designs
# sportsbook-style home
import json
ICONS = json.loads(re.search(r'window\.FF_ICONS=(\{.*?\});</script>', h, re.S).group(1))
rep('<div class="hero">', '<div class="hero"><div class="hbg" aria-hidden="true">' + ICONS['football'] + ICONS['racing'] + ICONS['basketball'] + '</div><span class="heye">A new way to win for sports fans</span>')
rep('<a class="freelink" href="free-entry.html">or enter free by post · no purchase necessary</a>', '<a class="offerbar" href="account.html" hidden><i aria-hidden="true">★</i><span><b>£5 FREE</b><small><em data-offer-n>3</em> free entries when you join · new players</small></span><u>Claim</u></a>\n    <button class="demobtn" data-demo><i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></i><span><b>Try a demo slip</b><small>Free · no sign-up · uses today\'s real events</small></span></button>\n    <a class="freelink" href="free-entry.html">or enter free by post · no purchase necessary</a>\n    <div id="book"></div>')
COINS = '<svg class="stkart" viewBox="0 0 120 120" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="5"><ellipse cx="60" cy="88" rx="38" ry="12"/><path d="M22 88v-14M98 88v-14"/><ellipse cx="60" cy="74" rx="38" ry="12"/><path d="M22 74v-14M98 74v-14"/><ellipse cx="60" cy="60" rx="38" ry="12"/><path d="M22 60v-14M98 60v-14"/><ellipse cx="60" cy="46" rx="38" ry="12"/></g><path d="M60 39v14M54 43h9a3 3 0 0 1 0 6h-6" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>'
STEP = lambda d, lab: '<button class="stkbtn" data-step="%s" aria-label="%s"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="%s" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg></button>' % (d, lab, 'M5 12h14' if d == '-1' else 'M5 12h14M12 5v14')
STAKE = ('<div class="stake">' + COINS + '<div class="stktop"><b>Slip price</b><span>5 selections · instant prize every entry</span></div>'
    + '<div class="stkrow">' + STEP('-1', 'Lower slip price') + '<output class="stkamt" data-stake aria-live="polite">£2</output>' + STEP('1', 'Higher slip price') + '</div>'
    + '<div class="hprices" role="group" aria-label="Slip price"></div>'
    + '<p class="stknote">Amounts below show what each selection pays on a <b data-stake>£2</b> slip</p></div>')
rep('<button class="cta" id="open">', STAKE + '\n    <button class="cta" id="open">')
rep('<div class="tabs"', '<div class="stakebar" hidden><div class="sbstep">' + STEP('-1', 'Lower slip price') + '<output data-stake>£2</output>' + STEP('1', 'Higher slip price') + '</div><button class="sbgo" data-open>Generate <span data-stake>£2</span> slip</button></div>\n<div class="tabs"')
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
/* site text in the same family as the logo */
:root{--round:'Poppins',system-ui,-apple-system,'Segoe UI',sans-serif}
body{letter-spacing:-.005em}
.hero h1.lk{letter-spacing:-.03em}
.cta{letter-spacing:-.01em}
.od small{font-size:12px}.od b{font-size:15px}
.bt h2{letter-spacing:-.02em}
.tabs button{font-size:12.5px}
@font-face{font-family:'LogoFont';font-style:italic;font-weight:900;font-display:swap;src:url(fonts/poppins-latin-900-italic.woff2) format('woff2')}
.logo .word{font-family:'LogoFont',var(--round);font-size:26px;display:inline-flex;gap:0;letter-spacing:-.02em;text-shadow:none}
.logo .word b{filter:drop-shadow(0 1.5px 0 #06104f) drop-shadow(0 3px 0 #06104f) drop-shadow(0 5px 6px rgba(0,5,60,.55))}
.logo .word b i{padding:.06em .13em .12em .02em;margin-right:-.115em;-webkit-text-stroke:.6px rgba(255,255,255,.001)}
.logo .word b.w1 i:last-child{margin-right:-.115em}
.logo .word b.w1 i{background:linear-gradient(180deg,#fff,#dfe8ff);-webkit-background-clip:text;background-clip:text}
.hero h1.lk{font-size:clamp(31px,9.4vw,54px)}
@media (max-width:359px){.logo .word{font-size:20px}}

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
html .balls i:nth-child(1){--st:#ffd21a}html .balls i:nth-child(2){--st:#2ee6a8}html .balls i:nth-child(3){--st:#ff8a1f}html .balls i:nth-child(4){--st:#ff1f44}html .balls i:nth-child(5){--st:#ff4fa3}   /* same colour per sport as every other slip icon */
html .balls i svg,html .balls i:nth-child(1) svg,html .balls i:nth-child(5) svg{color:#0a1f6e;width:56%;height:auto;aspect-ratio:1;flex:none;margin-top:0;display:block}
html .pick .ic,html .ev .ic,html .ic{--st:#39b8ff;width:34px;height:42px;border-radius:5px 5px 0 0;box-shadow:none;padding-top:7px;color:#0a1f6e!important;
  background:linear-gradient(180deg,var(--st) 0 7px,#fff 7px,#e6ecff)!important;-webkit-clip-path:polygon(0 0,100% 0,100% 92%,91.7% 100%,83.3% 92%,75% 100%,66.7% 92%,58.3% 100%,50% 92%,41.7% 100%,33.3% 92%,25% 100%,16.7% 92%,8.3% 100%,0 92%);clip-path:polygon(0 0,100% 0,100% 92%,91.7% 100%,83.3% 92%,75% 100%,66.7% 92%,58.3% 100%,50% 92%,41.7% 100%,33.3% 92%,25% 100%,16.7% 92%,8.3% 100%,0 92%)}
html .ic::before,html .ic::after{content:none}
html .ic svg{width:64%;height:auto}
html .ic.s-racing{--st:#ffd21a}html .ic.s-football{--st:#2ee6a8}html .ic.s-basketball{--st:#ff8a1f}html .ic.s-americanfootball{--st:#ff1f44}html .ic.s-icehockey{--st:#39b8ff}
/* every slip icon: the symbol sits dead centre of the white paper (below the coloured band, above the torn edge) */
html .ic{--h:42px;--b:7px;height:var(--h);box-sizing:border-box;display:grid!important;place-items:center;line-height:0;padding:var(--b) 0 calc(var(--h)*.08)!important;background:linear-gradient(180deg,var(--st) 0 var(--b),#fff var(--b),#e6ecff)!important}
html .ic svg{display:block;margin:0}
html .tpicks .pick .ic{--h:37px;--b:6px}
html .ic.sm{--h:26px;--b:5px;display:inline-grid!important}
html .bsheet .opt .ic.sm{display:grid!important}
html .bt h2 .ic.sm{--h:30px;--b:6px}
html .balls i{display:grid;place-items:center;padding:0}
html .balls i svg{transform:translateY(10.7%)}   /* the white paper's centre is a little below the slip's centre */
/* small version for chips, the sports bar and section titles */
html .ic.sm{display:inline-grid;place-items:center;flex:none;vertical-align:-6px;width:21px;height:26px;padding-top:5px;border-radius:3px 3px 0 0;background:linear-gradient(180deg,var(--st) 0 5px,#fff 5px,#e6ecff)!important;filter:drop-shadow(0 1px 2px rgba(0,8,70,.5))}
html .ic.sm svg{width:66%;height:auto}
.bsheet .opt .ic.sm{display:grid;margin:0 auto 5px}
.bnav .ic.sm{vertical-align:0}
.bt h2{display:flex;align-items:center;gap:9px}
.bt h2 .ic.sm{width:24px;height:30px;padding-top:6px;background:linear-gradient(180deg,var(--st) 0 6px,#fff 6px,#e6ecff)!important}
html .ic.s-cricket{--st:#7ad33b}html .ic.s-golf{--st:#12b886}html .ic.s-combat{--st:#b46bff}html .ic.s-other{--st:#ff4fa3}
html .ic.s-baseball{--st:#ff6b6b}html .ic.s-rugby{--st:#08a56f}html .ic.s-tennis{--st:#c6f21a}html .ic.s-handball{--st:#5f6bff}
html .tpicks .pick .ic{width:30px;height:37px}
html .tsheet .tinst .pwball{border-radius:8px 8px 0 0;width:52px;height:64px;box-shadow:none;-webkit-clip-path:polygon(0 0,100% 0,100% 92%,91.7% 100%,83.3% 92%,75% 100%,66.7% 92%,58.3% 100%,50% 92%,41.7% 100%,33.3% 92%,25% 100%,16.7% 92%,8.3% 100%,0 92%);clip-path:polygon(0 0,100% 0,100% 92%,91.7% 100%,83.3% 92%,75% 100%,66.7% 92%,58.3% 100%,50% 92%,41.7% 100%,33.3% 92%,25% 100%,16.7% 92%,8.3% 100%,0 92%);background:linear-gradient(180deg,#fff7b8,#ffd21a 50%,#f08a00)}
html .tsheet .tinst .pwball::after{content:none}
html .tsheet .tinst .pw{width:52px;height:64px;filter:drop-shadow(0 0 14px rgba(255,210,26,.8))}
@media (prefers-reduced-motion:reduce){.logo .mark .stamp{animation:none}}
'''
css += r'''
/* ---- sportsbook-style home ---- */
.hero{position:relative;z-index:0}
.hbg{position:absolute;inset:-12px -16px -40px;overflow:hidden;pointer-events:none;z-index:-1}
.hbg svg{position:absolute;color:#fff;opacity:.07}
.hbg svg:nth-child(1){width:210px;height:210px;left:-70px;top:-24px;rotate:-18deg}
.hbg svg:nth-child(2){width:170px;height:170px;right:-46px;top:70px;rotate:12deg}
.hbg svg:nth-child(3){width:140px;height:140px;left:34%;top:210px;opacity:.05}
.heye{display:inline-block;padding:7px 14px;border-radius:999px;background:rgba(255,210,26,.16);border:1px solid rgba(255,210,26,.6);color:#ffd21a;font-size:11.5px;font-weight:900;letter-spacing:.1em;text-transform:uppercase}
.hero .heye{margin:0 0 16px}
.balls{margin-bottom:16px}
html .balls i{width:clamp(38px,12vw,52px)}
.stake{position:relative;overflow:hidden;margin:18px 0 14px;padding:14px 14px 12px;border-radius:22px;text-align:center;border:1px solid rgba(255,255,255,.34);
  background:linear-gradient(160deg,rgba(255,255,255,.24),rgba(255,255,255,.07) 55%,rgba(0,12,90,.28));box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 16px 36px rgba(0,6,60,.45);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
.stake::before{content:"";position:absolute;inset:0 0 auto 0;height:46%;background:linear-gradient(180deg,rgba(255,255,255,.2),transparent);pointer-events:none}
.pick .rsv{display:block;font-style:normal;font-size:11px;font-weight:600;line-height:1.35;opacity:.72;margin-top:2px;white-space:normal;overflow-wrap:anywhere}
html #prices{display:grid;grid-auto-flow:row;grid-template-columns:repeat(5,1fr);grid-auto-columns:auto;gap:7px}
html .bsheet #prices .opt,html #prices .opt{min-width:0;padding:10px 0;font-size:14px;text-align:center}
#events .opt .ic.sm,.opts .opt .ic.sm{margin-right:5px}
.bsheet .opt .ic.sm{margin:0 auto 5px}
.offerbar{display:flex;align-items:center;gap:12px;margin:0 0 14px;padding:10px 12px 10px 12px;border-radius:20px;text-decoration:none;color:#3b2400;background:linear-gradient(180deg,#fff7b8,#ffd21a 48%,#f08a00);box-shadow:inset 0 1px 0 rgba(255,255,255,.85),0 12px 28px rgba(240,138,0,.38)}
.offerbar[hidden]{display:none}
.offerbar i{flex:none;font-style:normal;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font-size:20px;color:#fff;background:linear-gradient(180deg,#ff5a6e,#e0142f);box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.offerbar span{flex:1;min-width:0}
.offerbar b{display:block;font-family:'LogoFont',var(--round);font-style:italic;font-weight:900;font-size:24px;line-height:1;letter-spacing:-.01em}
.offerbar small{display:block;font-size:12.5px;font-weight:700;line-height:1.3;margin-top:3px}
.offerbar em{font-style:normal}
.offerbar u{flex:none;text-decoration:none;font-weight:900;font-size:14px;color:#fff;background:#0a1f8f;border-radius:999px;padding:9px 14px}
html.is-signed .offerbar{display:none}
.demobtn{display:flex;align-items:center;gap:12px;width:100%;margin:14px 0 2px;padding:11px 16px 11px 12px;border-radius:999px;cursor:pointer;text-align:left;font:inherit;color:#fff;border:1px solid rgba(255,255,255,.4);
  background:linear-gradient(180deg,rgba(255,255,255,.26),rgba(255,255,255,.07) 55%,rgba(0,12,90,.25));box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 10px 24px rgba(0,6,60,.4);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);transition:transform .1s}
.demobtn:active{transform:scale(.98)}
.demobtn i{flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;color:#3b2400;background:linear-gradient(180deg,#fff7b8,#ffd21a 50%,#f08a00);box-shadow:inset 0 1px 0 rgba(255,255,255,.85),0 0 0 0 rgba(255,210,26,.6);animation:demopulse 2.2s ease-out infinite}
.demobtn i svg{width:20px;height:20px;margin-left:2px}
.demobtn span{min-width:0}
.demobtn b{display:block;font-size:16px;font-weight:900;line-height:1.2}
.demobtn small{display:block;font-size:12px;font-weight:600;opacity:.8;line-height:1.3;margin-top:1px}
@keyframes demopulse{0%{box-shadow:inset 0 1px 0 rgba(255,255,255,.85),0 0 0 0 rgba(255,210,26,.65)}70%,100%{box-shadow:inset 0 1px 0 rgba(255,255,255,.85),0 0 0 12px rgba(255,210,26,0)}}
html.is-signed .demobtn{display:none}
.thead .demotag{font-style:normal;display:inline-block;margin-right:7px;padding:3px 8px;border-radius:999px;font-weight:900;letter-spacing:.08em;color:#3b2400;background:linear-gradient(180deg,#fff7b8,#ffd21a 50%,#f08a00)}
.tdemo{margin:12px 2px 0;font-size:12.5px;line-height:1.45;color:rgba(255,255,255,.78);text-align:center}
.tmodal.spinning .tdemo{opacity:0}
.tmodal .tdemo{transition:opacity .35s ease}
@media (prefers-reduced-motion:reduce){.demobtn i{animation:none}}
/* every pop-up is one solid sheet: page pinned behind it, fixed header and buttons, only the middle scrolls */
.tmodal,.hmodal{touch-action:none;overscroll-behavior:none;height:100%;height:100dvh}
.tmodal{animation-duration:.18s}
.tmodal:not(.bmodal) .tsheet{display:flex;flex-direction:column;overflow:hidden;max-height:92vh;max-height:min(92dvh,760px);padding:14px 0 0;touch-action:auto}
.tmodal:not(.bmodal) .thead{flex:none;padding:6px 56px 10px}
.tmodal:not(.bmodal) .thead small{white-space:nowrap}
.tmodal .tbody{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y;padding:0 16px 6px}
.tmodal:not(.bmodal) .tbtns{position:static;flex:none;margin:0;padding:12px 16px calc(14px + env(safe-area-inset-bottom));background:#0a1157;border-top:1px solid rgba(255,255,255,.14)}
.tmodal.re,.tmodal.re .tsheet{animation:none}
.tmodal:not(.bmodal) .tpicks,.tmodal:not(.bmodal) .tpicks .pick{animation:none}
.tmodal .tdemo{margin:8px 2px 2px;font-size:12px}
@media (max-width:359px){.tmodal:not(.bmodal) .thead{padding:6px 50px 10px 14px;text-align:left}.tmodal:not(.bmodal) .thead small{letter-spacing:.08em;font-size:11px}}
.bmodal .bsheet{display:flex;flex-direction:column;overflow:hidden;max-height:92vh;max-height:92dvh;padding:0;touch-action:auto}
.bmodal .bsheet h2{flex:none;margin:0;padding:20px 64px 12px 18px;font-size:22px}
.bmodal .bsheet .tx-close{top:12px;right:12px}
.bmodal .bbody{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y;padding:2px 18px 6px}
.bmodal .bbody .lab{margin:0 2px 7px}
.bmodal .bbody .opts{gap:7px;margin-bottom:14px}
.bmodal .bbody .promo{margin:0 0 8px;padding:9px 12px;border-radius:16px}
.bmodal .bbody .promo b{font-size:15.5px}
.bmodal .bbody .eg{margin:0 0 4px;padding:2px 4px;border:0;background:none;box-shadow:none;font-size:13px;text-align:center}
.bmodal .bfoot{flex:none;padding:12px 18px calc(14px + env(safe-area-inset-bottom));background:#0a1157;border-top:1px solid rgba(255,255,255,.14)}
.bmodal .bfoot .cta{width:100%;margin:0}
.bmodal .bfoot .sub{margin:8px 0 0;min-height:0}
.bmodal .bfoot .sub:empty{display:none}
.hmodal .hcard{overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y}
/* SPORT SPIN: five sport symbols spin and line up, then the five selections are revealed underneath. Nothing changes size while it plays. */
.slots{display:grid;grid-template-columns:repeat(5,1fr);gap:7px;margin:8px 0 2px;padding:7px;border-radius:18px;border:1px solid rgba(255,255,255,.22);
  background:linear-gradient(180deg,rgba(0,6,60,.7),rgba(10,24,130,.45));box-shadow:inset 0 2px 0 rgba(255,255,255,.12),inset 0 -14px 24px -12px rgba(0,0,30,.9)}
.slot{--sh:66px;--ac:rgba(255,255,255,.3);position:relative;height:var(--sh);overflow:hidden;border-radius:13px;border:2px solid rgba(255,255,255,.2);
  background:linear-gradient(180deg,#050c4a,#14279c 50%,#050c4a);transition:border-color .2s,box-shadow .25s,background .25s}
.slot::after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:linear-gradient(180deg,rgba(3,8,50,.9),transparent 30%,transparent 70%,rgba(3,8,50,.9));transition:opacity .25s}
.slot .sstrip{animation:slotspin var(--t) cubic-bezier(.12,.72,.14,1) var(--w) both;will-change:transform}
.slot .scell{display:grid;place-items:center;height:var(--sh);font-style:normal}
html .slot .ic{--h:46px;--b:8px;width:37px}
@keyframes slotspin{from{transform:translateY(0)}to{transform:translateY(calc(-1 * var(--n) * var(--sh)))}}
.slot.on{border-color:var(--ac);box-shadow:0 0 0 1px var(--ac),0 0 18px -2px var(--ac);animation:slotpop .36s cubic-bezier(.2,1.8,.4,1)}
.slot.on::after{opacity:0}
.slot.hit{background:linear-gradient(180deg,rgba(255,255,255,.06),var(--ac) 260%)}
@keyframes slotpop{0%{transform:scale(.92)}55%{transform:scale(1.07)}100%{transform:none}}
.tmodal.hasslots .tpicks .pick{--ac:rgba(255,255,255,.3);position:relative;transition:border-color .25s,background .25s}
.tmodal.hasslots .tpicks .pick.veil{border-style:dashed;border-color:rgba(255,255,255,.2);background:rgba(2,8,60,.35)}
.tmodal.hasslots .tpicks .pick.veil>*{visibility:hidden}
.tmodal.hasslots .tpicks .pick.landed{border-color:var(--ac);box-shadow:inset 4px 0 0 var(--ac);animation:rowland .45s ease-out both}
@keyframes rowland{0%{opacity:.2;box-shadow:inset 4px 0 0 var(--ac),0 0 0 0 var(--ac)}40%{opacity:1;box-shadow:inset 4px 0 0 var(--ac),0 0 22px -2px var(--ac)}100%{box-shadow:inset 4px 0 0 var(--ac),0 0 0 0 transparent}}
.tmodal .tcould,.tmodal .tbtns button,.tmodal .tdemo{transition:opacity .35s ease}
.tmodal.spinning .tcould,.tmodal.spinning .tbtns button,.tmodal.spinning .tdemo{opacity:0;pointer-events:none}
.tmodal.hasslots .tsheet{height:92vh;height:min(92dvh,760px)}
.tmodal.hasslots .tpicks .pick{padding:6px 11px;margin-top:5px}
.tmodal.hasslots .tcould{padding:7px 14px;margin-top:8px}
.tmodal.hasslots .tinst{margin-top:0}
@media (max-width:359px){.slot{--sh:64px}html .slot .ic{--h:44px;--b:8px;width:35px}.slots{gap:5px;padding:7px}}
.stake-ev{margin:4px 0 20px}
.stkart{position:absolute;right:-18px;bottom:-22px;width:120px;height:120px;color:#fff;opacity:.09;rotate:-12deg;pointer-events:none}
.stktop{position:relative;display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:0 2px 8px}
.stktop b{font-size:11.5px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;white-space:nowrap}
.stktop span{font-size:11px;font-weight:600;opacity:.78;text-align:right}
.stkrow{position:relative;display:flex;align-items:center;justify-content:center;gap:14px;margin:2px 0 12px}
.stkamt{min-width:150px;font-family:'LogoFont',var(--round);font-style:italic;font-weight:900;font-size:50px;line-height:1;letter-spacing:-.02em;padding:0 .08em;
  background:linear-gradient(180deg,#fffbd0,#ffd21a 48%,#ff9d00);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 rgba(90,40,0,.55)) drop-shadow(0 0 14px rgba(255,210,26,.45))}
.stkamt.pop,.stakebar output.pop{animation:stkpop .32s cubic-bezier(.2,1.7,.4,1)}
@keyframes stkpop{0%{transform:scale(.8)}100%{transform:none}}
.stkbtn{flex:none;width:48px;height:48px;border-radius:50%;display:grid;place-items:center;cursor:pointer;color:#fff;border:1px solid rgba(255,255,255,.45);
  background:linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,.08));box-shadow:inset 0 1px 0 rgba(255,255,255,.6),0 6px 14px rgba(0,6,60,.4);transition:transform .1s}
.stkbtn svg{width:22px;height:22px}
.stkbtn:active{transform:scale(.9)}
.stkbtn[disabled]{opacity:.32;cursor:default}
.hprices{position:relative;display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.hprices button{min-width:0;padding:10px 0;white-space:nowrap;border-radius:999px;border:1px solid rgba(255,255,255,.3);font:inherit;font-weight:900;font-size:14px;line-height:1;color:#fff;cursor:pointer;
  background:linear-gradient(180deg,rgba(255,255,255,.28),rgba(255,255,255,.06));box-shadow:inset 0 1px 0 rgba(255,255,255,.5);transition:transform .1s}
.hprices button:active{transform:scale(.93)}
.hprices button[aria-pressed=true]{color:#3b2400;border-color:#ffe98a;background:linear-gradient(180deg,#fff7b8,#ffd21a 50%,#f08a00);box-shadow:inset 0 1px 0 rgba(255,255,255,.85),0 0 14px rgba(255,210,26,.7),0 3px 8px rgba(120,60,0,.4)}
.stknote{position:relative;margin:11px 0 0;font-size:12px;font-weight:600;opacity:.85}
.stknote b{color:#ffd21a;font-weight:900}
.stakebar{position:fixed;z-index:25;left:10px;right:10px;bottom:calc(100px + env(safe-area-inset-bottom));max-width:520px;margin:0 auto;display:flex;align-items:center;gap:8px;padding:7px;border-radius:999px;border:1px solid rgba(255,255,255,.3);
  background:linear-gradient(180deg,rgba(20,40,170,.82),rgba(4,12,80,.9));box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 14px 30px rgba(0,4,50,.6);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);animation:picksin .3s ease-out}
.stakebar[hidden],html.modal-open .stakebar{display:none}
.sbstep{flex:none;display:flex;align-items:center;gap:4px}
.sbstep .stkbtn{width:38px;height:38px;box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.sbstep .stkbtn svg{width:17px;height:17px}
.sbstep output{min-width:54px;text-align:center;font-weight:900;font-size:17px;color:#ffd21a}
.sbgo{flex:1;min-width:0;height:44px;padding:0 10px;border-radius:999px;border:0;font:inherit;font-weight:900;font-size:14.5px;color:#fff;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  background:linear-gradient(180deg,#ff5a76,#ff1f44 50%,#c8002b);box-shadow:inset 0 1px 0 rgba(255,255,255,.6),0 6px 16px rgba(255,31,68,.5)}
.sbgo span{color:#ffe98a}
@media (max-width:359px){.stkamt{font-size:40px;min-width:118px}.hprices button{font-size:13px}.stktop span{display:none}.stktop{justify-content:center}.sbgo{font-size:13px}.sbstep output{min-width:40px;font-size:15px}.sbstep .stkbtn{width:34px;height:34px}}
@media (prefers-reduced-motion:reduce){.stkamt.pop,.stakebar output.pop,.stakebar{animation:none}}
.freelink{margin-top:12px}
.bnav{display:flex;gap:8px;overflow-x:auto;margin:24px -16px 14px;padding:2px 16px 6px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.bnav::-webkit-scrollbar{display:none}
.bnav button{flex:none;display:flex;align-items:center;gap:7px;padding:10px 15px;border-radius:999px;border:1px solid rgba(255,255,255,.24);background:rgba(255,255,255,.1);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);color:#fff;font:inherit;font-weight:800;font-size:14.5px;cursor:pointer}
.bnav button[aria-pressed=true]{background:linear-gradient(180deg,#fff,#dfe8ff);color:#0a1f8f;border-color:#fff;box-shadow:0 6px 16px rgba(0,5,60,.35)}
.bnav .mi{width:18px;height:18px;vertical-align:0}.bnav .mi svg{width:18px;height:18px}
.bnav button small{font-size:11px;font-weight:900;padding:2px 7px;border-radius:999px;background:rgba(255,255,255,.18)}
.bnav button[aria-pressed=true] small{background:rgba(10,31,143,.14)}
.bsec.soon{background:linear-gradient(160deg,rgba(255,210,26,.22),rgba(255,255,255,.05));border-color:rgba(255,210,26,.5)}
.bcomp{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:14px 4px 0;padding-top:10px;border-top:1px solid rgba(255,255,255,.16);font-size:12px;font-weight:900;letter-spacing:.1em;text-transform:uppercase}
.bcomp:first-of-type{border-top:0;margin-top:6px;padding-top:4px}
.bcomp b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#ffd21a}
.bcomp small{flex:none;font-size:11px;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.16)}
.azg{position:relative;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}
.azb{min-width:0;display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 6px 10px;border-radius:16px;border:1px solid rgba(255,255,255,.16);background:rgba(6,14,90,.55);color:#fff;font:inherit;cursor:pointer}
.azb b{max-width:100%;font-size:12.5px;font-weight:800;line-height:1.15;text-align:center}
.azb small{font-size:11px;font-weight:900;opacity:.75}
.ball.back{margin:0 0 14px}
.bsec{position:relative;overflow:hidden;margin:0 0 16px;padding:15px 12px 12px;border-radius:26px;background:linear-gradient(160deg,rgba(255,255,255,.17),rgba(255,255,255,.05));border:1px solid rgba(255,255,255,.22);-webkit-backdrop-filter:blur(14px) saturate(150%);backdrop-filter:blur(14px) saturate(150%);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 14px 30px rgba(0,5,60,.3)}
.bsec .wm{position:absolute;right:-30px;top:-34px;width:180px;height:180px;color:#fff;opacity:.09;rotate:-14deg;pointer-events:none}
.bsec .wm svg{width:100%;height:100%}
.bt{position:relative;display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:0 4px 4px}
.bt h2{margin:0;font-size:21px;font-weight:900;letter-spacing:-.01em}
.bt small{font-size:11.5px;font-weight:900;opacity:.8;text-transform:uppercase;letter-spacing:.1em;white-space:nowrap}
.bev{position:relative;padding:11px;margin-top:8px;border-radius:18px;background:rgba(6,14,90,.58);border:1px solid rgba(255,255,255,.14)}
.bh{display:flex;align-items:center;gap:10px;margin-bottom:9px}
.bh .tx{display:block;min-width:0;flex:1}
.bh .tx b{display:block;font-size:15px;font-weight:800;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bh .tx span{display:block;font-size:12.5px;opacity:.78;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ods{display:grid;gap:6px;grid-template-columns:repeat(3,minmax(0,1fr))}
.ods.n2,.ods.n1{grid-template-columns:repeat(2,minmax(0,1fr))}
.od{min-width:0;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:11px 11px;border-radius:12px;border:1px solid rgba(255,255,255,.22);background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,.07));color:#fff;font:inherit;cursor:pointer;box-shadow:inset 0 1px 0 rgba(255,255,255,.35);transition:transform .08s}
.od:active{transform:scale(.96)}
.od small{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;font-weight:700;opacity:.92}
.od b{flex:none;font-size:15.5px;font-weight:900;color:#ffd21a;font-variant-numeric:tabular-nums}
.ods.n3 .od{flex-direction:column;gap:2px;padding:8px 6px}
.ods.n3 .od small{max-width:100%}
.bmore,.ball{display:block;width:100%;margin-top:8px;padding:9px;border-radius:12px;border:1px dashed rgba(255,255,255,.3);background:none;color:#fff;font:inherit;font-weight:800;font-size:13.5px;cursor:pointer;opacity:.9}
.ball{border-style:solid;background:rgba(255,255,255,.1);padding:12px;border-radius:14px;font-size:14.5px}
.bnote{font-size:12.5px;line-height:1.45;opacity:.82;margin:4px 4px 22px}
.bnote a{color:#fff}
/* ---- how-it-works pop-up ---- */
.hmodal{position:fixed;inset:0;z-index:160;display:grid;place-items:center;padding:12px;background:radial-gradient(circle at 50% 40%,rgba(10,20,120,.7),rgba(2,5,40,.9));-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);animation:pwin .2s ease-out}
.hcard{position:relative;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;width:100%;max-width:440px;max-height:calc(100dvh - 24px);border-radius:30px;padding:18px 16px 14px;
  background:linear-gradient(165deg,rgba(70,104,255,.94),rgba(20,32,160,.95) 44%,rgba(70,16,130,.96));border:1px solid rgba(255,255,255,.4);box-shadow:0 30px 80px rgba(0,0,0,.6),0 0 60px rgba(60,90,255,.45),inset 0 1px 0 rgba(255,255,255,.55);animation:hpop .55s cubic-bezier(.18,1.55,.4,1)}
.hcard::before{content:"";position:absolute;left:0;right:0;top:0;height:120px;background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,0));pointer-events:none}
@keyframes hpop{from{transform:scale(.55) translateY(40px);opacity:0}}
.hcard>*{position:relative}
.hcard>.tx-close{position:absolute}
.hg{position:absolute!important;color:#fff;opacity:.09;pointer-events:none}
.hg svg{width:100%;height:100%}
.hg.g1{width:160px;height:160px;right:-44px;top:-34px;rotate:18deg}
.hg.g2{width:140px;height:140px;left:-44px;top:36%;rotate:-14deg}
.hg.g3{width:130px;height:130px;right:-36px;bottom:110px;rotate:8deg}
.hg.g4{width:100px;height:100px;left:28%;bottom:-26px;opacity:.06}
.hcard .heye{margin-right:46px;font-size:10.5px;letter-spacing:.05em;padding:6px 11px;white-space:nowrap}
.hsel .ic{flex:none}
.hcard h2{margin:12px 0;font-size:25px;line-height:1.1;font-weight:900;letter-spacing:-.01em}
.hcard h2 em{font-style:normal;color:#ffd21a}
.hsel{display:flex;gap:11px;align-items:center;padding:10px 12px;border-radius:16px;background:rgba(255,255,255,.13);border:1px solid rgba(255,255,255,.22);font-size:13.5px;line-height:1.35;margin-bottom:10px}
.hsel b{display:block;font-size:15px}
.hsel b.gold{display:inline;color:#ffd21a}
.hsteps{list-style:none;margin:0 0 12px;padding:0;display:grid;gap:7px}
.hsteps li{display:flex;gap:12px;align-items:flex-start;padding:8px 12px;border-radius:16px;background:rgba(6,14,90,.5);border:1px solid rgba(255,255,255,.15);animation:picksin .4s ease-out backwards}
.hsteps li:nth-child(1){animation-delay:.25s}.hsteps li:nth-child(2){animation-delay:.37s}.hsteps li:nth-child(3){animation-delay:.49s}
.hsteps i{flex:none;font-style:normal;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-weight:900;font-size:16px;color:#3b2400;background:radial-gradient(circle at 34% 26%,#fffbd6,#ffd21a 50%,#f08a00);box-shadow:0 0 14px rgba(255,210,26,.55),inset 0 -3px 5px rgba(150,70,0,.3)}
.hsteps span{font-size:13.5px;line-height:1.4}
.hsteps b{display:block;font-size:15.5px;margin-bottom:1px}
.hbtns{position:sticky!important;bottom:-14px;z-index:3;display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:stretch;margin:0 -16px;padding:10px 16px 12px;background:linear-gradient(180deg,rgba(40,20,130,0),rgba(52,18,132,.97) 26%)}
.hbtns .cta{margin:0;padding:12px 8px;font-size:15px;line-height:1.15;white-space:normal}
.hfree{display:flex;flex-direction:column;justify-content:center;text-align:center;border-radius:999px;padding:9px 8px;font-weight:900;font-size:15px;line-height:1.15;color:#0a1f8f;background:linear-gradient(180deg,#fff,#dfe8ff);text-decoration:none;box-shadow:inset 0 1px 0 #fff,0 8px 18px rgba(0,0,0,.28)}
.hfree small{font-size:10.5px;font-weight:800;opacity:.75;margin-top:1px}
.hsmall{font-size:11.5px;line-height:1.45;opacity:.82;margin:4px 2px 0}
.hsmall a{color:#fff}
@media (max-width:359px){.hcard h2{font-size:21px}.hbtns .cta,.hfree{font-size:13.5px}.hcard .heye{font-size:9.5px}.hsteps span{font-size:12.5px}.hsteps b{font-size:14.5px}}
@media (prefers-reduced-motion:reduce){.hcard,.hsteps li{animation:none}}
'''
rep('</style>', css + '</style>\n<link rel="stylesheet" href="fonts/poppins.css">')
# words: every piece of text the app writes is put through this, so the shared app.js needs no changes
words = r'''<script>
(function(){
  var R = [[/5 PICKS/g, 'LUCKY SLIP'], [/\btickets\b/gi, 'slips'], [/\bticket\b/gi, 'slip'], [/\bpicks\b/gi, 'selections'], [/\bpick\b/gi, 'selection']];
  var keep = function(m, to){ return m === m.toUpperCase() ? to.toUpperCase() : m[0] === m[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to; };
  var fix = function(s){ R.forEach(function(r){ s = s.replace(r[0], function(m){ return r[1] === 'LUCKY SLIP' ? r[1] : keep(m, r[1]); }); }); return s; };
  var walk = function(n){
    if (n.nodeType === 3) { var v = fix(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return; }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(n.nodeName)) return;
    if (n.nodeName === 'A') { var hr = n.getAttribute('href') || ''; if (/^(rules|terms|privacy|free-entry)\.html/.test(hr)) n.setAttribute('href', 'ls-' + hr); }
    for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
  };
  walk(document.body);
  new MutationObserver(function(ms){ ms.forEach(function(m){ if (m.type === 'characterData') walk(m.target); else [].forEach.call(m.addedNodes, walk); }); })
    .observe(document.body, { childList: true, subtree: true, characterData: true });
})();
</script>
'''
fab = '''<script>
window.FF_TICKET = 'Lucky Slip'; window.FF_SPIN = true; window.FF_ACCOUNT = true; window.FF_SLIPICONS = true;
window.FF_PRICES = [2, 4, 10, 20, 50, 100, 200, 300, 400, 500];   /* slip prices on LUCKY SLIP; the server checks the same list */
window.FF_STAKE = ''' + json.dumps(STAKE.replace('<div class="stake">', '<div class="stake stake-ev">')).replace('</', '<\\/') + ''';   /* the same slip price panel, drawn at the top of the Events tab */
/* the floating slip-price bar shows once the main one has scrolled away, on the home tab only */
(function(){ var f = document.querySelector('.stakebar'), o = document.getElementById('open'), p = document.getElementById('play');
  var ev = document.getElementById('events');
  var t = function(){ var se = ev && !ev.hidden && ev.querySelector('.stake'), on = !p.hidden ? o.getBoundingClientRect().bottom <= 60 : se ? se.getBoundingClientRect().bottom <= 60 : false;
    f.hidden = !on || document.documentElement.classList.contains('modal-open'); };
  addEventListener('scroll', t, { passive: true }); document.addEventListener('click', function(){ setTimeout(t, 60); }); t(); })();
</script>
'''
# header balance: a glossy chip with a wallet icon that opens the account page (no "Demo" label)
old_bal = '<div class="bal num"><small>Demo</small><span id="bal">£0.00</span></div>'
assert h.count(old_bal) == 1
h = h.replace(old_bal, '<a class="bal num balchip out" href="account.html" aria-label="My account"><i class="bico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7.5h14.5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2H16"/><path d="M20.5 11.5H16a2 2 0 0 0 0 4h4.5"/></svg></i><span id="bal">£0.00</span><b class="bsign">Sign in</b><i class="bplus" aria-hidden="true">+</i></a>')
h = h.replace('</style>', """html .balchip{display:inline-flex;align-items:center;gap:7px;padding:5px 6px 5px 5px;text-decoration:none;color:#fff;font-weight:800;font-size:15px;line-height:1;white-space:nowrap;border:1px solid rgba(255,210,26,.75);border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.3),rgba(255,255,255,.08) 55%,rgba(0,10,80,.25));box-shadow:0 6px 16px rgba(0,5,60,.45),0 0 14px rgba(255,210,26,.28),inset 0 1px 0 rgba(255,255,255,.55);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.balchip .bico{flex:none;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;color:#3a2600;background:radial-gradient(circle at 35% 28%,#fff6c2,#ffd21a 55%,#ff9d00);box-shadow:inset 0 -2px 3px rgba(150,80,0,.35),0 1px 2px rgba(0,0,0,.3)}
.balchip .bico svg{width:15px;height:15px}
.balchip .bplus{flex:none;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-weight:900;font-size:15px;color:#fff;background:linear-gradient(180deg,#ff4d6a,#ff1f44 50%,#c4002b);box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
html .balchip .bsign{display:none;font-weight:900;text-transform:uppercase;font-size:13px;letter-spacing:.03em;padding-right:6px}
html .balchip.out .bsign{display:inline}
html .balchip.out #bal,html .balchip.out .bplus{display:none}
.balchip.bump{animation:balbump .5s cubic-bezier(.2,1.6,.4,1)}
@keyframes balbump{40%{transform:scale(1.12)}}
@media (max-width:350px){html .balchip{font-size:13px;gap:5px;padding:4px 5px 4px 4px}.balchip .bico{width:22px;height:22px}.balchip .bplus{display:none}}
@media (prefers-reduced-motion:reduce){.balchip.bump{animation:none}}
</style>""", 1)
# link to the real account page (sign in, add funds, saved cards), shown at the top of the account tab only
acct = '<a class="acctbar" href="account.html"><span><b>My account</b><small>Sign in, add funds and saved cards</small></span><i aria-hidden="true">›</i></a>'
assert h.count('<section id="account" hidden></section>') == 1
h = h.replace('<section id="account" hidden></section>', acct + '<section id="account" hidden></section>')
h = h.replace('</style>', '.acctbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 16px;padding:14px 16px;border-radius:18px;box-shadow:inset 0 1px 0 rgba(255,255,255,.7),0 10px 24px rgba(255,170,0,.3);text-decoration:none;color:#1a1200;background:linear-gradient(180deg,#ffe36b,#ffd21a 50%,#ff9d00);box-shadow:0 10px 24px rgba(255,170,0,.3)}.acctbar b{display:block;font-size:15px;font-weight:900;text-transform:uppercase}.acctbar small{display:block;font-size:12.5px;font-weight:600}.acctbar i{font-style:normal;font-size:26px;font-weight:900;line-height:1}.acctbar:has(+ #account[hidden]){display:none}\n</style>', 1)
k = h.index('<script src="app.js'); h = h[:k] + words + fab + h[k:]
# balance chip bounce
wallet = """<script>
/* the balance chip gives a little bounce when the balance changes (balance, slips and results all come from the server: see app.js) */
(function(){ var ff = window.__ff, chip = document.querySelector('.balchip'); if (!ff || !chip) return; var shown = ff.S.bal;
  setInterval(function(){ if (ff.S.bal !== shown) { shown = ff.S.bal; chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump'); } }, 400); })();
</script>
"""
k = h.index('</body>'); h = h[:k] + wallet + h[k:]
foot = '<b>18+ · Demo.</b> Tickets are bought with a play balance — no real money is taken or paid.'
assert h.count(foot) == 1
h = h.replace(foot, '<b>18+.</b> Only spend what you can afford.')

# the welcome offer sits high on the page, straight under the headline
i = h.index('<a class="offerbar"'); j = h.index('</a>', i) + 4; ob = h[i:j]; h = h[:i] + h[j:]
k = h.index('<div class="stake"'); h = h[:k] + ob + '\n    ' + h[k:]

# the builder pop-up: fixed title, fixed button, only the options scroll
i = h.index('<div class="tmodal bmodal" id="builder"'); j = h.index('<div class="sub" id="sub"></div>', i)
blk = h[i:j]
assert blk.count('</h2>\n') == 1 and blk.count('    <button class="cta" id="buy">') == 1
blk = blk.replace('</h2>\n', '</h2>\n    <div class="bbody">\n', 1).replace('    <button class="cta" id="buy">', '    </div>\n    <div class="bfoot">\n    <button class="cta" id="buy">', 1)
h = h[:i] + blk + '<div class="sub" id="sub"></div>\n    </div>' + h[j + len('<div class="sub" id="sub"></div>'):]


# the LUCKY SLIP legal pages (ls-rules.html, ls-terms.html, ls-privacy.html, ls-free-entry.html) are written by hand; point every link at them
LEGAL = ['rules', 'terms', 'privacy', 'free-entry']
for g in LEGAL: h = h.replace('href="%s.html"' % g, 'href="ls-%s.html"' % g)
help_at = '<a href="ls-privacy.html">Privacy</a></nav>'
assert h.count(help_at) == 1
h = h.replace(help_at, '<a href="ls-privacy.html">Privacy</a><a href="support.html">Help</a></nav>')
open(os.path.join(d, 'lucky.html'), 'w').write(h)

# ---- shared brand for the other LUCKY SLIP pages (account, rules, terms, privacy, free entry) ----
# ls-brand.css is cut from the home page so the header, logo and background are always the same as the home page.
def blocks(css):          # top-level blocks of a stylesheet: (prelude, body)
    out, i, n = [], 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0: break
        depth, k = 1, j + 1
        while k < n and depth:
            depth += {'{': 1, '}': -1}.get(css[k], 0); k += 1
        out.append((css[i:j].strip(), css[j + 1:k - 1])); i = k
    return out
allcss = re.sub(r'/\*[\s\S]*?\*/', '', '\n'.join(re.findall(r'<style>([\s\S]*?)</style>', h)))
want = lambda sel: '.logo' in sel or sel in (':root', 'body::before') or re.match(r'\.top(\b|$)', sel) is not None
brand = ["/* Made by make-lucky.py from the home page. Do not edit by hand. */"]
for pre, body in blocks(allcss):
    if pre.startswith('@font-face') and 'LogoFont' in body: brand.append('@font-face{' + body.replace('url(fonts/', 'url(fonts/') + '}')
    elif pre.startswith('@keyframes') and re.search(r'@keyframes\s+(lpop|lwave|orbit)\b', pre): brand.append(pre + '{' + body + '}')
    elif pre.startswith('@media'):
        inner = [q + '{' + b2 + '}' for q, b2 in blocks(body) if want(q)]
        if inner: brand.append(pre + '{' + ''.join(inner) + '}')
    elif not pre.startswith('@') and want(pre): brand.append(pre + '{' + body + '}')
brand.append("a.logo{text-decoration:none;color:#fff}")
brand.append(".top .back{flex:none;font-size:13px;font-weight:800;color:#fff;text-decoration:none;white-space:nowrap;padding:9px 13px;border-radius:999px;border:1px solid rgba(255,255,255,.34);background:linear-gradient(180deg,rgba(255,255,255,.26),rgba(255,255,255,.07));box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}")
open(os.path.join(d, 'ls-brand.css'), 'w').write('\n'.join(brand) + '\n')
ls, le = h.index('<div class="logo"'), h.index('<a class="bal num balchip')
logo = h[ls:le].strip()
assert logo.endswith('</div>')
logo = '<a class="logo" href="lucky.html" aria-label="Lucky Slip home">' + logo[logo.index('>') + 1:-len('</div>')] + '</a>'
TOP = '<!--brand-top-->\n  <div class="top">\n    ' + logo + '\n    <a class="back" href="lucky.html">← Back</a>\n  </div>\n  <!--/brand-top-->'
for f in ['account.html', 'support.html', 'ls-rules.html', 'ls-terms.html', 'ls-privacy.html', 'ls-free-entry.html']:
    path = os.path.join(d, f); t = open(path).read()
    assert t.count('<!--brand-top-->') == 1 and t.count('<!--/brand-top-->') == 1, f
    t = t[:t.index('<!--brand-top-->')] + TOP + t[t.index('<!--/brand-top-->') + len('<!--/brand-top-->'):]
    open(path, 'w').write(t)
print('brand written')

print('lucky.html written')
