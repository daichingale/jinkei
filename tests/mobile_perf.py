#!/usr/bin/env python3
"""スマホの描画の軽さ（CPU を4倍遅くして、40人のドラッグ・ピンチ・パンの1コマの重さを測る）。
使い方: python3 tests/mobile_perf.py URL [端末名] [--min-fps N]    合格: ドラッグ・ピンチの実効 fps が N 以上（既定 55）
実効 fps = 1000 / max(16.7ms, 1コマあたりのメインスレッド処理時間)。処理時間は Chrome の Performance.getMetrics の TaskDuration の増分 ÷ 指のイベント数
（描画の合成はソフトウェア GL のぶん環境で変わるので除き、アプリの JS・スタイル・レイアウトの重さを見る）。 frame_ms は参考（イベント到着から描画後まで）。"""
import sys, json, statistics
from playwright.sync_api import sync_playwright
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']
URL = sys.argv[1]; DEV = sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith('--') else 'iPhone 13'
MIN = float(sys.argv[sys.argv.index('--min-fps') + 1]) if '--min-fps' in sys.argv else 55.0
SRC = "".join(["show perf\nsection a Trumpet 20 color #e55\nsection b Flute 20 color #58e\n"])
def main():
    out = {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        c = b.new_context(**p.devices[DEV]); pg = c.new_page(); cdp = c.new_cdp_session(pg)
        errs = []; pg.on('pageerror', lambda e: 'No active pointer' not in str(e) and errs.append(str(e)))
        pg.goto(URL); pg.wait_for_function("typeof R!=='undefined' && R", timeout=30000); pg.wait_for_timeout(1200)
        pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
        # 40人以上のショーを読み込む
        pg.evaluate("""async () => { if (window.jkMod) await jkMod.use('examples'); const ex = (window.JK_EXAMPLES||[]).filter(e => /parade_contest\\.jk/.test(e.file))[0] || window.JK_EXAMPLES[0]; compile(ex.src, true); }""")
        pg.wait_for_function("R && R.data && R.data.performers.length>=30", timeout=30000); pg.wait_for_timeout(800)
        pg.evaluate("setTool('select');jkSheet&&jkSheet.set('peek',false)")
        # 全員を選ぶ（いちばん重い場合）
        pg.evaluate("sel=new Set(R.data.performers.map((_,i)=>i));updateSel();drawCanvas()")
        n = pg.evaluate("R.data.performers.length"); out['performers'] = n
        pg.evaluate("""() => { window.__fc = []; addEventListener('pointermove', e => { const t0 = e.timeStamp; requestAnimationFrame(() => setTimeout(() => window.__fc.push(performance.now() - t0), 0)); }, true); }""")
        def touch(t, pts):
            if t == 'touchMove': mk['n'] = mk.get('n', 0) + 1
            cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
        def frame_wait(): pg.evaluate("new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)))")
        cdp.send('Performance.enable')
        def task():
            return {m['name']: m['value'] for m in cdp.send('Performance.getMetrics')['metrics']}
        mk = {}
        def mark(): mk['m'] = task(); mk['n'] = 0
        def stat(name):
            fc = pg.evaluate("window.__fc.splice(0)")
            fc = fc[3:] if len(fc) > 8 else fc
            if not fc: out[name] = None; return
            t1 = task(); busy = (t1['TaskDuration'] - mk['m']['TaskDuration']) * 1000 / max(1, mk['n'])
            js = (t1['ScriptDuration'] - mk['m']['ScriptDuration']) * 1000 / max(1, mk['n'])
            lay = ((t1['LayoutDuration'] - mk['m']['LayoutDuration']) + (t1['RecalcStyleDuration'] - mk['m']['RecalcStyleDuration'])) * 1000 / max(1, mk['n'])
            fm = statistics.mean(fc); p95 = sorted(fc)[int(len(fc) * 0.95) - 1]
            out[name] = {'main_ms': round(busy, 1), 'js_ms': round(js, 1), 'layout_style_ms': round(lay, 1), 'frame_ms': round(fm, 1), 'p95_frame_ms': round(p95, 1), 'fps': round(1000 / max(16.7, busy), 1), 'moves': mk['n']}
        for rate in (1, 4):
            cdp.send('Emulation.setCPUThrottlingRate', {'rate': rate})
            tag = f'x{rate}'
            # ドラッグ: 点を1つつかんで円を描くように動かす
            pg.evaluate("window.__fc=[]"); mark()
            d0 = pg.evaluate("(()=>{for(let i=0;i<dotEls.length;i++){const r=dotEls[i].getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;if(document.elementFromPoint(x,y)===dotEls[i])return [x,y]}})()")
            touch('touchStart', [tuple(d0)]); frame_wait()
            import math
            for i in range(1, 91):
                a = i / 90 * math.pi * 2; x = d0[0] + 30 * math.sin(a) + i * 0.2; y = d0[1] + 24 * (1 - math.cos(a)) / 2
                touch('touchMove', [(x, y)]); frame_wait(); pg.wait_for_timeout(8)
            touch('touchEnd', []); pg.wait_for_timeout(300); stat('drag_' + tag)
            # ピンチ
            pg.evaluate("document.getElementById('zfit').click()"); pg.wait_for_timeout(200); pg.evaluate("window.__fc=[]"); mark()
            mid = pg.evaluate("(()=>{const r=document.querySelector('#svg').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
            touch('touchStart', [(mid[0] - 25, mid[1])]); touch('touchStart', [(mid[0] - 25, mid[1]), (mid[0] + 25, mid[1])])
            for i in range(1, 81):
                d = 50 + (i if i < 40 else 80 - i) * 4; dy = i * 0.5
                touch('touchMove', [(mid[0] - d / 2, mid[1] + dy), (mid[0] + d / 2, mid[1] + dy)]); frame_wait(); pg.wait_for_timeout(8)
            touch('touchEnd', []); pg.wait_for_timeout(300); stat('pinch_' + tag)
            pg.evaluate("document.getElementById('zfit').click()"); pg.wait_for_timeout(200)
            # パン（1本指・ずっと拡大して空きを引く）
            pg.evaluate("JKUX.applyView(0,0,2.5)"); pg.wait_for_timeout(200); pg.evaluate("window.__fc=[]")
            pg.evaluate("sel.clear();updateSel();drawCanvas()"); mark()
            r = pg.evaluate("(()=>{const r=document.querySelector('#svg').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
            touch('touchStart', [(r[0], r[1])])
            for i in range(1, 61): touch('touchMove', [(r[0] + (i if i < 30 else 60 - i) * 3, r[1] + i)]); frame_wait(); pg.wait_for_timeout(8)
            touch('touchEnd', []); pg.wait_for_timeout(300); stat('pan_' + tag)
            pg.evaluate("document.getElementById('zfit').click()"); pg.evaluate("sel=new Set(R.data.performers.map((_,i)=>i));updateSel();drawCanvas()")
        out['errors'] = errs; b.close()
    print(json.dumps(out, ensure_ascii=False))
    bad = [k for k in ('drag_x4', 'pinch_x4') if not out.get(k) or out[k]['fps'] < MIN]
    if bad: print('FPS 不足:', bad); sys.exit(1)
    print('OK'); sys.exit(0)
main()
