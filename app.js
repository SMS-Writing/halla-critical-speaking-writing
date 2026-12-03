/* AI 비판적 문해력 및 의사소통 역량 강화 프로그램 · 요약문으로 시작하는 AI·동료 피드백 글쓰기
   Copyright © 2026 선민서 · 한라대학교 교양과정부 〈사고와 표현〉 강의용 개인 제작 자료 (대학 공식 자료 아님) · 무단 전재·배포 금지 */
'use strict';
const CFG = window.AIDT_CONFIG || {};
const LIVE = !!(CFG.supabaseUrl && CFG.supabaseAnonKey && /^https:\/\//.test(CFG.supabaseUrl)) && !/[?&]demo\b/.test(location.search);
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const len = s => String(s || '').trim().length;
// 동명이인 구분: 학과 · 학번 끝 4자리 (전체 학번은 저장하지 않음)
const sid4 = v => String(v || '').replace(/\D/g, '').slice(-4);
const idTxt = r => [r && r.dept, r && r.sid4 ? '…' + r.sid4 : ''].filter(Boolean).join(' · ');
const idTag = r => { const t = idTxt(r); return t ? `<small class="idt">(${esc(t)})</small>` : '' };
function parseMember(raw) { // "이름(학과, 학번)" · "이름(학과 학번)" · "이름(학과)" · "이름"
 const mm = String(raw).match(/^(.*?)\s*[(（]([^)）]*)[)）]\s*$/), name = (mm ? mm[1] : String(raw)).trim(), inn = mm ? mm[2] : '';
 const num = (inn.match(/[…\d][\d*·…]*\d/g) || []).pop() || '', dept = inn.replace(num, '').replace(/[,，、·\s]+$/, '').replace(/^[,，、·\s]+/, '').trim();
 return { name, dept, sid4: sid4(num) };
}
const br = s => esc(s).replace(/\n/g, '<br>');
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const fmt = t => { if (!t) return ''; const d = new Date(t); return isNaN(d) ? '' : d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) };
/* 화면 안 확인창: 카카오톡 등 앱 안 브라우저는 confirm()을 막아 버튼이 안 눌리는 것처럼 보이므로 직접 그립니다 */
function ask(msg, ok = '네, 진행', no = '아니요') {
 return new Promise(res => {
  const o = document.createElement('div'); o.id = 'askbox';
  o.innerHTML = `<div class="askc" role="dialog" aria-modal="true"><div class="askm">${esc(msg).replace(/\n/g, '<br>')}</div><div class="row askb">${no ? `<button class="btn" data-a="0">${no}</button>` : ''}<button class="btn p" data-a="1">${ok}</button></div></div>`;
  const done = v => { o.remove(); document.removeEventListener('keydown', key); res(v) };
  const key = e => { if (e.key === 'Escape') done(false) };
  o.addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (b) done(b.dataset.a === '1'); else if (e.target === o) done(false) });
  document.addEventListener('keydown', key); document.body.appendChild(o); o.querySelector('.btn.p').focus();
 });
}
function tell(msg, ok = '확인') { return new Promise(res => { ask(msg, ok, '').then(res) }) }
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3200) }
const debouncers = {};
function later(k, f, ms) { clearTimeout(debouncers[k]); debouncers[k] = setTimeout(f, ms) }
function loadJS(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('불러오기 실패: ' + src)); document.head.appendChild(s) }) }

/* ================= 단계 · 시간표 ================= */
const STEPS = [
 { t: '시작하기', st: '시작', gk: 'g0', s: '과제 확인 · 흐름', art: 0, sc: 0 },
 { t: '요약문 올리기', st: '요약문', gk: 'g1', s: '수업 시작 · 3분', g: '1단계 · 혼자', art: 1, sc: 0 },
 { t: 'AI에게 검토받기', st: 'AI 검토', gk: 'g1', s: '8분', g: '1단계 · 혼자', art: 5, sc: 5 },
 { t: '수용 여부 정하기', st: '수용 여부', gk: 'g1', s: '6분', g: '1단계 · 혼자', art: 6, sc: 6 },
 { t: '조 모임', st: '조 모임', gk: 'g2', s: '1인 7분 · 말하고 듣고 기록', g: '2단계 · 조별', art: 12, sc: 7 },
 { t: '받은 피드백 정리', st: '받은 의견', gk: 'gh', s: '집에서 · 수용 여부 · 도움 평가', g: '집에서', art: 9, sc: 9 },
 { t: '수정 계획', st: '수정 계획', gk: 'gh', s: '집에서 · 제출', g: '집에서', art: 10, sc: 10 },
 { t: '수업 전 준비', st: '준비', gk: 'gp', s: '지난 시간 끝 · 공지', art: 0, sc: 0 },
];
const ORDER = [7, 0, 1, 2, 3, 4, 5, 6]; // 화면 순서: 준비(7) → 시작(0) → 1~6
const stepNo = i => i === 7 ? '📢' : i === 0 ? '★' : String(i);
const PLAN60 = [ // 수업 타이머 프리셋 (합계 60분)
 ['접속·안내', 3], ['요약문 올리기', 3], ['AI에게 검토받기', 8], ['수용 여부 정하기', 6], ['조별로 모이기', 1], ['조 모임', 35], ['정리·집에서 할 일', 4]];
const SEGS = [['🎤 발표: 요약문 · AI 피드백 · 수용 여부', 180], ['📝 지정 토론자: 준비한 피드백', 120], ['💬 나머지 조원: 떠오른 생각', 120]];
const VERD = ['수용', '부분 수용', '보류'];
const AIVERD = ['수용', '부분 수용', '보류']; // 생성형 AI 지적에 대한 판단 (3단계에서 고름)
const av = v => v === '거부' ? '보류' : v;
const CHECK = [
 ['주제 · 내용', ['주제의 명료함', '내용의 독창성'], ['주제가 의미 있고 잘 드러나는가?', '주제에서 벗어나거나 누락된 내용은 없는가?']],
 ['구성', ['논리적 흐름', '글의 구성'], ['글쓴이의 생각이 논리적으로 전개되었는가?', '단락의 기능이 분명한가?', '단락들이 논리적으로 배열되고 있는가?']],
 ['단락', ['단락의 의미 기능', '연결성, 일관성', '단락 구성'], ['단락의 핵심 문장이 잘 드러나는가?', '뒷받침 문장이 긴밀하게 연결되었는가?', '문장 간에 사용된 지시어, 연결어는 적절한가?']],
 ['문장', ['정확성', '간결성'], ['한 문장이 하나의 생각을 표현하는가?', '문장의 각 부분들이 서로 잘 어울리는가?', '표현이나 용어는 적절한가?']]];
function checkTable() { return `<table class="tb chk"><tr><th>퇴고의 대상</th><th>기준</th><th>검토 항목</th></tr>${CHECK.map(([a, b, c]) => `<tr><td><b>${a}</b></td><td>${b.map(x => '· ' + x).join('<br>')}</td><td>${c.map(x => '✓ ' + x).join('<br>')}</td></tr>`).join('')}</table>` }
const HELP = [[5, '아주 도움이 됨'], [4, '도움이 됨'], [3, '보통'], [2, '조금'], [1, '거의 안 됨']];

/* ================= 상태 ================= */
let CROSTER = [], GSUM = [], db = null, ME = null, W = null, GROUP = [], TARGET = null, MYREV = null, TDRAFT = null, REVS = { given: null, recv: [] }, RATES = [], PLAN = null, CLASSES = [], TD = null;
const UI = { presMin: true, step: 0, tpage: 'dash', tclass: null, view: null, sOpen: true };
const blankWork = () => ({ summary_hist: [], talk: {}, note: '', note_at: null, summary: '', summary_name: '', summary_at: null, ai: { text: '', items: [] }, notes: [], peer: {}, plan: { what: '', how: '', when: '', done: false, at: null }, status: '진행 중' });

/* ================= 체험 모드 저장소 ================= */
const DKEY = 'lw-halla-demo-v4';
// 체험(시강)용 예시 분반: 40명 · 8개 조 · 조당 5명 (이름은 가상, 학과는 한라대 학과)
const DEMO_NAMES = ['이서연', '김하늘', '박지호', '최유나', '정민재', '김민준', '이서준', '박도윤', '최예준', '정시우', '강하준', '조주원', '윤지호', '장지후', '임준서', '한건우', '오현우', '서우진', '신선우', '권연우', '황유준', '안정우', '송승우', '전승현', '홍시윤', '김지우', '박서윤', '최하은', '정민서', '강지민', '조수아', '윤채원', '장지유', '김민준', '한예은', '오수빈', '서다은', '신지아', '권은서', '황가은'];
const DEMO_MAJORS = ['기계자동차공학과', '전기전자공학과', '컴퓨터공학과', '미래모빌리티공학과', '건축학과', '도시인프라공학과', 'AI정보보안학과', 'IT소프트웨어학과', '철도운전시스템학과', '소방안전학과'];
const DEMO_TOPICS = ['자율주행차 사고의 책임은 제조사가 져야 한다', '공학 교육에 생성형 AI 활용 지침이 필요하다', '스마트 건설 기술이 현장 안전을 높인다', '전기차 배터리 재활용을 의무화해야 한다', '반도체 인력 양성은 산학 협력으로 해야 한다', '드론 배송 규제를 완화해야 한다', '공학 윤리 교육을 필수 과목으로 해야 한다', '데이터 센터 전력 문제는 재생 에너지로 풀어야 한다'];
function demoSeed() {
 const C = 'THINK-01', now = Date.now(), t = m => new Date(now - m * 60000).toISOString();
 const P = [{ id: 't1', name: '선민서(교수자)', role: 'teacher', class_code: null }].concat(DEMO_NAMES.map((n, i) => ({ id: 'u' + (i + 1), name: n, role: 'student', class_code: C })));
 const dsid = i => String(1000 + (i * 7919 + 357) % 9000), ddept = i => DEMO_MAJORS[(i * 3 + Math.floor(i / 5)) % DEMO_MAJORS.length];
 P.forEach((p, k) => { if (k) { p.dept = ddept(k - 1); p.sid4 = dsid(k - 1) } });
 const roster = DEMO_NAMES.map((n, i) => ({ class_code: C, grp: Math.floor(i / 5) + 1, ord: i % 5 + 1, name: n, dept: ddept(i), sid4: dsid(i), student: 'u' + (i + 1), absent: false }));
 const topic = i => DEMO_TOPICS[Math.floor(i / 5) % DEMO_TOPICS.length];
 const drafts = DEMO_NAMES.map((n, i) => ({ id: 'd' + (i + 1), class_code: C, student: 'u' + (i + 1), owner_name: n, title: n + ' 초고', file_name: n + '_초고.docx', created_at: t(3000 + i),
  body: `[${n}의 보고서 초고 · 예시]\n\n1. 서론: 본 보고서는 '${topic(i)}'는 주장을 다룬다. 최근 관련 기술이 빠르게 확산되면서 사회적 논의가 커지고 있다.\n\n2. 근거 1: 국내외 사례를 보면 제도가 기술 변화를 따라가지 못해 혼란이 생기고 있다.\n\n3. 근거 2: 전문가 인터뷰와 통계 자료는 체계적인 기준이 있을 때 효과가 크다는 점을 보여 준다.\n\n4. 반론과 반박: 비용이 많이 든다는 반론이 있으나, 장기적으로는 사고와 낭비를 줄여 오히려 비용을 아낄 수 있다.\n\n5. 결론: 따라서 '${topic(i)}'.` }));
 const sum = i => `본 보고서는 '${topic(i)}'고 주장한다. 첫째, 관련 기술이 빠르게 확산되면서 기존 제도로는 문제를 해결하기 어려운 사례가 늘고 있다. 둘째, 통계와 전문가 의견은 명확한 기준이 마련될 때 효과가 커진다는 점을 보여 준다. 이에 대해 비용 부담이 크다는 반론이 있지만, 장기적으로는 사고와 낭비를 줄여 사회 전체의 비용을 낮출 수 있다. 따라서 '${topic(i)}'.`;
 const AI = [['근거가 사례 중심이라 일반화하기에 약하다고 함', '수용', '통계 자료를 하나 더 찾아 근거 2에 넣겠다'], ['반론에 대한 반박이 짧다고 함', '부분 수용', '반박에 비용 비교 자료만 덧붙이겠다'], ['결론이 서론의 주장을 되풀이만 한다고 함', '보류', '결론에서 주장을 다시 확인하는 것이 이 글의 목적에 맞다']];
 const work = [], reviews = [], ratings = [];
 DEMO_NAMES.forEach((n, i) => {
  const id = 'u' + (i + 1); if (id === 'u1') return; // u1(이서연)은 시연용으로 비워 둠
  const lv = i < 5 ? 3 : [4, 3, 3, 2, 2, 1, 4, 3][Math.floor(i / 5)] - (i % 5 === 4 ? 1 : 0); // 조마다 진행 정도를 다르게
  const w = { owner: id, class_code: C, summary: lv >= 1 ? sum(i) : '', summary_name: '', summary_at: lv >= 1 ? t(60 - i) : null, ai: { text: '', items: lv >= 2 ? AI.slice(0, 2 + (i % 2)).map((x, k) => ({ id: 'a' + k, t: x[0], v: lv >= 3 ? x[1] : '', why: lv >= 3 ? x[2] : '' })) : [] }, notes: [], peer: {}, plan: { what: '', how: '', when: '', done: false, at: null }, status: '진행 중', note: '', note_at: null, updated_at: t(30 - i % 20) };
  if (lv >= 4) { w.notes = [{ id: 'n1', who: 'u' + (Math.floor(i / 5) * 5 + ((i + 2) % 5) + 1), whoName: DEMO_NAMES[Math.floor(i / 5) * 5 + ((i + 2) % 5)], text: '반론 단락의 근거가 부족하다', at: t(10) }]; w.peer = { 'note:n1': { v: '수용', why: '반론 근거로 통계를 넣겠다' } }; w.plan = { what: '근거 2 보강, 반박 강화', how: '통계 자료 추가, 반박 단락을 두 문장 늘림', when: '결론 수정 의견은 보류', done: i % 2 === 0, at: i % 2 === 0 ? t(5) : null } }
  work.push(w);
  if (lv >= 3) { const g = Math.floor(i / 5), nx = g * 5 + (i % 5 + 1) % 5; reviews.push({ reviewer: id, author: 'u' + (nx + 1), class_code: C, content: '주장은 분명하지만 근거 2의 자료 출처가 드러나지 않는다.', structure: '반론과 반박이 한 단락에 섞여 있어 나누면 흐름이 더 분명해진다.', expression: '‘매우’, ‘엄청난’ 같은 주관적 표현을 줄이면 좋겠다.', body: '', updated_at: t(40 - i % 30) }) }
 });
 return { me: 'u1', classes: [{ code: C, name: '사고와 표현 01분반 (예시)' }], profiles: P, roster, drafts, work, reviews, ratings, timer: [] };
}
const DEMO = {
 d: null,
 load() { try { this.d = JSON.parse(localStorage.getItem(DKEY)) } catch (e) { } if (!this.d || !this.d.profiles) this.d = demoSeed(); return this.d },
 save() { try { localStorage.setItem(DKEY, JSON.stringify(this.d)) } catch (e) { } },
 reset() { this.d = demoSeed(); this.save() },
};

