"use strict";
const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const won = (n) => n.toLocaleString("ko-KR") + "원";
const state = { images: [], profile: null, brand: null, angle: "", fixes: [], rounds: [], rehearsing: false };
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
let toastTimer;
function toast(text) {
  $("toast").textContent = text; $("toast").hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => ($("toast").hidden = true), 5000);
}
// AI가 일하는 동안 화면을 덮고, 끝나면 job이 돌려준 화면으로 넘어간다
async function busy(message, job, scene = "") {
  $("loaderText").textContent = message; $("loader").className = `loader ${scene}`; $("loader").hidden = false; $("app").inert = true;
  let next;
  try { next = await job(); if (scene) { $("loader").classList.add("leaving"); await wait(420); } } catch (e) { toast(e.message); } finally { $("loader").hidden = true; $("app").inert = false; }
  if (next) await go(next);
}

// 화면 전환
const ORDER = ["home", "s1", "s1b", "s2", "s3", "s4", "s5"];
const opened = new Set(["home", "s1"]);
let current = "home";
function lock(id) { opened.delete(id); paintRail(); }
function paintRail() {
  const step = current === "s1b" ? "s1" : current;
  $("rail").hidden = current === "home";
  document.querySelectorAll(".rail button").forEach((b) => {
    b.disabled = !opened.has(b.dataset.go);
    if (b.dataset.go === step) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
  });
}
async function go(id, { record = true } = {}) {
  opened.add(id);
  if (id === current) return paintRail();
  document.documentElement.dataset.dir = ORDER.indexOf(id) < ORDER.indexOf(current) ? "back" : "next";
  const swap = () => {
    if (id === "s5") { $("final").textContent = $("pitch").value; $("dmDone").hidden = true; }
    $(current).hidden = true; $(id).hidden = false; current = id;
    paintRail(); window.scrollTo(0, 0); $(id).querySelector("h1,h2").focus({ preventScroll: true });
  };
  if (record) history.pushState({ screen: id }, "");
  if (!document.startViewTransition) return swap();
  const move = document.startViewTransition(swap);
  move.ready.catch(() => {}); // 창이 가려져 있으면 움직임만 건너뛴다
  await move.updateCallbackDone;
}
history.replaceState({ screen: "home" }, "");
window.onpopstate = (e) => { const id = e.state?.screen; go(opened.has(id) ? id : "home", { record: false }); };
document.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => go(b.dataset.go === "s1" && current !== "s1b" && state.profile ? "s1b" : b.dataset.go)));
$("start").onclick = () => go("s1");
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

$("diagnose").onclick = () => busy("계정 분위기를 읽고 있어요", async () => {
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
  return "s1b";
}, "swirl");

// 2. 브랜드 추천
$("toMatch").onclick = () => busy("어울리는 브랜드를 고르고 있어요", async () => {
  const { picks } = await api("/api/match", state.profile);
  $("picks").replaceChildren(...picks.map((p) => {
    const b = document.createElement("button"); b.className = "pick"; b.type = "button";
    b.innerHTML = `<div class="cover"></div><div><span class="tag">가상 예시</span><div class="name"><b></b><span class="fit"></span></div><small class="what"></small><small class="budget"></small></div><p class="why"></p><p class="angle"></p>`;
    paintCover(b.querySelector(".cover"), p.brand.id);
    b.querySelector("b").textContent = p.brand.name;
    b.querySelector(".what").textContent = p.brand.product;
    b.querySelector(".budget").textContent = `예산: ${p.brand.budget}`;
    b.querySelector(".fit").textContent = p.fit + "%";
    b.querySelector(".why").textContent = p.reason;
    b.querySelector(".angle").textContent = "제안 아이디어 · " + p.angle;
    b.onclick = () => choose(p, b).catch((e) => toast(e.message));
    return b;
  }));
  return "s2";
});

