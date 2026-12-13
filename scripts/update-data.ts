// football-data.org 에서 리그별 이번 시즌 전체 경기를 받아 public/data/<리그코드>.json 으로 저장
// 사용: npm run update-data   (.env 에 FOOTBALL_DATA_TOKEN 필요)
// 무료 등급은 1분에 10번까지라 요청 사이에 간격을 둡니다 (리그 8개 → 1~2분 걸림)
import 'dotenv/config';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
// @ts-ignore 순수 JS 모듈
import { computePrior, normalize } from '../public/sim.js';
// @ts-ignore 순수 JS 모듈
import { LEAGUES } from '../public/leagues.js';
// @ts-ignore 순수 JS 모듈
import { unmappedTeams } from '../public/teams.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const dataDir = () => process.env.EPL_DATA_DIR ?? join(root, 'public', 'data');
const cacheDir = () => process.env.EPL_CACHE_DIR ?? join(root, 'cache');
const delayMs = () => Number(process.env.EPL_API_DELAY_MS ?? 6500);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let lastCall = 0;
async function api(path: string, token: string): Promise<Response> {
  const wait = lastCall + delayMs() - Date.now();
  if (wait > 0) await sleep(wait);
  lastCall = Date.now();
  const res = await fetch(`https://api.football-data.org/v4/${path}`, { headers: { 'X-Auth-Token': token } });
  if (res.status === 429) {
    // 한도 초과: 안내된 시간만큼 쉬고 한 번 더
    const reset = Number(res.headers.get('X-RequestCounter-Reset') ?? 60);
    await sleep((Math.min(reset, 90) + 1) * 1000);
    lastCall = Date.now();
    return fetch(`https://api.football-data.org/v4/${path}`, { headers: { 'X-Auth-Token': token } });
  }
  return res;
}

