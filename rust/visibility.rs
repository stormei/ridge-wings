// One bit per outdoor probe face, or a single camera visibility bit.
// Fixed scratch avoids allocation and memory growth on the drawing path.
use std::cell::RefCell;
struct Scene {
    boxes: [[f64; 6]; 1024],
    params: [f64; 20],
    bits: [u8; 1024],
}
thread_local! {static S:RefCell<Scene>=const {RefCell::new(Scene{boxes:[[0.;6];1024],params:[0.;20],bits:[0;1024]})};}
#[no_mangle]
pub extern "C" fn boxes() -> *mut [f64; 6] {
    S.with_borrow_mut(|s| s.boxes.as_mut_ptr())
}
#[no_mangle]
pub extern "C" fn params() -> *mut f64 {
    S.with_borrow_mut(|s| s.params.as_mut_ptr())
}
#[no_mangle]
pub extern "C" fn bits() -> *const u8 {
    S.with_borrow(|s| s.bits.as_ptr())
}
#[no_mangle]
pub extern "C" fn camera(n: usize, planes: usize, hole: bool) {
    S.with_borrow_mut(|s| {
        let Scene {
            boxes,
            params: p,
            bits,
        } = s;
        for (b, bit) in boxes[..n].iter().zip(bits) {
            *bit = 0;
            if hole && b[0] > p[16] && b[3] < p[18] && b[2] > p[17] && b[5] < p[19] {
                continue;
            }
            let mut inside = true;
            for plane in p[..planes * 4].chunks_exact(4) {
                let mut d = plane[3];
                for axis in 0..3 {
                    d += plane[axis] * b[axis + if plane[axis] > 0. { 3 } else { 0 }];
                }
                if d < 0. {
                    inside = false;
                    break;
                }
            }
            *bit = inside as u8;
        }
    })
}
#[no_mangle]
pub extern "C" fn probe(n: usize) {
    S.with_borrow_mut(|s| {
        let Scene {
            boxes,
            params: m,
            bits,
        } = s;
        for (b, bit) in boxes[..n].iter().zip(bits) {
            let mut lo = [f64::INFINITY; 3];
            let mut hi = [f64::NEG_INFINITY; 3];
            // An affine transform reaches each axis extremum at the corner
            // selected by the signs of its three coefficients. Evaluate in
            // Babylon order, including translation, to retain seam precision.
            for k in 0..3 {
                let x = if m[k] > 0. { 3 } else { 0 };
                let y = if m[k + 4] > 0. { 4 } else { 1 };
                let z = if m[k + 8] > 0. { 5 } else { 2 };
                hi[k] = b[x] * m[k] + b[y] * m[k + 4] + b[z] * m[k + 8] + m[k + 12];
                lo[k] = b[3 - x] * m[k] + b[5 - y] * m[k + 4] + b[7 - z] * m[k + 8] + m[k + 12];
            }
            let mut gap = [0.; 3];
            for k in 0..3 {
                gap[k] = (lo[k] - m[16 + k]).max(m[16 + k] - hi[k]).max(0.);
            }
            *bit = 0;
            for face in 0..6 {
                let k = face / 2;
                let forward = if matches!(face, 0 | 3 | 5) {
                    hi[k] - m[16 + k]
                } else {
                    m[16 + k] - lo[k]
                };
                if forward + 0.02 >= gap[(k + 1) % 3].max(gap[(k + 2) % 3]) {
                    *bit |= 1 << face;
                }
            }
        }
    })
}