async function choose(pick, el) {
  if (state.rehearsing) return toast("리허설이 끝난 뒤에 바꿀 수 있어요.");
  document.querySelectorAll(".pick").forEach((x) => x.classList.toggle("on", x === el));
  if (state.brand?.id === pick.brand.id && opened.has("s3")) return go("s3"); // 같은 브랜드면 쓰던 제안서를 남긴다
  state.brand = pick.brand; state.angle = pick.angle;
  const r = await api("/api/rate", state.profile);
  $("range").textContent = r.product_only ? "제품 제공으로 시작" : `${won(r.low)} ~ ${won(r.high)}`;
  list($("basis"), r.basis);
  $("price").value = r.product_only ? 0 : r.low;
  $("pitch").value = ""; $("madeUp").hidden = true; $("changes").hidden = true;
  for (const id of ["dealCover", "playCover"]) paintCover($(id), state.brand.id);
  $("dealBrand").textContent = state.brand.name; $("playBrand").textContent = `${state.brand.name} 담당자 5명`;
  resetRounds(); lock("s4"); lock("s5");
  $("handle").value = ""; // 다른 브랜드에게 잘못 보내지 않게 비운다
  await go("s3");
}

// 3. 제안서
function resetRounds() { state.rounds = []; $("go").textContent = "리허설 시작"; }
$("draft").onclick = () => busy("제안서 초안을 쓰고 있어요", async () => {
  const out = await api("/api/pitch", { ...deal(), notes: "", angle: state.angle });
  $("pitch").value = out.text; madeUp(out.made_up); $("changes").hidden = true; resetRounds();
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
async function blanksLeft() {
  const left = blanks($("pitch").value);
  if (!left.length) return false;
  await go("s3"); selectBlank();
  toast(`빈칸 ${left.length}곳을 먼저 채워 주세요: ${left.slice(0, 3).map((b) => b.text).join(" ")}`);
  return true;
}
function selectBlank() {
  const [first] = blanks($("pitch").value);
  if (first) { $("pitch").focus(); $("pitch").setSelectionRange(first.at, first.at + first.text.length); }
}
let panel = [];
fetch("/api/panel").then((r) => r.json()).then((d) => { panel = d.marketers; $("crew").innerHTML = panel.map((m) => face(m.key)).join(""); });
$("go").onclick = async () => {
  if ($("pitch").value.trim().length < 20) return toast("제안서를 조금 더 써 주세요.");
  if (await blanksLeft()) return;
  await go("s4"); rehearse();
};
$("again").onclick = async () => { if (!(await blanksLeft())) rehearse(); };

async function rehearse() {
  $("brandLine").textContent = "실제 담당자가 아니라 AI가 연기하는 가상 인물이에요.";
  state.rehearsing = true; for (const b of [$("revise"), $("again"), $("go"), $("draft")]) b.disabled = true;
  $("toSend").hidden = true; $("revise").className = "primary"; lock("s5"); $("score").textContent = "읽는 중…";
  $("panel").replaceChildren(...panel.map((m) => {
    const el = document.createElement("article"); el.className = "m wait"; el.dataset.key = m.key;
    el.innerHTML = `${face(m.key)}<div class="body"><p class="who"><b></b><small></small></p><p class="say">읽는 중이에요</p><p class="fix" hidden></p></div><div class="end"><span class="eq"><i></i><i></i><i></i><i></i></span></div>`;
    el.querySelector("b").textContent = m.name; el.querySelector("small").textContent = m.role;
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
  } catch (e) { toast(e.message); }
  const ok = results.filter((r) => r.ok);
  document.querySelectorAll(".m.wait").forEach((el) => { el.classList.remove("wait"); el.querySelector(".eq").remove(); el.querySelector(".say").textContent = "답하지 못했어요. 다시 리허설해 주세요."; });
  if (ok.length) {
    const score = ok.reduce((s, r) => s + SCORE[r.decision], 0);
    const yes = ok.filter((r) => r.decision === "수락").length, maybe = ok.filter((r) => r.decision === "조건부").length;
    $("score").textContent = `5명 중 수락 ${yes}명, 조건부 ${maybe}명`;
    state.rounds.push(score); state.fixes = ok.filter((r) => r.decision !== "수락").map((r) => r.fix);
    if (!state.fixes.length) state.fixes = ok.map((r) => r.fix).slice(0, 2);
    list($("history"), state.rounds.map((s, i) => `${i + 1}차 ${s}점`));
    $("go").textContent = "다시 리허설";
    if (yes >= 3) { $("toSend").hidden = false; $("revise").className = "ghost"; opened.add("s5"); paintRail(); }
  } else $("score").textContent = "담당자들과 연결되지 않았어요.";
  $("revise").disabled = !state.fixes.length; for (const id of ["again", "go", "draft"]) $(id).disabled = false;
  state.rehearsing = false;
}
function land(r) {
  const el = document.querySelector(`.m[data-key="${r.key}"]`); if (!el || !r.ok) return;
  el.classList.remove("wait"); el.classList.add(DECISION[r.decision]);
  const end = el.querySelector(".end"); end.replaceChildren(Object.assign(document.createElement("span"), { className: "badge", textContent: r.decision }));
  el.querySelector(".say").textContent = r.line;
  const fix = el.querySelector(".fix"); fix.hidden = false; fix.textContent = r.fix;
  if (r.decision !== "거절") {
    const pay = Object.assign(document.createElement("p"), { className: "pay", textContent: r.would_pay ? `낼 수 있는 원고료 ${won(r.would_pay)}` : "제품 제공만 가능" });
    end.append(pay);
  }
}
$("revise").onclick = async () => { await busy("지적받은 곳을 고치고 있어요", async () => {
  const out = await api("/api/revise", { ...deal(), pitch: $("pitch").value, fixes: state.fixes.slice(0, 5) });
  $("pitch").value = out.text; madeUp(out.made_up);
  list($("changeList"), out.changes); $("changes").hidden = !out.changes.length;
  return "s3";
}); if (current === "s3") selectBlank(); };

// 5. 보내기
$("toSend").onclick = () => go("s5");
// 인스타그램은 처음 말을 거는 자동 DM을 막아 두었다. 그래서 복사와 DM 창 열기까지만 하고, 전송은 사람이 누른다
const dmText = () => $("pitch").value.replace(/^\s*제목\s*:.*\n+/, "").trim(); // DM에는 제목 칸이 없다
function readHandle(text) {
  const id = text.trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?#].*$/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(id) ? id : "";
}
const onPhone = () => /Android|iPhone|iPad/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { toast("복사하지 못했어요. 글을 직접 선택해 복사해 주세요."); return false; }
}
$("dm").onclick = async () => {
  const id = readHandle($("handle").value);
  if (!id) { $("handle").focus(); return toast("브랜드 인스타 아이디를 확인해 주세요. 영문, 숫자, 점, 밑줄만 쓸 수 있어요."); }
  $("handle").value = id; // 주소나 @를 붙여넣었으면 아이디만 남긴다
  if (await blanksLeft()) return;
  if (!(await copyText(dmText()))) return;
  const phone = onPhone(); // DM 바로 열기 링크(ig.me)는 PC 웹에서 지원되지 않아 프로필을 연다
  const opened = window.open(phone ? `https://ig.me/m/${id}` : `https://www.instagram.com/${id}/`, "_blank");
  if (opened) opened.opener = null;
  $("dmDone").textContent = !opened ? "글은 복사했지만 새 창이 막혔어요. 팝업을 허용하고 다시 눌러 주세요."
    : phone ? "복사했어요. 열린 DM 창에 붙여넣고, 읽어본 뒤 직접 보내세요."
    : `복사했어요. @${id} 프로필에서 '메시지 보내기'를 눌러 붙여넣고, 읽어본 뒤 직접 보내세요.`;
  $("dmDone").hidden = false;
};
$("copy").onclick = async () => { if (await copyText($("pitch").value)) toast("복사했어요. 이제 직접 보내면 돼요."); };
