//! フロア／ライン（床の印）: ショーに保存される「線・四角・円・点・文字・斜線」の一覧。
//!
//! 書き方（show の中。日本語の別名も使える）:
//!   floor {
//!     frame                              # 30m の枠（フロアの大きさに追従）
//!     square 20 at (0, 0) color "#fff" width 0.09 style solid label on
//!     rect 24 x 18 at (3, 2)
//!     cross                              # センター十字
//!     points 5                           # 5m ポイント（小さな十字）
//!     grid step                          # 1歩ごとの格子 / grid 1 は 1m ごと
//!     line (-15, 0) -> (15, 0) style dash
//!     circle 3 at (0, 0)
//!     point (5, 5)
//!     text "審査員席" at (0, -17) size 1.2
//!     hatch (-15, -15) -> (-10, -10)     # 斜線エリア
//!   }
//! floor を書かなければ、会場（gym / floor / stage / football）ごとの標準の印になる。
//! 座標・長さは会場の単位（football は歩、ほかは m）。太さ width は m。
use crate::field::{Field, FieldKind, BSL};
use crate::output::{js, num};
use crate::syntax::fmt_num;

/// 書かれたとおりの印（省略は None）
#[derive(Debug, Clone, Default)]
pub struct MarkAst {
    pub kind: String,
    pub name: Option<String>,
    pub color: Option<String>,
    pub width: Option<f64>,
    pub style: Option<String>,
    pub label: Option<bool>,
    pub hidden: bool,
    pub locked: bool,
    pub outside: Option<bool>,
    pub at: Option<(f64, f64)>,
    pub a: Option<(f64, f64)>,
    pub b: Option<(f64, f64)>,
    pub w: Option<f64>,
    pub d: Option<f64>,
    pub r: Option<f64>,
    pub step: Option<f64>,
    pub size: Option<f64>,
    pub gap: Option<f64>,
    pub text: Option<String>,
    pub note: Vec<String>,
    pub tail: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub struct FloorAst {
    /// size W x D（フロアの大きさ。field の大きさより優先）
    pub size: Option<(f64, f64)>,
    pub marks: Vec<MarkAst>,
}

/// 既定値を埋めた印
#[derive(Debug, Clone, Default)]
pub struct Mark {
    pub kind: String,
    pub name: Option<String>,
    pub color: String,
    pub width: f64,
    pub style: String,
    pub label: bool,
    pub visible: bool,
    pub locked: bool,
    pub outside: bool,
    pub at: (f64, f64),
    pub a: (f64, f64),
    pub b: (f64, f64),
    pub w: f64,
    pub d: f64,
    pub r: f64,
    pub step: f64,
    pub stride: bool,
    pub size: f64,
    pub gap: f64,
    pub text: String,
}

pub const KINDS: [&str; 11] = ["frame", "rect", "cross", "points", "grid", "line", "circle", "point", "text", "hatch", "venue"];

/// 日本語の別名 → 正式名
pub fn kind_alias(s: &str) -> Option<&'static str> {
    Some(match s {
        "frame" | "枠" | "フロア枠" => "frame",
        "square" | "正方形" => "square",
        "rect" | "四角" | "長方形" => "rect",
        "cross" | "十字" | "センター十字" => "cross",
        "points" | "ポイント" | "ポイント格子" => "points",
        "grid" | "格子" => "grid",
        "line" | "線" => "line",
        "circle" | "円" => "circle",
        "point" | "点" => "point",
        "text" | "文字" => "text",
        "hatch" | "斜線" => "hatch",
        "venue" | "会場" => "venue",
        _ => return None,
    })
}

/// エリア（演技フロア）: (x0, x1, y0, y1)
pub fn area(f: &Field) -> (f64, f64, f64, f64) {
    match &f.kind {
        FieldKind::Football { .. } => (-96.0, 96.0, 0.0, BSL),
        FieldKind::Floor { w, d } => (-w / 2.0, w / 2.0, 0.0, *d),
        FieldKind::Gym { w, d } => (-w / 2.0, w / 2.0, -d / 2.0, d / 2.0),
        FieldKind::Stage { w, d, .. } => (-w / 2.0, w / 2.0, 0.0, *d),
    }
}

