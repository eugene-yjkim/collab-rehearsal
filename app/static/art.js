"use strict";
// 화면에 쓰는 그림. 모두 직접 그린 SVG라서 외부 이미지나 실제 브랜드 로고를 쓰지 않는다.

const RIBBON = `<svg viewBox="0 0 200 200" aria-hidden="true">
  <defs><linearGradient id="satin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffdfe8"/><stop offset=".5" stop-color="#eda3bb"/><stop offset="1" stop-color="#c26a89"/></linearGradient></defs>
  <g fill="url(#satin)" stroke="#a8506f" stroke-width="1.5" stroke-linejoin="round">
    <path d="M92 104C86 130 70 152 46 168l24-1 8 20c18-22 28-50 28-80z"/><path d="M108 104c6 26 22 48 46 64l-24-1-8 20c-18-22-28-50-28-80z"/>
    <path d="M97 88C72 48 28 44 24 78c-4 38 42 46 73 26z"/><path d="M103 88c25-40 69-44 73-10 4 38-42 46-73 26z"/>
    <rect x="86" y="80" width="28" height="31" rx="11"/></g>
  <g fill="none" stroke="#a8506f" stroke-width="1.5" stroke-linecap="round" opacity=".55"><path d="M84 92C66 78 50 74 38 80M84 99c-16 2-30 2-40-3M116 92c18-14 34-18 46-12M116 99c16 2 30 2 40-3M95 87v16M104 86v18"/></g></svg>`;

const ICONS = {
  dalbit: '<path d="M22 38h44v18a20 20 0 0 1-20 20h-4a20 20 0 0 1-20-20zM66 43h6a9 9 0 0 1 0 18h-7M34 28c-4-5 4-8 0-13M46 28c-4-5 4-8 0-13M20 84h50"/>',
  mulgyeol: '<rect x="16" y="46" width="58" height="32" rx="14"/><path d="M28 58h22M28 66h12"/><circle cx="66" cy="30" r="8"/><circle cx="48" cy="22" r="5"/><circle cx="80" cy="16" r="4"/>',
  jogak: '<rect x="24" y="16" width="50" height="66" rx="5"/><path d="M36 16v66M16 30h14M16 49h14M16 68h14M48 34h16M48 44h10"/><path d="M58 58l3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z"/>',
  sanbit: '<path d="M12 78l24-42 14 22 8-12 22 32z"/><circle cx="66" cy="26" r="9"/>',
  bomi: '<path d="M48 48c-11 0-20 11-20 20 0 7 6 9 11 7 6-2 12-2 18 0 5 2 11 0 11-7 0-9-9-20-20-20z"/><ellipse cx="38" cy="30" rx="6" ry="9"/><ellipse cx="58" cy="30" rx="6" ry="9"/><ellipse cx="21" cy="46" rx="6" ry="8"/><ellipse cx="75" cy="46" rx="6" ry="8"/>',
  gilmok: '<path d="M48 28c-8-7-20-9-34-8v52c14-1 26 1 34 8 8-7 20-9 34-8V20c-14-1-26 1-34 8zM48 28v52"/>',
};
const TINTS = { dalbit: "c1", mulgyeol: "c2", jogak: "c3", sanbit: "c4", bomi: "c5", gilmok: "c6" };

function paintCover(el, id) {
  el.classList.remove(...Object.values(TINTS), "c0");
  el.classList.add(TINTS[id] || "c0");
  el.innerHTML = ICONS[id] ? `<svg class="line" viewBox="0 0 96 96" aria-hidden="true">${ICONS[id]}</svg>` : RIBBON;
}

const PEOPLE = {
  owner: ["#e9b7a0", "#5b7a68", "#3a2622", '<path d="M17 28c-1-12 7-17 15-17s16 5 15 17c-3-6-7-8-15-8s-12 2-15 8z" fill="H"/><path d="M25 50h14v14H25zM25 50l-3-5M39 50l3-5" fill="#f3e4d2" stroke="#f3e4d2" stroke-width="2"/>'],
  brand: ["#d9a5c0", "#2b2230", "#2a1a24", '<path d="M17 29c1-22 29-22 30 0-7-5-23-5-30 0z" fill="H"/>', '<path d="M14 43V28c0-24 36-24 36 0v15z" fill="H"/>'],
  numbers: ["#a9b3d8", "#e8e2ee", "#4a332c", '<path d="M17 28c0-13 8-17 16-17s15 5 14 17c-3-7-9-8-17-9-5 1-11 3-13 9z" fill="H"/><g fill="none" stroke="#2b2230" stroke-width="1.6"><circle cx="26.5" cy="30.5" r="4.6"/><circle cx="37.5" cy="30.5" r="4.6"/><path d="M31 30h2"/></g>'],
  review: ["#efc58f", "#a6506f", "#6b3f2c", '<path d="M17 29c-1-24 31-24 30 0-2-7-8-9-15-9s-13 2-15 9z" fill="H"/>', '<circle cx="32" cy="9" r="7" fill="H"/>'],
  careful: ["#9fc4bd", "#39394b", "#26222b", '<path d="M17 27c0-11 6-16 15-16s15 5 15 16l-3-6-20-2-5 3z" fill="H"/><path d="M27 46l5 5 5-5 2 4-7 5-7-5z" fill="#fff"/><path d="M32 51l3 4-3 9-3-9z" fill="#c9688a"/>'],
};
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
document.querySelectorAll("[data-cover=ribbon]").forEach((el) => paintCover(el, "ribbon"));
