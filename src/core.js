// Clinical supply chain. Time is in whole weeks from the first site opening.
// Patients enrol, visit on a fixed schedule, and are given kits. Sites hold stock and reorder
// from a depot; the depot is filled by manufacturing batches. Kits expire, and the oldest go first.
export const WEEKS_PER_MONTH = 4.345;

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296; }; }
export const normal = (r) => Math.sqrt(-2 * Math.log(r())) * Math.cos(2 * Math.PI * r());
export function poisson(mu, r) {
  if (mu <= 0) return 0;
  if (mu > 30) return Math.max(0, Math.round(mu + Math.sqrt(mu) * normal(r)));
  let k = 0, p = 1; const L = Math.exp(-mu); do { k++; p *= r(); } while (p > L); return k - 1;
}
export const binom = (n, p, r) => { if (n <= 0 || p <= 0) return 0; if (p >= 1) return n; if (n > 40) return Math.min(n, Math.max(0, Math.round(n * p + Math.sqrt(n * p * (1 - p)) * normal(r)))); let k = 0; for (let i = 0; i < n; i++) if (r() < p) k++; return k; };

// Visit weeks when a patient is given kits, counted from their first dose.
export const visitWeeks = (d) => { const out = []; for (let w = 0; w <= d.treatWeeks + 1e-9; w += d.visitWeeks) out.push(Math.round(w)); return out; };
// Chance a patient is still on treatment at each of those visits.
export const staying = (d) => visitWeeks(d).map((w) => (1 - d.dropout) ** (w / 52));
// Kits one patient is expected to need, allowing for dropout.
export const kitsPerPatient = (d, arm) => staying(d).reduce((a, s) => a + s, 0) * arm.kits;
export const expectedKits = (d) => d.arms.reduce((a, arm) => a + d.patients * arm.share * kitsPerPatient(d, arm), 0);

// How many patients start in each week: a ramp up to a steady rate, then level.
export function startCurve(d) {
  const weeks = Math.max(1, Math.round(d.enrolMonths * WEEKS_PER_MONTH)), ramp = Math.min(weeks, Math.max(0, Math.round(d.rampMonths * WEEKS_PER_MONTH))), w = [];
  for (let i = 0; i < weeks; i++) w.push(ramp > 0 ? Math.min(1, (i + 0.5) / ramp) : 1);
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((v) => d.patients * v / sum);
}
export const horizon = (d) => Math.round(d.enrolMonths * WEEKS_PER_MONTH) + Math.round(d.treatWeeks) + Math.max(4, Math.round(d.leadWeeks) + 2);

// A batch of kits that expires. Stock is kept as a list of these, oldest used first.
const take = (lots, n, week) => { let got = 0; for (const l of lots) { if (l.exp <= week || l.n <= 0) continue; const t = Math.min(l.n, n - got); l.n -= t; got += t; if (got >= n) break; } return got; };
const live = (lots, week) => lots.reduce((a, l) => a + (l.exp > week ? l.n : 0), 0);
const sweep = (lots, week) => { let gone = 0; for (const l of lots) if (l.exp <= week && l.n > 0) { gone += l.n; l.n = 0; } return gone; };

