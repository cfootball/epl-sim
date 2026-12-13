import { computeTable, decodePicks, encodePicks, expectedGoals, outcomeProbs, simulate, strengths } from './sim.js';
import { teamColor, teamLabel } from './teams.js';
import { LEAGUES, leagueByCode, sumPos } from './leagues.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (p) => (p >= 0.995 ? '100%' : p < 0.005 ? (p > 0 ? '<1%' : '–') : Math.round(p * 100) + '%');
const SIMS = matchMedia('(max-width: 600px)').matches ? 3000 : 5000;
const kst = (iso, opt) => new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', ...opt });

let data, teamById, str, picks = {}, sim = null, tab = 'table', teamFilter = '', topSpots = 4;
let lg = LEAGUES[0], available = {};
const picksKey = () => `picks:${lg.code}:${data.season}`;
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1800); }

async function init() {
  try {
    const r = await fetch('./data/leagues.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('리그 목록 파일이 없어요');
    available = await r.json();
  } catch (e) {
    $('main').innerHTML = `<p class="err">경기 데이터를 불러오지 못했어요.<br><small>${esc(e.message)}</small></p>`;
    return;
  }
  const qs = new URLSearchParams(location.search);
  const want = qs.get('l') ?? store.get('league', 'PL');
  const code = available[want] ? want : LEAGUES.find((l) => available[l.code])?.code;
  renderLeagueBar();
  await loadLeague(code, qs.get('p'));
  if (qs.get('p') || qs.get('l')) history.replaceState(null, '', location.pathname);
}

function renderLeagueBar() {
  $('leagues').innerHTML = LEAGUES.filter((l) => available[l.code])
    .map((l) => `<button data-league="${l.code}" class="${l.code === lg.code ? 'on' : ''}">${l.flag} ${esc(l.name)}</button>`).join('');
  $('leagues').querySelectorAll('[data-league]').forEach((b) => b.onclick = () => { if (b.dataset.league !== lg.code) loadLeague(b.dataset.league); });
}

async function loadLeague(code, sharedPicks = null) {
  lg = leagueByCode(code);
  store.set('league', lg.code);
  renderLeagueBar();
  closeTeam();
  sim = null; teamFilter = '';
  $('main').innerHTML = '<p class="err" style="color:var(--muted)">불러오는 중…</p>';
  try {
    const r = await fetch(`./data/${lg.code}.json`, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${lg.name} 데이터가 없어요`);
    data = await r.json();
  } catch (e) {
    $('main').innerHTML = `<p class="err">${esc(e.message)}</p>`;
    return;
  }
  teamById = new Map(data.teams.map((t) => [t.id, t]));
  str = strengths(data);
  const open = new Set(data.matches.filter((m) => m.status !== 'FT').map((m) => m.id));
  if (sharedPicks) {
    picks = decodePicks(sharedPicks, open);
    if (Object.keys(picks).length) toast('공유된 예측을 불러왔어요');
  } else {
    picks = Object.fromEntries(Object.entries(store.get(picksKey(), {})).filter(([id]) => open.has(Number(id))));
  }
  topSpots = store.get('top:' + lg.code, lg.top.default);
  if (!lg.top.options.includes(topSpots)) topSpots = lg.top.default;
  const played = data.matches.length - open.size;
  $('sub').textContent = `${lg.name} ${data.season} · ${played}/${data.matches.length}경기 종료 · 데이터 기준 ${kst(data.updatedAt, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
  document.title = `${lg.name} 순위 시뮬레이터 — 남은 경기 직접 찍어보기`;
  $('modelNote').textContent = data.prior
    ? `남은 경기는 지난 시즌(${data.priorSeason}) 전력에서 출발해 이번 시즌 득점·실점으로 갱신한 공격력·수비력으로 수천 번 시뮬레이션합니다. 승격팀은 지난 시즌 강등팀 평균 전력에서 시작해요.`
    : '남은 경기는 이번 시즌 각 팀의 득점·실점으로 계산한 공격력·수비력으로 수천 번 시뮬레이션합니다.';
  recompute(true);
}

let simTimer;
function recompute(now = false) {
  store.set(picksKey(), picks);
  render();
  clearTimeout(simTimer);
  $('busy').classList.add('on');
  simTimer = setTimeout(() => {
    sim = simulate(data, picks, SIMS);
    $('busy').classList.remove('on');
    render();
    if (openTeam) showTeam(openTeam);
  }, now ? 0 : 180);
}

// ---------- 예상 순위 ----------
/** 예상 최종 순위: 예상 승점 순 (같으면 평균 순위) */
function predictedOrder(rows) {
  return [...rows].sort((a, b) => sim.teams[b.id].avgPts - sim.teams[a.id].avgPts || sim.teams[a.id].avgPos - sim.teams[b.id].avgPos);
}
function zoneColor(rank, n) {
  if (rank <= topSpots) return lg.top.promotion ? 'var(--win)' : 'var(--ucl)';
  if (lg.playoffUp && rank >= lg.playoffUp[0] && rank <= lg.playoffUp[1]) return 'var(--uel)';
  if (!lg.top.promotion && rank === topSpots + 1) return 'var(--uel)';
  if (rank > n - lg.releg) return 'var(--rel)';
  if (lg.playoff && rank === lg.playoff) return '#f5c542';
  return 'transparent';
}
const topProb = (s) => sumPos(s.pos, 1, topSpots);
const relegProb = (s) => sumPos(s.pos, s.pos.length - lg.releg + 1, s.pos.length);
function zoneLegend() {
  const parts = [`<span style="color:${lg.top.promotion ? 'var(--win)' : 'var(--ucl)'}">■</span> ${lg.top.promotion ? '자동 승격' : '챔스'} ${topSpots}위까지`];
  if (lg.playoffUp) parts.push(`<span style="color:var(--uel)">■</span> 승격 플레이오프 ${lg.playoffUp[0]}~${lg.playoffUp[1]}위`);
  else parts.push(`<span style="color:var(--uel)">■</span> 유로파 등`);
  if (lg.playoff) parts.push(`<span style="color:#f5c542">■</span> 강등 플레이오프 ${lg.playoff}위`);
  parts.push(`<span style="color:var(--rel)">■</span> 강등 하위 ${lg.releg}팀`);
  return parts.join(' · ');
}
function heat(p, rgb) { return `background: rgba(${rgb}, ${Math.min(0.85, p * 0.9 + (p > 0 ? 0.08 : 0))})`; }

function renderTable() {
  const nowTable = computeTable(data, {});
  const nowRank = new Map(nowTable.map((r, i) => [r.id, i + 1]));
  const withPicks = computeTable(data, picks);
  const pickedCount = Object.keys(picks).length;
  // 예상 최종 순위: 시뮬레이션 평균 순위 기준
  const rows = sim ? predictedOrder(withPicks) : withPicks;
  const n = rows.length;
  let html = `<div class="note">${pickedCount ? `<b>직접 고른 경기 ${pickedCount}개</b>를 반영한 예상이에요. ` : '<b>남은 경기 찍기</b> 탭에서 결과를 고르면 순위와 확률이 바로 바뀌어요. '}
    팀을 누르면 순위별 확률을 볼 수 있어요.
    <div style="margin-top:6px;font-size:11px">${zoneLegend()}</div>
    ${lg.top.options.length > 1 ? `<label style="display:block;margin-top:6px">${lg.top.label} 진출: <select id="ucl">${lg.top.options.map((o) => `<option value="${o}" ${o === topSpots ? 'selected' : ''}>${o}위까지${o === Math.max(...lg.top.options) ? ' (출전권 늘어나는 경우)' : ''}</option>`).join('')}</select></label>` : ''}</div>
    <table><thead><tr><th>#</th><th>팀</th><th class="hide-sm">경기</th><th>승점</th><th>예상</th><th>우승</th><th>${lg.top.label}</th><th>강등</th></tr></thead><tbody>`;
  rows.forEach((r, i) => {
    const t = teamById.get(r.id);
    const s = sim?.teams[r.id];
    const move = nowRank.get(r.id) - (i + 1);
    const ucl = s ? topProb(s) : 0;
    const rel = s ? relegProb(s) : 0;
    html += `<tr class="team" data-team="${r.id}">
      <td class="rk" style="--z:${zoneColor(i + 1, n)}">${i + 1}</td>
      <td><div class="tm"><span class="dot" style="background:${teamColor(t)}"></span><span>${esc(teamLabel(t))}</span></div>
        <div class="mv ${move > 0 ? 'up' : move < 0 ? 'down' : ''}">현재 ${nowRank.get(r.id)}위${move ? (move > 0 ? ' ▲' + move : ' ▼' + -move) : ''}</div></td>
      <td class="hide-sm">${r.p}</td>
      <td class="pts">${r.pts}</td>
      <td>${s ? Math.round(s.avgPts) : '…'}</td>
      <td class="pct" style="${s ? heat(s.title, '0,224,164') : ''}">${s ? pct(s.title) : ''}</td>
      <td class="pct" style="${s ? heat(ucl, '47,123,255') : ''}">${s ? pct(ucl) : ''}</td>
      <td class="pct" style="${s ? heat(rel, '255,77,94') : ''}">${s ? pct(rel) : ''}</td></tr>`;
  });
  html += '</tbody></table>';
  $('main').innerHTML = html;
  if ($('ucl')) $('ucl').onchange = (e) => { topSpots = Number(e.target.value); store.set('top:' + lg.code, topSpots); render(); };
}

// ---------- 남은 경기 ----------
function fixtureRow(m) {
  const h = teamById.get(m.home), a = teamById.get(m.away);
  const xg = expectedGoals(str, m.home, m.away);
  const pr = outcomeProbs(xg.home, xg.away);
  const p = picks[m.id];
  return `<div class="fx" data-m="${m.id}"><div class="row">
      <div class="h"><span>${esc(teamLabel(h))}</span><span class="dot" style="background:${teamColor(h)}"></span></div>
      <div class="picks">
        <button data-r="H" class="${p === 'H' ? 'on' : ''}" aria-label="${esc(teamLabel(h))} 승">홈승</button>
        <button data-r="D" class="${p === 'D' ? 'on' : ''}" aria-label="무승부">무</button>
        <button data-r="A" class="${p === 'A' ? 'on' : ''}" aria-label="${esc(teamLabel(a))} 승">원정승</button>
      </div>
      <div class="a"><span class="dot" style="background:${teamColor(a)}"></span><span>${esc(teamLabel(a))}</span></div>
    </div>
    <div class="meta"><span>${kst(m.date, { month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' })}
      ${m.status === 'LIVE' ? '<span class="badge">진행 중</span>' : m.status === 'PST' ? '<span class="badge">연기</span>' : ''}</span>
      <span>예상 ${Math.round(pr.H * 100)} : ${Math.round(pr.D * 100)} : ${Math.round(pr.A * 100)}</span></div></div>`;
}

function renderFixtures() {
  const open = data.matches.filter((m) => m.status !== 'FT' && (!teamFilter || m.home === Number(teamFilter) || m.away === Number(teamFilter)));
  const teamsSorted = [...data.teams].sort((a, b) => teamLabel(a).localeCompare(teamLabel(b), 'ko'));
  let html = `<div class="note">경기마다 <b>홈승 / 무 / 원정승</b>을 누르세요. 다시 누르면 취소돼요. 고르지 않은 경기는 자동으로 시뮬레이션해요.
    <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
      <select id="tf"><option value="">전체 팀</option>${teamsSorted.map((t) => `<option value="${t.id}" ${String(t.id) === teamFilter ? 'selected' : ''}>${esc(teamLabel(t))}</option>`).join('')}</select>
    </div></div>`;
  if (!open.length) html += '<div class="note">남은 경기가 없어요.</div>';
  const byMd = new Map();
  for (const m of open) { if (!byMd.has(m.md)) byMd.set(m.md, []); byMd.get(m.md).push(m); }
  for (const [md, list] of [...byMd].sort((a, b) => a[0] - b[0])) {
    const picked = list.filter((m) => picks[m.id]).length;
    html += `<div class="md"><span>${md}라운드 · ${picked}/${list.length} 선택</span><span>
      <button data-fill="${md}">예상대로 채우기</button> ${picked ? `<button data-clear="${md}">지우기</button>` : ''}</span></div>`;
    html += list.map(fixtureRow).join('');
  }
  $('main').innerHTML = html;
  $('tf').onchange = (e) => { teamFilter = e.target.value; render(); };
}

function mostLikely(m) {
  const xg = expectedGoals(str, m.home, m.away);
  const p = outcomeProbs(xg.home, xg.away);
  return p.H >= p.D && p.H >= p.A ? 'H' : p.A >= p.D ? 'A' : 'D';
}

// ---------- 팀 상세 ----------
let openTeam = null;
function showTeam(id) {
  openTeam = id;
  const t = teamById.get(id);
  const s = sim?.teams[id];
  const nowT = computeTable(data, {});
  const row = nowT.find((r) => r.id === id);
  const curRank = nowT.findIndex((r) => r.id === id) + 1;
  const mine = Object.keys(picks).length ? computeTable(data, picks).find((r) => r.id === id) : null;
  const max = s ? Math.max(...s.pos) : 1;
  const rest = data.matches.filter((m) => m.status !== 'FT' && (m.home === id || m.away === id));
  let html = `<div class="sheet" id="sheet"><div class="box">
    <h2><span class="dot" style="background:${teamColor(t)};width:14px;height:14px"></span>${esc(teamLabel(t))} <button id="closeSheet" style="margin-left:auto">닫기</button></h2>
    <div class="sub">현재 ${curRank}위 · 승점 ${row.pts} · ${row.w}승 ${row.d}무 ${row.l}패 · 득실 ${row.gd > 0 ? '+' : ''}${row.gd}${mine && mine.pts !== row.pts ? ` · 고른 결과 반영 시 승점 ${mine.pts}` : ''}</div>
    ${s ? `<div class="stats"><div><small>예상 승점</small><b>${Math.round(s.avgPts)}</b></div><div><small>우승</small><b>${pct(s.title)}</b></div>
      <div><small>${lg.top.label}(${topSpots}위)</small><b>${pct(topProb(s))}</b></div><div><small>강등</small><b>${pct(relegProb(s))}</b></div></div>
      <div class="dist">${s.pos.map((p, i) => `<div class="${i + 1 === Math.round(s.avgPos) ? 'cur' : ''}" style="height:${(p / max) * 100}%" title="${i + 1}위 ${pct(p)}"></div>`).join('')}</div>
      <div class="distx">${s.pos.map((_, i) => `<span>${i + 1}</span>`).join('')}</div>
      <div class="sub" style="text-align:center">최종 순위별 확률 (가장 가능성 높은 순위 ${s.pos.indexOf(max) + 1}위 · ${pct(max)})</div>` : '<p class="sub">계산 중…</p>'}
    <div class="md"><span>남은 경기 ${rest.length}개</span><span><button id="allWin">전승</button> <button id="allLose">전패</button> <button id="teamClear">지우기</button></span></div>
    ${rest.map(fixtureRow).join('') || '<div class="note">남은 경기가 없어요.</div>'}
  </div></div>`;
  $('sheet')?.remove();
  document.body.insertAdjacentHTML('beforeend', html);
  const sheet = $('sheet');
  sheet.onclick = (e) => { if (e.target === sheet) closeTeam(); };
  $('closeSheet').onclick = closeTeam;
  const setAll = (fn) => { for (const m of rest) { const r = fn(m); if (r) picks[m.id] = r; else delete picks[m.id]; } recompute(); };
  $('allWin').onclick = () => setAll((m) => (m.home === id ? 'H' : 'A'));
  $('allLose').onclick = () => setAll((m) => (m.home === id ? 'A' : 'H'));
  $('teamClear').onclick = () => setAll(() => null);
  sheet.querySelectorAll('.fx').forEach(bindPick);
}
function closeTeam() { openTeam = null; $('sheet')?.remove(); }

// ---------- 공통 ----------
function bindPick(el) {
  el.querySelectorAll('.picks button').forEach((b) => b.onclick = () => {
    const id = Number(el.dataset.m);
    if (picks[id] === b.dataset.r) delete picks[id]; else picks[id] = b.dataset.r;
    el.querySelectorAll('.picks button').forEach((x) => x.classList.toggle('on', picks[id] === x.dataset.r));
    recompute();
  });
}

function render() {
  if (!data) return;
  const y = scrollY;
  if (tab === 'table') renderTable(); else renderFixtures();
  scrollTo(0, y);
  $('main').querySelectorAll('tr.team').forEach((tr) => tr.onclick = () => showTeam(Number(tr.dataset.team)));
  $('main').querySelectorAll('.fx').forEach(bindPick);
  $('main').querySelectorAll('[data-fill]').forEach((b) => b.onclick = () => {
    for (const m of data.matches) if (m.status !== 'FT' && m.md === Number(b.dataset.fill) && (!teamFilter || m.home === Number(teamFilter) || m.away === Number(teamFilter))) picks[m.id] = mostLikely(m);
    recompute();
  });
  $('main').querySelectorAll('[data-clear]').forEach((b) => b.onclick = () => {
    for (const m of data.matches) if (m.md === Number(b.dataset.clear)) delete picks[m.id];
    recompute();
  });
}

document.querySelectorAll('nav [data-tab]').forEach((b) => b.onclick = () => {
  tab = b.dataset.tab;
  document.querySelectorAll('nav [data-tab]').forEach((x) => x.classList.toggle('on', x === b));
  scrollTo(0, 0);
  render();
});
$('reset').onclick = () => { if (Object.keys(picks).length && confirm('고른 경기 결과를 모두 지울까요?')) { picks = {}; recompute(); } };
$('shareLink').onclick = async () => {
  const url = location.origin + location.pathname + `?l=${lg.code}` + (Object.keys(picks).length ? '&p=' + encodePicks(picks) : '');
  try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요'); } catch { prompt('이 링크를 복사하세요', url); }
};
$('shareImg').onclick = shareImage;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTeam(); });

// ---------- 공유 이미지 ----------
async function shareImage() {
  if (!sim) return toast('계산이 끝나면 다시 눌러주세요');
  const W = 1080, H = 1350, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const font = (w, s) => `${w} ${s}px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
  const grd = g.createLinearGradient(0, 0, W, H); grd.addColorStop(0, '#11132a'); grd.addColorStop(1, '#1b1240');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  g.fillStyle = '#00e0a4'; g.font = font(800, 30); g.fillText(`${data.season} ${lg.name}`, 60, 80);
  g.fillStyle = '#fff'; g.font = font(900, 58); g.fillText('내가 예측한 최종 순위', 60, 150);
  const picked = Object.keys(picks).length;
  g.fillStyle = '#9096b8'; g.font = font(500, 26); g.fillText(picked ? `직접 고른 경기 ${picked}개 반영 · ${sim.n.toLocaleString()}번 시뮬레이션` : `${sim.n.toLocaleString()}번 시뮬레이션 평균`, 60, 195);
  const rows = predictedOrder(computeTable(data, picks));
  const top = 235, rowH = Math.min(52, Math.floor((H - 300) / rows.length));
  g.font = font(600, 22); g.fillStyle = '#9096b8';
  g.fillText('예상승점', 760, top - 8); g.fillText('우승', 905, top - 8);
  rows.forEach((r, i) => {
    const y = top + i * rowH, t = teamById.get(r.id), s = sim.teams[r.id];
    if (i % 2 === 0) { g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(40, y, W - 80, rowH); }
    const zc = { 'var(--ucl)': '#2f7bff', 'var(--win)': '#00c48c', 'var(--uel)': '#f39c12', 'var(--rel)': '#ff4d5e', '#f5c542': '#f5c542' }[zoneColor(i + 1, rows.length)] ?? null;
    if (zc) { g.fillStyle = zc; g.fillRect(40, y + 8, 6, rowH - 16); }
    const fs = rowH >= 48 ? 28 : 24, base = y + rowH * 0.68;
    g.fillStyle = '#fff'; g.font = font(800, fs); g.textAlign = 'right'; g.fillText(String(i + 1), 105, base); g.textAlign = 'left';
    g.fillStyle = teamColor(t); g.beginPath(); g.arc(140, y + rowH / 2, rowH >= 48 ? 11 : 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = font(700, fs); g.fillText(teamLabel(t), 168, base);
    g.font = font(800, fs); g.textAlign = 'right'; g.fillText(String(Math.round(s.avgPts)), 860, base);
    g.fillStyle = s.title >= 0.005 ? '#00e0a4' : '#5b6085'; g.fillText(pct(s.title), 985, base); g.textAlign = 'left';
  });
  g.fillStyle = '#9096b8'; g.font = font(500, 22);
  g.fillText(`${location.host || '프리미어리그 순위 시뮬레이터'} · 재미로 보는 예측`, 60, H - 40);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const file = new File([blob], `my-${lg.code.toLowerCase()}-prediction.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: `내 ${lg.name} 예측` }); return; } catch { /* 취소 */ }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  toast('이미지를 저장했어요');
}

init();
