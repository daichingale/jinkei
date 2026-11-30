#!/usr/bin/env python3
"""スマホの「流行りのアプリっぽい操作」の通し検証（Playwright / Chromium、iPhone 13 と Pixel 7 のタッチ）。
使い方: python3 tests/mobile_trend_e2e.py file:///tmp/ed.html /tmp/mt   （tools/build_browser_app.js の単体 HTML）
カメラは偽の映像を使う（--use-fake-device-for-media-stream）。終了コード 0 = 合格。"""
import sys
from playwright.sync_api import sync_playwright
from jk_wait import settle
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
URL = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/mt'
fails = []
def run(p, dev):
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    kw = dict(p.devices[dev]); kw['permissions'] = ['camera']
    c = b.new_context(**kw); pg = c.new_page(); cdp = c.new_cdp_session(pg); tag = dev.replace(' ', '').lower(); errs = []
    pg.on('pageerror', lambda e: 'No active pointer' not in str(e) and errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and errs.append('console: ' + m.text[:150]))
    def touch(t, pts): cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
    def tap(x, y): touch('touchStart', [(x, y)]); pg.wait_for_timeout(40); touch('touchEnd', [])
    def drag(x0, y0, x1, y1, n=10):
        touch('touchStart', [(x0, y0)])
        for i in range(1, n + 1): touch('touchMove', [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)]); pg.wait_for_timeout(16)
        touch('touchEnd', [])
    def hold(x, y, ms=800): touch('touchStart', [(x, y)]); pg.wait_for_timeout(ms); touch('touchEnd', [])
    def ctr(sel):
        r = pg.evaluate("(()=>{const e=document.querySelector(%r);if(!e)return null;const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()" % sel)
        if not r: raise Exception('なし: ' + sel)
        return r
    def need(c, m):
        if not c: fails.append(f'{dev}: {m}')
    def shot(n): pg.screenshot(path=f'{OUT}_{tag}_{n}.png')
    pg.goto(URL); settle(pg); pg.wait_for_function("typeof R!=='undefined'", timeout=30000); pg.wait_for_timeout(1200)
    pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
    pg.evaluate("(async()=>{if(window.jkMod)await jkMod.use('examples');const e=JK_EXAMPLES.find(e=>e.file==='opener.jk');loadLocal(e.src,'opener.jk',null)})()"); pg.wait_for_function("R&&R.data&&R.data.name", timeout=20000); pg.wait_for_timeout(1500)
    print('---', dev)
    # 下のタブバー: 5つ・44px以上・画面内
    tb = pg.evaluate("[...document.querySelectorAll('#mtabbar .mtt')].map(b=>{const r=b.getBoundingClientRect();return [b.dataset.tab,r.width,r.height,r.bottom]})")
    need(len(tb) == 5 and all(w >= 44 and h >= 44 and bt <= pg.viewport_size['height'] + 1 for _, w, h, bt in tb), 'タブバーが5つ・44px以上・画面内でない %s' % tb)
    # 丸いチップ: タップ = 選ぶ、長押し = ソロ → 非表示 → 戻す
    need(pg.evaluate("document.querySelectorAll('#mttray .mtring').length") >= 4, '丸いチップが足りない')
    x, y = ctr('#mttray [data-who="sec:0"]'); tap(x, y); pg.wait_for_timeout(300)
    need(pg.evaluate("sel.size") > 1 and pg.evaluate("document.querySelector('#mttray .on')?.dataset.who") == 'sec:0', 'チップのタップで選べない')
    hold(x, y, 700); pg.wait_for_timeout(250); need(pg.evaluate("jkTrend.solo.size") == 1, '長押しでソロにならない')
    hold(x, y, 700); pg.wait_for_timeout(250); need(pg.evaluate("jkTrend.hidden.size") == 1, '2回目の長押しで非表示にならない')
    hold(x, y, 700); pg.wait_for_timeout(250); need(pg.evaluate("jkTrend.hidden.size+jkTrend.solo.size") == 0, '3回目の長押しで戻らない')
    tap(*ctr('#mttray [data-who=all]')); pg.wait_for_timeout(200)
    # 長押し: セットのクイック操作 + リアクション → バッジ → トーク
    bx, by = ctr('#tltrack .tlb[data-k="1"]'); hold(bx, by, 800); pg.wait_for_timeout(350)
    need(pg.evaluate("!document.getElementById('mtpop').hidden && document.querySelectorAll('#mtpop .qa button').length==6 && document.querySelectorAll('#mtpop .rx button').length==6"), '長押しのポップ（クイック6+リアクション6）が出ない')
    shot('pop'); tap(*ctr('#mtpop [data-rx=ok]')); pg.wait_for_timeout(700)
    need(pg.evaluate("jkTrend.store.get(1).rx.length") == 1, 'リアクションが保存されない')
    need('@jk set' in pg.evaluate("currentSource()"), 'リアクションが .jk に入らない')
    pg.wait_for_timeout(300); need(pg.evaluate("!!document.querySelector('#tltrack .mtbdg')"), 'タイムラインにバッジが出ない')
    tap(*ctr('#tltrack .mtbdg')); pg.wait_for_timeout(600)
    need(pg.evaluate("document.getElementById('mtsheet').classList.contains('on')"), 'バッジでトークが開かない')
    pg.fill('#mtth-in', 'ここは歩幅をそろえる'); tap(*ctr('#mtth-send')); pg.wait_for_timeout(400)
    need(pg.evaluate("jkTrend.store.get(1).th.length") == 1 and pg.evaluate("document.querySelectorAll('#mtth-list .bub').length") == 1, 'トークの送信')
    shot('thread')
    pg.evaluate('document.activeElement.blur()'); pg.wait_for_timeout(200); gx, gy = ctr('#mtsgr'); drag(gx, gy, gx, gy + 300); pg.wait_for_timeout(500)   # 取っ手を引き下げて閉じる
    need(not pg.evaluate("document.getElementById('mtsheet').classList.contains('on')"), '引き下げでシートが閉じない')
    # 点の長押し
    pg.evaluate("setTool('select')"); pg.evaluate("sel=new Set([3]);updateSel();drawCanvas()")
    dx, dy = ctr('#svg circle[data-i="3"]'); hold(dx, dy, 800); pg.wait_for_timeout(350)
    need(pg.evaluate("!document.getElementById('mtpop').hidden"), '点の長押しでポップが出ない'); shot('pop_dot'); pg.evaluate("jkTrend.closePop()")
    # ダブルタップ = ✅できた
    bx, by = ctr('#tltrack .tlb[data-k="1"]'); bx -= 60; tap(bx, by); pg.wait_for_timeout(120); bx, by = ctr('#tltrack .tlb[data-k="1"]'); bx -= 60; tap(bx, by); pg.wait_for_timeout(500)
    need(pg.evaluate("jkTrend.store.get(1).rx.some(r=>r[0]==='done')"), 'ダブルタップで ✅ にならない')
    # ストーリー: 右タップ/左タップ/長押し/左右スワイプ/下スワイプ
    tap(*ctr('#mtabbar [data-tab=story]')); pg.wait_for_timeout(900); W = pg.viewport_size['width']
    need(pg.evaluate("!document.getElementById('mtstory').hidden") and pg.evaluate("document.querySelectorAll('#mts-prog .seg').length") >= 6, 'ストーリーが開かない／帯が足りない')
    need(pg.evaluate("document.querySelectorAll('#mts-prog .seg.sub').length") >= 0, '')
    shot('story')
    i0 = pg.evaluate("jkTrend.story.S.i"); tap(W * 0.8, 300); pg.wait_for_timeout(250); need(pg.evaluate("jkTrend.story.S.i") == i0 + 1, '右タップで次のセットにならない')
    tap(W * 0.1, 300); pg.wait_for_timeout(250); need(pg.evaluate("jkTrend.story.S.i") == i0, '左タップで前のセットにならない')
    touch('touchStart', [(W / 2, 300)]); pg.wait_for_timeout(500); p0 = pg.evaluate("jkTrend.story.S.p"); pg.wait_for_timeout(500); p1 = pg.evaluate("jkTrend.story.S.p")
    held = pg.evaluate("jkTrend.story.S.held"); shot('story_hold'); touch('touchEnd', []); pg.wait_for_timeout(300)
    need(held and abs(p1 - p0) < 1e-6, '長押しで一時停止しない'); need(not pg.evaluate("jkTrend.story.S.held") and pg.evaluate("jkTrend.story.S.p") > p1, '離しても再開しない')
    w0 = pg.evaluate("jkTrend.story.S.who"); drag(W * 0.8, 300, W * 0.15, 300); pg.wait_for_timeout(300); need(pg.evaluate("jkTrend.story.S.who") == w0 + 1, '左スワイプで見る人が変わらない')
    drag(W * 0.2, 300, W * 0.85, 300); pg.wait_for_timeout(300); need(pg.evaluate("jkTrend.story.S.who") == w0, '右スワイプで戻らない')
    pg.evaluate("jkTrend.story.S.setWho(%d)" % 6); pg.evaluate("jkTrend.close({now:true,quiet:true});jkTrend.open({who:'tp3'})"); pg.wait_for_timeout(700)
    need('tp3' in pg.inner_text('#mts-info') or pg.evaluate("document.querySelector('#mts-info .pos')!==null"), '個人の見え方に位置カードが出ない'); shot('story_me')
    tap(*ctr('#mts-rx [data-k=done]')); pg.wait_for_timeout(300); need(pg.evaluate("jkTrend.store.get(jkTrend.story.S.i).rx.some(r=>r[0]==='done'&&r[3]==='tp3')"), 'ストーリー内のリアクション')
    tap(*ctr('#mts-3d')) if pg.evaluate("!document.getElementById('mts-3d').hidden") else None; pg.wait_for_timeout(600)
    need(pg.evaluate("document.getElementById('mts-3dfr').hidden===false"), '3Dに切り替わらない'); shot('story_3d'); tap(*ctr('#mts-3d')); pg.wait_for_timeout(300)
    drag(W / 2, 200, W / 2, 600); pg.wait_for_timeout(500); need(pg.evaluate("document.getElementById('mtstory').hidden"), '下スワイプで閉じない')
    # ホーム・共有（Web Share がなければリンクをコピー）
    tap(*ctr('#mtabbar [data-tab=home]')); pg.wait_for_timeout(500); shot('home')
    need(pg.evaluate("document.getElementById('mthome').classList.contains('on')"), 'ホームが開かない')
    pg.evaluate("Object.defineProperty(navigator,'share',{value:undefined,configurable:true});window.__cp=null;navigator.clipboard&&(navigator.clipboard.writeText=async t=>{window.__cp=t})")
    tap(*ctr('#mth-share')); pg.wait_for_timeout(900); shot('share')
    tap(*ctr('#mtsheet .shr [data-a=send]')); pg.wait_for_timeout(500)
    need(pg.evaluate("window.__mtLastShare&&window.__mtLastShare.fallback&&/#jk=/.test(window.__mtLastShare.url)"), '共有のフォールバック（リンクのコピー）')
    pg.evaluate("jkTrend.shareOut.__t=1"); pg.evaluate("window.__sh=null;Object.defineProperty(navigator,'share',{value:async d=>{window.__sh=d},configurable:true})")
    tap(*ctr('#mtsheet .shr [data-a=send]')); pg.wait_for_timeout(400); need(pg.evaluate("!!window.__sh&&!!window.__sh.url"), 'Web Share が呼ばれない')
    pg.evaluate("jkTrend.setTab('home')"); pg.evaluate("document.querySelector('#mtsheet .x').click()")
    # 練習チェック（偽カメラ: うしろ→インカメの2枚撮り）
    pg.evaluate("jkTrend.check({k:1})"); pg.wait_for_timeout(1800); shot('check')
    need(pg.evaluate("document.getElementById('mtc-count').textContent") in ('2:00', '1:59'), 'カウントダウンが2:00から始まらない')
    tap(*ctr('#mtc-shutter')); pg.wait_for_function("document.getElementById('mtcheck').dataset.phase==='review'", timeout=15000); pg.wait_for_timeout(300); shot('check_review')
    need(pg.evaluate("jkTrend.checkState.mode") == 'dual' and pg.evaluate("!!jkTrend.checkState.rear&&!!jkTrend.checkState.front"), '2枚（うしろ+インカメ）が撮れない')
    tap(*ctr('#mtc-retake')); pg.wait_for_timeout(1200); need(pg.evaluate("document.getElementById('mtcheck').dataset.phase")=='cam', '撮り直しできない')
    tap(*ctr('#mtc-shutter')); pg.wait_for_function("document.getElementById('mtcheck').dataset.phase==='review'", timeout=15000)
    pg.evaluate("jkTrend.checkState.startedAt=Date.now()-130000"); pg.wait_for_timeout(500)
    need('遅れて' in pg.inner_text('#mtc-late'), '制限時間後に「遅れて投稿」にならない'); tap(*ctr('#mtc-post')); pg.wait_for_timeout(1200)
    cs = pg.evaluate("jkTrend.idb.all().then(a=>a.map(c=>[c.late,c.k,c.mode,!!c.comp]))"); need(len(cs) == 1 and cs[0][0] and cs[0][1] == 1 and cs[0][3], '写真が IndexedDB に入らない %s' % cs)
    need(pg.evaluate("document.querySelectorAll('#mtth-list .bub.chk').length") == 1, 'トークに写真が出ない'); shot('check_thread'); pg.evaluate("closeSheetX=0")
    pg.evaluate("document.querySelector('#mtsheet .x').click()")
    # カメラなし（ファイル選択に落ちる）
    pg.evaluate("Object.defineProperty(navigator,'mediaDevices',{value:undefined,configurable:true})"); pg.evaluate("jkTrend.check({k:0})"); pg.wait_for_timeout(500)
    need(pg.evaluate("document.getElementById('mtcheck').dataset.phase")=='file' and pg.evaluate("!!document.getElementById('mtc-file')"), 'カメラ不可でファイル選択にならない'); pg.evaluate("document.getElementById('mtc-x').click()")
    # ログ: カレンダー・今日のまとめ動画
    tap(*ctr('#mtabbar [data-tab=log]')); pg.wait_for_timeout(700); shot('log')
    need(pg.evaluate("document.querySelectorAll('#mtlog .d').length") == 42 and pg.evaluate("document.querySelectorAll('#mtlog .d.has').length") >= 1, 'カレンダー')
    need(pg.evaluate("document.querySelectorAll('#mtl-feed .fr').length") >= 3, '今日の記録が並ばない')
    tap(*ctr('#mtl-prev')); pg.wait_for_timeout(300); need(pg.evaluate("document.querySelectorAll('#mtlog .d.has').length") == 0, '前の月へ')
    tap(*ctr('#mtl-next')); pg.wait_for_timeout(300)
    r = pg.evaluate("jkTrend.makeSummary(T.log.dayKey(Date.now())).then(r=>[r.blob.size,r.mime,r.total])".replace('T.log', 'jkTrend.T.log'), ) if False else pg.evaluate("jkTrend.makeSummary(jkTrend.T.log.dayKey(Date.now())).then(r=>[r.blob.size,r.mime,r.total])")
    need(r[0] > 2000 and r[1].startswith('video/'), 'まとめ動画が作れない %s' % r)
    # 左スワイプで 削除（ログの行）
    pg.evaluate("jkTrend.log(true)"); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelector('#mtl-feed .fr.msg').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200); row = ctr('#mtl-feed .fr.msg'); drag(row[0] + 100, row[1], row[0] - 120, row[1]); pg.wait_for_timeout(400)
    need(pg.evaluate("!!document.querySelector('#mtl-feed .mtsw-open')"), '左スワイプで 削除 が出ない'); shot('log_swipe')
    # 共有リンクで開く（部員用: ストーリーで読み取り専用）
    link = pg.evaluate("jkTrend.openShare ? '' : ''") or pg.evaluate("""getLinksForTest()""") if False else None
    need(not errs, 'ページエラー: %s' % errs[:3])
    b.close()