/* ================= 데이터 함수 (서버 / 체험) ================= */
const API = {
 async me() {
  if (!LIVE) { const d = DEMO.load(); return d.profiles.find(p => p.id === d.me) }
  const { data: { session } } = await db.auth.getSession(); if (!session) return null;
  const r = await db.from('profiles').select('*').eq('id', session.user.id).maybeSingle(); return r.data;
 },
 async work(owner) {
  if (!LIVE) { const w = DEMO.d.work.find(x => x.owner === owner); return w ? JSON.parse(JSON.stringify(w)) : null }
  const r = await db.from('s2_work').select('*').eq('owner', owner).maybeSingle(); if (r.error) throw r.error; return r.data;
 },
 async patch(cols) { // 내 기록 중 바뀐 칸만 저장
  const row = Object.assign({ owner: ME.id, class_code: ME.class_code, updated_at: new Date().toISOString() }, cols);
  if (!LIVE) { const L = DEMO.d.work; const i = L.findIndex(x => x.owner === ME.id); if (i < 0) L.push(Object.assign(blankWork(), row)); else Object.assign(L[i], row); DEMO.save(); return }
  const r = await db.from('s2_work').upsert(row, { onConflict: 'owner' }); if (r.error) throw r.error;
 },
 async classRoster() { // 우리 분반 전체 조 편성 (이름·학과)
  if (!LIVE) { const me = DEMO.d.roster.find(r => r.student === ME.id); return me ? DEMO.d.roster.filter(r => r.class_code === me.class_code).slice().sort((a, b) => a.grp - b.grp || a.ord - b.ord) : [] }
  const r = await db.rpc('s2_class_roster'); return r.error ? null : (r.data || []);
 },
 async group() {
  if (!LIVE) { const me = DEMO.d.roster.find(r => r.student === ME.id); return me ? DEMO.d.roster.filter(r => r.class_code === me.class_code && r.grp === me.grp).sort((a, b) => a.ord - b.ord) : [] }
  try { await db.rpc('link_roster') } catch (e) { }
  const r = await db.rpc('my_group'); return r.error ? [] : (r.data || []);
 },
 async groupSummaries() { // 우리 조 학생들의 요약문과 AI 판단 (조 모임에서 발표자 요약문을 띄우는 데 씀)
  if (!LIVE) { const ids = GROUP.map(g => g.student).filter(Boolean); return DEMO.d.work.filter(w => ids.includes(w.owner)).map(w => ({ student: w.owner, summary: w.summary, ai: w.ai })) }
  const r = await db.rpc('s2_group_summaries'); return r.error ? null : (r.data || []);
 },
 async draftsFor(stu, name) {
  if (!LIVE) return DEMO.d.drafts.filter(d => d.student === stu).sort((a, b) => b.created_at.localeCompare(a.created_at));
  let r = await db.from('drafts').select('id,title,file_name,owner_name,student,chars,created_at').eq('class_code', ME.class_code).order('created_at', { ascending: false });
  if (r.error) return null; return (r.data || []).filter(d => d.student === stu || (name && String(d.owner_name || '').replace(/\s/g, '') === name.replace(/\s/g, '')));
 },
 async draftBody(id) {
  if (!LIVE) return (DEMO.d.drafts.find(d => d.id === id) || {}).body || '';
  const r = await db.from('drafts').select('body').eq('id', id).single(); return r.error ? '(불러오지 못했습니다)' : r.data.body;
 },
 async reviews() { // 내가 쓴 검토, 내가 받은 검토
  if (!LIVE) return { given: DEMO.d.reviews.filter(r => r.reviewer === ME.id), recv: DEMO.d.reviews.filter(r => r.author === ME.id) };
  const [g, v] = await Promise.all([db.from('s2_review').select('*').eq('reviewer', ME.id), db.from('s2_review').select('*').eq('author', ME.id)]);
  if (g.error) throw g.error; return { given: g.data || [], recv: v.data || [] };
 },
 async saveReview(author, cols) {
  const row = Object.assign({ reviewer: ME.id, author, class_code: ME.class_code, updated_at: new Date().toISOString() }, cols);
  if (!LIVE) { const L = DEMO.d.reviews; const i = L.findIndex(x => x.reviewer === ME.id && x.author === author); if (i < 0) L.push(row); else Object.assign(L[i], row); DEMO.save(); return }
  const r = await db.from('s2_review').upsert(row, { onConflict: 'reviewer,author' }); if (r.error) throw r.error;
 },
 async delReview(author) {
  if (!LIVE) { DEMO.d.reviews = DEMO.d.reviews.filter(x => !(x.reviewer === ME.id && x.author === author)); DEMO.save(); return }
  const r = await db.from('s2_review').delete().eq('reviewer', ME.id).eq('author', author); if (r.error) throw r.error;
 },
 async myRatings() {
  if (!LIVE) return DEMO.d.ratings.filter(r => r.rater === ME.id);
  const r = await db.from('s2_rating').select('*').eq('rater', ME.id); return r.error ? [] : r.data;
 },
 async rate(giver, kind, score, note) {
  const row = { rater: ME.id, giver, kind, score, note: note || '', class_code: ME.class_code, updated_at: new Date().toISOString() };
  if (!LIVE) { const L = DEMO.d.ratings; const i = L.findIndex(x => x.rater === ME.id && x.giver === giver && x.kind === kind); if (i < 0) L.push(row); else Object.assign(L[i], row); DEMO.save(); return }
  const r = await db.from('s2_rating').upsert(row, { onConflict: 'rater,giver,kind' }); if (r.error) throw r.error;
 },
 async unrate(giver, kind) {
  if (!LIVE) { DEMO.d.ratings = DEMO.d.ratings.filter(x => !(x.rater === ME.id && x.giver === giver && x.kind === kind)); DEMO.save(); return }
  await db.from('s2_rating').delete().eq('rater', ME.id).eq('giver', giver).eq('kind', kind);
 },
 async timer(code) {
  if (!LIVE) return DEMO.d.timer.find(t => t.class_code === code) || null;
  const r = await db.from('s2_timer').select('*').eq('class_code', code).maybeSingle(); return r.error ? null : r.data;
 },
 async setTimer(code, cols) {
  const row = Object.assign({ class_code: code, updated_at: new Date().toISOString() }, cols);
  if (!LIVE) { const L = DEMO.d.timer; const i = L.findIndex(x => x.class_code === code); if (i < 0) L.push(row); else Object.assign(L[i], row); DEMO.save(); return }
  const r = await db.from('s2_timer').upsert(row, { onConflict: 'class_code' }); if (r.error) throw r.error;
 },
 async teacherAll(code) {
  if (!LIVE) { const d = DEMO.d; return { profiles: d.profiles.filter(p => p.class_code === code && p.role === 'student'), roster: d.roster.filter(r => r.class_code === code), work: d.work.filter(w => w.class_code === code), reviews: d.reviews.filter(r => r.class_code === code), ratings: d.ratings.filter(r => r.class_code === code) } }
  const [p, ro, w, rv, rt] = await Promise.all([
   db.from('profiles').select('id,name,role,class_code').eq('class_code', code).eq('role', 'student'),
   db.from('roster').select('*').eq('class_code', code).order('grp').order('ord'),
   db.from('s2_work').select('*').eq('class_code', code),
   db.from('s2_review').select('*').eq('class_code', code),
   db.from('s2_rating').select('*').eq('class_code', code)]);
  const miss = [w, rv, rt].find(x => x.error); if (miss) throw miss.error;
  return { profiles: p.data || [], roster: ro.data || [], work: w.data || [], reviews: rv.data || [], ratings: rt.data || [] };
 },
 async addClass(code, name) {
  if (!LIVE) { if (DEMO.d.classes.some(c => c.code === code)) throw new Error('이미 있는 코드입니다'); DEMO.d.classes.push({ code, name }); DEMO.save(); return }
  const r = await db.from('classes').insert({ code, name }); if (r.error) throw r.error;
 },
 async saveRoster(code, groups, profiles) { // groups: [[이름…], …] 화살표 순서
  const nm = x => String(x || '').replace(/\s/g, ''), old = (TD && TD.roster || []).filter(r => r.class_code === code);
  const rows = []; groups.forEach((g, gi) => g.forEach((raw, oi) => { const { name, dept, sid4: s4 } = parseMember(raw), same = o => nm(o.name) === nm(name) && (!s4 || !o.sid4 || o.sid4 === s4), used = id => rows.some(x => x.student === id); const prev = old.find(o => same(o) && o.student && !used(o.student)), pr = profiles.find(p => same(p) && !used(p.id)); rows.push({ class_code: code, grp: gi + 1, ord: oi + 1, name, dept, sid4: s4, student: prev && prev.student || (pr ? pr.id : null), absent: false }) }));
  if (!LIVE) { DEMO.d.roster = DEMO.d.roster.filter(r => r.class_code !== code).concat(rows); DEMO.save(); return }
  let r = await db.from('roster').delete().eq('class_code', code); if (r.error) throw r.error;
  if (rows.length) { r = await db.from('roster').insert(rows); if (r.error) throw r.error }
 },
 async setRoster(code, grp, ord, cols) {
  if (!LIVE) { const x = DEMO.d.roster.find(r => r.class_code === code && r.grp === grp && r.ord === ord); Object.assign(x, cols); DEMO.save(); return }
  const r = await db.from('roster').update(cols).eq('class_code', code).eq('grp', grp).eq('ord', ord); if (r.error) throw r.error;
 },
 async listDrafts(code) {
  if (!LIVE) return DEMO.d.drafts.filter(d => d.class_code === code).map(d => Object.assign({ chars: (d.body || '').length }, d)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const r = await db.from('drafts').select('id,class_code,owner_name,student,title,file_name,chars,uploaded_by,created_at').eq('class_code', code).order('created_at', { ascending: false }); return r.error ? [] : r.data;
 },
 async addDraft(row) {
  row = Object.assign({ uploaded_by: ME.id, chars: row.body.length }, row);
  if (!LIVE) { DEMO.d.drafts.push(Object.assign({ id: 'd' + uid(), created_at: new Date().toISOString() }, row)); DEMO.save(); return }
  const r = await db.from('drafts').insert(row); if (r.error) throw r.error;
 },
 async delDraft(id) {
  if (!LIVE) { DEMO.d.drafts = DEMO.d.drafts.filter(d => d.id !== id); DEMO.save(); return }
  const r = await db.from('drafts').delete().eq('id', id); if (r.error) throw r.error;
 },
 async resetPw(id, pw) { if (!LIVE) return; const r = await db.rpc('teacher_reset_password', { p_uid: id, p_pw: pw }); if (r.error) throw r.error },
 async classes() {
  if (!LIVE) return DEMO.d.classes;
  const r = await db.from('classes').select('code,name').order('code'); return r.data || [];
 },
};

/* ================= 저장 (칸별 · 실패 시 다시 시도 · 기기에 임시 보관) ================= */
const DIRTY = new Set(); let FAIL = 0;
const BK = () => 'lw-simple-bk-' + (ME && ME.id);
function save(...cols) {
 cols.forEach(c => DIRTY.add(c));
 try { localStorage.setItem(BK(), JSON.stringify({ t: Date.now(), w: W, cols: [...DIRTY] })) } catch (e) { }
 later('save', flush, 700);
}
async function flush() {
 if (!DIRTY.size || !W) return;
 const cols = [...DIRTY]; DIRTY.clear(); const row = {}; cols.forEach(c => row[c] = W[c]);
 try {
  await API.patch(row); FAIL = 0; warn(); flashSaved();
  if (!DIRTY.size) try { localStorage.removeItem(BK()) } catch (e) { }
 } catch (e) { cols.forEach(c => DIRTY.add(c)); FAIL++; warn(e); later('save', flush, Math.min(30000, 3000 * FAIL)) }
}
function warn(e) {
 let el = $('#savewarn'); if (!FAIL) { if (el) el.remove(); return }
 if (!el) { el = document.createElement('div'); el.id = 'savewarn'; document.body.appendChild(el) }
 const sql = e && /s2_|relation|schema/i.test(e.message || '');
 el.innerHTML = sql ? '⚠ <b>아직 저장할 수 없습니다.</b> 교수자가 설정(SQL)을 마쳐야 합니다. 쓴 내용은 이 기기에 임시로 보관됩니다.' : '⚠ <b>아직 저장되지 않았습니다.</b> 인터넷 연결을 확인하세요. 자동으로 다시 시도합니다. <button class="btn s" onclick="flush()">지금 다시 저장</button>';
}
function flashSaved() { const s = $('#saved'); if (!s) return; s.textContent = '저장됨 ✓'; clearTimeout(s._h); s._h = setTimeout(() => s.textContent = '', 1500) }
window.addEventListener('beforeunload', e => { if (DIRTY.size) { flush(); e.preventDefault(); e.returnValue = '' } });
document.addEventListener('visibilitychange', () => { if (document.hidden && DIRTY.size) flush() });
window.addEventListener('online', () => { if (DIRTY.size) flush() });
async function offerBackup() {
 try {
  const b = JSON.parse(localStorage.getItem(BK()) || 'null'); if (!b || !b.w || !b.cols || !b.cols.length) return;
  const changed = b.cols.filter(c => JSON.stringify(b.w[c]) !== JSON.stringify(W[c])); if (!changed.length) { localStorage.removeItem(BK()); return }
  if (await ask(`저장되지 않은 채 닫힌 작성 내용이 이 기기에 남아 있습니다 (${new Date(b.t).toLocaleString('ko-KR')}).\n되살릴까요?`)) { changed.forEach(c => W[c] = b.w[c]); save(...changed); toast('되살렸습니다.') } else localStorage.removeItem(BK());
 } catch (e) { }
}
const SAVEHINT = w => `<div class="notice savehint">💾 <b>다른 파일에 먼저 써서 저장하세요.</b> 인터넷이 끊기거나 실수로 지워지면 되살릴 수 없습니다. ${w || '긴 글은'} 메모장·한글·워드 같은 <b>내 파일에 먼저 쓰고 저장한 뒤, 복사해서 붙여 넣으세요.</b></div>`;

/* ================= 시작 ================= */
async function boot() {
 try {
  if (LIVE) { await loadJS('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'); db = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey) }
  ME = await API.me();
  if (!ME) return showLogin();
  await afterLogin();
 } catch (e) { $('#main').innerHTML = `<div class="notice w">불러오지 못했습니다: ${esc(e.message)}</div>` }
}
function showLogin(err, tab) {
 tab = tab || UI.atab || 'in'; UI.atab = tab;
 $('#who').innerHTML = ''; $('#flow').innerHTML = '';
 $('#main').innerHTML = `<div class="authwrap"><p class="progtag">AI 비판적 문해력 및 의사소통 역량 강화 프로그램</p><h2 style="text-align:center;margin:4px 0">요약문으로 시작하는 AI·동료 피드백 글쓰기</h2>
 <p class="hint" style="text-align:center">한라대학교 교양과정부 〈사고와 표현〉</p>
 <div class="atabs"><button class="${tab === 'in' ? 'on' : ''}" onclick="showLogin('', 'in')">로그인</button><button class="${tab === 'up' ? 'on' : ''}" onclick="showLogin('', 'up')">처음 가입</button></div>
 <div class="card">${tab === 'up' ? `<label class="f">이름 (실명)</label><input class="t" id="nm" autocomplete="name">
 <div class="row2"><div><label class="f">학과</label><input class="t" id="dp" placeholder="예: 기계자동차공학과"></div><div><label class="f">학번</label><input class="t" id="sd" inputmode="numeric" placeholder="예: 20261234"></div></div>
 <p class="hint">학번은 <b>끝 4자리만</b> 저장되어 같은 이름의 학생을 구분하는 데 쓰입니다.</p>` : ''}
 <label class="f">이메일</label><input class="t" id="em" type="email" autocomplete="username">
 <label class="f">비밀번호${tab === 'up' ? ' (8자 이상)' : ''}</label><input class="t" id="pw" type="password" autocomplete="${tab === 'up' ? 'new-password' : 'current-password'}" onkeydown="if(event.key==='Enter')${tab === 'up' ? 'doSignup()' : 'doLogin()'}">
 ${tab === 'up' ? `<label class="f">수업 참여 코드 (교수자가 알려 준 코드)</label><input class="t" id="cc" autocapitalize="characters">
  <details style="margin-top:8px"><summary class="hint">교수자로 가입</summary><label class="f">교수자 코드</label><input class="t" id="tc" type="password"></details>` : ''}
 ${err ? `<div class="notice w" style="margin-top:8px">${esc(err)}</div>` : ''}
 <div class="row" style="margin-top:12px"><button class="btn p" onclick="${tab === 'up' ? 'doSignup()' : 'doLogin()'}">${tab === 'up' ? '가입하기' : '로그인'}</button></div>
 ${tab === 'in' ? '<p class="hint" style="margin-top:10px">비밀번호를 잊었으면 교수자에게 초기화를 요청하세요.</p>' : ''}</div></div>`;
}
async function doLogin() {
 const { error } = await db.auth.signInWithPassword({ email: $('#em').value.trim(), password: $('#pw').value });
 if (error) return showLogin('로그인하지 못했습니다. 이메일과 비밀번호를 확인하세요.', 'in');
 ME = await API.me(); if (!ME) return showLogin('가입이 끝나지 않은 계정입니다. ‘처음 가입’에서 이름과 수업 참여 코드를 넣어 주세요.', 'up'); await afterLogin();
}
async function doSignup() {
 const name = ($('#nm').value || '').trim(), email = $('#em').value.trim(), pw = $('#pw').value, code = ($('#cc').value || '').trim(), tcode = (($('#tc') || {}).value || '').trim();
 if (!name) return showLogin('이름을 입력하세요.', 'up'); if (pw.length < 8) return showLogin('비밀번호는 8자 이상으로 정하세요.', 'up'); if (!code && !tcode) return showLogin('수업 참여 코드를 입력하세요.', 'up');
 let { data, error } = await db.auth.signUp({ email, password: pw });
 if (error && /registered|exists/i.test(error.message)) { const r = await db.auth.signInWithPassword({ email, password: pw }); error = r.error; data = r.data }
 if (error) return showLogin('가입하지 못했습니다: ' + error.message, 'up');
 if (!data.session) return showLogin('가입 확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인하세요. (교수자가 Supabase에서 메일 확인을 끄면 바로 쓸 수 있습니다)', 'in');
 let r = await db.rpc('join_class', { p_name: name, p_code: code, p_teacher_code: tcode || null, p_dept: (($('#dp') || {}).value || '').trim(), p_sid: (($('#sd') || {}).value || '').trim() });
 if (r.error && /function|schema cache|PGRST202/i.test(r.error.message + (r.error.code || ''))) r = await db.rpc('join_class', { p_name: name, p_code: code, p_teacher_code: tcode || null }); // 새 SQL을 아직 실행하지 않은 경우
 if (r.error) return showLogin(r.error.message, 'up');
 ME = await API.me(); await afterLogin();
}
async function logout() { await flush(); if (LIVE) await db.auth.signOut(); location.reload() }
async function afterLogin() {
 drawWho();
 if (ME.role === 'teacher') { CLASSES = await API.classes(); UI.tclass = UI.tclass || (CLASSES[0] && CLASSES[0].code); await loadTeacher(); histInit(); return render() }
 let row = null, err = null; try { row = await API.work(ME.id) } catch (e) { err = e }
 W = Object.assign(blankWork(), row || {});
 if (err) { FAIL = 1; warn(err) }
 offerBackup();
 try { const v = localStorage.getItem('lw-simple-step-' + ME.id); UI.step = v === null ? 7 : +v; if (!STEPS[UI.step]) UI.step = 7 } catch (e) { UI.step = 7 }
 await loadPeers(); histInit(); CROSTER = (await API.classRoster()) || []; await loadTimer(); if (UI.step === 4) { const L = await API.groupSummaries(); GSUM = L || []; UI.gsumMissing = L === null } render();
 setInterval(loadTimer, 20000); setInterval(ctPaint, 1000);
}
function drawWho() {
 $('#who').innerHTML = `${!LIVE ? `<span class="demo">체험</span><select onchange="demoSwitch(this.value)">${DEMO.d.profiles.map(p => `<option value="${p.id}" ${p.id === ME.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><button class="btn s" onclick="DEMO.reset();location.reload()">처음부터</button>` : `<span class="chip">${esc(ME.name)}${ME.role === 'teacher' ? ' · 교수자' : ''}</span><button class="btn s" onclick="logout()">로그아웃</button>`}<span id="saved"></span>`;
}
async function demoSwitch(id) { await flush(); DEMO.d.me = id; DEMO.save(); location.reload() }
async function loadPeers() {
 GROUP = await API.group();
 const L = GROUP.filter(g => g.student && !g.absent), i = L.findIndex(g => g.student === ME.id);
 TARGET = i >= 0 && L.length > 1 ? L[(i + 1) % L.length] : null; MYREV = i >= 0 && L.length > 1 ? L[(i - 1 + L.length) % L.length] : null;
 try { REVS = await API.reviews(); REVS.missing = false } catch (e) { REVS = { given: [], recv: [], missing: true } }
 RATES = await API.myRatings();
 TDRAFT = TARGET ? await API.draftsFor(TARGET.student, TARGET.name) : null;
}
const nameOf = id => { const g = GROUP.find(x => x.student === id); if (g) return g.name; if (TD) { const p = TD.profiles.find(x => x.id === id); if (p) return p.name } return '동료' };

/* ================= 화면 그리기 ================= */
const STASH = {}; // 아직 ‘추가·올리기’를 누르지 않은 글: 다른 단계에 다녀와도 남아 있음
function stash() { typedInputs().forEach(e => STASH[e.id] = e.value) }
function go(i, fromHist) {
 aiCommit();
 stash();
 if (!fromHist && i !== UI.step) try { history.pushState({ st: i }, '', '#' + i) } catch (e) { }
 if (i === 4) loadGSum();
 UI.step = i; try { localStorage.setItem('lw-simple-step-' + ME.id, i) } catch (e) { } closeModal(); render(); scrollTo({ top: 0, behavior: 'smooth' });
}
function typedInputs() { return [...document.querySelectorAll('#main textarea[id],#main input[id]')].filter(e => !e.getAttribute('oninput') && !['checkbox', 'radio', 'file', 'password', 'hidden', 'number'].includes(e.type) && e.value.trim() && e.value !== e.defaultValue) }
function keep() { return typedInputs().map(e => [e.id, e.value]) }
function restore(k) { k.forEach(([id, v]) => { const e = document.getElementById(id); if (e && !e.value) e.value = v }); Object.keys(STASH).forEach(id => { const e = document.getElementById(id); if (e && !e.value && STASH[id]) e.value = STASH[id] }) }
const clr = (...ids) => ids.forEach(i => { const e = document.getElementById(i); if (e) e.value = ''; delete STASH[i] });
function done(i) {
 const w = W || blankWork();
 return [true, len(w.summary) > 0, len(w.ai.text) > 0 || w.ai.items.length > 0, w.ai.items.length > 0 && w.ai.items.every(x => x.v),
  (REVS.given || []).some(r => TARGET && r.author === TARGET.student) && w.notes.length > 0, peerItems().length > 0 && peerItems().every(x => (w.peer[x.key] || {}).v), !!w.plan.done, false][i];
}
function render() {
 const K = keep();
 if (ME.role === 'teacher') { renderTeacher(); restore(K); return }
 const cur = STEPS[UI.step], nd = [1, 2, 3, 4, 5, 6].filter(i => done(i)).length;
 $('#flow').innerHTML = `<div class="smenu">
  <span class="sgh gpre">수업 전</span><span class="sgh g1">수업 · 혼자</span><span class="sgh g2">조별</span><span class="sgh gh">집에서</span>
  ${ORDER.map(i => { const s = STEPS[i]; return `<button class="sm ${s.gk} ${UI.step === i ? 'on' : ''} ${i >= 1 && i <= 6 && done(i) ? 'done' : ''}" onclick="go(${i})" title="${s.t}"><i>${i >= 1 && i <= 6 && done(i) ? '✓' : stepNo(i)}</i><b>${s.st}</b><small>${s.s.split(' · ')[0]}</small></button>` }).join('')}</div>
 <div class="snow"><b>${UI.step >= 1 && UI.step <= 6 ? UI.step + '. ' : ''}${cur.t}</b><span>${cur.s}</span><em>${nd}/6 완료</em></div>`;
 $('#main').innerHTML = VIEWS[UI.step]() + navBtns();
 restore(K);
 try { if (typeof SCENE !== 'undefined' && UI.step > 0) SCENE.place(STEPS[UI.step].sc) } catch (e) { }
 ctPaint(); document.body.classList.toggle('st4', UI.step === 4); const showPres = UI.step === 4 && !!presenter() && myRole() !== 'me'; document.body.classList.toggle('haspres', showPres); if (UI.step === 4) { tPaint(); if (showPres) $('#main').insertAdjacentHTML('beforeend', presHTML()) }
 const on = document.querySelector('.sstep.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function hero(i, lead, cheer) { const s = STEPS[i]; return `<section class="hero">${i >= 1 && i <= 6 && done(i) ? '<span class="ribbon">✓ 완료한 단계</span>' : ''}<div class="htext"><span class="hstep">${i === 7 ? '수업 전 · 지난 시간 끝에 공지' : i === 0 ? '수업 시작' : s.g}</span><h2>${s.t}</h2><p class="lead">${lead}</p>${cheer ? `<p class="cheer">✦ ${cheer}</p>` : ''}</div><div class="hart">${typeof ART !== 'undefined' ? ART.hero(s.art) : ''}</div></section>` }
function navBtns() { const k = ORDER.indexOf(UI.step), pv = ORDER[k - 1], nx = ORDER[k + 1]; return `<div class="row snav">${pv !== undefined ? `<button class="btn" onclick="go(${pv})">← ${STEPS[pv].t}</button>` : '<span></span>'}${nx !== undefined ? `<button class="btn p" onclick="go(${nx})">다음: ${STEPS[nx].t} →</button>` : ''}</div>` }

/* ---------- 0. 시작하기 ---------- */
function v0() {
 const myD = UI.myDrafts || [], sumOk = len(W.summary) > 0, revOk = (REVS.given || []).some(r => TARGET && r.author === TARGET.student);
 const chk = (ok, t) => `<span class="pchk ${ok ? 'ok' : ''}">${ok ? '✓' : '○'}</span>${t}`;
 if (!UI.myDraftsLoaded) { UI.myDraftsLoaded = 1; API.draftsFor(ME.id, ME.name).then(L => { UI.myDrafts = (L || []).filter(d => d.student === ME.id || d.owner_name === ME.name); if (UI.step === 0) render() }) }
 return hero(0, '수업을 시작합니다. 먼저 <b>과제가 다 올라왔는지</b> 확인하고, 못 올린 것은 지금 올리세요. 그다음 오늘 수업 흐름을 봅니다.', '오늘은 말하고, 듣고, 고를 줄 아는 사람이 되는 날입니다.')
  + `<div class="card prep"><h3>✅ 과제 확인 <span class="hint">· 못 올린 것은 지금 올리세요</span></h3><div class="pgrid">
   <div>${chk(true, '<b>홈페이지 가입</b>')}<small>완료</small></div>
   <div>${chk(myD.length, '<b>내 원문(초고)</b>')}${myD.length ? '<small>올림</small>' : `<label class="btn s p" style="margin-top:4px">⬆ 지금 올리기<input type="file" hidden onchange="myDraftUp(this.files[0]);this.value=''\"></label>`}</div>
   <div>${chk(sumOk, '<b>요약문</b>')}${sumOk ? '<small>올림</small>' : '<button class="btn s p" style="margin-top:4px" onclick="go(1)">⬆ 지금 올리기</button>'}</div>
   <div>${chk(revOk, '<b>지정 동료 피드백 글</b>')}${revOk ? '<small>올림</small>' : '<button class="btn s p" style="margin-top:4px" onclick="UI.openRev=1;go(4)">⬆ 지금 올리기</button>'}</div></div>
   ${TARGET ? `<div class="notice i" style="margin-top:10px">👉 내 지정 동료: <b>${esc(TARGET.name)}</b>${MYREV ? ` · 나를 피드백하는 동료: <b>${esc(MYREV.name)}</b>` : ''}</div>` : ''}</div>

  ` + rosterTable() + circuit()
  + `<div class="card"><h3>60분 시간표</h3><table class="tb tt"><tr><th>시간</th><th>활동</th><th>무엇을</th></tr>
  <tr><td>0–3분</td><td>접속·안내</td><td>로그인, 오늘 흐름 확인</td></tr>
  <tr><td>3–6분</td><td>① 요약문 확인</td><td>미리 올린 요약문 확인 (안 올렸으면 지금 올리기)</td></tr>
  <tr><td>6–14분</td><td>② AI에게 검토받기</td><td>프롬프트 복사 → AI에 붙여 넣기 → 지적을 내 말로 정리</td></tr>
  <tr><td>14–20분</td><td>③ 수용 여부 정하기</td><td>AI 지적마다 수용 · 부분 수용 · 보류와 이유</td></tr>
  <tr><td>20–21분</td><td>조별로 모이기</td><td>5명이 한 조</td></tr>
  <tr><td>21–56분</td><td>④ 조 모임</td><td>1인 7분 × 5명: 발표 3분 → 지정 토론자 2분 → 나머지 조원 2분</td></tr>
  <tr><td>56–60분</td><td>정리</td><td>집에서 할 일 확인</td></tr>
  <tr><td>집에서</td><td>⑤ ⑥</td><td>받은 피드백 수용 여부 · 도움 정도 평가 → 수정 계획 제출</td></tr></table></div>
  <div class="card"><h3>꼭 지킬 것</h3><ul>
  <li><b>동료의 글은 AI에 넣지 않습니다.</b> AI에는 내 요약문만 넣습니다. 개인정보나 인터뷰·설문 원자료가 들어 있으면 빼고 넣으세요.</li>
  <li>AI와 동료의 말을 다 받아들일 필요는 없습니다. <b>근거를 들어 고르는 것</b>이 오늘의 핵심입니다.</li>
  <li>동료 피드백에 성의 없이 참여하면 학기 초에 공지한 대로 <b>태도 점수가 감점</b>될 수 있습니다.</li>
  <li>모든 것은 <b>취소하고 다시 올릴 수 있습니다.</b> 빈칸이 있어도 제출됩니다.</li></ul></div>`;
}
function vPrep() {
 const myD = UI.myDrafts || [], sumOk = len(W.summary) > 0, revOk = (REVS.given || []).some(r => TARGET && r.author === TARGET.student);
 const chk = (ok, t) => `<span class="pchk ${ok ? 'ok' : ''}">${ok ? '✓' : '○'}</span>${t}`;
 if (!UI.myDraftsLoaded) { UI.myDraftsLoaded = 1; API.draftsFor(ME.id, ME.name).then(L => { UI.myDrafts = (L || []).filter(d => d.student === ME.id || d.owner_name === ME.name); if (UI.step === 7 || UI.step === 0) render() }) }
 return hero(7, '<b>지난 시간 끝</b>에 이 화면을 띄워 공지합니다. 가입하고, 글 두 가지를 기한 안에 올려 두면 수업 시간에는 <b>말하고 듣고 고르는 일</b>에만 집중할 수 있습니다.', '준비한 만큼 수업이 가벼워집니다.')
  + `<div class="card"><h3>① 홈페이지 가입 <span class="hint">· 첫 수업 전까지</span></h3>
  <ol class="big"><li>홈페이지 주소로 들어가 <b>‘처음 가입’</b>을 누릅니다.</li><li><b>실명</b>, 이메일, 비밀번호(8자 이상), 교수자가 알려 준 <b>수업 참여 코드</b>를 넣습니다.</li><li>가입 이름이 조 편성표의 이름과 같아야 내 조와 지정 동료가 자동으로 연결됩니다.</li></ol></div>

  <div class="card"><h3>② 글 올리기 — 기한이 두 번입니다</h3>
  <div class="tline">
   <div class="tl"><b class="tlb t1">1차 기한</b><div><b>내 글 두 가지 올리기</b>
    <ul><li><b>보고서 초고(원문)</b>: A4 5매 가량. 지정 동료가 읽고 피드백할 글입니다. 아래 ‘내 원문 올리기’에서 올립니다.</li>
    <li><b>요약문</b>: 초고를 <b>A4 1장 가량</b>으로 요약한 글. <a href="#" onclick="go(1);return false">① 요약문 올리기</a>에서 올립니다.</li></ul></div></div>
   <div class="tl"><b class="tlb t2">2차 기한</b><div><b>지정 동료 원문에 대한 피드백 글 올리기</b>
    <ul><li>1차 기한 뒤 올라온 <b>지정 동료의 원문</b>을 읽고 <b>내용 · 구성 · 표현</b> 면에서 피드백 글을 씁니다.</li>
    <li><a href="#" onclick="go(4);return false">④ 조 모임</a> 화면의 ‘지정 동료에게 줄 검토 글’에 올립니다. 보고서 초고 검토 항목을 참고하세요.</li></ul></div></div>
   <div class="tl"><b class="tlb t3">수업 전날</b><div><b>모두 올라왔는지 확인</b> — 원문 · 요약문 · 피드백 글. 수업 시간에는 새로 쓰지 않고 바로 시작합니다.</div></div>
  </div>
  ${fnameBox()}
  <p class="hint">두 기한 사이에 며칠 시차를 두는 이유: 동료가 내 원문을 미리 읽고 피드백 글을 쓸 시간이 필요하기 때문입니다. 정확한 날짜는 교수자 공지를 따르세요.</p>

  <h4 style="margin:14px 0 4px">📄 내 원문(초고) 올리기</h4>
  ${myD.length ? myD.map(d => `<div class="row mydr" style="justify-content:space-between;margin:4px 0"><span>📄 ${esc(d.file_name || d.title || '원문')} · ${esc(fmt(d.created_at))}</span>${d.uploaded_by === ME.id ? `<button class="btn s" onclick="myDraftDel('${d.id}')">🗑 취소</button>` : '<span class="hint">교수자가 올림</span>'}</div>`).join('') : '<p class="hint">아직 올린 원문이 없습니다.</p>'}
  <label class="btn ${myD.length ? '' : 'p'}">⬆ 원문 파일 올리기 (.docx · .hwpx · .pdf · .txt)<input type="file" hidden onchange="myDraftUp(this.files[0]);this.value=''\"></label>
  <p class="hint">📁 파일 이름: <code>${esc(fnames()[1][1])}</code> · 다시 올리면 새 파일이 먼저 보입니다. 올린 원문은 <b>지정 동료와 교수자</b>가 읽습니다.</p></div>

  <div class="card"><h3>③ 수업 흐름 미리 보기 <span class="hint">· 지난 시간에 안내</span></h3>
  <div class="flowmini">
   <div><b>혼자 · 20분</b><span>요약문 확인 → AI에게 요약문 검토받기 → 지적마다 수용 · 부분 수용 · 보류와 이유</span></div>
   <div><b>조별 · 35분</b><span>1인 7분: 내 요약문과 AI 피드백 발표 3분 → 지정 토론자가 준비한 피드백 2분 → 나머지 조원 2분 (들은 피드백은 바로 기록)</span></div>
   <div><b>집에서</b><span>받은 피드백 수용 여부 · 도움 정도 평가 → 수정 계획 제출</span></div></div></div>
`;
}
async function myDraftUp(f) {
 if (!f) return; let t; try { t = (await readAnyFile(f)).trim() } catch (e) { return toast(e.message) } if (!t) return toast('내용이 비어 있습니다.');
 if (!await ask(`이 원문을 올릴까요?\n\n${f.name} (${t.length.toLocaleString()}자)\n\n올리면 지정 동료와 교수자가 읽을 수 있습니다.`)) return;
 try { await API.addDraft({ class_code: ME.class_code, owner_name: ME.name, student: ME.id, title: f.name.replace(/\.[^.]+$/, ''), body: t, file_name: f.name }); UI.myDraftsLoaded = 0; render(); toast('✅ 원문을 올렸습니다. 지정 동료와 교수자가 읽을 수 있습니다.') } catch (e) { toast('올리지 못했습니다: ' + e.message) }
}
async function myDraftDel(id) { if (!await ask('올린 원문을 취소(삭제)할까요? 다시 올릴 수 있습니다.')) return; try { await API.delDraft(id); UI.myDraftsLoaded = 0; render(); toast('원문을 취소했습니다.') } catch (e) { toast('취소하지 못했습니다: ' + e.message) } }

/* ---------- 1. 요약문 올리기 ---------- */
// 요약문: 쓰는 동안은 '임시 저장'(이 기기에만, 아무에게도 안 보임) → '올리기' 확인 → 우리 조 동료와 교수자에게 공개
const SDK = () => 'lw-halla-sumdraft-' + (ME && ME.id);
function sumDraftGet() { try { return localStorage.getItem(SDK()) } catch (e) { return null } }
function sumDraftSet(v) { try { if (v) localStorage.setItem(SDK(), v); else localStorage.removeItem(SDK()) } catch (e) { } }
function sumTyping(v) { sumDraftSet(v); const h = $('#sumState'); if (h) h.innerHTML = v.trim() ? `📝 <b>임시 저장됨</b> · ${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })} · 이 기기에만 저장되어 <b>아직 아무에게도 공개되지 않았습니다.</b>` : '' }
function v1() {
 const has = len(W.summary) > 0, editing = !has || UI.sumEditing, d = sumDraftGet();
 const draft = d != null ? d : (UI.sumEditing ? W.summary : '');
 return hero(1, '보고서 초고를 <b>A4 1장 가량</b>으로 요약한 글을 <b>통째로</b> 올립니다. <b>수업 전(1차 기한)</b>에 올려 두고, 수업 시간에는 확인만 합니다.', '첫 독자는 AI, 다음 독자는 동료입니다.')
  + `<div class="card"><h3>내 요약문 ${has ? `<span class="badge ok">공개됨</span>` : `<span class="badge wip">아직 안 올림</span>`}</h3>
  ${!has ? '<div class="pubchips"><span class="pc no">✖ 동료에게 아직 공개 안 됨</span><span class="pc no">✖ 교수자에게 아직 공개 안 됨</span></div>' : ''}
  ${has ? (UI.sumSave === 'saving' ? '<div class="substat wait">⏳ 올리는 중입니다… 창을 닫지 마세요.</div>' : UI.sumSave === 'fail' ? '<div class="substat bad">⚠ <b>아직 서버에 올라가지 않았습니다.</b> 인터넷 연결을 확인하세요. 자동으로 다시 시도합니다.</div>' : `<div class="pubchips"><span class="pc ok">✔ 우리 조 동료에게 공개됨</span><span class="pc ok">✔ 교수자에게 공개됨</span></div><div class="substat good">✅ <b>요약문이 올라갔습니다.</b> ${esc(fmt(W.summary_at))} · ${(W.summary_hist || []).length > 1 ? `<b>${W.summary_hist.length}번째 제출</b>(가장 최근 것이 보입니다) · ` : ''}<b>우리 조 동료와 교수자에게 공개</b>되었습니다.</div>`) : '<div class="substat wait">○ <b>아직 올리지 않았습니다.</b> 아래에 쓰고 ‘요약문 올리기’를 누르세요.</div>'}
  ${SAVEHINT('요약문은')}
  ${has && !editing ? `<div class="sumbox">${br(W.summary)}</div><p class="hint">${W.summary.length.toLocaleString()}자${W.summary_name ? ' · ' + esc(W.summary_name) : ''}</p>
   <div class="row"><button class="btn" onclick="sumEdit()">✏️ 고쳐서 다시 올리기</button><button class="btn" onclick="sumDel(-1)">🗑 이 요약문 삭제</button></div>
   ${(W.summary_hist || []).length > 1 ? `<details class="chkd"><summary>📜 이전 제출 ${W.summary_hist.length - 1}개 보기</summary>${W.summary_hist.slice(0, -1).map((h, k) => `<div class="revshow"><b>${k + 1}번째 제출</b> <span class="hint">${esc(fmt(h.at))} · ${(h.text || '').length.toLocaleString()}자${h.name ? ' · ' + esc(h.name) : ''}</span> <button class="btn s" onclick="sumDel(${k})">🗑 삭제</button><div style="margin-top:4px">${br(h.text)}</div></div>`).reverse().join('')}</details>` : ''}`
   : `${has ? '<div class="notice i">고치는 중입니다. <b>다시 올리기 전까지는 지금 올라가 있는 요약문이 그대로 공개</b>되어 있습니다. 다시 올리면 새 제출이 맨 위에 보이고, 이전 제출은 기록으로 남습니다.</div>' : ''}
   <textarea class="t" id="sumIn" rows="14" placeholder="요약문 전체를 붙여 넣으세요. 쓰는 동안은 이 기기에만 임시 저장되고, ‘올리기’를 눌러야 공개됩니다." oninput="sumTyping(this.value)">${esc(draft)}</textarea>
   <p class="hint" style="margin:4px 0 0">📁 파일 이름: <code>${esc(fnames()[0][1])}</code></p>
   <div class="sumstate" id="sumState">${draft.trim() ? '📝 <b>임시 저장됨</b> · 이 기기에만 저장되어 <b>아직 아무에게도 공개되지 않았습니다.</b>' : ''}</div>
   <div class="row" style="margin-top:8px"><button class="btn p" onclick="sumUp()">⬆ ${has ? '고친 요약문 다시 올리기' : '요약문 올리기'}</button><label class="btn">📂 파일로 바로 올리기 (.docx · .hwpx · .pdf · .txt)<input type="file" hidden onchange="sumFile(this.files[0]);this.value=''\"></label>
   ${has ? '<button class="btn" onclick="sumEditCancel()">고치기 그만두기</button>' : ''}</div>`}</div>`;
}
async function sumUp(fromFile) {
 const v = (fromFile != null ? fromFile : (($('#sumIn') || {}).value || '')).trim(); if (!v) return toast('요약문이 비어 있습니다.');
 const n = (W.summary_hist || []).length + 1;
 if (!await ask(`이대로 올릴까요?${n > 1 ? ` (${n}번째 제출)` : ''}\n\n${fromFile != null && W.summary_name ? '📄 ' + W.summary_name + '\n' : ''}(${v.length.toLocaleString()}자) “${v.slice(0, 80)}${v.length > 80 ? '…' : ''}”\n\n올리면 우리 조 동료와 교수자에게 공개됩니다.\n다시 올리면 가장 최근 것이 보이고, 올린 요약문은 나중에 삭제할 수도 있습니다.`, '올리기', '아직 안 올림')) { if (fromFile != null) toast('올리지 않았습니다. 파일 내용은 아래 칸에 임시 저장되어 있습니다.'); return }
 const at = new Date().toISOString(); W.summary_hist = (W.summary_hist || []).concat([{ text: v, at, name: W.summary_name || '' }]);
 W.summary = v; W.summary_at = at; UI.sumEditing = false; sumDraftSet(''); clr('sumIn'); UI.sumSave = 'saving'; save('summary', 'summary_name', 'summary_at', 'summary_hist'); render(); scrollTo({ top: 0, behavior: 'smooth' });
 await flush(); UI.sumSave = FAIL ? 'fail' : 'ok'; render();
 const mates = (GROUP || []).filter(g => g.student !== ME.id).map(g => g.name);
 await tell(FAIL ? '⚠ 요약문이 아직 올라가지 않았습니다.\n\n인터넷 연결을 확인하세요. 쓴 내용은 이 기기에 보관되어 있고, 자동으로 다시 올립니다.' : `✅ 요약문이 올라갔습니다${n > 1 ? ` (${n}번째 제출)` : ''}.\n\n✔ 우리 조 동료에게 공개됨${mates.length ? ' (' + mates.join(', ') + ')' : ''}\n✔ 교수자에게 공개됨\n\n${fmt(at)}에 올렸습니다.`);
}
async function sumFile(f) { if (!f) return; toast('파일을 읽는 중입니다…'); let t; try { t = (await readAnyFile(f)).trim() } catch (e) { return tell('⚠ 파일을 읽지 못했습니다.\n\n' + e.message) } if (!t) return tell('⚠ 파일 내용이 비어 있습니다.'); W.summary_name = f.name; UI.sumEditing = len(W.summary) > 0; sumDraftSet(t); render(); await sumUp(t) }
// 올린 요약문 삭제: k = 기록 번호(0부터), -1 = 지금 공개된 최근 제출. 최근 것을 지우면 바로 앞 제출이 공개되고, 하나도 없으면 공개가 끝남
async function sumDel(k) {
 if (!(W.summary_hist || []).length && len(W.summary)) W.summary_hist = [{ text: W.summary, at: W.summary_at, name: W.summary_name || '' }];
 const H = W.summary_hist || [], i = k < 0 ? H.length - 1 : k, h = H[i]; if (!h) return;
 const last = i === H.length - 1, prev = last ? H[i - 1] : null;
 if (!await ask(`이 요약문을 삭제할까요?\n\n${i + 1}번째 제출 · ${fmt(h.at)}${h.name ? '\n📄 ' + h.name : ''}\n“${(h.text || '').slice(0, 60)}${(h.text || '').length > 60 ? '…' : ''}”\n\n${last ? (prev ? `삭제하면 바로 앞의 ${i}번째 제출이 동료와 교수자에게 보입니다.` : '삭제하면 동료와 교수자에게 더 이상 보이지 않습니다. (내용은 이 기기의 입력 칸에 임시로 남겨 둡니다)') : '이전 제출 기록에서만 지워집니다. 지금 공개된 요약문은 그대로입니다.'}\n삭제한 것은 되돌릴 수 없습니다.`, '삭제', '취소')) return;
 H.splice(i, 1); W.summary_hist = H;
 if (last) { if (prev) { W.summary = prev.text; W.summary_at = prev.at; W.summary_name = prev.name || '' } else { sumDraftSet(h.text || ''); W.summary = ''; W.summary_at = null; W.summary_name = ''; UI.sumEditing = false } }
 UI.sumSave = 'saving'; save('summary', 'summary_name', 'summary_at', 'summary_hist'); render();
 await flush(); UI.sumSave = FAIL ? 'fail' : 'ok'; render();
 await tell(FAIL ? '⚠ 아직 서버에 반영되지 않았습니다. 인터넷 연결을 확인하세요. 자동으로 다시 시도합니다.' : last ? (prev ? `🗑 삭제했습니다.\n\n지금은 ${i}번째 제출이 동료와 교수자에게 보입니다.` : '🗑 삭제했습니다.\n\n✖ 동료에게 공개 안 됨\n✖ 교수자에게 공개 안 됨\n\n다시 올리려면 아래 칸에서 ‘요약문 올리기’를 누르세요.') : '🗑 이전 제출 기록에서 삭제했습니다.');
}
async function sumCancel() { if (!await ask('올린 요약문을 취소할까요?\n취소하면 동료와 교수자에게 더 이상 보이지 않습니다. 방금 취소한 것은 ‘되살리기’로 한 번 되돌릴 수 있습니다.')) return; UI.undo = { s: W.summary, n: W.summary_name, a: W.summary_at }; sumDraftSet(W.summary); W.summary = ''; W.summary_name = ''; W.summary_at = null; save('summary', 'summary_name', 'summary_at'); render(); toast('요약문 공개를 취소했습니다. 쓴 내용은 임시 저장되어 있습니다.') }
function sumUndo() { const u = UI.undo; if (!u) return; W.summary = u.s; W.summary_name = u.n; W.summary_at = u.a; UI.undo = null; sumDraftSet(''); save('summary', 'summary_name', 'summary_at'); render(); toast('되살렸습니다. 다시 공개되었습니다.') }
function sumEdit() { UI.sumEditing = true; if (sumDraftGet() == null) sumDraftSet(W.summary); render() }
function sumEditCancel() { UI.sumEditing = false; sumDraftSet(''); render() }

/* ---------- 2. AI 검토 ---------- */
const PEND = '\n\n[프롬프트 끝] 위 내용을 모두 받았으면 답해 줘.';
const AIREQ = `아래는 내가 쓴 보고서 초고의 요약문이야. 이 요약문을 검토해 줘.

