import { describe, expect, it } from 'vitest';
// @ts-ignore 순수 JS 모듈
import { computeTable, decodePicks, encodePicks, mulberry32, normalize, outcomeProbs, simulate, strengths } from '../public/sim.js';

/** ⚠️ 테스트 전용: football-data.org v4 형식의 가상 시즌 (20팀, 38라운드) */
function fakeSeason(playedRounds = 16, seed = 7) {
  const rand = mulberry32(seed);
  const teams = Array.from({ length: 20 }, (_, i) => ({ id: 100 + i, name: `Team ${i} FC`, shortName: `Team${String(i).padStart(2, '0')}`, tla: `T${i}` }));
  const power = teams.map((_, i) => 1.6 - i * 0.05); // 0번이 가장 강함
  // 라운드 로빈 일정
  const ids = teams.map((t) => t.id);
  const rounds: [number, number][][] = [];
  const arr = [...ids];
  for (let r = 0; r < 19; r++) {
    const pairs: [number, number][] = [];
    for (let i = 0; i < 10; i++) pairs.push(r % 2 ? [arr[i], arr[19 - i]] : [arr[19 - i], arr[i]]);
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop()!);
  }
  const all = [...rounds, ...rounds.map((p) => p.map(([h, a]) => [a, h] as [number, number]))];
  const poisson = (l: number) => { let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= rand(); } while (p > L); return k - 1; };
  let id = 500000;
  const matches = all.flatMap((pairs, r) =>
    pairs.map(([h, a]) => {
      const done = r < playedRounds;
      const hi = h - 100, ai = a - 100;
      return {
        id: id++,
        matchday: r + 1,
        utcDate: new Date(Date.UTC(2026, 7, 15 + r * 7)).toISOString(),
        status: done ? 'FINISHED' : 'TIMED',
        homeTeam: teams[hi],
        awayTeam: teams[ai],
        score: { fullTime: done ? { home: poisson(1.5 * power[hi] / power[ai]), away: poisson(1.2 * power[ai] / power[hi]) } : { home: null, away: null } },
      };
    }),
  );
  return { filters: { season: '2026' }, matches };
}

describe('데이터 변환', () => {
  it('끝난 경기·남은 경기·시즌 표기', () => {
    const d = normalize(fakeSeason(16));
    expect(d.season).toBe('2026-27');
    expect(d.teams).toHaveLength(20);
    expect(d.matches).toHaveLength(380);
    expect(d.matches.filter((m: any) => m.status === 'FT')).toHaveLength(160);
  });

  it('진행 중·연기 경기는 결과로 치지 않음', () => {
    const raw = fakeSeason(0);
    raw.matches[0].status = 'IN_PLAY';
    raw.matches[1].status = 'POSTPONED';
    const d = normalize(raw);
    expect(d.matches.find((m: any) => m.id === raw.matches[0].id).status).toBe('LIVE');
    expect(d.matches.find((m: any) => m.id === raw.matches[1].id).status).toBe('PST');
  });
});

describe('순위표', () => {
  const mini = {
    teams: [{ id: 1, short: '가' }, { id: 2, short: '나' }, { id: 3, short: '다' }],
    matches: [
      { id: 11, home: 1, away: 2, status: 'FT', hg: 2, ag: 0 },
      { id: 12, home: 2, away: 3, status: 'FT', hg: 1, ag: 1 },
      { id: 13, home: 3, away: 1, status: 'NS', hg: null, ag: null },
    ],
  };

  it('승점·골득실 계산', () => {
    const t = computeTable(mini);
    expect(t.map((r: any) => [r.name, r.pts, r.gd])).toEqual([['가', 3, 2], ['다', 1, 0], ['나', 1, -2]]);
  });

  it('직접 고른 결과는 승점에만 반영', () => {
    const t = computeTable(mini, { 13: 'H' });
    expect(t.find((r: any) => r.name === '다')).toMatchObject({ pts: 4, gd: 0, p: 2 });
    expect(t[0].name).toBe('다');
  });

  it('승점 같으면 골득실 → 다득점', () => {
    const t = computeTable({
      teams: [{ id: 1, short: 'A' }, { id: 2, short: 'B' }, { id: 3, short: 'C' }, { id: 4, short: 'D' }],
      matches: [
        { id: 1, home: 1, away: 4, status: 'FT', hg: 1, ag: 0 }, // A +1
        { id: 2, home: 2, away: 4, status: 'FT', hg: 3, ag: 2 }, // B +1, 득점 3
        { id: 3, home: 3, away: 4, status: 'FT', hg: 2, ag: 0 }, // C +2
      ],
    });
    expect(t.map((r: any) => r.name)).toEqual(['C', 'B', 'A', 'D']);
  });
});

