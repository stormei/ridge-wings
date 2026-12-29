// Single-worker scratch space. The host copies inputs after reserve and takes
// snapshots of outputs before the next call. No references cross the ABI.
use std::cell::RefCell;
type Point = [f32; 3];

#[derive(Default)]
struct Grid {
    input: Vec<f32>,
    positions: Vec<Point>,
    normals: Vec<Point>,
    bounds: Vec<f64>,
}
thread_local! { static GRID: RefCell<Grid> = RefCell::default(); }

#[no_mangle]
pub extern "C" fn reserve(n: usize, parent: usize, block: usize) -> *mut f32 {
    GRID.with_borrow_mut(|g| {
        let row = n + 1;
        let count = row * row;
        // X and Z axes, elevations, then optional parent XYZ triples.
        g.input
            .resize(2 * row + count + 3 * (parent + 1).pow(2), 0.);
        g.positions.resize(count, [0.; 3]);
        g.normals.resize(count, [0.; 3]);
        g.bounds.resize(10 + 6 * n.div_ceil(block).pow(2), 0.);
        g.input.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn normals() -> *const Point {
    GRID.with_borrow(|g| g.normals.as_ptr())
}
#[no_mangle]
pub extern "C" fn bounds() -> *const f64 {
    GRID.with_borrow(|g| g.bounds.as_ptr())
}

#[inline]
fn sample(p: &[f32], n: usize, u: f64, v: f64) -> f64 {
    let x = u * n as f64;
    let z = v * n as f64;
    let i = (x as usize).min(n - 1);
    let j = (z as usize).min(n - 1);
    let fx = x - i as f64;
    let fz = z - j as f64;
    let a = (j * (n + 1) + i) * 3 + 1;
    let c = a + (n + 1) * 3;
    let (lo, right, down, hi) = (p[a] as f64, p[a + 3] as f64, p[c] as f64, p[c + 3] as f64);
    if fx + fz <= 1. {
        lo + (right - lo) * fx + (down - lo) * fz
    } else {
        hi + (down - hi) * (1. - fx) + (right - hi) * (1. - fz)
    }
}

#[inline]
fn smooth(t: f64) -> f64 {
    let q = t.clamp(0., 1.);
    q * q * (3. - 2. * q)
}

#[inline(always)]
fn face(p: &[Point], normals: &mut [Point], a: usize, b: usize, c: usize) {
    let [ax, ay, az] = p[a].map(f64::from);
    let [bx, by, bz] = p[b].map(f64::from);
    let [cx, cy, cz] = p[c].map(f64::from);
    let (x, y, z) = (cx - bx, cy - by, cz - bz);
    let (u, v, w) = (ax - bx, ay - by, az - bz);
    let cross = [y * w - z * v, z * u - x * w, x * v - y * u];
    // Round after every addition, in the original index order.
    for i in [a, b, c] {
        let normal = &mut normals[i];
        for k in 0..3 {
            normal[k] = (normal[k] as f64 + cross[k]) as f32;
        }
    }
}

fn extent(points: impl Iterator<Item = Point>, out: &mut [f64], guard: f64) {
    let mut low = [f32::INFINITY; 3];
    let mut high = [f32::NEG_INFINITY; 3];
    for p in points {
        for k in 0..3 {
            if p[k] < low[k] {
                low[k] = p[k];
            }
            if p[k] > high[k] {
                high[k] = p[k];
            }
        }
    }
    for k in 0..3 {
        out[k] = low[k] as f64 - guard;
        out[k + 3] = high[k] as f64 + guard;
    }
}

#[no_mangle]
pub extern "C" fn prepare(
    n: usize,
    parent: usize,
    block: usize,
    x0: f64,
    x1: f64,
    z0: f64,
    z1: f64,
    px: f64,
    qx: f64,
    pz: f64,
    qz: f64,
    tree: f64,
) -> *const Point {
    GRID.with_borrow_mut(|g| {
        let Grid {
            input,
            positions: p,
            normals,
            bounds,
        } = g;
        let row = n + 1;
        let (axes, rest) = input.split_at(2 * row);
        let (heights, coarse) = rest.split_at(row * row);
        let band = ((x1 - x0).min(z1 - z0) * 0.055).clamp(80., 900.);
        for (j, line) in p.chunks_exact_mut(row).enumerate() {
            let z = axes[row + j] as f64;
            let dz = (z - z0).min(z1 - z);
            let v = (z - pz) / (qz - pz);
            for (i, point) in line.iter_mut().enumerate() {
                let x = axes[i] as f64;
                let mut h = heights[j * row + i] as f64;
                if parent > 0 && (0.0..=1.0).contains(&v) {
                    let edge = dz.min((x - x0).min(x1 - x));
                    if edge < band || !tree.is_nan() {
                        let u = (x - px) / (qx - px);
                        if (0.0..=1.0).contains(&u) {
                            let base = sample(coarse, parent, u, v);
                            let detail = if tree.is_nan() {
                                1.
                            } else {
                                smooth((h.min(base) - tree) / 160.)
                            };
                            let t = 1. - smooth(edge / band) * detail;
                            h = (1. - t) * h + t * base;
                        }
                    }
                }
                *point = [axes[i], h as f32, axes[row + j]];
            }
        }
        normals.fill([0.; 3]);
        for j in 0..n {
            for a in j * row..j * row + n {
                face(p, normals, a, a + row, a + 1);
                face(p, normals, a + 1, a + row, a + row + 1);
            }
        }
        for normal in normals.iter_mut() {
            let [x, y, z] = normal.map(f64::from);
            let len = (x * x + y * y + z * z).sqrt();
            let scale = if len == 0. { 1. } else { 1. / len };
            *normal = [(x * scale) as f32, (y * scale) as f32, (z * scale) as f32];
        }
        extent(p.iter().copied(), bounds, 0.);
        for i in 0..3 {
            bounds[6 + i] = (bounds[i] + bounds[3 + i]) * 0.5;
        }
        let mut r2 = 0.0;
        for point in p.iter() {
            let x = point[0] as f64 - bounds[6];
            let y = point[1] as f64 - bounds[7];
            let z = point[2] as f64 - bounds[8];
            let d = x * x + y * y + z * z;
            if d > r2 {
                r2 = d;
            }
        }
        bounds[9] = r2.sqrt();
        if n >= 3 * block {
            let mut offset = 10;
            for y in (0..n).step_by(block) {
                for x in (0..n).step_by(block) {
                    let width = (n - x).min(block) + 1;
                    let rows = &p[y * row..((y + block).min(n) + 1) * row];
                    extent(
                        rows.chunks_exact(row)
                            .flat_map(|r| r[x..x + width].iter().copied()),
                        &mut bounds[offset..],
                        2.,
                    );
                    offset += 6;
                }
            }
        }
        p.as_ptr()
    })
}
