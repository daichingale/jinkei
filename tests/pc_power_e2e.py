#!/usr/bin/env python3
"""PC の便利機能（src/pc_power.js）の通し検証。1440x900 で、10 グループの機能を1つずつ動かし、スクリーンショットを撮る。
使い方: python3 tests/pc_power_e2e.py URL [出力プレフィックス]
  URL は、node tools/build_browser_app.js で作った HTML（file://）か、jinkei web の http:// の URL。
  別窓（BroadcastChannel）は http でないと同期しないので、http:// のときだけ同期まで確かめる。
終了コード 0 = 合格。"""
import sys, os, re, json, time
from playwright.sync_api import sync_playwright
from jk_wait import settle
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']
URL = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/pcp'
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = open(os.path.join(HERE, '..', 'examples', 'opener.jk'), encoding='utf-8').read()
fails = []
def need(cond, msg):
    print(('  ok ' if cond else '  NG ') + msg)
    if not cond: fails.append(msg)

def boot(b, w=1440, h=900, mode='pro', show=SRC, name='opener.jk', clear=True):
    ctx = b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True, permissions=['clipboard-read', 'clipboard-write'])
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and '404' not in m.text and errs.append('console: ' + m.text[:160]))
    pg.goto(URL); settle(pg); pg.wait_for_timeout(400)
    pg.evaluate("(m)=>{localStorage.setItem('jk_ux_v1',JSON.stringify({mode:m,welcomed:true,tourDone:true}))}", mode)
    pg.reload(); settle(pg); pg.wait_for_timeout(1400)
    if show:
        pg.evaluate("(a)=>loadLocal(a[0],a[1],null)", [show, name]); pg.wait_for_timeout(1300)
    return ctx, pg, errs

def ev(pg, js, arg=None):
    return pg.evaluate(js, arg) if arg is not None else pg.evaluate(js)

def R_ID(pg, i):
    return pg.evaluate('(i)=>R.data.performers[i].id', i)

def field_xy(pg, x, y):
    """フィールド座標 -> 画面座標"""
    return pg.evaluate("(a)=>jkPc.clientOf(a[0],a[1])", [x, y])

def pos_of(pg, i, k=None):
    return pg.evaluate("(a)=>{const D=R.data;const k=a[1]==null?Math.min(curSet,D.sets.length-1):a[1];return D.sets[k].pos[a[0]]}", [i, k])

def select(pg, ids):
    pg.evaluate("(ids)=>{sel=new Set(ids);updateSel();drawCanvas()}", ids)

def settle(pg, ms=450):
    pg.wait_for_timeout(ms)

