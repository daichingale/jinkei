#!/usr/bin/env python3
"""スマホ表示の通し検証（Playwright / Chromium）。
使い方: python3 tests/mobile_e2e.py URL [出力プレフィックス]   例) python3 tests/mobile_e2e.py http://localhost:8000/ /tmp/mb
URL は `node tools/build_browser_app.js` の単体 HTML（file://）でも、docs/ を `python3 -m http.server` で配った URL でもよい。
合格条件: ページエラーなし・横スクロールなし・タップ対象が 44px 以上（画面ごとに点検）・下のドック（44px 以上・画面内）・ルーペ・長押し・キーボード・fps。 終了コード 0 = 合格。
環境変数: ONLY=端末名の一部 / SKIP_PERF=1（fps の測定を省く）
"""
import sys, json, os
from playwright.sync_api import sync_playwright
from jk_wait import settle
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']
URL = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/mb'
DEVICES = [('iPhone 13', ''), ('Pixel 7', ''), ('iPhone 8', ''), ('iPhone SE', ''), ('iPhone 13 landscape', '')]
SMALL_JS = """() => {
  const out = [], vw = innerWidth, vh = innerHeight;
  const sel = 'button,a[href],select,input:not([type=hidden]),summary,textarea,[role=button],[role=tab],[role=menuitem],.tlb,.ux-item,.fcard,.wcard';
  for (const e of document.querySelectorAll(sel)) {
    const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    if (r.width < 1 || r.height < 1 || cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0' || cs.pointerEvents === 'none') continue;
    if (r.right < 0 || r.bottom < 0 || r.left > vw || r.top > vh) continue;
    if (e.closest('[hidden],[inert]') || e.disabled) continue;
    if (e.type === 'checkbox' || e.type === 'radio') { const l = e.closest('label'); if (l) { const lr = l.getBoundingClientRect(); if (lr.height >= 40 && lr.width >= 40) continue; } }
    if (e.type === 'range') { if (r.height >= 28 && r.width >= 120) continue; }   // つまみ付きスライダーは横長で指が当たる
    if (e.matches('select,input') && e.closest('label') && e.closest('label').getBoundingClientRect().height >= 40) continue;
    const top = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(vh - 1, Math.max(0, r.top + r.height / 2)));
    if (!top || !(top === e || e.contains(top) || top.contains(e))) continue;   // 他の物に隠れている
    if (Math.min(r.width, r.height) < 43.5) out.push((e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/)[0] : '')) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' "' + (e.textContent || e.title || e.getAttribute('aria-label') || '').trim().slice(0, 14) + '"');
  }
  return out;
}"""
fails = []
def check(pg, label, errs):
    ov = pg.evaluate("[document.scrollingElement.scrollWidth, innerWidth, document.body.scrollWidth]")
    small = pg.evaluate(SMALL_JS)
    if ov[0] > ov[1] + 0 or ov[2] > ov[1] + 0: fails.append(f'{label}: 横スクロール {ov}')
    for s in [x for x in small if not x.startswith('#mbgrab')][:8]: fails.append(f'{label}: 小さいタップ対象 {s}')   # #mbgrab はシートの取っ手（タブの列も引ける）
    return ov, small