describe('시뮬레이션', () => {
  const d = normalize(fakeSeason(16));

  it('각 팀의 순위 확률 합 = 1, 각 순위의 확률 합 = 1', () => {
    const r = simulate(d, {}, 2000, mulberry32(1));
    for (const t of Object.values(r.teams) as any[]) expect(t.pos.reduce((a: number, b: number) => a + b, 0)).toBeCloseTo(1, 9);
    for (let p = 0; p < 20; p++) expect(Object.values(r.teams).reduce((a: number, t: any) => a + t.pos[p], 0)).toBeCloseTo(1, 9);
  });

  it('강한 팀일수록 우승 확률 높고 강등 확률 낮음', () => {
    const r = simulate(d, {}, 3000, mulberry32(2));
    const table = computeTable(d);
    const leader = table[0].id, bottom = table[19].id;
    expect(r.teams[leader].title).toBeGreaterThan(r.teams[bottom].title);
    expect(r.teams[bottom].releg).toBeGreaterThan(r.teams[leader].releg);
  });

  it('남은 경기를 전부 고르면 승점이 정확히 확정됨', () => {
    const picks: Record<number, string> = {};
    for (const m of d.matches) if (m.status !== 'FT') picks[m.id] = m.home % 3 === 0 ? 'H' : m.away % 2 ? 'A' : 'D';
    const r = simulate(d, picks, 300, mulberry32(3));
    for (const row of computeTable(d, picks)) expect(r.teams[row.id].avgPts).toBeCloseTo(row.pts, 9);
  });

  it('한 팀이 남은 경기 전승 → 그 팀 승점 = 현재 + 3×남은 경기', () => {
    const team = d.teams[19].id;
    const picks: Record<number, string> = {};
    let left = 0;
    for (const m of d.matches) if (m.status !== 'FT' && (m.home === team || m.away === team)) { picks[m.id] = m.home === team ? 'H' : 'A'; left++; }
    const now = computeTable(d).find((r: any) => r.id === team).pts;
    expect(simulate(d, picks, 500, mulberry32(4)).teams[team].avgPts).toBeCloseTo(now + 3 * left, 9);
  });

  it('시즌 끝나면 확률 0% 또는 100%', () => {
    const done = normalize(fakeSeason(38));
    const r = simulate(done, {}, 50, mulberry32(5));
    const champ = computeTable(done)[0].id;
    expect(r.teams[champ].title).toBe(1);
  });

  it('5000번 시뮬레이션이 충분히 빠름', () => {
    const t0 = performance.now();
    simulate(normalize(fakeSeason(10)), {}, 5000, mulberry32(6));
    expect(performance.now() - t0).toBeLessThan(3000);
  });

  it('전력 계산: 홈 이점 반영, 승무패 확률 합 1', () => {
    const s = strengths(d);
    expect(s.homeAvg).toBeGreaterThan(s.awayAvg);
    const p = outcomeProbs(1.6, 1.1);
    expect(p.H + p.D + p.A).toBeCloseTo(1, 9);
    expect(p.H).toBeGreaterThan(p.A);
  });
});

describe('공유 링크', () => {
  it('고른 결과를 주소로 만들고 다시 복원', () => {
    const picks = { 537000: 'H', 537001: 'D', 999999: 'A' };
    const s = encodePicks(picks);
    expect(s.length).toBeLessThan(30);
    expect(decodePicks(s)).toEqual(picks);
    expect(decodePicks(s, new Set([537000]))).toEqual({ 537000: 'H' }); // 없는 경기 무시
    expect(decodePicks('<script>.zzz')).toEqual({});
  });
});

// ---------------- 지난 시즌 전력 보정 ----------------
// @ts-ignore
import { computePrior, strengths as str2 } from '../public/sim.js';
import { mkdtempSync, readFileSync as rf } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as pj } from 'node:path';

