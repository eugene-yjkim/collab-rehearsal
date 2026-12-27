"use strict";
const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const won = (n) => n.toLocaleString("ko-KR") + "원";
const state = { images: [], profile: null, brand: null, angle: "", fixes: [], rounds: [] };
const DECISION = { 수락: "yes", 조건부: "maybe", 거절: "no" };
const SCORE = { 수락: 1, 조건부: 0.5, 거절: 0 };
const FIELDS = {
  instagram: [["followers", "팔로워"], ["avg_likes", "평균 좋아요"], ["avg_comments", "평균 댓글"], ["avg_saves", "평균 저장"]],
  blog: [["followers", "이웃"], ["daily_visitors", "하루 방문자"]],
};

async function api(path, body) {
  const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "입력값을 다시 확인해 주세요.");
  return data;
}
async function busy(button, job) {
  button.disabled = true; button.classList.add("busy");
  try { return await job(); } catch (e) { alert(e.message); } finally { button.disabled = false; button.classList.remove("busy"); }
}
const show = (id) => { $(id).hidden = false; $(id).scrollIntoView({ behavior: "smooth", block: "start" }); };
const platform = () => document.querySelector("[name=platform]:checked").value;
const list = (el, items) => el.replaceChildren(...items.map((t) => Object.assign(document.createElement("li"), { textContent: t })));

// 1. 캡처를 JPEG로 다시 그려 위치 정보 같은 메타데이터를 지운다
async function toJpeg(file) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * scale), height: Math.round(img.height * scale) });
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}
$("shots").onchange = async (e) => {
  const files = [...e.target.files].slice(0, 3);
  state.images = await Promise.all(files.map(toJpeg));
  $("thumbs").replaceChildren(...state.images.map((src, i) => Object.assign(new Image(), { src, alt: `캡처 ${i + 1}` })));
};

$("diagnose").onclick = () => busy($("diagnose"), async () => {
  const p = await api("/api/diagnose", { platform: platform(), images: state.images.map((s) => s.split(",")[1]), notes: $("notes").value });
  state.profile = p;
  $("nums").replaceChildren(...FIELDS[p.platform].map(([key, label]) => {
    const l = document.createElement("label"); l.textContent = label;
    const input = Object.assign(document.createElement("input"), { type: "number", min: 0, value: p[key] });
    input.oninput = () => (state.profile[key] = Math.max(0, parseInt(input.value) || 0));
    l.append(input); return l;
  }));
  $("mood").textContent = p.mood; $("summary").textContent = p.summary;
  list($("strengths"), p.strengths); list($("cautions"), p.cautions);
  $("profile").hidden = false;
});

// 2. 브랜드 추천
$("toMatch").onclick = () => busy($("toMatch"), async () => {
  const { picks } = await api("/api/match", state.profile);
  $("picks").replaceChildren(...picks.map((p) => {
    const b = document.createElement("button"); b.className = "pick"; b.type = "button";
    b.innerHTML = `<div><b></b><span class="tag">가상 예시</span><br><small></small></div><span class="fit"></span><p class="why"></p><p class="angle"></p>`;
    b.querySelector("b").textContent = p.brand.name;
    b.querySelector("small").textContent = `${p.brand.category} · ${p.brand.product} · 예산 ${p.brand.budget}`;
    b.querySelector(".fit").textContent = p.fit + "%";
    b.querySelector(".why").textContent = p.reason;
    b.querySelector(".angle").textContent = "제안 아이디어 · " + p.angle;
    b.onclick = () => choose(p, b);
    return b;
  }));
  show("s2");
});

async function choose(pick, el) {
  document.querySelectorAll(".pick").forEach((x) => x.classList.toggle("on", x === el));
  state.brand = pick.brand; state.angle = pick.angle;
  const r = await api("/api/rate", state.profile);
  $("range").textContent = r.product_only ? "제품 제공으로 시작" : `${won(r.low)} ~ ${won(r.high)}`;
  list($("basis"), r.basis);
  $("price").value = r.product_only ? 0 : r.low;
  $("pitch").value = ""; $("madeUp").hidden = true; $("changes").hidden = true;
  show("s3");
}

// 3. 제안서
$("draft").onclick = () => busy($("draft"), async () => {
  const out = await api("/api/pitch", { ...deal(), notes: "", angle: state.angle });
  $("pitch").value = out.text; madeUp(out.made_up);
});
const deal = () => ({ profile: state.profile, brand_id: state.brand.id, price: Math.max(0, parseInt($("price").value) || 0) });
function madeUp(nums) {
  $("madeUp").hidden = !nums.length;
  $("madeUp").textContent = nums.length ? `계정 정보에 없는 숫자가 있어요: ${nums.join(", ")}. 맞는지 확인해 주세요.` : "";
}

