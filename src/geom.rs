//! 隊形図形 → 座標、変形、自動割り当て（ハンガリアン法）

pub type P = (f64, f64);

pub fn line(a: P, b: P, n: usize) -> Vec<P> {
    if n == 1 {
        return vec![((a.0 + b.0) / 2.0, (a.1 + b.1) / 2.0)];
    }
    (0..n)
        .map(|i| {
            let t = i as f64 / (n - 1) as f64;
            (a.0 + (b.0 - a.0) * t, a.1 + (b.1 - a.1) * t)
        })
        .collect()
}

/// 角度は度。0°=+x（サイド2方向）、90°=+y（奥）、反時計回り
pub fn arc(c: P, r: f64, a1: f64, a2: f64, n: usize) -> Vec<P> {
    (0..n)
        .map(|i| {
            let t = if n == 1 { 0.5 } else { i as f64 / (n - 1) as f64 };
            let a = (a1 + (a2 - a1) * t).to_radians();
            (c.0 + r * a.cos(), c.1 + r * a.sin())
        })
        .collect()
}

pub fn circle(c: P, r: f64, start: f64, n: usize) -> Vec<P> {
    (0..n)
        .map(|i| {
            let a = (start + 360.0 * i as f64 / n as f64).to_radians();
            (c.0 + r * a.cos(), c.1 + r * a.sin())
        })
        .collect()
}

/// 前列（客席側）の左から順に詰める。端数の列は中央寄せ
pub fn block(c: P, cols: usize, sp: f64, rsp: f64, n: usize) -> Vec<P> {
    let cols = cols.max(1);
    let rows = n.div_ceil(cols);
    let mut v = Vec::with_capacity(n);
    for k in 0..rows {
        let cnt = cols.min(n - k * cols);
        let y = c.1 + (k as f64 - (rows - 1) as f64 / 2.0) * rsp;
        for j in 0..cnt {
            let x = c.0 + (j as f64 - (cnt - 1) as f64 / 2.0) * sp;
            v.push((x, y));
        }
    }
    v
}

/// 折れ線上に等間隔で n 点（両端を含む）
pub fn resample(pts: &[P], n: usize) -> Vec<P> {
    if pts.len() == 1 {
        return vec![pts[0]; n];
    }
    let mut cum = vec![0.0];
    for w in pts.windows(2) {
        let d = ((w[1].0 - w[0].0).powi(2) + (w[1].1 - w[0].1).powi(2)).sqrt();
        cum.push(cum.last().unwrap() + d);
    }
    let total = *cum.last().unwrap();
    (0..n)
        .map(|i| {
            let target = if n == 1 { total / 2.0 } else { total * i as f64 / (n - 1) as f64 };
            let mut j = cum.partition_point(|&c| c < target).max(1).min(pts.len() - 1);
            while j > 1 && cum[j - 1] > target {
                j -= 1;
            }
            let seg = cum[j] - cum[j - 1];
            let t = if seg > 0.0 { (target - cum[j - 1]) / seg } else { 0.0 };
            let (a, b) = (pts[j - 1], pts[j]);
            (a.0 + (b.0 - a.0) * t, a.1 + (b.1 - a.1) * t)
        })
        .collect()
}

/// 通過点を滑らかに結ぶ曲線（Catmull-Rom）上に等間隔で n 点
pub fn curve(pts: &[P], n: usize) -> Vec<P> {
    if pts.len() < 3 {
        return resample(pts, n);
    }
    let m = pts.len();
    let g = |i: isize| -> P {
        if i < 0 {
            (2.0 * pts[0].0 - pts[1].0, 2.0 * pts[0].1 - pts[1].1)
        } else if i as usize >= m {
            (2.0 * pts[m - 1].0 - pts[m - 2].0, 2.0 * pts[m - 1].1 - pts[m - 2].1)
        } else {
            pts[i as usize]
        }
    };
    let mut dense = vec![];
    const K: usize = 200;
    for s in 0..m - 1 {
        let (p0, p1, p2, p3) = (g(s as isize - 1), g(s as isize), g(s as isize + 1), g(s as isize + 2));
        for k in 0..K {
            let t = k as f64 / K as f64;
            let (t2, t3) = (t * t, t * t * t);
            let f = |a: f64, b: f64, c: f64, d: f64| {
                0.5 * (2.0 * b + (-a + c) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t2 + (-a + 3.0 * b - 3.0 * c + d) * t3)
            };
            dense.push((f(p0.0, p1.0, p2.0, p3.0), f(p0.1, p1.1, p2.1, p3.1)));
        }
    }
    dense.push(pts[m - 1]);
    resample(&dense, n)
}


