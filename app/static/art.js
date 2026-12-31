"use strict";
// 화면에 쓰는 그림. 모두 직접 그린 SVG라서 외부 이미지나 실제 브랜드 로고를 쓰지 않는다.

const ICONS = {
  dalbit: '<path d="M22 38h44v18a20 20 0 0 1-20 20h-4a20 20 0 0 1-20-20zM66 43h6a9 9 0 0 1 0 18h-7M34 28c-4-5 4-8 0-13M46 28c-4-5 4-8 0-13M20 84h50"/>',
  mulgyeol: '<rect x="16" y="46" width="58" height="32" rx="14"/><path d="M28 58h22M28 66h12"/><circle cx="66" cy="30" r="8"/><circle cx="48" cy="22" r="5"/><circle cx="80" cy="16" r="4"/>',
  jogak: '<rect x="24" y="16" width="50" height="66" rx="5"/><path d="M36 16v66M16 30h14M16 49h14M16 68h14M48 34h16M48 44h10"/><path d="M58 58l3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z"/>',
  sanbit: '<path d="M12 78l24-42 14 22 8-12 22 32z"/><circle cx="66" cy="26" r="9"/>',
  bomi: '<path d="M48 48c-11 0-20 11-20 20 0 7 6 9 11 7 6-2 12-2 18 0 5 2 11 0 11-7 0-9-9-20-20-20z"/><ellipse cx="38" cy="30" rx="6" ry="9"/><ellipse cx="58" cy="30" rx="6" ry="9"/><ellipse cx="21" cy="46" rx="6" ry="8"/><ellipse cx="75" cy="46" rx="6" ry="8"/>',
  gilmok: '<path d="M48 28c-8-7-20-9-34-8v52c14-1 26 1 34 8 8-7 20-9 34-8V20c-14-1-26 1-34 8zM48 28v52"/>',
};
Object.assign(ICONS, {
  moaon: '<path d="M30 30h36l-5 50H35zM26 30h44M33 20h30l3 10H30zM33 48h30M34 62h28"/>',
  gyeolbit: '<rect x="24" y="42" width="48" height="38" rx="8"/><path d="M28 42v-8a4 4 0 0 1 4-4h32a4 4 0 0 1 4 4v8M36 61c4-8 20-8 24 0-4 8-20 8-24 0z"/><path d="M76 14v12M70 20h12"/>',
  duruon: '<rect x="18" y="20" width="60" height="60" rx="6"/><path d="M18 50h60M48 20v60M29 35h8M59 35h8M29 65h8M59 65h8"/>',
  soridam: '<rect x="28" y="14" width="40" height="68" rx="9"/><circle cx="48" cy="56" r="13"/><circle cx="48" cy="56" r="4"/><circle cx="48" cy="29" r="5"/>',
  geulmaru: '<rect x="18" y="24" width="14" height="56" rx="2"/><rect x="32" y="16" width="16" height="64" rx="2"/><path d="M53 28l14-4 14 52-14 4zM22 36h6M36 30h8M36 38h8"/>',
});
ICONS.real = '<path d="M16 42v38h64V42M12 42l8-24h56l8 24a9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0zM40 80V60h16v20"/>';
const TINTS = { real: "c6", dalbit: "c1", mulgyeol: "c2", jogak: "c3", sanbit: "c4", bomi: "c5", gilmok: "c6", moaon: "c4", gyeolbit: "c3", duruon: "c5", soridam: "c2", geulmaru: "c1" };

function paintCover(el, id) {
  el.classList.remove(...Object.values(TINTS), "c0");
  el.classList.add(TINTS[id] || "c0");
  el.innerHTML = ICONS[id] ? `<svg class="line" viewBox="0 0 96 96" aria-hidden="true">${ICONS[id]}</svg>` : "";
}

