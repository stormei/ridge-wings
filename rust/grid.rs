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
include!("grid_sample.rs");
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
                g.values[k] = altitude(&g.low, &g.high, w, h, x, z);
            }
        }
        g.values.as_ptr()
    })
}
#[no_mangle]
pub extern "C" fn positions() -> *const f32 {
    G.with_borrow(|g| g.positions.as_ptr())
}