/** 지난 시즌 전체 경기 (한 번 받으면 바뀌지 않으므로 cache/ 에 저장) */
async function previousSeason(code: string, prevYear: number, token: string): Promise<any | null> {
  const file = join(cacheDir(), `${code}-${prevYear}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const res = await api(`competitions/${code}/matches?season=${prevYear}`, token);
  if (!res.ok) return null;
  const data = normalize(await res.json());
  const finished = data.matches.filter((m: { status: string }) => m.status === 'FT').length;
  if (finished < data.matches.length * 0.9) return null; // 불완전한 시즌
  mkdirSync(cacheDir(), { recursive: true });
  writeFileSync(file, JSON.stringify(data));
  return data;
}

export interface LeagueResult {
  code: string;
  ok: boolean;
  message: string;
  played?: number;
  total?: number;
}

export async function updateData(only?: string[]): Promise<LeagueResult[]> {
  const token = process.env.FOOTBALL_DATA_TOKEN?.trim();
  if (!token) throw new Error('.env 파일에 FOOTBALL_DATA_TOKEN 이 없습니다. README 의 "API 키 받기"를 보세요.');
  mkdirSync(dataDir(), { recursive: true });
  const results: LeagueResult[] = [];
  const prevCache = new Map<string, any>(); // 위 리그 지난 시즌 (챔피언십 강등팀 판별용)
  const leagues = LEAGUES.filter((l: { code: string }) => !only || only.includes(l.code));

  for (const lg of leagues) {
    try {
      const res = await api(`competitions/${lg.code}/matches`, token);
      if (res.status === 400 || res.status === 403) {
        if (res.status === 403 && results.length === 0 && lg.code === 'PL') throw new Error('API 키가 올바르지 않아요. 메일로 받은 키를 정확히 붙여넣었는지 확인하세요.');
        results.push({ code: lg.code, ok: false, message: `받을 수 없음 (응답 ${res.status}) — 무료 등급에 없는 리그일 수 있어요` });
        continue;
      }
      if (!res.ok) {
        results.push({ code: lg.code, ok: false, message: `응답 오류 ${res.status}` });
        continue;
      }
      const data: any = normalize(await res.json());
      if (data.teams.length < 10) {
        results.push({ code: lg.code, ok: false, message: `팀이 ${data.teams.length}개뿐 — 데이터 이상` });
        continue;
      }
      data.code = lg.code;

      // 지난 시즌 전력
      let note = '이번 시즌 기록만으로 계산';
      const prevYear = Number(data.season.slice(0, 4)) - 1;
      const prev = await previousSeason(lg.code, prevYear, token).catch(() => null);
      if (prev) {
        prevCache.set(lg.code, prev);
        let fromAbove = new Set<number>();
        if (lg.above) {
          const abovePrev = prevCache.get(lg.above) ?? (await previousSeason(lg.above, prevYear, token).catch(() => null));
          if (abovePrev) fromAbove = new Set(abovePrev.teams.map((t: { id: number }) => t.id));
        }
        data.prior = computePrior(prev, data.teams.map((t: { id: number }) => t.id), { fromAbove });
        data.priorSeason = prev.season;
        const up = data.teams.filter((t: { id: number }) => data.prior[t.id].promoted).map((t: { short: string }) => t.short);
        const down = data.teams.filter((t: { id: number }) => data.prior[t.id].relegated).map((t: { short: string }) => t.short);
        note = `지난 시즌 전력 반영 · 승격팀 ${up.join(', ') || '없음'}${down.length ? ` · 강등돼 내려온 팀 ${down.join(', ')}` : ''}`;
      }

      // 종료 경기 수가 줄었으면 경고 (데이터 제공처 쪽 일시 오류일 수 있음)
      const file = join(dataDir(), `${lg.code}.json`);
      const played = data.matches.filter((m: { status: string }) => m.status === 'FT').length;
      if (existsSync(file)) {
        try {
          const old = JSON.parse(readFileSync(file, 'utf8'));
          const playedOld = old.matches.filter((m: { status: string }) => m.status === 'FT').length;
          if (old.season === data.season && played < playedOld) note += ` · ⚠️ 종료 경기 수 감소 (${playedOld} → ${played})`;
        } catch {
          /* 무시 */
        }
      }
      const noKo = unmappedTeams(data.teams);
      if (noKo.length) note += ` · 한국어 이름 없음: ${noKo.join(', ')}`;
      writeFileSync(file, JSON.stringify(data));
      results.push({ code: lg.code, ok: true, played, total: data.matches.length, message: note });
    } catch (e) {
      if ((e as Error).message.includes('API 키')) throw e;
      results.push({ code: lg.code, ok: false, message: (e as Error).message });
    }
  }

  // 리그 목록 (화면에서 어떤 리그를 보여줄지)
  const indexFile = join(dataDir(), 'leagues.json');
  let index: Record<string, { season: string; updatedAt: string; played: number; total: number }> = {};
  if (existsSync(indexFile)) {
    try { index = JSON.parse(readFileSync(indexFile, 'utf8')); } catch { index = {}; }
  }
  for (const r of results) {
    if (!r.ok) continue;
    const d = JSON.parse(readFileSync(join(dataDir(), `${r.code}.json`), 'utf8'));
    index[r.code] = { season: d.season, updatedAt: d.updatedAt, played: r.played!, total: r.total! };
  }
  writeFileSync(indexFile, JSON.stringify(index));
  if (!results.some((r) => r.ok)) throw new Error('받은 리그가 하나도 없어요: ' + results.map((r) => `${r.code} ${r.message}`).join(' / '));
  return results;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url).endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop()!);
if (isMain) {
  console.log('리그별 데이터 받는 중... (무료 등급 요청 한도 때문에 1~2분 걸려요)');
  updateData()
    .then((rs) => {
      for (const r of rs) console.log(`${r.ok ? '✅' : '⚠️'} ${r.code}: ${r.ok ? `${r.total}경기 중 ${r.played}경기 종료 · ` : ''}${r.message}`);
    })
    .catch((e) => {
      console.error('❌', e.message);
      process.exit(1);
    });
}
