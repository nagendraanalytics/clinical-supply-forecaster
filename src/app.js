const $ = (s, r = document) => r.querySelector(s), KEY = "supply-v1", X = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const CUR = [["$", "US dollar", "en-US"], ["€", "Euro", "de-DE"], ["£", "Pound", "en-GB"], ["₹", "Rupee", "en-IN"], ["", "No symbol", "en-US"]];
const BASE = () => ({ cur: "0", patients: "300", sites: "40", enrolMonths: "14", rampMonths: "5", treatWeeks: "48", visitWeeks: "4", dropout: "15",
  leadWeeks: "2", reviewWeeks: "2", shelfWeeks: "78", overage: "35", batches: "3", policy: "fixed", buffer: "3", safety: "50", kitCost: "900", shipCost: "350", lostOnStockout: "no", runs: "40",
  arms: [{ name: "Drug", share: "50", kits: "2" }, { name: "Placebo", share: "50", kits: "2" }] });
const TOP = ["cur", "patients", "sites", "enrolMonths", "rampMonths", "treatWeeks", "visitWeeks", "dropout", "leadWeeks", "reviewWeeks", "shelfWeeks", "overage", "batches", "buffer", "safety", "kitCost", "shipCost", "runs"];
const clean = (o) => { const s = BASE(); for (const k of TOP) if (typeof o[k] === "string") s[k] = o[k].slice(0, 16); if (o.policy === "fixed" || o.policy === "predict") s.policy = o.policy; if (o.lostOnStockout === "yes" || o.lostOnStockout === "no") s.lostOnStockout = o.lostOnStockout;
  if (Array.isArray(o.arms) && o.arms.length) s.arms = o.arms.slice(0, 6).map((a) => ({ name: String(a?.name ?? "").slice(0, 40), share: String(a?.share ?? "").slice(0, 8), kits: String(a?.kits ?? "").slice(0, 8) })); return s; };
let S; try { S = clean(JSON.parse(localStorage.getItem(KEY)) || {}); } catch { S = BASE(); }
const num = (t) => /^\s*(\d+\.?\d*|\.\d+)\s*$/.test(t) ? Number(t) : NaN, save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private window */ } };
const read = () => ({ patients: num(S.patients), sites: num(S.sites), enrolMonths: num(S.enrolMonths), rampMonths: num(S.rampMonths), treatWeeks: num(S.treatWeeks), visitWeeks: num(S.visitWeeks), dropout: num(S.dropout) / 100,
  leadWeeks: num(S.leadWeeks), reviewWeeks: num(S.reviewWeeks), shelfWeeks: num(S.shelfWeeks), overage: num(S.overage) / 100, batches: num(S.batches), buffer: num(S.buffer), safety: num(S.safety) / 100,
  kitCost: num(S.kitCost), shipCost: num(S.shipCost), lostOnStockout: S.lostOnStockout === "yes", arms: S.arms.map((a) => ({ name: a.name, share: num(a.share) / 100, kits: num(a.kits) })) });
const sym = () => CUR[+S.cur][0], loc = () => CUR[+S.cur][2];
const money = (v) => sym() + Math.round(v).toLocaleString(loc());
const short = (v) => { const a = Math.abs(v), IN = loc() === "en-IN"; const [d, u] = IN ? (a >= 1e7 ? [a / 1e7, " Cr"] : a >= 1e5 ? [a / 1e5, " L"] : a >= 1e4 ? [a / 1e3, "k"] : [a, ""]) : (a >= 1e9 ? [a / 1e9, "bn"] : a >= 1e6 ? [a / 1e6, "m"] : a >= 1e4 ? [a / 1e3, "k"] : [a, ""]);
  return sym() + (u ? (d < 10 ? d.toFixed(1) : Math.round(d).toLocaleString(loc())) : Math.round(d).toLocaleString(loc())) + u; };
