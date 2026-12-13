// 리그 설정. code 는 football-data.org 대회 코드 (무료 등급에서 받을 수 있는 리그만)
//
// zones (순위 구간, 1부터)
//   top:   두 번째 확률 열 (챔스 또는 승격). options 로 사용자가 바꿀 수 있음 — 리그별 출전권은 해마다 바뀜
//   europa: 그다음 1자리 표시 색 (유로파 등)
//   playoff: 강등 플레이오프 순위 (없으면 null)
//   releg: 직행 강등 팀 수
export const LEAGUES = [
  { code: 'PL', name: '프리미어리그', flag: '🏴', top: { label: '챔스', options: [4, 5], default: 4 }, playoff: null, releg: 3 },
  { code: 'PD', name: '라리가', flag: '🇪🇸', top: { label: '챔스', options: [4, 5], default: 4 }, playoff: null, releg: 3 },
  { code: 'BL1', name: '분데스리가', flag: '🇩🇪', top: { label: '챔스', options: [4, 5], default: 4 }, playoff: 16, releg: 2 },
  { code: 'SA', name: '세리에 A', flag: '🇮🇹', top: { label: '챔스', options: [4, 5], default: 4 }, playoff: null, releg: 3 },
  { code: 'FL1', name: '리그 1', flag: '🇫🇷', top: { label: '챔스', options: [3, 4], default: 3 }, playoff: 16, releg: 2 },
  { code: 'DED', name: '에레디비시', flag: '🇳🇱', top: { label: '챔스', options: [1, 2], default: 2 }, playoff: 16, releg: 2 },
  { code: 'PPL', name: '프리메이라리가', flag: '🇵🇹', top: { label: '챔스', options: [1, 2], default: 2 }, playoff: 16, releg: 2 },
  { code: 'ELC', name: '챔피언십', flag: '🏴', top: { label: '승격', options: [2], default: 2, promotion: true }, playoff: null, releg: 3, playoffUp: [3, 6], above: 'PL' },
];

export const leagueByCode = (code) => LEAGUES.find((l) => l.code === code) ?? LEAGUES[0];

/** 순위 확률 배열에서 구간 합 (from, to 는 1부터, 포함) */
export function sumPos(pos, from, to) {
  let s = 0;
  for (let i = Math.max(1, from); i <= Math.min(pos.length, to); i++) s += pos[i - 1];
  return s;
}