describe('지난 시즌 전력 보정', () => {
  const prev = normalize(fakeSeason(38, 3)); // 지난 시즌 (전부 종료)
  const cur = normalize(fakeSeason(0, 9));
  // 이번 시즌: 지난 시즌 하위 3팀 대신 승격팀 3개
  const prevTable = computeTable(prev);
  const relegated = prevTable.slice(-3).map((r: any) => r.id);
  const promotedIds = [900, 901, 902];
  const curTeamIds = cur.teams.map((t: any) => t.id).map((id: number) => (relegated.includes(id) ? promotedIds[relegated.indexOf(id)] : id));

  it('지난 시즌 강팀은 평균보다 강하게, 약팀은 약하게 출발 (단, 평균 쪽으로 25% 당김)', () => {
    const prior = computePrior(prev, curTeamIds);
    const raw = str2(prev, { shrink: 0 });
    const champ = prevTable[0].id;
    expect(prior[champ].att).toBeGreaterThan(1);
    expect(prior[champ].att).toBeCloseTo(1 + 0.75 * (raw.teams.get(champ).att - 1), 9);
  });

  it('승격팀은 지난 시즌 강등 3팀의 평균 전력에서 시작', () => {
    const prior = computePrior(prev, curTeamIds);
    const raw = str2(prev, { shrink: 0 });
    const avgAtt = relegated.reduce((a: number, id: number) => a + raw.teams.get(id).att, 0) / 3;
    for (const id of promotedIds) {
      expect(prior[id].promoted).toBe(true);
      expect(prior[id].att).toBeCloseTo(1 + 0.75 * (avgAtt - 1), 9);
    }
  });

  it('이번 시즌 0경기면 출발 전력 그대로, 경기가 쌓일수록 이번 시즌 쪽으로', () => {
    const d0 = { ...normalize(fakeSeason(0, 9)) } as any;
    const ids = d0.teams.map((t: any) => t.id);
    d0.prior = Object.fromEntries(ids.map((id: number, i: number) => [id, { att: i === 0 ? 1.4 : 1, def: 1 }]));
    expect(str2(d0).teams.get(ids[0]).att).toBeCloseTo(1.4, 9);

    const d30 = { ...normalize(fakeSeason(30, 9)), prior: d0.prior } as any;
    const noPrior = normalize(fakeSeason(30, 9));
    const withP = str2(d30).teams.get(ids[0]).att;
    const without = str2(noPrior).teams.get(ids[0]).att;
    // 출발 전력(1.4)과 이번 시즌만 본 값 사이
    expect(withP).toBeLessThan(Math.max(1.4, without) + 1e-9);
    expect(withP).toBeGreaterThan(Math.min(1.4, without) - 1e-9);
  });

  it('보정하면 14경기 시점의 과감한 확률이 누그러짐 (지난 시즌 강팀이 이번 시즌 부진한 경우)', () => {
    const d = normalize(fakeSeason(14, 21)) as any;
    const table = computeTable(d);
    const slumping = table[10].id; // 이번 시즌 중위권
    d.prior = Object.fromEntries(d.teams.map((t: any) => [t.id, t.id === slumping ? { att: 1.45, def: 0.7 } : { att: 1, def: 1 }]));
    const without = simulate({ ...d, prior: undefined }, {}, 3000, mulberry32(8)).teams[slumping].avgPts;
    const withP = simulate(d, {}, 3000, mulberry32(8)).teams[slumping].avgPts;
    expect(withP).toBeGreaterThan(without); // 지난 시즌 강팀이었던 걸 반영해 남은 경기 기대치가 올라감
  });
});