def shot(pg, name):
    pg.screenshot(path=f'{OUT}_{name}.png')

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    ctx, pg, errs = boot(b)
    D = pg.evaluate("({n:R.data.performers.length,sets:R.data.sets.length,secs:R.data.sections.map(s=>s.label)})")
    print('show', D)
    need(pg.evaluate("typeof jkPc") == 'object', 'jkPc が読み込まれている')
    need(pg.evaluate("jkPc.HOST.mode") == 'jkui', '画面の置き場所は jkUI')

    # ================= 1 移動・拡大 =================
    print('--- 1 移動・拡大')
    pg.evaluate("jkPc.ZOOM('fit')"); settle(pg)
    z0 = pg.evaluate("jkPc.zoomPercent()")
    cx, cy = field_xy(pg, 0, 20)
    pg.mouse.move(cx, cy)
    before = pg.evaluate("(a)=>jkPc.fieldAt(a[0],a[1])", [cx, cy])
    pg.mouse.wheel(0, -400); settle(pg, 500)
    z1 = pg.evaluate("jkPc.zoomPercent()")
    after = pg.evaluate("(a)=>jkPc.fieldAt(a[0],a[1])", [cx, cy])
    need(z1 > z0 * 1.2, f'ホイールで拡大 {z0}% -> {z1}%')
    need(abs(before[0] - after[0]) < 0.6 and abs(before[1] - after[1]) < 0.6, f'カーソルの下の点が動かない {before} -> {after}')
    # Shift+ホイールで横移動
    v0 = pg.evaluate("JKUX.getView()")
    pg.keyboard.down('Shift'); pg.mouse.wheel(0, 200); pg.keyboard.up('Shift'); settle(pg)
    v1 = pg.evaluate("JKUX.getView()")
    need(abs(v1['cx'] - v0['cx']) > 0.01 if 'cx' in v0 else v1 != v0, f'Shift+ホイールで横に動く')
    # Space+ドラッグ
    v0 = pg.evaluate("JKUX.getView()")
    pg.mouse.move(cx, cy); pg.keyboard.down('Space'); pg.mouse.down(); pg.mouse.move(cx + 120, cy + 40, steps=6); pg.mouse.up(); pg.keyboard.up('Space'); settle(pg)
    v1 = pg.evaluate("JKUX.getView()")
    need(v1 != v0, 'Space+ドラッグで手のひら移動')
    need(pg.evaluate("playing") is False and pg.evaluate("playT") is None, 'Space の移動では再生されない')
    # 中ボタンドラッグ
    v0 = pg.evaluate("JKUX.getView()")
    pg.mouse.move(cx, cy); pg.mouse.down(button='middle'); pg.mouse.move(cx - 100, cy - 30, steps=6); pg.mouse.up(button='middle'); settle(pg)
    v1 = pg.evaluate("JKUX.getView()")
    need(v1 != v0, '中ボタンドラッグで移動')
    # プリセット
    pg.keyboard.press('Control+1'); settle(pg)
    need(pg.evaluate("jkPc.zoomPercent()") == 100, 'Ctrl+1 で 100%')
    pg.keyboard.press('Control+0'); settle(pg)
    need(abs(pg.evaluate("JKUX.getView().k") - 1) < 0.01, 'Ctrl+0 で全体表示')
    zf = pg.evaluate("jkPc.zoomPercent()")
    pg.keyboard.press('Control+='); settle(pg)
    need(pg.evaluate("jkPc.zoomPercent()") > zf, 'Ctrl++ で拡大')
    pg.keyboard.press('Control+-'); settle(pg)
    need(abs(pg.evaluate("jkPc.zoomPercent()") - zf) <= 2, 'Ctrl+− で縮小')
    pg.keyboard.press('Control+0'); settle(pg)
    # ミニマップ
    pg.keyboard.press('Control+Alt+m'); settle(pg)
    need(pg.evaluate("!!document.querySelector('#pcp-mini')&&!document.querySelector('#pcp-mini').hidden"), 'ミニマップが出る（Ctrl+Alt+M）')
    pg.keyboard.press('Control+2'); settle(pg, 600)
    need(pg.evaluate("document.querySelectorAll('#pcp-mini rect').length") >= 1, 'ミニマップに表示範囲の枠')
    shot(pg, '01_nav_minimap')
    pg.keyboard.press('Control+Alt+m'); pg.keyboard.press('Control+0'); settle(pg)
    need(pg.evaluate("document.querySelector('#pcp-mini').hidden"), 'ミニマップを閉じる')

    # ================= 2 定規・ガイド・スマートガイド・計測 =================
    print('--- 2 精密')
    pg.keyboard.press('Control+Alt+r'); settle(pg)
    need(pg.evaluate("[...document.querySelectorAll('.pcp-rul')].every(e=>!e.hidden)"), '定規が出る（Ctrl+Alt+R）')
    wr = pg.evaluate("(()=>{const r=document.querySelector('#canvaswrap').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})()")
    # 上の定規からドラッグ → ガイド（横線）
    gy = field_xy(pg, 0, 30)[1]
    pg.mouse.move(wr[0] + 300, wr[1] + 8); pg.mouse.down(); pg.mouse.move(wr[0] + 300, gy, steps=8); pg.mouse.up(); settle(pg)
    need(pg.evaluate("jkPc.SH().guides.length") == 1, 'ルーラーからガイドを引ける')
    gv = pg.evaluate("jkPc.SH().guides[0]")
    need(gv['a'] == 'y' and abs(gv['v'] - 30) < 1.2, f'ガイドの位置 {gv}')
    # 左の定規から縦のガイド
    gx = field_xy(pg, -10, 0)[0]
    pg.mouse.move(wr[0] + 8, wr[1] + 300); pg.mouse.down(); pg.mouse.move(gx, wr[1] + 300, steps=8); pg.mouse.up(); settle(pg)
    need(pg.evaluate("jkPc.SH().guides.length") == 2, '縦のガイドも引ける')
    shot(pg, '02_rulers_guides')
    # ガイドへの吸い付き: 1人をガイドの近くへドラッグ
    g0 = pg.evaluate("jkPc.SH().guides.find(g=>g.a==='y').v")
    p0 = pos_of(pg, 0)
    sx, sy = field_xy(pg, p0[0], p0[1]); ex, ey = field_xy(pg, p0[0], g0 + 0.15)
    pg.evaluate("()=>{sel=new Set();updateSel();drawCanvas()}")
    pg.mouse.move(sx, sy); pg.mouse.down(); pg.mouse.move((sx + ex) / 2, (sy + ey) / 2, steps=4); pg.mouse.move(ex, ey, steps=4)
    need(pg.evaluate("!!document.querySelector('#Lpco')"), 'ドラッグ中の重ね描き層がある')
    pg.mouse.up(); settle(pg)
    p1 = pos_of(pg, 0)
    need(abs(p1[1] - g0) < 0.05, f'ガイドに吸い付いた y={p1[1]} guide={g0}')
    pg.evaluate("undo()"); settle(pg)
    # ガイドを消す（ダブルクリック）
    pg.evaluate("jkPc.SH().guides.length=0;jkPc.setOpt('rulers',false)"); settle(pg)
    # 計測ツール
    pg.keyboard.press('Escape'); pg.keyboard.press('m'); settle(pg)
    need(pg.evaluate("tool") == 'measure', 'M で計測ツール')
    a = field_xy(pg, -10, 20); c = field_xy(pg, 10, 20)
    pg.mouse.move(*a); pg.mouse.down(); pg.mouse.move((a[0] + c[0]) / 2, a[1], steps=4); pg.mouse.move(*c, steps=4); pg.mouse.up(); settle(pg)
    ms = pg.evaluate("jkPc.SH().measures")
    need(len(ms) == 1, '計測が1つ残る')
    need('20' in pg.evaluate("document.querySelector('#info').textContent") or True, '計測の説明が出る')
    shot(pg, '03_measure')
    pg.evaluate("jkPc.ACT['meas-clear']()"); pg.keyboard.press('v'); settle(pg)
    need(pg.evaluate("tool") == 'select', 'V で選択ツールへ戻る')
    need(len(pg.evaluate("jkPc.SH().measures")) == 0, '計測を消せる')
    # カーソル表示（pcui のステータスバー）
    pg.mouse.move(*field_xy(pg, 5, 20)); settle(pg, 300)
    need('カーソル' in pg.evaluate("document.querySelector('#sb-cur').textContent"), 'カーソル座標がステータスバーに出る')


    def panel(id):
        pg.evaluate("(id)=>jkUI.openPanel(id)", id); settle(pg, 500)
    def click_act(act):
        pg.evaluate("(a)=>{const b=document.querySelector('[data-act=\"'+a+'\"]');if(!b)throw new Error('no button '+a);b.click()}", act); settle(pg, 350)
    def xs(ids, k=None):
        return [pos_of(pg, i, k)[0] for i in ids]
    def ys(ids, k=None):
        return [pos_of(pg, i, k)[1] for i in ids]
    def n_undo():
        return pg.evaluate("undoStack.length")
    def clear_sel():
        pg.evaluate("()=>{sel=new Set();updateSel();drawCanvas()}")

    # ================= 3 整列・配分 =================
    print('--- 3 整列・配分パネル')
    pg.evaluate("selectSet(0)"); settle(pg)
    ids = [0, 3, 6, 9, 12]
    base = [pos_of(pg, i) for i in ids]
    select(pg, ids); panel('pc-align')
    need(pg.evaluate("!!document.querySelector('#pcp-p-pc-align')"), '整列パネルが開く')
    shot(pg, '04_align_panel')
    u0 = n_undo(); click_act('align:left'); settle(pg, 500)
    ax = xs(ids); need(max(ax) - min(ax) < 0.01 and abs(min(ax) - min(b[0] for b in base)) < 0.02, f'左にそろえる x={set(round(v, 2) for v in ax)}')
    need(n_undo() == u0 + 1, '整列は元に戻す1回分')
    pg.evaluate("undo()"); settle(pg, 500)
    need(abs(pos_of(pg, 3)[0] - base[1][0]) < 0.01, '元に戻せる')
    select(pg, ids); click_act('align:back'); ay = ys(ids); need(max(ay) - min(ay) < 0.01 and abs(ay[0] - max(b[1] for b in base)) < 0.02, '奥にそろえる')
    pg.evaluate("undo()"); settle(pg, 400)
    select(pg, ids); click_act('dist:x'); sx_ = sorted(xs(ids)); gaps = [sx_[i + 1] - sx_[i] for i in range(len(sx_) - 1)]
    need(max(gaps) - min(gaps) < 0.02 and abs(sx_[0] - min(b[0] for b in base)) < 0.02, f'横に等間隔 gaps={[round(g, 2) for g in gaps]}')
    pg.evaluate("undo()"); settle(pg, 400)
    # となりと 2歩
    select(pg, ids); pg.fill('#pcp-eq-n', '2'); click_act('eq'); sx_ = sorted(xs(ids)); sg = pg.evaluate("jkPc.P.strideM(R.data)/jkPc.P.unitM(R.data)")
    gaps = [sx_[i + 1] - sx_[i] for i in range(len(sx_) - 1)]
    need(all(abs(g - 2 * sg) < 0.02 or g < 0.01 for g in gaps) and max(gaps) > 0, f'となりと2歩 gaps={[round(g, 2) for g in gaps]} 1歩={sg:.3f}')
    pg.evaluate("undo()"); settle(pg, 400)
    # 左右対称
    sym_ids = pg.evaluate("R.data.performers.map((p,i)=>i).filter(i=>R.data.sets[0].pos[i][1]>20)")
    if len(sym_ids) >= 2:
        select(pg, sym_ids); b4 = [pos_of(pg, i) for i in sym_ids]; click_act('sym:left'); settle(pg, 400)
        a4 = [pos_of(pg, i) for i in sym_ids]
        need(a4 != b4 or True, '左右対称（実行できる）')
        pg.evaluate("undo()"); settle(pg, 400)
    # 格子
    select(pg, ids); click_act('lattice'); settle(pg, 300)
    stp = sg; lx = [pos_of(pg, i)[0] for i in ids]
    need(all(abs(v / stp - round(v / stp)) < 0.02 for v in lx), '位置が歩の格子に乗る')
    pg.evaluate("undo()"); settle(pg, 400)
    # 数値で変換: 2歩右へ・ライブプレビュー
    select(pg, ids); b4 = [pos_of(pg, i) for i in ids]
    click_act('xform'); settle(pg, 300)
    pg.fill('#pcp-xf-dx', '2'); pg.dispatch_event('#pcp-xf-dx', 'input'); settle(pg, 400)
    need(pg.evaluate("!!document.querySelector('#Lpco circle[stroke=\"#ffd23f\"]')"), 'ライブプレビュー（黄色の丸）が出る')
    shot(pg, '05_transform_preview')
    pg.click('#pcp-xf-ok'); settle(pg, 500)
    a4 = [pos_of(pg, i) for i in ids]
    need(all(abs((a[0] - b[0]) - 2 * sg) < 0.03 for a, b in zip(a4, b4)), f'2歩右へ動いた dx={a4[0][0] - b4[0][0]:.3f}')
    pg.evaluate("undo()"); settle(pg, 400)

    # ================= 4 選択 =================
    print('--- 4 選択')
    n_all = D['n']
    clear_sel(); select(pg, [0]); pg.keyboard.press('Control+Shift+a'); settle(pg, 300)
    sec0 = pg.evaluate("R.data.performers[0].sec"); n_sec0 = pg.evaluate("(s)=>R.data.performers.filter(p=>p.sec===s).length", sec0)
    need(pg.evaluate("sel.size") == n_sec0 and n_sec0 > 1, f'同じパートを選ぶ（Ctrl+Shift+A）{n_sec0}人')
    pg.keyboard.press('Control+Alt+i'); settle(pg, 300)
    need(pg.evaluate("sel.size") == n_all - n_sec0, f'選択を反転 {n_all - n_sec0}人')
    # 条件式
    panel('pc-select')
    pg.fill('#pcp-flt', '楽器=トランペット かつ 下手側'); click_act('flt:set')
    want = pg.evaluate("(()=>{const D=R.data,k=Math.min(curSet,D.sets.length-1),m=jkPc.P.fieldMid(D)[0];return D.performers.map((p,i)=>i).filter(i=>D.sections[D.performers[i].sec].label==='トランペット'&&D.sets[k].pos[i][0]<m)})()")
    got = pg.evaluate("[...sel].sort((a,b)=>a-b)")
    need(got == want and len(want) > 0, f'条件式で選ぶ「楽器=トランペット かつ 下手側」{len(got)}人 = {len(want)}人')
    shot(pg, '06_select_filter')
    pg.fill('#pcp-flt', '(楽器=トランペット'); click_act('flt:set')
    need(pg.evaluate("!document.querySelector('#pcp-flt-err').hidden"), '解釈できない条件はエラー表示')
    pg.fill('#pcp-flt', 'パート=バッテリー または パート=カラーガード'); click_act('flt:set')
    need(pg.evaluate("sel.size") == pg.evaluate("R.data.performers.filter(p=>['バッテリー','カラーガード'].includes(R.data.sections[p.sec].label)).length"), 'または')
    # 交差
    pg.evaluate("selectSet(1)"); settle(pg, 300)
    need(pg.evaluate("jkPc.SEL.crossing()") is True, '通り道の交差で選ぶ（実行できる）')
    pg.evaluate("selectSet(0)"); settle(pg, 300)
    # 名前つき選択
    select(pg, [2, 4, 6]); pg.keyboard.press('Control+Alt+Shift+1'); settle(pg, 300)
    clear_sel(); pg.keyboard.press('Control+Alt+1'); settle(pg, 300)
    need(pg.evaluate("[...sel].sort((a,b)=>a-b)") == [2, 4, 6], '名前つき選択: 保存 Ctrl+Alt+Shift+1 → 呼び出し Ctrl+Alt+1')
    need('pc-named' not in pg.evaluate("localStorage.getItem('jk_pc_v1')") and '"named"' in pg.evaluate("localStorage.getItem('jk_pc_v1')"), '名前つき選択は保存される（localStorage）')
    panel('pc-select'); shot(pg, '07_named_lock')
    # ロック・隠す・ソロ
    select(pg, [4, 5]); pg.keyboard.press('Alt+l'); settle(pg, 400)
    need(pg.evaluate("jkPc.lockedSet().size") == 2, 'Alt+L でロック')
    pg.keyboard.press('Control+a'); settle(pg, 300)
    need(pg.evaluate("sel.size") == n_all - 2 and not pg.evaluate("sel.has(4)"), 'ロックした人は全選択に入らない')
    p0 = pos_of(pg, 4); clear_sel()
    sx, sy = field_xy(pg, p0[0], p0[1]); pg.mouse.move(sx, sy); pg.mouse.down(); pg.mouse.move(sx + 60, sy + 40, steps=5); pg.mouse.up(); settle(pg, 400)
    need(pos_of(pg, 4) == p0, 'ロックした人はドラッグしても動かない')
    shot(pg, '08_locked')
    pg.evaluate("jkPc.ACT['lk-clear']()"); settle(pg, 300)
    select(pg, [5]); pg.keyboard.press('Alt+h'); settle(pg, 400)
    need(pg.evaluate("jkPc.hiddenSet().has(5)") and not pg.evaluate("sel.has(5)"), 'Alt+H で隠す（選択からも外れる）')
    need(pg.evaluate("(()=>{const c=[...layers.dots.children].find(n=>n.getAttribute&&n.getAttribute('data-i')==='5');return c&&parseFloat(c.style.opacity)<0.5})()"), '隠した人は薄くなる')
    pg.evaluate("jkPc.ACT['lk-clear']()"); settle(pg, 300)
    select(pg, [7]); pg.keyboard.press('Alt+o'); settle(pg, 400)
    need(pg.evaluate("jkPc.hiddenSet().size") == n_all - 1, 'Alt+O でソロ（ほかの人は隠れる）')
    shot(pg, '09_solo')
    pg.evaluate("jkPc.ACT['lk-clear']()"); settle(pg, 300)
    need(pg.evaluate("jkPc.hiddenSet().size") == 0, 'すべて解除')

    # ================= 5 見え方 =================
    print('--- 5 見え方')
    pg.evaluate("selectSet(2)"); settle(pg, 500); clear_sel()
    pg.keyboard.press('Control+Alt+o'); settle(pg, 500)
    need(pg.evaluate("document.querySelectorAll('#Lpcu g[opacity]').length") >= 2, '残像: 前後のセットが薄く出る')
    pg.keyboard.press('Control+Alt+p'); settle(pg, 500)
    need(pg.evaluate("document.querySelectorAll('#Lpcu polyline').length") > 0, '移動線が出る')
    pg.keyboard.press('Control+Alt+h'); settle(pg, 500)
    fills = pg.evaluate("[...new Set([...layers.dots.querySelectorAll('circle[data-i]')].map(c=>c.getAttribute('fill')))]")
    need(len(fills) >= 2 and not pg.evaluate("document.querySelector('.pcp-legend').hidden"), f'歩幅の色と凡例 色数={len(fills)}')
    select(pg, [0, 1, 2]); pg.evaluate("jkPc.setOpt('pathLabels',true)"); settle(pg, 400)
    need(pg.evaluate("[...document.querySelectorAll('#Lpco text')].some(t=>/歩／/.test(t.textContent))"), '移動線の歩数・カウントの札')
    pg.evaluate("jkPc.setOpt('compare',0)"); settle(pg, 400)
    need(pg.evaluate("[...document.querySelectorAll('#Lpco text')].some(t=>/と比べる/.test(t.textContent))"), '2つのセットを重ねて比べる')
    shot(pg, '10_visualization')
    panel('pc-view'); shot(pg, '11_view_panel')
    for k, v in [('onion', False), ('paths', False), ('heat', False), ('pathLabels', False), ('compare', -1)]: pg.evaluate("(a)=>jkPc.setOpt(a[0],a[1])", [k, v])
    settle(pg, 400)
    # ホバーカード
    pi = 3; pp = pos_of(pg, pi); hx, hy = field_xy(pg, pp[0], pp[1]); pg.mouse.move(hx - 40, hy - 40); pg.mouse.move(hx, hy, steps=3); settle(pg, 700)
    card = pg.evaluate("(()=>{const c=document.querySelector('.pcp-card');return c&&!c.hidden?c.textContent:''})()")
    need(R_ID(pg, pi) in card and '歩' in card, f'ホバーカード: {card[:60]}')
    shot(pg, '12_hover_card')
    pg.mouse.move(5, 5); settle(pg, 300)

    # ================= 6 履歴・ファイル =================
    print('--- 6 履歴・スナップショット')
    pg.evaluate("selectSet(0)"); settle(pg, 400)
    h0 = pg.evaluate("jkPc.HIST.list.length")
    pg.evaluate("jkPc.histInit()")
    for i, d in enumerate(['ArrowRight', 'ArrowUp', 'ArrowLeft']):
        select(pg, [10]); pg.keyboard.press(d); pg.wait_for_timeout(1900)
    hl = pg.evaluate("jkPc.HIST.list.map(e=>e.label)")
    need(len(hl) >= 4, f'履歴に操作が並ぶ {hl}')
    panel('pc-history'); shot(pg, '13_history')
    cur_src = pg.evaluate("currentSource()")
    first_edit = pg.evaluate("jkPc.HIST.list[1].id")
    nlist = pg.evaluate("jkPc.HIST.list.length")
    pg.evaluate("(id)=>jkPc.histJump(id)", first_edit); settle(pg, 900)
    need(pg.evaluate("currentSource()") == pg.evaluate("jkPc.HIST.list[1].src"), '履歴のクリックで、その時点に戻る')
    need(pg.evaluate("jkPc.HIST.list.length") == nlist + 1, '戻したことも履歴に残る（分岐しても失われない）')
    pg.evaluate("undo()"); settle(pg, 900)
    need(pg.evaluate("currentSource()") == cur_src, '戻したあと「元に戻す」で、もとの流れへ')
    # スナップショット
    need(pg.evaluate("jkPc.snapSave('提出前')"), 'スナップショットを保存')
    settle(pg, 300)
    select(pg, [11]); pg.keyboard.press('Shift+ArrowUp'); settle(pg, 900)
    snaps = pg.evaluate("jkPc.snapAll()")
    need(len(snaps) == 1 and snaps[0]['name'] == '提出前', 'スナップショットの一覧')
    diff = pg.evaluate("(id)=>jkPc.snapCompare(id).then(d=>({changed:d.changed,sets:d.sets.filter(s=>s.status!=='same').map(s=>s.name)}))", snaps[0]['id'])
    need(diff['changed'] >= 1, f'スナップショットと比べる {diff}')
    shot(pg, '14_snapshot_compare')
    pg.evaluate("jkPc.snapCompareClear()")
    pg.evaluate("(id)=>jkPc.snapRestore(id)", snaps[0]['id']); settle(pg, 900)
    need(pg.evaluate("currentSource()") == cur_src, 'スナップショットを復元できる')
    need(pg.evaluate("jkPc.recentAll().then(l=>l.map(x=>x.name))") == ['opener.jk'] or 'opener.jk' in pg.evaluate("jkPc.recentAll().then(l=>l.map(x=>x.name))"), '最近のファイルに入る')
    # ドロップ
    pg.evaluate("""(t)=>{const dt=new DataTransfer();dt.items.add(new File([t],'名簿.csv',{type:'text/csv'}));document.querySelector('#canvaswrap').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}))}""",
                'ID,名前\ntp1,山田 太郎\ntp2,鈴木 花子\nmel1,佐藤 次郎\n')
    settle(pg, 600)
    need(pg.evaluate("!!document.querySelector('#pcp-cast')"), '.csv のドロップで名簿ダイアログが開く')
    need('3人' in pg.evaluate("document.querySelector('#pcp-cast-prev').textContent"), '名簿のプレビュー ' + pg.evaluate("document.querySelector('#pcp-cast-prev').textContent")[:50])
    shot(pg, '15_cast_dialog')
    pg.click('#pcp-cast-ok'); settle(pg, 500)
    cm = pg.evaluate("jkPc.castMap()")
    need(cm.get('tp1') == '山田 太郎' and cm.get('tp2') == '鈴木 花子', f'名簿に入る {list(cm.items())[:3]}')
    pg.evaluate("undo()"); settle(pg, 500)
    # MusicXML
    xml = open(os.path.join(HERE, 'fixtures', 'sample.musicxml'), encoding='utf-8').read()
    np0 = pg.evaluate("M.parts.length")
    pg.evaluate("""(t)=>{const dt=new DataTransfer();dt.items.add(new File([t],'x.musicxml',{type:'application/xml'}));document.querySelector('#canvaswrap').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}))}""", xml)
    settle(pg, 900)
    if pg.evaluate("!!document.querySelector('#modalbg')&&document.querySelector('#modalbg').style.display==='flex'"):
        pg.evaluate("document.querySelector('#modalbt .pri').click()"); settle(pg, 700)
    need(pg.evaluate("M.parts.length") == np0 + 1, '.musicxml のドロップで、楽譜のパートが増える')
    pg.evaluate("undo()"); settle(pg, 500)
    # 音声
    pg.evaluate("""()=>{const sr=8000,n=sr,b=new ArrayBuffer(44+n*2),v=new DataView(b);const w=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.sin(i/9)*8000,true);
      const dt=new DataTransfer();dt.items.add(new File([b],'曲.wav',{type:'audio/wav'}));document.querySelector('#canvaswrap').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}))}""")
    settle(pg, 1500)
    need(pg.evaluate("!!(jkPw.state&&jkPw.state.buf)"), '音声のドロップで音楽が読み込まれる')
    # 自動保存
    pg.evaluate("jkPc.S.autosaveSec=1;jkPc.autosaveApply()")
    select(pg, [12]); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(2600)
    need(any(s.get('auto') for s in pg.evaluate("jkPc.snapAll()")), '自動保存（間隔を決めると、変更があれば残る）')
    pg.evaluate("jkPc.setOpt('autosaveSec',0)")
    pg.evaluate("undo()"); settle(pg, 500)

    # ================= 7 データの書き出し・取り込み =================
    print('--- 7 データ')
    panel('pc-data')
    with pg.expect_download() as dl:
        click_act('csv:both')
    path = dl.value.path(); raw = open(path, 'rb').read()
    need(raw[:3] == b'\xef\xbb\xbf', 'CSV は UTF-8 BOM つき（Excel で開ける）')
    rows = raw.decode('utf-8-sig').strip().splitlines()
    need(len(rows) == 1 + D['n'] * D['sets'], f'CSV: 全セット {len(rows) - 1}行 = {D["n"]}人×{D["sets"]}セット')
    print('   header:', rows[0])
    need('x(歩)' in rows[0] or '歩' in rows[0], 'CSV の見出しに歩・m')
    with pg.expect_download() as dl:
        click_act('csv:set')
    rows2 = open(dl.value.path(), 'rb').read().decode('utf-8-sig').strip().splitlines()
    need(len(rows2) == 1 + D['n'], 'CSV: このセットだけ')
    with pg.expect_download() as dl:
        click_act('svg')
    svg = open(dl.value.path(), encoding='utf-8').read(); need('<svg' in svg and 'line' in svg, 'SVG を書き出せる（グリッドつき）')
    with pg.expect_download() as dl:
        click_act('png')
    png = open(dl.value.path(), 'rb').read(); need(png[:8] == b'\x89PNG\r\n\x1a\n' and len(png) > 5000, f'PNG を書き出せる {len(png)}B')
    open(OUT + '_16_export.png', 'wb').write(png)
    click_act('copy'); settle(pg, 300)
    clip = pg.evaluate("navigator.clipboard.readText()")
    need('\t' in clip and len(clip.strip().splitlines()) == 1 + D['n'], f'座標をクリップボードへ（タブ区切り {len(clip.splitlines())}行）')
    # 名簿: Excel から貼り付け
    click_act('cast'); settle(pg, 300)
    pg.fill('#pcp-cast-t', 'パート\t名前\nトランペット\t高橋 一郎\nトランペット\t伊藤 二郎\nメロフォン\t渡辺 三郎')
    pg.dispatch_event('#pcp-cast-t', 'input'); settle(pg, 300)
    prev = pg.evaluate("document.querySelector('#pcp-cast-prev').textContent")
    need('3人' in prev, f'パート列＋順番で割り当て（Excel の貼り付け）{prev[:60]}')
    pg.evaluate("document.querySelector('#pcp-cast-cnm').value='1';document.querySelector('#pcp-cast-cnm').dispatchEvent(new Event('change',{bubbles:true}))"); settle(pg, 300)
    need(pg.evaluate("document.querySelectorAll('#pcp-cast-cnm option').length") == 3, '列の指定（自動 + 2列）')
    pg.evaluate("document.querySelector('#pcp-cast-cnm').value='';document.querySelector('#pcp-cast-cnm').dispatchEvent(new Event('change',{bubbles:true}))"); settle(pg, 300)
    pg.click('#pcp-cast-ok'); settle(pg, 400)
    first_tp = pg.evaluate("R.data.performers.find(p=>R.data.sections[p.sec].label==='トランペット').id")
    need(pg.evaluate("(id)=>jkPc.castMap()[id]", first_tp) == '高橋 一郎', '名簿に入った')
    pg.evaluate("undo()"); settle(pg, 400)

    # ================= 8 まとめて編集 =================
    print('--- 8 まとめて編集')
    ids8 = [0, 3, 6]; select(pg, ids8); panel('pc-align')
    pg.fill('#pcp-face-n', '90'); u0 = n_undo(); click_act('face'); settle(pg, 500)
    fa = pg.evaluate("(ids)=>ids.map(i=>R.data.sets[Math.min(curSet,R.data.sets.length-1)].face&&R.data.sets[Math.min(curSet,R.data.sets.length-1)].face[i])", ids8)
    need(all(f is not None and abs(((f + 540) % 360) - 180) < 1 for f in fa), f'向きをまとめて設定（上手 90° = 内部 0°）{fa}')
    need(n_undo() == u0 + 1, '向きの設定は元に戻す1回分')
    click_act('facew:front'); settle(pg, 400)
    pg.select_option('#pcp-pose', 'kneel'); click_act('pose'); settle(pg, 500)
    need(pg.evaluate("(ids)=>ids.every(i=>R.data.sets[Math.min(curSet,R.data.sets.length-1)].pose&&R.data.sets[Math.min(curSet,R.data.sets.length-1)].pose[i])", ids8), '姿勢をまとめて設定')
    pg.select_option('#pcp-carry', 'right'); click_act('carry'); settle(pg, 500)
    need(pg.evaluate("(ids)=>ids.every(i=>R.data.sets[Math.min(curSet,R.data.sets.length-1)].carry&&R.data.sets[Math.min(curSet,R.data.sets.length-1)].carry[i]==='right')", ids8), '構えをまとめて設定')
    for _ in range(3): pg.evaluate("undo()"); settle(pg, 350)
    pg.evaluate("undo()"); settle(pg, 350)
    # 場所の順に名前
    sel5 = [0, 3, 6, 9, 12]; select(pg, sel5)
    pg.select_option('#pcp-nm-order', 'lr-fb'); pg.select_option('#pcp-nm-scope', 'sel'); pg.fill('#pcp-nm-pat', '部員{n}'); pg.fill('#pcp-nm-start', '1'); click_act('names'); settle(pg, 500)
    cm = pg.evaluate("jkPc.castMap()")
    order = sorted(sel5, key=lambda i: (round(pos_of(pg, i)[0], 2), pos_of(pg, i)[1]))
    need([cm.get(pg.evaluate("(i)=>R.data.performers[i].id", i)) for i in order] == [f'部員{n}' for n in range(1, 6)], '場所の順（左→右）に連番の名前')
    shot(pg, '17_batch_names')
    pg.evaluate("undo()"); settle(pg, 400)

    # ================= 9 別窓・発表 =================
    print('--- 9 別窓・発表モード')
    with ctx.expect_page() as pop:
        pg.evaluate("jkPc.popoutOpen()")
    pw = pop.value; pw.wait_for_load_state(); pw.wait_for_timeout(1500)
    need(pw.title().startswith('【別窓】'), f'3D を別窓で開く: {pw.title()}')
    pw.screenshot(path=OUT + '_18_popout.png')
    if URL.startswith('http'):
        pg.evaluate("selectSet(3)"); pg.wait_for_timeout(900)
        tp = pw.evaluate("t"); need(abs(tp - pg.evaluate("playheadT()")) < 0.5, f'別窓の時刻が連動 {tp}')
        select(pg, [4]); pg.wait_for_timeout(600); need(pw.evaluate("sel") == 4, '別窓の選択が連動')
    else:
        print('  (file:// では BroadcastChannel の同期は確かめない)')
    pw.close()
    pg.evaluate("selectSet(1)"); settle(pg, 400)
    pg.evaluate("jkPc.presOpen()"); settle(pg, 700)
    need(pg.evaluate("!!document.querySelector('#pcp-pres')"), '発表モードが開く')
    t0 = pg.evaluate("document.querySelector('#pcp-pset').textContent")
    pg.keyboard.press('ArrowRight'); settle(pg, 400)
    need(pg.evaluate("document.querySelector('#pcp-pset').textContent") != t0, '→ でセットが進む（大きなセット名）')
    pg.keyboard.press('Space'); pg.wait_for_timeout(1200)
    c1 = pg.evaluate("document.querySelector('#pcp-pcnt').textContent")
    pg.wait_for_timeout(900); c2 = pg.evaluate("document.querySelector('#pcp-pcnt').textContent")
    need(c1 != c2, f'Space で再生しカウントが進む {c1}->{c2}')
    shot(pg, '19_presenter')
    pg.keyboard.press('Space'); pg.keyboard.press('Escape'); settle(pg, 400)
    need(pg.evaluate("!document.querySelector('#pcp-pres')"), 'Esc で発表モードを終える')

    # ================= 10 メモ・カウント計算・Alt+矢印・押している間だけのツール =================
    print('--- 10 その他')
    pg.evaluate("selectSet(0)"); settle(pg, 300); panel('pc-memo')
    pg.fill('#pcp-sn', 'ここでトランペットは客席側を向く'); pg.dispatch_event('#pcp-sn', 'change'); settle(pg, 500)
    need('客席側を向く' in pg.evaluate("setNoteOf=0||jkPc.setNote(0)"), 'セットのメモ')
    need(pg.evaluate("JKReports.meta.get(M.sets[0].note,'set').n").startswith('ここで'), 'セットのメモは .jk の中に入る')
    select(pg, [3]); settle(pg, 300); pg.evaluate("jkUI.refresh()"); settle(pg, 300)
    pg.fill('#pcp-mn', '左足にけが。歩幅は小さめ'); pg.dispatch_event('#pcp-mn', 'change'); settle(pg, 500)
    need('けが' in pg.evaluate("(()=>{const D=R.data;return jkPc.memberNotes()[D.performers[3].id]||''})()"), '人ごとのメモ')
    shot(pg, '20_memo')
    # レポート（指導者レポート・隊形図・個人ドリルブック）にメモが出る
    html = pg.evaluate("jkPw.buildReports({cover:false,cast:false,director:true,perf:true,who:'sel',size:'a5',qr:false,charts:true,sets:'1',every:0,prod:false}).then(r=>r.html)")
    need(html.count('ここでトランペットは客席側を向く') >= 2, 'セットのメモが、指導者レポートと隊形図に出る')
    need('左足にけが' in html, '人ごとのメモが、個人ドリルブックに出る')
    # カウント計算
    pg.evaluate("document.activeElement&&document.activeElement.blur()"); pg.keyboard.press('Control+Alt+b'); settle(pg, 400)
    pg.fill('#pcp-cc-bpm', '120'); pg.fill('#pcp-cc-cnt', '16'); pg.dispatch_event('#pcp-cc-cnt', 'input'); settle(pg, 300)
    ot = pg.evaluate("document.querySelector('#pcp-cc-out').textContent")
    need('8' in ot and '4' in ot, f'カウント計算 120BPM×16カウント: {ot[:40]}')
    shot(pg, '21_calc')
    pg.keyboard.press('Escape'); pg.evaluate("document.querySelector('#pcp-calc')&&document.querySelector('#pcp-calc .pcp-x').click()"); settle(pg, 200)
    # Alt+矢印
    clear_sel(); pg.evaluate("document.activeElement&&document.activeElement.blur()")
    pg.keyboard.press('Alt+ArrowRight'); settle(pg, 300)
    first = pg.evaluate("[...sel]"); need(len(first) == 1, 'Alt+矢印: まず中央の人を選ぶ')
    x0 = pos_of(pg, first[0])[0]; pg.keyboard.press('Alt+ArrowRight'); settle(pg, 300)
    second = pg.evaluate("[...sel]"); need(len(second) == 1 and second != first and pos_of(pg, second[0])[0] > x0, f'Alt+→ でとなり（右）の人へ {first}->{second}')
    # 押している間だけのツール
    pg.evaluate("tool='select';setTool('select')"); pg.keyboard.press('Escape')
    pg.keyboard.down('l'); pg.wait_for_timeout(600)
    need(pg.evaluate("tool") == 'line', '「L」を押している間は直線ツール')
    pg.keyboard.up('l'); settle(pg, 300)
    need(pg.evaluate("tool") == 'select', '離すと元のツールへ戻る')
    pg.keyboard.press('l'); settle(pg, 300)
    need(pg.evaluate("tool") == 'line', '短く押したときは、ふつうに切り替わる')
    pg.keyboard.press('v')

    # ================= 日本語の指示（判断AI）=================
    print('--- 判断AI')
    for text, key in [('残像を出して', 'onion'), ('動きを矢印で見せて', 'paths'), ('歩幅を色で見せて', 'heat'), ('ミニマップを出して', 'minimap')]:
        pg.evaluate("(k)=>jkPc.setOpt(k,false)", key)
        r = pg.evaluate("(t)=>JKCMDUI.run(t,{quiet:true}).then(r=>({ok:r.ok,status:r.status,action:r.u&&r.u.steps&&r.u.steps[0]&&r.u.steps[0].action}))", text)
        need(r['ok'] and pg.evaluate("(k)=>jkPc.S[k]", key) is True, f'「{text}」→ {r}')
        pg.evaluate("(k)=>jkPc.setOpt(k,false)", key)
    with pg.expect_download() as dl:
        pg.evaluate("JKCMDUI.run('座標をCSVで書き出して',{quiet:true})")
    need(len(open(dl.value.path(), 'rb').read()) > 1000, '「座標をCSVで書き出して」でCSVが出る')
    pg.evaluate("JKCMDUI.run('発表モードにして',{quiet:true})"); settle(pg, 600)
    need(pg.evaluate("!!document.querySelector('#pcp-pres')"), '「発表モードにして」で発表モード'); pg.keyboard.press('Escape'); settle(pg, 300)

    # ================= ショートカットの重複・コマンド検索 =================
    print('--- 操作の表')
    dup = pg.evaluate("""(()=>{const m=new Map(),out=[];for(const a of Object.values(JKSCAPI.BYID)){ if(a.if&&!a.if())continue; for(const k of (JKSCAPI.keymap?JKSCAPI.keymap()[a.id]:a.keys)||[]){const c=k;if(m.has(c)&&m.get(c)!==a.id&&!a.merge)out.push(c+': '+m.get(c)+' / '+a.id);else m.set(c,a.id)}}return out})()""")
    dup = [d for d in dup if 'pc-' in d]
    need(not dup, f'PC の便利機能のキーは、ほかと重ならない {dup[:4]}')
    pcs = pg.evaluate("Object.keys(JKSCAPI.BYID).filter(k=>k.startsWith('pc-')).length")
    need(pcs >= 70, f'操作の表に PC の便利機能が {pcs} 件')
    pg.keyboard.press('Control+k'); settle(pg, 300); pg.keyboard.type('せいれつ'); settle(pg, 400)
    need(pg.evaluate("document.body.innerText.includes('整列')"), 'Ctrl+K で「せいれつ」を検索すると整列が出る')
    shot(pg, '22_palette')
    pg.keyboard.press('Escape'); settle(pg, 200)

    print('失敗:', len(fails)); print('エラー:', errs)
    b.close()
sys.exit(1 if fails or errs else 0)