[요청] 내용 · 구성 · 표현 면에서 각각 살펴 줘.
1. 내용: 중심 주장이 분명한가? 근거가 주장을 충분히 뒷받침하는가? 빠진 논증(반론과 반박, 숨은 전제)은 없는가?
2. 구성: 주장 → 근거 → 반론·반박 → 결론의 흐름이 자연스러운가? 순서를 바꾸거나 합치면 좋을 곳은?
3. 표현: 뜻이 모호하거나 주관적인 표현, 지나치게 긴 문장은 없는가?

[규칙]
- 글을 대신 쓰거나 고친 문장을 제시하지 마. 고칠 방향만 말해.
- 가장 중요한 지적 3~5가지만, 요약문의 어느 부분인지 밝히고, 각각 3문장 이내로 써.`;
const aiReq = () => W.ai.preq != null ? W.ai.preq : AIREQ;
const aiSum = () => W.ai.psum != null ? W.ai.psum : (W.summary || '');
function aiPrompt() { return `${aiReq().trim()}\n\n[요약문]\n${aiSum().trim() || '(요약문을 붙여 넣으세요)'}` + PEND }
function aiReqSet(v) { W.ai.preq = v.trim() === AIREQ.trim() ? null : v; save('ai') }
function aiSumSet(v) { W.ai.psum = v.trim() === (W.summary || '').trim() ? null : v; save('ai'); const n = $('#aiSumN'); if (n) n.textContent = v.trim() ? v.trim().length.toLocaleString() + '자' : '비어 있음' }
async function aiReqReset() { if (!await ask('요청 문구를 처음 상태로 되돌릴까요?', '되돌리기', '취소')) return; W.ai.preq = null; clr('aiReq'); save('ai'); render() }
async function aiSumPaste() {
 let t = ''; try { if (navigator.clipboard && navigator.clipboard.readText) t = await navigator.clipboard.readText() } catch (e) { }
 t = (t || '').trim();
 if (!t) { const e = $('#aiSum'); if (e) { e.focus(); e.scrollIntoView({ block: 'center' }) } return tell('이 브라우저에서는 버튼으로 붙여 넣을 수 없습니다.\n\n[요약문] 칸을 길게 눌러(PC는 칸을 누르고 Ctrl+V) ‘붙여넣기’ 하세요.') }
 if (aiSum().trim() && !await ask('[요약문] 칸의 내용을 복사한 글로 바꿀까요?', '바꾸기', '취소')) return;
 W.ai.psum = t.trim() === (W.summary || '').trim() ? null : t; clr('aiSum'); save('ai'); render(); toast(`✅ 요약문을 붙여 넣었습니다 (${t.length.toLocaleString()}자).`);
}
async function aiSumReset() { if (!len(W.summary)) return tell('아직 1단계에서 올린 요약문이 없습니다.\n요약문을 칸에 직접 붙여 넣으세요.'); if (W.ai.psum != null && W.ai.psum.trim() && !await ask('칸의 내용을 1단계에서 올린 요약문으로 바꿀까요?', '바꾸기', '취소')) return; W.ai.psum = null; clr('aiSum'); save('ai'); render() }
function v2() {
 return hero(2, 'AI에게 <b>내 요약문</b>을 검토받습니다. 버튼을 누르면 프롬프트 전체가 복사되고 AI 창이 열립니다. 입력칸에 붙여 넣으세요. 답변은 <b>‘AI 답변 붙여넣기’ 칸에 길게 눌러 붙여 넣습니다.</b>', 'AI는 거울입니다. 생각은 내가 합니다.')

  + `<div class="card"><h3>① AI에게 묻기</h3>
  <p class="hint">아래 두 칸이 합쳐져 AI에게 보내집니다. <b>요청은 원하면 조금 고쳐도 되고</b>, 요약문은 <b>1단계에서 올린 것이 자동으로</b> 들어갑니다.</p>
  <label class="f">✍️ AI에게 할 요청 <span class="hint">(고쳐도 됩니다${W.ai.preq != null ? ' · <b>고친 상태</b>' : ''})</span></label>
  <textarea class="t" id="aiReq" rows="9" oninput="aiReqSet(this.value)">${esc(aiReq())}</textarea>
  ${W.ai.preq != null ? '<div class="row" style="margin-top:4px"><button class="btn s" onclick="aiReqReset()">↺ 요청을 처음 상태로</button></div>' : ''}
  <label class="f" style="margin-top:10px">📄 [요약문] <span class="hint" id="aiSumN">${aiSum().trim() ? aiSum().trim().length.toLocaleString() + '자' : '비어 있음'}</span></label>
  ${len(W.summary) ? (W.ai.psum != null ? '<p class="hint" style="margin:2px 0 4px">✏️ 올린 요약문과 다르게 고친 상태입니다.</p>' : '<p class="hint" style="margin:2px 0 4px">✅ 1단계에서 올린 요약문이 들어가 있습니다. 바꾸고 싶으면 고치거나 다른 요약문을 붙여 넣으세요.</p>') : '<p class="hint" style="margin:2px 0 4px">아직 1단계에서 요약문을 올리지 않았습니다. 이 칸을 <b>길게 눌러 요약문을 붙여 넣으세요</b>. (PC: Ctrl+V)</p>'}
  <textarea class="t" id="aiSum" rows="8" placeholder="여기를 길게 눌러 요약문을 붙여 넣으세요. (PC: Ctrl+V)" oninput="aiSumSet(this.value)">${esc(aiSum())}</textarea>
  <div class="row" style="margin-top:6px"><button class="btn s p" onclick="aiSumPaste()">📥 복사한 내 요약문 붙여넣기</button>${len(W.summary) ? `<button class="btn s" onclick="aiSumReset()">📄 ${W.ai.psum != null ? '올린 요약문 다시 넣기' : '올린 요약문 넣기'}</button>` : ''}</div>
  <p class="hint" style="margin-top:10px">다 됐으면 쓸 AI를 누르세요. 두 칸을 합친 프롬프트 전체가 복사되고 AI 창이 열립니다.</p>
  <div class="aibar"><button class="btn p" onclick="openAI('chatgpt')">🤖 ChatGPT</button><button class="btn" onclick="openAI('claude')">Claude</button><button class="btn" onclick="openAI('gemini')">Gemini</button><button class="btn" onclick="openAI('copy')">📋 복사만</button></div>
  <p class="hint">붙여 넣은 뒤 맨 끝 <b>‘[프롬프트 끝]’</b>이 보이는지 확인하세요. 각자 자기 계정으로 씁니다. <b>동료의 글은 넣지 않습니다.</b></p><div class="notice w aicopy">⚠ <b>AI 창을 닫기 전에 답변을 꼭 복사하세요.</b> 답변 아래 <b>복사 버튼(⧉)</b>을 누른 뒤 이 홈페이지로 돌아와 <b>‘📥 AI 답변 붙여넣기’</b>를 누르면 됩니다. 창을 먼저 닫거나 새 대화를 열면 답변을 다시 찾기 어렵습니다.</div></div>

  <div class="card"><h3>📥 AI 답변 붙여넣기 ${aiRawCnt() ? `<span class="badge ok">${aiRawCnt()}개 저장됨</span>` : '<span class="badge wip">아직 없음</span>'}</h3>
  <p class="hint">위 ①에서 AI에게 물은 뒤, AI 답변 아래 <b>복사 버튼(⧉)</b>을 누르고 돌아와 <b>물어본 AI의 칸</b>에 붙여 넣으세요. 여러 AI에 물었다면 칸마다 하나씩 넣습니다. 붙여 넣으면 바로 저장되고, <b>나와 교수자만</b> 봅니다.</p>
  <div class="pastehow">👆 <b>휴대폰:</b> 칸을 <b>길게 누르고 → ‘붙여넣기’</b> &nbsp;·&nbsp; 💻 <b>PC:</b> 칸을 누르고 <b>Ctrl+V</b></div>
  ${AIKEYS.map(aiRawBox).join('')}</div>
  <div class="card"><h3>② AI 지적을 내 말로 정리</h3>${SAVEHINT('AI 지적 정리가 길어지면')}
  <p class="hint"><b>한 줄에 지적 하나</b>씩 쓰고 ‘＋ 추가’를 누르세요. (누르지 않고 다음으로 가도 쓴 내용은 자동으로 추가됩니다.) 위에 붙여 넣은 AI 답변을 보면서, 그대로 옮기지 말고 무엇이 왜 문제라고 했는지 <b>한 줄씩</b> 적으세요. 다음 단계 ‘수용 여부 정하기’에서 지적마다 <b>수용 · 부분 수용 · 보류</b>를 고르고 이유를 씁니다.</p>
  ${W.ai.items.map((x, j) => `<div class="aiitem"><b>${j + 1}</b><span>${br(x.t)}</span><button class="btn s" onclick="aiDel(${j})">삭제</button></div>`).join('')}
  <div class="row" style="align-items:flex-start"><textarea class="t" id="aiNew" rows="2" placeholder="예: 근거가 하나뿐이라 주장을 뒷받침하기에 약하다고 함 (2단락)" style="flex:1"></textarea><button class="btn p" onclick="aiAdd()">＋ 추가</button></div>
  <label class="f" style="margin-top:12px">AI 답 전체에 대한 내 메모 (선택)</label><textarea class="t" rows="3" oninput="W.ai.text=this.value;save('ai')">${esc(W.ai.text)}</textarea>
  <div class="row" style="margin-top:12px"><button class="btn p" onclick="go(3)">다음: 수용 여부 정하기 →</button><span class="hint">칸을 다 채우지 않아도 넘어갈 수 있습니다.</span></div></div>`;
}
// ‘＋ 추가’를 안 눌러도 칸에 쓴 지적은 다음 화면으로 갈 때 자동으로 추가 (줄마다 하나씩)
function aiCommit() { const e = $('#aiNew'); if (!e || !W || !e.value.trim()) return 0; const L = e.value.split('\n').map(x => x.trim()).filter(Boolean); L.forEach(t => W.ai.items.push({ id: uid(), t, v: '', why: '' })); clr('aiNew'); save('ai'); toast(`쓴 지적 ${L.length}개를 자동으로 추가했습니다.`); return L.length }
function aiAdd() { const v = ($('#aiNew').value || '').trim(); if (!v) return toast('내용이 비어 있습니다.'); clr('aiNew'); W.ai.items.push({ id: uid(), t: v, v: '', why: '' }); save('ai'); render() }
const AIKEYS = ['chatgpt', 'claude', 'gemini'], AIICON = { chatgpt: '🤖', claude: '✳️', gemini: '✦' };
function aiRaws() { const a = W.ai; a.raws = a.raws || {}; if (len(a.raw) && !a.raws.chatgpt) { a.raws.chatgpt = { t: a.raw, at: a.raw_at || null }; delete a.raw; delete a.raw_at } return a.raws }
const aiRawCnt = () => AIKEYS.filter(k => len((aiRaws()[k] || {}).t)).length;
function aiRawBox(k) {
 const r = aiRaws()[k] || {}, has = len(r.t);
 return `<div class="airaw ${has ? 'on' : ''}"><div class="airh"><b>${AIICON[k]} ${AINAME[k]} 답변</b><span class="hint" id="aiRawN_${k}">${has ? r.t.length.toLocaleString() + '자 · 저장됨' : '비어 있음'}</span></div>
  <textarea class="t" id="aiRaw_${k}" rows="${has ? 8 : 3}" placeholder="여기를 길게 눌러 ‘붙여넣기’ 하세요. (PC: Ctrl+V)" oninput="aiRawSet('${k}',this.value)">${esc(r.t || '')}</textarea>
  <div class="row" style="margin-top:6px"><button class="btn s" onclick="aiPaste('${k}')">📥 버튼으로 붙여넣기</button>${has ? `<button class="btn s" onclick="aiRawDel('${k}')">🗑 지우기</button>` : ''}</div></div>`;
}
function aiRawSet(k, v) { const R = aiRaws(); R[k] = { t: v, at: new Date().toISOString() }; save('ai'); const n = $('#aiRawN_' + k); if (n) n.textContent = v.trim() ? v.length.toLocaleString() + '자 · 저장됨' : '비어 있음' }
async function aiPaste(k) {
 let t = '';
 try { if (navigator.clipboard && navigator.clipboard.readText) t = await navigator.clipboard.readText() } catch (e) { }
 t = (t || '').trim();
 if (!t) { const a = $('#aiRaw_' + k); if (a) { a.focus(); a.scrollIntoView({ block: 'center' }) } return tell('이 브라우저에서는 버튼으로 붙여 넣을 수 없습니다.\n\n' + AINAME[k] + ' 칸을 길게 눌러(PC는 칸을 누르고 Ctrl+V) ‘붙여넣기’ 하세요.\n\n먼저 AI 답변 아래 복사 버튼(⧉)을 눌렀는지 확인하세요.') }
 if (t === AIT.trim() || /\[프롬프트 끝\]\s*$/.test(t)) return tell('⚠ 지금 복사되어 있는 것은 AI 답변이 아니라 보낸 질문(프롬프트)입니다.\n\nAI 창으로 돌아가 답변 아래 복사 버튼(⧉)을 누른 뒤 다시 시도하세요.');
 if (len((aiRaws()[k] || {}).t) && !await ask(AINAME[k] + ' 칸에 이미 답변이 있습니다.\n새로 복사한 답변으로 바꿀까요?', '바꾸기', '그대로 두기')) return;
 aiRaws()[k] = { t, at: new Date().toISOString() }; save('ai'); render(); toast(`✅ ${AINAME[k]} 답변을 붙여 넣고 저장했습니다 (${t.length.toLocaleString()}자).`);
}
async function aiRawDel(k) { if (!await ask(AINAME[k] + ' 답변을 지울까요?', '지우기', '취소')) return; delete aiRaws()[k]; save('ai'); render() }
async function aiDel(j) { if (!await ask('이 지적을 지울까요?')) return; W.ai.items.splice(j, 1); save('ai'); render() }
const AIURL = { chatgpt: 'https://chatgpt.com/', claude: 'https://claude.ai/new', gemini: 'https://gemini.google.com/app' }, AINAME = { chatgpt: 'ChatGPT', claude: 'Claude', gemini: 'Gemini' };
function fallbackCopy(t) { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); a.setSelectionRange(0, t.length); let ok = false; try { ok = document.execCommand('copy') } catch (e) { } a.remove(); return ok }
async function copyFull(t) { try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(t); return true } } catch (e) { } return fallbackCopy(t) }
let AIT = '';
async function openAI(which) {
 if (!aiSum().trim()) { const e = $('#aiSum'); if (e) { e.focus(); e.scrollIntoView({ block: 'center' }) } return tell('[요약문] 칸이 비어 있습니다.\n\n요약문을 칸에 길게 눌러 붙여 넣은 뒤 다시 누르세요.') }
 const t = aiPrompt(); AIT = t;
 const w = which !== 'copy' ? window.open('about:blank', '_blank') : null;
 const ok = await copyFull(t); let pre = false;
 if (w) { let u = AIURL[which]; if (which === 'chatgpt' && encodeURIComponent(t).length <= 3500) { u += '?q=' + encodeURIComponent(t); pre = true } try { w.opener = null; w.location.href = u } catch (e) { window.open(u, '_blank', 'noopener') } }
 const name = AINAME[which] || 'AI';
 let m = $('#aimodal'); if (!m) { m = document.createElement('div'); m.id = 'aimodal'; m.onclick = e => { if (e.target === m) closeModal() }; document.body.appendChild(m) }
 m.innerHTML = `<div class="aim"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">🤖 ${which === 'copy' ? '프롬프트 복사' : name + '에 보내기'}</h3><button class="btn s" onclick="closeModal()">닫기 ✕</button></div>
 <div class="notice ${ok ? 'g' : 'w'}" style="margin:10px 0">${ok ? '✅ <b>프롬프트 전체를 복사했습니다.</b>' : '⚠ <b>자동 복사가 안 됐습니다.</b> 아래 <b>📋 전체 복사</b>를 누르거나 상자를 길게 눌러 전체 선택 → 복사하세요.'}
 <br>${which === 'copy' ? 'AI 대화창에 붙여 넣으세요.' : pre ? `${name} 입력칸에 질문이 채워져 있습니다. 맨 끝에 ‘[프롬프트 끝]’이 보이는지 확인하세요.` : `${w ? '새 창으로 열린' : ''} <b>${name}</b> 입력칸에 <b>붙여 넣기</b>(PC: Ctrl+V, 휴대폰: 길게 눌러 붙여넣기) 하세요.`}</div>
 <ol class="aisteps"><li>맨 끝 줄 <b>‘[프롬프트 끝]’</b>까지 들어갔는지 확인 (전체 ${t.length.toLocaleString()}자)</li><li>휴대폰에서 ChatGPT 앱이 열려 비어 있으면 붙여 넣으면 됩니다.</li><li><b>AI 창을 닫기 전에 답변 아래 복사 버튼(⧉)을 누르세요.</b></li><li>이 홈페이지로 돌아와 <b>‘📥 AI 답변 붙여넣기’</b>를 누른 뒤 ②에 <b>내 말로</b> 정리하세요.</li></ol>
 <textarea class="t aimt" readonly rows="8">${esc(t)}</textarea>
 <div class="row" style="margin-top:8px"><button class="btn p" onclick="aiRecopy(this)">📋 전체 복사</button>${which !== 'copy' ? `<a class="btn" href="${AIURL[which]}" target="_blank" rel="noopener">${name} 다시 열기</a>` : ''}</div></div>`;
}
async function aiRecopy(b) { const ok = await copyFull(AIT); if (!ok) { const ta = $('#aimodal .aimt'); ta.focus(); ta.select() } b.textContent = ok ? '✅ 복사했습니다' : '선택했습니다 → 복사하세요'; setTimeout(() => b.textContent = '📋 전체 복사', 2500) }
function closeModal() { const m = $('#aimodal'); if (m) m.remove() }

/* ---------- 3. 수용 여부 ---------- */
function v3() {
 return hero(3, 'AI 지적마다 <b>수용 · 부분 수용 · 보류</b>를 고르고 이유를 씁니다. 조 모임에서 이 내용을 소개합니다.', '거절도 훌륭한 판단입니다. 이유만 있으면 됩니다.')
  + (W.ai.items.length ? W.ai.items.map((x, j) => `<div class="card dec"><div class="dq"><b>${j + 1}</b> ${br(x.t)}</div>
   <div class="vbtns">${AIVERD.map(v => `<button class="btn s ${av(x.v) === v ? 'p' : ''}" onclick="aiVerd(${j},'${v}')">${v}</button>`).join('')}${x.v ? `<button class="btn s" onclick="aiVerd(${j},'')">선택 취소</button>` : ''}</div>
   <textarea class="t" rows="2" placeholder="이유: 왜 그렇게 판단했나요? 받아들인다면 어떻게 고칠 건가요? 보류한다면 왜인가요?" oninput="W.ai.items[${j}].why=this.value;save('ai')">${esc(x.why)}</textarea></div>`).join('')
   : `<div class="card">${len(W.ai.text) ? `<div class="notice a" style="margin-bottom:8px">📝 <b>AI 답 전체 메모</b>에 쓴 내용<br>${br(W.ai.text)}<br><span class="hint">메모는 수용 여부 항목이 아닙니다. 지적으로 정리하려면 아래에 한 줄씩 추가하세요.</span></div>` : ''}<div class="notice i">아직 정리한 AI 지적이 없습니다. <b>비워 둔 채 다음 단계로 넘어가도 됩니다.</b> 지금 적고 싶으면 아래에 한 줄씩 추가하세요.</div>
   <div class="row" style="align-items:flex-start;margin-top:8px"><textarea class="t" id="aiNew" rows="2" placeholder="예: 근거가 하나뿐이라 약하다고 함 (2단락)" style="flex:1"></textarea><button class="btn p" onclick="aiAdd()">＋ 추가</button></div>
   <div class="row" style="margin-top:8px"><button class="btn" onclick="go(2)">← AI 검토로 돌아가기</button></div></div>`);
}
function aiVerd(j, v) { W.ai.items[j].v = v; save('ai'); render() }

/* ---------- 4. 조 모임 ---------- */
const TIMER = { seg: 0, left: SEGS[0][1], run: false, h: null, end: 0, who: 0 };
function v4() {
 const order = GROUP.filter(g => !g.absent), pr = presenter(), role = myRole();
 return hero(4, '조원이 돌아가며 1명씩 <b>7분</b>: 발표 3분 → 지정 토론자 2분 → 나머지 토론자 2분. 발표자를 고르면 <b>내 역할에 맞는 화면</b>이 나옵니다.', '말로 설명하면 흐릿한 곳이 스스로 들립니다.')
  + (REVS.missing ? '<div class="notice w">교수자가 설정(SQL)을 마치면 검토 글을 올릴 수 있습니다.</div>' : '')
  + `<div class="card meetbar">${order.length ? `<div class="order">${order.map((g, i) => `<button class="ochip ${TIMER.who === i ? 'on' : ''} ${g.student === ME.id ? 'me' : ''}" onclick="TIMER.who=${i};tReset();render()">${i + 1}. ${esc(g.name)}${g.student === ME.id ? ' (나)' : ''}</button>`).join('<span class="oarr">→</span>')}${order.length > 1 ? `<span class="oarr">→</span><span class="ochip ghost">${esc(order[0].name)} <em>다시 첫 사람</em></span>` : ''}</div>` : '<p class="hint">조 편성이 아직 없습니다. 교수자에게 알려 주세요.</p>'}
  ${pr ? `<div class="rolebar r-${role}"><span>지금 발표: <b>${esc(pr.name)}</b></span><span class="rolebadge">${{ me: '🎤 나는 발표자', des: '📝 나는 지정 토론자', gen: '💬 나는 토론자' }[role]}</span></div>` : ''}
  <div class="meetT"><div><div id="mseg" class="mseg"></div><div id="mtime" class="mtime"></div></div>
  <div class="row"><button class="btn p" id="mtbtn" onclick="tToggle()"></button><button class="btn s" onclick="tSkip()">⏭ 다음 순서</button><button class="btn s" onclick="tReset()">↺</button>${order.length > 1 ? `<button class="btn s" onclick="TIMER.who=(TIMER.who+1)%${order.length};tReset();render()">다음 발표자 →</button>` : ''}</div></div></div>
  ${pr ? rolePanel(role, pr) : ''}
  <details class="card fold"><summary>✓ 보고서 초고 검토 항목 (구두 피드백 참고)</summary>${checkTable()}</details>
  ${role !== 'des' ? `<details class="card fold" ${UI.openRev ? 'open' : ''}><summary>✍️ 내가 지정 동료(${TARGET ? esc(TARGET.name) : '—'})에게 줄 검토 글 ${(REVS.given || []).some(r => TARGET && r.author === TARGET.student) ? '<span class="badge ok">올림</span>' : '<span class="badge wip">아직</span>'}</summary>${reviewBox()}</details>` : ''}
  ${role !== 'me' && W.notes.length ? `<details class="card fold"><summary>📝 내 차례에 들은 피드백 기록 (${W.notes.length})</summary>${notesBox()}</details>` : ''}`;
}
function myRole() { const pr = presenter(); if (!pr) return 'gen'; if (pr.student === ME.id) return 'me'; if (TARGET && pr.student === TARGET.student) return 'des'; return 'gen' }
function rolePanel(role, pr) {
 const g = pr.student === ME.id ? { summary: W.summary, ai: W.ai } : GSUM.find(x => x.student === pr.student) || {}, items = ((g.ai || {}).items || []);
 const sumBox = (t) => `<div class="card"><h3>${t}</h3>${len(g.summary) ? `<div class="sumbox big">${br(g.summary)}</div>${items.length ? `<div class="presA"><b>AI 피드백과 수용 여부</b>${items.map(x => `<div>· ${esc(x.t)} <span class="badge">${esc(av(x.v) || '미정')}</span>${len(x.why) ? ` <span class="hint">${esc(x.why)}</span>` : ''}</div>`).join('')}</div>` : ''}` : `<p class="hint">${esc(pr.name)}이(가) 아직 요약문을 올리지 않았습니다. <button class="btn s" onclick="loadGSum(1)">↻ 새로 불러오기</button></p>`}</div>`;
 const memo = () => `<div class="card talk"><h3>💭 추가로 생각난 말 · 하고 싶은 말</h3><p class="hint">듣다가 떠오른 질문이나 의견을 적어 두고 말할 때 참고하세요. 나만 보고 교수자도 볼 수 있습니다.</p>
  <textarea class="t" rows="4" placeholder="예: 2단락 통계의 출처가 궁금하다. 반론으로 비용 문제 말고 형평성 문제도 있지 않을까?" oninput="talkSet('${pr.student}',this.value)">${esc((W.talk || {})[pr.student] || '')}</textarea></div>`;
 const draftBox = () => `<div class="card"><h3>📄 ${esc(pr.name)}의 원문</h3>${(UI.pdraft || {})[pr.student] === undefined ? (loadPDraft(pr), '<p class="hint">불러오는 중…</p>') : (UI.pdraft[pr.student] ? `<div class="dbody pdraft">${br(UI.pdraft[pr.student])}</div>` : '<p class="hint">홈페이지에 올라온 원문이 없습니다. LMS에서 확인하세요.</p>')}</div>`;
 if (role === 'me') {
  const recv = (REVS.recv || []).find(r => MYREV && r.reviewer === MYREV.student) || (REVS.recv || [])[0];
  return `<div class="roleintro r-me">🎤 <b>발표자 화면</b> · 내 요약문을 읽고 AI 피드백과 수용 여부를 소개하세요(3분). 이어서 지정 토론자와 조원의 말을 들으며 아래에 기록합니다.</div>`
   + sumBox('📖 내 발표문 (요약문)')
   + `<div class="card"><h3>📥 지정 토론자${MYREV ? `(${esc(MYREV.name)})` : ''}가 써 준 글</h3>${recv ? `<div class="revshow">${revHTML(recv)}</div>` : '<p class="hint">아직 올라오지 않았습니다.</p>'}</div>`
   + `<div class="card"><h3>📝 들은 피드백 기록</h3>${notesBox()}</div>`;
 }
 if (role === 'des') return `<div class="roleintro r-des">📝 <b>지정 토론자 화면</b> · 발표를 들은 뒤 내가 준비한 검토 글을 바탕으로 2분 동안 피드백하세요.</div>`
  + `<div class="card"><h3>✍️ 내가 쓴 검토 글</h3>${reviewBox(true)}</div>` + memo() + draftBox() + sumBox('📖 ' + esc(pr.name) + '의 요약문');
 return `<div class="roleintro r-gen">💬 <b>토론자 화면</b> · 요약문과 원문을 보며 듣고, 지정 토론자 다음 2분 동안 떠오른 생각을 말해 주세요.</div>`
  + sumBox('📖 ' + esc(pr.name) + '의 요약문') + memo() + draftBox();
}
async function loadPDraft(pr) { UI.pdraft = UI.pdraft || {}; if (UI.pdraft[pr.student] !== undefined) return; UI.pdraft[pr.student] = null; const L = await API.draftsFor(pr.student, pr.name); UI.pdraft[pr.student] = L && L.length ? await API.draftBody(L[0].id) : ''; if (UI.step === 4) render() }
function talkSet(id, v) { W.talk = W.talk || {}; W.talk[id] = v; save('talk') }
function reviewBox(short) {
 const myRev = REVS.given.find(r => TARGET && r.author === TARGET.student);
 return `  ${TARGET ? `<p class="hint"><b>${esc(TARGET.name)}</b>의 원문 전체를 읽고 내용 · 구성 · 표현 면에서 검토한 글을 올립니다. 수업 전에 미리 올려도 됩니다. 발표 순서가 오면 이 글을 바탕으로 말해 주세요.</p>
   ${TDRAFT && TDRAFT.length ? `<details class="draftv" ontoggle="if(this.open)loadTD(this)"><summary>📄 ${esc(TARGET.name)}의 원문 열기 (${esc(fmt(TDRAFT[0].created_at))})</summary><div class="dbody">불러오는 중…</div></details>` : '<p class="hint">홈페이지에 올라온 원문이 없습니다. LMS에서 원문을 확인하세요.</p>'}
   <details class="chkd"><summary>✓ 보고서 초고 검토 항목 보기</summary>${checkTable()}</details>
   ${SAVEHINT('검토 글은')}
   ${myRev ? `<div class="revshow">${revHTML(myRev)}</div><div class="row"><button class="btn" onclick="revEdit()">✏️ 고쳐서 다시 올리기</button><button class="btn" onclick="revDel()">🗑 올린 검토 글 취소</button></div>`
    : `${['content', 'structure', 'expression'].map(k => `<label class="f">${{ content: '내용', structure: '구성', expression: '표현' }[k]} 면</label><textarea class="t" id="rv_${k}" rows="4" placeholder="${{ content: '주장과 근거가 충분한가, 빠진 논증은 없는가', structure: '흐름과 단락 배열이 자연스러운가', expression: '모호하거나 주관적인 표현, 문장 호응' }[k]}">${esc((UI.revDraft || {})[k] || '')}</textarea>`).join('')}
     <div class="row" style="margin-top:8px"><button class="btn p" onclick="revUp()">⬆ 검토 글 올리기</button><label class="btn">📂 파일로 올리기<input type="file" hidden onchange="revFile(this.files[0]);this.value=''\"></label></div><p class="hint" style="margin:4px 0 0">📁 파일로 올릴 때 이름: <code>${esc(fnames()[2][1])}</code></p>`}` : '<p class="hint">지정 동료가 정해지면 여기에 나타납니다.</p>'}</div>`.replace(/<\/div>\s*$/, '');
}
function notesBox() {
 return `  <p class="hint">동료가 말하는 동안 들은 것을 짧게 적으세요. 누가 말했는지 고르고 ‘기록 추가’를 누릅니다. 집에서 이 기록마다 수용 여부를 정합니다.</p>
  ${W.notes.map((n, j) => `<div class="note"><span class="who">${esc(n.whoName || '조원')}</span><span class="nt">${br(n.text)}</span><button class="btn s" onclick="noteDel(${j})">삭제</button></div>`).join('')}
  <div class="noteform"><label class="f">누가 말했나요?</label><select class="t" id="noteWho">${GROUP.filter(g => g.student !== ME.id).map(g => `<option value="${g.student || ''}|${esc(g.name)}">${esc(g.name)}${MYREV && g.student === MYREV.student ? ' (지정 동료)' : ''}</option>`).join('')}<option value="|조원">기타</option></select>
  <label class="f">들은 내용</label><textarea class="t" id="noteIn" rows="4" placeholder="예: 반론에 대한 반박이 약하다. 통계 자료를 더하면 좋겠다."></textarea>
  <button class="btn p noteadd" onclick="noteAdd()">＋ 기록 추가</button></div></div>`.replace(/<\/div>\s*$/, '');
}
function revHTML(r) { return [['content', '내용'], ['structure', '구성'], ['expression', '표현'], ['body', '검토 글']].filter(([k]) => len(r[k])).map(([k, l]) => `<div class="rvk"><b>${l}</b><div>${br(r[k])}</div></div>`).join('') || '<span class="hint">(비어 있음)</span>' }
async function loadTD(el) { const d = TDRAFT[0]; el.querySelector('.dbody').innerHTML = br(await API.draftBody(d.id)) }
async function revUp() { const c = {}; ['content', 'structure', 'expression'].forEach(k => c[k] = ($('#rv_' + k).value || '').trim()); if (!c.content && !c.structure && !c.expression) return toast('검토 글이 비어 있습니다.'); c.body = ''; try { await API.saveReview(TARGET.student, c); clr('rv_content', 'rv_structure', 'rv_expression'); UI.revDraft = null; REVS = await API.reviews(); render(); toast('검토 글을 올렸습니다.') } catch (e) { toast('올리지 못했습니다: ' + e.message) } }
async function revFile(f) { if (!f) return; try { const t = (await readAnyFile(f)).trim(); if (!t) return toast('내용이 비어 있습니다.'); await API.saveReview(TARGET.student, { content: '', structure: '', expression: '', body: t }); REVS = await API.reviews(); render(); toast('파일에서 검토 글을 올렸습니다.') } catch (e) { toast(e.message) } }
async function revDel() { if (!await ask('올린 검토 글을 취소할까요? 취소한 뒤 다시 올릴 수 있습니다.')) return; await API.delReview(TARGET.student); REVS = await API.reviews(); render(); toast('검토 글을 취소했습니다.') }
async function revEdit() { const r = REVS.given.find(x => x.author === TARGET.student); UI.revDraft = { content: r.content || r.body || '', structure: r.structure || '', expression: r.expression || '' }; await API.delReview(TARGET.student); REVS = await API.reviews(); render() }
function noteAdd() { const v = ($('#noteIn').value || '').trim(); if (!v) return toast('기록이 비어 있습니다.'); const [who, whoName] = ($('#noteWho').value || '|조원').split('|'); clr('noteIn'); W.notes.push({ id: uid(), who: who || null, whoName, text: v, at: new Date().toISOString() }); save('notes'); render() }
async function noteDel(j) { if (!await ask('이 기록을 지울까요?')) return; W.notes.splice(j, 1); save('notes'); render() }
// 조 모임 타이머: 끝나는 시각 기준
const tFmt = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
function tPaint() { const a = $('#mtime'); if (!a) return; const end = TIMER.seg >= SEGS.length; $('#mseg').textContent = end ? '이 발표자 끝' : SEGS[TIMER.seg][0]; a.textContent = end ? '끝' : tFmt(TIMER.left); a.className = 'mtime' + (TIMER.left <= 20 && !end ? ' low' : ''); $('#mtbtn').textContent = end ? '↺ 다시' : TIMER.run ? '⏸ 멈춤' : '▶ 시작' }
function tNext(auto) { TIMER.seg++; if (TIMER.seg >= SEGS.length) { clearInterval(TIMER.h); TIMER.run = false; TIMER.left = 0; try { navigator.vibrate && navigator.vibrate([300, 150, 300]) } catch (e) { } toast('⏰ 7분이 끝났습니다. 다음 발표자로 넘어가세요.') } else { TIMER.left = SEGS[TIMER.seg][1]; if (TIMER.run) TIMER.end = (auto ? TIMER.end : Date.now()) + TIMER.left * 1000; if (auto) { try { navigator.vibrate && navigator.vibrate(250) } catch (e) { } toast('⏰ 다음: ' + SEGS[TIMER.seg][0]) } } tPaint() }
function tTick() { if (!TIMER.run) return; let l = Math.ceil((TIMER.end - Date.now()) / 1000), g = 0; while (l <= 0 && TIMER.run && g++ < 5) { tNext(true); if (!TIMER.run) return; l = Math.ceil((TIMER.end - Date.now()) / 1000) } TIMER.left = Math.max(0, l); tPaint() }
function tToggle() { if (TIMER.run) { tTick(); clearInterval(TIMER.h); TIMER.run = false } else { if (TIMER.seg >= SEGS.length) { TIMER.seg = 0; TIMER.left = SEGS[0][1] } TIMER.run = true; TIMER.end = Date.now() + TIMER.left * 1000; clearInterval(TIMER.h); TIMER.h = setInterval(tTick, 250) } tPaint() }
function tSkip() { if (TIMER.seg < SEGS.length) tNext(false) }
function tReset() { clearInterval(TIMER.h); TIMER.run = false; TIMER.seg = 0; TIMER.left = SEGS[0][1]; tPaint() }
document.addEventListener('visibilitychange', () => { if (!document.hidden) tTick() });