/// 閉じた折れ線（最後の点から最初の点へ戻る）の周上に等間隔で n 点（重複なし）
pub fn resample_closed(pts: &[P], n: usize) -> Vec<P> {
    if pts.len() == 1 {
        return vec![pts[0]; n];
    }
    let mut ring = pts.to_vec();
    ring.push(pts[0]);
    let mut cum = vec![0.0];
    for w in ring.windows(2) {
        let d = ((w[1].0 - w[0].0).powi(2) + (w[1].1 - w[0].1).powi(2)).sqrt();
        cum.push(cum.last().unwrap() + d);
    }
    let total = *cum.last().unwrap();
    (0..n)
        .map(|i| {
            let target = total * i as f64 / n as f64;
            let mut j = cum.partition_point(|&c| c < target).max(1).min(ring.len() - 1);
            while j > 1 && cum[j - 1] > target {
                j -= 1;
            }
            let seg = cum[j] - cum[j - 1];
            let t = if seg > 0.0 { (target - cum[j - 1]) / seg } else { 0.0 };
            let (a, b) = (ring[j - 1], ring[j]);
            (a.0 + (b.0 - a.0) * t, a.1 + (b.1 - a.1) * t)
        })
        .collect()
}

/// ベジェ曲線（3次。点は 3n+1 個）上に弧長で等間隔で n 点
pub fn bezier(pts: &[P], n: usize) -> Option<Vec<P>> {
    if pts.len() < 4 || (pts.len() - 1) % 3 != 0 {
        return None;
    }
    const K: usize = 200;
    let mut dense = vec![];
    for s in 0..(pts.len() - 1) / 3 {
        let (p0, p1, p2, p3) = (pts[3 * s], pts[3 * s + 1], pts[3 * s + 2], pts[3 * s + 3]);
        for k in 0..K {
            let t = k as f64 / K as f64;
            let u = 1.0 - t;
            let (a, b, c, d) = (u * u * u, 3.0 * u * u * t, 3.0 * u * t * t, t * t * t);
            dense.push((a * p0.0 + b * p1.0 + c * p2.0 + d * p3.0, a * p0.1 + b * p1.1 + c * p2.1 + d * p3.1));
        }
    }
    dense.push(pts[pts.len() - 1]);
    Some(resample(&dense, n))
}

/// 渦巻き（アルキメデス）。中心 c、半径 r0 → r1、turns 回転、start 度から（反時計回りが正）
pub fn spiral(c: P, r0: f64, r1: f64, turns: f64, start: f64, n: usize) -> Vec<P> {
    let m = (400.0f64).max(200.0 * turns.abs().ceil()) as usize;
    let dense: Vec<P> = (0..=m)
        .map(|i| {
            let t = i as f64 / m as f64;
            let r = r0 + (r1 - r0) * t;
            let a = (start + 360.0 * turns * t).to_radians();
            (c.0 + r * a.cos(), c.1 + r * a.sin())
        })
        .collect();
    resample(&dense, n)
}

/// だ円の周上に等間隔（弧長）で n 点。start 度から反時計回りに1周
pub fn oval(c: P, rx: f64, ry: f64, start: f64, n: usize) -> Vec<P> {
    const M: usize = 720;
    let dense: Vec<P> = (0..M)
        .map(|i| {
            let a = (start + 360.0 * i as f64 / M as f64).to_radians();
            (c.0 + rx * a.cos(), c.1 + ry * a.sin())
        })
        .collect();
    resample_closed(&dense, n)
}

