// football-data.org 에서 프리미어리그 이번 시즌 전체 경기를 받아 public/data/pl.json 으로 저장
// 사용: npm run update-data   (.env 에 FOOTBALL_DATA_TOKEN 필요)
import 'dotenv/config';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
// @ts-ignore 순수 JS 모듈
import { computePrior, normalize } from '../public/sim.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const dataFile = () => process.env.EPL_DATA_FILE ?? join(root, 'public', 'data', 'pl.json');
const cacheDir = () => process.env.EPL_CACHE_DIR ?? join(root, 'cache');

async function api(path: string, token: string) {
  const res = await fetch(`https://api.football-data.org/v4/${path}`, { headers: { 'X-Auth-Token': token } });
  return res;
}

/** 지난 시즌 전체 경기 (한 번 받으면 바뀌지 않으므로 cache/ 에 저장) */
async function previousSeason(startYear: number, token: string): Promise<{ data: any | null; note: string }> {
  const prevYear = startYear - 1;
  const file = join(cacheDir(), `pl-${prevYear}.json`);
  if (existsSync(file)) return { data: JSON.parse(readFileSync(file, 'utf8')), note: '' };
  const res = await api(`competitions/PL/matches?season=${prevYear}`, token);
  if (!res.ok) return { data: null, note: `지난 시즌(${prevYear}) 데이터를 받지 못함 (응답 ${res.status})` };
  const data = normalize(await res.json());
  const finished = data.matches.filter((m: { status: string }) => m.status === 'FT').length;
  if (finished < 300) return { data: null, note: `지난 시즌 데이터가 불완전함 (${finished}경기)` };
  mkdirSync(cacheDir(), { recursive: true });
  writeFileSync(file, JSON.stringify(data));
  return { data, note: '' };
}

export async function updateData(): Promise<{ played: number; total: number; season: string; prior: string }> {
  const token = process.env.FOOTBALL_DATA_TOKEN?.trim();
  if (!token) throw new Error('.env 파일에 FOOTBALL_DATA_TOKEN 이 없습니다. README 의 "API 키 받기"를 보세요.');
  const res = await api('competitions/PL/matches', token);
  if (res.status === 400 || res.status === 403) throw new Error('API 키가 올바르지 않아요. 메일로 받은 키를 .env 에 정확히 붙여넣었는지 확인하세요.');
  if (res.status === 429) throw new Error('요청이 너무 많아요 (무료는 1분에 10번). 1분 뒤 다시 시도하세요.');
  if (!res.ok) throw new Error(`football-data.org 응답 오류 ${res.status}`);
  const data: any = normalize(await res.json());
  if (data.teams.length < 20) throw new Error(`팀이 ${data.teams.length}개뿐입니다. 데이터가 이상해요.`);

  // 지난 시즌 전력을 출발점으로 (실패해도 이번 시즌만으로 계속)
  let priorMsg = '이번 시즌 기록만으로 계산 (지난 시즌 데이터 없음)';
  const startYear = Number(data.season.slice(0, 4));
  try {
    const prev = await previousSeason(startYear, token);
    if (prev.data) {
      data.prior = computePrior(prev.data, data.teams.map((t: { id: number }) => t.id));
      data.priorSeason = prev.data.season;
      const promoted = data.teams.filter((t: { id: number }) => data.prior[t.id].promoted).map((t: { short: string }) => t.short);
      priorMsg = `지난 시즌(${prev.data.season}) 전력 반영 · 승격팀: ${promoted.join(', ') || '없음'}`;
    } else if (prev.note) priorMsg = `${prev.note} → 이번 시즌 기록만으로 계산`;
  } catch (e) {
    priorMsg = `지난 시즌 데이터 오류 (${(e as Error).message}) → 이번 시즌 기록만으로 계산`;
  }

  // 이전에 저장한 데이터보다 종료 경기가 줄었으면 경고 (데이터 제공처 쪽 일시적 오류일 수 있음)
  const playedNow = data.matches.filter((m: { status: string }) => m.status === 'FT').length;
  if (existsSync(dataFile())) {
    try {
      const old = JSON.parse(readFileSync(dataFile(), 'utf8'));
      const playedOld = old.matches.filter((m: { status: string }) => m.status === 'FT').length;
      if (old.season === data.season && playedNow < playedOld) {
        console.warn(`⚠️ 종료 경기 수가 줄었어요 (${playedOld} → ${playedNow}). football-data.org 쪽 일시적 오류일 수 있어요. 잠시 후 다시 받아보세요.`);
      }
    } catch {
      /* 이전 파일이 깨졌으면 무시 */
    }
  }

  mkdirSync(dirname(dataFile()), { recursive: true });
  writeFileSync(dataFile(), JSON.stringify(data));
  return { played: data.matches.filter((m: { status: string }) => m.status === 'FT').length, total: data.matches.length, season: data.season, prior: priorMsg };
}

if (process.argv[1] && fileURLToPath(import.meta.url).endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop()!)) {
  updateData()
    .then((r) => {
      console.log(`✅ ${r.season} 시즌 데이터 저장 완료: ${r.total}경기 중 ${r.played}경기 종료 → public/data/pl.json`);
      console.log(`   모델: ${r.prior}`);
    })
    .catch((e) => {
      console.error('❌', e.message);
      process.exit(1);
    });
}