// 4. 리허설
// 사용자가 채워야 하는 [ ] 빈칸을 찾는다. 제목 맨 앞의 [협찬 제안] 같은 말머리는 빈칸이 아니다
function blanks(text) {
  const head = text.match(/^\s*제목\s*:\s*\[\s*[^\]\s][^\]]*\]/);
  const from = head ? head[0].length : 0;
  return [...text.slice(from).matchAll(/\[[^\]]*\]/g)].map((m) => ({ text: m[0], at: m.index + from }));
}
function blanksLeft() {
  const left = blanks($("pitch").value).map((b) => b.text);
  if (left.length) { alert(`빈칸 ${left.length}곳을 먼저 채워 주세요: ${left.slice(0, 3).join(" ")}`); $("pitch").focus(); }
  return left.length > 0;
}
let panel = [];
fetch("/api/panel").then((r) => r.json()).then((d) => (panel = d.marketers));
$("go").onclick = () => { if ($("pitch").value.trim().length < 20) return alert("제안서를 조금 더 써 주세요."); if (blanksLeft()) return; state.rounds = []; show("s4"); rehearse(); };
$("again").onclick = () => { if (!blanksLeft()) rehearse(); };

async function rehearse() {
  $("brandLine").textContent = `${state.brand.name}의 담당자 5명이 이 제안서를 받았다고 생각하고 반응해요. 실제 담당자가 아니라 AI가 연기하는 가상 인물이에요.`;
  for (const b of [$("revise"), $("again"), $("go")]) b.disabled = true;
  $("send").hidden = true; $("score").textContent = "읽는 중…";
  $("panel").replaceChildren(...panel.map((m) => {
    const el = document.createElement("article"); el.className = "m wait"; el.dataset.key = m.key;
    el.innerHTML = `<span class="face"></span><p class="who"><b></b><small></small></p><span class="badge">읽는 중</span><p class="say">…</p><p class="fix" hidden></p>`;
    el.querySelector(".face").textContent = m.name[0]; el.querySelector("b").textContent = m.name; el.querySelector("small").textContent = m.role;
    return el;
  }));
  const results = [];
  try {
    const res = await fetch("/api/rehearse", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...deal(), pitch: $("pitch").value }) });
    if (!res.ok) throw new Error("리허설을 시작하지 못했어요.");
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = "";
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      rest += value; const rows = rest.split("\n"); rest = rows.pop();
      for (const row of rows) { const r = JSON.parse(row); results.push(r); land(r); await wait(350); }
    }
  } catch (e) { alert(e.message); }
  const ok = results.filter((r) => r.ok);
  document.querySelectorAll(".m.wait").forEach((el) => { el.classList.remove("wait"); el.querySelector(".say").textContent = "답하지 못했어요. 다시 리허설해 주세요."; });
  if (ok.length) {
    const score = ok.reduce((s, r) => s + SCORE[r.decision], 0);
    const yes = ok.filter((r) => r.decision === "수락").length, maybe = ok.filter((r) => r.decision === "조건부").length;
    $("score").textContent = `5명 중 수락 ${yes}명, 조건부 ${maybe}명`;
    state.rounds.push(score); state.fixes = ok.filter((r) => r.decision !== "수락").map((r) => r.fix);
    if (!state.fixes.length) state.fixes = ok.map((r) => r.fix).slice(0, 2);
    list($("history"), state.rounds.map((s, i) => `${i + 1}차 ${s}점`));
    $("send").hidden = yes < 3;
  } else $("score").textContent = "담당자들과 연결되지 않았어요.";
  $("revise").disabled = !state.fixes.length; $("again").disabled = $("go").disabled = false;
}
function land(r) {
  const el = document.querySelector(`.m[data-key="${r.key}"]`); if (!el || !r.ok) return;
  el.classList.remove("wait"); el.classList.add(DECISION[r.decision]);
  el.querySelector(".badge").textContent = r.decision;
  el.querySelector(".say").textContent = r.line;
  const fix = el.querySelector(".fix"); fix.hidden = false; fix.textContent = r.fix;
  if (r.decision !== "거절") {
    const pay = Object.assign(document.createElement("p"), { className: "pay", textContent: r.would_pay ? `낼 수 있는 원고료 ${won(r.would_pay)}` : "제품 제공만 가능" });
    el.append(pay);
  }
}
$("revise").onclick = () => busy($("revise"), async () => {
  const out = await api("/api/revise", { ...deal(), pitch: $("pitch").value, fixes: state.fixes.slice(0, 5) });
  $("pitch").value = out.text; madeUp(out.made_up);
  list($("changeList"), out.changes); $("changes").hidden = !out.changes.length;
  $("s3").scrollIntoView({ behavior: "smooth" });
  $("again").disabled = false;
  const [first] = blanks($("pitch").value);
  if (first) { $("pitch").focus(); $("pitch").setSelectionRange(first.at, first.at + first.text.length); }
});
$("copy").onclick = async () => { await navigator.clipboard.writeText($("pitch").value); $("copy").textContent = "복사했어요"; };
