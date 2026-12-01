# Génère src/assets/cyber-city.svg (fond du thème Cyberpunk) : ruelle façon Hong Kong la nuit, enseignes néon,
# smog, pluie et reflets sur l'asphalte mouillé. Dessin original, déterministe (graine fixe).
# Usage : python3 scripts/gen-cyber-bg.py src/assets/cyber-city.svg
# Les caractères utilisent les polices du système (PingFang sur iPhone).
import random, math, sys
R = random.Random(11)
W, H = 400, 860
VPX = 200            # point de fuite
WL0, WL1 = 78, 140   # bord intérieur des murs : en haut, au fond de la ruelle
def wall_x(y, side):
    t = min(y, 640) / 640
    return (WL0 + (WL1 - WL0) * t) if side < 0 else (W - WL0 - (WL1 - WL0) * t)
FONT = "PingFang HK, PingFang TC, Noto Sans CJK HK, Hiragino Sans, sans-serif"
NEON = ['#ff2bd6', '#3df2ff', '#ff4d6d', '#ffb020', '#7c5cff', '#3dff9a']
o = []
def add(s): o.append(s)

add(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMax slice">')
add('''<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
 <stop offset="0" stop-color="#05020c"/><stop offset=".3" stop-color="#120628"/>
 <stop offset=".52" stop-color="#3a0d4a"/><stop offset=".64" stop-color="#7a1d5e"/>
 <stop offset=".75" stop-color="#2a0a33"/><stop offset="1" stop-color="#07030e"/>
</linearGradient>
<radialGradient id="smog" cx=".5" cy=".5" r=".5">
 <stop offset="0" stop-color="#ff3fb4" stop-opacity=".55"/><stop offset=".5" stop-color="#b0208a" stop-opacity=".25"/>
 <stop offset="1" stop-color="#b0208a" stop-opacity="0"/>
</radialGradient>
<radialGradient id="cyanhaze" cx=".5" cy=".5" r=".5">
 <stop offset="0" stop-color="#3df2ff" stop-opacity=".25"/><stop offset="1" stop-color="#3df2ff" stop-opacity="0"/>
</radialGradient>
<linearGradient id="fog" x1="0" y1="0" x2="0" y2="1">
 <stop offset="0" stop-color="#ff5fc8" stop-opacity="0"/><stop offset=".6" stop-color="#ff5fc8" stop-opacity=".22"/>
 <stop offset="1" stop-color="#2a0a33" stop-opacity=".6"/>
</linearGradient>
<linearGradient id="street" x1="0" y1="0" x2="0" y2="1">
 <stop offset="0" stop-color="#1a0726"/><stop offset="1" stop-color="#040208"/>
</linearGradient>
<linearGradient id="wallL" x1="0" y1="0" x2="1" y2="0">
 <stop offset="0" stop-color="#05020a"/><stop offset="1" stop-color="#150a26"/>
</linearGradient>
<linearGradient id="wallR" x1="1" y1="0" x2="0" y2="0">
 <stop offset="0" stop-color="#05020a"/><stop offset="1" stop-color="#150a26"/>
</linearGradient>
<filter id="glow" x="-60%" y="-60%" width="220%" height="220%">
 <feGaussianBlur stdDeviation="2.2" result="b"/>
 <feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
</filter>
<filter id="bloom" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="8"/></filter>
<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.2"/></filter>
<filter id="reflect" x="-200%" y="-20%" width="500%" height="140%"><feGaussianBlur stdDeviation="2.5 6"/></filter>
</defs>''')

# Ciel, smog
add(f'<rect width="{W}" height="{H}" fill="url(#sky)"/>')
for _ in range(40):
    add(f'<circle cx="{R.uniform(0,W):.1f}" cy="{R.uniform(0,260):.1f}" r="{R.choice([.5,.7,.9])}" fill="#fff" opacity="{R.uniform(.15,.55):.2f}"/>')
add('<ellipse cx="200" cy="520" rx="300" ry="190" fill="url(#smog)"/>')
add('<ellipse cx="290" cy="430" rx="140" ry="90" fill="url(#cyanhaze)"/>')

# Tours lointaines (silhouettes élancées, flèches, contreventements)
def far_towers(base, color, hmin, hmax, wmin, wmax, op, seed, lit):
    r = random.Random(seed); x = -20
    while x < W + 20:
        w = r.uniform(wmin, wmax); h = r.uniform(hmin, hmax)
        top = base - h
        kind = r.random()
        if kind < .2:   # tour à facettes triangulées
            add(f'<path d="M{x:.1f} {base} V{top+30:.1f} L{x+w/2:.1f} {top:.1f} L{x+w:.1f} {top+30:.1f} V{base} Z" fill="{color}" opacity="{op}"/>')
            for k in range(int(top+40), int(base), 22):
                add(f'<path d="M{x:.1f} {k} L{x+w:.1f} {k+22} M{x+w:.1f} {k} L{x:.1f} {k+22}" stroke="#3df2ff" stroke-width=".4" opacity="{op*.35:.2f}"/>')
        else:
            add(f'<rect x="{x:.1f}" y="{top:.1f}" width="{w:.1f}" height="{h+2:.1f}" fill="{color}" opacity="{op}"/>')
            if r.random() < .35:
                add(f'<rect x="{x+w/2-.6:.1f}" y="{top-22:.1f}" width="1.2" height="22" fill="{color}" opacity="{op}"/>')
                add(f'<circle cx="{x+w/2:.1f}" cy="{top-23:.1f}" r="1.4" fill="#ff4d6d" filter="url(#glow)"/>')
        if lit:
            for wy in range(int(top + 6), int(base - 4), 6):
                if r.random() < .5: continue
                for wx in range(int(x + 3), int(x + w - 3), 5):
                    if r.random() < .12:
                        c = r.choice(['#ffd9a0', '#9ff6ff', '#ffb3e6'])
                        add(f'<rect x="{wx}" y="{wy}" width="2" height="2.4" fill="{c}" opacity="{r.uniform(.25,.6):.2f}"/>')
        x += w + r.uniform(-4, 6)

far_towers(560, '#3a1650', 170, 340, 16, 34, .55, 1, False)
add('<rect x="0" y="300" width="400" height="280" fill="url(#fog)"/>')
far_towers(600, '#22102f', 110, 250, 20, 40, .9, 2, True)
add('<rect x="0" y="420" width="400" height="200" fill="url(#fog)" opacity=".7"/>')

# Immeubles moyens denses (« monster buildings »), climatiseurs et linge
def dense(base, seed):
    r = random.Random(seed); x = 120
    while x < 280:
        w = r.uniform(26, 44); h = r.uniform(120, 220); top = base - h
        add(f'<rect x="{x:.1f}" y="{top:.1f}" width="{w:.1f}" height="{h+2:.1f}" fill="#130822"/>')
        for wy in range(int(top + 5), int(base - 4), 7):
            for wx in range(int(x + 3), int(x + w - 4), 6):
                p = r.random()
                if p < .22:
                    c = r.choice(['#ffcf7a', '#ffcf7a', '#8ff0ff', '#ff9fe0'])
                    add(f'<rect x="{wx}" y="{wy}" width="3.2" height="3.6" fill="{c}" opacity="{r.uniform(.45,.9):.2f}"/>')
                elif p < .3:
                    add(f'<rect x="{wx}" y="{wy+2.6:.1f}" width="3.6" height="2" fill="#2c1840"/>')  # climatiseur
        x += w + r.uniform(0, 2)
dense(700, 3)

# Rez-de-chaussée : vitrines éclairées et auvents au fond de la ruelle
x = WL1 - 4
while x < W - WL1 + 4:
    w = R.uniform(12, 20)
    c = R.choice(['#ffcf7a', '#ffd9a0', '#9ff6ff', '#ffb3e6'])
    add(f'<rect x="{x:.1f}" y="700" width="{w:.1f}" height="60" fill="#0c0518"/>')
    add(f'<rect x="{x+1.5:.1f}" y="738" width="{w-3:.1f}" height="20" fill="{c}" opacity="{R.uniform(.35,.6):.2f}"/>')
    aw = R.choice(['#ff2bd6', '#3df2ff', '#ffb020', '#ff4d6d', '#3dff9a', '#7c5cff'])
    add(f'<path d="M{x:.1f} 732 H{x+w:.1f} L{x+w-1.5:.1f} 738 H{x+1.5:.1f} Z" fill="{aw}" opacity=".85"/>')
    for wy in (708, 718):
        if R.random() < .5:
            add(f'<rect x="{x+3:.1f}" y="{wy}" width="{w-6:.1f}" height="5" fill="{R.choice(["#ffcf7a", "#8ff0ff"])}" opacity="{R.uniform(.2,.5):.2f}"/>')
    x += w + .8

# Halo général derrière la rue
add('<ellipse cx="200" cy="700" rx="160" ry="110" fill="#ff2bd6" opacity=".18" filter="url(#bloom)"/>')

# Murs de la ruelle (premier plan), en perspective vers le point de fuite
add(f'<path d="M0 0 H{WL0} L{WL1} 640 L{WL1} 760 L0 860 Z" fill="url(#wallL)"/>')
add(f'<path d="M{W} 0 H{W-WL0} L{W-WL1} 640 L{W-WL1} 760 L{W} 860 Z" fill="url(#wallR)"/>')
# fenêtres des murs : rangées qui suivent la perspective
for side in (-1, 1):
    for i in range(26):
        y = 40 + i * 28
        if y > 740: break
        t = y / 760
        xa = 6 if side < 0 else W - 6
        xb = wall_x(y, side) - 4 * side * -1
        n = 5
        for k in range(n):
            u0 = k / n + .03; u1 = (k + 1) / n - .05
            x0 = xa + (xb - xa) * u0; x1 = xa + (xb - xa) * u1
            if R.random() < .3:
                c = R.choice(['#ffcf7a', '#8ff0ff', '#ff9fe0', '#ffcf7a'])
                add(f'<rect x="{min(x0,x1):.1f}" y="{y:.1f}" width="{abs(x1-x0):.1f}" height="9" fill="{c}" opacity="{R.uniform(.12,.35):.2f}"/>')
            else:
                add(f'<rect x="{min(x0,x1):.1f}" y="{y:.1f}" width="{abs(x1-x0):.1f}" height="9" fill="#1d1030" opacity=".8"/>')

# Câbles au-dessus de la ruelle
for i in range(7):
    y = 150 + i * 70 + R.uniform(-15, 15)
    sag = R.uniform(10, 26)
    x0 = wall_x(y, -1); x1 = wall_x(y, 1)
    add(f'<path d="M{x0-2:.1f} {y:.1f} Q200 {y+sag:.1f} {x1+2:.1f} {y+R.uniform(-8,8):.1f}" stroke="#05020a" stroke-width=".9" fill="none" opacity=".9"/>')

# Enseignes néon : verticales et horizontales, en saillie au-dessus de la ruelle, plus grandes en haut (perspective)
WORDS = ['酒店', '茶餐廳', '麻雀館', '夜市', '電器', '粥麵', '大藥房', '金舖', '海鮮', '冰室', '押', '燒臘', '涼茶', '理髮', '茶樓', '雀館', '當舖', '旅館']
signs = []
def glow_box(x, y, w, h, color, double=False):
    add(f'<rect x="{x-2:.1f}" y="{y-2:.1f}" width="{w+4:.1f}" height="{h+4:.1f}" rx="4" fill="{color}" opacity=".5" filter="url(#bloom)"/>')
    add(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="3" fill="#0b0414" fill-opacity=".92" stroke="{color}" stroke-width="1.6" filter="url(#glow)"/>')
    if double:
        add(f'<rect x="{x+3:.1f}" y="{y+3:.1f}" width="{w-6:.1f}" height="{h-6:.1f}" rx="2" fill="none" stroke="{color}" stroke-width=".7" opacity=".8"/>')
    signs.append((x, w, color))

def vsign(y, side, word, color, scale):
    cw = 19 * scale; pad = 6 * scale
    h = pad * 2 + cw * len(word); w = cw + pad * 2
    wx = wall_x(y, side); gap = 10 * scale
    x = wx + gap if side < 0 else wx - gap - w
    add(f'<path d="M{wx:.1f} {y+8*scale:.1f} H{x + (0 if side < 0 else w):.1f} M{wx:.1f} {y+h-8*scale:.1f} H{x + (0 if side < 0 else w):.1f}" stroke="#05020a" stroke-width="{1.6*scale:.1f}"/>')
    glow_box(x, y, w, h, color, R.random() < .5)
    for k, ch in enumerate(word):
        add(f'<text x="{x+w/2:.1f}" y="{y+pad+cw*(k+1)-3*scale:.1f}" font-family="{FONT}" font-size="{16*scale:.1f}" font-weight="800" text-anchor="middle" fill="{color}" filter="url(#glow)">{ch}</text>')

def hsign(y, side, word, color, scale, reach):
    ch_w = 18 * scale; pad = 8 * scale
    w = max(reach, pad * 2 + ch_w * len(word)); h = 26 * scale
    wx = wall_x(y, side)
    x = wx if side < 0 else wx - w
    glow_box(x, y, w, h, color, True)
    add(f'<text x="{x+w/2:.1f}" y="{y+h/2+5.5*scale:.1f}" font-family="{FONT}" font-size="{15.5*scale:.1f}" font-weight="800" text-anchor="middle" letter-spacing="{3*scale:.1f}" fill="{color}" filter="url(#glow)">{word}</text>')

words = R.sample(WORDS, len(WORDS))
cols = ['#ff2bd6', '#3df2ff', '#ffb020', '#ff4d6d', '#3dff9a', '#7c5cff']
wi = 0
def nxt():
    global wi
    w = words[wi % len(words)]; c = cols[wi % len(cols)]; wi += 1
    return w, c
# du fond vers l'avant : les enseignes proches recouvrent les lointaines
plan = [
    (585, 1, 'v', .55), (560, -1, 'h', .5), (520, 1, 'h', .6), (500, -1, 'v', .62),
    (450, 1, 'v', .7), (430, -1, 'h', .7), (380, -1, 'v', .78), (360, 1, 'h', .8),
    (300, 1, 'v', .86), (280, -1, 'h', .88), (220, -1, 'v', .95), (200, 1, 'h', .96),
    (130, 1, 'v', 1.05), (110, -1, 'h', 1.05), (20, 1, 'h', 1.1),
    # rien en haut à gauche : c'est la place du grand titre de l'app
]
for y, side, kind, sc in plan:
    w, c = nxt()
    if kind == 'v': vsign(y, side, w[:3], c, sc)
    else: hsign(y, side, w[:3], c, sc, reach=R.uniform(70, 110) * sc)

# Enseigne horizontale au loin, au-dessus de la rue
add(f'<rect x="170" y="616" width="60" height="15" rx="2" fill="#0b0414" stroke="#3df2ff" stroke-width="1" filter="url(#glow)"/>')
add(f'<text x="200" y="627.5" font-family="{FONT}" font-size="10" font-weight="700" text-anchor="middle" fill="#3df2ff" filter="url(#glow)" letter-spacing="2">夜 市</text>')

# Passants sous la pluie, parapluies
for px, sc, col in [(176, .9, '#ff2bd6'), (214, 1.0, '#3df2ff'), (236, .8, '#ffb020')]:
    by = 768 + (sc - .8) * 20
    add(f'<rect x="{px-2.2*sc:.1f}" y="{by-16*sc:.1f}" width="{4.4*sc:.1f}" height="{16*sc:.1f}" rx="{1.5*sc:.1f}" fill="#05020a"/>')
    add(f'<path d="M{px-9*sc:.1f} {by-15*sc:.1f} Q{px:.1f} {by-27*sc:.1f} {px+9*sc:.1f} {by-15*sc:.1f} Z" fill="#05020a" stroke="{col}" stroke-width=".7" opacity=".95"/>')

# Rue mouillée et reflets
add(f'<path d="M{WL1} 760 L{W-WL1} 760 L{W} 860 L0 860 Z" fill="url(#street)"/>')
add(f'<path d="M{WL1} 760 L0 860 M{W-WL1} 760 L400 860" stroke="#ff2bd6" stroke-width=".6" opacity=".35"/>')
# reflets sur l'asphalte mouillé : traînées verticales fines et floues, ondulations horizontales
for sx, w, c in signs:
    cx = sx + w / 2
    tx = 200 + (cx - 200) * .75
    for k in range(3):
        dx = R.uniform(-w * .25, w * .25)
        add(f'<rect x="{tx+dx-1.5:.1f}" y="{770+R.uniform(0,10):.1f}" width="{R.uniform(2,4):.1f}" height="{R.uniform(40,85):.1f}" fill="{c}" opacity="{R.uniform(.12,.25):.2f}" filter="url(#reflect)"/>')
for _ in range(40):
    y = R.uniform(772, 855); x = R.uniform(60, 340); L = R.uniform(10, 40)
    add(f'<line x1="{x:.1f}" y1="{y:.1f}" x2="{x+L:.1f}" y2="{y:.1f}" stroke="{R.choice(cols)}" stroke-width=".6" opacity="{R.uniform(.08,.22):.2f}"/>')
add('<ellipse cx="200" cy="790" rx="70" ry="10" fill="#3df2ff" opacity=".12" filter="url(#reflect)"/>')

# Pluie
rain = ['<g stroke="#bfefff" stroke-width=".5" stroke-linecap="round" opacity=".22">']
for _ in range(140):
    x = R.uniform(-20, W); y = R.uniform(0, H); L = R.uniform(8, 18)
    rain.append(f'<line x1="{x:.1f}" y1="{y:.1f}" x2="{x-L*.18:.1f}" y2="{y+L:.1f}"/>')
rain.append('</g>')
o += rain

# Vignette légère
add('<radialGradient id="vig" cx=".5" cy=".55" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>')
add(f'<rect width="{W}" height="{H}" fill="url(#vig)"/>')
add('</svg>')
open(sys.argv[1], 'w').write('\n'.join(o))