// One run of the whole study. policy: "fixed" keeps a set number of weeks of cover at each site;
// "predict" orders what the site's own patients are expected to need.
export function simulate(d, policy, seed) {
  const r = rng(seed), T = horizon(d), vw = visitWeeks(d), nArms = d.arms.length;
  const starts = startCurve(d), sites = Math.max(1, Math.round(d.sites));
  const siteStock = Array.from({ length: sites }, () => d.arms.map(() => [])), onOrder = Array.from({ length: sites }, () => d.arms.map(() => []));
  const depot = d.arms.map(() => []), batches = [];
  const patients = [];   // {site, arm, start, lastVisit}
  let dispensed = 0, missed = 0, shipped = 0, shipments = 0, expiredSite = 0, expiredDepot = 0, made = 0, stockoutVisits = 0, visitsDue = 0;
  const weekly = [];
  // Manufacturing: batches arrive at the depot on a schedule, each sized to cover the plan.
  const planTotal = expectedKits(d) * (1 + d.overage), nBatch = Math.max(1, Math.round(d.batches));
  const batchWeeks = Array.from({ length: nBatch }, (_, i) => Math.round(i * (d.enrolMonths * WEEKS_PER_MONTH) / nBatch));
  const share = d.arms.map((a) => a.share * kitsPerPatient(d, a) / Math.max(1e-9, d.arms.reduce((s, x) => s + x.share * kitsPerPatient(d, x), 0)));
  const deliver = (w) => onOrder.forEach((siteArms, si) => siteArms.forEach((q, j) => { for (const o of q) if (o.at <= w) siteStock[si][j].push({ n: o.n, exp: o.exp }); siteArms[j] = q.filter((o) => o.at > w); }));
  // Checking stock and ordering from the depot.
  const reorder = (w) => {
    for (let si = 0; si < sites; si++) for (let j = 0; j < nArms; j++) {
      const have = live(siteStock[si][j], w) + onOrder[si][j].reduce((a, o) => a + o.n, 0);
      let want;
      if (policy === "fixed") want = Math.ceil(d.buffer * d.arms[j].kits);
      else { const mine = patients.filter((p) => !p.out && p.site === si && p.arm === j).length, pend = (starts[Math.min(w, starts.length - 1)] ?? 0) / sites * d.arms[j].share * (d.leadWeeks + d.reviewWeeks);
        const perWeek = d.arms[j].kits / d.visitWeeks; want = Math.ceil((mine + pend) * perWeek * (d.leadWeeks + d.reviewWeeks) * (1 + d.safety) + d.arms[j].kits); }
      if (have >= want) continue;
      const need = want - have, from = depot[j], avail = live(from, w), n = Math.min(need, avail);
      if (n <= 0) continue;
      let left = n, exp = Infinity;
      for (const l of from) { if (l.exp <= w || l.n <= 0) continue; const t = Math.min(l.n, left); l.n -= t; left -= t; exp = Math.min(exp, l.exp); if (!left) break; }
      onOrder[si][j].push({ n, at: w + Math.round(d.leadWeeks), exp }); shipped += n; shipments++;
    }
    deliver(w);   // a shipment with no waiting time is there at once
  };
  for (let w = 0; w < T; w++) {
    for (let b = 0; b < nBatch; b++) if (batchWeeks[b] === w) { d.arms.forEach((a, j) => { const n = Math.round(planTotal * share[j] / nBatch); depot[j].push({ n, exp: w + Math.round(d.shelfWeeks) }); made += n; }); batches.push(w); }
    expiredDepot += depot.reduce((a, lots) => a + sweep(lots, w), 0);
    siteStock.forEach((s) => { expiredSite += s.reduce((a, lots) => a + sweep(lots, w), 0); });
    deliver(w);   // shipments that have arrived
    if (w === 0) reorder(0);   // sites are stocked before the first patient
    // New patients
    const nStart = w < starts.length ? poisson(starts[w], r) : 0;
    for (let i = 0; i < nStart; i++) { let u = r(), arm = 0, acc = 0; for (let j = 0; j < nArms; j++) { acc += d.arms[j].share; if (u <= acc) { arm = j; break; } arm = j; } patients.push({ site: Math.floor(r() * sites), arm, start: w, out: false }); }
    // Visits due this week
    for (const p of patients) { if (p.out) continue; const rel = w - p.start; if (!vw.includes(rel)) continue;
      if (rel > 0 && r() < 1 - (1 - d.dropout) ** (d.visitWeeks / 52)) { p.out = true; continue; }
      visitsDue++; const need = d.arms[p.arm].kits, got = take(siteStock[p.site][p.arm], need, w);
      dispensed += got; if (got < need) { missed += need - got; stockoutVisits++; if (d.lostOnStockout) p.out = true; }
    }
    if (w > 0 && w % Math.max(1, Math.round(d.reviewWeeks)) === 0) reorder(w);
    weekly.push({ w, depot: depot.reduce((a, l) => a + live(l, w), 0), site: siteStock.reduce((a, s) => a + s.reduce((b, l) => b + live(l, w), 0), 0), dispensed, missed });
  }
  const leftSite = siteStock.reduce((a, s) => a + s.reduce((b, l) => b + live(l, T), 0), 0), leftDepot = depot.reduce((a, l) => a + live(l, T), 0);
  return { made, dispensed, missed, shipped, shipments, expired: expiredSite + expiredDepot, expiredSite, expiredDepot, leftSite, leftDepot, stockoutVisits, visitsDue, weekly, batches, enrolled: patients.length, T };
}
export const quant = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * s.length)))]; };
export function runs(d, policy, n = 60, seed = 21) {
  const all = []; for (let i = 0; i < n; i++) all.push(simulate(d, policy, seed + i * 977));
  const get = (f) => all.map(f);
  const kitsOut = get((x) => x.dispensed), made = get((x) => x.made), exp = get((x) => x.expired), unused = get((x) => x.leftSite + x.leftDepot);
  return { all, n,
    stockoutRate: get((x) => x.visitsDue ? x.stockoutVisits / x.visitsDue : 0),
    anyStockout: all.filter((x) => x.stockoutVisits > 0).length / n,
    dispensed: kitsOut, made, expired: exp, unused,
    waste: all.map((x) => x.expired + x.leftSite + x.leftDepot),
    shipments: get((x) => x.shipments),
    mean: (xs) => xs.reduce((a, b) => a + b, 0) / xs.length };
}
export const summarise = (rs) => ({ stockout: rs.mean(rs.stockoutRate), anyStockout: rs.anyStockout, made: rs.mean(rs.made), dispensed: rs.mean(rs.dispensed), expired: rs.mean(rs.expired), unused: rs.mean(rs.unused), waste: rs.mean(rs.waste), shipments: rs.mean(rs.shipments), p90: quant(rs.stockoutRate, 0.9) });