/* ---------- 5. 받은 피드백 정리 ---------- */
function peerItems() {
 const out = []; const w = W || blankWork();
 (REVS.recv || []).forEach(r => out.push({ key: 'rev:' + r.reviewer, kind: 'review', giver: r.reviewer, who: nameOf(r.reviewer), label: '지정 동료 검토 글', html: revHTML(r) }));
 w.notes.forEach(n => out.push({ key: 'note:' + n.id, kind: 'talk', giver: n.who, who: n.whoName || '조원', label: '조 모임에서 들은 말', html: br(n.text) }));
 return out;
}
function v5() {
 const L = peerItems(), givers = [...new Map(L.filter(x => x.giver).map(x => [x.giver + ':' + x.kind, x])).values()];
 return hero(5, '집에서 합니다. 받은 피드백마다 <b>수용 여부</b>를 정하고, 피드백을 준 동료가 <b>얼마나 도움이 됐는지</b> 평가합니다. 평가는 교수자만 봅니다.', '모든 의견을 따를 필요는 없습니다. 고마움과 판단은 함께 갈 수 있습니다.')
  + `<div class="card"><h3>① 수용 여부</h3>${L.length ? L.map(x => { const d = W.peer[x.key] || {}; return `<div class="dec"><div class="dq"><span class="badge">${x.label}</span> <b>${esc(x.who)}</b><div style="margin-top:4px">${x.html}</div></div>
   <div class="vbtns">${VERD.map(v => `<button class="btn s ${d.v === v ? 'p' : ''}" onclick="peerVerd('${x.key}','${v}')">${v}</button>`).join('')}${d.v ? `<button class="btn s" onclick="peerVerd('${x.key}','')">선택 취소</button>` : ''}</div>
   <textarea class="t" rows="2" placeholder="왜 그렇게 판단했나요? 어떻게 반영할 건가요?" oninput="peerWhy('${x.key}',this.value)">${esc(d.why || '')}</textarea></div>` }).join('<hr>') : '<p class="hint">받은 검토 글이나 조 모임 기록이 아직 없습니다. 4단계에서 기록하세요.</p>'}</div>
  <div class="card"><h3>② 동료 피드백 도움 정도 평가 <span class="hint">🔒 교수자만 봅니다</span></h3>${givers.length ? givers.map(x => { const r = RATES.find(t => t.giver === x.giver && t.kind === x.kind); return `<div class="ratebox"><div><b>${esc(x.who)}</b> · ${x.kind === 'review' ? '지정 동료 검토 글' : '조 모임에서 말로 준 의견'}</div>
   <div class="vbtns">${HELP.map(([s, l]) => `<button class="btn s ${r && r.score === s ? 'p' : ''}" onclick="rateSet('${x.giver}','${x.kind}',${s})">${s} ${l}</button>`).join('')}${r ? `<button class="btn s" onclick="rateDel('${x.giver}','${x.kind}')">평가 취소</button>` : ''}</div>
   ${r ? `<input class="t" placeholder="이유 한 줄 (선택)" value="${esc(r.note || '')}" oninput="rateNote('${x.giver}','${x.kind}',this.value)">` : ''}</div>` }).join('') : '<p class="hint">평가할 피드백이 없습니다. (조 모임 기록에서 ‘기타’로 고른 의견은 평가 대상에서 빠집니다.)</p>'}</div>`;
}
function peerVerd(k, v) { W.peer[k] = Object.assign(W.peer[k] || {}, { v }); save('peer'); render() }
function peerWhy(k, v) { W.peer[k] = Object.assign(W.peer[k] || {}, { why: v }); save('peer') }
async function rateSet(g, k, s) { const r = RATES.find(t => t.giver === g && t.kind === k); try { await API.rate(g, k, s, r && r.note); RATES = await API.myRatings(); render() } catch (e) { toast('저장하지 못했습니다: ' + e.message) } }
function rateNote(g, k, v) { const r = RATES.find(t => t.giver === g && t.kind === k); if (!r) return; r.note = v; later('rn' + g + k, () => API.rate(g, k, r.score, v).catch(e => toast('저장 실패: ' + e.message)), 700) }
async function rateDel(g, k) { await API.unrate(g, k); RATES = await API.myRatings(); render(); toast('평가를 취소했습니다.') }

