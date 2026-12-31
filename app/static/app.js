"use strict";
const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const won = (n) => n.toLocaleString("ko-KR") + "원";
const money = (n) => (n && n % 10000 === 0 ? `${(n / 10000).toLocaleString("ko-KR")}만 원` : won(n));
const state = { images: [], profile: null, picks: {}, brand: null, angle: "", fixes: [], rounds: [], last: {}, verdict: null, rehearsing: false, managed: false, auto: null };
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
const ORDER = ["home", "s1", "s1b", "agent", "s2", "s3", "s4", "s5"];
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
    if (id === "s5") { $("final").textContent = $("pitch").value; $("dmDone").hidden = true; blankOk = false; paintAuto(); }
    $(current).hidden = true; $(id).hidden = false; current = id;
    paintRail(); window.scrollTo(0, 0); $(id).querySelector("h1,h2").focus({ preventScroll: true }); save();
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
$("start").onclick = () => { if (!$("resume").hidden) { sessionStorage.removeItem(SAVE); $("resume").hidden = true; } go("s1"); };

// 새로고침해도 이어서 할 수 있게 이 탭에만 적어 둔다. 사진은 남기지 않고, 탭을 닫으면 사라진다
const SAVE = "rehearsal2"; // 저장하는 모양이 바뀌면 번호를 올린다
function save() {
  if (!state.profile) return;
  try {
    sessionStorage.setItem(SAVE, JSON.stringify({ screen: current, notes: $("notes").value, profile: state.profile, picks: state.picks, scale: size, auto: state.auto?.done ? state.auto : null, managed: state.managed, verdict: state.managed ? state.verdict : null,
      brandId: state.brand?.id, price: $("price").value, pitch: $("pitch").value }));
  } catch { /* 저장 공간이 막혀 있으면 그냥 쓴다 */ }
}
function saved() { try { return JSON.parse(sessionStorage.getItem(SAVE)); } catch { return null; } }
$("resume").hidden = !saved()?.profile;
$("resume").onclick = async () => {
  const s = saved(); if (!s) return;
  $("resume").hidden = true; $("notes").value = s.notes;
  document.querySelector(`[name=platform][value=${s.profile.platform}]`).checked = true;
  paintProfile(s.profile); opened.add("s1b");
  state.picks = s.picks; setScale(s.scale);
  if (Object.keys(s.picks).length) { paintPicks(); opened.add("s2"); }
  if (s.auto) { state.auto = s.auto; paintAll(); opened.add("agent"); }
  const pick = [...Object.values(s.picks).flat(), ...(s.auto?.lanes.map((l) => l.pick) || [])].find((p) => p.brand.id === s.brandId);
  if (pick) {
    try { await openBrand(pick); } catch (e) { return toast(e.message); }
    if (s.managed) { state.managed = true; state.verdict = s.verdict; }
    opened.add("s3"); $("price").value = s.price; setPitch(s.pitch);
    markPick();
  }
  go(["s4", "s5"].includes(s.screen) ? "s3" : s.screen); // 담당자 반응은 남기지 않으니 제안서부터 다시 본다
};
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
  try { state.images = await Promise.all(files.map(toJpeg)); }
  catch { state.images = []; e.target.value = ""; toast("읽지 못하는 사진이 있어요. 화면 캡처(PNG, JPG)로 올려 주세요."); }
  $("thumbs").replaceChildren(...state.images.map((src, i) => Object.assign(new Image(), { src, alt: `캡처 ${i + 1}` })));
};

$("sample").onclick = () => {
  if ($("notes").value.trim()) return toast("이미 쓴 글이 있어서 그대로 뒀어요.");
  $("notes").value = "평일 아침마다 홈카페 사진을 올려요. 원두는 동네 로스터리 위주예요. 팔로워는 1,840명이고 게시물마다 좋아요 143개, 댓글 11개, 저장 58개쯤 달려요. 핸드드립 레시피 글이 가장 많이 저장됐어요.";
};

