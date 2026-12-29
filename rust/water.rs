// Exact squared distance transform on a haloed wet mask. The two signed
// passes share buffers. No geographic sampling or bathymetry is inferred.
use std::cell::RefCell;
#[derive(Default)]
struct Buffers {
    wet: Vec<u8>,
    field: Vec<u16>,
    out: Vec<u8>,
    sites: Vec<usize>,
    cuts: Vec<f64>,
    points: Vec<f64>,
    faces: Vec<u32>,
    xyz: Vec<f32>,
}
thread_local! {static B:RefCell<Buffers>=RefCell::default();}
#[no_mangle]
pub extern "C" fn mask(n: usize) -> *mut u8 {
    B.with_borrow_mut(|b| {
        b.wet.resize(n * n, 0);
        b.wet.as_mut_ptr()
    })
}
#[no_mangle]
pub extern "C" fn shore(n: usize, pad: usize, signed: bool) -> *const u8 {
    B.with_borrow_mut(|b| {
        let Buffers {
            wet,
            field,
            out,
            sites,
            cuts,
            ..
        } = b;
        let side = n - pad * 2;
        field.resize(n * n, 0);
        sites.resize(n, 0);
        cuts.resize(n, 0.);
        out.resize(side * side, 0);
        out.fill(0);
        for pass in 0..=signed as u8 {
            for (inrow, row) in wet.chunks_exact(n).zip(field.chunks_exact_mut(n)) {
                let mut d = pad as u16;
                for (p, &w) in row.iter_mut().zip(inrow) {
                    d = if w == pass {
                        0
                    } else {
                        (pad as u16).min(d + 1)
                    };
                    *p = d;
                }
                d = pad as u16;
                for p in row.iter_mut().rev() {
                    d = (d + 1).min(*p);
                    *p = d * d;
                }
            }
            for col in pad..n - pad {
                let mut k = 0;
                sites[0] = 0;
                cuts[0] = f64::NEG_INFINITY;
                for r in 1..n {
                    let value = (field[r * n + col] as usize + r * r) as f64;
                    let cut = loop {
                        let p = sites[k];
                        let c = (value - field[p * n + col] as f64 - (p * p) as f64)
                            / (2 * (r - p)) as f64;
                        if c > cuts[k] {
                            break c;
                        }
                        k -= 1;
                    };
                    k += 1;
                    sites[k] = r;
                    cuts[k] = cut;
                }
                let mut active = 0;
                for r in pad..n - pad {
                    while active < k && cuts[active + 1] < (r as f64) {
                        active += 1;
                    }
                    let p = sites[active];
                    let d2 = field[p * n + col] as usize + p.abs_diff(r).pow(2);
                    if d2 == 0 {
                        continue;
                    }
                    let d = (d2 as f64).sqrt() - 0.5;
                    out[(r - pad) * side + col - pad] = if signed {
                        let magnitude = (2. * d).round();
                        (128. + if pass == 0 { magnitude } else { -magnitude }) as u8
                    } else {
                        (255. * (d * 4. / 128.).min(1.)).round() as u8
                    };
                }
            }
        }
        out.as_ptr()
    })
}
// Rebase earcut indices and reverse the winding for the east/up/south mesh.
#[no_mangle]
pub extern "C" fn allocate(points: usize, faces: usize) -> *mut f64 {
    B.with_borrow_mut(|b| {
        b.points.resize(points, 0.);
        b.xyz.resize(points / 2 * 3, 0.);
        b.faces.resize(faces, 0);
        b.points.as_mut_ptr()
    })
}
#[no_mangle]
pub extern "C" fn indices() -> *mut u32 {
    B.with_borrow_mut(|b| b.faces.as_mut_ptr())
}
#[no_mangle]
pub extern "C" fn mesh(level: f64, base: u32) -> *const f32 {
    B.with_borrow_mut(|b| {
        for (src, dst) in b.points.chunks_exact(2).zip(b.xyz.chunks_exact_mut(3)) {
            dst.copy_from_slice(&[src[0] as f32, (level + 0.06) as f32, src[1] as f32]);
        }
        for tri in b.faces.chunks_exact_mut(3) {
            tri.swap(1, 2);
            for i in tri {
                *i += base;
            }
        }
        b.xyz.as_ptr()
    })
}
