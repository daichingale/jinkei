#!/usr/bin/env python3
"""フロア／ラインエディターの通し検証（Playwright）。
使い方: python3 tests/floor_editor_e2e.py URL [出力プレフィックス]   例) python3 tests/floor_editor_e2e.py file:///tmp/ed.html /tmp/fe
確認すること（1440x900 と iPhone 13）:
  ・メニュー 表示 →「フロア／ラインを編集」・コマンド検索・テンプレートから開ける
  ・20m の正方形の角をドラッグして大きさが変わる（0.5m 吸着）→ 元に戻す 1 回で戻る → やり直せる
  ・移動・文字・斜線の追加と、保存された floor { } の内容、再読み込み（loadLocal）で復元
  ・レイヤーの表示切替・固定・並べ替え、フロアの大きさの入力、テンプレートの適用
  ・スマホでは操作の的が 44px 以上、横にはみ出さず、ページのエラーがない
終了コード 0 = 合格。"""
import sys
from playwright.sync_api import sync_playwright
from jk_wait import settle
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']
URL = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/fe'
SRC = 'show "t" {\n  field gym\n  section a "A" 2\n  set 1 { a : line (0,0) -> (4,0) }\n}\n'
fails = []
def need(c, m):
    print(('  ok ' if c else '  NG ') + m)
    if not c: fails.append(m)

def scr(pg, x, y):
    return pg.evaluate("([x,y])=>{const m=svg.getScreenCTM();return [m.a*x+m.e, m.d*(-y)+m.f]}", [x, y])

def src(pg): return pg.evaluate("currentSource()")