fn seg_dist(p: P, a: P, b: P) -> f64 {
    let (dx, dy) = (b.0 - a.0, b.1 - a.1);
    let l2 = dx * dx + dy * dy;
    let t = if l2 > 0.0 { (((p.0 - a.0) * dx + (p.1 - a.1) * dy) / l2).clamp(0.0, 1.0) } else { 0.0 };
    dist(p, (a.0 + dx * t, a.1 + dy * t))
}

/// 点が閉じた多角形の内側か、縁の上にあるか
pub fn in_poly(p: P, poly: &[P]) -> bool {
    let m = poly.len();
    let mut inside = false;
    for i in 0..m {
        let (a, b) = (poly[i], poly[(i + 1) % m]);
        if seg_dist(p, a, b) < 1e-9 {
            return true;
        }
        if (a.1 > p.1) != (b.1 > p.1) && p.0 < (b.0 - a.0) * (p.1 - a.1) / (b.1 - a.1) + a.0 {
            inside = !inside;
        }
    }
    inside
}

pub fn poly_area(poly: &[P]) -> f64 {
    let m = poly.len();
    let mut a = 0.0;
    for i in 0..m {
        let (p, q) = (poly[i], poly[(i + 1) % m]);
        a += p.0 * q.1 - q.0 * p.1;
    }
    a.abs() / 2.0
}

/// 閉じた輪郭の中の格子点（外接長方形の中央に合わせた間隔 s の格子。縁の上も含む）。行（下から上）→ 列（左から右）の順
pub fn fill_lattice(poly: &[P], s: f64) -> Vec<P> {
    let (mut x0, mut x1, mut y0, mut y1) = (f64::INFINITY, f64::NEG_INFINITY, f64::INFINITY, f64::NEG_INFINITY);
    for p in poly {
        x0 = x0.min(p.0);
        x1 = x1.max(p.0);
        y0 = y0.min(p.1);
        y1 = y1.max(p.1);
    }
    let nx = ((x1 - x0) / s + 1e-9).floor() as usize + 1;
    let ny = ((y1 - y0) / s + 1e-9).floor() as usize + 1;
    let ox = x0 + ((x1 - x0) - (nx - 1) as f64 * s) / 2.0;
    let oy = y0 + ((y1 - y0) - (ny - 1) as f64 * s) / 2.0;
    let mut v = vec![];
    for j in 0..ny {
        for i in 0..nx {
            let p = (ox + i as f64 * s, oy + j as f64 * s);
            if in_poly(p, poly) {
                v.push(p);
            }
        }
    }
    v
}

/// 塗りつぶし: 輪郭 poly の内側に n 点。spacing があればその間隔の格子（足りなければ間隔を詰める）、なければ人数ぴったりになる最大の間隔
pub fn fill(poly: &[P], spacing: Option<f64>, n: usize) -> Result<Vec<P>, String> {
    if poly.len() < 3 {
        return Err("fill は3点以上の輪郭が必要です".into());
    }
    let area = poly_area(poly);
    if area <= 1e-9 {
        return Err("fill の輪郭が閉じた面になっていません（3点が一直線です）".into());
    }
    if let Some(s) = spacing {
        if s <= 0.0 {
            return Err("fill の spacing は正の数にしてください".into());
        }
    }
    let mut s = spacing.unwrap_or_else(|| (area / n.max(1) as f64).sqrt() * 1.2);
    let mut pts = fill_lattice(poly, s);
    let mut tries = 0;
    while pts.len() < n {
        s *= 0.995;
        pts = fill_lattice(poly, s);
        tries += 1;
        if tries > 4000 || s < 1e-3 {
            return Err("fill: 輪郭が小さすぎて人数ぶんの位置が取れません".into());
        }
    }
    if pts.len() > n {
        let c = centroid(&pts);
        let mut idx: Vec<usize> = (0..pts.len()).collect();
        idx.sort_by(|&a, &b| dist(pts[a], c).partial_cmp(&dist(pts[b], c)).unwrap().then(a.cmp(&b)));
        let mut keep: Vec<usize> = idx[..n].to_vec();
        keep.sort();
        pts = keep.iter().map(|&i| pts[i]).collect();
    }
    Ok(pts)
}

