// Deterministic, rank-ordered occupancy of the 64 x 64 habitat lattice.
use std::cell::RefCell;
#[derive(Default)]
struct Scratch {
    samples: Vec<f64>,
    stems: Vec<f32>,
    cells: Vec<u8>,
}
thread_local! {static V:RefCell<Scratch>=RefCell::default();}
fn hash(mut v: u32) -> u32 {
    v = (v ^ (v >> 16)).wrapping_mul(0x7feb352d);
    v = (v ^ (v >> 15)).wrapping_mul(0x846ca68b);
    v ^ (v >> 16)
}
#[no_mangle]
pub extern "C" fn candidates(
    start: u32,
    end: u32,
    salt: u32,
    tx: f64,
    tz: f64,
    span: f64,
) -> *const f64 {
    V.with_borrow_mut(|v| {
        let out = &mut v.samples;
        out.resize(3 * (end - start) as usize, 0.);
        for (n, slot) in (start..end).zip(out.chunks_exact_mut(3)) {
            let seed = hash(salt.wrapping_add(n));
            let (mut x, mut z) = (n & 63, n >> 6);
            for r in 0..4 {
                (x, z) = (z, x ^ (hash(salt.wrapping_add(z + r * 64)) & 63));
            }
            let jitter =
                |i: u32| hash(seed.wrapping_add(i.wrapping_mul(0x9e3779b9))) as f64 / 4294967296.;
            slot[0] = span * (tx + (x as f64 + 0.06 + 0.88 * jitter(0)) / 64.);
            slot[1] = span * (tz + (z as f64 + 0.06 + 0.88 * jitter(2)) / 64.);
            slot[2] = seed as f64;
        }
        out.as_ptr()
    })
}
#[no_mangle]
pub extern "C" fn stems(len: usize) -> *mut f32 {
    V.with_borrow_mut(|v| {
        v.stems.resize(len, 0.);
        v.stems.as_mut_ptr()
    })
}
#[no_mangle]
pub extern "C" fn crowns(width: usize, rank: f64, height: f64, tile: f64) -> *const u8 {
    V.with_borrow_mut(|v| {
        let Scratch { stems, cells, .. } = v;
        cells.resize(width * width, 0);
        cells.fill(0);
        let scale = width as f64 / tile;
        let local = |a: f64| (a - (a / tile).floor() * tile) * scale - 0.5;
        for stem in stems.chunks_exact(12) {
            if stem[11] as f64 > rank {
                break;
            }
            if stem[6] >= 6. {
                continue;
            }
            let x = local(stem[0] as f64);
            let z = local(stem[2] as f64);
            let h = (stem[3] as f64 * height * 255. / 32. + 0.5)
                .floor()
                .min(255.);
            let r = (0.48 * stem[4] as f64 * scale + 0.48).max(0.78);
            for j in (z - r).ceil() as usize..width.min((z + r + 1.).floor() as usize) {
                for i in (x - r).ceil() as usize..width.min((x + r + 1.).floor() as usize) {
                    let d = ((j as f64 - z).powi(2) + (i as f64 - x).powi(2)) / (r * r);
                    if d < 1. {
                        let p = j * width + i;
                        cells[p] = cells[p].max((h * (1. - 0.6 * d)) as u8);
                    }
                }
            }
        }
        cells.as_ptr()
    })
}