const diagnose = (next) => busy("계정 분위기를 읽고 있어요", async () => {
  const p = await api("/api/diagnose", { platform: platform(), images: state.images.map((s) => s.split(",")[1]), notes: $("notes").value });
  paintProfile(p); state.picks = {}; stopAuto(); state.auto = null; lock("agent");
  return next();
}, "swirl");
$("diagnose").onclick = () => diagnose(() => "s1b");
$("hand").onclick = async () => {
  await diagnose(() => (hasSize() ? "agent" : "s1b"));
  if (current === "agent") return manage();
  if (current === "s1b") toast("캡처에서 숫자를 읽지 못했어요. 숫자를 적으면 바로 시작할게요.");
};
// 원고료 계산에 꼭 필요한 숫자. 모르면 맡기기 전에 사람에게 묻는다
const hasSize = () => (state.profile.platform === "blog" ? state.profile.daily_visitors : state.profile.followers) > 0;
function paintProfile(p) {
  state.profile = p;
  $("nums").replaceChildren(...FIELDS[p.platform].map(([key, label]) => {
    const l = document.createElement("label"); l.textContent = label;
    const input = Object.assign(document.createElement("input"), { type: "number", min: 0, value: p[key] });
    input.oninput = () => (state.profile[key] = Math.max(0, parseInt(input.value) || 0));
    l.append(input); return l;
  }));
  $("mood").textContent = p.mood; $("summary").textContent = p.summary;
  list($("strengths"), p.strengths); list($("cautions"), p.cautions);
}