pub fn centroid(v: &[P]) -> P {
    let n = v.len().max(1) as f64;
    (v.iter().map(|p| p.0).sum::<f64>() / n, v.iter().map(|p| p.1).sum::<f64>() / n)
}

pub fn rotate(v: &mut [P], deg: f64, about: P) {
    let (s, c) = deg.to_radians().sin_cos();
    for p in v.iter_mut() {
        let (dx, dy) = (p.0 - about.0, p.1 - about.1);
        *p = (about.0 + dx * c - dy * s, about.1 + dx * s + dy * c);
    }
}

pub fn dist(a: P, b: P) -> f64 {
    ((a.0 - b.0).powi(2) + (a.1 - b.1).powi(2)).sqrt()
}

/// 最小コスト完全マッチング（n×n）。戻り値 r[i] = 行 i に割り当てた列
pub fn hungarian(cost: &[Vec<f64>]) -> Vec<usize> {
    let n = cost.len();
    let inf = f64::INFINITY;
    let mut u = vec![0.0; n + 1];
    let mut v = vec![0.0; n + 1];
    let mut p = vec![0usize; n + 1];
    let mut way = vec![0usize; n + 1];
    for i in 1..=n {
        p[0] = i;
        let mut j0 = 0usize;
        let mut minv = vec![inf; n + 1];
        let mut used = vec![false; n + 1];
        loop {
            used[j0] = true;
            let i0 = p[j0];
            let mut delta = inf;
            let mut j1 = 0;
            for j in 1..=n {
                if !used[j] {
                    let cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
                    if cur < minv[j] {
                        minv[j] = cur;
                        way[j] = j0;
                    }
                    if minv[j] < delta {
                        delta = minv[j];
                        j1 = j;
                    }
                }
            }
            for j in 0..=n {
                if used[j] {
                    u[p[j]] += delta;
                    v[j] -= delta;
                } else {
                    minv[j] -= delta;
                }
            }
            j0 = j1;
            if p[j0] == 0 {
                break;
            }
        }
        loop {
            let j1 = way[j0];
            p[j0] = p[j1];
            j0 = j1;
            if j0 == 0 {
                break;
            }
        }
    }
    let mut ans = vec![0; n];
    for j in 1..=n {
        if p[j] != 0 {
            ans[p[j] - 1] = j - 1;
        }
    }
    ans
}

/// 移動距離の合計が最小になる割り当て（直線経路が交差しない）。
/// 同点のときは移動の大きい人が出ないほうを選ぶ。
pub fn assign(from: &[P], to: &[P]) -> Vec<usize> {
    let cost: Vec<Vec<f64>> = from
        .iter()
        .map(|a| {
            to.iter()
                .map(|b| {
                    let d = dist(*a, *b);
                    d + 1e-6 * d * d
                })
                .collect()
        })
        .collect();
    hungarian(&cost)
}

/// 1人分の動き: 区間 [w, e]（セット内のカウント）で a → b へ。bend ≠ 0 なら円弧の経路
/// bend（度）: 正 = 進行方向の左側にふくらむ、負 = 右側にふくらむ
#[derive(Clone, Copy, Debug)]
pub struct Mv<'a> {
    pub a: P,
    pub b: P,
    pub w: f64,
    pub e: f64,
    pub bend: f64,
    /// 折れ線の経路（フォロー・ザ・リーダーなど）。始点 a・終点 b を含む。あれば bend より優先
    pub route: Option<&'a [P]>,
}

