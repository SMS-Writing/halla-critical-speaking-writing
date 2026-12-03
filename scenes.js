/* AI 비판적 문해력 및 의사소통 역량 강화 프로그램 — 단계별 응원 장면 (직접 그린 움직이는 SVG).
   외부 이미지·영상·캐릭터를 쓰지 않습니다. Copyright © 2026 선민서 */
const SCENE = (() => {
 const NV='#1f4e9c', SK='#2f7fbf', TL='#23808f', GD='#d9a441', GR='#1f8a5b', RD='#b84a3a', INK='#15294a', PA='#ffffff', SO='#e2ecf8';
 const svg = b => `<svg viewBox="0 0 600 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
 const a = (cls, d, body) => `<g class="sa ${cls}" style="--d:${d}s">${body}</g>`;
 // 사람: 동그란 머리 + 둥근 몸 (x,y = 발 위치)
 const man = (x, y, c, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="0" cy="-52" r="11" fill="${c}"/><path d="M-15 0 V-26 a15 15 0 0 1 30 0 V0 Z" fill="${c}"/></g>`;
 const txt = (x, y, t, o = '') => `<text x="${x}" y="${y}" text-anchor="middle" font-size="14" font-weight="800" fill="${INK}" ${o}>${t}</text>`;
 const ground = `<path d="M0 172 H600" stroke="${SO}" stroke-width="6"/>`;
 const S = {
  0: () => ground + `<path d="M40 160 C140 150 200 120 300 118 S470 90 550 60" stroke="${SO}" stroke-width="8" stroke-dasharray="1 22" fill="none"/>`
   + [ [70,157],[150,146],[230,126],[310,117],[390,106],[470,86] ].map(([x,y],i)=>a('pop',.3+i*.35,`<ellipse cx="${x}" cy="${y}" rx="22" ry="8" fill="${GR}"/>`)).join('')
   + a('walk',0,man(70,150,NV,.8)) + `<path d="M550 60 V18" stroke="${INK}" stroke-width="4"/>` + a('wave',2.4,`<path d="M550 18 L582 28 L550 38 Z" fill="${GD}"/>`),
  1: () => ground + man(120,170,NV) + a('fly',.2,`<g><rect x="150" y="60" width="54" height="70" rx="6" fill="${PA}" stroke="${NV}" stroke-width="3"/><path d="M162 80 H192 M162 92 H192 M162 104 H182" stroke="${SK}" stroke-width="4"/></g>`)
   + `<rect x="380" y="40" width="170" height="120" rx="14" fill="${SO}"/>` + [0,1,2].map(i=>`<rect x="${398+i*50}" y="62" width="38" height="50" rx="5" fill="${PA}" stroke="${SK}" stroke-width="2"/>`).join('')
   + a('pop',1.8,`<circle cx="530" cy="46" r="18" fill="${GR}"/><path d="M521 46 l6 6 l12 -12" stroke="#fff" stroke-width="4" fill="none"/>`) + txt(465,140,'우리 분반 초고 서가'),
  2: () => ground + ['주장','전제','이유','근거','반론','반박'].map((t,i)=>a('drop',.2+i*.4,`<g><rect x="230" y="${142-i*24}" width="140" height="22" rx="6" fill="${[NV,SK,TL,GD,RD,GR][i]}"/><text x="300" y="${158-i*24}" text-anchor="middle" font-size="14" font-weight="800" fill="#fff">${i+1} ${t}</text></g>`)).join('')
   + man(130,170,NV) + a('pop',2.8,`<path d="M420 60 l8 -16 l8 16 l17 2 l-13 11 l4 17 l-16 -9 l-16 9 l4 -17 l-13 -11 Z" fill="${GD}"/>`),
  3: () => ground + `<path d="M150 70 H450" stroke="${NV}" stroke-width="12"/>` + txt(260,58,'주장')
   + `<path d="M190 76 V170 M300 76 V170" stroke="${SK}" stroke-width="12"/>`
   + a('pop',1.8,`<path d="M410 76 V170" stroke="${GD}" stroke-width="12"/>`) + a('fade',1.8,txt(410,58,'숨은 전제'))
   + a('scan',.2,`<g><circle cx="0" cy="0" r="26" fill="none" stroke="${INK}" stroke-width="6"/><path d="M18 18 L38 38" stroke="${INK}" stroke-width="8"/></g>`),
  4: () => a('squeeze',.2,`<g><rect x="90" y="30" width="150" height="140" rx="8" fill="${PA}" stroke="${SK}" stroke-width="3"/>${[0,1,2,3,4,5,6,7,8].map(i=>`<path d="M106 ${48+i*13} H${224-(i%3)*18}" stroke="${SO}" stroke-width="6"/>`).join('')}</g>`)
   + `<path d="M270 100 H320" stroke="${INK}" stroke-width="5"/><path d="M312 90 L324 100 L312 110" stroke="${INK}" stroke-width="5" fill="none"/>`
   + [0,1,2,3,4,5].map(i=>a('slide',1+i*.3,`<g><circle cx="370" cy="${42+i*22}" r="7" fill="${[NV,SK,TL,GD,RD,GR][i]}"/><path d="M386 ${42+i*22} H${500-(i%2)*30}" stroke="${INK}" stroke-width="5"/></g>`)).join(''),
  5: () => ground + man(150,170,NV) + `<g transform="translate(450 170)"><rect x="-24" y="-74" width="48" height="40" rx="10" fill="${TL}"/><circle cx="-9" cy="-55" r="5" fill="#fff"/><circle cx="9" cy="-55" r="5" fill="#fff"/><path d="M0 -74 V-86" stroke="${TL}" stroke-width="4"/><circle cx="0" cy="-89" r="4" fill="${GD}"/><rect x="-18" y="-32" width="36" height="32" rx="8" fill="${TL}"/></g>`
   + a('pop',.3,`<g><path d="M180 50 h90 a10 10 0 0 1 10 10 v26 a10 10 0 0 1 -10 10 h-70 l-14 12 v-12 h-6 a10 10 0 0 1 -10 -10 v-26 a10 10 0 0 1 10 -10 Z" fill="${SO}"/><text x="225" y="79" text-anchor="middle" font-size="22" font-weight="900" fill="${NV}">왜?</text></g>`)
   + a('pop',1.4,`<g><path d="M330 30 h88 a10 10 0 0 1 10 10 v28 a10 10 0 0 1 -10 10 h-6 v12 l-14 -12 h-68 a10 10 0 0 1 -10 -10 v-28 a10 10 0 0 1 10 -10 Z" fill="${SO}"/><path d="M364 44 h16 M366 54 h12 M362 64 h20" stroke="${TL}" stroke-width="4"/></g>`)
   + a('glow',2.4,`<g><circle cx="225" cy="30" r="12" fill="${GD}"/><path d="M220 44 h10" stroke="${GD}" stroke-width="4"/></g>`),
  6: () => ground + `<path d="M300 40 V160 M250 168 H350" stroke="${INK}" stroke-width="6"/>`
   + a('tilt',1.2,`<g><path d="M200 60 H400" stroke="${INK}" stroke-width="6"/><path d="M200 60 L178 110 H222 Z M400 60 L378 110 H422 Z" fill="none" stroke="${INK}" stroke-width="3"/><path d="M174 110 a26 10 0 0 0 52 0 Z" fill="${GR}"/><path d="M374 110 a26 10 0 0 0 52 0 Z" fill="${RD}"/></g>`)
   + a('pop',.3,`<g><circle cx="110" cy="70" r="22" fill="${GR}"/><path d="M100 70 l7 7 l13 -13" stroke="#fff" stroke-width="4" fill="none"/></g>`) + txt(110,112,'근거 있음 → 수용')
   + a('pop',.7,`<g><circle cx="500" cy="70" r="22" fill="${RD}"/><path d="M492 62 l16 16 M508 62 l-16 16" stroke="#fff" stroke-width="4"/></g>`) + txt(500,112,'근거 약함 → 거절'),
  7: () => `<rect x="150" y="18" width="300" height="140" rx="12" fill="${SO}"/><rect x="190" y="34" width="220" height="30" rx="6" fill="${PA}"/><path d="M204 49 H396" stroke="${NV}" stroke-width="5"/>`
   + [[170,80,GD],[250,92,SK],[330,82,TL],[400,96,GR],[210,118,RD]].map(([x,y,c],i)=>a('stick',.3+i*.45,`<g><rect x="${x}" y="${y}" width="56" height="44" rx="4" fill="${c}" opacity=".9"/><path d="M${x+10} ${y+16} H${x+46} M${x+10} ${y+28} H${x+36}" stroke="#fff" stroke-width="3"/></g>`)).join('')
   + man(70,180,NV,.8) + man(530,180,TL,.8),
  8: () => ground + man(110,170,NV) + `<rect x="170" y="26" width="260" height="146" rx="8" fill="${PA}" stroke="${SK}" stroke-width="3"/>`
   + [0,1,2,3,4,5,6].map(i=>`<path d="M190 ${48+i*17} H${410-(i%3)*30}" stroke="${SO}" stroke-width="6"/>`).join('')
   + a('draw',.4,`<path d="M190 66 H360" stroke="${GD}" stroke-width="8" opacity=".55" pathLength="1"/>`) + a('draw',1.4,`<path d="M190 117 H330" stroke="${GD}" stroke-width="8" opacity=".55" pathLength="1"/>`)
   + a('pop',2.2,`<g><path d="M450 50 h110 a8 8 0 0 1 8 8 v40 a8 8 0 0 1 -8 8 h-80 l-14 12 v-12 h-16 a8 8 0 0 1 -8 -8 v-40 a8 8 0 0 1 8 -8 Z" fill="${SO}"/><path d="M462 70 H550 M462 86 H530" stroke="${NV}" stroke-width="4"/></g>`),
  9: () => ground + man(300,170,NV) + [[90,40],[170,24],[430,24],[510,40]].map(([x,y],i)=>a('fly2',.2+i*.35,`<g><rect x="${x-24}" y="${y}" width="48" height="32" rx="4" fill="${PA}" stroke="${SK}" stroke-width="3"/><path d="M${x-24} ${y} L${x} ${y+18} L${x+24} ${y}" stroke="${SK}" stroke-width="3" fill="none"/></g>`)).join('')
   + [0,1,2,3,4].map(i=>a('pop',1.8+i*.25,`<path transform="translate(${236+i*32} 70)" d="M0 -12 l4 8 l9 1 l-7 6 l2 9 l-8 -5 l-8 5 l2 -9 l-7 -6 l9 -1 Z" fill="${i<4?GD:SO}"/>`)).join(''),
  10: () => `<rect x="120" y="20" width="360" height="150" rx="10" fill="${NV}"/>` + `<path d="M140 40 H460 M140 150 H460" stroke="rgba(255,255,255,.15)" stroke-width="1"/>`
   + [0,1,2,3].map(i=>a('swap'+(i===1?'a':i===2?'b':''),.3,`<g><rect x="${150+i*78}" y="78" width="64" height="40" rx="6" fill="none" stroke="#fff" stroke-width="3"/><text x="${182+i*78}" y="104" text-anchor="middle" font-size="14" font-weight="800" fill="#fff">${['서론','근거1','근거2','결론'][i]}</text></g>`)).join('')
   + a('draw',1.6,`<path d="M210 132 C250 160 300 160 340 132" stroke="${GD}" stroke-width="4" fill="none" pathLength="1"/>`) + a('pop',2.4,`<path d="M332 126 L342 132 L334 141" stroke="${GD}" stroke-width="4" fill="none"/>`),
  11: () => `<path d="M60 172 L250 40 L330 100 L380 70 L540 172 Z" fill="${SO}"/>` + a('climb',.2,man(110,150,NV,.7))
   + `<path d="M250 40 V4" stroke="${INK}" stroke-width="4"/>` + a('wave',2,`<path d="M250 4 L282 14 L250 24 Z" fill="${GD}"/>`)
   + [[200,30,GD],[300,20,SK],[330,48,RD],[180,60,GR],[280,60,TL],[230,14,RD]].map(([x,y,c],i)=>a('conf',2.2+i*.08,`<rect x="${x}" y="${y}" width="8" height="8" rx="2" fill="${c}"/>`)).join(''),
  12: () => `<circle cx="300" cy="104" r="44" fill="none" stroke="${SO}" stroke-width="10"/>`
   + a('ring',.2,`<circle cx="300" cy="104" r="44" fill="none" stroke="${NV}" stroke-width="10" pathLength="100" stroke-dasharray="50 100" transform="rotate(-90 300 104)"/>`)
   + a('ring',1.2,`<circle cx="300" cy="104" r="44" fill="none" stroke="${TL}" stroke-width="10" pathLength="100" stroke-dasharray="25 100" stroke-dashoffset="-50" transform="rotate(-90 300 104)"/>`)
   + a('ring',2,`<circle cx="300" cy="104" r="44" fill="none" stroke="${GD}" stroke-width="10" pathLength="100" stroke-dasharray="25 100" stroke-dashoffset="-75" transform="rotate(-90 300 104)"/>`)
   + txt(300,101,'1인','font-size="13"') + txt(300,119,'6분','font-size="16"')
   + [[150,120,NV],[200,180,SK],[400,180,TL],[450,120,GR]].map(([x,y,c])=>man(x,y,c,.8)).join('')
   + a('pop',.4,`<g><rect x="96" y="22" width="108" height="30" rx="15" fill="${NV}"/><text x="150" y="42" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">🎤 설명 3분</text></g>`)
   + a('pop',1.3,`<g><rect x="246" y="2" width="108" height="30" rx="15" fill="${TL}"/><text x="300" y="22" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">💬 메모 1분30</text></g>`)
   + a('pop',2.1,`<g><rect x="396" y="22" width="108" height="30" rx="15" fill="${GD}"/><text x="450" y="42" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">🗣 토의 1분30</text></g>`),
 };
 const CAP = {
  0: ['한 걸음씩 건너는 돌다리', '단계를 하나 마칠 때마다 돌다리가 초록색이 됩니다. 오늘 할 몫만 건너도 충분합니다.'],
  1: ['내 글의 첫 독자 만들기', '초고를 올리는 순간, 같은 분반 동료가 내 글의 첫 독자가 됩니다. 완벽하지 않아도 괜찮습니다.'],
  2: ['여섯 줄로 세우는 글의 뼈대', '주장 → 전제 → 이유 → 근거 → 반론 → 반박. 한 줄씩 쌓으면 글이 서 있는지 바로 보입니다.'],
  3: ['숨은 기둥 찾기', '주장을 받치는 전제 가운데 글에 쓰이지 않은 것이 있는지 돋보기를 대 보세요.'],
  4: ['긴 글을 뼈대로 줄이기', '역개요는 쓴 글을 거꾸로 요약해 보는 일입니다. 줄여 보면 빠진 고리가 드러납니다.'],
  5: ['좋은 질문이 좋은 답을 부른다', '“고쳐 줘” 대신 “왜 약해 보여?”라고 물어보세요. 생각은 내가 하고, AI는 거울로 씁니다.'],
  6: ['저울에 올려 보기', 'AI의 말도 근거가 있어야 받아들입니다. 거절도 훌륭한 판단입니다.'],
  7: ['짧은 메모 한 장의 힘', '“이 단락에서 이렇게 읽혔다”는 솔직한 한 줄이 동료에게 가장 큰 도움이 됩니다.'],
  8: ['정직한 첫 독자 되어 주기', '좋은 점 하나, 궁금한 점 하나, 제안 하나. 밑줄 친 곳에 내 생각을 남겨 보세요.'],
  9: ['받은 의견, 고맙게 저울질하기', '모든 의견을 따를 필요는 없습니다. 도움이 된 정도를 솔직하게 평가해 주세요.'],
  10: ['설계도부터 다시 그리기', '순서를 바꾸고 고리를 잇는 설계도가 분명하면 고쳐 쓰기가 빨라집니다.'],
  11: ['정상에서 돌아보기', '여기까지 온 과정이 이미 성장입니다. 무엇이 달라졌는지 한 문장으로 남겨 보세요.'],
  12: ['말로 설명하면 들리는 것들', '설명 3분 → 메모 전달 1분 30초 → 토의 1분 30초. 말로 하면 흐릿한 곳이 스스로 들립니다.'],
 };
 const played = {};
 function html(i) {
  if (!S[i]) return '';
  const p = played[i] ? ' played' : ''; played[i] = 1;
  const [t, m] = CAP[i];
  return `<figure class="scene${p}" id="scene"><div class="scv">${svg(S[i]())}</div><figcaption><span class="sck">✦ 잠깐, 응원 한 장면</span><b>${t}</b><span>${m}</span><button class="btn s" type="button" onclick="SCENE.replay(this)">▶ 다시 보기</button></figcaption></figure>`;
 }
 function replay(btn) {
  const f = btn.closest('.scene'); f.classList.remove('played');
  const v = f.querySelector('.scv'); const h = v.innerHTML; v.innerHTML = ''; void v.offsetWidth; v.innerHTML = h;
 }
 // 단계 화면의 가운데쯤에 끼워 넣기
 function place(i) {
  const m = document.getElementById('main'); if (!m || !S[i]) return;
  const kids = [...m.children];
  const h = kids.findIndex(e => e.classList.contains('hero'));
  if (h < 0) return;
  const body = kids.slice(h + 1).filter(e => !e.classList.contains('toolsrow') && !(e.classList.contains('row') && e.querySelector('.btn.p')) && e.offsetHeight > 0);
  const at = body.length >= 2 ? body[Math.floor(body.length / 2)] : (body[0] ? body[0].nextSibling : null);
  const tmp = document.createElement('div'); tmp.innerHTML = html(i);
  m.insertBefore(tmp.firstChild, at || (kids.find(e => e.classList.contains('toolsrow')) || null));
 }
 return { html, place, replay, S, CAP };
})();
