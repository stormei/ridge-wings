// No allocator, TLS or global scratch. The grid worker owns the memory layout.
#![no_std]
include!("grid_sample.rs");

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

// SAFETY: the dispatcher checks dimensions, alignment and capacity. Both
// instances read the same immutable rasters and axes but receive pointers
// to disjoint output slices, never mutable views of the entire grid.
#[no_mangle]
pub unsafe extern "C" fn rows(
    low: *const u16,
    high: *const u16,
    w: usize,
    h: usize,
    axes: *const f64,
    n: usize,
    first: usize,
    end: usize,
    values: *mut f64,
    positions: *mut f32,
) {
    let low = core::slice::from_raw_parts(low, w * h);
    let high = if high.is_null() {
        &[]
    } else {
        core::slice::from_raw_parts(high, 4000000)
    };
    let axes = core::slice::from_raw_parts(axes, n * 2);
    let values = core::slice::from_raw_parts_mut(values, n * (end - first));
    let positions = core::slice::from_raw_parts_mut(positions, 3 * n * (end - first));
    for j in first..end {
        let z = axes[n + j];
        for i in 0..n {
            let x = axes[i];
            let k = (j - first) * n + i;
            positions[k * 3] = x as f32;
            positions[k * 3 + 2] = z as f32;
            values[k] = altitude(low, high, w, h, x, z);
        }
    }
}
