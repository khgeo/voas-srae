// Geometry helpers. Points are [lat, lng]. No dependencies; also runs in Node for tests.
(function (root) {
  const A = 6378137, E2 = 0.00669437999014, R = Math.PI / 180;
  // Local metres on the WGS84 ellipsoid around the middle of the field.
  function project(pts, ref) {
    const la = ref ? ref[0] : pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const lo = ref ? ref[1] : pts[0][1];
    const w = 1 - E2 * Math.sin(la * R) ** 2;
    const kx = A / Math.sqrt(w) * Math.cos(la * R) * R, ky = A * (1 - E2) / Math.pow(w, 1.5) * R;
    return pts.map(p => [(p[1] - lo) * kx, (p[0] - la) * ky]);
  }
  function area(pts) {
    if (pts.length < 3) return 0;
    const q = project(pts); let s = 0;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) s += q[j][0] * q[i][1] - q[i][0] * q[j][1];
    return Math.abs(s) / 2;
  }
  function dist(a, b) { const q = project([a, b]); return Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); }
  function perimeter(pts, open) {
    let s = 0; for (let i = open ? 1 : 0; i < pts.length; i++) s += dist(pts[(i || pts.length) - 1], pts[i]);
    return pts.length < 2 ? 0 : s;
  }
  // Phone rides in the middle of the machine, so the cut edge is half a cutter width further out.
  function cutArea(pts, cutter) {
    const d = (cutter || 0) / 2, a = area(pts);
    return a && d ? a + perimeter(pts) * d + Math.PI * d * d : a;
  }
  function simplify(pts, tol) { // Douglas-Peucker, metres
    if (pts.length < 4) return pts.slice();
    const q = project(pts), keep = new Set([0, pts.length - 1]), st = [[0, pts.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(); let m = 0, k = -1;
      const dx = q[b][0] - q[a][0], dy = q[b][1] - q[a][1], L = dx * dx + dy * dy;
      for (let i = a + 1; i < b; i++) {
        let t = L ? ((q[i][0] - q[a][0]) * dx + (q[i][1] - q[a][1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(q[i][0] - q[a][0] - t * dx, q[i][1] - q[a][1] - t * dy);
        if (d > m) { m = d; k = i; }
      }
      if (m > tol) { keep.add(k); st.push([a, k], [k, b]); }
    }
    return pts.filter((_, i) => keep.has(i));
  }
  function crosses(pts) { // does the outline cut across itself?
    const q = project(pts), n = q.length, o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const a = q[i], b = q[i + 1], c = q[j], d = q[(j + 1) % n];
      if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return true;
    }
    return false;
  }
  function inside(p, pts) {
    let r = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a[0] > p[0]) !== (b[0] > p[0]) && p[1] < (b[1] - a[1]) * (p[0] - a[0]) / (b[0] - a[0]) + a[1]) r = !r;
    }
    return r;
  }
  function box(pts) { const a = pts.map(p => p[0]), b = pts.map(p => p[1]); return [Math.min(...a), Math.min(...b), Math.max(...a), Math.max(...b)]; }
  // Share (0..1) of polygon a that polygon b covers, by sampling a grid.
  function overlap(a, b) {
    const x = box(a), y = box(b);
    if (x[0] > y[2] || y[0] > x[2] || x[1] > y[3] || y[1] > x[3]) return 0;
    let n = 0, h = 0; const G = 50;
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
      const p = [x[0] + (x[2] - x[0]) * (i + .5) / G, x[1] + (x[3] - x[1]) * (j + .5) / G];
      if (inside(p, a)) { n++; if (inside(p, b)) h++; }
    }
    return n ? h / n : 0;
  }
  function center(pts) { const b = box(pts); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }
  // Best place for a label: the inside point furthest from the edges.
  const spots = new WeakMap();
  function spot(pts) {
    const key = pts.join(), was = spots.get(pts); if (was && was.key === key) return was.at;
    const b = box(pts), q = project(pts), G = 14; let best = -1, at = center(pts);
    if (b[3] <= b[1]) return at;
    for (let i = 1; i < G; i++) for (let j = 1; j < G; j++) {
      const p = [b[0] + (b[2] - b[0]) * i / G, b[1] + (b[3] - b[1]) * j / G]; if (!inside(p, pts)) continue;
      const la = pts.reduce((s, x) => s + x[0], 0) / pts.length, m = project([p], [la, pts[0][1]])[0]; let d = Infinity;
      for (let n = 0, l = q.length - 1; n < q.length; l = n++) { const dx = q[n][0] - q[l][0], dy = q[n][1] - q[l][1], L = dx * dx + dy * dy, u = L ? Math.max(0, Math.min(1, ((m[0] - q[l][0]) * dx + (m[1] - q[l][1]) * dy) / L)) : 0; d = Math.min(d, Math.hypot(m[0] - q[l][0] - u * dx, m[1] - q[l][1] - u * dy)); }
      if (d > best) { best = d; at = p; }
    }
    spots.set(pts, { key, at }); return at;
  }
  root.Geo = { spot, project, area, dist, perimeter, cutArea, simplify, crosses, inside, box, overlap, center };
})(typeof module === 'object' ? module.exports : window);
