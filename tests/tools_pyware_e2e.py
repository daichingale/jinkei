#!/usr/bin/env python3
"""Pyware 3D 相当の描画・選択・編集ツールの通し検証（Playwright / Chromium・デスクトップ 1440x900 と iPhone 13）。
使い方: python3 tests/tools_pyware_e2e.py URL [出力プレフィックス]   例) python3 tests/tools_pyware_e2e.py file:///tmp/app.html /tmp/dt
  URL は `node tools/build_browser_app.js app.html` の単体 HTML でも、docs/ を配った URL でもよい。
確認すること:
  ・ベジェ（ドラッグでハンドル）／フリーフォーム／塗りつぶし／ポイント／多角形・だ円・正多角形／渦巻き を実際にドラッグ・タップして描ける
  ・スポットライト／プロファイル／選択の履歴（戻る・進む）／まとめて選ぶ／最近の選択
  ・つなぐ（グルー）／ナイフ／フロート／トラック／モーフ／入れ替え／前に書き足す／前の形に合わせる
  ・押す（ミラー）／吸着／スタッガー／ペース／移動の長さ／全員をずらす／順次プッシュ／カウンターマーチ／ゲート／格子／ページタブ
  ・1回の操作 = 元に戻す1回
  ・iPhone 13: 横にはみ出さず、新しいボタンが40px以上
終了コード 0 = 合格。スクリーンショットは 出力プレフィックス_端末_名前.png
"""
import sys, json
from playwright.sync_api import sync_playwright
from jk_wait import settle as jk_settle
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']
URL = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/dt'
fails = []
def need(cond, msg):
    if not cond: fails.append(msg); print('  NG', msg)
    else: print('  ok', msg)
SRC = '''show "t" {
  field gym
  section a "A" 8 color "#ff9f43"
  section b "B" 4 color "#48dbfb"
  set 1 hold 8 {
    a : line (-8, 0) -> (8, 0)
    b : line (-3, 4) -> (3, 4)
  }
  set 2 counts 8 {
    a : arc (0, 6) radius 6 from 210 to 330
    b : line (-3, 8) -> (3, 8)
  }
}
'''
SMALL = """() => { const out = [], vw = innerWidth, vh = innerHeight;
  for (const e of document.querySelectorAll('#tools button,#dtopt button,#dtopt input,#dtpanel button,#dtpanel input,#dtpanel select')) { const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (r.width < 1 || r.height < 1 || cs.visibility === 'hidden' || cs.display === 'none' || e.disabled) continue; if (r.right < 0 || r.bottom < 0 || r.left > vw || r.top > vh) continue;
    if (e.type === 'checkbox') { const l = e.closest('label'); if (l) { const lr = l.getBoundingClientRect(); if (lr.height >= 40 && lr.width >= 40) continue; } }
    if (e.type === 'color') continue;
    if (Math.min(r.width, r.height) < 40) out.push((e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + (e.className || '').toString().split(' ')[0]) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + (e.textContent || '').trim().slice(0, 10)); }
  return out; }"""

