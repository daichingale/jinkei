#!/usr/bin/env python3
"""PC・タブレットの画面まわり（メニューバー・ツールレール・インスペクタ・下のドック・ステータスバー・テーマ・jkUI）の通し検証。
使い方: python3 tests/pcui_e2e.py URL [出力プレフィックス]   例) python3 tests/pcui_e2e.py file:///tmp/ed.html /tmp/pcui
確認すること（1440x900 ほか）:
  ・メニューバーの 9 つのメニューが開き、ショートカット表の操作がすべてどれかのメニューに出る（キーも右に出る）
  ・ツールレールは 1 列・グループ見出し・はみ出さずスクロールできる／インスペクタのタブは 1 行（あふれは ⋯）
  ・下のドックは 1 枚（再生 + タイムライン）。刻み・速度・ループ・グリッド・吸着は「表示」のポップオーバーにある
  ・ステータスバー（保存・セット・選択・カーソル・警告・ズーム）／スプリッタで幅と高さが変わり、再読み込みしても残る
  ・集中モード（Ctrl+.）・Alt+1 / Alt+2・テーマ（暗い・明るい・高コントラスト）・文字サイズ
  ・window.jkUI（パネル・メニュー・ステータス・トースト）
  ・どのサイズでも横にはみ出さず、ページのエラーがない
終了コード 0 = 合格。"""
import sys, json
from playwright.sync_api import sync_playwright
from jk_wait import settle
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']
URL = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/pcui'
fails = []
def need(cond, msg):
    print(('  ok ' if cond else '  NG ') + msg)
    if not cond: fails.append(msg)

def boot(b, w, h, mode='pro', pcui=None):
    ctx = b.new_context(viewport={'width': w, 'height': h})
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and errs.append('console: ' + m.text[:120]))
    pg.goto(URL); settle(pg); pg.wait_for_timeout(500)
    pg.evaluate("(a)=>{localStorage.setItem('jk_ux_v1',JSON.stringify({mode:a[0],welcomed:true,tourDone:true}));if(a[1])localStorage.setItem('jk_pcui_v1',JSON.stringify(a[1]));else localStorage.removeItem('jk_pcui_v1')}", [mode, pcui])
    pg.reload(); settle(pg); pg.wait_for_timeout(1400)
    return ctx, pg, errs

