fn bilinear(data: &[u16], w: usize, h: usize, x: f64, y: f64, div: f64) -> f64 {
    let i = (x as usize).min(w - 2);
    let j = (y as usize).min(h - 2);
    let u = x - i as f64;
    let v = y - j as f64;
    let at = |k: usize| (data[k] as f64 - 1000.) / div;
    let row = |r| at(r * w + i) * (1. - u) + at(r * w + i + 1) * u;
    row(j) * (1. - v) + row(j + 1) * v
}

fn altitude(low: &[u16], high: &[u16], w: usize, h: usize, x: f64, z: f64) -> f64 {
    let base = bilinear(
        low,
        w,
        h,
        (x + 8000.) / 16000. * (w - 1) as f64,
        (z + 8000.) / 16000. * (h - 1) as f64,
        1.,
    ) / 10.;
    let edge = 999.5 - x.abs().max(z.abs());
    if !high.is_empty() && edge > 0. {
        let fine = bilinear(high, 2000, 2000, x + 999.5, z + 999.5, 10.);
        let t = (edge / 120.).min(1.);
        base + (fine - base) * (t * t * (3. - 2. * t))
    } else {
        base
    }
}
