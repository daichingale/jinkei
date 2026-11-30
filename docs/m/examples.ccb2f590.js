window.JK_EXAMPLES=[{file:"battery.jk",src:`# バッテリー（打楽器隊）フィーチャー — テナーの回し・スポック・ダブルストップ、バスのスプリット、スネアのリムショットとミュート
# 楽器ごとの五線: スネア = 1線 / テナー = 5線（間に ドラム1〜4、上の加線に スポック）/ バス = 5線（線に ドラム1〜5）
# 手順は大文字 = アクセント。p mf f ff は強弱、cresc / dim は次の強弱記号まで変化
show "バッテリー フィーチャー" {
  field gym
  look illust
  tempo 132

  section sn "スネア"     5 instrument snare       color "#ff9f43"
  section tn "テナー"     3 instrument tenors      color "#48dbfb"
  section bd "バスドラム" 5 instrument bass_drum   color "#ee5253"
  section cy "シンバル"   4 instrument cymbals_mid color "#ffd23f"

  # 1: スタンバイ。前にスネア、その奥にテナー、一番奥にバスとシンバル
  set 1 hold 8 {
    sn : line (-6, 0) -> (6, 0)
    tn : line (-3, 3) -> (3, 3)
    bd : line (-6, 6) -> (6, 6)
    cy : line (-4.5, 9) -> (4.5, 9)
  }

  # 2: スネアは弧、バスは横へ広がる
  set 2 counts 12 {
    sn : arc (0, 7) radius 7 from 210 to 330
    tn : line (-3, 3) -> (3, 3)
    bd : line (-8, 7) -> (8, 7)
    cy : block (0, 10) cols 4 spacing 2
  }

  # 3: スネアはV字、テナーは弧
  set 3 counts 12 {
    sn : poly (-9, -2) -> (1, 3) -> (8, -2)
    tn : arc (0, 4) radius 3 from 200 to 340
    bd : line (-8, 8) -> (8, 8)
    cy : line (-4.5, 11) -> (4.5, 11)
  }

  # 4: フィナーレ。全員が前へ（4カウント保持）
  set 4 counts 12 hold 4 {
    sn : line (-8, -6) -> (8, -6)
    tn : line (-3, -2) -> (3, -2)
    bd : line (-8, 2) -> (8, 2)
    cy : line (-4.5, 6) -> (4.5, 6)
  }

  # 12小節。スネア: リムショット(o)・ミュート(m)・フラム(f)・バズ(z)・スクレイプ(s)・スティッククリック(k)
  part "スネア" for sn {
    meter 4/4
    # 1-2: 8分の基本
    mf 8: R l r l R l r l | R l r l R l r l |
    # 3-4: 16分とアクセント、フラムとダブル
    16: ^R r l r R r l r ^L r l r R l r l |
    8: fR l fL r fR l dr l |
    # 5-6: p から f へ cresc
    p 16: cresc r l r l r l r l r l r l r l r l |
    f 16: R l r l R l r l R l r l R l r l |
    # 7: リムショットとミュート（スカンク）
    ff 8: oR - ml - oR - ml oL |
    # 8: ミュートのグルーヴ
    mf 16: mr - ml - oR - mr ml mr - ml - oL - mr ol |
    # 9: 3連符
    8: 3[ R l r ] 3[ L r l ] 3[ R l r ] 3[ L r l ] |
    # 10: スクレイプとスティッククリック
    4: sR ~ 8: kb kb 4: ^R |
    # 11: バズロール
    4: zR ~ zL ~ |
    # 12: 決め
    ff 16: ^B - - - ^B - - - 8: ^B - 4: ^B |
  }

  # 12小節。テナー: 1 = いちばん高い … 4 = いちばん低い、5・6 = スポック。R[13] = 同時に、B[12] = 右が1・左が2
  part "テナー" for tn {
    meter 4/4
    # 1-2: 1→4 の上がりと下がり
    mf 16: r1 l2 r3 l4 r1 l2 r3 l4 r1 l2 r3 l4 r1 l2 r3 l4 |
    16: l4 r3 l2 r1 l4 r3 l2 r1 l4 r3 l2 r1 l4 r3 l2 r1 |
    # 3: 同時打ちとスポック
    16: R[13] - l2 - R[24] - l1 - ^R[12] - r5 l6 B[12] - - - |
    # 4: ダブルストップ
    f 8: B[12] B[34] B[13] B[24] ^B[14] r5 l6 ^B[23] |
    # 5-6: 回し（アラウンド）
    mf 16: r1 r2 r3 r4 l1 l2 l3 l4 r1 r2 r3 r4 l1 l2 l3 l4 |
    16: r1 l1 r2 l2 r3 l3 r4 l4 r4 l4 r3 l3 r2 l2 r1 l1 |
    # 7: ゴック（シェル）と和音
    8: gr4 gl3 gr2 gl1 ^R[13] ^L[24] ^B[14] - |
    # 8: バスとのユニゾン
    f 4: ^B[14] 8: r5 l6 4: ^B[23] 8: r5 l6 |
    # 9: 3連符
    mf 8: 3[ r1 l2 r3 ] 3[ l4 r3 l2 ] 3[ r1 l2 r3 ] 3[ l4 r5 l6 ] |
    # 10: cresc で盛り上げる
    p 16: r1 l1 r2 l2 r2 l2 r3 l3 cresc r3 l3 r4 l4 r4 l4 r4 l4 |
    # 11-12: フィナーレ
    ff 16: >B[12] r5 l6 r5 >B[34] r5 l6 r5 >B[13] l6 r5 l6 >B[24] - r5 - |
    8: ^B[14] - 4: ^B[23] 2: ^R[1234] |
  }

  # 12小節。バス: 1 = 最小（高い）… 5 = 最大（低い）。番号なし = 全員で同時
  part "バス" for bd {
    meter 4/4
    # 1-2: スプリットの上がり下がり
    mf 8: r1 l2 r3 l4 r5 l4 r3 l2 |
    16: r1 l2 r3 l4 r5 l4 r3 l2 r1 l2 r3 l4 r5 - - - |
    # 3-4: ユニゾン
    4: ^B - ^B - |
    8: B - B - ^B B - B |
    # 5: リムクリック（g）
    8: gr1 gl2 gr3 gl4 gr5 gl4 gr3 gl2 |
    # 6: 上がり下がりを16分で
    16: r5 l5 r4 l4 r3 l3 r2 l2 r1 l1 r2 l2 r3 l3 r4 l4 |
    # 7-8: 1つおきに、そして同時打ち
    mf 8: r1 - l2 - r3 - l4 - |
    f 8: B[15] - B[24] - ^B[13] B[35] ^R[135] - |
    # 9: 3連符
    8: 3[ r1 l2 r3 ] 3[ l4 r5 l4 ] 3[ r3 l2 r1 ] 3[ l2 r3 l4 ] |
    # 10-12: cresc → ff → 決め
    p 8: r5 l4 r3 l2 cresc r1 l2 r3 l4 |
    ff 8: ^B ^B ^B - ^B ^B - ^B |
    4: ^B - 2: ^B |
  }

  # 12小節。シンバル: 1 = クラッシュ 2 = ハイハット閉 3 = ハイハット開 4 = チョーク
  part "シンバル" for cy {
    meter 4/4
    mf 4: ^B1 - - - |
    4: - - - - |
    4: ^B1 - B1 - |
    8: b2 b2 b2 b2 b2 b2 b2 b3 |
    8: b2 b2 b2 b3 4: B4 - |
    8: b2 b2 b2 b2 b2 b2 b2 b2 |
    f 4: ^B1 - - - |
    4: B1 - B1 - |
    4: - - - - |
    mf 8: b2 b2 b2 b2 b2 b2 b2 b2 |
    ff 4: ^B1 B4 ^B1 B4 |
    4: ^B1 ~ ~ ~ |
  }
}
`},{file:"carry.jk",src:`show "楽器の構え" {
  field stage
  tempo 120

  section tp "トランペット"    1 instrument trumpet
  section tb "トロンボーン"    1 instrument trombone
  section sx "アルトサックス"  1 instrument alto_sax
  section cl "クラリネット"    1 instrument clarinet
  section fl "フルート"        1 instrument flute
  section eu "ユーフォニアム"  1 instrument euphonium
  section mt "マーチングチューバ" 1 instrument marching_tuba
  section sz "スーザフォン"    1 instrument sousaphone
  section sn "スネア"          1 instrument snare
  section bd "バスドラム"      1 instrument bass_drum
  section cy "シンバル"        1 instrument cymbals_high
  section cg "カラーガード"    1 instrument flag

  set 1 hold 8 {
    tp : at (-6.25, 2.5)
    tb : at (-3.75, 2.5)
    sx : at (-1.25, 2.5)
    cl : at (1.25, 2.5)
    fl : at (3.75, 2.5)
    eu : at (6.25, 2.5)
    mt : at (-5, 6.5)
    sz : at (-2.5, 6.5)
    sn : at (0, 6.5)
    bd : at (2.5, 6.5)
    cy : at (5, 6.5)
    cg : at (7.4, 6.5)
    all : carry play
  }
  set 2 counts 2 hold 8 {
    all : same carry right
  }
  set 3 counts 2 hold 8 {
    all : same carry left
  }
  set 4 counts 2 hold 8 {
    all : same carry front
  }
  set 5 counts 2 hold 8 {
    all : same carry diag
  }
}
`},{file:"floor.jk",src:`# 陣形 サンプル: 屋内フロア（大きさは例。会場に合わせて変更してください）
show "フロアドリル" {
  field floor 24 x 18        # 横24m × 奥行18m、単位はメートル
  tempo 120
  clearance 0.6               # これより近づいたら衝突として警告
  maxstep 0.75                # 1カウント75cmを超えたら大股として警告

  section fl  "フルート"     6
  section cl  "クラリネット" 8
  section br  "金管"         10
  section pc  "打楽器"       4

  set A hold 4 {
    br      : line (-8, 10) -> (8, 10)
    fl + cl : arc (0, 9) radius 7 from 200 to 340
    pc      : line (-3, 14) -> (3, 14)
  }
  set B counts 16 {
    br      : circle (0, MID) radius 5 start 0
    fl + cl : curve (LEFT + 2, 2) -> (0, 3.5) -> (RIGHT - 2, 2)
    pc      : block (0, MID) cols 2 spacing 1.5
  }
  set C counts 8 {
    br      : same rotate 36
  }
  set D counts 16 hold 4 {
    br      : poly (-9, 13) -> (0, 6) -> (9, 13)
    fl + cl : line (-10, 2.5) -> (10, 2.5)
    pc      : line (-2.25, 14) -> (2.25, 14)
  }
}
`},{file:"gym.jk",src:`# 陣形 サンプル: 体育館（会場を書かなければ 30m×30m の演技フロア）
#   原点 = フロア中心（十字ラインの交点）、+x = 上手、+y = 奥（客席から遠ざかる）
#   使える名前: FRONT / BACK / KAMI / SHIMO（30mライン）、FRONT20 / BACK20 / KAMI20 / SHIMO20（20mライン）
show "体育館ドリル — 青の序曲" {
  tempo 120

  section tp  "トランペット" 8  color "#ffd23f"
  section hn  "ホルン"       4  color "#ff9f43"
  section tb  "トロンボーン" 6  color "#ee5253"
  section bs  "低音"         4  color "#c0392b"
  section ww  "木管"        10  color "#48dbfb"
  section pc  "打楽器"       5  color "#c8d6e5"

  # 1: スタンバイ。金管は2列のブロック、木管は前で弧、打楽器はその奥
  set 1 hold 8 {
    tp + hn + tb + bs : block (0, -2) cols 11 spacing 1.8 rows 2
    ww                : arc (0, -4) radius 9 from 200 to 340
    pc                : line (shimo(2), 1.5) -> (kami(2), 1.5)
  }

  # 2: 金管は打楽器を囲む円、木管は20mラインの前辺へ
  set 2 counts 16 {
    tp + hn + tb + bs : circle (0, 1) radius 6 start 60
    ww                : line (SHIMO20 + 1, FRONT20) -> (KAMI20 - 1, FRONT20)
    pc                : block (0, 1) cols 3 spacing 1.5
  }

  # 3: 円を1人分回す
  set 3 counts 8 {
    tp + hn + tb + bs : same rotate 360 / 22
  }

  # 4: 客席に向かうV字。木管は左右に割れて斜めのライン
  set 4 counts 16 {
    tp + hn + tb + bs : poly (shimo(9), 8) -> (0, -3) -> (kami(9), 8)
    ww                : poly (shimo(12), -6) -> (shimo(6), -11) -> (kami(6), -11) -> (kami(12), -6)
    pc                : line (shimo(3), 10) -> (kami(3), 10)
  }

  # 5: フィナーレ。全員で前向きの2本ライン（8カウント保持）
  set 5 counts 20 hold 8 {
    tp + hn + tb + bs : line (SHIMO20 - 1, -6) -> (KAMI20 + 1, -6)
    ww                : line (shimo(9), -9) -> (kami(9), -9)
    pc                : line (shimo(4), -2) -> (kami(4), -2)
  }
}
`},{file:"instruments.jk",src:`show "楽器チェック" {
  field stage
  section a "チューバ" 1
  section b "マーチングチューバ" 1
  section c "スーザフォン" 1
  section d "ユーフォニアム" 1
  section e "マーチングホルン" 1
  section f "バスクラリネット" 1
  section g "バリトンサックス" 1
  section h "ファゴット" 1
  section i "オーボエ" 1
  section bd "バスドラム" 5
  section j "テナードラム" 1
  section k "シンバル" 1 instrument cymbals_high
  section l "シンバル" 1 instrument cymbals_mid
  section m "グロッケン" 1
  section n "シロフォン" 1
  set 1 {
    a : at (-7,4)  b : at (-5,4)  c : at (-3,4)  d : at (-1,4)  e : at (1,4)  f : at (3,4)  g : at (5,4)  h : at (7,4)
    i : at (-7,1)  bd : line (-5,1) -> (3,1)  j : at (5,1)  k : at (7,1)  l : at (-8,6) m : at (0,6) n : at (8,6)
  }
}
`},{file:"opener.jk",src:`# 陣形 サンプル: 高校フィールドショーのオープナー（37人）
show "Opener — 夜明け" {
  field football hs
  tempo 144

  section tp    "トランペット"   8  color "#ffd23f"
  section mel   "メロフォン"     6  color "#ff9f43"
  section tb    "トロンボーン"   8  color "#ee5253"
  section perc  "バッテリー"     7  color "#c8d6e5"
  section cg    "カラーガード"   8  color "#a66cff"

  # 1: 開始位置。管は前ハッシュの後ろに横一列、打楽器はその後ろ、ガードは前で弧
  set 1 hold 8 {
    tp + mel + tb : line (s1(30), FH + 8) -> (s2(30), FH + 8)
    perc          : line (s1(40), FH + 20) -> (s2(40), FH + 20)
    cg            : arc (0, FH - 4) radius 12 from 200 to 340
  }

  # 2: 管は打楽器を包む「笑顔」の弧へ（誰がどこへ行くかは自動）。打楽器は中央に寄る
  set 2 counts 16 {
    tp + mel + tb : arc (0, BH) radius 30 from 200 to 340
    perc          : line (s1(45), FH + 20) -> (s2(45), FH + 20)
    cg            : line (s1(35), FH - 6) -> (s2(35), FH - 6)
  }

  # 3: 管は円、打楽器は円の中でブロック（管が来る前に8カウントで入る）、ガードは外側の弧
  set 3 counts 24 {
    tp + mel + tb : circle (0, MID) radius 16
    perc          : block (0, MID) cols 4 spacing 2.5 in 8
    cg            : arc (0, MID) radius 26 from 200 to 340
  }

  # 4: 円をそのまま1人分回す（同じ人が同じ順番のまま）
  set 4 counts 8 {
    tp + mel + tb : same rotate 360 / 22
  }

  # 5: 客席に向かうV字（ウェッジ）。ガードは少し前へ
  set 5 counts 24 {
    tp + mel + tb : poly (s1(30), BH - 2) -> (0, FH + 2) -> (s2(30), BH - 2)
    cg            : same shift (0, -6)
  }

  # 6: カンパニーフロントで締め（打楽器は管が通り過ぎてから8カウント遅れて出る）
  set 6 counts 32 hold 8 {
    tp + mel + tb : line (s1(35), FH) -> (s2(35), FH)
    perc          : line (s1(40), FH + 10) -> (s2(40), FH + 10) wait 8
    cg            : block (0, FH - 10) cols 8 spacing 3
  }
}
`},{file:"parade_contest.jk",src:`# # 吹奏楽連盟マーチングコンテストの規定課題を、パレード自動作成で作ったショー（体育館 30m×30m）
# # ①四角形ラインを反時計回りに一周（順次ピンホイール 8 拍）→ ②センターラインで180°ターン（カウンターマーチ）→ ③客席向きで32歩足踏み
# # 先頭はドラムメジャー（dm）。直進は縦横そろった直線、角は拍を決めて回る。外側の列は20mラインの外側を通る
show "マーチングコンテスト規定課題（36人）" {
  field gym
  tempo 120

  section fl "フルート" 6 color "#ff9ff3"
  section tp "トランペット" 8 color "#ffd23f"
  section cl "クラリネット" 8 color "#48dbfb"
  section tb "トロンボーン" 6 color "#ee5253"
  section sn "スネア" 4 instrument snare color "#ff9f43"
  section bd "バスドラム" 3 instrument bass_drum color "#c8d6e5"
  section dm "ドラムメジャー" 1 color "#e63946"

  set 整列 {
    fl1..fl3       : line (2.1875, -8.75) -> (2.1875, -11.25) assign keep step glide
    fl4..fl6       : line (0.9375, -8.75) -> (0.9375, -11.25) assign keep step glide
    tp1..tp3       : line (-0.3125, -8.75) -> (-0.3125, -11.25) assign keep step glide
    tp4..tp6       : line (-1.5625, -8.75) -> (-1.5625, -11.25) assign keep step glide
    tp7..tp8 + cl1 : line (-2.8125, -8.75) -> (-2.8125, -11.25) assign keep step glide
    cl2..cl4       : line (-4.0625, -8.75) -> (-4.0625, -11.25) assign keep step glide
    cl5..cl7       : line (-5.3125, -8.75) -> (-5.3125, -11.25) assign keep step glide
    cl8 + tb1..tb2 : line (-6.5625, -8.75) -> (-6.5625, -11.25) assign keep step glide
    tb3..tb5       : line (-7.8125, -8.75) -> (-7.8125, -11.25) assign keep step glide
    tb6 + sn1..sn2 : line (-9.0625, -8.75) -> (-9.0625, -11.25) assign keep step glide
    sn3..sn4 + bd1 : line (-10.3125, -8.75) -> (-10.3125, -11.25) assign keep step glide
    bd2..bd3       : line (-11.5625, -8.75) -> (-11.5625, -10) assign keep step glide
    dm             : at (4.6875, -10) step glide
  }

  set "①1" counts 4 {   # 直進
    all : same shift (2.5, 0) step glide
  }

  set sub counts 4 {
    fl + tp + cl + tb + sn + bd : same shift (2.5, 0) step glide
    dm                          : same rotate 45 about (7.1875, -7.1875) bend -45 step glide
  }

  set "①2" counts 2 {   # 先頭が①角1でピンホイール
    fl1..fl3 + dm                     : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    fl4..fl6 + tp + cl + tb + sn + bd : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + dm                : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    tp + cl + tb + sn + bd : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp1..tp3                : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    tp4..tp8 + cl + tb + sn + bd : same shift (1.25, 0) step glide
    dm                           : same shift (0, 1.25) step glide
  }

  set sub counts 2 {
    fl + tp1..tp6                : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    tp7..tp8 + cl + tb + sn + bd : same shift (1.25, 0) step glide
    dm                           : same shift (0, 1.25) step glide
  }

  set "①3" counts 2 {   # 直進
    fl1..fl3 + dm           : same shift (0, 1.25) step glide
    fl4..fl6 + tp + cl1     : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    cl2..cl8 + tb + sn + bd : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + dm                 : same shift (0, 1.25) step glide
    tp + cl1..cl4           : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    cl5..cl8 + tb + sn + bd : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp1..tp3 + dm  : same shift (0, 1.25) step glide
    tp4..tp8 + cl1..cl7 : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    cl8 + tb + sn + bd  : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp1..tp6 + dm       : same shift (0, 1.25) step glide
    tp7..tp8 + cl + tb1..tb2 : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    tb3..tb6 + sn + bd       : same shift (1.25, 0) step glide
  }

  set "①4" counts 2 {   # 直進
    fl + tp + cl1 + dm  : same shift (0, 1.25) step glide
    cl2..cl8 + tb1..tb5 : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    tb6 + sn + bd       : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl4 + dm  : same shift (0, 1.25) step glide
    cl5..cl8 + tb + sn1..sn2 : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    sn3..sn4 + bd            : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl7 + dm : same shift (0, 1.25) step glide
    cl8 + tb + sn + bd1     : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    bd2..bd3                : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb1..tb2 + dm : same shift (0, 1.25) step glide
    tb3..tb6 + sn + bd           : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
  }

  set "①5" counts 2 {   # 最後尾が①角1を回り終える、先頭が①角2でピンホイール
    fl + tp + cl + tb1..tb5 + dm : same shift (0, 1.25) step glide
    tb6 + sn + bd                : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb + sn1..sn2 + dm : same shift (0, 0.625) step glide
    sn3..sn4 + bd                     : same rotate 11.25 about (7.1875, -7.1875) bend -11.25 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb + sn1..sn2 : same shift (0, 0.625) step glide
    sn3..sn4 + bd                : same rotate 11.25 about (7.1875, -7.1875) bend -11.25 step glide
    dm                           : same rotate 11.25 about (7.1875, 7.1875) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb + sn + bd1 : same shift (0, 1.25) step glide
    bd2..bd3                     : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    dm                           : same rotate 22.5 about (7.1875, 7.1875) bend -22.5 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb + sn + bd : same shift (0, 0.625) step glide
    dm                          : same rotate 11.25 about (7.1875, 7.1875) bend -11.25 step glide
  }

  set sub counts 1 {
    fl1..fl3 + dm                     : same rotate 11.25 about (7.1875, 7.1875) bend -11.25 step glide
    fl4..fl6 + tp + cl + tb + sn + bd : same shift (0, 0.625) step glide
  }

  set "①6" counts 1 {   # 直進
    fl1..fl3 + dm                     : same rotate 11.25 about (7.1875, 7.1875) bend -11.25 step glide
    fl4..fl6 + tp + cl + tb + sn + bd : same shift (0, 0.625) step glide
  }

  set sub counts 2 {
    fl + dm                : same rotate 22.5 about (7.1875, 7.1875) bend -22.5 step glide
    tp + cl + tb + sn + bd : same shift (0, 1.25) step glide
  }

  set sub counts 2 {
    fl + tp1..tp3                : same rotate 22.5 about (7.1875, 7.1875) bend -22.5 step glide
    tp4..tp8 + cl + tb + sn + bd : same shift (0, 1.25) step glide
    dm                           : same shift (-1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp1..tp6                : same rotate 22.5 about (7.1875, 7.1875) bend -22.5 step glide
    tp7..tp8 + cl + tb + sn + bd : same shift (0, 1.25) step glide
    dm                           : same shift (-1.25, 0) step glide
  }

  set sub counts 1 {
    fl1..fl3 + dm           : same shift (-0.625, 0) step glide
    fl4..fl6 + tp + cl1     : same rotate 11.25 about (7.1875, 7.1875) bend -11.25 step glide
    cl2..cl8 + tb + sn + bd : same shift (0, 0.625) step glide
  }

  set "①7" counts 1 {   # 直進
    fl1..fl3 + dm           : same shift (-0.625, 0) step glide
    fl4..fl6 + tp + cl1     : same rotate 11.25 about (7.1875, 7.1875) bend -11.25 step glide
    cl2..cl8 + tb + sn + bd : same shift (0, 0.625) step glide
  }

  set sub counts 2 {
    fl + dm                 : same shift (-1.25, 0) step glide
    tp + cl1..cl4           : same rotate 22.5 about (7.1875, 7.1875) bend -22.5 step glide
    cl5..cl8 + tb + sn + bd : same shift (0, 1.25) step glide
  }

  set sub counts 2 {
    fl + tp1..tp3 + dm  : same shift (-1.25, 0) step glide
    tp4..tp8 + cl1..cl7 : same rotate 22.5 about (7.1875, 7.1875) bend -22.5 step glide
    cl8 + tb + sn + bd  : same shift (0, 1.25) step glide
  }

  set sub counts 2 {
    fl + tp1..tp6 + dm       : same shift (-1.25, 0) step glide
    tp7..tp8 + cl + tb1..tb2 : same rotate 22.5 about (7.1875, 7.1875) bend -22.5 step glide
    tb3..tb6 + sn + bd       : same shift (0, 1.25) step glide
  }

  set sub counts 1 {
    fl + tp + cl1 + dm  : same shift (-0.625, 0) step glide
    cl2..cl8 + tb1..tb5 : same rotate 11.25 about (7.1875, 7.1875) bend -11.25 step glide
    tb6 + sn + bd       : same shift (0, 0.625) step glide
  }

  set "①8" counts 1 {   # 直進
    fl + tp + cl1 + dm  : same shift (-0.625, 0) step glide
    cl2..cl8 + tb1..tb5 : same rotate 11.25 about (7.1875, 7.1875) bend -11.25 step glide
    tb6 + sn + bd       : same shift (0, 0.625) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl4 + dm  : same shift (-1.25, 0) step glide
    cl5..cl8 + tb + sn1..sn2 : same rotate 22.5 about (7.1875, 7.1875) bend -22.5 step glide
    sn3..sn4 + bd            : same shift (0, 1.25) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl7 + dm : same shift (-1.25, 0) step glide
    cl8 + tb + sn + bd1     : same rotate 22.5 about (7.1875, 7.1875) bend -22.5 step glide
    bd2..bd3                : same shift (0, 1.25) step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb1..tb2 + dm : same shift (-1.25, 0) step glide
    tb3..tb6 + sn + bd           : same rotate 22.5 about (7.1875, 7.1875) bend -22.5 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb1..tb5 + dm : same shift (-0.625, 0) step glide
    tb6 + sn + bd                : same rotate 11.25 about (7.1875, 7.1875) bend -11.25 step glide
  }

  set "①9" counts 1 {   # 最後尾が①角2を回り終える、先頭が①角3でピンホイール
    fl + tp + cl + tb1..tb5 + dm : same shift (-0.625, 0) step glide
    tb6 + sn + bd                : same rotate 11.25 about (7.1875, 7.1875) bend -11.25 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb + sn1..sn2 + dm : same shift (-0.625, 0) step glide
    sn3..sn4 + bd                     : same rotate 11.25 about (7.1875, 7.1875) bend -11.25 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb + sn1..sn2 : same shift (-0.625, 0) step glide
    sn3..sn4 + bd                : same rotate 11.25 about (7.1875, 7.1875) bend -11.25 step glide
    dm                           : same rotate 11.25 about (-7.1875, 7.1875) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb + sn + bd1 : same shift (-1.25, 0) step glide
    bd2..bd3                     : same rotate 22.5 about (7.1875, 7.1875) bend -22.5 step glide
    dm                           : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb + sn + bd : same shift (-0.625, 0) step glide
    dm                          : same rotate 11.25 about (-7.1875, 7.1875) bend -11.25 step glide
  }

  set sub counts 2 {
    fl1..fl3 + dm                     : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
    fl4..fl6 + tp + cl + tb + sn + bd : same shift (-1.25, 0) step glide
  }

  set "①10" counts 2 {   # 直進
    fl + dm                : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
    tp + cl + tb + sn + bd : same shift (-1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp1..tp3                : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
    tp4..tp8 + cl + tb + sn + bd : same shift (-1.25, 0) step glide
    dm                           : same shift (0, -1.25) step glide
  }

  set sub counts 2 {
    fl + tp1..tp6                : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
    tp7..tp8 + cl + tb + sn + bd : same shift (-1.25, 0) step glide
    dm                           : same shift (0, -1.25) step glide
  }

  set sub counts 2 {
    fl1..fl3 + dm           : same shift (0, -1.25) step glide
    fl4..fl6 + tp + cl1     : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
    cl2..cl8 + tb + sn + bd : same shift (-1.25, 0) step glide
  }

  set "①11" counts 2 {   # 直進
    fl + dm                 : same shift (0, -1.25) step glide
    tp + cl1..cl4           : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
    cl5..cl8 + tb + sn + bd : same shift (-1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp1..tp3 + dm  : same shift (0, -1.25) step glide
    tp4..tp8 + cl1..cl7 : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
    cl8 + tb + sn + bd  : same shift (-1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp1..tp6 + dm       : same shift (0, -1.25) step glide
    tp7..tp8 + cl + tb1..tb2 : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
    tb3..tb6 + sn + bd       : same shift (-1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl1 + dm  : same shift (0, -1.25) step glide
    cl2..cl8 + tb1..tb5 : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
    tb6 + sn + bd       : same shift (-1.25, 0) step glide
  }

  set "①12" counts 2 {   # 直進
    fl + tp + cl1..cl4 + dm  : same shift (0, -1.25) step glide
    cl5..cl8 + tb + sn1..sn2 : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
    sn3..sn4 + bd            : same shift (-1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl7 + dm : same shift (0, -1.25) step glide
    cl8 + tb + sn + bd1     : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
    bd2..bd3                : same shift (-1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb1..tb2 + dm : same shift (0, -1.25) step glide
    tb3..tb6 + sn + bd           : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb1..tb5 + dm : same shift (0, -1.25) step glide
    tb6 + sn + bd                : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
  }

  set "①13" counts 1 {   # 最後尾が①角3を回り終える、先頭が①角4でピンホイール
    fl + tp + cl + tb + sn1..sn2 + dm : same shift (0, -0.625) step glide
    sn3..sn4 + bd                     : same rotate 11.25 about (-7.1875, 7.1875) bend -11.25 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb + sn1..sn2 : same shift (0, -0.625) step glide
    sn3..sn4 + bd                : same rotate 11.25 about (-7.1875, 7.1875) bend -11.25 step glide
    dm                           : same rotate 11.25 about (-7.1875, -7.1875) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb + sn + bd1 : same shift (0, -1.25) step glide
    bd2..bd3                     : same rotate 22.5 about (-7.1875, 7.1875) bend -22.5 step glide
    dm                           : same rotate 22.5 about (-7.1875, -7.1875) bend -22.5 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb + sn + bd : same shift (0, -0.625) step glide
    dm                          : same rotate 11.25 about (-7.1875, -7.1875) bend -11.25 step glide
  }

  set sub counts 2 {
    fl1..fl3 + dm                     : same rotate 22.5 about (-7.1875, -7.1875) bend -22.5 step glide
    fl4..fl6 + tp + cl + tb + sn + bd : same shift (0, -1.25) step glide
  }

  set sub counts 1 {
    fl + dm                : same rotate 11.25 about (-7.1875, -7.1875) bend -11.25 step glide
    tp + cl + tb + sn + bd : same shift (0, -0.625) step glide
  }

  set "①14" counts 1 {   # 直進
    fl + dm                : same rotate 11.25 about (-7.1875, -7.1875) bend -11.25 step glide
    tp + cl + tb + sn + bd : same shift (0, -0.625) step glide
  }

  set sub counts 2 {
    fl + tp1..tp3                : same rotate 22.5 about (-7.1875, -7.1875) bend -22.5 step glide
    tp4..tp8 + cl + tb + sn + bd : same shift (0, -1.25) step glide
    dm                           : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp1..tp6                : same rotate 22.5 about (-7.1875, -7.1875) bend -22.5 step glide
    tp7..tp8 + cl + tb + sn + bd : same shift (0, -1.25) step glide
    dm                           : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl1..fl3 + dm           : same shift (1.25, 0) step glide
    fl4..fl6 + tp + cl1     : same rotate 22.5 about (-7.1875, -7.1875) bend -22.5 step glide
    cl2..cl8 + tb + sn + bd : same shift (0, -1.25) step glide
  }

  set sub counts 1 {
    fl + dm                 : same shift (0.625, 0) step glide
    tp + cl1..cl4           : same rotate 11.25 about (-7.1875, -7.1875) bend -11.25 step glide
    cl5..cl8 + tb + sn + bd : same shift (0, -0.625) step glide
  }

  set "①15" counts 1 {   # 直進
    fl + dm                 : same shift (0.625, 0) step glide
    tp + cl1..cl4           : same rotate 11.25 about (-7.1875, -7.1875) bend -11.25 step glide
    cl5..cl8 + tb + sn + bd : same shift (0, -0.625) step glide
  }

  set sub counts 2 {
    fl + tp1..tp3 + dm  : same shift (1.25, 0) step glide
    tp4..tp8 + cl1..cl7 : same rotate 22.5 about (-7.1875, -7.1875) bend -22.5 step glide
    cl8 + tb + sn + bd  : same shift (0, -1.25) step glide
  }

  set sub counts 2 {
    fl + tp1..tp6 + dm       : same shift (1.25, 0) step glide
    tp7..tp8 + cl + tb1..tb2 : same rotate 22.5 about (-7.1875, -7.1875) bend -22.5 step glide
    tb3..tb6 + sn + bd       : same shift (0, -1.25) step glide
  }

  set sub counts 2 {
    fl + tp + cl1 + dm  : same shift (1.25, 0) step glide
    cl2..cl8 + tb1..tb5 : same rotate 22.5 about (-7.1875, -7.1875) bend -22.5 step glide
    tb6 + sn + bd       : same shift (0, -1.25) step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl4 + dm  : same shift (0.625, 0) step glide
    cl5..cl8 + tb + sn1..sn2 : same rotate 11.25 about (-7.1875, -7.1875) bend -11.25 step glide
    sn3..sn4 + bd            : same shift (0, -0.625) step glide
  }

  set "①16" counts 1 {   # 先頭が出発位置に戻る（①おわり）
    fl + tp + cl1..cl4 + dm  : same shift (0.625, 0) step glide
    cl5..cl8 + tb + sn1..sn2 : same rotate 11.25 about (-7.1875, -7.1875) bend -11.25 step glide
    sn3..sn4 + bd            : same shift (0, -0.625) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl7 + dm : same shift (1.25, 0) step glide
    cl8 + tb + sn + bd1     : same rotate 22.5 about (-7.1875, -7.1875) bend -22.5 step glide
    bd2..bd3                : same shift (0, -1.25) step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb1..tb2 + dm : same shift (0.625, 0) step glide
    tb3..tb6 + sn + bd           : same rotate 11.25 about (-7.1875, -7.1875) bend -11.25 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb1..tb2 + dm : same shift (0.625, 0) step glide
    tb3..tb6 + sn + bd           : same rotate 11.25 about (-7.1875, -7.1875) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb1..tb5 + dm : same shift (1.25, 0) step glide
    tb6 + sn + bd                : same rotate 22.5 about (-7.1875, -7.1875) bend -22.5 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb + sn1..sn2 + dm : same shift (0.625, 0) step glide
    sn3..sn4 + bd                     : same rotate 11.25 about (-7.1875, -7.1875) bend -11.25 step glide
  }

  set "②1" counts 1 {   # 最後尾が①角4を回り終える、先頭が②角1でピンホイール
    fl + tp + cl + tb + sn1..sn2 : same shift (0.625, 0) step glide
    sn3..sn4 + bd                : same rotate 11.25 about (-7.1875, -7.1875) bend -11.25 step glide
    dm                           : same rotate 11.25 about (7.1875, -7.1875) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb + sn + bd1 : same shift (1.25, 0) step glide
    bd2..bd3                     : same rotate 22.5 about (-7.1875, -7.1875) bend -22.5 step glide
    dm                           : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb + sn + bd : same shift (0.625, 0) step glide
    dm                          : same rotate 11.25 about (7.1875, -7.1875) bend -11.25 step glide
  }

  set sub counts 2 {
    fl1..fl3 + dm                     : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    fl4..fl6 + tp + cl + tb + sn + bd : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + dm                : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    tp + cl + tb + sn + bd : same shift (1.25, 0) step glide
  }

  set "②2" counts 2 {   # 直進
    fl + tp1..tp3                : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    tp4..tp8 + cl + tb + sn + bd : same shift (1.25, 0) step glide
    dm                           : same shift (0, 1.25) step glide
  }

  set sub counts 2 {
    fl + tp1..tp6                : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    tp7..tp8 + cl + tb + sn + bd : same shift (1.25, 0) step glide
    dm                           : same shift (0, 1.25) step glide
  }

  set sub counts 2 {
    fl1..fl3 + dm           : same shift (0, 1.25) step glide
    fl4..fl6 + tp + cl1     : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    cl2..cl8 + tb + sn + bd : same shift (1.25, 0) step glide
  }

  set sub counts 0.5 {
    fl + dm                 : same shift (0, 0.3125) step glide
    tp + cl1..cl4           : same rotate 5.625 about (7.1875, -7.1875) bend -5.625 step glide
    cl5..cl8 + tb + sn + bd : same shift (0.3125, 0) step glide
  }

  set sub counts 1.5 {
    fl                      : same shift (0, 0.9375) step glide
    tp + cl1..cl4           : same rotate 16.875 about (7.1875, -7.1875) bend -16.875 step glide
    cl5..cl8 + tb + sn + bd : same shift (0.9375, 0) step glide
    dm                      : same rotate 16.875 about (7.1875, -3.125) bend -16.875 step glide
  }

  set "②3" counts 2 {   # 先頭が②角2でピンホイール
    fl + tp1..tp3       : same shift (0, 1.25) step glide
    tp4..tp8 + cl1..cl7 : same rotate 22.5 about (7.1875, -7.1875) bend -22.5 step glide
    cl8 + tb + sn + bd  : same shift (1.25, 0) step glide
    dm                  : same rotate 22.5 about (7.1875, -3.125) bend -22.5 step glide
  }

  set sub counts 0.5 {
    fl + tp1..tp6            : same shift (0, 0.3125) step glide
    tp7..tp8 + cl + tb1..tb2 : same rotate 5.625 about (7.1875, -7.1875) bend -5.625 step glide
    tb3..tb6 + sn + bd       : same shift (0.3125, 0) step glide
    dm                       : same rotate 5.625 about (7.1875, -3.125) bend -5.625 step glide
  }

  set sub counts 1.5 {
    fl1..fl3 + dm            : same rotate 16.875 about (7.1875, -3.125) bend -16.875 step glide
    fl4..fl6 + tp1..tp6      : same shift (0, 0.9375) step glide
    tp7..tp8 + cl + tb1..tb2 : same rotate 16.875 about (7.1875, -7.1875) bend -16.875 step glide
    tb3..tb6 + sn + bd       : same shift (0.9375, 0) step glide
  }

  set sub counts 0.5 {
    fl1..fl3 + dm       : same rotate 5.625 about (7.1875, -3.125) bend -5.625 step glide
    fl4..fl6 + tp + cl1 : same shift (0, 0.3125) step glide
    cl2..cl8 + tb1..tb5 : same rotate 5.625 about (7.1875, -7.1875) bend -5.625 step glide
    tb6 + sn + bd       : same shift (0.3125, 0) step glide
  }

  set sub counts 1.5 {
    fl + dm             : same rotate 16.875 about (7.1875, -3.125) bend -16.875 step glide
    tp + cl1            : same shift (0, 0.9375) step glide
    cl2..cl8 + tb1..tb5 : same rotate 16.875 about (7.1875, -7.1875) bend -16.875 step glide
    tb6 + sn + bd       : same shift (0.9375, 0) step glide
  }

  set sub counts 0.5 {
    fl + dm                  : same rotate 5.625 about (7.1875, -3.125) bend -5.625 step glide
    tp + cl1..cl4            : same shift (0, 0.3125) step glide
    cl5..cl8 + tb + sn1..sn2 : same rotate 5.625 about (7.1875, -7.1875) bend -5.625 step glide
    sn3..sn4 + bd            : same shift (0.3125, 0) step glide
  }

  set sub counts 1.5 {
    fl + tp1..tp3            : same rotate 16.875 about (7.1875, -3.125) bend -16.875 step glide
    tp4..tp8 + cl1..cl4      : same shift (0, 0.9375) step glide
    cl5..cl8 + tb + sn1..sn2 : same rotate 16.875 about (7.1875, -7.1875) bend -16.875 step glide
    sn3..sn4 + bd            : same shift (0.9375, 0) step glide
    dm                       : same shift (-0.9375, 0) step glide
  }

  set "②4" counts 0.5 {   # 直進
    fl + tp1..tp3       : same rotate 5.625 about (7.1875, -3.125) bend -5.625 step glide
    tp4..tp8 + cl1..cl7 : same shift (0, 0.3125) step glide
    cl8 + tb + sn + bd1 : same rotate 5.625 about (7.1875, -7.1875) bend -5.625 step glide
    bd2..bd3            : same shift (0.3125, 0) step glide
    dm                  : same shift (-0.3125, 0) step glide
  }

  set sub counts 1.5 {
    fl + tp1..tp6       : same rotate 16.875 about (7.1875, -3.125) bend -16.875 step glide
    tp7..tp8 + cl1..cl7 : same shift (0, 0.9375) step glide
    cl8 + tb + sn + bd1 : same rotate 16.875 about (7.1875, -7.1875) bend -16.875 step glide
    bd2..bd3            : same shift (0.9375, 0) step glide
    dm                  : same shift (-0.9375, 0) step glide
  }

  set sub counts 0.5 {
    fl + tp1..tp6            : same rotate 5.625 about (7.1875, -3.125) bend -5.625 step glide
    tp7..tp8 + cl + tb1..tb2 : same shift (0, 0.3125) step glide
    tb3..tb6 + sn + bd       : same rotate 5.625 about (7.1875, -7.1875) bend -5.625 step glide
    dm                       : same shift (-0.3125, 0) step glide
  }

  set sub counts 1.5 {
    fl1..fl3 + dm       : same shift (-0.9375, 0) step glide
    fl4..fl6 + tp + cl1 : same rotate 16.875 about (7.1875, -3.125) bend -16.875 step glide
    cl2..cl8 + tb1..tb2 : same shift (0, 0.9375) step glide
    tb3..tb6 + sn + bd  : same rotate 16.875 about (7.1875, -7.1875) bend -16.875 step glide
  }

  set sub counts 0.5 {
    fl1..fl3 + dm       : same shift (-0.3125, 0) step glide
    fl4..fl6 + tp + cl1 : same rotate 5.625 about (7.1875, -3.125) bend -5.625 step glide
    cl2..cl8 + tb1..tb5 : same shift (0, 0.3125) step glide
    tb6 + sn + bd       : same rotate 5.625 about (7.1875, -7.1875) bend -5.625 step glide
  }

  set sub counts 1.5 {
    fl + dm             : same shift (-0.9375, 0) step glide
    tp + cl1..cl4       : same rotate 16.875 about (7.1875, -3.125) bend -16.875 step glide
    cl5..cl8 + tb1..tb5 : same shift (0, 0.9375) step glide
    tb6 + sn + bd       : same rotate 16.875 about (7.1875, -7.1875) bend -16.875 step glide
  }

  set sub counts 0.5 {
    fl + dm                  : same shift (-0.3125, 0) step glide
    tp + cl1..cl4            : same rotate 5.625 about (7.1875, -3.125) bend -5.625 step glide
    cl5..cl8 + tb + sn1..sn2 : same shift (0, 0.3125) step glide
    sn3..sn4 + bd            : same rotate 5.625 about (7.1875, -7.1875) bend -5.625 step glide
  }

  set sub counts 1.5 {
    fl + tp1..tp3 + dm  : same shift (-0.9375, 0) step glide
    tp4..tp8 + cl1..cl7 : same rotate 16.875 about (7.1875, -3.125) bend -16.875 step glide
    cl8 + tb + sn1..sn2 : same shift (0, 0.9375) step glide
    sn3..sn4 + bd       : same rotate 16.875 about (7.1875, -7.1875) bend -16.875 step glide
  }

  set "②5" counts 0.5 {   # 最後尾が②角1を回り終える
    fl + tp1..tp3 + dm  : same shift (-0.3125, 0) step glide
    tp4..tp8 + cl1..cl7 : same rotate 5.625 about (7.1875, -3.125) bend -5.625 step glide
    cl8 + tb + sn + bd1 : same shift (0, 0.3125) step glide
    bd2..bd3            : same rotate 5.625 about (7.1875, -7.1875) bend -5.625 step glide
  }

  set sub counts 1.5 {
    fl + tp1..tp6 + dm       : same shift (-0.9375, 0) step glide
    tp7..tp8 + cl + tb1..tb2 : same rotate 16.875 about (7.1875, -3.125) bend -16.875 step glide
    tb3..tb6 + sn + bd1      : same shift (0, 0.9375) step glide
    bd2..bd3                 : same rotate 16.875 about (7.1875, -7.1875) bend -16.875 step glide
  }

  set sub counts 0.5 {
    fl + tp1..tp6 + dm       : same shift (-0.3125, 0) step glide
    tp7..tp8 + cl + tb1..tb2 : same rotate 5.625 about (7.1875, -3.125) bend -5.625 step glide
    tb3..tb6 + sn + bd       : same shift (0, 0.3125) step glide
  }

  set sub counts 2 {
    fl + tp + cl1 + dm  : same shift (-1.25, 0) step glide
    cl2..cl8 + tb1..tb5 : same rotate 22.5 about (7.1875, -3.125) bend -22.5 step glide
    tb6 + sn + bd       : same shift (0, 1.25) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl4 + dm  : same shift (-1.25, 0) step glide
    cl5..cl8 + tb + sn1..sn2 : same rotate 22.5 about (7.1875, -3.125) bend -22.5 step glide
    sn3..sn4 + bd            : same shift (0, 1.25) step glide
  }

  set sub counts 1.5 {
    fl + tp + cl1..cl7 + dm : same shift (-0.9375, 0) step glide
    cl8 + tb + sn + bd1     : same rotate 16.875 about (7.1875, -3.125) bend -16.875 step glide
    bd2..bd3                : same shift (0, 0.9375) step glide
  }

  set "②6" counts 0.5 {   # 直進
    fl + tp + cl1..cl7 + dm : same shift (-0.3125, 0) step glide
    cl8 + tb + sn + bd1     : same rotate 5.625 about (7.1875, -3.125) bend -5.625 step glide
    bd2..bd3                : same shift (0, 0.3125) step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb1..tb2 + dm : same shift (-1.25, 0) step glide
    tb3..tb6 + sn + bd           : same rotate 22.5 about (7.1875, -3.125) bend -22.5 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb1..tb5 + dm : same shift (-1.25, 0) step glide
    tb6 + sn + bd                : same rotate 22.5 about (7.1875, -3.125) bend -22.5 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb + sn1..sn2 + dm : same shift (-1.25, 0) step glide
    sn3..sn4 + bd                     : same rotate 22.5 about (7.1875, -3.125) bend -22.5 step glide
  }

  set sub counts 1.5 {
    fl + tp + cl + tb + sn + bd1 + dm : same shift (-0.9375, 0) step glide
    bd2..bd3                          : same rotate 16.875 about (7.1875, -3.125) bend -16.875 step glide
  }

  set "②7" counts 0.5 {   # 最後尾が②角2を回り終える
    fl + tp + cl + tb + sn + bd1 + dm : same shift (-0.3125, 0) step glide
    bd2..bd3                          : same rotate 5.625 about (7.1875, -3.125) bend -5.625 step glide
  }

  set sub counts 7.5 {
    all : same shift (-4.6875, 0) step glide
  }

  set "②Uターン" counts 40 {
    fl3 + fl6 + tp3 + tp6 + cl1 + cl4 + cl7 + tb2 + tb5 + sn2 + bd1       : follow (-11.25, 0.9375) -> (-15, 0.9375) -> (-15.080881, 0.948148) -> (-15.15625, 0.979367) -> (-15.220971, 1.029029) -> (-15.270633, 1.09375) -> (-15.301852, 1.169119) -> (-15.3125, 1.25) -> (-15.301852, 1.330881) -> (-15.270633, 1.40625) -> (-15.220971, 1.470971) -> (-15.15625, 1.520633) -> (-15.080881, 1.551852) -> (-15, 1.5625) -> (1.25, 1.5625) spacing 1.25 assign keep step glide
    fl2 + fl5 + tp2 + tp5 + tp8 + cl3 + cl6 + tb1 + tb4 + sn1 + sn4 + bd3 : follow (-11.25, -0.3125) -> (-15, -0.3125) -> (-15.080881, -0.301852) -> (-15.15625, -0.270633) -> (-15.220971, -0.220971) -> (-15.270633, -0.15625) -> (-15.301852, -0.080881) -> (-15.3125, 0) -> (-15.301852, 0.080881) -> (-15.270633, 0.15625) -> (-15.220971, 0.220971) -> (-15.15625, 0.270633) -> (-15.080881, 0.301852) -> (-15, 0.3125) -> (1.25, 0.3125) spacing 1.25 assign keep step glide
    fl1 + fl4 + tp1 + tp4 + tp7 + cl2 + cl5 + cl8 + tb3 + tb6 + sn3 + bd2 : follow (-11.25, -1.5625) -> (-15, -1.5625) -> (-15.080881, -1.551852) -> (-15.15625, -1.520633) -> (-15.220971, -1.470971) -> (-15.270633, -1.40625) -> (-15.301852, -1.330881) -> (-15.3125, -1.25) -> (-15.301852, -1.169119) -> (-15.270633, -1.09375) -> (-15.220971, -1.029029) -> (-15.15625, -0.979367) -> (-15.080881, -0.948148) -> (-15, -0.9375) -> (1.25, -0.9375) spacing 1.25 assign keep step glide
    dm                                                                    : follow (-13.75, -0.3125) -> (-15, -0.3125) -> (-15.080881, -0.301852) -> (-15.15625, -0.270633) -> (-15.220971, -0.220971) -> (-15.270633, -0.15625) -> (-15.301852, -0.080881) -> (-15.3125, 0) -> (-15.301852, 0.080881) -> (-15.270633, 0.15625) -> (-15.220971, 0.220971) -> (-15.15625, 0.270633) -> (-15.080881, 0.301852) -> (-15, 0.3125) -> (1.25, 0.3125) -> (3.75, 0.3125) spacing 1.25 assign keep step glide
  }

  set "③客席へ向き直る" counts 24 {
    all : same rotate -90 about (-4.375, 0.3125) bend 90 step glide
  }

  set "③足踏み32歩" hold 32 mark {
    all : face front
  }
}
`},{file:"parade_contest80.jk",src:`# # 80人（5列×16段＋ドラムメジャー）。先頭が角を曲がっても、後ろの段は直進を続ける長い縦隊
# # 8拍では外側の歩幅が上限を超えるため、角は 16 拍（順次ピンホイール）
show "マーチングコンテスト規定課題（80人）" {
  field gym
  tempo 120

  section fl "フルート" 10 color "#ff9ff3"
  section tp "トランペット" 16 color "#ffd23f"
  section cl "クラリネット" 16 color "#48dbfb"
  section tb "トロンボーン" 12 color "#ee5253"
  section eu "ユーフォニアム" 8 color "#a66cff"
  section sn "スネア" 9 instrument snare color "#ff9f43"
  section bd "バスドラム" 8 instrument bass_drum color "#c8d6e5"
  section dm "ドラムメジャー" 1 color "#e63946"

  set 整列 {
    fl1..fl5              : line (0.9375, -9.0625) -> (0.9375, -14.0625) assign keep step glide
    fl6..fl10             : line (-0.3125, -9.0625) -> (-0.3125, -14.0625) assign keep step glide
    tp1..tp5              : line (-1.5625, -9.0625) -> (-1.5625, -14.0625) assign keep step glide
    tp6..tp10             : line (-2.8125, -9.0625) -> (-2.8125, -14.0625) assign keep step glide
    tp11..tp15            : line (-4.0625, -9.0625) -> (-4.0625, -14.0625) assign keep step glide
    tp16 + cl1..cl4       : line (-5.3125, -9.0625) -> (-5.3125, -14.0625) assign keep step glide
    cl5..cl9              : line (-6.5625, -9.0625) -> (-6.5625, -14.0625) assign keep step glide
    cl10..cl14            : line (-7.8125, -9.0625) -> (-7.8125, -14.0625) assign keep step glide
    cl15..cl16 + tb1..tb3 : line (-9.0625, -9.0625) -> (-9.0625, -14.0625) assign keep step glide
    tb4..tb8              : line (-10.3125, -9.0625) -> (-10.3125, -14.0625) assign keep step glide
    tb9..tb12 + eu1       : line (-11.5625, -9.0625) -> (-11.5625, -14.0625) assign keep step glide
    eu2..eu6              : line (-12.8125, -9.0625) -> (-12.8125, -14.0625) assign keep step glide
    eu7..eu8 + sn1..sn3   : line (-14.0625, -9.0625) -> (-14.0625, -14.0625) assign keep step glide
    sn4..sn8              : line (-15.3125, -9.0625) -> (-15.3125, -14.0625) assign keep step glide
    sn9 + bd1..bd4        : line (-16.5625, -9.0625) -> (-16.5625, -14.0625) assign keep step glide
    bd5..bd8              : line (-17.8125, -9.0625) -> (-17.8125, -12.8125) assign keep step glide
    dm                    : at (3.4375, -11.5625) step glide
  }

  set "①1" counts 4 {   # 直進
    all : same shift (2.5, 0) step glide
  }

  set "①2" counts 4 {   # 先頭が①角1でピンホイール
    fl + tp + cl + tb + eu + sn + bd : same shift (2.5, 0) step glide
    dm                               : same rotate 22.5 about (5.9375, -5.9375) bend -22.5 step glide
  }

  set sub counts 2 {
    fl1..fl5 + dm                           : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    fl6..fl10 + tp + cl + tb + eu + sn + bd : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + dm                     : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    tp + cl + tb + eu + sn + bd : same shift (1.25, 0) step glide
  }

  set "①3" counts 2 {   # 直進
    fl + tp1..tp5 + dm                 : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    tp6..tp16 + cl + tb + eu + sn + bd : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp1..tp10 + dm                 : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    tp11..tp16 + cl + tb + eu + sn + bd : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp1..tp15 + dm           : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    tp16 + cl + tb + eu + sn + bd : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl4 + dm       : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    cl5..cl16 + tb + eu + sn + bd : same shift (1.25, 0) step glide
  }

  set "①4" counts 2 {   # 直進
    fl + tp + cl1..cl9             : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    cl10..cl16 + tb + eu + sn + bd : same shift (1.25, 0) step glide
    dm                             : same shift (0, 1.25) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl14            : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    cl15..cl16 + tb + eu + sn + bd : same shift (1.25, 0) step glide
    dm                             : same shift (0, 1.25) step glide
  }

  set sub counts 2 {
    fl1..fl5 + dm                  : same shift (0, 1.25) step glide
    fl6..fl10 + tp + cl + tb1..tb3 : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    tb4..tb12 + eu + sn + bd       : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + dm                  : same shift (0, 1.25) step glide
    tp + cl + tb1..tb8       : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    tb9..tb12 + eu + sn + bd : same shift (1.25, 0) step glide
  }

  set "①5" counts 2 {   # 直進
    fl + tp1..tp5 + dm        : same shift (0, 1.25) step glide
    tp6..tp16 + cl + tb + eu1 : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    eu2..eu8 + sn + bd        : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp1..tp10 + dm             : same shift (0, 1.25) step glide
    tp11..tp16 + cl + tb + eu1..eu6 : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    eu7..eu8 + sn + bd              : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp1..tp15 + dm            : same shift (0, 1.25) step glide
    tp16 + cl + tb + eu + sn1..sn3 : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    sn4..sn9 + bd                  : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl4 + dm        : same shift (0, 1.25) step glide
    cl5..cl16 + tb + eu + sn1..sn8 : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    sn9 + bd                       : same shift (1.25, 0) step glide
  }

  set "①6" counts 2 {   # 先頭が①角2でピンホイール
    fl + tp + cl1..cl9 + dm              : same shift (0, 1.25) step glide
    cl10..cl16 + tb + eu + sn + bd1..bd4 : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    bd5..bd8                             : same shift (1.25, 0) step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl14 + dm       : same shift (0, 0.625) step glide
    cl15..cl16 + tb + eu + sn + bd : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl14            : same shift (0, 0.625) step glide
    cl15..cl16 + tb + eu + sn + bd : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
    dm                             : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb1..tb3  : same shift (0, 1.25) step glide
    tb4..tb12 + eu + sn + bd : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    dm                       : same rotate 11.25 about (5.9375, 5.9375) bend -11.25 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb1..tb8  : same shift (0, 0.625) step glide
    tb9..tb12 + eu + sn + bd : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
    dm                       : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl1..fl5 + dm                  : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    fl6..fl10 + tp + cl + tb1..tb8 : same shift (0, 0.625) step glide
    tb9..tb12 + eu + sn + bd       : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
  }

  set "①7" counts 1 {   # 直進
    fl1..fl5 + dm                  : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    fl6..fl10 + tp + cl + tb + eu1 : same shift (0, 0.625) step glide
    eu2..eu8 + sn + bd             : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + dm            : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    tp + cl + tb + eu1 : same shift (0, 0.625) step glide
    eu2..eu8 + sn + bd : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + dm                 : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    tp + cl + tb + eu1..eu6 : same shift (0, 0.625) step glide
    eu7..eu8 + sn + bd      : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp5 + dm             : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    tp6..tp16 + cl + tb + eu1..eu6 : same shift (0, 0.625) step glide
    eu7..eu8 + sn + bd             : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp5 + dm                  : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    tp6..tp16 + cl + tb + eu + sn1..sn3 : same shift (0, 0.625) step glide
    sn4..sn9 + bd                       : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp10 + dm                  : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    tp11..tp16 + cl + tb + eu + sn1..sn3 : same shift (0, 0.625) step glide
    sn4..sn9 + bd                        : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp10 + dm                  : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    tp11..tp16 + cl + tb + eu + sn1..sn8 : same shift (0, 0.625) step glide
    sn9 + bd                             : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp15 + dm            : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    tp16 + cl + tb + eu + sn1..sn8 : same shift (0, 0.625) step glide
    sn9 + bd                       : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
  }

  set "①8" counts 1 {   # 最後尾が①角1を回り終える
    fl + tp1..tp15 + dm                 : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    tp16 + cl + tb + eu + sn + bd1..bd4 : same shift (0, 0.625) step glide
    bd5..bd8                            : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl4 + dm             : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    cl5..cl16 + tb + eu + sn + bd1..bd4 : same shift (0, 0.625) step glide
    bd5..bd8                            : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl4 + dm       : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    cl5..cl16 + tb + eu + sn + bd : same shift (0, 0.625) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl9             : same rotate 11.25 about (5.9375, 5.9375) bend -11.25 step glide
    cl10..cl16 + tb + eu + sn + bd : same shift (0, 1.25) step glide
    dm                             : same shift (-1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl14            : same rotate 11.25 about (5.9375, 5.9375) bend -11.25 step glide
    cl15..cl16 + tb + eu + sn + bd : same shift (0, 1.25) step glide
    dm                             : same shift (-1.25, 0) step glide
  }

  set sub counts 1 {
    fl1..fl5 + dm                  : same shift (-0.625, 0) step glide
    fl6..fl10 + tp + cl + tb1..tb3 : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    tb4..tb12 + eu + sn + bd       : same shift (0, 0.625) step glide
  }

  set "①9" counts 1 {   # 直進
    fl1..fl5 + dm                  : same shift (-0.625, 0) step glide
    fl6..fl10 + tp + cl + tb1..tb3 : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    tb4..tb12 + eu + sn + bd       : same shift (0, 0.625) step glide
  }

  set sub counts 2 {
    fl + dm                  : same shift (-1.25, 0) step glide
    tp + cl + tb1..tb8       : same rotate 11.25 about (5.9375, 5.9375) bend -11.25 step glide
    tb9..tb12 + eu + sn + bd : same shift (0, 1.25) step glide
  }

  set sub counts 2 {
    fl + tp1..tp5 + dm        : same shift (-1.25, 0) step glide
    tp6..tp16 + cl + tb + eu1 : same rotate 11.25 about (5.9375, 5.9375) bend -11.25 step glide
    eu2..eu8 + sn + bd        : same shift (0, 1.25) step glide
  }

  set sub counts 2 {
    fl + tp1..tp10 + dm             : same shift (-1.25, 0) step glide
    tp11..tp16 + cl + tb + eu1..eu6 : same rotate 11.25 about (5.9375, 5.9375) bend -11.25 step glide
    eu7..eu8 + sn + bd              : same shift (0, 1.25) step glide
  }

  set sub counts 1 {
    fl + tp1..tp15 + dm            : same shift (-0.625, 0) step glide
    tp16 + cl + tb + eu + sn1..sn3 : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    sn4..sn9 + bd                  : same shift (0, 0.625) step glide
  }

  set "①10" counts 1 {   # 直進
    fl + tp1..tp15 + dm            : same shift (-0.625, 0) step glide
    tp16 + cl + tb + eu + sn1..sn3 : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    sn4..sn9 + bd                  : same shift (0, 0.625) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl4 + dm        : same shift (-1.25, 0) step glide
    cl5..cl16 + tb + eu + sn1..sn8 : same rotate 11.25 about (5.9375, 5.9375) bend -11.25 step glide
    sn9 + bd                       : same shift (0, 1.25) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl9 + dm              : same shift (-1.25, 0) step glide
    cl10..cl16 + tb + eu + sn + bd1..bd4 : same rotate 11.25 about (5.9375, 5.9375) bend -11.25 step glide
    bd5..bd8                             : same shift (0, 1.25) step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl14 + dm       : same shift (-0.625, 0) step glide
    cl15..cl16 + tb + eu + sn + bd : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl14            : same shift (-0.625, 0) step glide
    cl15..cl16 + tb + eu + sn + bd : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    dm                             : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb1..tb3  : same shift (-0.625, 0) step glide
    tb4..tb12 + eu + sn + bd : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    dm                       : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set "①11" counts 1 {   # 先頭が①角3でピンホイール
    fl + tp + cl + tb1..tb3  : same shift (-0.625, 0) step glide
    tb4..tb12 + eu + sn + bd : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    dm                       : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb1..tb8  : same shift (-0.625, 0) step glide
    tb9..tb12 + eu + sn + bd : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
    dm                       : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl1..fl5 + dm                  : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
    fl6..fl10 + tp + cl + tb1..tb8 : same shift (-0.625, 0) step glide
    tb9..tb12 + eu + sn + bd       : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl1..fl5 + dm                  : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
    fl6..fl10 + tp + cl + tb + eu1 : same shift (-0.625, 0) step glide
    eu2..eu8 + sn + bd             : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + dm            : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
    tp + cl + tb + eu1 : same shift (-0.625, 0) step glide
    eu2..eu8 + sn + bd : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + dm                 : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
    tp + cl + tb + eu1..eu6 : same shift (-0.625, 0) step glide
    eu7..eu8 + sn + bd      : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp5 + dm             : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
    tp6..tp16 + cl + tb + eu1..eu6 : same shift (-0.625, 0) step glide
    eu7..eu8 + sn + bd             : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp5 + dm                  : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
    tp6..tp16 + cl + tb + eu + sn1..sn3 : same shift (-0.625, 0) step glide
    sn4..sn9 + bd                       : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
  }

  set "①12" counts 1 {   # 最後尾が①角2を回り終える
    fl + tp1..tp10 + dm                  : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
    tp11..tp16 + cl + tb + eu + sn1..sn3 : same shift (-0.625, 0) step glide
    sn4..sn9 + bd                        : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp10 + dm                  : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
    tp11..tp16 + cl + tb + eu + sn1..sn8 : same shift (-0.625, 0) step glide
    sn9 + bd                             : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp15 + dm            : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
    tp16 + cl + tb + eu + sn1..sn8 : same shift (-0.625, 0) step glide
    sn9 + bd                       : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp15 + dm                 : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
    tp16 + cl + tb + eu + sn + bd1..bd4 : same shift (-0.625, 0) step glide
    bd5..bd8                            : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl4 + dm             : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
    cl5..cl16 + tb + eu + sn + bd1..bd4 : same shift (-0.625, 0) step glide
    bd5..bd8                            : same rotate 5.625 about (5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl4 + dm       : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
    cl5..cl16 + tb + eu + sn + bd : same shift (-0.625, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl9             : same rotate 11.25 about (-5.9375, 5.9375) bend -11.25 step glide
    cl10..cl16 + tb + eu + sn + bd : same shift (-1.25, 0) step glide
    dm                             : same shift (0, -1.25) step glide
  }

  set "①13" counts 2 {   # 直進
    fl + tp + cl1..cl14            : same rotate 11.25 about (-5.9375, 5.9375) bend -11.25 step glide
    cl15..cl16 + tb + eu + sn + bd : same shift (-1.25, 0) step glide
    dm                             : same shift (0, -1.25) step glide
  }

  set sub counts 2 {
    fl1..fl5 + dm                  : same shift (0, -1.25) step glide
    fl6..fl10 + tp + cl + tb1..tb3 : same rotate 11.25 about (-5.9375, 5.9375) bend -11.25 step glide
    tb4..tb12 + eu + sn + bd       : same shift (-1.25, 0) step glide
  }

  set sub counts 2 {
    fl + dm                  : same shift (0, -1.25) step glide
    tp + cl + tb1..tb8       : same rotate 11.25 about (-5.9375, 5.9375) bend -11.25 step glide
    tb9..tb12 + eu + sn + bd : same shift (-1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp1..tp5 + dm        : same shift (0, -1.25) step glide
    tp6..tp16 + cl + tb + eu1 : same rotate 11.25 about (-5.9375, 5.9375) bend -11.25 step glide
    eu2..eu8 + sn + bd        : same shift (-1.25, 0) step glide
  }

  set "①14" counts 2 {   # 直進
    fl + tp1..tp10 + dm             : same shift (0, -1.25) step glide
    tp11..tp16 + cl + tb + eu1..eu6 : same rotate 11.25 about (-5.9375, 5.9375) bend -11.25 step glide
    eu7..eu8 + sn + bd              : same shift (-1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp1..tp15 + dm            : same shift (0, -1.25) step glide
    tp16 + cl + tb + eu + sn1..sn3 : same rotate 11.25 about (-5.9375, 5.9375) bend -11.25 step glide
    sn4..sn9 + bd                  : same shift (-1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl4 + dm        : same shift (0, -1.25) step glide
    cl5..cl16 + tb + eu + sn1..sn8 : same rotate 11.25 about (-5.9375, 5.9375) bend -11.25 step glide
    sn9 + bd                       : same shift (-1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl9 + dm              : same shift (0, -1.25) step glide
    cl10..cl16 + tb + eu + sn + bd1..bd4 : same rotate 11.25 about (-5.9375, 5.9375) bend -11.25 step glide
    bd5..bd8                             : same shift (-1.25, 0) step glide
  }

  set "①15" counts 1 {   # 先頭が①角4でピンホイール
    fl + tp + cl1..cl14 + dm       : same shift (0, -0.625) step glide
    cl15..cl16 + tb + eu + sn + bd : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl14            : same shift (0, -0.625) step glide
    cl15..cl16 + tb + eu + sn + bd : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
    dm                             : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb1..tb3  : same shift (0, -1.25) step glide
    tb4..tb12 + eu + sn + bd : same rotate 11.25 about (-5.9375, 5.9375) bend -11.25 step glide
    dm                       : same rotate 11.25 about (-5.9375, -5.9375) bend -11.25 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb1..tb8  : same shift (0, -0.625) step glide
    tb9..tb12 + eu + sn + bd : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
    dm                       : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl1..fl5 + dm                  : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    fl6..fl10 + tp + cl + tb1..tb8 : same shift (0, -0.625) step glide
    tb9..tb12 + eu + sn + bd       : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl1..fl5 + dm                  : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    fl6..fl10 + tp + cl + tb + eu1 : same shift (0, -0.625) step glide
    eu2..eu8 + sn + bd             : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + dm            : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    tp + cl + tb + eu1 : same shift (0, -0.625) step glide
    eu2..eu8 + sn + bd : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set "①16" counts 1 {   # 最後尾が①角3を回り終える
    fl + dm                 : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    tp + cl + tb + eu1..eu6 : same shift (0, -0.625) step glide
    eu7..eu8 + sn + bd      : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp5 + dm             : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    tp6..tp16 + cl + tb + eu1..eu6 : same shift (0, -0.625) step glide
    eu7..eu8 + sn + bd             : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp5 + dm                  : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    tp6..tp16 + cl + tb + eu + sn1..sn3 : same shift (0, -0.625) step glide
    sn4..sn9 + bd                       : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp10 + dm                  : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    tp11..tp16 + cl + tb + eu + sn1..sn3 : same shift (0, -0.625) step glide
    sn4..sn9 + bd                        : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp10 + dm                  : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    tp11..tp16 + cl + tb + eu + sn1..sn8 : same shift (0, -0.625) step glide
    sn9 + bd                             : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp15 + dm            : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    tp16 + cl + tb + eu + sn1..sn8 : same shift (0, -0.625) step glide
    sn9 + bd                       : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp15 + dm                 : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    tp16 + cl + tb + eu + sn + bd1..bd4 : same shift (0, -0.625) step glide
    bd5..bd8                            : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl4 + dm             : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    cl5..cl16 + tb + eu + sn + bd1..bd4 : same shift (0, -0.625) step glide
    bd5..bd8                            : same rotate 5.625 about (-5.9375, 5.9375) bend -5.625 step glide
  }

  set "①17" counts 1 {   # 直進
    fl + tp + cl1..cl4 + dm       : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    cl5..cl16 + tb + eu + sn + bd : same shift (0, -0.625) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl9             : same rotate 11.25 about (-5.9375, -5.9375) bend -11.25 step glide
    cl10..cl16 + tb + eu + sn + bd : same shift (0, -1.25) step glide
    dm                             : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl14            : same rotate 11.25 about (-5.9375, -5.9375) bend -11.25 step glide
    cl15..cl16 + tb + eu + sn + bd : same shift (0, -1.25) step glide
    dm                             : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl1..fl5 + dm                  : same shift (1.25, 0) step glide
    fl6..fl10 + tp + cl + tb1..tb3 : same rotate 11.25 about (-5.9375, -5.9375) bend -11.25 step glide
    tb4..tb12 + eu + sn + bd       : same shift (0, -1.25) step glide
  }

  set sub counts 1 {
    fl + dm                  : same shift (0.625, 0) step glide
    tp + cl + tb1..tb8       : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    tb9..tb12 + eu + sn + bd : same shift (0, -0.625) step glide
  }

  set "①18" counts 1 {   # 先頭が出発位置に戻る（①おわり）
    fl + dm                  : same shift (0.625, 0) step glide
    tp + cl + tb1..tb8       : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    tb9..tb12 + eu + sn + bd : same shift (0, -0.625) step glide
  }

  set sub counts 2 {
    fl + tp1..tp5 + dm        : same shift (1.25, 0) step glide
    tp6..tp16 + cl + tb + eu1 : same rotate 11.25 about (-5.9375, -5.9375) bend -11.25 step glide
    eu2..eu8 + sn + bd        : same shift (0, -1.25) step glide
  }

  set sub counts 2 {
    fl + tp1..tp10 + dm             : same shift (1.25, 0) step glide
    tp11..tp16 + cl + tb + eu1..eu6 : same rotate 11.25 about (-5.9375, -5.9375) bend -11.25 step glide
    eu7..eu8 + sn + bd              : same shift (0, -1.25) step glide
  }

  set sub counts 2 {
    fl + tp1..tp15 + dm            : same shift (1.25, 0) step glide
    tp16 + cl + tb + eu + sn1..sn3 : same rotate 11.25 about (-5.9375, -5.9375) bend -11.25 step glide
    sn4..sn9 + bd                  : same shift (0, -1.25) step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl4 + dm        : same shift (0.625, 0) step glide
    cl5..cl16 + tb + eu + sn1..sn8 : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    sn9 + bd                       : same shift (0, -0.625) step glide
  }

  set "②1" counts 1 {   # 直進
    fl + tp + cl1..cl4 + dm        : same shift (0.625, 0) step glide
    cl5..cl16 + tb + eu + sn1..sn8 : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    sn9 + bd                       : same shift (0, -0.625) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl9 + dm              : same shift (1.25, 0) step glide
    cl10..cl16 + tb + eu + sn + bd1..bd4 : same rotate 11.25 about (-5.9375, -5.9375) bend -11.25 step glide
    bd5..bd8                             : same shift (0, -1.25) step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl14 + dm       : same shift (0.625, 0) step glide
    cl15..cl16 + tb + eu + sn + bd : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl14            : same shift (0.625, 0) step glide
    cl15..cl16 + tb + eu + sn + bd : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    dm                             : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb1..tb3  : same shift (1.25, 0) step glide
    tb4..tb12 + eu + sn + bd : same rotate 11.25 about (-5.9375, -5.9375) bend -11.25 step glide
    dm                       : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set sub counts 1 {
    fl + tp + cl + tb1..tb8  : same shift (0.625, 0) step glide
    tb9..tb12 + eu + sn + bd : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
    dm                       : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
  }

  set "②2" counts 1 {   # 先頭が②角1でピンホイール
    fl1..fl5 + dm                  : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
    fl6..fl10 + tp + cl + tb1..tb8 : same shift (0.625, 0) step glide
    tb9..tb12 + eu + sn + bd       : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl1..fl5 + dm                  : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
    fl6..fl10 + tp + cl + tb + eu1 : same shift (0.625, 0) step glide
    eu2..eu8 + sn + bd             : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + dm            : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
    tp + cl + tb + eu1 : same shift (0.625, 0) step glide
    eu2..eu8 + sn + bd : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + dm                 : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
    tp + cl + tb + eu1..eu6 : same shift (0.625, 0) step glide
    eu7..eu8 + sn + bd      : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp5 + dm             : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
    tp6..tp16 + cl + tb + eu1..eu6 : same shift (0.625, 0) step glide
    eu7..eu8 + sn + bd             : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp5 + dm                  : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
    tp6..tp16 + cl + tb + eu + sn1..sn3 : same shift (0.625, 0) step glide
    sn4..sn9 + bd                       : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp10 + dm                  : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
    tp11..tp16 + cl + tb + eu + sn1..sn3 : same shift (0.625, 0) step glide
    sn4..sn9 + bd                        : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp10 + dm                  : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
    tp11..tp16 + cl + tb + eu + sn1..sn8 : same shift (0.625, 0) step glide
    sn9 + bd                             : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
  }

  set "②3" counts 1 {   # 最後尾が①角4を回り終える
    fl + tp1..tp15 + dm            : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
    tp16 + cl + tb + eu + sn1..sn8 : same shift (0.625, 0) step glide
    sn9 + bd                       : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp1..tp15 + dm                 : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
    tp16 + cl + tb + eu + sn + bd1..bd4 : same shift (0.625, 0) step glide
    bd5..bd8                            : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl4 + dm             : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
    cl5..cl16 + tb + eu + sn + bd1..bd4 : same shift (0.625, 0) step glide
    bd5..bd8                            : same rotate 5.625 about (-5.9375, -5.9375) bend -5.625 step glide
  }

  set sub counts 1 {
    fl + tp + cl1..cl4 + dm       : same rotate 5.625 about (5.9375, -5.9375) bend -5.625 step glide
    cl5..cl16 + tb + eu + sn + bd : same shift (0.625, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl9 + dm        : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    cl10..cl16 + tb + eu + sn + bd : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl14 + dm       : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    cl15..cl16 + tb + eu + sn + bd : same shift (1.25, 0) step glide
  }

  set "②4" counts 2 {   # 先頭が②角2でピンホイール
    fl + tp + cl + tb1..tb3 + dm : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    tb4..tb12 + eu + sn + bd     : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb1..tb8 + dm : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    tb9..tb12 + eu + sn + bd     : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb + eu1 + dm : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    eu2..eu8 + sn + bd           : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb + eu1..eu6 + dm : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    eu7..eu8 + sn + bd                : same shift (1.25, 0) step glide
  }

  set "②5" counts 2 {   # 直進
    fl + tp + cl + tb + eu + sn1..sn3 + dm : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    sn4..sn9 + bd                          : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb + eu + sn1..sn8 + dm : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    sn9 + bd                               : same shift (1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb + eu + sn + bd1..bd4 : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    bd5..bd8                               : same shift (1.25, 0) step glide
    dm                                     : same shift (-1.25, 0) step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb + eu + sn + bd : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
    dm                               : same shift (-1.25, 0) step glide
  }

  set "②6" counts 2 {   # 直進
    fl1..fl5 + dm                           : same shift (-1.25, 0) step glide
    fl6..fl10 + tp + cl + tb + eu + sn + bd : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + dm                     : same shift (-1.25, 0) step glide
    tp + cl + tb + eu + sn + bd : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp1..tp5 + dm                 : same shift (-1.25, 0) step glide
    tp6..tp16 + cl + tb + eu + sn + bd : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp1..tp10 + dm                 : same shift (-1.25, 0) step glide
    tp11..tp16 + cl + tb + eu + sn + bd : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set "②7" counts 2 {   # 最後尾が②角1を回り終える
    fl + tp1..tp15 + dm           : same shift (-1.25, 0) step glide
    tp16 + cl + tb + eu + sn + bd : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl4 + dm       : same shift (-1.25, 0) step glide
    cl5..cl16 + tb + eu + sn + bd : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl9 + dm        : same shift (-1.25, 0) step glide
    cl10..cl16 + tb + eu + sn + bd : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp + cl1..cl14 + dm       : same shift (-1.25, 0) step glide
    cl15..cl16 + tb + eu + sn + bd : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set "②8" counts 2 {   # 直進
    fl + tp + cl + tb1..tb3 + dm : same shift (-1.25, 0) step glide
    tb4..tb12 + eu + sn + bd     : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb1..tb8 + dm : same shift (-1.25, 0) step glide
    tb9..tb12 + eu + sn + bd     : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb + eu1 + dm : same shift (-1.25, 0) step glide
    eu2..eu8 + sn + bd           : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb + eu1..eu6 + dm : same shift (-1.25, 0) step glide
    eu7..eu8 + sn + bd                : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set "②9" counts 2 {   # 最後尾が②角2を回り終える
    fl + tp + cl + tb + eu + sn1..sn3 + dm : same shift (-1.25, 0) step glide
    sn4..sn9 + bd                          : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb + eu + sn1..sn8 + dm : same shift (-1.25, 0) step glide
    sn9 + bd                               : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set sub counts 2 {
    fl + tp + cl + tb + eu + sn + bd1..bd4 + dm : same shift (-1.25, 0) step glide
    bd5..bd8                                    : same rotate 11.25 about (5.9375, -5.9375) bend -11.25 step glide
  }

  set sub counts 2 {
    all : same shift (-1.25, 0) step glide
  }

  set "②Uターン" counts 48 {
    fl5 + fl10 + tp5 + tp10 + tp15 + cl4 + cl9 + cl14 + tb3 + tb8 + eu1 + eu6 + sn3 + sn8 + bd4       : follow (-14.0625, 2.1875) -> (-17.8125, 2.1875) -> (-17.893381, 2.198148) -> (-17.96875, 2.229367) -> (-18.033471, 2.279029) -> (-18.083133, 2.34375) -> (-18.114352, 2.419119) -> (-18.125, 2.5) -> (-18.114352, 2.580881) -> (-18.083133, 2.65625) -> (-18.033471, 2.720971) -> (-17.96875, 2.770633) -> (-17.893381, 2.801852) -> (-17.8125, 2.8125) -> (3.4375, 2.8125) spacing 1.25 assign keep step glide
    fl4 + fl9 + tp4 + tp9 + tp14 + cl3 + cl8 + cl13 + tb2 + tb7 + tb12 + eu5 + sn2 + sn7 + bd3 + bd8  : follow (-14.0625, 0.9375) -> (-17.8125, 0.9375) -> (-17.893381, 0.948148) -> (-17.96875, 0.979367) -> (-18.033471, 1.029029) -> (-18.083133, 1.09375) -> (-18.114352, 1.169119) -> (-18.125, 1.25) -> (-18.114352, 1.330881) -> (-18.083133, 1.40625) -> (-18.033471, 1.470971) -> (-17.96875, 1.520633) -> (-17.893381, 1.551852) -> (-17.8125, 1.5625) -> (3.4375, 1.5625) spacing 1.25 assign keep step glide
    fl3 + fl8 + tp3 + tp8 + tp13 + cl2 + cl7 + cl12 + tb1 + tb6 + tb11 + eu4 + sn1 + sn6 + bd2 + bd7  : follow (-14.0625, -0.3125) -> (-17.8125, -0.3125) -> (-17.893381, -0.301852) -> (-17.96875, -0.270633) -> (-18.033471, -0.220971) -> (-18.083133, -0.15625) -> (-18.114352, -0.080881) -> (-18.125, 0) -> (-18.114352, 0.080881) -> (-18.083133, 0.15625) -> (-18.033471, 0.220971) -> (-17.96875, 0.270633) -> (-17.893381, 0.301852) -> (-17.8125, 0.3125) -> (3.4375, 0.3125) spacing 1.25 assign keep step glide
    fl2 + fl7 + tp2 + tp7 + tp12 + cl1 + cl6 + cl11 + cl16 + tb5 + tb10 + eu3 + eu8 + sn5 + bd1 + bd6 : follow (-14.0625, -1.5625) -> (-17.8125, -1.5625) -> (-17.893381, -1.551852) -> (-17.96875, -1.520633) -> (-18.033471, -1.470971) -> (-18.083133, -1.40625) -> (-18.114352, -1.330881) -> (-18.125, -1.25) -> (-18.114352, -1.169119) -> (-18.083133, -1.09375) -> (-18.033471, -1.029029) -> (-17.96875, -0.979367) -> (-17.893381, -0.948148) -> (-17.8125, -0.9375) -> (3.4375, -0.9375) spacing 1.25 assign keep step glide
    fl1 + fl6 + tp1 + tp6 + tp11 + tp16 + cl5 + cl10 + cl15 + tb4 + tb9 + eu2 + eu7 + sn4 + sn9 + bd5 : follow (-14.0625, -2.8125) -> (-17.8125, -2.8125) -> (-17.893381, -2.801852) -> (-17.96875, -2.770633) -> (-18.033471, -2.720971) -> (-18.083133, -2.65625) -> (-18.114352, -2.580881) -> (-18.125, -2.5) -> (-18.114352, -2.419119) -> (-18.083133, -2.34375) -> (-18.033471, -2.279029) -> (-17.96875, -2.229367) -> (-17.893381, -2.198148) -> (-17.8125, -2.1875) -> (3.4375, -2.1875) spacing 1.25 assign keep step glide
    dm                                                                                                : follow (-16.5625, -0.3125) -> (-17.8125, -0.3125) -> (-17.893381, -0.301852) -> (-17.96875, -0.270633) -> (-18.033471, -0.220971) -> (-18.083133, -0.15625) -> (-18.114352, -0.080881) -> (-18.125, 0) -> (-18.114352, 0.080881) -> (-18.083133, 0.15625) -> (-18.033471, 0.220971) -> (-17.96875, 0.270633) -> (-17.893381, 0.301852) -> (-17.8125, 0.3125) -> (3.4375, 0.3125) -> (5.9375, 0.3125) spacing 1.25 assign keep step glide
  }

  set "③客席へ向き直る" counts 24 {
    all : same rotate -90 about (-4.6875, 0.3125) bend 90 step glide
  }

  set "③足踏み32歩" hold 32 mark {
    all : face front
  }
}
`},{file:"snare.jk",src:`# スネアライン — 楽譜（part）つきの例
# 7人のスネアが、くさび形 → 横一列 → 弧 と動きながら、8小節の譜面を叩く
show "スネアライン" {
  field gym
  tempo 140

  section sn "スネア" 7 instrument snare color "#ff9f43"

  set 1 hold 8 {
    sn : poly (-6, -10) -> (0, -3) -> (6, -10)
  }

  set 2 counts 20 {
    sn : line (-8, 4) -> (8, 4)
  }

  set 3 counts 20 {
    sn : arc (0, -2) radius 9 from 200 to 340
  }

  # 全員で同じ譜面（R/L = アクセント付きの右手/左手、小文字は普通の強さ）
  part "スネアソロ" for sn {
    meter 4/4
    start 0
    # 1: 8分音符の基本
    8: R l r l R l r l |
    # 2: 16分音符とアクセント（^ は強いアクセント）
    16: ^R r l r R r l r ^L r l r R l r l |
    # 3: フラム(f)とダブル(d)
    8: fR l dr l fL r dl r |
    # 4: 3連符
    8: 3[ R l r ] 3[ L r l ] 3[ R l r ] 3[ L r l ] |
    # 5: スティック打ち(x) + 16分
    8: xR xl xr xl 16: R r l r R r l r |
    # 6: 休符・タイ・両手
    4: R 8: - r l 16: R r l r 8: B |
    # 7: バズ（z）ロール
    4: zR ~ zL ~ |
    # 8: 決め
    16: ^B - - - ^B - - - 8: ^B - 4: ^B |
  }
}
`},{file:"stage.jk",src:`# 陣形 サンプル: ステージ（既定は間口16m × 奥行10m、両袖4m）
#   原点 = 舞台前端の中央、+x = 上手、+y = 奥。|x| が間口の半分を超えると袖
show "ステージマーチング — 光の行進" {
  field stage            # 大きさを変えるなら: field stage 18 x 12 wings 5
  tempo 112

  section tp  "トランペット" 6  color "#ffd23f"
  section tb  "トロンボーン" 4  color "#ee5253"
  section ww  "木管"         8  color "#48dbfb"
  section pc  "打楽器"       4  color "#c8d6e5"

  # 1: 袖でスタンバイ（金管は上手袖、木管は下手袖、打楽器は奥に置いておく）
  set 1 hold 4 {
    tp + tb : block (KAMIWING, 5) cols 2 spacing 1.4 rows 1.4
    ww      : block (SHIMOWING, 5) cols 2 spacing 1.4 rows 1.4
    pc      : line (shimo(3), 9) -> (kami(3), 9)
  }

  # 2: 両袖から登場して横一列
  set 2 counts 16 {
    tp + tb : line (kami(0.3), 5) -> (kami(7.5), 5)
    ww      : line (shimo(0.5), 3) -> (shimo(7.5), 3)
  }

  # 3: 前に向かって開く弧（打楽器を囲む）
  set 3 counts 16 {
    tp + tb + ww : arc (0, 8.5) radius 6.5 from 200 to 340
  }

  # 4: 弧を少しずつ前へ（客席に迫る）
  set 4 counts 8 {
    tp + tb + ww : same shift (0, 1.5)
  }

  # 5: 締め。舞台前端から1mに一列、打楽器は中央奥
  set 5 counts 16 hold 8 {
    tp + tb + ww : line (shimo(7), 1.2) -> (kami(7), 1.2)
    pc           : line (shimo(2), 4) -> (kami(2), 4)
  }
}
`}];