/// 外接矩形どうしが cl 以上離れているか（そうなら最接近距離も cl 以上）
pub fn bbox_far(a: &(f64, f64, f64, f64), b: &(f64, f64, f64, f64), cl: f64) -> bool {
    a.1 + cl <= b.0 || b.1 + cl <= a.0 || a.3 + cl <= b.2 || b.3 + cl <= a.2
}

/// 外接矩形が cl 未満まで近い組 (a, b)（a < b）だけを昇順で返す。人数が多いときは x 方向に整列して走査し、全組は調べない
pub fn near_pairs(bbs: &[(f64, f64, f64, f64)], cl: f64) -> Vec<(usize, usize)> {
    let n = bbs.len();
    let mut out = vec![];
    if n < 24 {
        for a in 0..n {
            for b in a + 1..n {
                if !bbox_far(&bbs[a], &bbs[b], cl) {
                    out.push((a, b));
                }
            }
        }
        return out;
    }
    let mut ord: Vec<usize> = (0..n).collect();
    ord.sort_by(|&x, &y| bbs[x].0.partial_cmp(&bbs[y].0).unwrap_or(std::cmp::Ordering::Equal).then(x.cmp(&y)));
    for u in 0..n {
        let a = ord[u];
        let p = bbs[a];
        let lim = p.1 + cl;
        for &b in &ord[u + 1..] {
            let q = bbs[b];
            if lim <= q.0 {
                break;
            }
            if p.3 + cl <= q.2 || q.3 + cl <= p.2 || q.1 + cl <= p.0 {
                continue;
            }
            out.push(if a < b { (a, b) } else { (b, a) });
        }
    }
    out.sort_unstable();
    out
}

/// 折れ線の長さ
pub fn poly_len(r: &[P]) -> f64 {
    r.windows(2).map(|w| dist(w[0], w[1])).sum()
}

/// 折れ線上を割合 u（0〜1、長さ基準）だけ進んだ位置
pub fn poly_at(r: &[P], u: f64) -> P {
    let total = poly_len(r);
    if r.len() < 2 || total < 1e-12 {
        return *r.last().unwrap_or(&(0.0, 0.0));
    }
    let mut left = total * u.clamp(0.0, 1.0);
    for w in r.windows(2) {
        let d = dist(w[0], w[1]);
        if left <= d {
            let t = if d > 0.0 { left / d } else { 0.0 };
            return (w[0].0 + (w[1].0 - w[0].0) * t, w[0].1 + (w[1].1 - w[0].1) * t);
        }
        left -= d;
    }
    *r.last().unwrap()
}

/// 折れ線を始点から長さ len の所で切る
pub fn poly_cut(r: &[P], len: f64) -> Vec<P> {
    let mut out = vec![r[0]];
    let mut left = len.max(0.0);
    for w in r.windows(2) {
        let d = dist(w[0], w[1]);
        if left <= d {
            let t = if d > 0.0 { left / d } else { 0.0 };
            out.push((w[0].0 + (w[1].0 - w[0].0) * t, w[0].1 + (w[1].1 - w[0].1) * t));
            return out;
        }
        out.push(w[1]);
        left -= d;
    }
    out
}

/// a→b を曲がり角 bend 度の円弧でたどったときの、割合 u（0〜1）の位置
pub fn arc_point(a: P, b: P, bend: f64, u: f64) -> P {
    let d = (b.0 - a.0, b.1 - a.1);
    let l = (d.0 * d.0 + d.1 * d.1).sqrt();
    if bend.abs() < 1e-6 || l < 1e-9 {
        return (a.0 + d.0 * u, a.1 + d.1 * u);
    }
    let th = bend.abs().min(179.0).to_radians();
    let s = -bend.signum(); // 左にふくらむ = 時計回りに曲がる
    let dh = (d.0 / l, d.1 / l);
    let rot = |v: P, ang: f64| (v.0 * ang.cos() - v.1 * ang.sin(), v.0 * ang.sin() + v.1 * ang.cos());
    let t0 = rot(dh, -s * th / 2.0);
    let n0 = rot(t0, s * std::f64::consts::FRAC_PI_2);
    let r = l / (2.0 * (th / 2.0).sin());
    let ph = th * u;
    (a.0 + r * (ph.sin() * t0.0 + (1.0 - ph.cos()) * n0.0), a.1 + r * (ph.sin() * t0.1 + (1.0 - ph.cos()) * n0.1))
}