/// 部屋全体（体育館は壁まで・舞台は袖まで）: (x0, x1, y0, y1)
pub fn room(f: &Field) -> (f64, f64, f64, f64) {
    let a = area(f);
    match &f.kind {
        FieldKind::Gym { .. } => (a.0 - crate::field::GYM_MARGIN, a.1 + crate::field::GYM_MARGIN, a.2 - crate::field::GYM_MARGIN, a.3 + crate::field::GYM_MARGIN),
        FieldKind::Stage { wing, .. } => (a.0 - wing, a.1 + wing, a.2, a.3),
        _ => a,
    }
}

fn center(f: &Field) -> (f64, f64) {
    let a = area(f);
    ((a.0 + a.1) / 2.0, (a.2 + a.3) / 2.0)
}

fn mk(kind: &str) -> MarkAst {
    MarkAst { kind: kind.into(), ..Default::default() }
}

/// 会場ごとの標準の印（floor を書かなかったときと同じ見た目）
pub fn default_marks(f: &Field) -> Vec<MarkAst> {
    let mut v = vec![];
    let grid1 = || MarkAst { hidden: true, step: Some(1.0), ..mk("grid") };
    match &f.kind {
        FieldKind::Gym { w, d } => {
            v.push(mk("frame"));
            if *w >= 22.0 && *d >= 22.0 {
                v.push(MarkAst { w: Some(20.0), d: Some(20.0), ..mk("rect") });
            }
            v.push(mk("cross"));
            v.push(mk("points"));
            v.push(mk("grid"));
            v.push(grid1());
        }
        FieldKind::Floor { d, .. } => {
            v.push(mk("frame"));
            v.push(MarkAst { a: Some((0.0, 0.0)), b: Some((0.0, *d)), width: Some(0.05), ..mk("line") });
            v.push(mk("points"));
            v.push(mk("grid"));
            v.push(grid1());
        }
        FieldKind::Stage { .. } => {
            v.push(mk("venue"));
            v.push(mk("points"));
            v.push(mk("grid"));
            v.push(grid1());
        }
        FieldKind::Football { .. } => {
            v.push(mk("venue"));
            v.push(mk("points"));
            v.push(mk("grid"));
        }
    }
    v
}

fn default_color(kind: &str) -> &'static str {
    if kind == "hatch" {
        "#ffd23f"
    } else {
        "#ffffff"
    }
}

fn default_width(kind: &str) -> f64 {
    match kind {
        "points" | "point" => 0.075,
        "grid" => 0.02,
        "hatch" => 0.04,
        _ => 0.09,
    }
}

/// 書かれた印 → 既定値を埋めた印
pub fn resolve(m: &MarkAst, f: &Field) -> Mark {
    let c = center(f);
    let fb = f.is_football();
    let unit = if fb { 8.0 } else { 5.0 };
    let kind = m.kind.as_str();
    let stride = kind == "grid" && m.step.is_none();
    let step = match (kind, m.step) {
        ("grid", None) => f.stride_m / f.unit_m,
        ("grid", Some(s)) => s,
        ("points", s) => s.unwrap_or(unit),
        (_, s) => s.unwrap_or(0.0),
    };
    Mark {
        kind: kind.into(),
        name: m.name.clone(),
        color: m.color.clone().unwrap_or_else(|| default_color(kind).into()),
        width: m.width.unwrap_or_else(|| default_width(kind)),
        style: m.style.clone().unwrap_or_else(|| "solid".into()),
        label: m.label.unwrap_or(kind == "points"),
        visible: !m.hidden,
        locked: m.locked,
        outside: m.outside.unwrap_or(kind == "grid" || kind == "points"),
        at: m.at.unwrap_or(c),
        a: m.a.unwrap_or((0.0, 0.0)),
        b: m.b.unwrap_or((0.0, 0.0)),
        w: m.w.unwrap_or(0.0),
        d: m.d.unwrap_or(0.0),
        r: m.r.unwrap_or(0.0),
        step,
        stride,
        size: m.size.unwrap_or(if fb { 1.8 } else { 1.0 }),
        gap: m.gap.unwrap_or(if fb { 1.0 } else { 0.6 }),
        text: m.text.clone().unwrap_or_default(),
    }
}

pub fn resolve_all(ast: &Option<FloorAst>, f: &Field) -> Vec<Mark> {
    match ast {
        Some(fl) => fl.marks.iter().map(|m| resolve(m, f)).collect(),
        None => default_marks(f).iter().map(|m| resolve(m, f)).collect(),
    }
}

fn p2(p: (f64, f64)) -> String {
    format!("[{},{}]", num(p.0), num(p.1))
}

