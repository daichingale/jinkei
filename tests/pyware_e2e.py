#!/usr/bin/env python3
"""Pyware 3D 相当の機能の通し検証（Playwright / Chromium・デスクトップと iPhone 13）。
使い方: python3 tests/pyware_e2e.py URL [出力プレフィックス]   例) python3 tests/pyware_e2e.py file:///tmp/app.html /tmp/pw
  URL は `node tools/build_browser_app.js app.html` の単体 HTML でも、docs/ を配った URL でもよい。
確認すること:
  ・音楽: クリック音の WAV を読み込み → テンポ ±1 BPM・拍の数 → 波形 → カウントを音楽に合わせる → 元に戻す → 曲つき再生 → 同期ファイルの書き出し/読み込み → 再読み込みしても曲が残る
  ・クリニック: 診断 → 指摘をタップするとそのセット・カウントへ飛び、人が選ばれる
  ・再生の操作: 速度・ループ・コマ送り・ジョグ（慣性）
  ・制作表・カウント編集（元に戻せる・.jk に @jk コメントとして残る）
  ・レポート: プレビュー、PDF（指導者レポート・個人ドリルブック A5・冊子・名簿・表紙・隊形図）を作り、QR を読み取る
  ・QR の共有 URL を開くと読み取り専用の個人シートが出る
  ・iPhone 13: 新しいタブ・ボタンがタップできる大きさ（40px以上）で、横にはみ出さない
終了コード 0 = 合格。
"""
import sys, os, math, struct, wave, json, subprocess, tempfile
from playwright.sync_api import sync_playwright
from jk_wait import settle
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required']
URL = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/pwe2e'
BPM = 104; START = 0.62
fails = []
def need(cond, msg):
    if not cond: fails.append(msg); print('  NG', msg)
    else: print('  ok', msg)