describe('데이터 받기 스크립트 (가짜 API, 여러 리그)', () => {
  /** id 를 겹치지 않게 바꾼 가상 시즌 */
  function season(year: number, idBase: number, played: number, teams = 20) {
    const raw = fakeSeason(played, idBase);
    raw.filters.season = String(year);
    for (const m of raw.matches) {
      for (const side of ['homeTeam', 'awayTeam'] as const) m[side] = { ...m[side], id: m[side].id - 100 + idBase };
      m.id += idBase * 1000;
    }
    raw.matches = raw.matches.filter((m: any) => m.homeTeam.id - idBase < teams && m.awayTeam.id - idBase < teams);
    return raw;
  }

  async function run(opts: { blocked?: string[]; prevBlocked?: boolean; cacheDir?: string } = {}) {
    const dir = mkdtempSync(pj(tmpdir(), 'epl-'));
    process.env.EPL_DATA_DIR = pj(dir, 'data');
    process.env.EPL_CACHE_DIR = opts.cacheDir ?? pj(dir, 'cache');
    process.env.EPL_API_DELAY_MS = '0';
    process.env.FOOTBALL_DATA_TOKEN = 'test-token';
    // 챔피언십: 이번 시즌 팀 중 하나(5000)는 지난 시즌 프리미어리그 팀 → "강등돼 내려온 팀"
    const plPrev = season(2025, 5000, 38);
    const elcCur = season(2026, 7000, 14);
    for (const m of elcCur.matches) for (const side of ['homeTeam', 'awayTeam'] as const) if (m[side].id === 7000) m[side] = { ...m[side], id: 5000 };
    const calls: string[] = [];
    const orig = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      const u = String(url);
      calls.push(u);
      const code = u.split('/competitions/')[1].split('/')[0];
      const isPrev = u.includes('season=2025');
      if (opts.blocked?.includes(code)) return new Response('{}', { status: 403 });
      if (isPrev && opts.prevBlocked) return new Response('{}', { status: 403 });
      if (code === 'PL') return new Response(JSON.stringify(isPrev ? plPrev : season(2026, 5000, 14)), { status: 200 });
      if (code === 'ELC') return new Response(JSON.stringify(isPrev ? season(2025, 7000, 38) : elcCur), { status: 200 });
      const base = 1000 + ['PD', 'BL1', 'SA', 'FL1', 'DED', 'PPL'].indexOf(code) * 300;
      return new Response(JSON.stringify(season(isPrev ? 2025 : 2026, base, isPrev ? 38 : 14)), { status: 200 });
    }) as any;
    try {
      const { updateData } = await import('../scripts/update-data');
      const rs = await updateData();
      const read = (f: string) => JSON.parse(rf(pj(dir, 'data', f), 'utf8'));
      return { rs, read, calls };
    } finally {
      globalThis.fetch = orig;
    }
  }

  it('8개 리그 저장 + 리그 목록 파일', async () => {
    const { rs, read } = await run();
    expect(rs.filter((r) => r.ok).map((r) => r.code)).toEqual(['PL', 'PD', 'BL1', 'SA', 'FL1', 'DED', 'PPL', 'ELC']);
    expect(Object.keys(read('leagues.json'))).toHaveLength(8);
    expect(read('PD.json').code).toBe('PD');
    expect(read('PL.json').priorSeason).toBe('2025-26');
  });

  it('챔피언십: 프리미어리그에서 내려온 팀은 강한 전력으로 출발', async () => {
    const { read } = await run();
    const elc = read('ELC.json');
    expect(elc.prior[5000].relegated).toBe(true);
    const others = Object.entries(elc.prior).filter(([id]) => id !== '5000').map(([, v]: any) => v.att);
    expect(elc.prior[5000].att).toBeGreaterThan(Math.min(...others));
  });

  it('한 리그가 막혀도 나머지는 정상', async () => {
    const { rs, read } = await run({ blocked: ['DED'] });
    expect(rs.find((r) => r.code === 'DED')!.ok).toBe(false);
    expect(rs.filter((r) => r.ok)).toHaveLength(7);
    expect(read('leagues.json').DED).toBeUndefined();
  });

  it('지난 시즌이 막혀 있어도 이번 시즌만으로 저장', async () => {
    const { rs, read } = await run({ prevBlocked: true });
    expect(read('PL.json').prior).toBeUndefined();
    expect(rs.find((r) => r.code === 'PL')!.message).toContain('이번 시즌 기록만으로');
  });

  it('지난 시즌 데이터는 한 번 받으면 다시 받지 않음 (캐시) → 두 번째부터 요청 8번', async () => {
    const cacheDir = pj(mkdtempSync(pj(tmpdir(), 'epl-')), 'cache');
    const first = await run({ cacheDir });
    const second = await run({ cacheDir });
    expect(first.calls.filter((u) => u.includes('season=2025')).length).toBe(8);
    expect(second.calls.filter((u) => u.includes('season=2025'))).toHaveLength(0);
    expect(second.calls).toHaveLength(8);
  });
});

describe('리그 설정', () => {
  it('구간 확률 합', async () => {
    // @ts-ignore
    const { sumPos, LEAGUES } = await import('../public/leagues.js');
    expect(sumPos([0.5, 0.3, 0.2], 1, 2)).toBeCloseTo(0.8, 9);
    expect(sumPos([0.5, 0.3, 0.2], 3, 9)).toBeCloseTo(0.2, 9);
    expect(LEAGUES.map((l: any) => l.code)).toEqual(['PL', 'PD', 'BL1', 'SA', 'FL1', 'DED', 'PPL', 'ELC']);
  });
});
