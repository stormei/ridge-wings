// Equilibrate a newly activated site. Use preset winds with host
// transcendental functions so the solver follows the same rounding path.
use std::cell::RefCell;
#[link(wasm_import_module = "air")]
extern "C" {
    fn sin(x: f64) -> f64;
    fn exp(x: f64) -> f64;
    fn expm1(x: f64) -> f64;
    fn cos(x: f64) -> f64;
}
fn smooth(t: f64) -> f64 {
    let q = t.clamp(0., 1.);
    q * q * (3. - 2. * q)
}
#[derive(Clone, Copy)]
struct Parcel {
    id: f64,
    x: f64,
    y: f64,
    z: f64,
    age: f64,
    strength: f64,
    dilution: f64,
    vx: f64,
    vy: f64,
    vz: f64,
}
thread_local! {static OUTPUT:RefCell<Vec<f64>>=RefCell::default();}
#[no_mangle]
pub extern "C" fn spin(
    time: f64,
    target: f64,
    capacity: f64,
    ground: f64,
    top: f64,
    base: f64,
    variation: f64,
    scale: f64,
    threshold: f64,
    envelope: f64,
    limit: usize,
    surface: f64,
    speed: f64,
    veer: f64,
    upper: f64,
    dx: f64,
    dz: f64,
    has_drift: bool,
) -> *const f64 {
    // M118 specializes only the scalar preset profile. Imported layers
    // and spatial wind callbacks are evaluated by the original JS solver.
    let wind = |height: f64| {
        let layer = smooth(height / 1800.);
        let angle = surface + veer * layer * std::f64::consts::PI / 180.;
        let speed =
            speed * (0.42 + (1. - 0.42) * smooth(height / 220.)) * (1. + (upper - 1.) * layer);
        let (mut x, mut z) = unsafe { (sin(angle) * speed, -cos(angle) * speed) };
        if has_drift {
            let factor = unsafe { exp((150. - height) / 500.) };
            x += dx * factor;
            z += dz * factor;
        }
        (x, z)
    };
    let mut packets = Vec::with_capacity(limit + 1);
    let (mut now, mut heat, mut charge, mut serial) = (time - 900., 0., 0., 0.);
    // amount, centre east/south, top, depth, supply
    let mut cloud = [0., 0., 0., ground, 0., 0.];
    let mut prior = cloud;
    let heating = 1. - unsafe { exp(-10. / capacity) };
    let grow = -unsafe { expm1(-10. / 65.) };
    let decay = -unsafe { expm1(-10. / 95.) };
    let fill = 1. - unsafe { exp(-10. / 45.) };
    let dissipate = 1. - unsafe { exp(-10. / 150.) };
    while now + 10. <= time {
        now += 10.;
        heat += (target - heat) * heating;
        charge += (heat - 0.12).max(0.) * 10.;
        if charge >= threshold && top > ground + 280. {
            charge -= threshold;
            let pulse = 0.9 + 0.1 * unsafe { sin(serial * 2.399 + variation * 4.1) };
            packets.push(Parcel {
                id: serial,
                x: 0.,
                y: ground + 40.,
                z: 0.,
                age: 0.,
                strength: 3.8 * heat * pulse * scale,
                dilution: 1.,
                vx: 0.,
                vy: 0.,
                vz: 0.,
            });
            serial += 1.;
        }
        charge = charge.min(threshold);
        for p in &mut packets {
            (p.vx, p.vz) = wind((p.y - ground).max(0.));
            p.x += p.vx * 10.;
            p.z += p.vz * 10.;
            let frac = ((p.y - ground) / (top - ground).max(280.)).clamp(0., 1.);
            p.dilution = 1. / (1. + 0.35 * frac);
            let ceiling = 1. - 0.65 * ((frac - 0.65) / 0.35).clamp(0., 1.);
            p.vy = (p.strength * 0.8 * p.dilution * ceiling).max(0.55);
            p.y += p.vy * 10.;
            p.age += 10.;
        }
        packets.retain(|p| p.age < 900. && p.y < top + 220.);
        if packets.len() > limit {
            packets.remove(0);
        }
        let (mut sum, mut weight, mut x, mut z, mut cap) = (0., 0., 0., 0., 0.);
        if base.is_finite() {
            for p in &packets {
                let e = unsafe { exp(-0.5 * ((base - p.y) / envelope).powi(2)) };
                let fade = (p.age / 40.).min(1.) * ((900. - p.age) / 180.).min(1.);
                let w = p.strength * p.dilution * e * fade;
                sum += e;
                weight += w;
                x += p.x * w;
                z += p.z * w;
                cap += top * w;
            }
        }
        let supply = if weight > 0.001 && cap / weight >= base {
            ((weight / sum.max(1.)).min(6.) / 4.5).min(0.85)
        } else {
            0.
        };
        prior = cloud;
        let depth = (supply / 0.45).min(1.);
        cloud[4] += (depth - cloud[4]) * if depth > cloud[4] { grow } else { decay };
        let response = if supply > cloud[0] { fill } else { dissipate };
        let follow = if cloud[0] < 0.015 { 1. } else { 0.2 };
        cloud[0] += (supply - cloud[0]) * response;
        cloud[5] = supply;
        if supply > 0.01 {
            cloud[1] += (x / weight - cloud[1]) * follow;
            cloud[2] += (z / weight - cloud[2]) * follow;
            cloud[3] = cap / weight;
        } else if cloud[0] > 0.001 {
            let (vx, vz) = wind((base - ground).max(0.));
            cloud[1] += vx * 10.;
            cloud[2] += vz * 10.;
        }
    }
    OUTPUT.with_borrow_mut(|v| {
        v.clear();
        v.extend([now, heat, charge, serial, packets.len() as f64]);
        v.extend(cloud);
        v.extend(prior);
        for p in packets {
            v.extend([
                p.id, p.x, p.y, p.z, p.age, p.strength, p.dilution, p.vx, p.vy, p.vz,
            ]);
        }
        v.as_ptr()
    })
}
