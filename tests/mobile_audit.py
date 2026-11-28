#!/usr/bin/env python3
"""スマホ操作の監査（Playwright / Chromium・端末エミュレーション）。主要な流れを1手ずつ進めて、画面を撮り、気になる点を数える。
使い方: python3 tests/mobile_audit.py URL 出力プレフィックス [端末名]   例) python3 tests/mobile_audit.py file:///tmp/app.html /tmp/au iPhone\\ 13
出力: <prefix>_<step>.png と <prefix>_report.json（各手の「小さい点」「はみ出し」「画面を超えるダイアログ」など）。 fps は tests/mobile_e2e.py 側で測る。"""
import sys, json
from playwright.sync_api import sync_playwright
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']
URL = sys.argv[1]; OUT = sys.argv[2]; DEV = sys.argv[3] if len(sys.argv) > 3 else 'iPhone 13'
SCAN = """() => {
  const vw = innerWidth, vh = innerHeight, small = [], clipped = [];
  const sel = 'button,a[href],select,input:not([type=hidden]),summary,textarea,[role=button],[role=tab],[role=menuitem],.tlb';
  for (const e of document.querySelectorAll(sel)) {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (r.width < 1 || r.height < 1 || cs.visibility === 'hidden' || cs.display === 'none' || cs.pointerEvents === 'none') continue;
    if (r.right < 0 || r.bottom < 0 || r.left > vw || r.top > vh || e.closest('[hidden],[inert]') || e.disabled) continue;
    if ((e.type === 'checkbox' || e.type === 'radio') && e.closest('label') && e.closest('label').getBoundingClientRect().height >= 44) continue;
    const top = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(vh - 1, Math.max(0, r.top + r.height / 2)));
    if (!top || !(top === e || e.contains(top) || top.contains(e))) continue;
    if (Math.min(r.width, r.height) < 44) small.push((e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/)[0] : '')) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  }
  const fs = [];
  for (const e of document.querySelectorAll('body *')) {
    if (!e.childNodes.length) continue; let t = ''; for (const n of e.childNodes) if (n.nodeType === 3) t += n.textContent.trim();
    if (!t) continue; const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (r.width < 1 || r.height < 1 || cs.visibility === 'hidden' || cs.display === 'none' || r.bottom < 0 || r.top > vh) continue;
    const px = parseFloat(cs.fontSize); if (px < 12) fs.push(px + 'px ' + t.slice(0, 12));
  }
  const dlg = document.querySelector('dialog[open]'); let dh = null;
  if (dlg) { const r = dlg.getBoundingClientRect(); dh = [Math.round(r.height), vh, dlg.scrollHeight > dlg.clientHeight + 2]; }
  return {small: [...new Set(small)], tinyText: [...new Set(fs)].slice(0, 12), hscroll: document.scrollingElement.scrollWidth > vw, dlg: dh, vw, vh};
}"""
report = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    name = DEV.replace(' landscape', ''); kw = dict(p.devices[name])
    if DEV.endswith('landscape') and name + ' landscape' in p.devices: kw = dict(p.devices[name + ' landscape'])
    c = b.new_context(**kw); pg = c.new_page(); cdp = c.new_cdp_session(pg)
    errs = []; pg.on('pageerror', lambda e: 'No active pointer' not in str(e) and errs.append(str(e)))
    def touch(t, pts): cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
    def tap(x, y): touch('touchStart', [(x, y)]); pg.wait_for_timeout(40); touch('touchEnd', [])
    def drag(x0, y0, x1, y1, n=12):
        touch('touchStart', [(x0, y0)])
        for i in range(1, n + 1): touch('touchMove', [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)]); pg.wait_for_timeout(16)
        touch('touchEnd', [])
    def ctr(js): return pg.evaluate("(()=>{const e=" + js + ";if(!e)return null;const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
    def step(n, note=''):
        pg.wait_for_timeout(450); pg.screenshot(path=f'{OUT}_{n}.png'); r = pg.evaluate(SCAN); r['note'] = note; report[n] = r
        print(f"{n}: small={len(r['small'])} tiny={len(r['tinyText'])} hscroll={r['hscroll']} dlg={r['dlg']} {note}")
    pg.goto(URL); pg.wait_for_function("typeof R!=='undefined' && R", timeout=30000); pg.wait_for_timeout(1500)
    step('01_welcome')
    pg.tap('.wcard.main'); pg.wait_for_timeout(500); step('02_wizard1')
    pg.tap('#wznext'); pg.wait_for_timeout(300); pg.tap('#wznext'); pg.wait_for_timeout(300)
    for cc in pg.query_selector_all('.fcard')[:3]: cc.scroll_into_view_if_needed(); cc.tap(); pg.wait_for_timeout(80)
    step('03_wizard_forms')
    for i in range(3): pg.tap('#wznext'); pg.wait_for_timeout(350)
    pg.wait_for_timeout(2500)
    if pg.evaluate("document.getElementById('tourov')?.classList.contains('on')"):
        step('04_tour'); pg.tap('#tourbub [data-t=skip]'); pg.wait_for_timeout(400)
    pg.evaluate("jkSheet.set('peek',false)"); pg.wait_for_timeout(400)
    step('05_main')
    vis = lambda i: pg.evaluate("(()=>{const e=dotEls[%d];if(!e)return false;const r=e.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===e})()" % i)
    vd = [i for i in range(pg.evaluate("R.data.performers.length")) if vis(i)]
    d0 = ctr(f'dotEls[{vd[2]}]'); tap(*d0); step('06_select')
    d0 = ctr(f'dotEls[{vd[2]}]'); drag(d0[0], d0[1], d0[0] + 40, d0[1] - 30); step('07_drag')
    for t in ['line', 'circle']:
        pg.evaluate(f"setTool('{t}')"); pg.wait_for_timeout(200)
    step('08_tools')
    pg.evaluate("setTool('select')")
    pg.evaluate("document.getElementById('mbt-more').click()"); step('08b_toolsheet'); pg.evaluate("jkMenu.close()")
    pg.evaluate("document.getElementById('mbsetops').click()"); step('08c_setops'); pg.evaluate("jkMenu.close()")
    pg.evaluate("document.getElementById('addset').click()"); pg.wait_for_timeout(500); step('09_addset')
    pg.evaluate("document.getElementById('splitbtn').click()"); pg.wait_for_timeout(500); step('10_split')
    pg.evaluate("document.getElementById('tlplay').click()"); pg.wait_for_timeout(1500); step('11_play'); pg.evaluate("document.getElementById('tlplay').click()")
    # AI
    ai = ctr("document.getElementById('mbt-ai')") or ctr("document.getElementById('aiin')")
    if ai: tap(*ai); pg.wait_for_timeout(400); pg.keyboard.type('トランペットを前に3歩'); pg.wait_for_timeout(500); step('12_ai_typing')
    pg.evaluate("document.querySelector('#mbt-ai')&&document.querySelector('#mbt-ai').classList.contains('on')&&document.querySelector('#mbt-ai').click()")
    for tid, n in [('pmusic', '13_music'), ('pclinic', '14_clinic'), ('pprod', '15_prod'), ('pshow', '16_show')]:
        pg.evaluate(f"jkSheet.set('half',false);document.querySelector('#right .tabs button[data-p={tid}]').click()"); step(n)
    pg.evaluate("jkSheet.set('full',false)"); step('17_full')
    pg.evaluate("jkSheet.set('peek',false)")
    pg.evaluate("jkMenu.open()"); step('18_menu'); pg.evaluate("jkMenu.close()")
    if pg.evaluate("typeof JKReports!=='undefined'"):
        pg.evaluate("(window.JKPW&&JKPW.openReports&&JKPW.openReports())||document.getElementById('printbtn').click()"); pg.wait_for_timeout(500); step('19_print')
        pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close());JKUX.closeAll&&JKUX.closeAll()")
    if pg.evaluate("!!document.getElementById('paradebtn')"):
        pg.evaluate("document.getElementById('paradebtn').click()"); pg.wait_for_timeout(900); step('20_parade')
    report['_errors'] = errs
    json.dump(report, open(OUT + '_report.json', 'w'), ensure_ascii=False, indent=1)
    b.close()
