// 프리미어리그 순위 계산 + 시뮬레이션 (브라우저와 테스트에서 같이 사용)

/**
 * football-data.org v4 /competitions/PL/matches 응답 → 앱에서 쓰는 형태
 * @returns {{ season: string, updatedAt: string, teams: Team[], matches: Match[] }}
 */
export function normalize(raw, fetchedAt = new Date().toISOString()) {
  const teams = new Map();
  const matches = [];
  for (const m of raw.matches ?? []) {
    for (const t of [m.homeTeam, m.awayTeam]) {
      if (t?.id && !teams.has(t.id)) teams.set(t.id, { id: t.id, name: t.name, short: t.shortName ?? t.name, tla: t.tla ?? '' });
    }
    if (!m.homeTeam?.id || !m.awayTeam?.id) continue;
    const ft = m.score?.fullTime ?? {};
    const finished = m.status === 'FINISHED' && ft.home != null && ft.away != null;
    matches.push({
      id: m.id,
      md: m.matchday ?? 0,
      date: m.utcDate,
      home: m.homeTeam.id,
      away: m.awayTeam.id,
      status: finished ? 'FT' : m.status === 'IN_PLAY' || m.status === 'PAUSED' ? 'LIVE' : m.status === 'POSTPONED' ? 'PST' : 'NS',
      hg: finished ? ft.home : null,
      ag: finished ? ft.away : null,
    });
  }
  const startYear = raw.filters?.season ?? raw.matches?.[0]?.season?.startDate?.slice(0, 4) ?? '';
  return {
    season: startYear ? `${startYear}-${String(Number(startYear) + 1).slice(2)}` : '',
    updatedAt: fetchedAt,
    teams: [...teams.values()],
    matches: matches.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id),
  };
}

/** 순위 정렬: 승점 → 골득실 → 다득점 → 이름 (실제 규정은 그다음 상대전적 등이 있음) */
export function sortRows(rows) {
  return rows.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name));
}

/**
 * 순위표 계산
 * picks: { [matchId]: 'H' | 'D' | 'A' } — 사용자가 정한 남은 경기 결과 (골 없이 승점만 반영)
 */
export function computeTable(data, picks = {}) {
  const rows = new Map(data.teams.map((t) => [t.id, { id: t.id, name: t.short, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0, form: [] }]));
  const add = (id, r, gf = 0, ga = 0) => {
    const row = rows.get(id);
    row.p++;
    row.gf += gf;
    row.ga += ga;
    row.gd = row.gf - row.ga;
    if (r === 'W') { row.w++; row.pts += 3; }
    else if (r === 'D') { row.d++; row.pts += 1; }
    else row.l++;
    row.form.push(r);
  };
  for (const m of data.matches) {
    if (m.status === 'FT') {
      const r = m.hg > m.ag ? 'H' : m.hg < m.ag ? 'A' : 'D';
      add(m.home, r === 'H' ? 'W' : r === 'D' ? 'D' : 'L', m.hg, m.ag);
      add(m.away, r === 'A' ? 'W' : r === 'D' ? 'D' : 'L', m.ag, m.hg);
    } else if (picks[m.id]) {
      const r = picks[m.id];
      add(m.home, r === 'H' ? 'W' : r === 'D' ? 'D' : 'L');
      add(m.away, r === 'A' ? 'W' : r === 'D' ? 'D' : 'L');
    }
  }
  for (const r of rows.values()) r.form = r.form.slice(-5);
  return sortRows([...rows.values()]);
}

/**
 * 팀 전력: 공격력(att)·수비력(def), 리그 평균 = 1. def 는 클수록 많이 먹힘.
 *
 * - data.prior 가 있으면 (지난 시즌 전력) 거기서 출발해 이번 시즌 경기로 갱신:
 *     att = (이번 시즌 득점 + W × 평균득점 × 지난시즌 att) / (경기수 + W) / 평균득점
 *   W = priorWeight 경기만큼 지난 시즌을 믿음 → 10경기 치르면 반반, 시즌 막판엔 이번 시즌 위주
 * - prior 가 없으면 리그 평균(1)에서 출발 (shrink 경기만큼)
 */