// AI 매니저: 서버가 한 줄씩 보내는 진행 상황을 state.auto에 쌓고, 바뀐 곳만 다시 그린다
let line = null; // 진행 중인 연결. 끊으면 서버도 남은 AI 호출을 멈춘다
function stopAuto() { line?.abort(); line = null; }
$("toAuto").onclick = async () => {
  if (!hasSize()) return toast(state.profile.platform === "blog" ? "하루 방문자 수를 적어 주세요." : "팔로워 수를 적어 주세요.");
  await go("agent"); manage();
};
$("againAuto").onclick = () => manage([...(state.auto.skip || []), ...state.auto.lanes.map((l) => l.pick.brand.source)].slice(-12)); // 이미 본 곳은 빼고 찾는다
$("stopAuto").onclick = () => stopAuto();
$("manual").onclick = () => $("toMatch").click();
async function manage(skip = []) {
  stopAuto(); const mine = (line = new AbortController());
  state.auto = { queries: [], pages: [], lanes: [], skip, done: false, note: "" }; paintAll();
  const auto = state.auto;
  try {
    const res = await fetch("/api/manager", { method: "POST", signal: mine.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ profile: state.profile, skip }) });
    if (!res.ok) throw new Error();
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = "";
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      rest += value; const rows = rest.split("\n"); rest = rows.pop();
      for (const row of rows) if (state.auto === auto) hear(JSON.parse(row));
    }
  } catch { if (!mine.signal.aborted) auto.note = "연결이 끊겼어요. 다시 시도해 주세요."; }
  if (state.auto !== auto) return; // 그사이 새로 시작했다
  if (mine.signal.aborted) auto.note = "여기까지만 했어요.";
  for (const l of auto.lanes) if (!["done", "failed"].includes(l.step)) { l.step = "failed"; paintLane(l); }
  auto.done = true; if (line === mine) line = null;
  if (!auto.lanes.length) paintLanes(); // 기다리는 모양을 치운다
  paintAutoHead(); save();
}
function hear(e) {
  const auto = state.auto, lane = auto.lanes[e.lane];
  if (e.type === "query") auto.queries.push(e.text);
  else if (e.type === "page") auto.pages.push(e.url);
  else if (e.type === "error") auto.note = e.text;
  else if (e.type === "brands") {
    auto.lanes = e.picks.map((pick, i) => ({ i, pick: { ...pick, brand: { ...pick.brand, id: `auto-${Date.now()}-${i}` } }, step: "writing", turn: 0, now: {}, rounds: [], say: null }));
    paintLanes();
  } else if (lane) {
    if (e.type === "reading") { lane.step = "reading"; lane.turn = e.turn; lane.now = lane.rounds[e.turn] = {}; }
    else if (e.type === "reaction" && e.ok) {
      lane.now[e.key] = e.decision;
      lane.say = { key: e.key, decision: e.decision, line: e.line };
      if (e.turn === 0 && e.decision !== "수락" && (!lane.hurt || (e.decision === "거절" && lane.hurt.decision !== "거절"))) lane.hurt = lane.say; // 처음 들은 가장 아픈 말
    } else if (e.type === "fixing") lane.step = "fixing";
    else if (e.type === "done") Object.assign(lane, { step: "done", now: lane.rounds[e.turn], result: { pitch: e.pitch, made_up: e.made_up, changes: e.changes, price: e.price, first: e.first, yes: e.yes, all: e.all, turn: e.turn } });
    else if (e.type === "failed") lane.step = "failed";
    paintLane(lane);
  }
  paintAutoHead();
}
const siteOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
const linkTo = (url, text) => (/^https?:\/\//.test(url || "") ? make("a", { href: url, target: "_blank", rel: "noopener noreferrer", textContent: text }) : make("span", { textContent: text }));
const DOOR = { open: ["yes", "제안을 받는 곳"], closed: ["none", "지난 모집"], unknown: ["maybe", "협찬 의사 모름"] };
const STEP = { writing: "제안서를 쓰고 있어요", fixing: "퇴짜 맞은 곳을 고치고 있어요", failed: "제안서를 끝내지 못했어요" };
function paintAll() { paintLanes(); paintAutoHead(); }
function paintAutoHead() {
  const a = state.auto, p = state.profile, ready = a.lanes.filter((l) => l.step === "done").length;
  $("autoTitle").textContent = !a.done ? "AI 매니저가 일하고 있어요" : ready ? `제안서 ${ready}개를 준비했어요` : "이번에는 준비하지 못했어요";
  $("autoHint").textContent = !a.done ? (a.lanes.length ? "브랜드마다 쓰고, 다섯 명에게 보이고, 고치기를 반복해요." : a.pages.length ? "열어 본 페이지에서 브랜드를 고르고 있어요." : a.queries.length ? "검색 결과에서 브랜드 페이지를 열어 보고 있어요. 모두 2분쯤 걸려요." : "웹에서 어울리는 브랜드를 찾고 있어요. 2분쯤 걸려요.")
    : [a.note, ready ? "마음에 드는 곳을 골라 빈칸만 채우면 돼요. 보내는 건 직접 해요." : ""].filter(Boolean).join(" ");
  $("readNums").textContent = FIELDS[p.platform].map(([key, label]) => `${label} ${p[key].toLocaleString("ko-KR")}`).join(" · ");
  $("fixNums").hidden = !a.done;
  const trail = $("trail"); if (!a.queries.length) trail.replaceChildren(); // 새로 생긴 말만 붙인다. 다 다시 그리면 깜빡인다
  const count = trail.querySelector("b") || make("b");
  a.queries.slice(trail.querySelectorAll("span").length).forEach((q) => (count.isConnected ? count.before(make("span", { textContent: q })) : trail.append(make("span", { textContent: q }))));
  if (a.pages.length) { count.textContent = `페이지 ${a.pages.length}곳 확인`; if (!count.isConnected) trail.append(count); }
  $("lanes").classList.toggle("empty", !a.lanes.length && !a.done);
  $("stopAuto").hidden = a.done; $("againAuto").hidden = $("manual").hidden = !a.done;
}
function paintLanes() {
  const lanes = state.auto.lanes;
  $("lanes").replaceChildren(...(lanes.length || state.auto.done ? lanes.map(laneCard) : [0, 1, 2].map(() => make("div", { className: "lane blank" }, make("i"), make("i"), make("i")))));
  lanes.forEach(paintLane);
}
function laneCard(l) {
  const b = l.pick.brand, [tone, text] = DOOR[b.door] || DOOR.unknown;
  const el = make("article", { className: "lane" }); el.dataset.i = l.i;
  const crew = make("div", { className: "crew" });
  crew.innerHTML = panel[b.scale].map((m) => `<span class="mini" data-key="${m.key}">${face(m.key)}<i></i></span>`).join("");
  const open = make("button", { className: "primary small", type: "button", hidden: true, textContent: "제안서 보기" });
  open.setAttribute("aria-label", `${b.name} 제안서 보기`);
  open.onclick = () => openManaged(l).catch((e) => toast(e.message));
  el.append(make("div", { className: "top" }, make("span", { className: `sure s-${tone}`, textContent: text }), make("h3", { textContent: b.name }),
      make("p", { className: "fine" }, b.signal === "모름" ? "협찬을 원한다는 글은 못 찾았어요. " : `“${b.quotes.signal}” `, linkTo(b.source, siteOf(b.source)))),
    make("p", { className: "idea", textContent: l.pick.angle }), crew, make("p", { className: "now" }), make("p", { className: "quote" }), make("ul", { className: "did" }), open);
  return el;
}
function paintLane(l) {
  const el = document.querySelector(`.lane[data-i="${l.i}"]`); if (!el) return;
  const r = l.result, q = (sel) => el.querySelector(sel);
  el.classList.toggle("ready", l.step === "done");
  el.querySelectorAll(".mini").forEach((m) => {
    const d = l.now[m.dataset.key]; m.className = `mini ${DECISION[d] || (l.step === "reading" ? "wait" : "")}`;
    m.querySelector("i").textContent = d || "";
  });
  q(".now").textContent = r ? (r.turn && r.yes > r.first ? `수락 ${r.first}명에서 ${r.yes}명으로` : r.turn ? `고친 뒤 ${r.all}명 중 ${r.yes}명 수락` : `첫 제안서로 ${r.all}명 중 ${r.yes}명 수락`)
    : l.step === "reading" ? `${["첫 제안서를", "고친 제안서를", "다시 고친 제안서를"][l.turn]} 다섯 명이 읽고 있어요` : STEP[l.step];
  const say = r ? l.hurt : l.say, who = say && panel[l.pick.brand.scale].find((m) => m.key === say.key);
  q(".quote").textContent = who ? `${r ? "처음 들은 말, " : ""}${who.name}: ${say.line}` : "";
  list(q(".did"), r ? r.changes.slice(0, 3) : []);
  q(".primary").hidden = !r;
}
async function openManaged(l) {
  if (state.rehearsing) return toast("리허설이 끝난 뒤에 바꿀 수 있어요.");
  if (state.brand?.id === l.pick.brand.id && opened.has("s3")) return go("s3"); // 고치던 글을 지우지 않는다
  await openBrand(l.pick);
  const r = l.result;
  state.managed = true; state.verdict = { yes: r.yes, all: r.all }; state.last = { ...l.now };
  $("price").value = r.price; setPitch(r.pitch); madeUp(r.made_up);
  list($("changeList"), r.changes); $("changes").hidden = !r.changes.length;
  $("go").textContent = "직접 리허설 해보기"; opened.add("s5");
  await go("s3"); focusBlank();
}

// 2. 브랜드 추천
const SCALE_HINT = {
  small: "사장님이나 작은 팀이 직접 읽어요.",
  big: "메일함을 거르는 대리부터 결재하는 팀장까지 다섯 명이 읽어요. 더 까다로워요.",
  real: "내가 찾은 브랜드로 연습하고 실제로 보내요.",
};
let size = "small"; // 지금 화면에 보이는 쪽. 새로 고르다가 실패하면 여기로 되돌아온다
function setScale(next) {
  size = next; document.querySelector(`[name=scale][value=${next}]`).checked = true; $("scaleHint").textContent = SCALE_HINT[next];
  $("pickHint").textContent = next === "real" ? "실제로 있는 브랜드를 직접 찾아 넣어요." : "연습용 가상 예시 브랜드예요. 하나를 골라 주세요.";
}
setScale("small");
async function findPicks(size) {
  const { picks } = await api(`/api/match?scale=${size}`, state.profile);
  state.picks[size] = picks;
}
$("toMatch").onclick = () => busy("어울리는 브랜드를 고르고 있어요", async () => {
  state.picks = state.picks.real ? { real: state.picks.real } : {}; // 계정 숫자를 고쳤을 수 있으니 추천은 새로 받는다
  if (size !== "real") await findPicks(size);
  paintPicks();
  return "s2";
});
document.querySelectorAll("[name=scale]").forEach((r) => (r.onchange = async () => {
  const next = r.value, before = size; setScale(next);
  if (next !== "real" && !state.picks[next]) { // 한 번 고른 크기는 다시 묻지 않아 비용이 더 들지 않는다
    await busy(next === "big" ? "큰 브랜드를 고르고 있어요" : "작은 브랜드를 고르고 있어요", () => findPicks(next));
    if (!state.picks[next]) return setScale(before);
  }
  paintPicks(); save();
}));
const markPick = () => document.querySelectorAll(".pick").forEach((x) => x.classList.toggle("on", x.dataset.id === state.brand?.id));
function paintPicks() {
  $("picks").hidden = size === "real"; $("real").hidden = size !== "real";
  if (size === "real") return paintReal();
  $("picks").replaceChildren(...state.picks[size].map((p) => {
    const b = document.createElement("button"); b.className = "pick"; b.type = "button"; b.dataset.id = p.brand.id;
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
  markPick();
}

// 진짜 브랜드: 사용자가 광고 라이브러리에서 고르고 붙여넣는다. 자동으로 긁어오지 않는다
const adLibrary = (word) => `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=KR&q=${encodeURIComponent(word)}`;
const ROWS = [["signal", "광고 신호"], ["product", "제품"], ["size", "규모"], ["budget", "협찬 예산"], ["contact", "문의 창구"], ["wants", "원하는 콘텐츠"], ["tone", "분위기"]];
const GUESS = ["wants", "tone"];
const sure = (brand, key) => ((brand[key] ?? "모름") === "모름" ? "모름" : GUESS.includes(key) ? "짐작" : "확인");
function paintReal() {
  const words = state.profile.searches?.length ? state.profile.searches : state.profile.fits;
  $("words").replaceChildren(...words.map((w) => make("a", { href: adLibrary(w), target: "_blank", rel: "noopener noreferrer", textContent: w })));
  const pick = state.picks.real?.[0];
  if (!pick) return $("found").replaceChildren(make("p", { className: "soft", textContent: "붙여넣은 글에서 확인된 것과 짐작한 것을 나눠서 보여줘요. 글에 없는 건 모름으로 남겨요." }));
  const brand = pick.brand;
  const name = make("input", { type: "text", maxLength: 60, value: brand.name, placeholder: "브랜드 이름을 적어 주세요" });
  name.setAttribute("aria-label", "브랜드 이름");
  name.oninput = () => { brand.name = name.value.trim(); if (state.brand?.id === brand.id) paintBrandName(); save(); };
  const facts = make("dl", {}, ...ROWS.map(([key, label]) => {
    const kind = sure(brand, key), dd = make("dd", {}, make("span", { className: `sure s-${{ 확인: "yes", 짐작: "maybe", 모름: "none" }[kind]}`, textContent: kind }));
    if (kind !== "모름") dd.append(make("b", { textContent: brand[key] }), make("small", { textContent: `“${brand.quotes[key]}”` }));
    return make("div", {}, make("dt", { textContent: label }), dd);
  }));
  const readers = make("div", { className: "seg" }, ...[["small", "사장님이 직접"], ["big", "마케팅팀"]].map(([value, text]) => {
    const input = make("input", { type: "radio", name: "reader", value, checked: brand.scale === value });
    input.onchange = () => { brand.scale = value; if (state.brand?.id === brand.id) { resetRounds(); lock("s4"); lock("s5"); } save(); };
    return make("label", {}, input, make("span", { textContent: text }));
  }));
  readers.setAttribute("role", "radiogroup"); readers.setAttribute("aria-label", "제안서를 읽을 사람");
  const start = make("button", { className: "primary", type: "button", textContent: "이 브랜드에 제안하기" });
  start.onclick = () => { if (!brand.name) { name.focus(); return toast("브랜드 이름을 적어 주세요."); } choose(pick).catch((e) => toast(e.message)); };
  $("found").replaceChildren(make("div", { className: "name" }, name, make("span", { className: "fit", textContent: `${pick.fit}%` })),
    make("p", { textContent: pick.reason }), facts, make("p", { className: "fine", textContent: `제안 아이디어 · ${pick.angle}` }),
    make("div", { className: "readers" }, make("span", { textContent: "누가 읽을 것 같나요?" }), readers), start);
}
$("readBrand").onclick = async () => {
  const text = $("adText").value.trim();
  if (text.length < 20) { $("adText").focus(); return toast("광고 문구나 상품 소개를 조금 더 붙여넣어 주세요."); }
  let done = false;
  await busy("어떤 브랜드인지 읽고 있어요", async () => {
    const pick = await api("/api/brand", { profile: state.profile, text });
    pick.brand.id = `real-${Date.now()}`; state.picks.real = [pick]; paintReal(); save(); done = true;
  });
  if (done) $("found").scrollIntoView({ block: innerWidth > 860 ? "nearest" : "start" });
};

async function choose(pick, el) {
  if (state.rehearsing) return toast("리허설이 끝난 뒤에 바꿀 수 있어요.");
  document.querySelectorAll(".pick").forEach((x) => x.classList.toggle("on", x === el));
  if (state.brand?.id === pick.brand.id && opened.has("s3")) return go("s3"); // 같은 브랜드면 쓰던 제안서를 남긴다
  await openBrand(pick);
  await go("s3");
}
async function openBrand(pick) {
  state.brand = pick.brand; state.angle = pick.angle; state.managed = false; state.verdict = null;
  const r = await api("/api/rate", state.profile);
  const ref = r.product_only && r.reference;
  $("reference").hidden = !ref; $("reference").textContent = ref ? `원고료를 부른다면 ${won(ref.low)} ~ ${won(ref.high)} 정도예요.` : "";
  $("source").textContent = r.source.name; $("source").href = r.source.url;
  $("range").textContent = r.product_only ? "제품 협찬으로 시작" : `${won(r.low)} ~ ${won(r.high)}`;
  list($("basis"), r.basis);
  $("price").value = r.product_only ? 0 : r.low;
  setPitch(""); $("madeUp").hidden = true;
  const known = (key, label) => (sure(state.brand, key) === "모름" ? `${label}: 모름` : state.brand.real && GUESS.includes(key) ? `${state.brand[key]} (짐작)` : state.brand[key]);
  list($("brief"), [known("wants", "원하는 콘텐츠"), known("tone", "분위기"), known("budget", "협찬 예산")]);
  $("changes").hidden = true;
  for (const id of ["dealCover", "playCover"]) paintCover($(id), state.brand.real ? "real" : state.brand.id);
  paintBrandName();
  resetRounds(); lock("s4"); lock("s5");
  $("handle").value = ""; // 다른 브랜드에게 잘못 보내지 않게 비운다
}

function paintBrandName() {
  $("dealBrand").textContent = state.brand.name;
  $("playBrand").textContent = state.brand.real ? `${state.brand.name}에 보내기 전 연습` : `${state.brand.name} 담당자 5명`;
}

// 3. 제안서
// 제안서 글을 바꿀 때는 항상 이 함수로: 빈칸 목록, 버튼, 자동 저장이 같이 따라온다
function setPitch(text) { $("pitch").value = text; touched(); }
function touched() {
  const empty = $("pitch").value.trim().length < 20;
  $("draft").className = empty ? "primary" : "ghost"; $("go").className = empty || state.managed ? "ghost" : "primary";
  $("ready").hidden = !state.managed || empty; $("draft").hidden = state.managed && !empty; // 매니저가 다 써 온 글이면 바로 보내러 간다
  paintFill(); save();
}
$("pitch").oninput = touched;

// 원고료 칸과 제안서 속 금액이 어긋나면 담당자가 헷갈리니 한쪽을 바꾸면 다른 쪽도 맞춘다
const PAY = /(원고료[^\d\n]{0,12})(\d[\d,]*)\s*(만|천)?\s*원/;
const price = () => Math.max(0, parseInt($("price").value) || 0);
function payInText(text) {
  const m = text.match(PAY);
  if (!m || /없|제품/.test(m[1])) return null; // "원고료 없이 제품 14,000원"은 원고료가 아니다
  return parseInt(m[2].replaceAll(",", "")) * ({ 만: 10000, 천: 1000 }[m[3]] || 1);
}
function payToText() {
  const now = payInText($("pitch").value);
  if (now === null || now === price()) return;
  if (price()) setPitch($("pitch").value.replace(PAY, (_, head) => head + won(price())));
  else toast("제안서에 적힌 원고료 문장도 지워 주세요.");
}
function payFromText() {
  const now = payInText($("pitch").value);
  if (now === null || now === price() || now > 10000000) return;
  $("price").value = now; save(); toast(`원고료 칸을 제안서에 적은 ${money(now)}으로 맞췄어요.`);
}
$("price").onchange = () => { $("price").value = price(); payToText(); save(); };
$("pitch").onchange = payFromText;

function resetRounds() { state.rounds = []; state.last = {}; $("go").textContent = "리허설 시작"; }
$("draft").onclick = () => busy("제안서 초안을 쓰고 있어요", async () => {
  const out = await api("/api/pitch", { ...deal(), notes: "", angle: state.angle });
  setPitch(out.text); payToText(); madeUp(out.made_up); $("changes").hidden = true; resetRounds();
});
const deal = () => ({ profile: state.profile, ...(state.brand.real ? { brand: state.brand } : { brand_id: state.brand.id }), price: price() });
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
  putBlanks();
  const left = blanks($("pitch").value);
  if (!left.length) return false;
  await go("s3"); focusBlank();
  toast(`빈칸 ${left.length}곳을 먼저 채워 주세요.`);
  return true;
}
// 빈칸을 글 속에서 찾아 헤매지 않게, 앞뒤 말과 함께 입력칸으로 꺼내 보여준다
let shown = "";
function paintFill() {
  const text = $("pitch").value;
  const rows = blanks(text).map((b) => {
    const words = text.slice(0, b.at).split(/[.,\n\]]/).pop().trim().split(" ");
    while (words.join(" ").length > 16) words.shift();
    return { hint: b.text.slice(1, -1).trim(), before: words.join(" "), after: text.slice(b.at + b.text.length).split(/[.,\n[]/)[0].slice(0, 12).trim() };
  });
  $("fill").hidden = !rows.length;
  if (JSON.stringify(rows) === shown) return;
  shown = JSON.stringify(rows);
  const kept = Object.fromEntries([...$("fillList").querySelectorAll("input")].map((i) => [i.dataset.at, i.value]));
  $("fillList").replaceChildren(...rows.map((r) => {
    const l = document.createElement("label"), input = document.createElement("input");
    input.type = "text"; input.maxLength = 80; input.placeholder = r.hint || "직접 정하기"; input.dataset.at = r.before + r.after; input.value = kept[input.dataset.at] || "";
    input.onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing) $("fillIn").click(); };
    l.append(Object.assign(document.createElement("span"), { textContent: r.before }), input, Object.assign(document.createElement("span"), { textContent: r.after }));
    return l;
  }));
}
function putBlanks() {
  const values = [...$("fillList").querySelectorAll("input")].map((i) => i.value.replace(/[[\]]/g, "").trim());
  let text = $("pitch").value;
  const spots = blanks(text);
  for (let i = spots.length - 1; i >= 0; i--) if (values[i]) text = text.slice(0, spots[i].at) + values[i] + text.slice(spots[i].at + spots[i].text.length);
  if (text !== $("pitch").value) { setPitch(text); return true; }
  return false;
}
function focusBlank() { [...$("fillList").querySelectorAll("input")].find((i) => !i.value)?.focus(); }
$("fillIn").onclick = () => {
  if (!putBlanks()) toast("빈칸에 넣을 말을 먼저 적어 주세요.");
  if ($("fill").hidden) $("go").focus(); else focusBlank();
};
let panel = { small: [], big: [] };
fetch("/api/panel").then((r) => r.json()).then((d) => { panel = d.marketers; });
const isBig = () => state.brand?.scale === "big";
$("go").onclick = async () => {
  if ($("pitch").value.trim().length < 20) return toast("제안서를 조금 더 써 주세요.");
  payFromText();
  if (await blanksLeft()) return;
  await go("s4"); rehearse();
};
$("ready").onclick = async () => { if (!(await blanksLeft())) go("s5"); };
$("again").onclick = async () => { if (!(await blanksLeft())) rehearse(); };

async function rehearse() {
  $("brandLine").textContent = state.brand.real ? "이 회사 직원이 아니라 AI가 연기하는 가상 인물이에요. 실제 반응은 다를 수 있어요." : "실제 담당자가 아니라 AI가 연기하는 가상 인물이에요.";
  state.rehearsing = true; for (const b of [$("revise"), $("again"), $("go"), $("draft")]) b.disabled = true;
  $("toSend").hidden = true; $("payTip").hidden = true; $("revise").className = "primary"; lock("s5"); $("score").textContent = "읽는 중…";
  $("panel").replaceChildren(...panel[isBig() ? "big" : "small"].map((m) => {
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
    $("score").textContent = `${ok.length}명 중 수락 ${yes}명, 조건부 ${maybe}명`;
    state.rounds.push(`${score}/${ok.length}점`); state.fixes = ok.filter((r) => r.decision !== "수락").map((r) => r.fix);
    if (!state.fixes.length) state.fixes = ok.map((r) => r.fix).slice(0, 2);
    list($("history"), state.rounds.map((s, i) => `${i + 1}차 ${s}`));
    state.last = { ...state.last, ...Object.fromEntries(ok.map((r) => [r.key, r.decision])) };
    payTip(ok);
    $("go").textContent = "다시 리허설";
    state.verdict = { yes, all: ok.length };
  } else $("score").textContent = "담당자들과 연결되지 않았어요.";
  if (!ok.length) state.verdict = null;
  // 가상 담당자의 반응은 참고일 뿐이라 결과가 나빠도 보내기를 막지 않는다. 버튼의 순서와 색만 달라진다
  const good = state.verdict?.yes >= 3, send = $("toSend");
  send.textContent = good ? "보낼 준비하기" : "그대로 진행하기"; send.className = good ? "primary" : "ghost"; send.hidden = false;
  if (good) { $("revise").before(send); $("revise").className = "ghost"; } else $("again").after(send);
  opened.add("s5"); paintRail();
  $("revise").disabled = !state.fixes.length; for (const id of ["again", "go", "draft"]) $(id).disabled = false;
  state.rehearsing = false;
}
// 담당자들이 낼 수 있다는 금액의 가운데 값이 내가 부른 금액보다 낮으면 한 번에 맞출 수 있게 한다
function payTip(ok) {
  const offers = ok.filter((r) => r.decision !== "거절" && r.would_pay !== null).map((r) => r.would_pay).sort((a, b) => a - b);
  const middle = offers[Math.floor((offers.length - 1) / 2)];
  if (offers.length < 2 || !middle || middle >= price()) return;
  $("payTip").querySelector("span").textContent = `담당자들은 ${money(middle)}쯤 낼 수 있대요. 지금은 ${money(price())}을 불렀어요.`;
  $("matchPay").textContent = `${money(middle)}으로 맞추기`;
  $("matchPay").onclick = () => { $("price").value = middle; payToText(); save(); $("payTip").hidden = true; toast(`원고료와 제안서 속 금액을 ${money(middle)}으로 바꿨어요.`); };
  $("payTip").hidden = false;
}
function land(r) {
  const el = document.querySelector(`.m[data-key="${r.key}"]`); if (!el || !r.ok) return;
  el.classList.remove("wait"); el.classList.add(DECISION[r.decision]);
  const end = el.querySelector(".end"); end.replaceChildren(Object.assign(document.createElement("span"), { className: "badge", textContent: r.decision }));
  const before = state.last[r.key]; // 지난 리허설과 달라졌으면 무엇에서 바뀌었는지 남긴다
  if (before && before !== r.decision) end.prepend(Object.assign(document.createElement("span"), { className: "was", textContent: `지난번 ${before}` }));
  el.querySelector(".say").textContent = r.line;
  const fix = el.querySelector(".fix"); fix.hidden = false; fix.textContent = r.fix;
  if (r.decision !== "거절" && r.would_pay !== null) { // 예산을 모르는 브랜드면 금액도 없다
    const pay = Object.assign(document.createElement("p"), { className: "pay", textContent: r.would_pay ? `낼 수 있는 원고료 ${won(r.would_pay)}` : "제품 제공만 가능" });
    end.append(pay);
  }
}
$("revise").onclick = async () => { await busy("지적받은 곳을 고치고 있어요", async () => {
  const out = await api("/api/revise", { ...deal(), pitch: $("pitch").value, fixes: state.fixes.slice(0, 5) });
  setPitch(out.text); payToText(); madeUp(out.made_up);
  list($("changeList"), out.changes); $("changes").hidden = !out.changes.length;
  return "s3";
}); if (current === "s3") focusBlank(); };

// 5. 보내기
$("toSend").onclick = () => go("s5");
function paintAuto() {
  $("realCheck").hidden = !state.brand.real;
  const b = state.brand, contact = b.contact && b.contact !== "모름";
  $("where").hidden = !b.source;
  if (b.source) $("where").replaceChildren(contact ? `찾은 문의 창구: ${b.contact}` : "문의 창구는 찾지 못했어요.", linkTo(b.source, "브랜드 페이지에서 확인하기"));
  $("bigDoor").hidden = !isBig() || contact;
  const form = isBig() || (contact && !/인스타|DM/i.test(b.contact)); // 이메일이나 문의 창구가 있으면 DM보다 먼저라 버튼의 순서를 바꾼다
  $("dm").className = form ? "ghost" : "primary"; $("copy").className = form ? "primary" : "ghost";
  if (form) $("dm").before($("copy")); else $("dm").after($("copy"));
  const v = state.verdict;
  $("cold").hidden = v?.yes >= 3;
  $("cold").textContent = v ? `마지막 리허설에서 수락은 ${v.all}명 중 ${v.yes}명이었어요. 이대로 보내도 되고, 아래에서 더 고쳐도 돼요.` : "담당자 반응을 듣지 못한 제안서예요. 이대로 보내도 돼요.";
  const text = $("pitch").value, left = blanks(text).length;
  const rows = [
    [/(광고|협찬)['’"”]?\s*(표시|표기|문구|라고)/.test(text), "광고 표시를 하겠다는 문장"],
    [/게시\s*(예정|날짜|일)|업로드|일정/.test(text), "게시 날짜"],
    [/2차\s*(활용|사용)/.test(text), "2차 활용 범위와 기간"],
  ];
  if (price()) rows.push([payInText(text) === price(), `원고료 ${money(price())}`], [/정산|지급|입금/.test(text), "정산 날짜"]);
  $("auto").replaceChildren(...rows.map(([ok, name]) => Object.assign(document.createElement("li"), { className: ok ? "ok" : "miss", textContent: `${name} ${ok ? "있어요" : "안 보여요"}` })),
    Object.assign(document.createElement("li"), { className: left ? "miss" : "ok", textContent: left ? `빈칸 ${left}곳이 남았어요` : "빈칸을 모두 채웠어요" }));
}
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
let blankOk = false; // 빈칸이 있어도 한 번 더 누르면 그대로 보낼 수 있다
$("dm").onclick = async () => {
  const id = readHandle($("handle").value);
  if (!id) { $("handle").focus(); return toast("브랜드 인스타 아이디를 확인해 주세요. 영문, 숫자, 점, 밑줄만 쓸 수 있어요."); }
  $("handle").value = id; // 주소나 @를 붙여넣었으면 아이디만 남긴다
  const left = blanks($("pitch").value).length;
  if (left && !blankOk) { blankOk = true; return toast(`[ ] 빈칸 ${left}곳이 그대로예요. 그래도 보내려면 한 번 더 눌러 주세요.`); }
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