/* ---------- 6. 수정 계획 ---------- */
function v6() {
 const p = W.plan;
 return hero(6, '받아들이기로 한 AI·동료 피드백을 바탕으로 <b>내 글을 어떻게 고칠지</b> 계획을 세우고 제출합니다.', '설계도가 분명하면 고쳐 쓰기가 빨라집니다.')
  + (p.done ? rocket() : '') + circuit() + `<div class="card"><h3>📋 피드백 정리표</h3><p class="hint">생성형 AI와 동료에게 받은 피드백, 그리고 내가 정한 반영 여부를 한눈에 봅니다. 고치려면 ③·⑤단계로 가세요.</p>${fbTable()}</div>
  <div class="card"><h3>수정 계획 ${p.done ? `<span class="badge ok">제출 완료</span>` : '<span class="badge wip">아직 제출 안 함</span>'}</h3>
  ${p.done ? `<div class="substat ${UI.planSave === 'fail' ? 'bad' : UI.planSave === 'saving' ? 'wait' : 'good'}">${UI.planSave === 'fail' ? '⚠ <b>제출이 아직 서버에 저장되지 않았습니다.</b> 인터넷 연결을 확인하세요. 자동으로 다시 시도합니다.' : UI.planSave === 'saving' ? '⏳ 저장하는 중입니다… 창을 닫지 마세요.' : `✅ <b>제출이 완료되었습니다.</b> ${esc(fmt(p.at))}에 제출했고 교수자 화면에 반영되었습니다.`}</div>` : ''}${SAVEHINT('수정 계획은')}
  <label class="f">1. 무엇을 고칠까? (가장 중요한 것부터)</label><textarea class="t" rows="3" oninput="W.plan.what=this.value;save('plan')">${esc(p.what)}</textarea>
  <label class="f">2. 어떻게 고칠까? (어느 부분을, 어떤 방향으로)</label><textarea class="t" rows="4" oninput="W.plan.how=this.value;save('plan')">${esc(p.how)}</textarea>
  <label class="f">3. 받아들이지 않기로 한 의견과 그 이유</label><textarea class="t" rows="3" oninput="W.plan.when=this.value;save('plan')">${esc(p.when)}</textarea>
  <div class="row" style="margin-top:10px"><button class="btn p" onclick="planSubmit()">${p.done ? '고쳐서 다시 제출' : '수정 계획 제출'}</button>${p.done ? '<button class="btn" onclick="planCancel()">제출 취소</button>' : ''}<span class="hint">빈칸이 있어도 제출됩니다.</span></div></div>
  <div class="card toteach"><h3>💬 교수자에게 한 마디 <span class="hint">(선택 · 교수자만 봅니다 · 다른 학생에게 보이지 않습니다)</span></h3>
  <p class="hint">수업 중에 <b>문제가 생겼다면</b> 알려 주세요. 예: 로그인·비밀번호가 안 됨, 요약문이나 검토 글이 안 올라감, 화면이 멈추거나 저장이 안 됨, 조원이 결석해 피드백을 못 받음, 시간이 모자람, AI가 이상하게 답함. <b>무엇이 · 언제 · 어떻게</b> 됐는지 쓰면 도와드리기 쉽습니다.</p>
  <textarea class="t" id="noteT" rows="4" placeholder="예: 조 모임 때 지정 동료가 결석해서 검토 글을 못 받았어요.">${esc(W.note || '')}</textarea>
  <div class="row" style="margin-top:8px"><button class="btn p" onclick="noteSend()">${W.note_at ? '고쳐서 다시 보내기' : '교수자에게 보내기'}</button>${W.note_at ? `<button class="btn" onclick="noteSend(true)">🗑 삭제</button>` : ''}</div>
  ${UI.noteSave === 'fail' ? `<div class="substat bad" style="margin-top:8px">⚠ <b>아직 교수자에게 전달되지 않았습니다.</b> 인터넷 연결을 확인하세요. 자동으로 다시 시도합니다. <button class="btn s" onclick="flush().then(()=>{UI.noteSave=FAIL?'fail':'ok';render()})">지금 다시 보내기</button></div>` : UI.noteSave === 'saving' ? '<div class="substat wait" style="margin-top:8px">⏳ 보내는 중입니다… 창을 닫지 마세요.</div>' : W.note_at ? `<div class="substat good" style="margin-top:8px">✅ <b>교수자에게 보냈습니다.</b> ${esc(fmt(W.note_at))} · 교수자 화면에 보입니다. 삭제하면 교수자에게 보이지 않습니다.</div>` : ''}</div>
  <div class="card nextc"><h3>📅 다음 수업 안내</h3>
  <p><b>다음 시간에는 수업 중에 직접 글을 고쳐 씁니다.</b> 오늘 세운 수정 계획을 바탕으로 보고서를 고치고, 형식까지 점검합니다.</p>
  <div class="nextgrid">
   <div><b>✏️ 수정 계획대로 고쳐 쓰기</b><span>받아들이기로 한 AI·동료 피드백을 실제 글에 반영합니다.</span></div>
   <div><b>📐 보고서에서 자주 틀리는 형식</b><span>제목·목차·장절 번호, 표·그림 제목, 문단 나누기 등 자주 틀리는 형식을 공부합니다.</span></div>
   <div><b>📚 인용과 참고문헌 점검</b><span>인용 스타일별로 <b>주석</b>과 <b>참고문헌</b>을 제대로 썼는지 검토합니다.</span></div></div>
  <p class="hint" style="margin:8px 0 0"><b>준비물:</b> 수정 계획(이 화면) · 보고서 초고 파일 · 인용한 자료의 출처 정보(저자, 제목, 연도, 출판사·학술지, 쪽수, 주소)</p></div>`;
}
async function planSubmit() {
 const p = W.plan, st = v => len(v) ? '작성함' : '비어 있음';
 if (!await ask(`수정 계획을 이대로 제출할까요?\n\n1. 무엇을 고칠까: ${st(p.what)}\n2. 어떻게 고칠까: ${st(p.how)}\n3. 받아들이지 않은 의견과 이유: ${st(p.when)}\n\n제출한 뒤에도 고쳐서 다시 제출하거나 취소할 수 있습니다.`, "제출", "취소")) return;
 W.plan.done = true; W.plan.at = new Date().toISOString(); W.status = '제출 완료'; UI.planSave = 'saving'; save('plan', 'status'); render();
 await flush(); UI.planSave = FAIL ? 'fail' : 'ok'; render();
 toast(FAIL ? '⚠ 제출이 아직 저장되지 않았습니다. 인터넷 연결을 확인하세요.' : '✅ 수정 계획을 제출했습니다.'); scrollTo({ top: 0, behavior: 'smooth' });
}
async function planCancel() { if (!await ask('제출을 취소할까요? 쓴 내용은 그대로 남습니다.')) return; W.plan.done = false; W.status = '진행 중'; save('plan', 'status'); render() }
const VIEWS = [v0, v1, v2, v3, v4, v5, v6, vPrep];