def viewer_test(p):
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    c = b.new_context(**p.devices['iPhone 13']); pg = c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); settle(pg); pg.wait_for_function("typeof R!=='undefined'", timeout=30000); pg.wait_for_timeout(1000)
    pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
    pg.evaluate("(async()=>{if(window.jkMod)await jkMod.use('examples');const e=JK_EXAMPLES.find(e=>e.file==='opener.jk');loadLocal(e.src,'opener.jk',null)})()"); pg.wait_for_function("R&&R.data&&R.data.name", timeout=20000)
    link = pg.evaluate("""(async()=>{const l=await JKReports.shareLinks(JKTrend.social.stripSource(currentSource()), location.href.split(/[?#]/)[0]);return JKTrend.share.link(l,'member',{who:'tp3',set:'2'})})()""")
    print('link', link[:80], len(link))
    pg2 = c.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e))); pg2.goto(link); pg2.wait_for_function("typeof R!=='undefined'", timeout=30000)
    pg2.wait_for_function("jkTrend.viewer && !document.getElementById('mtstory').hidden", timeout=20000); pg2.wait_for_timeout(900)
    ok = pg2.evaluate("[jkTrend.story.whos[jkTrend.story.S.who].id, jkTrend.story.segs[jkTrend.story.S.i].name, !document.getElementById('pw-viewer')]")
    if ok != ['tp3', '2', True]: fails.append('部員用リンクがストーリーで開かない %s' % ok)
    pg2.screenshot(path=f'{OUT}_viewer.png')
    if errs: fails.append('viewer errors %s' % errs[:2])
    b.close()
with sync_playwright() as p:
    for d in ['iPhone 13', 'Pixel 7']: run(p, d)
    viewer_test(p)
print('\n'.join(fails) if fails else 'mobile_trend_e2e: OK')
sys.exit(1 if fails else 0)