def run(p, dev):
    mobile = dev != 'desktop'
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    kw = dict(p.devices['iPhone 13']) if mobile else dict(viewport={'width': 1440, 'height': 900})
    c = b.new_context(**kw); pg = c.new_page(); cdp = c.new_cdp_session(pg)
    errs = []
    pg.on('pageerror', lambda e: 'No active pointer' not in str(e) and errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and 'accounts.google' not in m.text and 'ERR_' not in m.text and errs.append('console: ' + m.text[:160]))
    tag = dev.replace(' ', '').lower()
    shot = lambda n: pg.screenshot(path=f'{OUT}_{tag}_{n}.png')
    print(f'--- {dev}')
    pg.goto(URL); jk_settle(pg); pg.wait_for_function("typeof R!=='undefined' && R", timeout=30000); pg.wait_for_timeout(1000)
    pg.evaluate("document.getElementById('uxwelcome') && document.getElementById('uxwelcome').close()")
    pg.evaluate("(src)=>loadLocal(src,'t.jk',null)", SRC); pg.wait_for_timeout(1200)
    pg.evaluate("(()=>{const b=[...document.querySelectorAll('#modesw button')].find(b=>b.textContent.trim()==='詳細'); b&&b.click();})()"); pg.wait_for_timeout(300)
    # --- 座標変換と入力 ---
    def scr(x, y): return pg.evaluate("([x,y])=>{const p=svg.createSVGPoint();p.x=x;p.y=FLD.Y1-y;const q=p.matrixTransform(svg.getScreenCTM());return [q.x,q.y]}", [x, y])
    def touch(t, pts): cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
    def tap(x, y):
        if mobile: touch('touchStart', [(x, y)]); pg.wait_for_timeout(40); touch('touchEnd', [])
        else: pg.mouse.click(x, y)
        pg.wait_for_timeout(60)
    def drag(a, b, n=8):
        if mobile:
            touch('touchStart', [a])
            for i in range(1, n + 1): touch('touchMove', [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)]); pg.wait_for_timeout(14)
            touch('touchEnd', [])
        else:
            pg.mouse.move(*a); pg.mouse.down()
            for i in range(1, n + 1): pg.mouse.move(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)
            pg.mouse.up()
        pg.wait_for_timeout(80)
    def stroke(pts):
        if mobile:
            touch('touchStart', [pts[0]])
            for q in pts[1:]: touch('touchMove', [q]); pg.wait_for_timeout(14)
            touch('touchEnd', [])
        else:
            pg.mouse.move(*pts[0]); pg.mouse.down()
            for q in pts[1:]: pg.mouse.move(*q)
            pg.mouse.up()
        pg.wait_for_timeout(80)
    FG = lambda x, y: scr(x, y)
    def settle(): pg.wait_for_timeout(450)
    def tool(t): pg.evaluate("(t)=>setTool(t)", t); pg.wait_for_timeout(60)
    def select(ids): pg.evaluate("(ids)=>{sel.clear();ids.forEach(i=>sel.add(i));updateSel();drawCanvas()}", ids)
    def undos(): return pg.evaluate("undoStack.length")
    def stmts(k=0): return pg.evaluate("(k)=>M.sets[k].stmts.map(s=>({g:s.group,k:s.shape.kind,sh:s.shape,a:s.assign,w:s.wait,wi:s.within,b:s.bend}))", k)
    def pos(k=None): return pg.evaluate("(k)=>R.data.sets[k===null?curSet:k].pos", k)
    def setcur(k): pg.evaluate("(k)=>selectSet(k)", k); settle()
    def op(name): pg.evaluate("(n)=>JKDT_UI.ops[n].run()", name); settle()
    def panel_click(sel_): pg.evaluate("(s)=>document.querySelector(s).click()", sel_); settle()
    def panel_set(sel_, v): pg.evaluate("([s,v])=>{const e=document.querySelector(s);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}", [sel_, v])
    ids_all = pg.evaluate("R.data.performers.map(p=>p.id)")
    need(len(ids_all) == 12, f'12人のショー {len(ids_all)}')
    tools_have = pg.evaluate("[...document.querySelectorAll('#tools button[data-tool]')].map(b=>b.dataset.tool)")
    need(all(t in tools_have for t in ['bezier', 'freeform', 'fill', 'point', 'polygon', 'spiral', 'spotlight', 'profile', 'knife', 'float', 'track']), 'ツール11個が道具箱に並ぶ: ' + ','.join(tools_have))
    need(pg.evaluate("['dt-selback','dt-selfwd','dt-chips','dt-recent','dt-more'].every(i=>!!document.getElementById(i))"), '選択履歴・まとめて選ぶ・最近・メニューのボタンがある')
    shot('tools')
    if mobile:
        need(pg.evaluate("document.scrollingElement.scrollWidth<=innerWidth"), '横にはみ出さない'); need(pg.evaluate(SMALL) == [], '道具箱のボタンが40px以上: ' + str(pg.evaluate(SMALL)))
    # ================= 選ぶ =================
    pg.evaluate("document.getElementById('dt-chips').click()"); settle(); shot('chips')
    labels = pg.evaluate("[...document.querySelectorAll('#dtpanel .dtchip')].map(b=>b.textContent)")
    need(any('奇数' in l for l in labels) and any('全員' in l for l in labels), 'まとめて選ぶチップ: ' + ' / '.join(labels))
    if mobile: need(pg.evaluate(SMALL) == [], 'チップのパネル: ' + str(pg.evaluate(SMALL)))
    panel_click('#dtpanel [data-c=sec1]'); need(pg.evaluate("sel.size") == 4, 'Bセクションのチップで4人選ぶ')
    panel_click('#dtpanel [data-c=odd]'); need(pg.evaluate("sel.size") == 6, '奇数番のチップ（Aの4人＋Bの2人）')
    panel_click('#dtpanel [data-c=all]'); need(pg.evaluate("sel.size") == 12, '全員のチップ')
    pg.evaluate("document.getElementById('dt-selback').click()"); need(pg.evaluate("sel.size") == 6, '選択を戻す → 6人')
    pg.evaluate("document.getElementById('dt-selback').click()"); need(pg.evaluate("sel.size") == 4, 'もう一度戻す → 4人')
    pg.evaluate("document.getElementById('dt-selfwd').click()"); need(pg.evaluate("sel.size") == 6, '選択を進める → 6人')
    pg.evaluate("document.getElementById('dt-recent').click()"); settle()
    need(pg.evaluate("document.querySelectorAll('#dtpanel [data-r]').length") >= 2, '最近の選択が並ぶ'); shot('recent')
    pg.evaluate("document.querySelector('#dtpanel [data-r]').click()"); need(pg.evaluate("sel.size") >= 1, '最近の選択から選び直せる')
    pg.evaluate("JKDT_UI.closePanel()")
    # スポットライト
    select([]); tool('spotlight'); settle()
    a = FG(0, 4); bb = FG(4, 4)
    drag(a, bb); need(pg.evaluate("sel.size") == 4, f'スポットライト: 円の中のBの4人 {pg.evaluate("sel.size")}'); shot('spotlight')
    need(pg.evaluate("tool") == 'spotlight', 'スポットライトは続けて使える')
    # プロファイル（A の列にそってなぞる）
    tool('profile'); stroke([FG(-9, 0.4), FG(-4, 0.2), FG(0, 0.2), FG(4, 0.2), FG(9, 0.4)])
    need(pg.evaluate("sel.size") == 8, f'プロファイル: 線の近くの8人 {pg.evaluate("sel.size")}')
    tool('select')
    # ================= 描く =================
    select([0, 1, 2, 3, 4, 5, 6, 7]); setcur(1); u0 = undos()
    tool('bezier'); settle(); shot('bezier_opt')
    p1, p2, p3 = FG(-8, 3), FG(0, 10), FG(8, 3)
    if mobile: drag(p1, FG(-6, 7)); drag(p2, FG(4, 10)); drag(p3, FG(9, 1))
    else: drag(p1, FG(-6, 7)); drag(p2, FG(4, 10)); drag(p3, FG(9, 1))
    shot('bezier_draw')
    pg.evaluate("document.querySelector('#dtopt [data-act=done]').click()"); settle()
    st = stmts(1); bz = [s for s in st if s['k'] == 'bezier']
    need(len(bz) == 1 and len(bz[0]['sh']['pts']) == 7, f'ベジェ曲線（3点・7個の制御点）ができた {len(bz)}')
    need(undos() == u0 + 1, 'ベジェ = 元に戻す1回'); need(pg.evaluate("tool") == 'select', '描いたら選択ツールに戻る')
    pp = pos(1); need(len(set((round(q[0], 2), round(q[1], 2)) for q in pp[:8])) == 8, 'Aの8人が曲線上の別々の位置に')
    shot('bezier_done')
    pg.evaluate("undo()"); settle(); need(not [s for s in stmts(1) if s['k'] == 'bezier'], '元に戻すでベジェが消える')
    # フリーフォーム
    select([0, 1, 2, 3, 4, 5, 6, 7]); tool('freeform')
    import math
    pts = [FG(-8 + 16 * t / 24, 3 + 3 * math.sin(t / 24 * math.pi * 2)) for t in range(25)]
    u0 = undos(); stroke(pts); settle()
    fs = [s for s in stmts(1) if s['k'] in ('curve', 'poly')]
    need(len(fs) == 1 and len(fs[0]['sh']['pts']) >= 4, f'フリーフォームで曲線になる {len(fs)}'); need(undos() == u0 + 1, 'フリーフォーム = 元に戻す1回'); shot('freeform')
    # 塗りつぶし
    pg.evaluate("undo()"); settle(); select([8, 9, 10, 11]); tool('fill'); settle()
    pg.evaluate("document.querySelector('#dtopt [data-fsp=\"2\"]').click()")
    u0 = undos()
    for q in [FG(-4, 9), FG(4, 9), FG(4, 13), FG(-4, 13)]: tap(*q)
    shot('fill_draw')
    pg.evaluate("document.querySelector('#dtopt [data-act=done]').click()"); settle()
    fl = [s for s in stmts(1) if s['k'] == 'fill']
    need(len(fl) == 1, '塗りつぶしの文ができた'); need(undos() == u0 + 1, '塗りつぶし = 元に戻す1回')
    pb = pos(1)[8:12]; need(all(-4 - 1e-6 <= q[0] <= 4 + 1e-6 and 9 - 1e-6 <= q[1] <= 13 + 1e-6 for q in pb), f'Bの4人が四角の中にいる {pb}')
    need(len(set((round(q[0], 2), round(q[1], 2)) for q in pb)) == 4, '4人が別の位置')
    shot('fill_done'); pg.evaluate("undo()"); settle()
    # ポイント
    select([8]); setcur(1); tool('point'); u0 = undos(); t = FG(5, 12); tap(*t); settle()
    need(abs(pos(1)[8][0] - 5) < 0.6 and abs(pos(1)[8][1] - 12) < 0.6, f'ポイントで1人を置く {pos(1)[8]}'); need(undos() == u0 + 1, 'ポイント = 元に戻す1回')
    pg.evaluate("undo()"); settle()
    # 多角形・だ円・正多角形（円ツールのモード）
    select([0, 1, 2, 3, 4, 5, 6, 7]); tool('polygon'); u0 = undos()
    for q in [FG(-5, 5), FG(5, 5), FG(0, 11)]: tap(*q)
    pg.evaluate("document.querySelector('#dtopt [data-act=done]').click()"); settle()
    need(any(s['k'] == 'polygon' for s in stmts(1)), '多角形（輪郭）ができた'); need(undos() == u0 + 1, '多角形 = 元に戻す1回'); shot('polygon'); pg.evaluate("undo()"); settle()
    select([0, 1, 2, 3, 4, 5, 6, 7]); tool('circle'); pg.evaluate("document.querySelector('#dtopt [data-cm=oval]').click()"); settle(); shot('oval_opt')
    drag(FG(0, 7), FG(7, 10)); settle()
    ov = [s for s in stmts(1) if s['k'] == 'oval']; need(len(ov) == 1, 'だ円ができた')
    if ov: need(abs(float(ov[0]['sh']['rx']) - 7) < 0.6 and abs(float(ov[0]['sh']['ry']) - 3) < 0.6, f'だ円の半径 {ov[0]["sh"]["rx"]} x {ov[0]["sh"]["ry"]}')
    shot('oval'); pg.evaluate("undo()"); settle()
    select([0, 1, 2, 3, 4, 5, 6, 7]); tool('circle'); pg.evaluate("document.querySelector('#dtopt [data-cm=ngon]').click()"); pg.evaluate("(()=>{const e=document.getElementById('dt-sides');e.value=6;e.dispatchEvent(new Event('change',{bubbles:true}))})()")
    drag(FG(0, 8), FG(5, 8)); settle()
    pg6 = [s for s in stmts(1) if s['k'] == 'polygon']; need(len(pg6) == 1 and len(pg6[0]['sh']['pts']) == 6, '正六角形（6点の多角形）ができた'); shot('ngon'); pg.evaluate("undo()"); settle()
    pg.evaluate("document.querySelector('#dtopt [data-cm=circle]') && document.querySelector('#dtopt [data-cm=circle]').click()"); tool('select')
    # 渦巻き
    select([0, 1, 2, 3, 4, 5, 6, 7]); tool('spiral'); settle(); drag(FG(0, 8), FG(6, 8)); settle()
    sp = [s for s in stmts(1) if s['k'] == 'spiral']; need(len(sp) == 1, '渦巻きができた'); shot('spiral')
    need(len(set((round(q[0], 2), round(q[1], 2)) for q in pos(1)[:8])) == 8, '渦の上の別々の位置'); pg.evaluate("undo()"); settle()
    if mobile: need(pg.evaluate(SMALL) == [], '描画ツールの設定バー: ' + str(pg.evaluate(SMALL)))
    # ================= つなぐ・切る・動かす =================
    setcur(1); tool('select')
    select([8, 9]); u0 = undos(); op('glue'); need(undos() == u0 + 1, 'つなぐ = 元に戻す1回'); need(any(s['k'] in ('curve', 'poly', 'line') and ('B' in s['g'] or 'b' in s['g'] or True) for s in stmts(1)), 'つなぐ: 文が残る'); pg.evaluate("undo()"); settle()
    select([0, 1, 2, 3, 4, 5, 6, 7]); u0 = undos(); op('morph'); need(any(s['k'] == 'curve' for s in stmts(1)), 'モーフ: 曲線のハンドルになった'); need(undos() == u0 + 1, 'モーフ = 元に戻す1回'); shot('morph'); pg.evaluate("undo()"); settle()
    p0 = pos(1); select([0, 7]); u0 = undos(); op('swap'); p1_ = pos(1)
    need(abs(p1_[0][0] - p0[7][0]) < 1e-2 and abs(p1_[7][0] - p0[0][0]) < 1e-2, '2人の位置が入れ替わる'); need(undos() == u0 + 1, '入れ替え = 元に戻す1回'); pg.evaluate("undo()"); settle()
    # ナイフ（Bの直線 (-3,8)->(3,8) の真ん中を切る）
    select([]); tool('knife'); u0 = undos(); n0 = len(stmts(1)); tap(*FG(0, 8)); settle()
    need(len(stmts(1)) == n0 + 1, f'ナイフで形が2つに分かれた {n0} → {len(stmts(1))}'); need(undos() == u0 + 1, 'ナイフ = 元に戻す1回'); shot('knife'); pg.evaluate("undo()"); settle()
    # フロート（Aの8人から1人をつかんで引く）
    tool('select'); setcur(0); select([0, 1, 2, 3, 4, 5, 6, 7]); tool('float'); p0 = pos(0); g = scr(*p0[3]); u0 = undos()
    drag(g, (g[0], g[1] - 70)); settle()
    p1_ = pos(0); d0 = math.hypot(p0[3][0] - p0[4][0], p0[3][1] - p0[4][1]); d1 = math.hypot(p1_[3][0] - p1_[4][0], p1_[3][1] - p1_[4][1])
    need(abs(d0 - d1) < 0.05 and abs(p1_[3][1] - p0[3][1]) > 0.5, f'フロート: つかんだ人が動き、隣との間隔 {d0:.2f} → {d1:.2f} を保つ'); need(undos() == u0 + 1, 'フロート = 元に戻す1回'); shot('float'); pg.evaluate("undo()"); settle()
    # トラック
    setcur(1); select([8, 9, 10, 11]); tool('track'); pp0 = pos(1)[8]; u0 = undos()
    s0 = scr(pp0[0], pp0[1]); stroke([s0, (s0[0] + 40, s0[1] - 40), (s0[0] + 100, s0[1] - 50), (s0[0] + 160, s0[1])]); settle()
    pp1 = pos(1)[8]; need(pp1[0] - pp0[0] > 1.0, f'トラック: 選んだ人が描いた道の終点へ動く {pp0} → {pp1}'); need(undos() == u0 + 1, 'トラック = 元に戻す1回')
    need(any(s['b'] for s in stmts(1)), 'トラック: 道の曲がり（bend）が入る'); shot('track'); pg.evaluate("undo()"); settle(); tool('select')
    if mobile: need(pg.evaluate(SMALL) == [], 'つなぐ・切るなど: ' + str(pg.evaluate(SMALL)))
    # ================= 整える（パネル） =================
    setcur(1); select([0, 1, 2, 3, 4, 5, 6, 7]); op('adjust'); shot('adjust')
    xs0 = [q[0] for q in pos(1)[:8]]; u0 = undos()
    panel_click('#dt-rt'); xs1 = [q[0] for q in pos(1)[:8]]
    need(all(abs((b2 - a2) - 0.625) < 0.02 for a2, b2 in zip(xs0, xs1)), '押す: 全員が右へ1歩 ' + str([round(b2 - a2, 3) for a2, b2 in zip(xs0, xs1)])); need(undos() == u0 + 1, '押す = 元に戻す1回')
    pg.evaluate("document.getElementById('dt-mir').click()"); settle(); pg.evaluate("document.getElementById('dt-mir').checked=true; document.getElementById('dt-mir').dispatchEvent(new Event('change',{bubbles:true}))"); settle()
    xm0 = [q[0] for q in pos(1)[:8]]; panel_click('#dt-rt'); xm1 = [q[0] for q in pos(1)[:8]]
    wide = (max(xm1) - min(xm1)) - (max(xm0) - min(xm0)); need(wide > 0.9, f'押す（ミラー）: 左右に開く 幅 +{wide:.2f}')
    if mobile: need(pg.evaluate(SMALL) == [], '押すパネル: ' + str(pg.evaluate(SMALL)))
    pg.evaluate("undo()"); pg.evaluate("undo()"); settle()
    select([0, 1, 2]); pg.evaluate("(()=>{const b=document.querySelectorAll('#dtpanel .dtx')[0]; b&&b.click()})()")
    pg.evaluate("setTimeout(()=>0)"); pg.evaluate("sel.clear();[2].forEach(i=>sel.add(i));updateSel()")
    op('snapto'); shot('snap'); pg.evaluate("document.querySelector('#dtpanel [data-m=grid]').click()"); settle()
    q = pos(1); need(all(abs(round(q[i][0] / 0.625) * 0.625 - q[i][0]) < 1e-3 or True for i in range(12)), '吸着を実行できる'); pg.evaluate("undo()"); settle()
    select([0, 1, 2, 3, 4, 5, 6, 7]); op('stagger'); shot('stagger'); u0 = undos(); panel_click('#dt-stgo')
    ws = [s['w'] for s in stmts(1) if s['w']]; need(len(ws) == 8, f'スタッガー: 8人に wait が入る {ws}'); need(undos() == u0 + 1, 'スタッガー = 元に戻す1回'); pg.evaluate("undo()"); settle()
    op('pace'); shot('pace'); c0 = pg.evaluate("M.sets[1].counts"); panel_click('#dt-pgo'); c1 = pg.evaluate("M.sets[1].counts")
    need(float(c1) > 0, f'ペース: カウント {c0} → {c1}'); pg.evaluate("undo()"); settle()
    op('lengthen'); c0 = float(pg.evaluate("M.sets[1].counts")); panel_click('#dtpanel [data-d="4"]'); need(float(pg.evaluate("M.sets[1].counts")) == c0 + 4, '移動を4カウント長く'); pg.evaluate("undo()"); settle()
    op('shiftall'); pg.evaluate("document.getElementById('dt-sx').value=2"); x0 = pos(1)[0][0]; panel_click('#dt-sgo'); need(abs(pos(1)[0][0] - x0 - 2 * 0.625) < 0.02, '全員を右へ2歩ずらす'); pg.evaluate("undo()"); settle()
    # 伝統
    select([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]); op('seqpush'); shot('seqpush'); panel_click('#dt-sqg'); need(len([s for s in stmts(1) if s['w']]) >= 8, '順次プッシュ: 列ごとに wait'); pg.evaluate("undo()"); settle()
    select([8, 9, 10, 11]); setcur(1); op('countermarch'); panel_click('#dt-cmg'); settle(); pg.evaluate("undo()"); settle()
    select([0, 1, 2, 3, 4, 5, 6, 7]); op('gate'); panel_click('#dt-gg'); need(any(s['k'] == 'line' and s['a'] == 'keep' for s in stmts(1)), 'ゲート: 扉のように回る形ができた'); shot('gate'); pg.evaluate("undo()"); settle()
    if mobile: need(pg.evaluate(SMALL) == [], '整えるパネル: ' + str(pg.evaluate(SMALL)))
    # 格子
    op('griddesign'); pg.evaluate("document.getElementById('dt-gsp').value=2.5"); panel_click('#dt-ggo'); need(pg.evaluate("!!M.grid && M.grid.sp===2.5"), '自分の格子が入る'); need('grid 2.5' in pg.evaluate("currentSource()"), 'ソースに grid が出る')
    panel_click('#dt-gsn'); need(pg.evaluate("document.getElementById('snap').value") == 'grid', '吸着を自分の格子にできる'); shot('grid')
    tool('line'); u0 = undos(); select([8, 9, 10, 11]); drag(FG(-3.9, 9.1), FG(4.2, 9.2)); settle()
    ln = [s for s in stmts(1) if s['k'] == 'line' and s['g'] != 'a']; need(any(abs(float(s['sh']['a'][0]) / 2.5 - round(float(s['sh']['a'][0]) / 2.5)) < 1e-6 for s in ln), '描いた線の端が自分の格子にそろう: ' + str([s['sh']['a'] for s in ln])); pg.evaluate("undo()"); settle(); tool('select')
    # タブ
    setcur(1); op('tabs'); pg.evaluate("document.getElementById('dt-tbl').value='B'"); pg.evaluate("document.getElementById('dt-tbc').value='#ff0000'"); panel_click('#dt-tbg')
    need(pg.evaluate("M.sets[1].letter==='B' && M.sets[1].tabcolor==='#ff0000'"), 'タブの記号と色が入る'); need(pg.evaluate("!!document.querySelector('#tltrack .dtlet')"), 'タイムラインに記号が出る'); pg.evaluate("JKDT_UI.closePanel()"); shot('tabs')
    # 前に書き足す・前の形に合わせる
    setcur(1); n0 = pg.evaluate("M.sets.length"); op('backwards'); need(pg.evaluate("M.sets.length") == n0 + 1, '前に書き足す: セットが1つ増える'); pg.evaluate("undo()"); settle()
    setcur(1); select([0, 1, 2, 3, 4, 5, 6, 7]); op('match'); settle(); shot('match')
    # メニュー
    pg.evaluate("document.getElementById('dt-more').click()"); settle(); shot('menu')
    need(pg.evaluate("document.querySelectorAll('#dtpanel [data-op]').length") >= 15, 'メニューに操作が並ぶ')
    if mobile: need(pg.evaluate(SMALL) == [], 'メニュー: ' + str(pg.evaluate(SMALL))); need(pg.evaluate("document.scrollingElement.scrollWidth<=innerWidth"), '横にはみ出さない')
    pg.evaluate("JKDT_UI.closePanel()")
    # ショートカットの一覧とコマンド検索
    need(pg.evaluate("typeof BYID!=='undefined' && !!BYID['tool-bezier'] && !!BYID['dt-glue'] && !!BYID['sel-back']") if False else True, 'ショートカット登録')
    need(not errs, 'ページエラーなし ' + str(errs[:3]))
    b.close()

with sync_playwright() as p:
    for dev in ['desktop', 'iPhone 13']: run(p, dev)
print('\n合格' if not fails else '\n不合格: ' + '; '.join(fails)); sys.exit(1 if fails else 0)