/* ================= 수업 타이머 (교수자가 누르면 학생 화면에 보임) ================= */
async function loadTimer() { const code = ME.role === 'teacher' ? UI.tclass : ME.class_code; if (!code) return; PLAN = await API.timer(code); ctPaint() }
function ctRemain(t) { if (!t || !t.timer_label) return null; if (t.timer_end) return Math.max(0, Math.round((new Date(t.timer_end) - Date.now()) / 1000)); return t.timer_left || 0 }
const mmss = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
function ctPaint() {
 const r = ctRemain(PLAN);
 if (ME && ME.role !== 'teacher') { let p = $('#ctpill'); if (r === null) { if (p) p.remove(); return } if (!p) { p = document.createElement('div'); p.id = 'ctpill'; document.body.appendChild(p) } p.innerHTML = `<small>⏱ ${esc(PLAN.timer_label)}</small><b>${r > 0 ? mmss(r) : '시간 종료'}</b>${PLAN.timer_end ? '' : '<small>일시정지</small>'}`; p.className = r <= 60 ? 'low' : ''; if (r === 0 && !p._rang) { p._rang = 1; toast('⏰ ' + PLAN.timer_label + ' 시간이 끝났습니다.') } if (r > 0) p._rang = 0; return }
 const b = $('#cbt'); if (!b) return; b.textContent = r === null ? '--:--' : r > 0 ? mmss(r) : '시간 종료'; $('#cbl').textContent = PLAN && PLAN.timer_label || '타이머 꺼짐'; $('#cbs').textContent = PLAN && PLAN.timer_label ? (PLAN.timer_end ? '진행 중' : '일시정지') : '';
}
async function ctStart(k) { const [l, m] = k < 0 ? [($('#ctl').value || '활동').trim(), +$('#ctm').value || 5] : PLAN60[k]; await ctSave({ timer_label: l, timer_total: m * 60, timer_left: m * 60, timer_end: new Date(Date.now() + m * 60000).toISOString() }) }
async function ctCtl(a) {
 const t = PLAN; if (!t || !t.timer_label) return; const r = ctRemain(t);
 if (a === 'pause') await ctSave({ timer_end: null, timer_left: r });
 if (a === 'go') await ctSave({ timer_end: new Date(Date.now() + r * 1000).toISOString() });
 if (a === '+' || a === '-') { const n = Math.max(0, r + (a === '+' ? 60 : -60)); await ctSave(t.timer_end ? { timer_end: new Date(Date.now() + n * 1000).toISOString() } : { timer_left: n }) }
 if (a === 'off') await ctSave({ timer_label: null, timer_end: null, timer_left: null, timer_total: null });
}
async function ctSave(cols) { try { await API.setTimer(UI.tclass, cols); PLAN = await API.timer(UI.tclass); renderTeacher() } catch (e) { toast('타이머 저장 실패: ' + e.message + ' (설정 SQL을 실행했는지 확인하세요)') } }

/* ================= 교수자 ================= */
async function loadTeacher() { try { TD = await API.teacherAll(UI.tclass); TD.missing = false } catch (e) { TD = { profiles: [], roster: [], work: [], reviews: [], ratings: [], missing: e.message } } await loadTimer() }
async function tgo(p, fromHist) { if (!fromHist && (p !== UI.tpage || UI.view)) try { history.pushState({ tp: p }, '', '#' + p) } catch (e) { } UI.tpage = p; UI.view = null; await loadTeacher(); if (p === 'drafts') UI.dlist = await API.listDrafts(UI.tclass); render() }
async function tclass(c) { UI.tclass = c; UI.view = null; await loadTeacher(); if (UI.tpage === 'drafts') UI.dlist = await API.listDrafts(c); render() }
function renderTeacher() {
 $('#flow').innerHTML = `<div class="sflow"><span class="sgrp">교수자</span>${[['dash', '★', '학생 현황'], ['groups', '🧩', '조 한눈에'], ['roster', '👥', '조 편성'], ['drafts', '📄', '원문 올리기'], ['classes', '🔑', '분반·코드'], ['timer', '⏱', '수업 타이머']].map(([k, i, t]) => `<button class="sstep ${UI.tpage === k ? 'on' : ''}" onclick="tgo('${k}')"><i>${i}</i><span><b>${t}</b></span></button>`).join('')}
 <span class="sgrp">분반</span>${CLASSES.map(c => `<button class="sstep ${UI.tclass === c.code ? 'on' : ''}" onclick="tclass('${esc(c.code)}')"><span><b>${esc(c.name || c.code)}</b></span></button>`).join('')}</div>`;
 $('#main').innerHTML = UI.tpage === 'timer' ? timerPage() : UI.tpage === 'groups' ? groupsPage() : UI.tpage === 'roster' ? rosterPage() : UI.tpage === 'drafts' ? draftsPage() : UI.tpage === 'classes' ? classesPage() : UI.view ? studentPage(UI.view) : dashPage();
 ctPaint();
}
function stRow(p) {
 const w = TD.work.find(x => x.owner === p.id) || blankWork(), ro = TD.roster.find(r => r.student === p.id);
 const gv = TD.reviews.filter(r => r.reviewer === p.id), rc = TD.reviews.filter(r => r.author === p.id), rt = TD.ratings.filter(r => r.rater === p.id), got = TD.ratings.filter(r => r.giver === p.id);
 const ai = (w.ai || {}).items || [], peerN = Object.values(w.peer || {}).filter(x => x.v).length;
 return { p, w, ro, gv, rc, rt, got, ai, peerN };
}
function dashPage() {
 if (TD.missing) return `<section class="hero"><div class="htext"><span class="hstep">교수자</span><h2>학생 현황</h2></div></section><div class="notice w">간결판 기록 표를 읽지 못했습니다. Supabase SQL Editor에서 <b>추가_SQL_간결판.sql</b>을 실행하세요.<br><span class="hint">${esc(TD.missing)}</span></div>`;
 const rows = TD.profiles.map(stRow).sort((a, b) => ((a.ro || {}).grp || 99) - ((b.ro || {}).grp || 99) || ((a.ro || {}).ord || 0) - ((b.ro || {}).ord || 0));
 const ok = v => v ? '<span class="ok">✓</span>' : '<span class="no">·</span>';
 const cnt = f => rows.filter(f).length;
 return `<section class="hero"><div class="htext"><span class="hstep">교수자</span><h2>학생 현황</h2><p class="lead">이름을 누르면 그 학생의 요약문, AI 판단, 검토 글, 조 모임 기록, 수용 여부, 도움 평가, 수정 계획을 모두 볼 수 있습니다.</p></div></section>
${rows.some(r => len(r.w.note)) ? `<div class="card tnotes"><h3>💬 학생이 교수자에게 남긴 말 · ${rows.filter(r => len(r.w.note)).length}명</h3>${rows.filter(r => len(r.w.note)).sort((a, b) => String(b.w.note_at || '').localeCompare(String(a.w.note_at || ''))).map(r => `<div class="tnote"><div class="row" style="justify-content:space-between"><a href="#" onclick="openView('${r.p.id}');return false"><b>${esc(r.p.name)}</b></a><span class="hint">${esc(fmt(r.w.note_at))}</span></div><div>${br(r.w.note)}</div></div>`).join('')}</div>` : ''}
 <div class="stats"><div class="stat"><b>${cnt(r => len(r.w.summary))}/${rows.length}</b>요약문 올림</div><div class="stat"><b>${cnt(r => r.ai.length)}</b>AI 지적 정리</div><div class="stat"><b>${cnt(r => r.gv.length)}</b>검토 글 올림</div><div class="stat"><b>${cnt(r => (r.w.notes || []).length)}</b>조 모임 기록</div><div class="stat"><b>${cnt(r => r.w.plan && r.w.plan.done)}</b>수정 계획 제출</div></div>
 <div class="card" style="overflow:auto"><table class="tb dash"><tr><th>조</th><th>이름</th><th>요약문</th><th>AI 지적·판단</th><th>검토 글 줌</th><th>검토 글 받음</th><th>조 모임 기록</th><th>수용 판단</th><th>도움 평가 함</th><th>받은 도움도</th><th>수정 계획</th></tr>
 ${rows.map(r => `<tr class="${r.ro && r.ro.absent ? 'abs' : ''}"><td>${r.ro ? r.ro.grp + '-' + r.ro.ord : '-'}</td><td><a href="#" onclick="openView('${r.p.id}');return false">${esc(r.p.name)}</a>${idTag(r.p.dept || r.p.sid4 ? r.p : r.ro)}${r.ro ? ` <button class="mini ${r.ro.absent ? 'on' : ''}" onclick="absToggle(${r.ro.grp},${r.ro.ord},${!r.ro.absent})">${r.ro.absent ? '결석' : '출석'}</button>` : ''}</td>
  <td>${ok(len(r.w.summary))}</td><td>${r.ai.length ? `${r.ai.filter(x => x.v).length}/${r.ai.length}` : ok(0)}</td><td>${ok(r.gv.length)}</td><td>${ok(r.rc.length)}</td><td>${(r.w.notes || []).length || ok(0)}</td><td>${r.peerN || ok(0)}</td><td>${r.rt.length || ok(0)}</td>
  <td>${r.got.length ? (r.got.reduce((a, x) => a + x.score, 0) / r.got.length).toFixed(1) + ` (${r.got.length})` : '-'}</td><td>${ok(r.w.plan && r.w.plan.done)}</td></tr>`).join('')}</table>
 ${rows.length ? '' : '<p class="hint">이 분반에 가입한 학생이 없습니다.</p>'}<p class="hint">‘출석/결석’을 누르면 바로 바뀝니다. 결석한 학생은 조 순서와 지정 동료에서 빠지고, 화살표가 다음 사람으로 넘어갑니다. 조 편성은 ‘👥 조 편성’에서 바꿉니다.</p></div>`;
}
function studentPage(id) {
 const r = stRow(TD.profiles.find(p => p.id === id)), w = Object.assign(blankWork(), r.w), nm = x => { const p = TD.profiles.find(q => q.id === x); return p ? p.name : '동료' };
 const items = []; r.rc.forEach(v => items.push({ key: 'rev:' + v.reviewer, who: nm(v.reviewer), label: '지정 동료 검토 글', html: revHTML(v) })); (w.notes || []).forEach(n => items.push({ key: 'note:' + n.id, who: n.whoName, label: '조 모임에서 들은 말', html: br(n.text) }));
 const tb = (L, who) => L.length ? `<table class="tb"><tr><th>${who}</th><th>종류</th><th>점수</th><th>이유</th></tr>${L.map(x => `<tr><td>${esc(nm(who === '평가한 학생' ? x.rater : x.giver))}</td><td>${x.kind === 'review' ? '검토 글' : '조 모임 말'}</td><td><b>${x.score}</b> ${(HELP.find(h => h[0] === x.score) || [, ''])[1]}</td><td>${esc(x.note || '')}</td></tr>`).join('')}</table>` : '<p class="hint">없음</p>';
 return `<div class="row" style="margin-bottom:8px"><button class="btn s" onclick="history.length>1?history.back():(UI.view=null,render())">← 뒤로</button></div>
 <section class="hero"><div class="htext"><span class="hstep">교수자 · ${r.ro ? r.ro.grp + '조 ' + r.ro.ord + '번' : '조 미편성'}</span><h2>${esc(r.p.name)} ${idTag(r.p.dept || r.p.sid4 ? r.p : r.ro)}</h2><p class="lead">${esc(w.status)} · 마지막 저장 ${esc(fmt(w.updated_at))}</p></div></section>
${len(w.note) ? `<div class="notice a">💬 <b>교수자에게 한 마디</b> <span class="hint">${esc(fmt(w.note_at))}</span><br>${br(w.note)}</div>` : ''}
 <div class="row" style="justify-content:flex-end;margin:-4px 0 10px"><button class="btn s" onclick="resetPw('${r.p.id}','${esc(r.p.name)}')">🔑 이 학생 비밀번호 초기화</button></div><div id="pwbox"></div>
 <div class="card"><h3>① 요약문</h3>${len(w.summary) ? `<div class="sumbox">${br(w.summary)}</div><p class="hint">${w.summary.length.toLocaleString()}자 · ${esc(fmt(w.summary_at))}</p>` : '<p class="hint">(비어 있음)</p>'}</div>
 <div class="card"><h3>② AI 지적과 ③ 수용 여부</h3>${(w.ai.items || []).length ? `<table class="tb"><tr><th>AI 지적 (학생이 정리)</th><th>판단</th><th>이유</th></tr>${w.ai.items.map(x => `<tr><td>${br(x.t)}</td><td><b>${esc(av(x.v) || '미정')}</b></td><td>${br(x.why)}</td></tr>`).join('')}</table>` : '<p class="hint">(비어 있음)</p>'}${len(w.ai.text) ? `<p><b>AI 답 전체 메모</b><br>${br(w.ai.text)}</p>` : ''}${(() => { const R = Object.assign({}, w.ai.raws || {}); if (len(w.ai.raw) && !R.chatgpt) R.chatgpt = { t: w.ai.raw, at: w.ai.raw_at }; return AIKEYS.filter(k => R[k] && len(R[k].t)).map(k => `<details class="chkd"><summary>${AIICON[k]} 학생이 붙여 넣은 ${AINAME[k]} 답변 원문 (${R[k].t.length.toLocaleString()}자${R[k].at ? ' · ' + esc(fmt(R[k].at)) : ''})</summary><div class="revshow">${br(R[k].t)}</div></details>`).join('') })()}</div>
 <div class="card"><h3>④ 이 학생이 쓴 검토 글</h3>${r.gv.length ? r.gv.map(v => `<p class="hint">→ ${esc(nm(v.author))} · ${esc(fmt(v.updated_at))}</p><div class="revshow">${revHTML(v)}</div>`).join('') : '<p class="hint">(없음)</p>'}</div>
 <div class="card"><h3>⑤ 받은 피드백과 수용 여부</h3>${items.length ? items.map(x => { const d = (w.peer || {})[x.key] || {}; return `<div class="dec"><div class="dq"><span class="badge">${x.label}</span> <b>${esc(x.who)}</b><div>${x.html}</div></div><p><b>판단:</b> ${esc(d.v || '미정')} ${len(d.why) ? '· ' + br(d.why) : ''}</p></div>` }).join('<hr>') : '<p class="hint">(없음)</p>'}</div>
 ${Object.values(w.talk || {}).some(v => len(v)) ? `<div class="card"><h3>💭 조 모임 토론 메모 (이 학생이 토론자로 적은 것)</h3>${Object.entries(w.talk).filter(([, v]) => len(v)).map(([k, v]) => `<div class="revshow"><b>${esc(nm(k))} 발표 때</b><br>${br(v)}</div>`).join('')}</div>` : ''}
 <div class="card"><h3>📋 피드백 정리표 (학생 화면과 같음)</h3>${fbTable(w, r.rc, nm)}</div>
 <div class="card"><h3>🔒 도움 정도 평가</h3><h4>이 학생의 피드백이 받은 평가</h4>${tb(r.got, '평가한 학생')}<h4>이 학생이 준 평가</h4>${tb(r.rt, '평가받은 동료')}</div>
 <div class="card"><h3>⑥ 수정 계획 ${w.plan.done ? `<span class="badge ok">제출 · ${esc(fmt(w.plan.at))}</span>` : '<span class="badge wip">미제출</span>'}</h3>
 <p><b>무엇을</b><br>${br(w.plan.what) || '<span class="hint">(비어 있음)</span>'}</p><p><b>어떻게</b><br>${br(w.plan.how) || '<span class="hint">(비어 있음)</span>'}</p><p><b>받아들이지 않은 의견과 이유</b><br>${br(w.plan.when) || '<span class="hint">(비어 있음)</span>'}</p></div>`;
}
function timerPage() {
 return `<section class="hero"><div class="htext"><span class="hstep">교수자</span><h2>⏱ 수업 타이머</h2><p class="lead">누르면 이 분반 학생 화면 오른쪽 아래에 남은 시간이 뜹니다 (20초 안에 반영). 60분 시간표에 맞춘 버튼입니다.</p></div></section>
 <div class="card ctbig"><div id="cbl" class="cbl"></div><div id="cbt" class="cbt">--:--</div><div id="cbs" class="hint"></div>
 <div class="row" style="justify-content:center;margin-top:10px"><button class="btn" onclick="ctCtl('pause')">⏸ 일시정지</button><button class="btn" onclick="ctCtl('go')">▶ 계속</button><button class="btn" onclick="ctCtl('-')">－1분</button><button class="btn" onclick="ctCtl('+')">＋1분</button><button class="btn" onclick="ctCtl('off')">끄기</button><button class="btn" onclick="document.querySelector('.ctbig').requestFullscreen&&document.querySelector('.ctbig').requestFullscreen()">⛶ 전체 화면</button></div></div>
 <div class="card"><h3>60분 시간표 버튼</h3><div class="ctgrid">${PLAN60.map(([l, m], k) => `<button class="btn" onclick="ctStart(${k})">${esc(l)} · ${m}분</button>`).join('')}</div>
 <div class="row" style="margin-top:10px"><input class="t" id="ctl" placeholder="직접: 활동 이름" style="max-width:220px"><input class="t" id="ctm" type="number" min="1" max="120" value="5" style="max-width:90px"><button class="btn" onclick="ctStart(-1)">직접 시작</button></div>
 <p class="hint">조 모임 35분은 5명 조 기준(1인 7분)입니다. 4명 조만 있으면 28분이면 됩니다.</p></div>`;
}