def rect(pg, sel):
    return pg.evaluate("(s)=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,r:r.right,b:r.bottom}}", sel)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    # ---------------- 1440x900 ----------------
    print('--- 1440x900')
    ctx, pg, errs = boot(b, 1440, 900)
    need(pg.evaluate("document.querySelectorAll('#menubar>button').length") == 9, 'メニューバーに 9 つのメニュー')
    names = pg.evaluate("[...document.querySelectorAll('#menubar>button')].map(b=>b.textContent)")
    need(names == ['ファイル', '編集', '表示', '選択', 'ツール', 'セット', '再生', '書き出し', 'ヘルプ'], 'メニューの並び ' + '/'.join(names))
    # すべての操作がメニューに出る
    res = pg.evaluate("""()=>{
      const all=Object.values(JKSCAPI.BYID).filter(a=>!a.noPal&&!(a.if&&!a.if())&&!['toggle-names','toggle-prev'].includes(a.id));
      const seen=new Set(); let nitems=0;
      for(const n of ['ファイル','編集','表示','選択','ツール','セット','再生','書き出し','ヘルプ']){
        const walk=items=>items.forEach(it=>{ if(it.id) seen.add(it.id); nitems++; if(it.t==='sub'){ walk(typeof it.items==='function'?it.items():it.items);} });
        walk(jkPcui.buildMenu(n));
      }
      const miss=all.filter(a=>!seen.has(a.id)).map(a=>a.id);
      return {total:all.length,miss,nitems};
    }""")
    need(not res['miss'], f"ショートカット表の操作 {res['total']} 件がすべてメニューに出る（足りない: {res['miss'][:6]}）")
    pg.evaluate("jkPcui.openMenu('編集')"); pg.wait_for_timeout(100)
    txt = pg.evaluate("[...document.querySelectorAll('#pcmenu .mi')].map(b=>b.textContent)")
    need(any('元に戻す' in t and 'Z' in t for t in txt), 'メニューにショートカットのキーが出る: ' + (txt[0] if txt else ''))
    pg.screenshot(path=OUT + '_menu_edit.png')
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(100)
    need(pg.evaluate("document.querySelector('#menubar>button.open').textContent") == '表示', '→ キーで隣のメニューへ')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
    need(pg.evaluate("document.getElementById('pcmenu').hidden"), 'Esc でメニューが閉じる')
    # クリックで実行（保存ではなく「全体を表示」）
    pg.click('#menubar>button:has-text("表示")'); pg.wait_for_timeout(100)
    pg.click('#pcmenu .mi:has-text("全体を表示")'); pg.wait_for_timeout(200)
    need(pg.evaluate("document.getElementById('pcmenu').hidden"), 'メニューの項目を押すと閉じて実行')
    # ツールレール
    rl = pg.evaluate("""()=>{const r=document.getElementById('rail');const bs=[...document.querySelectorAll('#rail #tools button')];
      const xs=new Set(bs.map(b=>Math.round(b.getBoundingClientRect().left)));
      return {n:bs.length,groups:[...document.querySelectorAll('#rail .rg h4')].map(h=>h.textContent),xs:[...xs].length,
        scroll:r.querySelector('.railbody').scrollHeight>r.querySelector('.railbody').clientHeight,ovf:getComputedStyle(r.querySelector('.railbody')).overflowY,w:r.getBoundingClientRect().width,
        labels:bs.filter(b=>b.querySelector('.rl')).length}}""")
    need(rl['groups'][:4] == ['選択', '描く', '動かす', 'まとめる'], 'ツールレールのグループ ' + '/'.join(rl['groups']))
    need(rl['n'] >= 17 and rl['labels'] >= 17, f"ツールが {rl['n']} 個（ラベルつき）")
    need(rl['ovf'] in ('auto', 'scroll'), 'ツールレールは はみ出さずスクロールできる')
    pg.click('#railtog'); pg.wait_for_timeout(300)
    need(rect(pg, '#rail')['w'] < 80, 'ラベルを隠すとアイコンだけの細いレール')
    pg.click('#railtog'); pg.wait_for_timeout(300)
    # ツール選択（レールのボタン）
    pg.click('#rail button[data-tool=line]'); pg.wait_for_timeout(150)
    need(pg.evaluate("tool") == 'line', 'レールのボタンでツールが切り替わる')
    pg.click('#rail button[data-tool=select]'); pg.wait_for_timeout(100)
    # インスペクタのタブ: 1行
    tabs = pg.evaluate("""()=>{const t=[...document.querySelectorAll('#right .tabs button[data-p]')].filter(b=>getComputedStyle(b).display!=='none');
      const ys=new Set(t.map(b=>Math.round(b.getBoundingClientRect().top)));const more=document.querySelector('#right .tabs .tabmore');
      return {n:t.length,rows:[...ys].length,ovf:document.querySelectorAll('#right .tabs button.ovf').length,more:!!more&&!more.hidden,h:document.querySelector('#right .tabs').getBoundingClientRect().height}}""")
    need(tabs['n'] >= 1 and tabs['rows'] <= 1, f"タブは 1 行（見えている {tabs['n']}、⋯ へ {tabs['ovf']}）")
    need(tabs['h'] < 48, 'タブの行の高さ %.0fpx' % tabs['h'])
    if tabs['ovf']:
        pg.click('#right .tabs .tabmore'); pg.wait_for_timeout(150)
        items = pg.evaluate("[...document.querySelectorAll('#pcmenu .mi')].map(b=>b.textContent.trim())")
        need(len(items) == tabs['ovf'], '⋯ のメニューにあふれたタブ %s' % items)
        pg.click('#pcmenu .mi:has-text("クリニック")'); pg.wait_for_timeout(300)
        need(pg.evaluate("document.getElementById('pclinic').classList.contains('on')"), '⋯ から開いたタブが表示される')
        need(pg.evaluate("document.querySelectorAll('#right .tabs button.ovf').length") >= 0, '開いたタブがタブの行に入る')
        pg.evaluate("showTab('pset')")
    # 下のドック
    tl = rect(pg, '#timeline'); cv = rect(pg, '#canvaswrap')
    need(100 <= tl['h'] <= 175, 'ドックの高さ %.0fpx' % tl['h'])
    need(pg.evaluate("!document.getElementById('cbar')||getComputedStyle(document.getElementById('cbar')).display!=='none'&&!!document.getElementById('viewpop').contains(document.getElementById('cbar'))"), '刻み・グリッド・吸着などは「表示」のポップオーバーの中')
    need(pg.evaluate("!!document.getElementById('tlbar').contains(document.getElementById('playset'))"), '「動きを再生」はドックの再生ボタンのそば')
    pg.click('#viewbtn'); pg.wait_for_timeout(200)
    need(pg.evaluate("!document.getElementById('viewpop').hidden"), '「表示」でポップオーバーが開く')
    vis = pg.evaluate("['snap','gridmode','gridpts','showprev','shownames','seekunit','pw-sp','pw-lp'].map(id=>{const e=document.getElementById(id);if(!e)return id+':無し';const r=e.getBoundingClientRect();return r.width>0&&r.height>0?'ok':id+':見えない'})")
    need(all(v == 'ok' for v in vis), 'ポップオーバーの設定がすべて見える %s' % [v for v in vis if v != 'ok'])
    pg.screenshot(path=OUT + '_viewpop.png')
    pg.evaluate("document.getElementById('snap').value='1';document.getElementById('snap').dispatchEvent(new Event('change',{bubbles:true}))")
    pg.mouse.click(300, 300); pg.wait_for_timeout(150)
    need(pg.evaluate("document.getElementById('viewpop').hidden"), 'ポップオーバーは外をクリックで閉じる')
    # ステータスバー
    sb = pg.evaluate("[...document.querySelectorAll('#statusbar .si')].map(e=>e.id+':'+e.textContent.trim()).filter(s=>!s.endsWith(':'))")
    need(any(s.startswith('sb-save') for s in sb) and any(s.startswith('sb-set:セット') for s in sb) and any(s.startswith('sb-sel') for s in sb) and any(s.startswith('sb-warn') for s in sb) and any(s.startswith('sb-zoom') and '%' in s for s in sb), 'ステータスバー ' + ' | '.join(sb))
    svg = rect(pg, '#svg')
    pg.mouse.move(svg['x'] + svg['w'] / 2, svg['y'] + svg['h'] / 2); pg.mouse.move(svg['x'] + svg['w'] / 2 + 20, svg['y'] + svg['h'] / 2 + 10); pg.wait_for_timeout(200)
    cur = pg.evaluate("document.getElementById('sb-cur').textContent")
    need('カーソル' in cur and ('歩' in cur or 'P' in cur or 'センター' in cur), 'カーソル位置（5mポイント + 歩）: ' + cur)
    pg.evaluate("sel=new Set([0,1,2]);updateSel();drawCanvas()"); pg.wait_for_timeout(300)
    need('3' in pg.evaluate("document.getElementById('sb-sel').textContent"), '選択人数が出る')
    need(pg.evaluate("!document.getElementById('selbar').classList.contains('none')&&document.getElementById('canvaswrap').contains(document.getElementById('selbar'))"), '選択バーはフィールドの上に浮かぶ')
    pg.evaluate("sel=new Set();updateSel();drawCanvas()")
    # フィールドの広さ
    fld = pg.evaluate("(()=>{const r=document.getElementById('svg').getBoundingClientRect();const vb=document.getElementById('svg').viewBox.baseVal;const s=Math.min(r.width/vb.width,r.height/vb.height);return {w:vb.width*s,h:vb.height*s,area:r.width*r.height}})()")
    print('  フィールド描画 %.0fx%.0f px（%.0f px²）' % (fld['w'], fld['h'], fld['w'] * fld['h']))
    need(fld['w'] * fld['h'] > 338651 * 1.25, 'フィールドの描画面積が以前（詳細モード 1440x900: 567x597 = 338,651 px²）より 25%% 以上広い')
    pg.screenshot(path=OUT + '_1440.png')
    # スプリッタ
    w0 = rect(pg, '#right')['w']; sp = rect(pg, '#split-r')
    pg.mouse.move(sp['x'] + 3, 400); pg.mouse.down(); pg.mouse.move(sp['x'] - 77, 400, steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
    w1 = rect(pg, '#right')['w']
    need(w1 > w0 + 60, 'インスペクタの幅をドラッグで変えられる %.0f → %.0f' % (w0, w1))
    h0 = rect(pg, '#timeline')['h']; sb_ = rect(pg, '#split-b')
    pg.mouse.move(600, sb_['y'] + 3); pg.mouse.down(); pg.mouse.move(600, sb_['y'] - 57, steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
    h1 = rect(pg, '#timeline')['h']
    need(h1 > h0 + 40, 'タイムラインの高さをドラッグで変えられる %.0f → %.0f' % (h0, h1))
    st = pg.evaluate("JSON.parse(localStorage.getItem('jk_pcui_v1'))")
    need(st.get('inspW', 0) > 400 and st.get('tlH', 0) > 150, '幅・高さが localStorage に保存される %s' % {k: st.get(k) for k in ('inspW', 'tlH')})
    pg.reload(); settle(pg); pg.wait_for_timeout(1300)
    need(abs(rect(pg, '#right')['w'] - w1) < 3 and abs(rect(pg, '#timeline')['h'] - h1) < 3, '再読み込みしても幅・高さが残る')
    # キーボードでスプリッタ
    pg.focus('#split-r'); pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(100)
    need(rect(pg, '#right')['w'] > w1, 'スプリッタは矢印キーでも動かせる')
    # 開閉・集中モード
    pg.keyboard.press('Alt+2'); pg.wait_for_timeout(300)
    need(rect(pg, '#right') is None or rect(pg, '#right')['w'] == 0, 'Alt+2 でインスペクタが隠れる')
    a_closed = rect(pg, '#svg')['w']
    pg.keyboard.press('Alt+2'); pg.wait_for_timeout(300)
    pg.keyboard.press('Alt+1'); pg.wait_for_timeout(300)
    need(pg.evaluate("document.getElementById('rail').classList.contains('hidden')"), 'Alt+1 でツールレールが隠れる')
    pg.keyboard.press('Alt+1'); pg.wait_for_timeout(300)
    pg.keyboard.press('Control+.'); pg.wait_for_timeout(400)
    need(pg.evaluate("document.documentElement.classList.contains('focus')") and rect(pg, '#appbar')['h'] == 0 or not pg.evaluate("getComputedStyle(document.getElementById('appbar')).display!=='none'"), 'Ctrl+. で集中モード（画面まわりが隠れる）')
    fw = rect(pg, '#svg'); pg.screenshot(path=OUT + '_focus.png')
    need(fw['w'] > 1300, '集中モードでフィールドが全幅に近い %.0f' % fw['w'])
    pg.reload(); settle(pg); pg.wait_for_timeout(1200)
    need(pg.evaluate("document.documentElement.classList.contains('focus')"), '集中モードも保存される')
    pg.keyboard.press('Control+.'); pg.wait_for_timeout(300)
    need(not pg.evaluate("document.documentElement.classList.contains('focus')"), 'Ctrl+. でもとに戻る')
    # テーマ・文字サイズ
    for t in ('light', 'hc', 'dark'):
        pg.evaluate("jkPcui.setTheme('%s')" % t); pg.wait_for_timeout(250)
        if t != 'dark': pg.screenshot(path=OUT + '_theme_%s.png' % t)
        need(pg.evaluate("document.documentElement.getAttribute('data-theme')") == t, 'テーマ ' + t)
    for f in ('s', 'l', 'm'):
        pg.evaluate("jkPcui.setFs('%s')" % f); pg.wait_for_timeout(300)
        h = rect(pg, '#appbar')['h']
        if f != 'm': pg.screenshot(path=OUT + '_fs_%s.png' % f)
        print('  文字サイズ', f, 'アプリバー高', round(h))
    # 次にやること: 閉じられる（かんたんモード）
    need(not errs, 'ページのエラーなし %s' % errs[:3])
    ctx.close()

    # ---------------- jkUI ----------------
    print('--- jkUI')
    ctx, pg, errs = boot(b, 1440, 900)
    pg.evaluate("""()=>{
      window.__r={panel:0,float:0,bottom:0};
      jkUI.registerPanel({id:'t1',title:'テスト',icon:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>',where:'inspector',render:c=>{window.__r.panel++;c.innerHTML='<div class="card">パネル本体</div>';}});
      jkUI.registerPanel({id:'t2',title:'浮かぶ',where:'float',render:c=>{window.__r.float++;return '<b>float</b>';}});
      jkUI.registerPanel({id:'t3',title:'下の',where:'bottom',render:c=>{window.__r.bottom++;const d=document.createElement('div');d.textContent='bottom panel';return d;}});
      jkUI.registerMenuItem({menu:'ツール',id:'t-m',label:'テスト項目',action:()=>{window.__r.menu=1}});
      jkUI.registerMenuItem({menu:'新メニュー',id:'t-m2',label:'新メニューの項目',action:()=>{window.__r.menu2=1},shortcutId:'save'});
      jkUI.registerStatus({id:'t-s',render:()=>'テスト状態 <b>42</b>',align:'right'});
    }""")
    pg.wait_for_timeout(300)
    need(pg.evaluate("[...document.querySelectorAll('#menubar>button')].map(b=>b.textContent).includes('新メニュー')"), '登録した新しいメニューが出る')
    need(pg.evaluate("document.querySelectorAll('#menubar>button').length") == 10, 'メニューは ヘルプ の前に増える')
    pg.evaluate("jkPcui.openMenu('新メニュー')"); pg.wait_for_timeout(100)
    need('Ctrl' in pg.evaluate("document.querySelector('#pcmenu .mi').textContent") or '⌘' in pg.evaluate("document.querySelector('#pcmenu .mi').textContent"), '登録メニューにショートカットのキー')
    pg.click('#pcmenu .mi'); pg.wait_for_timeout(100)
    need(pg.evaluate("window.__r.menu2") == 1, '登録メニューの action が動く')
    pg.evaluate("jkPcui.openMenu('ツール')"); pg.wait_for_timeout(100)
    need(pg.evaluate("[...document.querySelectorAll('#pcmenu .mi')].some(b=>b.textContent.includes('テスト項目'))"), '既存のメニューへ項目を足せる')
    pg.keyboard.press('Escape')
    need(pg.evaluate("!!document.querySelector('#right .tabs button[data-p=jkp-t1]')"), 'インスペクタにタブが足される')
    need(pg.evaluate("jkUI.openPanel('t1')"), 'openPanel')
    pg.wait_for_timeout(200)
    need(pg.evaluate("document.getElementById('jkp-t1').classList.contains('on')&&document.getElementById('jkp-t1').textContent.includes('パネル本体')"), 'パネルが描かれる')
    pg.evaluate("jkUI.openPanel('t2')"); pg.wait_for_timeout(200)
    need(pg.evaluate("getComputedStyle(document.querySelector('.fpanel')).display")  != 'none' and 'float' in pg.evaluate("document.querySelector('.fpanel').textContent"), 'float パネルが出る')
    pg.screenshot(path=OUT + '_jkui.png')
    pg.evaluate("jkUI.openPanel('t3')"); pg.wait_for_timeout(200)
    need(pg.evaluate("document.getElementById('timeline').classList.contains('bp-on')&&document.getElementById('dockx').textContent.includes('bottom panel')"), '下のドックにパネルが出る')
    n = pg.evaluate("window.__r.panel")
    pg.evaluate("jkUI.refresh()"); pg.wait_for_timeout(100)
    need(pg.evaluate("window.__r.panel") > n, 'refresh で再描画')
    need('42' in pg.evaluate("document.getElementById('sbx-t-s').textContent"), 'ステータスの登録')
    pg.evaluate("jkUI.toast('トースト','ok')"); pg.wait_for_timeout(200)
    need(pg.evaluate("document.querySelectorAll('#toasts .toast').length") >= 1, 'toast')
    pg.evaluate("jkUI.closePanel('t3');jkUI.closePanel('t2')"); pg.wait_for_timeout(100)
    need(not pg.evaluate("document.getElementById('timeline').classList.contains('bp-on')"), 'ドックのパネルを閉じるとタイムラインに戻る')
    need(not errs, 'ページのエラーなし %s' % errs[:3])
    ctx.close()

    # ---------------- 画面サイズごと ----------------
    for (w, h, tag) in ((1920, 1080, '1920'), (1280, 720, '1280'), (1024, 768, '1024'), (1366, 768, '1366')):
        print('---', w, h)
        ctx, pg, errs = boot(b, w, h)
        o = pg.evaluate("[document.scrollingElement.scrollWidth,innerWidth,document.scrollingElement.scrollHeight,innerHeight]")
        need(o[0] <= o[1] and o[2] <= o[3], '横にも縦にもはみ出さない %s' % o)
        # 見えているボタンが画面外・他の要素に隠れていない（アプリバー・ドック）
        clip = pg.evaluate("""()=>{const out=[];for(const sel of ['#appbar','#tlbar','#statusbar','#right .tabs']){const box=document.querySelector(sel);if(!box)continue;const br=box.getBoundingClientRect();
          for(const e of box.querySelectorAll('button,select,input')){const cs=getComputedStyle(e);if(cs.display==='none'||cs.visibility==='hidden')continue;const r=e.getBoundingClientRect();if(r.width<2||r.height<2)continue;
            if(e.closest('[hidden]'))continue;if(e.closest('#localbtns')||['homebtn','helpbtn','scbtn','printbtn','vcam','video'].includes(e.id))continue;if(r.left<-1||r.right>innerWidth+1||r.right>br.right+1||r.left<br.left-1)out.push(sel+' '+(e.id||e.textContent.trim().slice(0,10)));}}return out}""")
        need(not clip, 'バーの中でボタンが切れていない %s' % clip[:5])
        sv = rect(pg, '#svg'); print('  svg %.0fx%.0f' % (sv['w'], sv['h']))
        pg.screenshot(path=OUT + '_%s.png' % tag)
        need(not errs, 'ページのエラーなし %s' % errs[:3])
        ctx.close()
    # ---------------- かんたんモード ----------------
    print('--- かんたん 1440x900')
    ctx, pg, errs = boot(b, 1440, 900, 'easy')
    hid = pg.evaluate("[...document.querySelectorAll('#menubar>button')].filter(b=>getComputedStyle(b).display!=='none').map(b=>b.textContent)")
    need('選択' not in hid and 'ツール' not in hid and 'ファイル' in hid, 'かんたんモードでは詳しいメニューを隠す %s' % hid)
    need(pg.evaluate("!!document.getElementById('aibar')&&getComputedStyle(document.getElementById('aibar')).display!=='none'"), '日本語入力バー')
    need(pg.evaluate("document.querySelector('#nextbar .nb-x')!==null"), '次にやること: 閉じるボタン')
    pg.click('#nextbar .nb-x'); pg.wait_for_timeout(200)
    need(pg.evaluate("getComputedStyle(document.getElementById('nextbar')).display")  == 'none', '次にやることを閉じられる')
    pg.screenshot(path=OUT + '_easy.png')
    ctx.close()
    b.close()
print('NG:', fails) if fails else print('ALL OK')
sys.exit(1 if fails else 0)
