"""e2e 共通: ブラウザ版は、機能の部品を「画面が出たあと・ひまなとき」に読み込む（tools/jkmod.js）。
settle(page) は、それが全部そろうまで待つ（部品を埋め込んだ版・Rust 版では何もしない）。"""
def settle(pg, timeout=60000):
    pg.wait_for_function("typeof R!=='undefined'", timeout=timeout)
    pg.evaluate("window.jkMod ? jkMod.settled().then(()=>true) : true")