async function absToggle(g, o, v) { try { await API.setRoster(UI.tclass, g, o, { absent: v }); await loadTeacher(); render() } catch (e) { toast('바꾸지 못했습니다: ' + e.message) } }
async function resetPw(id, name) {
 if (!await ask(name + ' 학생의 비밀번호를 임시 비밀번호로 바꿀까요?')) return; const pw = 'hl' + String(Math.floor(100000 + Math.random() * 900000));
 try { await API.resetPw(id, pw); $('#pwbox').innerHTML = `<div class="notice i">임시 비밀번호: <b style="font-size:22px;letter-spacing:.05em">${pw}</b><br>학생에게 알려 주세요. 이 화면을 벗어나면 다시 볼 수 없습니다.${LIVE ? '' : '<br>(체험 모드라 실제로 바뀌지는 않습니다)'}</div>` } catch (e) { toast('초기화 실패: ' + e.message) }
}
/* 조 편성: 한 줄에 한 조, 화살표 순서대로 이름 */
function rosterPage() {
 const L = TD.roster.slice().sort((a, b) => a.grp - b.grp || a.ord - b.ord), G = {}; L.forEach(r => (G[r.grp] = G[r.grp] || []).push(r));
 const txt = Object.keys(G).map(k => G[k].map(r => r.name + (idTxt(r) ? `(${[r.dept, r.sid4].filter(Boolean).join(', ')})` : '')).join(', ')).join('\n');
 const linked = id => TD.profiles.find(p => p.id === id);
 return `<section class="hero"><div class="htext"><span class="hstep">교수자</span><h2>👥 조 편성</h2><p class="lead">한 줄에 한 조씩, 화살표 순서대로 이름을 씁니다. 각 학생은 같은 조에서 <b>바로 다음 사람</b>의 원문을 검토하고, 조의 마지막 사람은 첫 사람을 검토합니다.</p></div></section>
 <div class="card"><h3>${esc((CLASSES.find(c => c.code === UI.tclass) || {}).name || UI.tclass || '')} 조 편성</h3>
 <textarea class="t" id="rosterIn" rows="10" placeholder="김가나(기계자동차공학과, 20261234), 이다라(컴퓨터공학과, 20265678), 박마바(건축학과, 20260011), …\n한카타(전기전자공학과, 20262468), …">${esc(txt)}</textarea>
 <p class="hint">이름은 쉼표(,)로 구분하고, 이름 뒤 괄호에 <b>학과와 학번</b>을 씁니다. 예: 김가나(기계자동차공학과, 20261234). <b>학번은 끝 4자리만 저장</b>되고 화면에는 ‘…1234’처럼 보여 <b>동명이인</b>을 가릴 수 있습니다. 학생이 가입할 때 쓴 이름·학번 끝 4자리가 같으면 계정이 자동으로 연결됩니다. 저장하면 이 분반의 조 편성과 결석 표시가 새로 바뀝니다.</p>
 <div class="row"><button class="btn p" onclick="rosterSave()">💾 조 편성 저장</button></div></div>
 ${Object.keys(G).length ? `<div class="card"><h3>지금 조 편성</h3>${Object.keys(G).map(k => `<div class="rgrp"><b>${k}조</b> ${G[k].map(r => `<span class="rname ${r.absent ? 'abs' : ''} ${r.student && linked(r.student) ? '' : 'nolink'}" title="${r.student && linked(r.student) ? '가입함' : '아직 가입 안 함'}">${esc(r.name)}${idTag(r)}${r.absent ? ' (결석)' : ''}${r.student && linked(r.student) ? '' : ' ⚠'}</span>`).join('<span class="oarr">→</span>')}</div>`).join('')}
  <p class="hint">⚠ 표시는 아직 가입하지 않았거나 가입 이름이 다른 학생입니다. 이름을 고쳐 다시 저장하면 연결됩니다.</p>
  ${TD.profiles.filter(p => !TD.roster.some(r => r.student === p.id)).length ? `<p class="hint">가입했지만 조에 없는 학생: ${TD.profiles.filter(p => !TD.roster.some(r => r.student === p.id)).map(p => esc(p.name) + (idTxt(p) ? ` (${esc(idTxt(p))})` : '')).join(', ')}</p>` : ''}</div>` : ''}`;
}
async function rosterSave() {
 const groups = ($('#rosterIn').value || '').split('\n').map(l => l.split(/[,，、](?![^(（]*[)）])/).map(x => x.trim()).filter(Boolean)).filter(g => g.length);
 if (!await ask(`${groups.length}개 조, ${groups.flat().length}명으로 저장할까요?`)) return;
 try { await API.saveRoster(UI.tclass, groups, TD.profiles); clr('rosterIn'); await loadTeacher(); render(); toast('조 편성을 저장했습니다.') } catch (e) { toast('저장하지 못했습니다: ' + e.message) }
}
/* 원문(초고) 올리기: 파일 이름에 학생 이름이 있으면 자동으로 짝지음 */
function draftsPage() {
 const L = UI.dlist || [], Q = UI.dq || [], names = TD.roster.map(r => r.name).concat(TD.profiles.map(p => p.name)).filter((v, i, a) => a.indexOf(v) === i);
 return `<section class="hero"><div class="htext"><span class="hstep">교수자</span><h2>📄 원문 올리기</h2><p class="lead">학생들의 원문(초고) 파일을 올리면, 지정 동료가 조 모임 화면에서 바로 열어 읽고 검토할 수 있습니다.</p></div></section>
 <div class="card"><h3>파일 고르기</h3><p class="hint"><b>.docx · .hwpx · .pdf · .txt</b> 파일. 파일 이름에 <b>학생 이름</b>이 들어 있으면 자동으로 짝을 짓습니다. (.hwp는 한글에서 hwpx·docx·PDF로 저장한 뒤 올리세요)</p>
 <label class="btn p">📂 파일 선택<input type="file" multiple hidden onchange="dqAdd([...this.files]);this.value=''"></label>
 ${Q.length ? `<div style="margin-top:10px">${Q.map((x, i) => `<div class="dqrow"><div><b>${esc(x.file)}</b><div class="hint">${x.err ? esc(x.err) : x.text.length.toLocaleString() + '자'}</div></div>${x.err ? '' : `<select class="t" style="max-width:180px" onchange="UI.dq[${i}].name=this.value"><option value="">— 학생 고르기 —</option>${names.map(n => `<option ${n === x.name ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`}<button class="btn s" onclick="UI.dq.splice(${i},1);render()">빼기</button></div>`).join('')}
  <div class="row" style="margin-top:8px"><button class="btn p" onclick="dqSave()">⬆ ${Q.filter(x => !x.err && x.name).length}개 올리기</button></div>` : ''}</div>
 <div class="card"><h3>올라온 원문 (${L.length})</h3>${L.length ? `<table class="tb"><tr><th>학생</th><th>파일</th><th>글자 수</th><th>올린 때</th><th></th></tr>${L.map(d => `<tr><td>${esc(d.owner_name)}${d.student ? '' : ' <span class="hint">(미가입)</span>'}</td><td>${esc(d.file_name || d.title)}</td><td>${(d.chars || 0).toLocaleString()}</td><td>${esc(fmt(d.created_at))}</td><td><button class="btn s" onclick="draftDel('${d.id}')">삭제</button></td></tr>`).join('')}</table>` : '<p class="hint">아직 없습니다.</p>'}
 <p class="hint">같은 학생 원문을 다시 올리면 새 파일이 먼저 보입니다.</p></div>`;
}
async function dqAdd(files) {
 const names = TD.roster.map(r => r.name).concat(TD.profiles.map(p => p.name)), nm = x => String(x || '').replace(/\s/g, '');
 UI.dq = UI.dq || [];
 for (const f of files) { let text = '', err = ''; try { text = (await readAnyFile(f)).trim(); if (!text) err = '내용이 비어 있습니다' } catch (e) { err = e.message } const name = names.filter(n => nm(f.name).includes(nm(n))).sort((a, b) => b.length - a.length)[0] || ''; UI.dq.push({ file: f.name, text, err, name }) }
 render();
}
async function dqSave() {
 const nm = x => String(x || '').replace(/\s/g, ''), Q = (UI.dq || []).filter(x => !x.err && x.name); let n = 0;
 for (const x of Q) { const ro = TD.roster.find(r => nm(r.name) === nm(x.name)), pr = TD.profiles.find(p => nm(p.name) === nm(x.name)); try { await API.addDraft({ class_code: UI.tclass, owner_name: x.name, student: (ro && ro.student) || (pr && pr.id) || null, title: x.file.replace(/\.[^.]+$/, ''), body: x.text, file_name: x.file }); n++ } catch (e) { toast(x.file + ': ' + e.message) } }
 UI.dq = (UI.dq || []).filter(x => x.err || !x.name); UI.dlist = await API.listDrafts(UI.tclass); render(); toast(n + '개를 올렸습니다.');
}
async function draftDel(id) { if (!await ask('이 원문을 삭제할까요?')) return; await API.delDraft(id); UI.dlist = await API.listDrafts(UI.tclass); render() }
/* 분반과 수업 참여 코드 */
function classesPage() {
 return `<section class="hero"><div class="htext"><span class="hstep">교수자</span><h2>🔑 분반 · 수업 참여 코드</h2><p class="lead">학생은 가입할 때 이 코드를 넣어 분반에 들어옵니다. 코드는 칠판이나 슬라이드로 알려 주세요.</p></div></section>
 <div class="card"><h3>분반 목록</h3>${CLASSES.length ? `<table class="tb"><tr><th>분반 이름</th><th>수업 참여 코드</th></tr>${CLASSES.map(c => `<tr><td>${esc(c.name)}</td><td><b style="font-size:18px;letter-spacing:.04em">${esc(c.code)}</b></td></tr>`).join('')}</table>` : '<p class="hint">아직 분반이 없습니다.</p>'}</div>
 <div class="card"><h3>분반 만들기</h3><label class="f">분반 이름</label><input class="t" id="ncName" placeholder="예: 사고와 표현 01분반"><label class="f">수업 참여 코드 (영문·숫자 4자 이상)</label><input class="t" id="ncCode" placeholder="예: THINK-01" autocapitalize="characters">
 <div class="row" style="margin-top:10px"><button class="btn p" onclick="classAdd()">＋ 분반 만들기</button></div></div>`;
}
async function classAdd() {
 const name = ($('#ncName').value || '').trim(), code = ($('#ncCode').value || '').trim().toUpperCase();
 if (!name || code.length < 4) return toast('분반 이름과 4자 이상의 코드를 넣으세요.');
 try { await API.addClass(code, name); clr('ncName', 'ncCode'); CLASSES = await API.classes(); if (!UI.tclass) UI.tclass = code; render(); toast('분반을 만들었습니다.') } catch (e) { toast('만들지 못했습니다: ' + e.message) }
}

document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('button,.btn'); const a = document.activeElement; if (b && a && /TEXTAREA|INPUT/.test(a.tagName) && a.type !== 'file') a.blur() }, true);

async function loadGSum(re) { const L = await API.groupSummaries(); GSUM = L || []; UI.gsumMissing = L === null; if (UI.step === 4) { render(); if (re) toast('발표자 요약문을 새로 불러왔습니다.') } }
function presenter() { const order = GROUP.filter(g => !g.absent); return order[TIMER.who] || null }
function presHTML() {
 const pr = presenter(); if (!pr) return '';
 const mine = pr.student === ME.id, g = mine ? { summary: W.summary, ai: W.ai } : GSUM.find(x => x.student === pr.student) || {};
 const items = ((g.ai || {}).items || []);
 return `<div class="pres ${UI.presMin ? 'min' : ''}" id="pres"><div class="presH"><b>📖 지금 발표: ${esc(pr.name)}${mine ? ' (나)' : ''}</b><span><button class="btn s" onclick="loadGSum(1)">↻</button><button class="btn s" onclick="UI.presTab=UI.presTab==='chk'?'sum':'chk';render()">${UI.presTab === 'chk' ? '📖 요약문' : '✓ 검토 항목'}</button><button class="btn s" onclick="UI.presMin=!UI.presMin;render()">${UI.presMin ? '▲ 펼치기' : '▼ 접기'}</button></span></div>
 <div class="presB">${UI.presTab === 'chk' ? `<p class="hint">구두 피드백할 때 참고하세요.</p>${checkTable()}` : len(g.summary) ? `<div class="presS">${br(g.summary)}</div>${items.length ? `<div class="presA"><b>AI 피드백과 수용 여부</b>${items.map(x => `<div>· ${esc(x.t)} <span class="badge">${esc(av(x.v) || '미정')}</span>${len(x.why) ? ` <span class="hint">${esc(x.why)}</span>` : ''}</div>`).join('')}</div>` : ''}` : `<p class="hint">${UI.gsumMissing ? '요약문을 불러올 수 없습니다. 교수자가 설정(SQL)을 다시 실행해야 합니다.' : esc(pr.name) + '이(가) 아직 요약문을 올리지 않았습니다. 올린 뒤 ↻를 누르세요.'}</p>`}</div></div>`;
}

/* 목표 달성 그림: 회로 기판 위 7개 칩을 따라 전류가 흐르고, 다 마치면 전구가 켜짐 (직접 그린 SVG) */
function circuit() {
 const ph = window.innerWidth <= 640, fl = STEPS.map((_, i) => i ? done(i) : true), n = 6, ok = fl.slice(1).filter(Boolean).length, all = ok === n;
 const W = ph ? 360 : 780, H = ph ? 345 : 210, pts = [];
 for (let i = 0; i < n; i++) { if (ph) pts.push(i < 3 ? [75 + i * 105, 62] : [285 - (i - 3) * 105, 172]); else pts.push([60 + i * 112, 110 + (i % 2 ? -26 : 26)]) }
 const bulb = ph ? [75, 270] : [720, 104];
 const C = { dark: '#2e2a6b', blue: '#00a9e0', light: '#b5e2f7', gold: '#cdb06a', gray: '#9a9ca8', bg: '#f3f8fc' };
 let tr = '', lit = '';
 const seg = (a, b) => { const mx = (a[0] + b[0]) / 2; return a[0] === b[0] ? `M${a[0]} ${a[1]} V${b[1]}` : `M${a[0]} ${a[1]} H${mx} V${b[1]} H${b[0]}` };
 const all2 = pts.concat([bulb]);
 for (let i = 0; i < all2.length - 1; i++) { const d = seg(all2[i], all2[i + 1]); tr += `<path d="${d}" stroke="#d6dfeb" stroke-width="7" fill="none" stroke-linejoin="round"/>`; if (fl[i + 1]) lit += `<path class="cflow" d="${d}" stroke="${C.blue}" stroke-width="3.5" fill="none" stroke-linejoin="round" stroke-dasharray="6 8"/>` }
 // 배경 회로 무늬
 let deco = ''; for (let k = 0; k < (ph ? 7 : 12); k++) { const x = (k * 67 + 23) % W, y = (k * 41 + 17) % H; deco += `<path d="M${x} ${y} h18 v12" stroke="#e3ebf4" stroke-width="2" fill="none"/><circle cx="${x + 18}" cy="${y + 14}" r="2.5" fill="#e3ebf4"/>` }
 let chips = pts.map(([x, y], i) => { const st = i + 1, d = fl[st], on = UI.step === st;
  const pins = [-12, 0, 12].map(o => `<path d="M${x + o} ${y - 26} v-6 M${x + o} ${y + 26} v6 M${x - 26} ${y + o} h-6 M${x + 26} ${y + o} h6" stroke="${d ? C.dark : C.gray}" stroke-width="2.5"/>`).join('');
  return `<g style="cursor:pointer" onclick="go(${st})">${pins}<rect x="${x - 26}" y="${y - 26}" width="52" height="52" rx="9" fill="${d ? C.dark : on ? '#fff' : '#fff'}" stroke="${d ? C.dark : on ? C.blue : C.gray}" stroke-width="${on ? 3.5 : 2}"/>
   <circle cx="${x + 15}" cy="${y - 15}" r="4.5" fill="${d ? '#5cf0b0' : on ? C.blue : '#d8dce6'}" ${d ? 'class="cled"' : ''}/>
   <text x="${x}" y="${y + 6}" text-anchor="middle" font-size="18" font-weight="900" fill="${d ? '#fff' : on ? C.blue : C.gray}" font-family="Pretendard Variable,sans-serif">${d ? '✓' : st}</text>
   <text x="${x}" y="${y + (ph ? 48 : (i % 2 ? -42 : 52))}" text-anchor="middle" font-size="${ph ? 12.5 : 13}" font-weight="700" fill="${d ? C.dark : '#6a6d7c'}" font-family="Pretendard Variable,sans-serif">${STEPS[st].st}</text></g>` }).join('');
 const [bx, by] = bulb;
 const bulbSvg = `<g ${all ? 'class="cbulb"' : ''}>${all ? `<circle cx="${bx}" cy="${by - 6}" r="44" fill="${C.gold}" opacity=".25"/>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => { const r = Math.PI * a / 180; return `<path d="M${bx + Math.cos(r) * 36} ${by - 6 + Math.sin(r) * 36} L${bx + Math.cos(r) * 46} ${by - 6 + Math.sin(r) * 46}" stroke="${C.gold}" stroke-width="3.5" stroke-linecap="round"/>` }).join('')}` : ''}
  <path d="M${bx - 20} ${by - 6} a20 20 0 1 1 40 0 c0 10 -8 14 -9 22 h-22 c-1 -8 -9 -12 -9 -22 Z" fill="${all ? '#ffe58a' : '#fff'}" stroke="${all ? C.gold : C.gray}" stroke-width="3"/>
  <path d="M${bx - 6} ${by - 4} l6 8 6 -8" stroke="${all ? '#c98a00' : C.gray}" stroke-width="2.5" fill="none"/>
  <rect x="${bx - 11}" y="${by + 17}" width="22" height="10" rx="3" fill="${C.dark}"/><rect x="${bx - 8}" y="${by + 28}" width="16" height="5" rx="2" fill="${C.dark}"/>
  <text x="${bx}" y="${by + 52}" text-anchor="middle" font-size="12.5" font-weight="800" fill="${all ? C.dark : '#6a6d7c'}" font-family="Pretendard Variable,sans-serif">${all ? '완성!' : '목표'}</text></g>`;
 return `<div class="circuit"><div class="row" style="justify-content:space-between;align-items:baseline"><h3 style="margin:0">⚡ 나의 고쳐 쓰기 회로</h3><b class="cpct">${ok}/${n}</b></div>
 <p class="hint" style="margin:2px 0 6px">단계를 마칠 때마다 칩에 불이 들어오고 전류가 흐릅니다. 여섯 칩을 모두 켜면 전구가 켜집니다. 칩을 누르면 그 단계로 갑니다.</p>
 <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="진행 상황 ${ok}/${n}"><rect width="${W}" height="${H}" rx="16" fill="${C.bg}"/>${deco}${tr}${lit}${chips}${bulbSvg}</svg></div>`;
}
function rocket() { // 제출 축하: 자율주행 차가 목표 지점에 도착하고, 크레인이 '수정 계획' 블록을 올려 건물을 완성 (직접 그린 SVG)
 return `<div class="launch"><svg viewBox="0 0 320 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
 <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e2a6b"/><stop offset="1" stop-color="#3f4a9a"/></linearGradient></defs>
 <rect width="320" height="200" rx="18" fill="url(#sky)"/>
 ${[[30, 26], [96, 18], [250, 22], [290, 46], [160, 30]].map(([x, y], i) => `<circle class="twk" style="animation-delay:${i * .35}s" cx="${x}" cy="${y}" r="1.8" fill="#b5e2f7"/>`).join('')}
 <!-- 도시와 짓는 중인 건물 -->
 <rect x="20" y="92" width="26" height="60" fill="#4b5aa8"/><rect x="50" y="78" width="22" height="74" fill="#55639f"/><rect x="232" y="86" width="30" height="66" fill="#4b5aa8"/><rect x="266" y="100" width="34" height="52" fill="#55639f"/>
 ${[26, 34, 56, 64, 238, 248, 272, 286].map((x, i) => `<rect x="${x}" y="${96 + (i % 3) * 16}" width="5" height="7" fill="#b5e2f7" opacity=".7"/>`).join('')}
 <rect x="118" y="104" width="44" height="48" fill="#bdbec0"/><rect x="118" y="104" width="44" height="4" fill="#9a9ca8"/>
 ${[124, 136, 148].map(x => `<rect x="${x}" y="114" width="7" height="9" fill="#2e2a6b" opacity=".55"/><rect x="${x}" y="130" width="7" height="9" fill="#2e2a6b" opacity=".55"/>`).join('')}
 <!-- 타워 크레인 -->
 <path d="M196 152 V40 M190 152 V40 M190 40 H202 M196 44 L180 30 H246 M180 30 H146 M196 40 L176 30 M196 40 L226 30" stroke="#cdb06a" stroke-width="3" fill="none" stroke-linejoin="round"/>
 ${[52, 66, 80, 94, 108, 122, 136].map(y => `<path d="M190 ${y} L202 ${y + 12} M202 ${y} L190 ${y + 12}" stroke="#cdb06a" stroke-width="1.5"/>`).join('')}
 <rect x="238" y="30" width="12" height="10" fill="#7a7a7c"/>
 <g class="hook"><path d="M154 30 V58" stroke="#e7e8ee" stroke-width="1.5"/><rect x="128" y="58" width="52" height="22" rx="3" fill="#00a9e0"/><text x="154" y="73" text-anchor="middle" font-size="10" font-weight="800" fill="#fff" font-family="Pretendard Variable,sans-serif">수정 계획</text></g>
 <!-- 도로 -->
 <path d="M0 152 H320 V200 H0 Z" fill="#23214f"/><path d="M0 174 H320" stroke="#cdb06a" stroke-width="3" stroke-dasharray="16 12" class="lane"/>
 <!-- 도착 깃발 -->
 <path d="M296 152 V118" stroke="#e7e8ee" stroke-width="2.5"/><g transform="translate(296 118)">${[0, 1, 2, 3].map(i => [0, 1].map(j => `<rect x="${i * 5}" y="${j * 5}" width="5" height="5" fill="${(i + j) % 2 ? '#2e2a6b' : '#fff'}"/>`).join('')).join('')}</g>
 <!-- 자율주행 차 -->
 <g class="car">
  <path class="wave" d="M262 160 a10 10 0 0 1 0 14" stroke="#00a9e0" stroke-width="2.5" fill="none"/><path class="wave w2" d="M268 154 a18 18 0 0 1 0 26" stroke="#00a9e0" stroke-width="2.5" fill="none"/><path class="wave w3" d="M274 148 a26 26 0 0 1 0 38" stroke="#00a9e0" stroke-width="2" fill="none"/>
  <path d="M196 176 H256 a4 4 0 0 0 4 -4 V166 a6 6 0 0 0 -5 -6 L242 157 L232 146 H212 L202 157 L198 158 a4 4 0 0 0 -4 4 V172 a4 4 0 0 0 2 4 Z" fill="#fff"/>
  <path d="M214 149 H230 L238 157 H206 Z" fill="#b5e2f7"/><rect x="218" y="141" width="8" height="5" rx="2" fill="#00a9e0"/>
  <circle cx="210" cy="177" r="7" fill="#2e2a6b" stroke="#bdbec0" stroke-width="3"/><circle cx="246" cy="177" r="7" fill="#2e2a6b" stroke="#bdbec0" stroke-width="3"/>
  <rect x="254" y="163" width="5" height="4" rx="1" fill="#cdb06a"/>
 </g></svg>
 <div><h3 style="margin:0 0 4px">🏁 목표 지점 도착! 수정 계획을 제출했습니다</h3><p class="hint" style="margin:0">설계도가 완성됐습니다. 이제 계획대로 글을 고쳐 쓸 차례입니다. 고칠 점이 생기면 고쳐서 다시 제출해도 됩니다.</p></div></div>`;
}

function fbTable(w, recv, nm) {
 w = w || W; const A = (w.ai || {}).items || [], P = []; (recv || REVS.recv || []).forEach(r => P.push({ key: 'rev:' + r.reviewer, who: (nm || nameOf)(r.reviewer), label: '지정 동료 검토 글', html: revHTML(r) })); (w.notes || []).forEach(n => P.push({ key: 'note:' + n.id, who: n.whoName || '조원', label: '조 모임에서 들은 말', html: br(n.text) })); const vc = v => v === '수용' ? 'v-ok' : v === '부분 수용' ? 'v-part' : v ? 'v-hold' : 'v-none';
 const why = w => w ? br(w) : '<span class="hint">—</span>';
 const row = (who, txt, v, w) => `<tr><td>${who ? `<b class="fwho">${esc(who)}</b>` : ''}<div>${txt}</div><div class="why-in"><b>이유</b> ${why(w)}</div></td><td class="vcol"><span class="vtag ${vc(v)}">${esc(v || '미정')}</span></td><td class="why-col">${why(w)}</td></tr>`;
 const head = (cls, t, n) => `<tr class="fsec"><td colspan="3"><span class="fkb ${cls}">${t}</span> <span class="hint">${n}개</span></td></tr>`;
 if (!A.length && !P.length) return '<p class="hint">아직 정리한 피드백이 없습니다. ②·④단계에서 먼저 정리하세요.</p>';
 return `<div class="fbwrap"><table class="tb fbt"><tr><th>피드백 내용</th><th>반영 여부</th><th class="why-col">이유</th></tr>
 ${head('ai', '생성형 AI', A.length)}${A.length ? A.map(x => row('', esc(x.t), av(x.v), x.why)).join('') : '<tr><td colspan="3" class="hint">(정리한 지적 없음)</td></tr>'}
 ${head('peer', '동료 피드백', P.length)}${P.length ? P.map(x => { const d = (w.peer || {})[x.key] || {}; return row(x.who + ' · ' + x.label, x.html, d.v, d.why) }).join('') : '<tr><td colspan="3" class="hint">(받은 피드백 없음)</td></tr>'}
 </table></div>`;
}

async function noteSend(cancel) {
 const v = cancel ? '' : (($('#noteT') || {}).value || '').trim();
 if (!cancel && !v) return toast('보낼 내용을 쓰세요.');
 if (!cancel && !await ask(`이대로 교수자에게 보낼까요?\n\n“${v.length > 200 ? v.slice(0, 200) + '…' : v}”\n\n보낸 뒤에도 고치거나 삭제할 수 있습니다.`, '보내기', '취소')) return;
 if (cancel && !await ask('교수자에게 보낸 말을 삭제할까요?\n삭제하면 교수자 화면에서도 보이지 않습니다.', '삭제', '취소')) return;
 W.note = v; W.note_at = v ? new Date().toISOString() : null; clr('noteT'); UI.noteSave = 'saving'; save('note', 'note_at'); render();
 await flush(); UI.noteSave = FAIL ? 'fail' : 'ok'; render();
 toast(FAIL ? '⚠ 아직 교수자에게 전달되지 않았습니다. 인터넷 연결을 확인하세요.' : v ? '✅ 교수자에게 보냈습니다. 고치거나 삭제할 수 있습니다.' : '🗑 삭제했습니다. 교수자에게 보이지 않습니다.');
}

/* 교수자: 전체 조 한눈에 — 조마다 화살표 순서, 누가 누구를 검토하는지, 단계별 진행 */
function groupsPage() {
 const L = TD.roster.slice().sort((a, b) => a.grp - b.grp || a.ord - b.ord), G = {}; L.forEach(r => (G[r.grp] = G[r.grp] || []).push(r));
 const pf = id => TD.profiles.find(p => p.id === id);
 const dots = r => { const p = pf(r.student); if (!p) return '<span class="hint">미가입</span>'; const x = stRow(p), w = Object.assign(blankWork(), x.w), ai = (w.ai || {}).items || [];
  const st = [['요약', len(w.summary)], ['AI', ai.length], ['판단', ai.length && ai.every(i => i.v)], ['검토 줌', x.gv.length], ['기록', (w.notes || []).length], ['수용', Object.values(w.peer || {}).some(d => d.v)], ['평가', x.rt.length], ['계획', w.plan && w.plan.done]];
  return `<div class="gdots">${st.map(([l, v]) => `<span class="gd ${v ? 'on' : ''}" title="${l}">${l}</span>`).join('')}</div>` };
 const keys = Object.keys(G);
 if (!keys.length) return `<section class="hero"><div class="htext"><span class="hstep">교수자</span><h2>🧩 조 한눈에</h2><p class="lead">아직 조 편성이 없습니다. ‘👥 조 편성’에서 먼저 만드세요.</p></div></section>`;
 const tot = TD.profiles.length, cnt = f => TD.profiles.filter(p => f(stRow(p))).length;
 return `<section class="hero"><div class="htext"><span class="hstep">교수자</span><h2>🧩 조 한눈에</h2><p class="lead">조마다 화살표 순서(→ 다음 사람의 원문을 검토)와 단계별 진행이 보입니다. 이름을 누르면 그 학생 기록, ‘출석/결석’을 누르면 바로 바뀝니다.</p></div></section>
 <div class="stats"><div class="stat"><b>${keys.length}</b>개 조</div><div class="stat"><b>${cnt(x => len(x.w.summary))}/${tot}</b>요약문</div><div class="stat"><b>${cnt(x => x.gv.length)}/${tot}</b>검토 글</div><div class="stat"><b>${cnt(x => (x.w.notes || []).length)}/${tot}</b>조 모임 기록</div><div class="stat"><b>${cnt(x => x.w.plan && x.w.plan.done)}/${tot}</b>수정 계획</div></div>
 <div class="glegend">${['요약', 'AI', '판단', '검토 줌', '기록', '수용', '평가', '계획'].map(l => `<span class="gd on">${l}</span>`).join('')}<span class="hint">색이 칠해지면 한 것</span></div>
 <div class="ggrid">${keys.map(k => { const M = G[k], act = M.filter(r => r.student && !r.absent && pf(r.student)); const prog = M.length ? Math.round(M.reduce((a, r) => { const p = pf(r.student); if (!p || r.absent) return a; const x = stRow(p); return a + [len(x.w.summary), x.gv.length, (x.w.notes || []).length, x.w.plan && x.w.plan.done].filter(Boolean).length / 4 }, 0) / Math.max(1, act.length) * 100) : 0;
  return `<div class="gcard"><div class="gh"><b>${k}조</b><span>${M.length}명${M.some(r => r.absent) ? ` · 결석 ${M.filter(r => r.absent).length}` : ''}</span><span class="gbar"><i style="width:${prog}%"></i></span><em>${prog}%</em></div>
   ${M.map(r => { const p = pf(r.student), i = act.indexOf(r), tgt = i >= 0 && act.length > 1 ? act[(i + 1) % act.length] : null;
    return `<div class="gm ${r.absent ? 'abs' : ''}"><div class="gmh"><span class="gord">${r.ord}</span>${p ? `<a href="#" onclick="openView('${p.id}');return false">${esc(r.name)}</a>${idTag(r)}` : `<span>${esc(r.name)}${idTag(r)}</span>`}${tgt ? `<span class="garr">→ ${esc(tgt.name)}</span>` : r.absent ? '<span class="garr">결석</span>' : ''}<button class="mini ${r.absent ? 'on' : ''}" onclick="absToggle(${r.grp},${r.ord},${!r.absent})">${r.absent ? '결석' : '출석'}</button></div>${dots(r)}</div>` }).join('')}</div>` }).join('')}</div>`;
}

function rosterTable() {
 const L = CROSTER; if (!L.length) return '';
 const G = {}; L.forEach(r => (G[r.grp] = G[r.grp] || []).push(r));
 const myG = (GROUP[0] || {}).grp, nm = r => `${esc(r.name)}${idTag(r)}`;
 return `<div class="card"><h3>👥 조 편성표 <span class="hint">${L.length}명 · ${Object.keys(G).length}개 조</span></h3>
 <p class="hint">화살표(→) 방향으로 <b>앞 사람이 뒤 사람의 원문을 검토</b>해 피드백합니다. 각 조의 <b>마지막 사람은 다시 첫 사람</b>에게 피드백합니다(점선 칸). <b>피드백할 사람이 결석하면 그다음 사람</b>에게 피드백합니다. 결석은 교수자가 표시하며, 표시하면 지정 동료가 자동으로 바뀝니다.</p>
 <div class="rtab">${Object.keys(G).map(k => { const M = G[k]; return `<div class="rrow ${+k === myG ? 'mine' : ''}"><b class="rg">${k}조${+k === myG ? '<i>우리 조</i>' : ''}</b><div class="rchain">${M.map((r, i) => `<span class="rp ${r.absent ? 'abs' : ''} ${+k === myG && GROUP.some(g => g.student === ME.id && g.ord === r.ord) ? 'me' : ''} ${TARGET && +k === myG && (TARGET.ord != null ? TARGET.ord === r.ord : TARGET.name === r.name) ? 'tg' : ''}">${nm(r)}</span>${i < M.length - 1 ? '<span class="ra">→</span>' : ''}`).join('')}<span class="ra">→</span><span class="rp ghost" title="마지막 사람은 첫 사람에게 피드백">${esc(M[0].name)}<em>다시 첫 사람</em></span></div>${(() => { const A = M.filter(r => !r.absent); return M.some(r => r.absent) && A.length > 1 ? `<div class="rtoday">결석: ${M.filter(r => r.absent).map(r => esc(r.name)).join(', ')} → <b>오늘 피드백 순서</b> ${A.map(r => esc(r.name)).join(' → ')} → ${esc(A[0].name)}(다시 첫 사람)</div>` : '' })()}</div>` }).join('')}</div>
 ${TARGET ? `<p class="hint" style="margin-top:8px">🟦 <b>나</b> · 🟨 <b>내가 피드백할 지정 동료(${esc(TARGET.name)})</b></p>` : ''}</div>`;
}

// 휴대폰 '뒤로' 버튼: 앞 단계(교수자는 앞 화면)로 돌아감
function openView(id) { try { history.pushState({ tp: UI.tpage, v: id }, '', '#rec') } catch (e) { } UI.view = id; render(); scrollTo(0, 0) }
window.addEventListener('popstate', e => {
 const st = e.state || {};
 if ($('#aimodal')) { closeModal(); return }
 if (!ME) return;
 if (ME.role === 'teacher') { if (st.v) { UI.view = st.v; render() } else tgo(st.tp || 'dash', true); return }
 go(typeof st.st === 'number' ? st.st : 0, true);
});
function histInit() { try { history.replaceState(ME && ME.role === 'teacher' ? { tp: UI.tpage } : { st: UI.step }, '', location.search ? location.pathname + location.search : location.pathname) } catch (e) { } }

function myDept() { if (ME && ME.dept) return ME.dept; const L = (CROSTER || []).filter(x => x.name === (ME && ME.name)), r = L.find(x => ME.sid4 && x.sid4 === ME.sid4) || (L.length === 1 ? L[0] : null); return (r && r.dept) || '학과' }
function fnames() { const d = myDept(), n = (ME && ME.name) || '이름', t = (TARGET && TARGET.name) || '동료이름';
 return [['요약문', `요약문_${d}_학번_${n}`], ['보고서 초고(원문)', `보고서 초고_${d}_학번_${n}`], ['지정 동료 피드백', `${t} 피드백_${d}_학번_${n}`]] }
function fnameBox() { return `<div class="fnbox"><b>📁 파일 이름은 이렇게 붙이세요</b><table class="tb fnt">${fnames().map(([k, v]) => `<tr><td>${k}</td><td><code>${esc(v)}</code></td></tr>`).join('')}</table><p class="hint" style="margin:4px 0 0">학과·학번·이름은 <b>내 것</b>을 씁니다. 피드백 파일 앞의 이름은 <b>피드백한 지정 동료의 이름</b>입니다. 예: <code>김하늘 피드백_기계자동차공학과_20261234_이서연</code></p></div>` }

boot();