export function problems(d) {
  const e = [], bad = (k, t) => e.push([k, t]), int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  if (!int(d.patients, 1, 20000)) bad("patients", "Patients should be a whole number from 1 to 20,000.");
  if (!int(d.sites, 1, 500)) bad("sites", "Sites should be a whole number from 1 to 500.");
  if (!(d.enrolMonths > 0 && d.enrolMonths <= 120)) bad("enrolMonths", "Enrolment should be from 0 to 120 months.");
  if (!(d.rampMonths >= 0 && d.rampMonths <= d.enrolMonths + 1e-9)) bad("rampMonths", "The ramp-up cannot be longer than enrolment.");
  if (!(d.treatWeeks > 0 && d.treatWeeks <= 520)) bad("treatWeeks", "Treatment should be from 0 to 520 weeks.");
  if (!int(d.visitWeeks, 1, 52)) bad("visitWeeks", "Weeks between visits should be a whole number from 1 to 52.");
  if (!(d.dropout >= 0 && d.dropout < 1)) bad("dropout", "Dropout should be from 0 to 99% a year.");
  if (!int(d.leadWeeks, 0, 52)) bad("leadWeeks", "Shipping time should be a whole number of weeks from 0 to 52.");
  if (!int(d.reviewWeeks, 1, 26)) bad("reviewWeeks", "Stock is checked every 1 to 26 weeks.");
  if (!(d.shelfWeeks >= 4 && d.shelfWeeks <= 520)) bad("shelfWeeks", "Shelf life should be from 4 to 520 weeks.");
  if (!(d.overage >= 0 && d.overage <= 5)) bad("overage", "Overage should be from 0 to 500%.");
  if (!int(d.batches, 1, 24)) bad("batches", "Batches should be a whole number from 1 to 24.");
  if (!(d.buffer >= 1 && d.buffer <= 500)) bad("buffer", "The buffer should be from 1 to 500 kits a patient's worth.");
  if (!(d.safety >= 0 && d.safety <= 5)) bad("safety", "The safety margin should be from 0 to 500%.");
  if (!(d.kitCost >= 0 && d.kitCost <= 1e7)) bad("kitCost", "The cost of one kit should be an amount from 0 up.");
  if (!(d.shipCost >= 0 && d.shipCost <= 1e7)) bad("shipCost", "The cost of one shipment should be an amount from 0 up.");
  if (!d.arms.length) bad("arm0", "Add at least one arm.");
  d.arms.forEach((a, i) => { if (!a.name.trim()) bad(`aname${i}`, `Name arm ${i + 1}.`); if (!(a.share >= 0 && a.share <= 1)) bad(`ashare${i}`, `The share for ${a.name.trim() || `arm ${i + 1}`} should be from 0 to 100%.`); if (!int(a.kits, 1, 200)) bad(`akits${i}`, `Kits a visit for ${a.name.trim() || `arm ${i + 1}`} should be a whole number from 1 to 200.`); });
  const tot = d.arms.reduce((a, x) => a + (x.share || 0), 0); if (d.arms.length && Math.abs(tot - 1) > 0.005) bad("ashare0", `The arm shares add up to ${Math.round(tot * 100)}%, not 100%.`);
  if (horizon(d) > 1200) bad("treatWeeks", "This study would run for more than 20 years. Shorten it.");
  return e;
}