def click_wav(path, bpm=BPM, sec=40, start=START, sr=44100):
    n = int(sec * sr); x = [0.0] * n; t = start; k = 0
    while t < sec - 0.2:
        i0 = int(t * sr); f = 1500 if k % 4 == 0 else 1000; a = 0.9 if k % 4 == 0 else 0.6
        for i in range(int(0.02 * sr)):
            if i0 + i < n: x[i0 + i] += a * math.exp(-i / (sr * 0.004)) * math.sin(2 * math.pi * f * i / sr)
        t += 60 / bpm; k += 1
    w = wave.open(path, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
    w.writeframes(b''.join(struct.pack('<h', max(-32767, min(32767, int(v * 32767)))) for v in x)); w.close()

TMP = tempfile.mkdtemp(prefix='jk-pwe2e-')
WAV = os.path.join(TMP, 'click.wav'); click_wav(WAV)
SMALL = """() => { const out = [], vw = innerWidth, vh = innerHeight;
  const sel = '#pwbar button,#pwbar select,#pwbar label,#pwjog,#pclinic button,#pmusic button,#pmusic select,#pmusic input,#pprod button,.pwdlg button,.pwdlg select,.pwdlg input:not([type=checkbox]),#pw-tab-clinic,#pw-tab-music,#pw-tab-prod,#pwopt';
  for (const e of document.querySelectorAll(sel)) { const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (r.width < 1 || r.height < 1 || cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (e.closest('[hidden]') || e.disabled) continue; if (r.right < 0 || r.bottom < 0 || r.left > vw || r.top > vh) continue;
    if (e.closest('#pclinic,#pmusic,#pprod') && !e.closest('.pane.on')) continue;
    if (e.matches('input[type=range]') && r.height >= 28) continue;
    if (e.type === 'checkbox') { const l = e.closest('label'); if (l) { const lr = l.getBoundingClientRect(); if (lr.height >= 40 && lr.width >= 40) continue; } }
    if (Math.min(r.width, r.height) < 40) out.push((e.id ? '#' + e.id : e.tagName.toLowerCase()) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + (e.textContent || '').trim().slice(0, 12)); }
  return out; }"""

def run(p, dev):
    mobile = dev != 'desktop'
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    kw = dict(p.devices['iPhone 13']) if mobile else dict(viewport={'width': 1400, 'height': 850})
    c = b.new_context(accept_downloads=True, **kw); pg = c.new_page()
    errs = []
    pg.on('pageerror', lambda e: 'No active pointer' not in str(e) and errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and 'accounts.google' not in m.text and 'ERR_' not in m.text and errs.append('console: ' + m.text[:160]))
    tag = dev.replace(' ', '').lower()
    _click = (lambda sel: pg.tap(sel)) if mobile else (lambda sel: pg.click(sel))
    def click(sel):
        # 新しい PC UI では収まらないタブは「⋯」メニューに入る。実際の操作と同じ経路で開く
        if sel.startswith('#pw-tab-') and not pg.is_visible(sel) and pg.is_visible('#right .tabmore'):
            label = pg.inner_text(sel, timeout=2000) if False else pg.evaluate("(s)=>document.querySelector(s).textContent.trim()", sel)
            _click('#right .tabmore'); pg.wait_for_timeout(150)
            _click(f'#pcmenu .mi:has-text("{label}")'); return
        _click(sel)
    def pwsel(sel, v):
        # 速度・ループ・刻みは「表示」ポップオーバーの中。実際の操作と同じく開いてから選ぶ
        if not pg.is_visible(sel) and pg.is_visible('#viewbtn'): _click('#viewbtn'); pg.wait_for_timeout(150)
        pg.select_option(sel, v)
    shot = lambda n: pg.screenshot(path=f'{OUT}_{tag}_{n}.png')
    print(f'--- {dev}')
    pg.goto(URL); settle(pg); pg.wait_for_function("typeof R!=='undefined' && R", timeout=30000); pg.wait_for_timeout(1200)
    pg.evaluate("document.getElementById('uxwelcome') && document.getElementById('uxwelcome').close()")
    pg.evaluate("(async()=>{if(window.jkMod)await jkMod.use('examples');loadLocal(JK_EXAMPLES.find(e=>e.file==='battery.jk').src,'battery.jk',null)})()"); pg.wait_for_timeout(1500)
    need(pg.evaluate("!!document.getElementById('pw-tab-clinic') && !!document.getElementById('pw-tab-music') && !!document.getElementById('pw-tab-prod')"), '新しいタブ（クリニック・音楽・制作表）がある')
    # ---------- クリニック ----------
    click('#pw-tab-clinic'); pg.wait_for_timeout(600)
    sc = int(pg.inner_text('#pw-score')); need(0 <= sc <= 100, f'スコア {sc}')
    nf = pg.evaluate("document.querySelectorAll('#pclinic .pwfind[data-i]').length"); need(nf > 3, f'指摘 {nf} 件')
    shot('clinic')
    first = pg.evaluate("(()=>{const f=jkPw.state.clinic.findings[0];return {set:f.set,at:f.at,who:f.who}})()")
    pg.evaluate("document.querySelector('#pclinic .pwfind[data-i]').click()"); pg.wait_for_timeout(400)
    got = pg.evaluate("({set:curSet,sel:[...sel],t:playT})")
    need(got['set'] == first['set'] and sorted(got['sel']) == sorted(first['who']) and abs((got['t'] or 0) - first['at']) < 0.01, f'指摘をタップ → セット{first["set"]}・{first["at"]:.1f}カウント・{len(first["who"])}人を選択 {got}')
    pg.evaluate("document.querySelector('[data-cat=direction]').click()"); pg.wait_for_timeout(200)
    need(pg.evaluate("[...document.querySelectorAll('#pclinic .pwfind[data-i]')].every(e=>jkPw.state.clinic.findings[+e.dataset.i].cat==='direction')"), 'カテゴリで絞り込める')
    if mobile: need(not pg.evaluate("document.scrollingElement.scrollWidth>innerWidth"), 'クリニック: 横にはみ出さない'); need(pg.evaluate(SMALL) == [], 'クリニック: ' + str(pg.evaluate(SMALL)))
    # ---------- 音楽 ----------
    click('#pw-tab-music'); pg.wait_for_timeout(300)
    with pg.expect_file_chooser() as fc: click('#pw-pick')
    fc.value.set_files(WAV)
    pg.wait_for_function("jkPw.state.sync && jkPw.state.sync.beats.length>10 && !jkPw.state.busy", timeout=40000)
    bpm, nb, off = pg.evaluate("[jkPw.state.sync.bpm, jkPw.state.sync.beats.length, jkPw.state.sync.offset]")
    need(abs(bpm - BPM) <= 1, f'テンポ {bpm:.2f} ≒ {BPM}'); need(abs(off - START) < 0.02, f'最初の拍 {off:.3f}s ≒ {START}'); need(nb >= 60, f'拍 {nb}')
    need(pg.evaluate("document.getElementById('pwwave').classList.contains('on')"), '波形が出る')
    px = pg.evaluate("(()=>{const c=document.querySelector('#pwwave canvas');const g=c.getContext('2d');const d=g.getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>0)n++;return n})()"); need(px > 500, f'波形が描かれている（{px}px）')
    shot('music')
    if mobile: need(pg.evaluate(SMALL) == [], '音楽: ' + str(pg.evaluate(SMALL)))
    # 拍の位置とショーのカウントを合わせる
    click('#pw-apply'); pg.wait_for_timeout(400); shot('tempo_dialog')
    need('最大 0' in pg.inner_text('#pw-sum') or pg.evaluate("parseFloat(document.getElementById('pw-sum').textContent.match(/最大 ([0-9.]+)/)[1])") < 5, '曲とのずれ ' + pg.inner_text('#pw-sum'))
    if mobile: need(pg.evaluate(SMALL) == [], 'テンポ適用ダイアログ: ' + str(pg.evaluate(SMALL)))
    click('.pwdlg .pwbtn.pri'); pg.wait_for_timeout(900)
    tm = pg.evaluate("R.data.sets.map(s=>s.tempo)"); need(all(abs(t - BPM) < 0.01 for t in tm), f'セットのテンポが {BPM} に: {tm}')
    need(pg.evaluate("M.header.some(l=>l.startsWith('@jk sync '))"), '.jk のコメント行に同期の情報（# @jk sync）')
    pg.evaluate("undo()"); pg.wait_for_timeout(700); need(pg.evaluate("R.data.sets[1].tempo") != BPM, '元に戻せる')
    pg.evaluate("redo()"); pg.wait_for_timeout(700)
    # 波形の拍の線が、カウントの整数位置に来る（適用後）
    pg.evaluate("jkPw.stepFrame(1)"); pg.wait_for_timeout(100)
    # 曲つき再生（音と絵が同じ時計）
    if mobile: pg.evaluate("jkSheet.set('peek', true)"); pg.wait_for_timeout(500)
    pg.evaluate("stopPlay(); curSet=0; playT=0;"); click('#tlplay'); pg.wait_for_timeout(2200)
    pl = pg.evaluate("({playing, t: playT, music: jkPw.state.player.playing, run: !!(jkPw.state.run && jkPw.state.run.music)})")
    exp = (2.2 - 0.2) * BPM / 60
    need(pl['playing'] and pl['music'] and pl['run'], f'曲つき再生 {pl}'); need(1.5 < pl['t'] < 5.5, f'カウントが進む {pl["t"]:.2f}（目安 {exp:.1f}）')
    drift = pg.evaluate("Math.abs(JKSync.countOfSec(R.data, jkPw.state.player.showSec()) - playT)"); need(drift < 0.5, f'音と絵のずれ {drift:.3f} カウント')
    click('#tlplay'); pg.wait_for_timeout(200); need(not pg.evaluate("playing || jkPw.state.player.playing"), '停止できる')
    # 同期ファイル
    click('#pw-tab-music'); pg.wait_for_timeout(500)
    with pg.expect_download() as dl: click('#pw-exp')
    path = os.path.join(TMP, 'out.sync.json'); dl.value.save_as(path); sj = json.load(open(path)); need(sj['kind'] == 'jinkei-sync' and len(sj['beats']) == nb and abs(sj['offset'] - off) < 0.01, '同期ファイルを書き出せる')
    sj['offset'] = 1.5; sj['anchor'] = 1; json.dump(sj, open(path, 'w'))
    with pg.expect_file_chooser() as fc: click('#pw-imp')
    fc.value.set_files(path); pg.wait_for_timeout(500); need(pg.evaluate("jkPw.state.sync.anchor") == 1, '同期ファイルを読み込める')
    pg.evaluate("jkPw.state.sync.anchor=0; JKSync && 0");
    # 再読み込みしても曲は端末に残る
    pg.reload(); settle(pg); pg.wait_for_function("typeof R!=='undefined' && R", timeout=30000); pg.wait_for_timeout(1200)
    pg.evaluate("document.getElementById('uxwelcome') && document.getElementById('uxwelcome').close()")
    pg.evaluate("(async()=>{if(window.jkMod)await jkMod.use('examples');loadLocal(JK_EXAMPLES.find(e=>e.file==='battery.jk').src,'battery.jk',null)})()"); pg.wait_for_timeout(1500)
    try: pg.wait_for_function("jkPw.state.buf", timeout=15000); need(True, '再読み込み後も曲が残っている（IndexedDB）')
    except Exception: need(False, '再読み込み後に曲が残っていない')
    # ---------- 再生の操作 ----------
    if mobile: pg.evaluate("jkSheet.set('peek', true)"); pg.wait_for_timeout(500)
    if mobile and pg.evaluate("document.getElementById('pwbar').hidden"):
        # スマホでは #pwopt は隠れ、タイムライン右の「⋯」（セットの操作）の中の「再生の設定」から開く
        click('#mbsetops'); pg.wait_for_timeout(200); click('#mbmenu button:has-text("再生の設定"), .mbmenu button:has-text("再生の設定")'); pg.wait_for_timeout(200)
    shot('bar')
    pg.evaluate("document.getElementById('pw-mu').click()"); pg.wait_for_timeout(100)   # 曲なし（合成音）で速度とループを見る
    pwsel('#pw-sp', '2'); pwsel('#pw-lp', 'set')
    pg.evaluate("stopPlay(); curSet=1; playT=null; renderTimeline()")
    seg = pg.evaluate("(()=>{const s=R.data.sets[1];return [s.start,s.start+s.counts+s.hold]})()")
    click('#tlplay'); pg.wait_for_timeout(300)
    ts = []
    for i in range(14): pg.wait_for_timeout(250); ts.append(pg.evaluate("playT"))
    need(all(seg[0] - 0.01 <= t <= seg[1] + 0.01 for t in ts if t is not None), f'ループ: 今のセット {seg} の中で回る（{min(ts):.1f}〜{max(ts):.1f}）')
    need(any(ts[i + 1] < ts[i] - 1 for i in range(len(ts) - 1)), 'ループで先頭に戻った')
    click('#tlplay'); pwsel('#pw-lp', 'off')
    pwsel('#pw-sp', '1'); pg.evaluate("stopPlay(); drawAt(10)")
    click('#pw-sf'); pg.wait_for_timeout(100); need(abs(pg.evaluate("playT") - 11) < 1e-6, 'コマ送り +1'); click('#pw-sb'); click('#pw-sb'); need(abs(pg.evaluate("playT") - 9) < 1e-6, 'コマ戻し')
    pwsel('#pw-su', '0.25'); click('#pw-sf'); need(abs(pg.evaluate("playT") - 9.25) < 1e-6, '1/4 カウントのコマ送り')
    pwsel('#pw-su', '1')
    box = pg.evaluate("(()=>{const r=document.getElementById('pwjog').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()")
    pg.evaluate("drawAt(10)"); cx, cy = box[0] + box[2] / 2, box[1] + box[3] / 2
    if mobile:
        cdp = c.new_cdp_session(pg)
        touch = lambda t, pts: cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
        touch('touchStart', [(cx, cy)])
        for i in range(1, 9): touch('touchMove', [(cx + i * 10, cy)]); pg.wait_for_timeout(16)
        t_mid = pg.evaluate("playT"); touch('touchEnd', []); pg.wait_for_timeout(500)
    else:
        pg.mouse.move(cx, cy); pg.mouse.down()
        for i in range(1, 9): pg.mouse.move(cx + i * 10, cy); pg.wait_for_timeout(16)
        t_mid = pg.evaluate("playT"); pg.mouse.up(); pg.wait_for_timeout(500)
    t_end = pg.evaluate("playT")
    need(t_mid > 10.5, f'ジョグ: 右へ動かすと進む（{t_mid:.2f}）'); need(t_end > t_mid + 0.05, f'ジョグ: はなしたあと慣性で進む（{t_mid:.2f} → {t_end:.2f}）')
    if mobile: need(pg.evaluate(SMALL) == [], '再生バー: ' + str(pg.evaluate(SMALL)))
    # ---------- 制作表・カウント編集 ----------
    if mobile: pg.evaluate("jkSheet.set('half', true)"); pg.wait_for_timeout(500)
    click('#pw-tab-prod'); pg.wait_for_timeout(500); shot('prod')
    pg.fill('#pprod tr[data-k="1"] input[data-m="r"]', 'A'); pg.press('#pprod tr[data-k="1"] input[data-m="r"]', 'Tab'); pg.wait_for_timeout(300)
    pg.fill('#pprod tr[data-k="1"] input[data-m="m"]', '9-16'); pg.press('#pprod tr[data-k="1"] input[data-m="m"]', 'Tab'); pg.wait_for_timeout(300)
    pg.evaluate("(()=>{const i=document.querySelector('#pprod tr[data-k=\"2\"] input[data-m=\"c\"]');i.value='#ff0000';i.dispatchEvent(new Event('change'))})()"); pg.wait_for_timeout(500)
    meta = pg.evaluate("JKReports.meta.get(M.sets[1].note,'set')"); need(meta and meta.get('r') == 'A' and meta.get('m') == '9-16', f'リハ記号・小節が .jk のコメントに入る {meta}')
    need(pg.evaluate("printModel(M).includes('# @jk set {')"), '.jk に「# @jk set」が書かれる')
    need(pg.evaluate("!!document.querySelector('#tltrack .tlb[data-pwc]')"), 'ページタブの色がタイムラインに出る')
    tot0 = pg.evaluate("R.data.sets.reduce((a,s)=>a+s.counts+s.hold,0)")
    pg.evaluate("stopPlay(); drawAt(R.data.sets[2].start + 3)"); pg.evaluate("jkPw.openCountEditor()"); pg.wait_for_timeout(300)
    pg.fill('#pw-cn', '4'); click('#pw-ins'); pg.wait_for_timeout(800)
    tot1 = pg.evaluate("R.data.sets.reduce((a,s)=>a+s.counts+s.hold,0)"); need(abs(tot1 - tot0 - 4) < 1e-6, f'カウント編集: 4カウント挿入 {tot0} → {tot1}')
    pg.evaluate("undo()"); pg.wait_for_timeout(600); tot2 = pg.evaluate("R.data.sets.reduce((a,s)=>a+s.counts+s.hold,0)"); need(abs(tot2 - tot0) < 1e-6, 'カウント編集を元に戻せる')
    if mobile: need(pg.evaluate(SMALL) == [], '制作表: ' + str(pg.evaluate(SMALL)))
    # ---------- レポート・PDF・QR（QR に全体が入る小さめのショー gym.jk で）----------
    pg.evaluate("(async()=>{if(window.jkMod)await jkMod.use('examples');loadLocal(JK_EXAMPLES.find(e=>e.file==='gym.jk').src,'gym.jk',null)})()"); pg.wait_for_timeout(1500)
    pg.evaluate("jkPw.openReports()"); pg.wait_for_timeout(500); shot('reports_dialog')
    if mobile: need(pg.evaluate(SMALL) == [], 'レポートのダイアログ: ' + str(pg.evaluate(SMALL)))
    click('#pw-r-prev'); pg.wait_for_timeout(1500); shot('reports_preview')
    need(pg.evaluate("document.querySelectorAll('.pwview .rpg').length") >= 5, 'プレビューにページが並ぶ')
    if mobile: need(not pg.evaluate("document.scrollingElement.scrollWidth>innerWidth"), 'プレビューで横にはみ出さない')
    pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
    if not mobile:
        sets = {
            'director': {'director': True}, 'perf_a5': {'perf': True, 'size': 'a5', 'qr': True}, 'perf_a4': {'perf': True, 'size': 'a4', 'qr': True, 'who': 'sel'},
            'booklet': {'perf': True, 'size': 'booklet', 'qr': True}, 'cast_cover': {'cover': True, 'cast': True, 'qr': True}, 'charts': {'charts': True, 'sets': '2-3', 'every': 4}, 'prod': {'prod': True},
        }
        pg.evaluate("sel=new Set([3]); M.header=JKReports.meta.set(M.header,'show',{venue:'市民体育館',date:'2026-12-01',by:'テスト高校',memo:'メモです'}); M.header=JKReports.meta.set(M.header,'cast',{[R.data.performers[0].id]:'山田 太郎',[R.data.performers[3].id]:'佐藤 花子'}); edited(false)"); pg.wait_for_timeout(800)
        for name, o in sets.items():
            base = {'cover': False, 'cast': False, 'director': False, 'perf': False, 'charts': False, 'prod': False, 'size': 'a5', 'who': 'all', 'qr': False, 'every': 0, 'sets': ''}; base.update(o)
            html = pg.evaluate("async (o)=>{const b=await jkPw.buildReports(o);jkPw.ensurePrintCss();document.getElementById('print').innerHTML=b.html;return b.html.length}", base)
            pg.emulate_media(media='print'); pdf = f'{OUT}_{name}.pdf'; pg.pdf(path=pdf, prefer_css_page_size=True, print_background=True); pg.emulate_media(media='screen')
            pg.evaluate("document.getElementById('print').innerHTML=''")
            n = int(subprocess.check_output(['python3', '-I', '-c', 'import sys,pypdf;print(len(pypdf.PdfReader(sys.argv[1]).pages))', pdf]).decode())
            need(n >= 1 and html > 1000, f'PDF {name}: {n} ページ')
            subprocess.run(['pdftoppm', '-r', '70', '-png', pdf, f'{OUT}_{name}'], check=True)
        # QR を読み取る（個人シートの PDF を高解像度に）
        subprocess.run(['pdftoppm', '-r', '220', '-f', '1', '-l', '1', '-png', f'{OUT}_perf_a5.pdf', f'{OUT}_qrcheck'], check=True)
        import glob; png = sorted(glob.glob(f'{OUT}_qrcheck*.png'))[0]
        code = subprocess.run(['python3', '-I', '-c', "import cv2,sys;im=cv2.imread(sys.argv[1]);v,_,_=cv2.QRCodeDetector().detectAndDecode(im);sys.stdout.write(v)", png], capture_output=True, text=True).stdout
        need(code.startswith('http') and 'performer=' in code, f'PDF の QR を読み取れた: {code[:70]}')
        # 共有リンクを開くと、読み取り専用の個人シートが出る
        pid = code.split('performer=')[1].split('#')[0].split('&')[0]
        pg2 = c.new_page(); pg2.on('pageerror', lambda e: errs.append('pageerror(view): ' + str(e)))
        local = URL.split('#')[0].split('?')[0]
        pg2.goto(local + '?performer=' + pid + ('#' + code.split('#', 1)[1] if '#' in code else '')); pg2.wait_for_selector('#pw-viewer[open] .rpg', timeout=30000); pg2.wait_for_timeout(500)
        txt = pg2.inner_text('#pwv-body'); need(pid in txt and 'セット' in txt, f'共有リンクで {pid} の個人シートが開く'); pg2.screenshot(path=f'{OUT}_{tag}_viewer.png'); pg2.close()
    need(not errs, f'{dev}: エラーなし {errs[:3]}')
    b.close()

with sync_playwright() as p:
    for dev in ['desktop', 'iPhone 13']:
        run(p, dev)
print('\n失敗:', len(fails)); [print(' -', f) for f in fails]
sys.exit(1 if fails else 0)