def run(p, dev):
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    name = dev.replace(' landscape', '')
    kw = dict(p.devices[name])
    if dev.endswith('landscape'):
        kw = dict(p.devices[name + ' landscape']) if name + ' landscape' in p.devices else kw
    c = b.new_context(**kw); pg = c.new_page(); cdp = c.new_cdp_session(pg)
    tag = dev.replace(' ', '').lower()
    errs = []
    pg.on('pageerror', lambda e: 'No active pointer' not in str(e) and errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and 'accounts.google' not in m.text and errs.append('console: ' + m.text[:120]))
    def touch(t, pts): cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
    def tap(x, y): touch('touchStart', [(x, y)]); pg.wait_for_timeout(40); touch('touchEnd', [])
    def drag(x0, y0, x1, y1, n=10):
        touch('touchStart', [(x0, y0)])
        for i in range(1, n + 1): touch('touchMove', [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)]); pg.wait_for_timeout(16)
        touch('touchEnd', [])
    def hold(x, y, ms=800): touch('touchStart', [(x, y)]); pg.wait_for_timeout(ms); touch('touchEnd', [])
    def shot(n): pg.screenshot(path=f'{OUT}_{tag}_{n}.png')
    def center(js):
        if not pg.evaluate("!!(" + js + ")"): raise Exception("center: null " + js)
        return pg.evaluate("(()=>{const r=(" + js + ").getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
    pg.goto(URL); settle(pg); pg.wait_for_function("typeof R!=='undefined' && R", timeout=30000); pg.wait_for_timeout(1500)
    print(f'--- {dev} {pg.viewport_size}')
    # 1 welcome
    assert pg.evaluate("!!document.querySelector('dialog#uxwelcome[open]')"), 'welcome が出ない'
    shot('01_welcome'); check(pg, dev + ' welcome', errs)
    # 2 wizard
    pg.tap('.wcard.main'); pg.wait_for_timeout(500); shot('02_wizard'); check(pg, dev + ' wizard1', errs)
    pg.tap('#wznext'); pg.wait_for_timeout(300); check(pg, dev + ' wizard2', errs)
    pg.tap('#wznext'); pg.wait_for_timeout(300)
    for cc in pg.query_selector_all('.fcard')[:3]: cc.scroll_into_view_if_needed(); cc.tap(); pg.wait_for_timeout(80)
    shot('03_wizard_forms'); check(pg, dev + ' wizard3', errs)
    for i in range(3): pg.tap('#wznext'); pg.wait_for_timeout(350)
    pg.wait_for_timeout(2500)
    assert not pg.evaluate("!!document.querySelector('dialog[open]')"), 'ウィザード後にダイアログが残る'
    n = pg.evaluate("R.data.performers.length"); assert n > 0
    if pg.evaluate("document.getElementById('tourov')?.classList.contains('on')"):   # 作成直後のツアー: 画面に収まり、指で進められる
        shot('03b_tour'); check(pg, dev + ' tour', errs)
        pg.tap('#tourbub [data-t=next]'); pg.wait_for_timeout(500); check(pg, dev + ' tour2', errs)
        pg.tap('#tourbub [data-t=skip]'); pg.wait_for_timeout(500)
        assert not pg.evaluate("document.getElementById('tourov').classList.contains('on')"), 'ツアーが閉じない'
    pg.evaluate("jkSheet.set('peek',false)"); pg.wait_for_timeout(400)
    if pg.evaluate("document.querySelectorAll('#toasts .toast').length") > 1: fails.append(dev + ': トーストが2つ以上同時に出ている')
    tb = pg.evaluate("(()=>{const t=document.querySelector('#toasts .toast');if(!t)return null;const r=t.getBoundingClientRect();return [r.top,r.bottom]})()")
    dkt = pg.evaluate("document.getElementById('mbdock').getBoundingClientRect().top")
    if tb and (tb[1] > dkt + 1 and not dev.endswith('landscape')): fails.append(dev + f': トーストがドックに重なる {tb} dock={dkt}')
    shot('04_main'); check(pg, dev + ' main', errs)
    # 3 field touch
    def vis(i): return pg.evaluate("(()=>{const e=dotEls[%d];if(!e)return false;const r=e.getBoundingClientRect();const t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return t===e})()" % i)
    vd = [i for i in range(n) if vis(i)]; assert len(vd) >= 6, '触れる位置にある点が少ない'
    I1, I2 = vd[2], vd[5]
    d0 = center(f'dotEls[{I1}]'); tap(*d0); pg.wait_for_timeout(300)
    assert pg.evaluate("sel.size") == 1, 'タップで選べない'
    shot('05_selected'); check(pg, dev + ' selected', errs)
    before = pg.evaluate("JSON.stringify(R.data.sets[0].pos)")
    d0 = center(f'dotEls[{I1}]'); drag(d0[0], d0[1], d0[0] + 24, d0[1] - 24); pg.wait_for_timeout(500)
    assert pg.evaluate("JSON.stringify(R.data.sets[0].pos)") != before or pg.evaluate("undoStack.length") > 0, 'ドラッグで動かせない'
    # empty tap deselect
    cv = pg.evaluate("(()=>{const r=document.querySelector('#svg').getBoundingClientRect();return [r.left+8,r.top+r.height*0.55]})()")
    tap(*cv); pg.wait_for_timeout(300); assert pg.evaluate("sel.size") == 0, '空きタップで選択が外れない'
    # 6a 下のドック: 大きさ・画面内・ツール切替・最近使ったツール・長押しの説明
    if not dev.endswith('landscape'):
        dk = pg.evaluate("[...document.querySelectorAll('#mbdock .dk')].filter(b=>b.offsetWidth).map(b=>{const r=b.getBoundingClientRect();return [b.id||b.className,r.width,r.height,r.left,r.right,r.bottom]})")
        vw, vh = pg.viewport_size['width'], pg.viewport_size['height']
        if len(dk) < 6: fails.append(f'{dev}: ドックのボタンが足りない {len(dk)}')
        for nm, w, h, l, r_, bt in dk:
            if w < 43.9 or h < 43.9: fails.append(f'{dev}: ドックのボタンが小さい {nm} {w:.0f}x{h:.0f}')
            if l < -0.5 or r_ > vw + 0.5 or bt > vh + 0.5: fails.append(f'{dev}: ドックが画面からはみ出す {nm}')
    else:
        dk = pg.evaluate("[...document.querySelectorAll('#mbdock .dk')].filter(b=>b.offsetWidth).map(b=>{const r=b.getBoundingClientRect();return [b.id||b.className,r.width,r.height,r.bottom]})")
        for nm, w, h, bt in dk:
            if w < 43.9 or h < 43.9: fails.append(f'{dev}: ドックのボタンが小さい {nm} {w:.0f}x{h:.0f}')
    r1 = center("document.getElementById('mbt-r1')"); tap(*r1); pg.wait_for_timeout(250)
    t1 = pg.evaluate("tool")
    if t1 == 'select': fails.append(dev + ': ドックの描画ツールを押しても切り替わらない')
    tap(*center("document.getElementById('mbt-select')")); pg.wait_for_timeout(200)
    if pg.evaluate("tool") != 'select': fails.append(dev + ': ドックの選択ツールが働かない')
    tap(*center("document.getElementById('mbt-more')")); pg.wait_for_timeout(500)
    shot('05c_toolsheet'); check(pg, dev + ' toolsheet', errs)
    if not pg.evaluate("document.getElementById('mbmenu').classList.contains('on') && document.querySelectorAll('#mbmenu .tg').length>=10"): fails.append(dev + ': 「その他」のツール一覧が開かない')
    g = pg.evaluate("(()=>{const b=[...document.querySelectorAll('#mbmenu .tg')].find(x=>x.dataset.k==='spiral');if(!b)return null;const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,r.width,r.height]})()")
    if g:
        if min(g[2], g[3]) < 44: fails.append(dev + f': ツール一覧のボタンが小さい {g[2]:.0f}x{g[3]:.0f}')
        hold(g[0], g[1], ms=800); pg.wait_for_timeout(300)
        if not pg.evaluate("document.getElementById('mbtip').classList.contains('on')"): fails.append(dev + ': ツールの長押しで説明が出ない')
        pg.evaluate("document.getElementById('mbtip').classList.remove('on')")
        tap(g[0], g[1]); pg.wait_for_timeout(400)
        if pg.evaluate("tool") != 'spiral': fails.append(dev + ': 一覧から選んだツールに切り替わらない')
        if 'spiral' not in pg.evaluate("[...document.querySelectorAll('#mbdock .dk.tl')].map(b=>b.dataset.tool)"): fails.append(dev + ': 最近使ったツールがドックに出ない')
    else: fails.append(dev + ': 一覧に 渦 ツールがない')
    pg.evaluate("setTool('select')"); pg.wait_for_timeout(200)
    # 6b ルーペ・吸着の触感・長押し=範囲選択・タップで解除・2本指タップ=元に戻す
    d0 = center(f'dotEls[{I1}]'); tap(*d0); pg.wait_for_timeout(250)
    tap(*center(f'dotEls[{I1}]')); pg.wait_for_timeout(300)
    if pg.evaluate("sel.size") != 0: fails.append(dev + ': 選んである点をもう一度タップしても解除されない')
    pg.evaluate("window.__vib=[];navigator.vibrate=function(p){window.__vib.push(p);return true}")
    d0 = center(f'dotEls[{I1}]')
    touch('touchStart', [tuple(d0)]); loupe_seen = False
    for i in range(1, 16):
        touch('touchMove', [(d0[0] + i * 2.4, d0[1] - i * 1.8)]); pg.wait_for_timeout(24)
        if i == 12: loupe_seen = pg.evaluate("document.getElementById('mbloupe').classList.contains('on')")
    ok_l = pg.evaluate("(()=>{const r=document.getElementById('mbloupe').getBoundingClientRect(),w=document.getElementById('canvaswrap').getBoundingClientRect();return r.left>=w.left-1&&r.right<=w.right+1&&r.width>60})()")
    touch('touchEnd', []); pg.wait_for_timeout(400)
    shot('05d_loupe')
    if not loupe_seen: fails.append(dev + ': ドラッグ中にルーペが出ない')
    elif not ok_l: fails.append(dev + ': ルーペがフィールドからはみ出す')
    if pg.evaluate("document.getElementById('mbloupe').classList.contains('on')"): fails.append(dev + ': ドラッグが終わってもルーペが消えない')
    if pg.evaluate("window.__vib.length") < 1: fails.append(dev + ': 吸着の触感（vibrate）が一度も鳴らない')
    n_undo = pg.evaluate("undoStack.length")
    pg.evaluate("sel.clear();updateSel();drawCanvas()")
    two = lambda c: (touch('touchStart', [(c[0] - 40, c[1])]), touch('touchStart', [(c[0] - 40, c[1]), (c[0] + 40, c[1])]), pg.wait_for_timeout(70), touch('touchEnd', []))
    mid2 = pg.evaluate("(()=>{const r=document.querySelector('#svg').getBoundingClientRect();return [r.left+r.width*0.3,r.top+r.height*0.5]})()")
    two(mid2); pg.wait_for_timeout(400)
    if pg.evaluate("undoStack.length") >= n_undo: fails.append(dev + ': 2本指タップで元に戻らない')
    cv2 = pg.evaluate("(()=>{const r=document.querySelector('#svg').getBoundingClientRect();return [r.left+10,r.top+r.height*0.55]})()")
    pg.evaluate("sel.clear();updateSel();drawCanvas()")
    hold(*cv2, ms=900); pg.wait_for_timeout(300)
    if pg.evaluate("document.getElementById('mblasso').getAttribute('aria-pressed')") != 'true': fails.append(dev + ': 空きの長押しで範囲選択に切り替わらない')
    pg.evaluate("document.getElementById('mblasso').click()"); pg.evaluate("typeof hideCtx==='function'&&hideCtx()")
    # 6b2 Pyware のダイアログ: 画面いっぱい・ボタンが画面内・キーボードで入力欄が隠れない・下にスワイプで閉じる
    pg.evaluate("jkPw.openCountEditor()"); pg.wait_for_timeout(700)
    dg = pg.evaluate("(()=>{const d=document.querySelector('dialog.pwdlg[open]');if(!d)return null;const r=d.getBoundingClientRect(),f=d.querySelector('.pwdf').getBoundingClientRect();return [r.width,r.height,innerWidth,innerHeight,f.bottom,f.height]})()")
    if not dg: fails.append(dev + ': カウント編集のダイアログが開かない')
    else:
        if abs(dg[0] - dg[2]) > 1 or abs(dg[1] - dg[3]) > 1: fails.append(dev + f': Pyware のダイアログが全画面でない {dg[:4]}')
        if dg[4] > dg[3] + 1: fails.append(dev + ': ダイアログのボタン列が画面の外')
        pg.evaluate("document.getElementById('pw-cn')&&document.getElementById('pw-cn').focus()"); pg.wait_for_timeout(100)
        KB2 = 260 if not dev.endswith('landscape') else 120
        pg.evaluate(f"jkKeyboard.set({KB2})"); pg.wait_for_timeout(900)
        ir = pg.evaluate("(()=>{const e=document.getElementById('pw-cn');if(!e)return null;const r=e.getBoundingClientRect();return [r.top,r.bottom,innerHeight]})()")
        shot('05f_dialog_kb')
        if ir and (ir[1] > ir[2] - KB2 + 2 or ir[0] < 0): fails.append(dev + f': キーボードでダイアログの入力欄が隠れる {ir}')
        pg.evaluate("document.activeElement.blur();jkKeyboard.set(0)"); pg.wait_for_timeout(300)
        hh = pg.evaluate("(()=>{const e=document.querySelector('dialog.pwdlg[open] .pwdh').getBoundingClientRect();return [e.left+e.width/2-30,e.top+e.height/2]})()")
        touch('touchStart', [tuple(hh)])
        for i in range(1, 14): touch('touchMove', [(hh[0], hh[1] + i * 16)]); pg.wait_for_timeout(16)
        touch('touchEnd', []); pg.wait_for_timeout(700)
        if pg.evaluate("!!document.querySelector('dialog.pwdlg[open]')"): fails.append(dev + ': ダイアログを下にスワイプしても閉じない')
    # 6c AI: ドックの ✨ → 入力欄・マイクが大きく、キーボードの上に出る
    tap(*center("document.getElementById('mbt-ai')")); pg.wait_for_timeout(500)
    KB = 280 if not dev.endswith("landscape") else 140
    pg.evaluate(f"jkKeyboard.set({KB})"); pg.wait_for_timeout(300)
    ab = pg.evaluate("(()=>{const b=document.getElementById('aibar').getBoundingClientRect(),m=document.getElementById('aimic').getBoundingClientRect(),i=document.getElementById('aiin').getBoundingClientRect();return [b.bottom,innerHeight,m.width,m.height,i.top,i.bottom,getComputedStyle(document.getElementById('aibar')).position]})()")
    shot('05e_ai_kb')
    if abs(ab[0] - (ab[1] - KB)) > 2: fails.append(dev + f': キーボードを避けて入力欄が上がらない bottom={ab[0]:.0f} 期待={ab[1]-KB}')
    if ab[2] < 48 or ab[3] < 48: fails.append(dev + f': マイクボタンが小さい {ab[2]:.0f}x{ab[3]:.0f}')
    if not (ab[4] >= 0 and ab[5] <= ab[1] - KB + 2): fails.append(dev + ': 入力欄がキーボードに隠れる')
    pg.evaluate("jkKeyboard.set(0)"); tap(*center("document.getElementById('mbt-ai')")); pg.wait_for_timeout(300)
    if pg.evaluate("document.documentElement.dataset.ai") == 'on': fails.append(dev + ': ✨ をもう一度押しても AI の入力欄が閉じない')
    # 1b 2本指のピンチ（CDP の本物のマルチタッチ / pointer イベント / touch イベント / 描画ツール中）
    def two(c0, d0, d1, n=10, dy=0):
        x, y = c0
        touch('touchStart', [(x - d0 / 2, y)]); touch('touchStart', [(x - d0 / 2, y), (x + d0 / 2, y)])
        for i in range(1, n + 1):
            d = d0 + (d1 - d0) * i / n; touch('touchMove', [(x - d / 2, y + dy * i / n), (x + d / 2, y + dy * i / n)]); pg.wait_for_timeout(16)
        touch('touchEnd', [])
    kk = lambda: pg.evaluate("JKUX.getView().k")
    fit = lambda: (pg.evaluate("document.getElementById('zfit').click()"), pg.wait_for_timeout(150))
    mid = pg.evaluate("(()=>{const r=document.querySelector('#svg').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
    fit(); two(mid, 50, 190)
    if not kk() > 2: fails.append(f'{dev}: 2本指のピンチで拡大しない (k={kk()})')
    zt = pg.evaluate("document.getElementById('zpct').textContent")
    if not zt.endswith('%') or zt == '100%': fails.append(f'{dev}: 拡大率の表示が変わらない {zt}')
    vb0 = pg.evaluate("document.querySelector('#svg').getAttribute('viewBox')"); two(mid, 100, 100, dy=60)
    if pg.evaluate("document.querySelector('#svg').getAttribute('viewBox')") == vb0: fails.append(dev + ': 2本指で動かしてもパンしない')
    two(mid, 190, 20, n=14)
    if not kk() < 1.2: fails.append(f'{dev}: ピンチで縮小できない (k={kk()})')
    fit(); assert abs(kk() - 1) < 1e-6
    pg.evaluate("tool='line'"); two(mid, 50, 190); ok_draw = kk() > 2; pg.evaluate("tool='select'")
    if not ok_draw: fails.append(dev + ': 描画ツール中にピンチできない')
    fit()
    # pointer イベントだけ（touch イベントなし）
    pg.evaluate("""(m)=>{const s=document.querySelector('#svg');const f=(t,id,x,y)=>s.dispatchEvent(new PointerEvent(t,{pointerId:id,pointerType:'touch',isPrimary:id==41,bubbles:true,cancelable:true,composed:true,clientX:x,clientY:y,button:0,buttons:1}));
      f('pointerdown',41,m[0]-25,m[1]);f('pointerdown',42,m[0]+25,m[1]);
      for(let i=1;i<=10;i++){const d=25+i*8;f('pointermove',41,m[0]-d,m[1]);f('pointermove',42,m[0]+d,m[1]);}
      f('pointerup',41,m[0]-100,m[1]);f('pointerup',42,m[0]+100,m[1]);}""", mid)
    if not kk() > 2: fails.append(f'{dev}: pointer イベントのピンチで拡大しない (k={kk()})')
    fit()
    # touch イベントだけ（pointer が cancel された場合の予備）
    pg.evaluate("""(m)=>{const w=document.getElementById('canvaswrap'),s=document.querySelector('#svg');
      const T=(id,x,y)=>new Touch({identifier:id,target:s,clientX:x,clientY:y});
      const f=(t,pts)=>w.dispatchEvent(new TouchEvent(t,{touches:pts,targetTouches:pts,changedTouches:pts,bubbles:true,cancelable:true}));
      f('touchstart',[T(1,m[0]-25,m[1]),T(2,m[0]+25,m[1])]);
      for(let i=1;i<=10;i++){const d=25+i*8;f('touchmove',[T(1,m[0]-d,m[1]),T(2,m[0]+d,m[1])]);}
      f('touchend',[]);}""", mid)
    if not kk() > 2: fails.append(f'{dev}: touch イベントのピンチで拡大しない (k={kk()})')
    fit()
    # ダブルタップ: 拡大 → 全体（点から離れた空きで）
    mid = pg.evaluate("""(()=>{const r=document.querySelector('#svg').getBoundingClientRect(),ds=[...document.querySelectorAll('#svg [data-i],#svg [data-si],#svg [data-g]'),...dotEls.filter(Boolean)].map(e=>{const b=e.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]});
      let best=null,bd=-1;for(let i=1;i<8;i++)for(let j=1;j<8;j++){const x=r.left+r.width*i/8,y=r.top+r.height*j/8;const el=document.elementFromPoint(x,y);if(!el||!el.closest('#svg')||el.closest('[data-i],[data-si],[data-g]'))continue;const d=Math.min(...ds.map(q=>Math.hypot(q[0]-x,q[1]-y)),999);if(d>40&&d>bd-1000&&!best){best=[x,y];bd=d;}}return best})()""")
    tap(*mid); pg.wait_for_timeout(60); tap(*mid); pg.wait_for_timeout(300)
    if not kk() > 1.5: fails.append(f'{dev}: ダブルタップで拡大しない (k={kk()})')
    tap(*mid); pg.wait_for_timeout(60); tap(*mid); pg.wait_for_timeout(300)
    if abs(kk() - 1) > 0.05: fails.append(f'{dev}: ダブルタップで全体に戻らない (k={kk()})')
    shot('05b_zoom')
    # long-press context menu
    d0 = center(f'dotEls[{I2}]'); hold(*d0); pg.wait_for_timeout(300)
    ctx_open = pg.evaluate("getComputedStyle(document.getElementById('ctx')).display") == 'block' or pg.evaluate("!!document.getElementById('mtpop') && !document.getElementById('mtpop').hidden")   # 長押し = 従来のメニュー、またはクイック操作のポップ（mobile_trend.js）
    shot('06_longpress'); check(pg, dev + ' ctxmenu', errs)
    assert ctx_open, '長押しメニューが出ない'
    pg.evaluate("window.jkTrend&&jkTrend.closePop()"); pg.keyboard.press('Escape'); pg.evaluate("hideCtx&&hideCtx()") if pg.evaluate("typeof hideCtx==='function'") else None
    pg.wait_for_timeout(200)
    # 4 bottom sheet tabs
    tabs = pg.query_selector_all('#mbtabs button, .tabs button, [role=tab]')
    pg.evaluate("jkSheet.set('half',false)"); pg.wait_for_timeout(400)
    visible = [t for t in pg.query_selector_all('#right .tabs button') if t.is_visible()]
    print('tabs', len(visible))
    for i, t in enumerate(visible[:6]):
        t.scroll_into_view_if_needed(); t.tap(); pg.wait_for_timeout(250)
        if i in (0, 2, 4): shot(f'07_tab{i}'); check(pg, dev + f' tab{i}', errs)
    pg.evaluate("jkSheet.set('peek',false)"); pg.wait_for_timeout(300)
    # 5a タイムライン: ルーラーをさっとなぞる → 再生位置が動き、離したあとも慣性で進み、セットの境目で振動する
    if pg.evaluate("document.getElementById('tlruler')&&R.data.sets.length>2"):
        pg.evaluate("window.__vib=[];navigator.vibrate=function(p){window.__vib.push(p);return true};selectSet(0)"); pg.wait_for_timeout(300)
        rr = pg.evaluate("(()=>{const r=document.getElementById('tlruler').getBoundingClientRect(),w=document.getElementById('tltrack').getBoundingClientRect();return [w.left+20,r.top+r.height/2,w.right-20]})()")
        touch('touchStart', [(rr[0], rr[1])])
        for i in range(1, 9): touch('touchMove', [(rr[0] + (rr[2] - rr[0]) * i / 9, rr[1])]); pg.wait_for_timeout(16)
        touch('touchEnd', []); p1 = pg.evaluate("playT"); pg.wait_for_timeout(500); p2 = pg.evaluate("playT")
        if p1 is None or p1 <= 0: fails.append(dev + f': ルーラーをなぞっても再生位置が動かない playT={p1}')
        elif p2 is None or abs(p2 - p1) < 0.05: fails.append(dev + f': 離したあとの慣性がない {p1}→{p2}')
        if pg.evaluate("window.__vib.length") < 1: fails.append(dev + ': セットの境目で振動しない')
        pg.wait_for_timeout(1200); shot('07b_scrub'); pg.evaluate("exitScrub&&exitScrub();selectSet(0);document.getElementById('tltrack').scrollLeft=0"); pg.wait_for_timeout(300)
    # 5 timeline: long-press a set block -> set menu
    if pg.evaluate("document.querySelectorAll('.tlb').length") > 0:
        b0 = center("document.querySelectorAll('.tlb')[0]"); hold(*b0, ms=800); pg.wait_for_timeout(400)
        shot('08_setmenu'); check(pg, dev + ' setmenu', errs)
        opened = pg.evaluate("getComputedStyle(document.getElementById('ctx')).display") == 'block' or pg.evaluate("!!document.getElementById('mtpop') && !document.getElementById('mtpop').hidden")
        pg.evaluate("window.jkTrend&&jkTrend.closePop()")
        if not opened: fails.append(dev + ': セットの長押しメニューが出ない')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
        pg.evaluate("JKUX.closeAll&&JKUX.closeAll()")
    # 6 menu / palette / help / parade
    pg.evaluate("jkMenu.open()"); pg.wait_for_timeout(500); shot('09_menu'); check(pg, dev + ' menu', errs)
    pg.evaluate("jkMenu.close&&jkMenu.close()"); pg.wait_for_timeout(300)
    for nm, js in [('palette', 'scOpenPalette()'), ('help', 'JKUX.help()'), ('sheet', 'scOpenSheet()')]:
        pg.evaluate(js); pg.wait_for_timeout(600); shot('10_' + nm); check(pg, dev + ' ' + nm, errs)
        pg.evaluate("JKUX.closeAll(); document.querySelectorAll('dialog[open]').forEach(d=>d.close())"); pg.wait_for_timeout(300)
    if pg.evaluate("!!document.getElementById('paradebtn')"):
        pg.evaluate("document.getElementById('paradebtn').click()"); pg.wait_for_timeout(900); shot('11_parade'); check(pg, dev + ' parade', errs)
        pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())"); pg.wait_for_timeout(300)
    # 7 3D preview plays
    h = pg.evaluate("JK_LOCAL.previewReady().then(() => JK_LOCAL.previewHtml(R.data, R.data.name))")
    with c.expect_page() as ev:
        pg.evaluate("(h)=>window.open(URL.createObjectURL(new Blob([h],{type:'text/html'}))+'#view=3d')", h)
    q = ev.value; q.on('pageerror', lambda e: errs.append('preview pageerror: ' + str(e)))
    q.wait_for_function("window.jk3d && jk3d.renderer", timeout=90000); q.wait_for_timeout(1200)
    q.tap('#play'); q.wait_for_timeout(1500)
    assert q.evaluate("playing") and q.evaluate("t") > 0, '3D 再生が進まない'
    q.screenshot(path=f'{OUT}_{tag}_12_preview.png'); check(q, dev + ' preview', errs)
    q.close()
    # 8 save (download)
    with pg.expect_download(timeout=8000) as dl:
        pg.evaluate("jkMenu.open()"); pg.wait_for_timeout(300); pg.evaluate("document.getElementById('save').click()")
    assert dl.value.suggested_filename.endswith('.jk'), '保存のファイル名'
    # 9 draft recovery
    pg.wait_for_timeout(1500)
    keys = pg.evaluate("Object.keys(localStorage).filter(k=>/jk|jinkei|draft/i.test(k))")
    if not keys: fails.append(dev + ': 下書き（localStorage）が見つからない')
    fails.extend(f'{dev}: {e}' for e in errs)
    b.close()
with sync_playwright() as p:
    for dev, _ in DEVICES:
        if os.environ.get('ONLY') and os.environ['ONLY'] not in dev: continue
        try: run(p, dev)
        except Exception as e:
            import traceback; tb = traceback.extract_tb(e.__traceback__)[-1]
            fails.append(f'{dev}: {type(e).__name__} (line {tb.lineno}): {str(e).splitlines()[0][:140]}')
if not os.environ.get('SKIP_PERF') and (not os.environ.get('ONLY') or 'iPhone 13' in os.environ['ONLY']):
    import subprocess
    pr = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mobile_perf.py'), URL, 'iPhone 13', '--min-fps', '33'], capture_output=True, text=True)
    print(pr.stdout.strip().splitlines()[0][:600] if pr.stdout.strip() else pr.stderr[-300:])
    if pr.returncode: fails.append('fps が足りない: ' + (pr.stdout.strip().splitlines()[-1] if pr.stdout.strip() else pr.stderr[-200:]))
print('\n'.join(sorted(set(fails))) or 'OK')
sys.exit(1 if fails else 0)