const PEOPLE = {
  owner: ["#e9b7a0", "#5b7a68", "#3a2622", '<path d="M17 28c-1-12 7-17 15-17s16 5 15 17c-3-6-7-8-15-8s-12 2-15 8z" fill="H"/><path d="M25 50h14v14H25zM25 50l-3-5M39 50l3-5" fill="#f3e4d2" stroke="#f3e4d2" stroke-width="2"/>'],
  brand: ["#d9a5c0", "#2b2230", "#2a1a24", '<path d="M17 29c1-22 29-22 30 0-7-5-23-5-30 0z" fill="H"/>', '<path d="M14 43V28c0-24 36-24 36 0v15z" fill="H"/>'],
  numbers: ["#a9b3d8", "#e8e2ee", "#4a332c", '<path d="M17 28c0-13 8-17 16-17s15 5 14 17c-3-7-9-8-17-9-5 1-11 3-13 9z" fill="H"/><g fill="none" stroke="#2b2230" stroke-width="1.6"><circle cx="26.5" cy="30.5" r="4.6"/><circle cx="37.5" cy="30.5" r="4.6"/><path d="M31 30h2"/></g>'],
  review: ["#efc58f", "#a6506f", "#6b3f2c", '<path d="M17 29c-1-24 31-24 30 0-2-7-8-9-15-9s-13 2-15 9z" fill="H"/>', '<circle cx="32" cy="9" r="7" fill="H"/>'],
  careful: ["#9fc4bd", "#39394b", "#26222b", '<path d="M17 27c0-11 6-16 15-16s15 5 15 16l-3-6-20-2-5 3z" fill="H"/><path d="M27 46l5 5 5-5 2 4-7 5-7-5z" fill="#fff"/><path d="M32 51l3 4-3 9-3-9z" fill="#c9688a"/>'],
};
Object.assign(PEOPLE, {
  inbox: ["#b9cf9f", "#f0e6d8", "#5a3a2a", '<path d="M17 30c-2-14 7-19 15-19s17 5 15 19c-2-5-4-8-8-9-6 3-14 3-18 2-2 2-3 4-4 7z" fill="H"/><path d="M26 47l6 6 6-6" fill="none" stroke="#8aa06c" stroke-width="2.4"/>'],
  campaign: ["#f0b3a6", "#3f5f7a", "#221c26", '<path d="M17 29c0-22 30-22 30 0-1-6-5-10-9-11-7 6-15 7-21 11z" fill="H"/>', '<path d="M15 30c0-22 34-22 34 0 0 8 3 12 1 17H14c-2-5 1-9 1-17z" fill="H"/>'],
  compare: ["#a8c6dc", "#4b4458", "#6d6670", '<path d="M17 28c0-12 7-16 15-16s15 4 15 16c-2-6-6-8-11-8-8 0-15 1-19 8z" fill="H"/><g fill="none" stroke="#3a3240" stroke-width="1.6"><rect x="21.5" y="27" width="9" height="7" rx="2"/><rect x="33.5" y="27" width="9" height="7" rx="2"/><path d="M30.500 30h3"/></g>'],
  legal: ["#c7b6dc", "#26232e", "#2d2026", '<path d="M17 29c-1-24 31-24 30 0-1-7-8-10-15-10s-14 3-15 10z" fill="H"/><path d="M27 46l5 5 5-5 2 4-7 5-7-5z" fill="#fff"/>', '<path d="M43 14c10 0 12 10 9 20-2-6-5-9-9-11z" fill="H"/>'],
  head: ["#e6cf96", "#6b3344", "#4a2e2a", '<path d="M17 28c-1-12 6-17 16-17 9 0 15 6 14 17-2-5-3-7-6-8-5-1-9 0-13-3-3 5-8 6-11 11z" fill="H"/><path d="M27 46l5 5 5-5 2 4-7 5-7-5z" fill="#fff"/><path d="M32 51l3 4-3 9-3-9z" fill="#e6b45c"/>'],
});
// 표정 세 가지를 함께 그려 두고, 결정에 따라 CSS로 하나만 보여준다
function face(key) {
  const [bg, cloth, hair, front, back = ""] = PEOPLE[key] || PEOPLE.owner;
  const h = (s) => s.replaceAll('"H"', `"${hair}"`);
  return `<svg class="face" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="${bg}"/>${h(back)}
    <path d="M9 66c1-15 12-20 23-20s22 5 23 20z" fill="${cloth}"/><path d="M27 40h10v7q-5 4-10 0z" fill="#f0c3ac"/><circle cx="32" cy="29" r="14" fill="#f9d6c2"/>${h(front)}
    <g fill="#2b1a22"><circle cx="26.5" cy="31" r="1.7"/><circle cx="37.5" cy="31" r="1.7"/></g>
    <g fill="#f2a0a8" opacity=".6"><circle cx="22.5" cy="35.5" r="2.4"/><circle cx="41.5" cy="35.5" r="2.4"/></g>
    <g fill="none" stroke="#8a3f4c" stroke-width="1.7" stroke-linecap="round"><path class="flat" d="M29 37.5h6"/><path class="smile" d="M27.5 36c2 4 7 4 9 0"/><path class="frown" d="M28.5 39c2-3 5-3 7 0"/></g></svg>`;
}
// 진단 중 화면: 화살표가 네 겹으로 돌고, 뒤에 흐린 잔상이 둘씩 따라온다
function ring(radius, count, shift) {
  const arrow = '<path d="M0-9L6.5 7L0 3.5L-6.5 7ZM0 3.5V11"/>';
  const ghost = '<path stroke="none" fill="#fff" d="M0-9L6.5 7L0 3.5L-6.5 7Z"/>';
  let out = "";
  for (let i = 0; i < count; i++) {
    const at = (360 / count) * i + shift;
    for (const [lag, size, alpha] of [[12, .5, .16], [6.5, .7, .32], [0, 1.1, 1]]) {
      const deg = at + (lag * 140) / radius;
      out += `<g transform="rotate(${deg.toFixed(1)}) translate(${radius}) rotate(-32) scale(${size})" opacity="${alpha}">${lag ? ghost : arrow}</g>`;
    }
  }
  return `<svg viewBox="-400 -400 800 800">${out}</svg>`;
}
document.getElementById("rings").innerHTML = [150, 210, 272, 336].map((r, i) => ring(r, 14, i * 7)).join("");
// 첫 화면: 담당자 다섯이 제안서를 둘러싸고, 처음엔 퇴짜를 놓다가 고친 뒤 마음을 바꾼다
const SAY = { yes: "수락", maybe: "조건부", no: "거절" };
document.getElementById("scene").insertAdjacentHTML("beforeend", [["owner", "maybe", "yes"], ["brand", "no", "yes"], ["numbers", "no", "maybe"], ["review", "maybe", "yes"], ["careful", "no", "yes"]]
  .map(([key, before, after], i) => `<div class="seat p${i} ${after}">${face(key)}<span class="old ${before}">${SAY[before]}</span><span class="new ${after}">${SAY[after]}</span></div>`).join(""));