/// 円弧経路の長さ
pub fn path_len(a: P, b: P, bend: f64) -> f64 {
    let l = dist(a, b);
    if bend.abs() < 1e-6 {
        return l;
    }
    let th = bend.abs().min(179.0).to_radians();
    l * th / (2.0 * (th / 2.0).sin())
}

impl<'a> Mv<'a> {
    pub fn lin(a: P, b: P, w: f64, e: f64) -> Mv<'a> {
        Mv { a, b, w, e, bend: 0.0, route: None }
    }
    /// 経路の長さ
    pub fn length(&self) -> f64 {
        match self.route {
            Some(r) => poly_len(r),
            None => path_len(self.a, self.b, self.bend),
        }
    }
    /// 経路の外接矩形 (minx, maxx, miny, maxy)
    pub fn bbox(&self) -> (f64, f64, f64, f64) {
        if let Some(r) = self.route {
            let xs = r.iter().map(|p| p.0);
            let ys = r.iter().map(|p| p.1);
            return (xs.clone().fold(f64::MAX, f64::min), xs.fold(f64::MIN, f64::max), ys.clone().fold(f64::MAX, f64::min), ys.fold(f64::MIN, f64::max));
        }
        // 円弧は弦から矢高 = 弦/2·tan(θ/4) より外へは出ない
        let pad = if self.bend.abs() >= 1e-6 { dist(self.a, self.b) * 0.5 * (self.bend.abs().min(179.0).to_radians() / 4.0).tan() } else { 0.0 };
        (self.a.0.min(self.b.0) - pad, self.a.0.max(self.b.0) + pad, self.a.1.min(self.b.1) - pad, self.a.1.max(self.b.1) + pad)
    }
    pub fn u(&self, t: f64) -> f64 {
        if self.e - self.w <= 0.0 {
            1.0
        } else {
            ((t - self.w) / (self.e - self.w)).clamp(0.0, 1.0)
        }
    }
    pub fn at(&self, t: f64) -> P {
        match self.route {
            Some(r) => poly_at(r, self.u(t)),
            None => arc_point(self.a, self.b, self.bend, self.u(t)),
        }
    }
    pub fn curved(&self) -> bool {
        self.route.is_none() && self.bend.abs() >= 1e-6 && dist(self.a, self.b) > 1e-9
    }
    /// 折れ線近似の区切り時刻（曲線は16分割）
    fn times(&self, out: &mut Vec<f64>) {
        out.push(self.w);
        out.push(self.e);
        if let Some(r) = self.route {
            // 折れ線の頂点を通過する時刻
            let total = poly_len(r);
            if total > 1e-12 {
                let mut acc = 0.0;
                for w in r.windows(2) {
                    acc += dist(w[0], w[1]);
                    out.push(self.w + (self.e - self.w) * acc / total);
                }
            }
        } else if self.curved() {
            for j in 1..16 {
                out.push(self.w + (self.e - self.w) * j as f64 / 16.0);
            }
        }
    }
}

/// 区間 [w, e] だけ a0→a1 へ等速で動く点の、時刻 t での位置
#[inline]
pub fn moving(a0: P, a1: P, w: f64, e: f64, t: f64) -> P {
    Mv::lin(a0, a1, w, e).at(t)
}

/// 区切り時刻の並べ替え・間引き（closest と同じ規則）。配列を作らない版
#[inline]
fn sort_dedup(cs: &mut [f64], n: usize) -> usize {
    for i in 1..n {
        let v = cs[i];
        let mut j = i;
        while j > 0 && cs[j - 1] > v {
            cs[j] = cs[j - 1];
            j -= 1;
        }
        cs[j] = v;
    }
    let mut m = 1;
    for i in 1..n {
        if !((cs[i] - cs[m - 1]).abs() < 1e-12) {
            cs[m] = cs[i];
            m += 1;
        }
    }
    m
}