const n0 = (v) => Math.round(v).toLocaleString(loc()), n1 = (v) => (Math.round(v * 10) / 10).toLocaleString(loc());
const ratio = (v) => `${Math.round(v * 100).toLocaleString(loc())}%`, pc = (v) => v === 0 ? "0%" : v < 0.001 ? "under 0.1%" : v < 0.01 ? `${(v * 100).toFixed(1)}%` : v > 0.995 ? "over 99%" : `${Math.round(v * 100)}%`;
const wk = (w) => `week ${Math.round(w)}`, POL = { fixed: "A fixed buffer at every site", predict: "Order what the site's patients will need" };
let view = null, timer = 0;

const F = (k, l, h, u = "") => `<label><b>${X(l)}</b><small>${h}</small><span class="u"><input type="text" inputmode="decimal" id="i-${k}" data-k="${k}" value="${X(S[k])}" autocomplete="off">${u ? `<i>${u}</i>` : ""}</span></label>`;
function page() {
  const pol = S.policy;
  $("#main").innerHTML = `<h1>Clinical supply forecaster</h1>
  <div class="hero"><p class="big" id="made"></p><div><p class="lede" id="lede"></p><div class="chips" id="chips"></div></div></div>
  <section><h2>The study</h2><p class="soft">Everything here is made up. Replace it with your own protocol.</p>
  <div class="set">${F("patients", "Patients", "Randomised in total")}${F("sites", "Sites", "")}${F("enrolMonths", "Enrolment lasts", "", "months")}${F("rampMonths", "Ramp-up", "Before enrolment runs at full speed", "months")}${F("treatWeeks", "Treatment lasts", "Per patient", "weeks")}${F("visitWeeks", "Visits every", "Where kits are given out", "weeks")}${F("dropout", "Dropout", "A year", "%")}</div>
  <div class="arms hd"><span>Arm</span><span>Share of patients</span><span>Kits a visit</span><span></span></div>
  ${S.arms.map((a, i) => `<div class="arms"><label><span>Arm</span><input type="text" id="i-aname${i}" data-a="name" data-i="${i}" value="${X(a.name)}" aria-label="Name of arm ${i + 1}" autocomplete="off"></label><label><span>Share of patients</span><span class="u"><input type="text" inputmode="decimal" id="i-ashare${i}" data-a="share" data-i="${i}" value="${X(a.share)}" aria-label="Share for ${X(a.name)}" autocomplete="off"><i>%</i></span></label><label><span>Kits a visit</span><input type="text" inputmode="decimal" id="i-akits${i}" data-a="kits" data-i="${i}" value="${X(a.kits)}" aria-label="Kits a visit for ${X(a.name)}" autocomplete="off"></label><button class="x" data-a="del" data-i="${i}" aria-label="Remove ${X(a.name)}" ${S.arms.length < 2 ? "disabled" : ""}>×</button></div>`).join("")}
  <div class="row"><button class="btn" data-a="add" ${S.arms.length > 5 ? "disabled" : ""}>Add an arm</button><button class="btn" data-a="even">Make the shares equal</button></div><p class="err" id="err" role="alert"></p></section>
  <section><h2>Making and moving the kits</h2><p class="soft">How much is made, how it reaches the sites, and how long it lasts.</p>
  <div class="set">${F("overage", "Overage", "Made on top of what patients should need", "%")}${F("batches", "Batches", "Spread across enrolment")}${F("shelfWeeks", "Shelf life", "From the batch being made", "weeks")}${F("leadWeeks", "Shipping takes", "Depot to site", "weeks")}${F("reviewWeeks", "Stock checked every", "", "weeks")}${F("kitCost", "Cost of one kit", "", sym() || "")}${F("shipCost", "Cost of one shipment", "", sym() || "")}${F("runs", "Runs", "More is steadier but slower")}</div>
  <h3>How sites reorder</h3><div class="seg" role="group" aria-label="Reorder policy"><button data-a="pol" data-v="fixed" aria-pressed="${pol === "fixed"}">Fixed buffer</button><button data-a="pol" data-v="predict" aria-pressed="${pol === "predict"}">Order to forecast</button></div>
  <div class="set" style="max-width:520px">${pol === "fixed" ? F("buffer", "Buffer at each site", "Patients' worth of kits, per arm") : F("safety", "Safety margin", "On top of what is expected", "%")}<label><b>If a kit is missing</b><small>What happens to the patient</small><span class="u"><select data-k="lostOnStockout" id="i-lostOnStockout"><option value="no" ${S.lostOnStockout === "no" ? "selected" : ""}>They carry on, visit rescheduled</option><option value="yes" ${S.lostOnStockout === "yes" ? "selected" : ""}>They leave the study</option></select></span></label><label><b>Currency</b><small>Symbol only, no conversion</small><span class="u"><select data-k="cur" id="i-cur">${CUR.map((c, i) => `<option value="${i}" ${+S.cur === i ? "selected" : ""}>${c[0] ? `${c[0]} ${c[1]}` : c[1]}</option>`).join("")}</select></span></label></div></section>
  <section><h2>What happens <span class="busy" id="busy"></span></h2><p class="soft">Across many runs of the whole study, with enrolment and dropout different each time.</p><div class="cards" id="cards"></div><div id="rnote"></div>
  <h3>Stock and demand over time</h3><div class="ch" id="stock"></div></section>
  <section><h2>Would another plan be better</h2><p class="soft">The same study, run again with each change on its own.</p><div class="tw" id="cmp"></div>
  <h3>Overage against shortages</h3><div class="duo"><div class="ch" id="sweep"></div><div class="ch" id="shelf"></div></div></section>
  <section><h2>What it costs</h2><div class="tw" id="cost"></div></section>
  <div class="row"><button class="btn" data-a="copy">Copy the summary</button><button class="lk" data-a="reset">Start again with the example</button><span id="said" role="status" class="soft"></span></div>`; run();
}
const RUNS = () => Math.max(10, Math.min(300, Math.round(num(S.runs)) || 40));
function run() {
  save(); const d = read(), e = problems(d);
  document.querySelectorAll("[data-k],[data-a][data-i]").forEach((i) => i.setAttribute("aria-invalid", e.some(([k]) => i.id === `i-${k}`)));
  $("#err").textContent = [...new Set(e.map((v) => v[1]))].join(" ");
  if (e.length) { view = null; $("#made").innerHTML = `<span>Kits to make</span>—`; $("#lede").textContent = [...new Set(e.map((v) => v[1]))][0]; $("#chips").innerHTML = ""; for (const k of ["cards", "rnote", "stock", "cmp", "sweep", "shelf", "cost"]) $(`#${k}`).innerHTML = ""; return; }
  $("#busy").textContent = "working…";
  setTimeout(() => { try { compute(d); } finally { $("#busy").textContent = ""; } }, 0);
}
function compute(d) {
  const N = RUNS(), mine = runs(d, S.policy, N), other = runs(d, S.policy === "fixed" ? "predict" : "fixed", Math.min(N, 24));
  const s = summarise(mine), o = summarise(other), need = expectedKits(d), one = mine.all[0];
  view = { d, mine, other, s, o, need, one, N };
  $("#made").innerHTML = `<span>Kits to make</span>${n0(s.made)}`;
  $("#lede").textContent = `${n0(d.patients)} patients should need about ${n0(need)} kits. With ${ratio(d.overage)} overage you would make ${n0(s.made)}, in ${d.batches} batch${d.batches === 1 ? "" : "es"}. Of those, ${n0(s.dispensed)} reach patients and ${n0(s.waste)} are left over or out of date.`;
  const okRate = s.stockout < 0.01;
  $("#chips").innerHTML = `<span class="chip ${okRate ? "y" : "n"}">${pc(s.stockout)} of visits short of kits</span><span class="chip">${pc(s.waste / Math.max(1, s.made))} of what you make is wasted</span><span class="chip">${n0(s.shipments)} shipments</span>`;
  cards(); stock(); compare(); costs();
}
function cards() {
  const { s, d, need, N } = view, waste = s.waste / Math.max(1, s.made);
  $("#cards").innerHTML = [[n0(need), "Kits patients should need", ""], [n0(s.made), "Kits made", ""], [n0(s.dispensed), "Kits given out", ""],
    [pc(s.stockout), "Visits short of kits", s.stockout < 0.01 ? "ok" : "bad"], [pc(s.p90), "In the worst 1 run in 10", s.p90 < 0.02 ? "ok" : "bad"],
    [n0(s.expired), "Kits out of date", ""], [n0(s.unused), "Left on the shelf", ""], [pc(waste), "Wasted", waste < 0.25 ? "ok" : "bad"]].map(([a, t, c]) => `<div class="${c}"><b>${a}</b><span>${t}</span></div>`).join("");
  const n = [];
  if (s.stockout >= 0.01) n.push(`About ${pc(s.stockout)} of visits cannot be filled. ${S.policy === "fixed" ? "A bigger buffer, or ordering to forecast, would help." : "A bigger safety margin, more overage or faster shipping would help."}`);
  if (s.expired > s.made * 0.1) n.push(`${pc(s.expired / s.made)} of what you make goes out of date. A longer shelf life, smaller batches or less overage would cut that.`);
  if (d.shelfWeeks < horizon(d)) n.push(`The shelf life (${d.shelfWeeks} weeks) is shorter than the study (${horizon(d)} weeks), so the first batch cannot last to the end. That is what the later batches are for.`);
  if (s.unused > s.made * 0.3) n.push(`Nearly a third of what you make is never given out. Some of that is the overage you chose; the rest is stock sitting at sites that never used it.`);
  if (N < 30) n.push("With so few runs the figures jump about. Raise the runs for a steadier answer.");
  $("#rnote").innerHTML = n.map((t) => `<p class="note">${t}</p>`).join("");
}
function stock() {
  const { one, d } = view, wide = innerWidth > 760, W = wide ? 1060 : 440, H = wide ? 320 : 280, L = 56, R = 54, T = 18, B = 34, T2 = one.weekly.length;
  const top = Math.max(1, ...one.weekly.map((x) => x.depot + x.site)) * 1.1, x = (w) => L + (W - L - R) * w / Math.max(1, T2 - 1), y = (v) => T + (H - T - B) * (1 - v / top);
  const cum = Math.max(1, one.weekly.at(-1).dispensed), y2 = (v) => T + (H - T - B) * (1 - v / cum);
  let g = ""; for (let i = 0; i <= 4; i++) { const v = top * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--rule)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${n0(v)}</text>`; }
  for (let i = 0; i <= 4; i++) { const v = cum * i / 4; g += `<text x="${W - R + 6}" y="${y2(v) + 4}">${n0(v)}</text>`; }
  const gap = Math.max(4, Math.round(T2 / (wide ? 12 : 5) / 4) * 4); for (let w = 0; w < T2; w += gap) g += `<text x="${x(w)}" y="${H - B + 17}" text-anchor="middle">${w}</text>`;
  const pathTo = (f) => one.weekly.map((p, i) => `${x(i)},${y(f(p))}`).join("L");
  g += `<path d="M${pathTo((p) => p.depot + p.site)}L${x(T2 - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="var(--vi2)" opacity=".28"/>`;
  g += `<path d="M${pathTo((p) => p.site)}L${x(T2 - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="var(--vi)" opacity=".55"/>`;
  g += `<polyline points="${one.weekly.map((p, i) => `${x(i)},${y2(p.dispensed)}`).join(" ")}" fill="none" stroke="var(--ink)" stroke-width="2.5"/>`;
  one.batches.forEach((b) => { g += `<line x1="${x(b)}" x2="${x(b)}" y1="${T}" y2="${H - B}" stroke="var(--am)" stroke-width="2" stroke-dasharray="4 4"/>`; });
  if (one.batches.length) g += `<text class="s" x="${x(one.batches[0]) + 5}" y="${T + 12}">Batches made</text>`;
  $("#stock").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Kits in stock each week, falling as ${n0(cum)} kits are given out over ${T2} weeks.">${g}<line id="cur" y1="${T}" y2="${H - B}" stroke="var(--ink)" visibility="hidden"/></svg><div class="tip" hidden></div>
  <div class="key"><span style="--c:var(--vi);--o:.55">At the sites</span><span style="--c:var(--vi2);--o:.28">At the depot</span><span style="--c:var(--ink)">Given out so far (right)</span><span style="--c:var(--am)">Batch made</span></div><p class="sm soft" style="margin-top:4px">One run of the study, week by week. Weeks run along the bottom.</p>`;
  const svg = $("#stock svg"), tip = $("#stock .tip");
  svg.onpointermove = (ev) => { const r = svg.getBoundingClientRect(), w = Math.round(((ev.clientX - r.left) / r.width * W - L) / (W - L - R) * (T2 - 1)); if (w < 0 || w >= T2) return svg.onpointerleave(); const p = one.weekly[w];
    tip.hidden = false; tip.innerHTML = `${wk(w)}<br>Sites ${n0(p.site)} · depot ${n0(p.depot)}<br>Given out ${n0(p.dispensed)}${p.missed ? `<br>Short by ${n0(p.missed)}` : ""}`;
    const c = $("#cur"); c.setAttribute("x1", x(w)); c.setAttribute("x2", x(w)); c.setAttribute("visibility", "visible"); const px = x(w) / W * r.width; tip.style.left = `${Math.max(0, px > r.width / 2 ? px - tip.offsetWidth - 12 : px + 12)}px`; };
  svg.onpointerleave = () => { tip.hidden = true; $("#cur").setAttribute("visibility", "hidden"); };
}
function compare() {
  const { d, s, o } = view, M = 16, pol = S.policy, otherPol = pol === "fixed" ? "predict" : "fixed";
  const opts = [["As planned", null, pol], [POL[otherPol], null, otherPol],
    [`Overage ${ratio(Math.min(5, d.overage + 0.2))}`, { overage: Math.min(5, d.overage + 0.2) }, pol],
    [`Overage ${ratio(Math.max(0, d.overage - 0.2))}`, { overage: Math.max(0, d.overage - 0.2) }, pol],
    [`Shelf life ${Math.round(d.shelfWeeks * 1.5)} weeks`, { shelfWeeks: Math.min(520, Math.round(d.shelfWeeks * 1.5)) }, pol],
    [`Shipping in ${Math.max(0, d.leadWeeks - 1)} week${d.leadWeeks - 1 === 1 ? "" : "s"}`, { leadWeeks: Math.max(0, d.leadWeeks - 1) }, pol],
    [`${Math.max(1, d.batches + 2)} batches`, { batches: Math.min(24, d.batches + 2) }, pol]];
  const out = opts.map(([name, ch, p], i) => { const r = i === 0 ? s : i === 1 ? o : summarise(runs({ ...d, ...ch }, p, M)); return { name, r, isNow: i === 0 }; });
  const cost = (r) => r.made * d.kitCost + r.shipments * d.shipCost;
  $("#cmp").innerHTML = `<table><thead><tr><th class="l">Plan</th><th>Kits made</th><th>Visits short</th><th>Wasted</th><th>Shipments</th><th>Cost</th></tr></thead><tbody>${out.map((q) => `<tr class="${q.isNow ? "on" : ""}"><td class="l">${X(q.name)}</td><td>${n0(q.r.made)}</td><td style="color:${q.r.stockout < 0.01 ? "var(--ok)" : "var(--bad)"}">${pc(q.r.stockout)}</td><td>${pc(q.r.waste / Math.max(1, q.r.made))}</td><td>${n0(q.r.shipments)}</td><td>${short(cost(q.r))}</td></tr>`).join("")}</tbody></table><p class="sm soft" style="margin-top:10px">Each row is ${M} runs, so small differences are noise. The row you are on uses ${view.N} runs.</p>`;
  const pts = [0, 0.15, 0.3, 0.5, 0.75, 1].map((ov) => ({ ov, a: summarise(runs({ ...d, overage: ov }, "fixed", 8)).stockout, b: summarise(runs({ ...d, overage: ov }, "predict", 8)).stockout }));
  curve("#sweep", "Does more overage help?", pts.map((p) => [p.ov, p.a]), pts.map((p) => [p.ov, p.b]), (v) => ratio(v), "Overage");
  const sh = [0.5, 0.75, 1, 1.5, 2].map((f) => Math.round(d.shelfWeeks * f)), pts2 = sh.map((w) => ({ w, a: summarise(runs({ ...d, shelfWeeks: Math.min(520, w) }, "fixed", 8)), b: summarise(runs({ ...d, shelfWeeks: Math.min(520, w) }, "predict", 8)) }));
  curve("#shelf", "Longer shelf life, less thrown away", pts2.map((p) => [p.w, p.a.expired / Math.max(1, p.a.made)]), pts2.map((p) => [p.w, p.b.expired / Math.max(1, p.b.made)]), (v) => n0(v), "Shelf life, weeks");
}
function curve(id, title, a, b, fx, xlab) {
  const W = 480, H = 260, L = 50, R = 14, T = 16, B = 42, xs = a.map((p) => p[0]), top = Math.max(0.01, ...a.map((p) => p[1]), ...b.map((p) => p[1])) * 1.15;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), x = (v) => L + (W - L - R) * (x1 > x0 ? (v - x0) / (x1 - x0) : 0.5), y = (v) => T + (H - T - B) * (1 - v / top);
  let g = ""; for (let i = 0; i <= 3; i++) { const v = top * i / 3; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--rule)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${pc(v)}</text>`; }
  xs.forEach((v) => { g += `<text x="${x(v)}" y="${H - B + 17}" text-anchor="middle">${X(fx(v))}</text>`; });
  const line = (pts, col) => `<polyline points="${pts.map((p) => `${x(p[0])},${y(p[1])}`).join(" ")}" fill="none" stroke="${col}" stroke-width="2.5"/>` + pts.map((p) => `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="3.5" fill="${col}"/>`).join("");
  g += line(a, "var(--am)") + line(b, "var(--vi)") + `<text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">${X(xlab)}</text>`;
  $(id).innerHTML = `<h3 style="margin-top:0">${X(title)}</h3><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${X(title)}">${g}</svg><div class="key"><span style="--c:var(--am)">Fixed buffer</span><span style="--c:var(--vi)">Order to forecast</span></div><p class="sm soft">${X(id === "#sweep" ? "8 runs at each point. A flat line means overage is not the thing holding you back." : "8 runs at each point, so the lines wobble a little.")}</p>`;
}
function costs() {
  const { d, s, need } = view, made = s.made * d.kitCost, ship = s.shipments * d.shipCost, wasted = (s.expired + s.unused) * d.kitCost, given = s.dispensed * d.kitCost;
  $("#cost").innerHTML = `<table><thead><tr><th class="l">Item</th><th>Kits</th><th>Cost</th><th>Share</th></tr></thead><tbody>
  <tr><td class="l">Kits that reach patients</td><td>${n0(s.dispensed)}</td><td>${money(given)}</td><td>${pc(given / Math.max(1, made + ship))}</td></tr>
  <tr><td class="l">Kits out of date</td><td>${n0(s.expired)}</td><td>${money(s.expired * d.kitCost)}</td><td>${pc(s.expired * d.kitCost / Math.max(1, made + ship))}</td></tr>
  <tr><td class="l">Kits left on the shelf</td><td>${n0(s.unused)}</td><td>${money(s.unused * d.kitCost)}</td><td>${pc(s.unused * d.kitCost / Math.max(1, made + ship))}</td></tr>
  <tr><td class="l">Shipping</td><td></td><td>${money(ship)}</td><td>${pc(ship / Math.max(1, made + ship))}</td></tr>
  <tr class="on"><td class="l">Total</td><td>${n0(s.made)}</td><td>${money(made + ship)}</td><td>100%</td></tr></tbody></table>
  <p class="sm soft" style="margin-top:10px">Wasted kits cost ${money(wasted)}, which is ${pc(wasted / Math.max(1, made + ship))} of the bill. Making exactly what patients need (${n0(need)} kits) would cost ${money(need * d.kitCost)} before shipping, but would leave no cover for enrolment running fast or a shipment going astray.</p>`;
}
function summary() {
  const { d, s, need, N } = view;
  return ["Clinical supply forecast (proof of concept, made-up figures)", `${n0(d.patients)} patients, ${n0(d.sites)} sites, ${d.arms.map((a) => `${a.name} ${Math.round(a.share * 100)}%`).join(", ")}.`,
    `Expected need ${n0(need)} kits. Made ${n0(s.made)} at ${ratio(d.overage)} overage.`, `Given out ${n0(s.dispensed)}; out of date ${n0(s.expired)}; left over ${n0(s.unused)}.`,
    `Visits short of kits: ${pc(s.stockout)} (worst 1 run in 10: ${pc(s.p90)}).`, `Shipments ${n0(s.shipments)}. Policy: ${POL[S.policy]}.`,
    `Cost ${money(s.made * d.kitCost + s.shipments * d.shipCost)}, of which waste ${money((s.expired + s.unused) * d.kitCost)}.`, `From ${N} runs.`].join("\n");
}
const M = $("#main"), soon = (ms = 420) => { clearTimeout(timer); timer = setTimeout(run, ms); };
M.addEventListener("input", (ev) => { const t = ev.target; if (t.dataset.a && t.dataset.i !== undefined) S.arms[+t.dataset.i][t.dataset.a] = t.value; else if (t.dataset.k) S[t.dataset.k] = t.value; else return; if (t.dataset.k === "cur") return page(); soon(); });
M.addEventListener("change", (ev) => { if (ev.target.dataset.k === "lostOnStockout") { S.lostOnStockout = ev.target.value; soon(60); } });
M.addEventListener("click", (ev) => { const b = ev.target.closest("[data-a]"); if (!b || b.tagName !== "BUTTON") return; const a = b.dataset.a, i = +b.dataset.i;
  if (a === "add") { S.arms.push({ name: `Arm ${S.arms.length + 1}`, share: "0", kits: "2" }); page(); $(`#i-aname${S.arms.length - 1}`).focus(); }
  if (a === "del") { S.arms.splice(i, 1); page(); }
  if (a === "even") { const v = Math.round(1000 / S.arms.length) / 10; S.arms.forEach((q, j) => { q.share = String(j === S.arms.length - 1 ? Math.round((100 - v * (S.arms.length - 1)) * 10) / 10 : v); }); page(); }
  if (a === "pol") { S.policy = b.dataset.v; page(); $(`[data-v=${S.policy}]`).focus({ preventScroll: true }); }
  if (a === "reset") { S = BASE(); page(); scrollTo(0, 0); }
  if (a === "copy") { let t = "Fix the numbers first."; if (view) { navigator.clipboard.writeText(summary()).then(() => { $("#said").textContent = "Copied."; }, () => { $("#said").textContent = "Your browser blocked copying."; }); return; } $("#said").textContent = t; } });
let wd = innerWidth; addEventListener("resize", () => { if ((wd > 760) !== (innerWidth > 760) && view) stock(); wd = innerWidth; });
page();