export function strengths(data, opts = {}) {
  const { shrink = 6, priorWeight = 10 } = typeof opts === 'number' ? { shrink: opts } : opts;
  const played = data.matches.filter((m) => m.status === 'FT');
  const n = played.length || 1;
  const homeAvg = played.length ? played.reduce((a, m) => a + m.hg, 0) / n : 1.5;
  const awayAvg = played.length ? played.reduce((a, m) => a + m.ag, 0) / n : 1.2;
  const avg = (homeAvg + awayAvg) / 2 || 1.35;
  const s = new Map(data.teams.map((t) => [t.id, { gf: 0, ga: 0, gp: 0 }]));
  for (const m of played) {
    const h = s.get(m.home), a = s.get(m.away);
    h.gf += m.hg; h.ga += m.ag; h.gp++;
    a.gf += m.ag; a.ga += m.hg; a.gp++;
  }
  const out = new Map();
  for (const [id, v] of s) {
    const pr = data.prior?.[id];
    if (pr) {
      out.set(id, {
        att: (v.gf + priorWeight * avg * pr.att) / (v.gp + priorWeight) / avg,
        def: (v.ga + priorWeight * avg * pr.def) / (v.gp + priorWeight) / avg,
      });
    } else {
      out.set(id, {
        att: (v.gf + shrink * avg) / (v.gp + shrink) / avg,
        def: (v.ga + shrink * avg) / (v.gp + shrink) / avg,
      });
    }
  }
  return { teams: out, homeAvg, awayAvg };
}

/**
 * 지난 시즌 데이터 → 이번 시즌 출발 전력 (prior)
 * - 시즌이 바뀌면 전력이 평균 쪽으로 돌아오는 경향 → regress 만큼만 반영 (0.75 = 25% 평균 쪽으로)
 * - 새로 들어온 팀:
 *   - 아래 리그에서 승격한 팀 → 지난 시즌 하위 3팀(강등팀) 평균 전력에서 시작
 *   - 위 리그에서 강등돼 내려온 팀 (fromAbove 에 포함) → 지난 시즌 상위 3팀 평균 전력에서 시작
 * @returns {{ [teamId]: { att, def, promoted?: true, relegated?: true } }}
 */
export function computePrior(prevData, currentTeamIds, opts = {}) {
  const { regress = 0.75, fromAbove = new Set() } = typeof opts === 'number' ? { regress: opts } : opts;
  const raw = strengths(prevData, { shrink: 0 });
  const toward = (x) => 1 + regress * (x - 1);
  const table = computeTable(prevData);
  const avgOf = (rows) => {
    const ts = rows.map((r) => raw.teams.get(r.id));
    return { att: toward(ts.reduce((a, t) => a + t.att, 0) / ts.length), def: toward(ts.reduce((a, t) => a + t.def, 0) / ts.length) };
  };
  const promoted = avgOf(table.slice(-3));
  const relegated = avgOf(table.slice(0, 3));
  const out = {};
  for (const id of currentTeamIds) {
    const t = raw.teams.get(id);
    if (t) out[id] = { att: toward(t.att), def: toward(t.def) };
    else if (fromAbove.has(id)) out[id] = { ...relegated, relegated: true };
    else out[id] = { ...promoted, promoted: true };
  }
  return out;
}

/** 경기별 예상 득점 */
export function expectedGoals(str, home, away) {
  const h = str.teams.get(home), a = str.teams.get(away);
  return { home: str.homeAvg * h.att * a.def, away: str.awayAvg * a.att * h.def };
}

/** 시드 고정 난수 (테스트 재현용) */
export function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function poisson(lambda, rand) {
  const L = Math.exp(-lambda);
  let k = 0, p = 1;
  do { k++; p *= rand(); } while (p > L && k < 15);
  return k - 1;
}

/** 승·무·패 확률 (포아송, 0~10골) */
export function outcomeProbs(lh, la) {
  const pmf = (l) => { const o = []; let p = Math.exp(-l); for (let k = 0; k <= 10; k++) { o.push(p); p = (p * l) / (k + 1); } return o; };
  const ph = pmf(lh), pa = pmf(la);
  let H = 0, D = 0, A = 0;
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
    const p = ph[i] * pa[j];
    if (i > j) H += p; else if (i === j) D += p; else A += p;
  }
  const t = H + D + A;
  return { H: H / t, D: D / t, A: A / t };
}