/// 円弧の定数（arc_point と同じ式）
#[derive(Clone, Copy)]
struct ArcK {
    th: f64,
    t00: f64,
    t01: f64,
    n00: f64,
    n01: f64,
    r: f64,
}
fn arc_k(m: &Mv<'_>) -> Option<ArcK> {
    let d = (m.b.0 - m.a.0, m.b.1 - m.a.1);
    let l = (d.0 * d.0 + d.1 * d.1).sqrt();
    if m.bend.abs() < 1e-6 || l < 1e-9 {
        return None;
    }
    let th = m.bend.abs().min(179.0).to_radians();
    let s = -m.bend.signum();
    let dh = (d.0 / l, d.1 / l);
    let rot = |v: P, ang: f64| (v.0 * ang.cos() - v.1 * ang.sin(), v.0 * ang.sin() + v.1 * ang.cos());
    let t0 = rot(dh, -s * th / 2.0);
    let n0 = rot(t0, s * std::f64::consts::FRAC_PI_2);
    let r = l / (2.0 * (th / 2.0).sin());
    Some(ArcK { th, t00: t0.0, t01: t0.1, n00: n0.0, n01: n0.1, r })
}
#[inline]
fn pos_at(m: &Mv<'_>, k: &Option<ArcK>, t: f64) -> P {
    let u = m.u(t);
    match k {
        None => (m.a.0 + (m.b.0 - m.a.0) * u, m.a.1 + (m.b.1 - m.a.1) * u),
        Some(k) => {
            let ph = k.th * u;
            let (sp, cp) = (ph.sin(), 1.0 - ph.cos());
            (m.a.0 + k.r * (sp * k.t00 + cp * k.n00), m.a.1 + k.r * (sp * k.t01 + cp * k.n01))
        }
    }
}

/// 折れ線（route）を含まない2人の最接近。直線どうしなら配列を作らず、曲線は16分割で計算（closest_slow と同じ結果）
fn closest_fast(a: &Mv<'_>, b: &Mv<'_>, c: f64) -> (f64, f64) {
    let cm = c.max(0.0);
    let mut cs = [0.0f64; 48];
    let mut n = 0;
    cs[n] = 0.0;
    n += 1;
    cs[n] = cm;
    n += 1;
    let push = |t: f64, cs: &mut [f64; 48], n: &mut usize| {
        if t >= 0.0 && t <= cm {
            cs[*n] = t;
            *n += 1;
        }
    };
    for m in [a, b] {
        push(m.w, &mut cs, &mut n);
        push(m.e, &mut cs, &mut n);
        if m.curved() {
            for j in 1..16 {
                push(m.w + (m.e - m.w) * j as f64 / 16.0, &mut cs, &mut n);
            }
        }
    }
    let k = sort_dedup(&mut cs, n);
    let (ka, kb) = (arc_k(a), arc_k(b));
    if k == 1 {
        let (pa, pb) = (pos_at(a, &ka, cs[0]), pos_at(b, &kb, cs[0]));
        return (dist(pa, pb), cs[0]);
    }
    let (mut best, mut best_t) = (f64::MAX, c);
    let (pa0, pb0) = (pos_at(a, &ka, cs[0]), pos_at(b, &kb, cs[0]));
    let mut d0 = (pa0.0 - pb0.0, pa0.1 - pb0.1);
    for i in 0..k - 1 {
        let (t0, t1) = (cs[i], cs[i + 1]);
        let (pa1, pb1) = (pos_at(a, &ka, t1), pos_at(b, &kb, t1));
        let d1 = (pa1.0 - pb1.0, pa1.1 - pb1.1);
        let dv = (d1.0 - d0.0, d1.1 - d0.1);
        let vv = dv.0 * dv.0 + dv.1 * dv.1;
        let u = if vv < 1e-12 { 1.0 } else { (-(d0.0 * dv.0 + d0.1 * dv.1) / vv).clamp(0.0, 1.0) };
        let d = ((d0.0 + dv.0 * u).powi(2) + (d0.1 + dv.1 * u).powi(2)).sqrt();
        if d < best - 1e-12 {
            best = d;
            best_t = t0 + (t1 - t0) * u;
        }
        d0 = d1;
    }
    (best, best_t)
}

