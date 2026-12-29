// Immutable packed Kartverket rasters and one scratch grid per worker.
use std::cell::RefCell;
#[derive(Default)]
struct Grid {
    low: Vec<u16>,
    high: Vec<u16>,
    axes: Vec<f64>,
    values: Vec<f64>,
    positions: Vec<f32>,
}
thread_local! {static G:RefCell<Grid>=RefCell::default();}
#[no_mangle]
pub extern "C" fn raster(fine: bool, len: usize) -> *mut u16 {
    G.with_borrow_mut(|g| {
        let v = if fine { &mut g.high } else { &mut g.low };
        v.resize(len, 0);
        v.as_mut_ptr()
    })
}
#[no_mangle]
pub extern "C" fn axes(n: usize) -> *mut f64 {
    G.with_borrow_mut(|g| {
        g.axes.resize(2 * n, 0.);
        g.values.resize(n * n, 0.);
        g.positions.resize(3 * n * n, 0.);
        g.axes.as_mut_ptr()
    })
}
fn bilinear(data: &[u16], w: usize, h: usize, x: f64, y: f64, div: f64) -> f64 {
    let i = (x as usize).min(w - 2);
    let j = (y as usize).min(h - 2);
    let u = x - i as f64;
    let v = y - j as f64;
    let at = |k: usize| (data[k] as f64 - 1000.) / div;
    let row = |r| at(r * w + i) * (1. - u) + at(r * w + i + 1) * u;
    row(j) * (1. - v) + row(j + 1) * v
}
#[no_mangle]
pub extern "C" fn sample(n: usize, w: usize, h: usize) -> *const f64 {
    G.with_borrow_mut(|g| {
        for j in 0..n {
            let z = g.axes[n + j];
            for i in 0..n {
                let x = g.axes[i];
                let k = j * n + i;
                g.positions[k * 3] = x as f32;
                g.positions[k * 3 + 2] = z as f32;
                let base = bilinear(
                    &g.low,
                    w,
                    h,
                    (x + 8000.) / 16000. * (w - 1) as f64,
                    (z + 8000.) / 16000. * (h - 1) as f64,
                    1.,
                ) / 10.;
                let edge = 999.5 - x.abs().max(z.abs());
                g.values[k] = if !g.high.is_empty() && edge > 0. {
                    let fine = bilinear(&g.high, 2000, 2000, x + 999.5, z + 999.5, 10.);
                    let t = (edge / 120.).min(1.);
                    base + (fine - base) * (t * t * (3. - 2. * t))
                } else {
                    base
                };
            }
        }
        g.values.as_ptr()
    })
}
#[no_mangle]
pub extern "C" fn positions() -> *const f32 {
    G.with_borrow(|g| g.positions.as_ptr())
}