/**
 * 남은 경기를 n번 시뮬레이션
 * - 사용자가 정한 경기(picks)는 그 결과가 나오도록 점수를 뽑음 (골득실도 현실적으로)
 * @returns {{ n, teams: Record<id, { pos: number[], avgPts, title, ucl4, ucl5, releg }> }}
 */
export function simulate(data, picks = {}, n = 5000, rand = Math.random) {
  const str = strengths(data);
  const ids = data.teams.map((t) => t.id);
  const idx = new Map(ids.map((id, i) => [id, i]));
  const names = data.teams.map((t) => t.short);
  const T = ids.length;
  const base = { pts: new Float64Array(T), gf: new Float64Array(T), ga: new Float64Array(T) };
  for (const m of data.matches) {
    if (m.status !== 'FT') continue;
    const h = idx.get(m.home), a = idx.get(m.away);
    base.gf[h] += m.hg; base.ga[h] += m.ag; base.gf[a] += m.ag; base.ga[a] += m.hg;
    if (m.hg > m.ag) base.pts[h] += 3; else if (m.hg < m.ag) base.pts[a] += 3; else { base.pts[h]++; base.pts[a]++; }
  }
  const rest = data.matches.filter((m) => m.status !== 'FT').map((m) => {
    const xg = expectedGoals(str, m.home, m.away);
    return { h: idx.get(m.home), a: idx.get(m.away), lh: xg.home, la: xg.away, pick: picks[m.id] ?? null };
  });

  const pos = Array.from({ length: T }, () => new Float64Array(T));
  const ptsSum = new Float64Array(T);
  const pts = new Float64Array(T), gf = new Float64Array(T), ga = new Float64Array(T);
  const order = ids.map((_, i) => i);

  for (let s = 0; s < n; s++) {
    pts.set(base.pts); gf.set(base.gf); ga.set(base.ga);
    for (const m of rest) {
      let hg, ag, tries = 0;
      for (;;) {
        hg = poisson(m.lh, rand); ag = poisson(m.la, rand);
        if (!m.pick) break;
        const r = hg > ag ? 'H' : hg < ag ? 'A' : 'D';
        if (r === m.pick) break;
        if (++tries > 30) { // 아주 희박한 결과를 골랐을 때
          if (m.pick === 'H') { hg = 1; ag = 0; } else if (m.pick === 'A') { hg = 0; ag = 1; } else { hg = ag = 1; }
          break;
        }
      }
      gf[m.h] += hg; ga[m.h] += ag; gf[m.a] += ag; ga[m.a] += hg;
      if (hg > ag) pts[m.h] += 3; else if (hg < ag) pts[m.a] += 3; else { pts[m.h]++; pts[m.a]++; }
    }
    order.sort((x, y) => pts[y] - pts[x] || (gf[y] - ga[y]) - (gf[x] - ga[x]) || gf[y] - gf[x] || names[x].localeCompare(names[y]));
    for (let p = 0; p < T; p++) pos[order[p]][p]++;
    for (let i = 0; i < T; i++) ptsSum[i] += pts[i];
  }

  const teams = {};
  ids.forEach((id, i) => {
    const pr = Array.from(pos[i], (c) => c / n);
    teams[id] = {
      pos: pr,
      avgPts: ptsSum[i] / n,
      avgPos: pr.reduce((a, p, k) => a + p * (k + 1), 0),
      title: pr[0],
      ucl4: pr.slice(0, 4).reduce((a, b) => a + b, 0),
      ucl5: pr.slice(0, 5).reduce((a, b) => a + b, 0),
      releg: pr.slice(T - 3).reduce((a, b) => a + b, 0),
    };
  });
  return { n, teams };
}

// ---------- 공유 링크: 고른 결과를 주소에 담기 ----------

/** picks → 짧은 문자열 (경기 id 는 36진수) */
export function encodePicks(picks) {
  return Object.entries(picks).filter(([, v]) => v).map(([id, v]) => Number(id).toString(36) + v).join('.');
}
export function decodePicks(s, validIds) {
  const out = {};
  for (const part of (s ?? '').split('.')) {
    const m = /^([0-9a-z]+)([HDA])$/.exec(part);
    if (!m) continue;
    const id = parseInt(m[1], 36);
    if (!validIds || validIds.has(id)) out[id] = m[2];
  }
  return out;
}