/// 2人の動きの最接近距離と時刻（0..c）。直線は厳密、曲線は16分割の折れ線で計算
pub fn closest(a: &Mv<'_>, b: &Mv<'_>, c: f64) -> (f64, f64) {
    if a.route.is_none() && b.route.is_none() {
        return closest_fast(a, b, c);
    }
    closest_slow(a, b, c)
}

/// 折れ線（フォロー）を含む場合の計算
pub fn closest_slow(a: &Mv<'_>, b: &Mv<'_>, c: f64) -> (f64, f64) {
    let mut cuts = vec![0.0, c.max(0.0)];
    a.times(&mut cuts);
    b.times(&mut cuts);
    cuts.retain(|t| *t >= 0.0 && *t <= c.max(0.0));
    cuts.sort_by(|x, y| x.partial_cmp(y).unwrap());
    cuts.dedup_by(|x, y| (*x - *y).abs() < 1e-12);
    let (mut best, mut best_t) = (f64::MAX, c);
    if cuts.len() == 1 {
        let (pa, pb) = (a.at(cuts[0]), b.at(cuts[0]));
        return (dist(pa, pb), cuts[0]);
    }
    for w in cuts.windows(2) {
        let (t0, t1) = (w[0], w[1]);
        let (pa0, pb0, pa1, pb1) = (a.at(t0), b.at(t0), a.at(t1), b.at(t1));
        let d0 = (pa0.0 - pb0.0, pa0.1 - pb0.1);
        let d1 = (pa1.0 - pb1.0, pa1.1 - pb1.1);
        let dv = (d1.0 - d0.0, d1.1 - d0.1);
        let vv = dv.0 * dv.0 + dv.1 * dv.1;
        let u = if vv < 1e-12 { 1.0 } else { (-(d0.0 * dv.0 + d0.1 * dv.1) / vv).clamp(0.0, 1.0) };
        let d = ((d0.0 + dv.0 * u).powi(2) + (d0.1 + dv.1 * u).powi(2)).sqrt();
        if d < best - 1e-12 {
            best = d;
            best_t = t0 + (t1 - t0) * u;
        }
    }
    (best, best_t)
}

/// 他のメンバーの動きとぶつかる経路にペナルティを付けた割り当て
pub fn assign_avoiding(from: &[P], to: &[P], w: f64, e: f64, bend: f64, others: &[Mv<'_>], c: f64, clearance: f64) -> Vec<usize> {
    let oboxes: Vec<(f64, f64, f64, f64)> = others.iter().map(|o| o.bbox()).collect();
    let cost: Vec<Vec<f64>> = from
        .iter()
        .map(|a| {
            to.iter()
                .map(|b| {
                    let d = dist(*a, *b);
                    let mut cost = d + 1e-6 * d * d;
                    let me = Mv { a: *a, b: *b, w, e, bend, route: None };
                    // 経路の外接矩形で粗く絞り込んでから厳密判定
                    let (minx, maxx, miny, maxy) = me.bbox();
                    let (minx, maxx, miny, maxy) = (minx - clearance, maxx + clearance, miny - clearance, maxy + clearance);
                    for (o, ob) in others.iter().zip(oboxes.iter()) {
                        let (ominx, omaxx, ominy, omaxy) = *ob;
                        if omaxx < minx || ominx > maxx || omaxy < miny || ominy > maxy {
                            continue;
                        }
                        let (dd, _) = closest(&me, o, c);
                        if dd < clearance {
                            cost += 1000.0 * (1.0 + clearance - dd);
                        }
                    }
                    cost
                })
                .collect()
        })
        .collect();
    hungarian(&cost)
}