/// データ JSON（出力に入る）の 1 件
pub fn mark_json(m: &Mark) -> String {
    let mut s = format!(
        "{{\"kind\":{},\"name\":{},\"color\":{},\"width\":{},\"style\":{},\"label\":{},\"visible\":{},\"locked\":{},\"outside\":{}",
        js(&m.kind),
        m.name.as_ref().map(|x| js(x)).unwrap_or_else(|| "null".into()),
        js(&m.color),
        num(m.width),
        js(&m.style),
        m.label,
        m.visible,
        m.locked,
        m.outside
    );
    match m.kind.as_str() {
        "rect" => s += &format!(",\"at\":{},\"w\":{},\"d\":{}", p2(m.at), num(m.w), num(m.d)),
        "cross" | "point" => s += &format!(",\"at\":{}", p2(m.at)),
        "points" => s += &format!(",\"step\":{}", num(m.step)),
        "grid" => s += &format!(",\"step\":{},\"stride\":{}", num(m.step), m.stride),
        "line" => s += &format!(",\"a\":{},\"b\":{}", p2(m.a), p2(m.b)),
        "circle" => s += &format!(",\"at\":{},\"r\":{}", p2(m.at), num(m.r)),
        "text" => s += &format!(",\"at\":{},\"text\":{},\"size\":{}", p2(m.at), js(&m.text), num(m.size)),
        "hatch" => s += &format!(",\"a\":{},\"b\":{},\"gap\":{}", p2(m.a), p2(m.b), num(m.gap)),
        _ => {}
    }
    s + "}"
}

fn r4(r: (f64, f64, f64, f64)) -> String {
    format!("{{\"x0\":{},\"x1\":{},\"y0\":{},\"y1\":{}}}", num(r.0), num(r.1), num(r.2), num(r.3))
}

/// field の JSON に足す部分（`,"area":…,"room":…,"custom":…,"marks":[…]`）
pub fn field_tail(f: &Field) -> String {
    format!(
        ",\"area\":{},\"room\":{},\"custom\":{},\"marks\":[{}]",
        r4(area(f)),
        r4(room(f)),
        f.custom,
        f.marks.iter().map(mark_json).collect::<Vec<_>>().join(",")
    )
}

// ---------------- 編集モデル（model JSON）----------------

fn on(v: &Option<f64>) -> String {
    v.map(fmt_num).unwrap_or_else(|| "null".into())
}
fn op(v: &Option<(f64, f64)>) -> String {
    v.map(|p| format!("[{},{}]", fmt_num(p.0), fmt_num(p.1))).unwrap_or_else(|| "null".into())
}
fn os(v: &Option<String>) -> String {
    v.as_ref().map(|x| js(x)).unwrap_or_else(|| "null".into())
}
fn ob(v: &Option<bool>) -> String {
    v.map(|b| b.to_string()).unwrap_or_else(|| "null".into())
}

pub fn ast_json(m: &MarkAst) -> String {
    format!(
        "{{\"kind\":{},\"name\":{},\"color\":{},\"width\":{},\"style\":{},\"label\":{},\"hidden\":{},\"locked\":{},\"outside\":{},\"at\":{},\"a\":{},\"b\":{},\"w\":{},\"d\":{},\"r\":{},\"step\":{},\"size\":{},\"gap\":{},\"text\":{},\"note\":[{}],\"tail\":{}}}",
        js(&m.kind),
        os(&m.name),
        os(&m.color),
        on(&m.width),
        os(&m.style),
        ob(&m.label),
        m.hidden,
        m.locked,
        ob(&m.outside),
        op(&m.at),
        op(&m.a),
        op(&m.b),
        on(&m.w),
        on(&m.d),
        on(&m.r),
        on(&m.step),
        on(&m.size),
        on(&m.gap),
        os(&m.text),
        m.note.iter().map(|x| js(x)).collect::<Vec<_>>().join(","),
        os(&m.tail)
    )
}

pub fn floor_json(f: &Option<FloorAst>) -> String {
    match f {
        None => "null".into(),
        Some(fl) => format!(
            "{{\"size\":{},\"marks\":[{}]}}",
            fl.size.map(|(w, d)| format!("[{},{}]", fmt_num(w), fmt_num(d))).unwrap_or_else(|| "null".into()),
            fl.marks.iter().map(ast_json).collect::<Vec<_>>().join(",")
        ),
    }
}