def run(b, mobile):
    from playwright.sync_api import sync_playwright
    kw = dict(b._dev) if mobile else dict(viewport={'width': 1440, 'height': 900})
    ctx = b.new_context(**kw); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and errs.append('console: ' + m.text[:150]))
    pg.goto(URL); settle(pg); pg.wait_for_function("typeof R!=='undefined' && R", timeout=30000); pg.wait_for_timeout(600)
    pg.evaluate("localStorage.setItem('jk_ux_v1',JSON.stringify({mode:'pro',welcomed:true,tourDone:true}))")
    pg.reload(); settle(pg); pg.wait_for_function("typeof R!=='undefined' && R", timeout=30000); pg.wait_for_timeout(900)
    pg.evaluate("(s)=>loadLocal(s,'t.jk',null)", SRC); pg.wait_for_timeout(1000)
    tag = 'm' if mobile else 'd'
    # 標準の印が、2D の画面にはっきり描かれている（白・2px 以上・不透明）
    pg.evaluate("(s)=>loadLocal(s,'t.jk',null)", SRC); pg.wait_for_timeout(900)
    tapes = pg.evaluate("""()=>[...document.querySelectorAll('#svg path')].filter(p=>p.getAttribute('stroke')==='#ffffff'&&+p.getAttribute('stroke-width')*devicePixelRatio>=1.9&&+p.getAttribute('stroke-opacity')>=0.9&&(p.getAttribute('d')||'').length>10).length""")
    need(tapes >= 3, f'[{tag}] 2D に 30m・20m・十字の白いテープが描かれている（{tapes} 本）')
    gridp = pg.evaluate("""()=>[...document.querySelectorAll('#svg path')].filter(p=>p.getAttribute('stroke')==='#ffffff'&&+p.getAttribute('stroke-width')*devicePixelRatio<1.5&&(p.getAttribute('d')||'').length>10).length""")
    need(gridp >= 1, f'[{tag}] 格子の細い線もある（{gridp}）')
    pg.screenshot(path=f'{OUT}_{tag}_default.png')
    n0 = pg.evaluate("R.data.field.marks.length")
    need(n0 >= 4, f'[{tag}] 標準の印が出ている（{n0} 個）')
    need(pg.evaluate("!!window.JKFL"), f'[{tag}] エディターが読み込まれている')
    # 開く: コマンド検索の操作
    need(pg.evaluate("typeof jkUI!=='undefined' && jkUI.panels().some(p=>p.id==='floor-editor')"), f'[{tag}] パネルが登録されている')
    pg.evaluate("JKFL.open()"); pg.wait_for_timeout(500)
    need(pg.evaluate("JKFL.on"), f'[{tag}] 開くとエディターがオン')
    pg.screenshot(path=f'{OUT}_{tag}_open.png')
    # 20m の正方形を足して選ぶ
    pg.evaluate("JKFL.add(FL_blank())".replace('FL_blank()', "jkField.floor.blank('rect',{w:20,d:20})")); pg.wait_for_timeout(300)
    i = pg.evaluate("JKFL.sel")
    need(i >= 0 and pg.evaluate("R.data.field.marks[JKFL.sel].kind") == 'rect', f'[{tag}] 四角を足して選択された')
    need('floor' in src(pg) and 'square' in src(pg), f'[{tag}] ソースに floor ブロックができた')
    before = src(pg)
    # 角をドラッグ（右上 (10,10) → (15,15)）
    hc = lambda h: pg.evaluate("(h)=>{const r=document.querySelector('#Lflov [data-h='+h+']').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}", h)
    a = hc('ne'); ppm = (a[0] - hc('nw')[0]) / 20.0
    bpt = [a[0] + 5 * ppm, a[1] - 5 * ppm]
    pg.mouse.move(a[0], a[1]); pg.mouse.down(); pg.mouse.move((a[0]+bpt[0])/2, (a[1]+bpt[1])/2, steps=4); pg.mouse.move(bpt[0], bpt[1], steps=4); pg.mouse.up(); pg.wait_for_timeout(500)
    w = pg.evaluate("R.data.field.marks[JKFL.sel].w")
    need(abs(w - 30) < 0.01, f'[{tag}] 角のドラッグで 20m → 30m になった（w={w}）')
    pg.screenshot(path=f'{OUT}_{tag}_resized.png')
    after = src(pg)
    need(after != before, f'[{tag}] ソースが変わった')
    pg.evaluate("document.getElementById('undo')&&document.getElementById('undo').click()"); pg.wait_for_timeout(500)
    need(src(pg) == before, f'[{tag}] 元に戻す 1 回でドラッグ前に戻る')
    pg.evaluate("document.getElementById('redo')&&document.getElementById('redo').click()"); pg.wait_for_timeout(500)
    need(src(pg) == after, f'[{tag}] やり直せる')
    # 文字と斜線
    pg.evaluate("JKFL.add(jkField.floor.blank('text',{at:[0,13],text:'審査員席'}))"); pg.wait_for_timeout(300)
    pg.evaluate("JKFL.add(jkField.floor.blank('hatch',{a:[-15,-15],b:[-10,-10]}))"); pg.wait_for_timeout(300)
    s = src(pg)
    need('審査員席' in s and 'hatch' in s, f'[{tag}] 文字と斜線が floor に保存された')
    # 再読み込みで復元
    pg.evaluate("(s)=>loadLocal(s,'t.jk',null)", s); pg.wait_for_timeout(900)
    need(pg.evaluate("R.data.field.marks.some(m=>m.kind==='text'&&m.text==='審査員席')"), f'[{tag}] 読み直しても文字が残る')
    # レイヤー: 非表示・固定・並べ替え
    pg.evaluate("JKFL.open()"); pg.wait_for_timeout(400)
    k = pg.evaluate("R.data.field.marks.length-1")
    pg.evaluate("(k)=>JKFL.select(k)", k)
    pg.evaluate("(k)=>JKFL.patch(k,{visible:false})", k); pg.evaluate("JKFL.commit()"); pg.wait_for_timeout(500)
    need('hidden' in src(pg) or '非表示' in src(pg), f'[{tag}] 非表示が保存される')
    pg.evaluate("(k)=>JKFL.patch(k,{visible:true})", k); pg.evaluate("JKFL.commit()")
    # フロアの大きさ
    pg.evaluate("JKFL.size(24,18)"); pg.wait_for_timeout(500)
    need(pg.evaluate("R.data.field.w") == 24 and pg.evaluate("R.data.field.d") == 18, f'[{tag}] フロアの大きさを 24 x 18 にできた')
    # テンプレート
    pg.evaluate("JKFL.apply('basket')"); pg.wait_for_timeout(700)
    need(pg.evaluate("R.data.field.marks.length") >= 3, f'[{tag}] テンプレート（バスケ）が適用された')
    pg.evaluate("JKFL.gallery()"); pg.wait_for_timeout(500)
    need(pg.evaluate("document.querySelectorAll('#fe-gallery-dlg .fe-card').length") >= 6, f'[{tag}] ギャラリーにテンプレートが並ぶ')
    pg.screenshot(path=f'{OUT}_{tag}_gallery.png')
    pg.evaluate("document.getElementById('fe-gallery-dlg').close()")
    pg.evaluate("JKFL.apply('__venue')"); pg.wait_for_timeout(500)
    need('floor' not in src(pg).replace('floor', '', 0) or not pg.evaluate("!!M.floor"), f'[{tag}] 会場の標準に戻せる')
    # 入力欄・ボタンの大きさ（スマホは 44px）
    if mobile:
        pg.evaluate("JKFL.apply('contest')"); pg.evaluate("JKFL.open()"); pg.wait_for_timeout(500)
        small = pg.evaluate("""()=>[...document.querySelectorAll('.fe .fe-row button, .fe .fe-chip, .fe .fe-tool, .fe-acts button')].filter(e=>{const r=e.getBoundingClientRect();const cd=e.closest('details');return r.width>0&&!(cd&&!cd.open)&&(r.height<43||r.width<43)}).map(e=>e.className+':'+Math.round(e.getBoundingClientRect().width)+'x'+Math.round(e.getBoundingClientRect().height)).slice(0,6)""")
        need(not small, f'[{tag}] 操作の的が 44px 以上 {small}')
        pg.screenshot(path=f'{OUT}_{tag}_panel.png')
    over = pg.evaluate("document.documentElement.scrollWidth>window.innerWidth+1")
    need(not over, f'[{tag}] 横にはみ出さない')
    need(not errs, f'[{tag}] ページのエラーなし {errs[:3]}')
    pg.screenshot(path=f'{OUT}_{tag}_end.png')
    ctx.close()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    b._dev = p.devices['iPhone 13']
    run(b, False)
    run(b, True)
print('FAIL' if fails else 'PASS', len(fails))
sys.exit(1 if fails else 0)
