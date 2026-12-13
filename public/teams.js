// 한국어 팀 이름과 대표 색
// - 구단 엠블럼은 상표라서 쓰지 않고, 색 점으로만 구분합니다.
// - 이름은 football-data.org 의 팀 이름(영어)에 아래 단어가 들어 있으면 한국어로 바꿉니다. 긴 단어부터 확인.
// - 목록에 없는 팀은 영어 이름 그대로 나옵니다. 여기에 한 줄 추가하면 한국어로 바뀌어요.

// [찾을 단어(소문자), 한국어 이름, 색(없으면 자동)]
const NAMES = [
  // 잉글랜드
  ['arsenal', '아스널', '#EF0107'], ['aston villa', '아스톤 빌라', '#670E36'], ['bournemouth', '본머스', '#DA291C'],
  ['brentford', '브렌트퍼드', '#E30613'], ['brighton', '브라이턴', '#0057B8'], ['burnley', '번리', '#6C1D45'],
  ['chelsea', '첼시', '#034694'], ['coventry', '코번트리', '#59CBE8'], ['crystal palace', '크리스털 팰리스', '#1B458F'],
  ['everton', '에버턴', '#003399'], ['fulham', '풀럼', '#CCCCCC'], ['hull', '헐 시티', '#F18A01'],
  ['ipswich', '입스위치', '#3A64A3'], ['leeds', '리즈', '#FFCD00'], ['leicester', '레스터', '#003090'],
  ['liverpool', '리버풀', '#C8102E'], ['luton', '루턴', '#F78F1E'], ['manchester city', '맨시티', '#6CABDD'],
  ['manchester united', '맨유', '#DA291C'], ['middlesbrough', '미들즈브러', '#E11B22'], ['newcastle', '뉴캐슬', '#241F20'],
  ['norwich', '노리치', '#00A650'], ['nottingham', '노팅엄', '#DD0000'], ['sheffield united', '셰필드 Utd', '#EE2737'],
  ['sheffield wednesday', '셰필드 웬즈데이', '#4169E1'], ['southampton', '사우샘프턴', '#D71920'], ['stoke', '스토크', '#E03A3E'],
  ['sunderland', '선덜랜드', '#EB172B'], ['swansea', '스완지', '#121212'], ['tottenham', '토트넘', '#132257'],
  ['watford', '왓퍼드', '#FBEE23'], ['west bromwich', '웨스트브롬', '#122F67'], ['west ham', '웨스트햄', '#7A263A'],
  ['wolverhampton', '울버햄튼', '#FDB913'], ['bristol city', '브리스톨 시티', '#E21A23'], ['millwall', '밀월', '#001D5E'],
  ['preston', '프레스턴', '#FFFFFF'], ['queens park rangers', 'QPR', '#1D5BA4'], ['blackburn', '블랙번', '#009EE0'],
  ['derby', '더비', '#FFFFFF'], ['portsmouth', '포츠머스', '#001489'], ['oxford', '옥스퍼드', '#FFF200'],
  ['plymouth', '플리머스', '#00553F'], ['cardiff', '카디프', '#0070B5'], ['charlton', '찰턴', '#D4021D'],
  ['wrexham', '렉섬', '#D71920'], ['birmingham', '버밍엄', '#0000FF'], ['wigan', '위건', '#1D59AF'],
  ['bolton', '볼턴', '#263C7E'], ['reading', '레딩', '#004494'], ['huddersfield', '허더스필드', '#0E63AD'],
  ['rotherham', '로더럼', '#E41B17'], ['barnsley', '반즐리', '#D71920'], ['blackpool', '블랙풀', '#F68712'],
  ['peterborough', '피터버러', '#0057B8'], ['stockport', '스톡포트', '#0055A4'],
  // 스페인
  ['real madrid', '레알 마드리드', '#FEBE10'], ['barcelona', '바르셀로나', '#A50044'], ['barça', '바르셀로나', '#A50044'],
  ['atlético de madrid', 'AT 마드리드', '#CB3524'], ['atletico madrid', 'AT 마드리드', '#CB3524'], ['atleti', 'AT 마드리드', '#CB3524'],
  ['athletic club', '아틀레틱 빌바오', '#EE2523'], ['real sociedad', '레알 소시에다드', '#0067B1'], ['real betis', '레알 베티스', '#0BB363'],
  ['villarreal', '비야레알', '#FFE667'], ['valencia', '발렌시아', '#EE3524'], ['sevilla', '세비야', '#D81E05'],
  ['celta', '셀타 비고', '#8AC3EE'], ['getafe', '헤타페', '#005999'], ['osasuna', '오사수나', '#D91A21'],
  ['girona', '지로나', '#CD2534'], ['rayo vallecano', '라요 바예카노', '#E53027'], ['mallorca', '마요르카', '#E20613'],
  ['alavés', '알라베스', '#0761AF'], ['alaves', '알라베스', '#0761AF'], ['espanyol', '에스파뇰', '#007FC8'],
  ['las palmas', '라스팔마스', '#FFE400'], ['leganés', '레가네스', '#0F4FA8'], ['leganes', '레가네스', '#0F4FA8'],
  ['valladolid', '바야돌리드', '#921B88'], ['elche', '엘체', '#05642C'], ['levante', '레반테', '#B4053F'],
  ['oviedo', '오비에도', '#0033A0'], ['cádiz', '카디스', '#FDE607'], ['cadiz', '카디스', '#FDE607'],
  ['granada', '그라나다', '#C8102E'], ['almería', '알메리아', '#EE1119'], ['almeria', '알메리아', '#EE1119'],
  ['racing santander', '라싱 산탄데르', '#00965E'], ['coruña', '데포르티보', '#0067B1'], ['coruna', '데포르티보', '#0067B1'], ['gijón', '스포르팅 히혼', '#D7182A'],
  ['málaga', '말라가', '#0090D0'], ['malaga', '말라가', '#0090D0'], ['eibar', '에이바르', '#0B2C6E'],
  ['zaragoza', '사라고사', '#003DA5'], ['huesca', '우에스카', '#0A2241'],
  // 이탈리아
  ['internazionale', '인테르', '#0068A8'], ['inter ', '인테르', '#0068A8'], ['ac milan', 'AC 밀란', '#FB090B'],
  ['juventus', '유벤투스', '#000000'], ['napoli', '나폴리', '#12A0D7'], ['as roma', '로마', '#8E1F2F'], ['roma', '로마', '#8E1F2F'],
  ['lazio', '라치오', '#87D8F7'], ['atalanta', '아탈란타', '#1E71B8'], ['fiorentina', '피오렌티나', '#482E92'],
  ['bologna', '볼로냐', '#1A2F48'], ['torino', '토리노', '#881F19'], ['udinese', '우디네세', '#7F7F7F'],
  ['genoa', '제노아', '#AD0E20'], ['cagliari', '칼리아리', '#002350'], ['lecce', '레체', '#FFD700'],
  ['verona', '베로나', '#FFD200'], ['parma', '파르마', '#FFD100'], ['como', '코모', '#003E7E'],
  ['empoli', '엠폴리', '#0062B1'], ['monza', '몬차', '#E30613'], ['venezia', '베네치아', '#F48B1F'],
  ['sassuolo', '사수올로', '#00A752'], ['pisa', '피사', '#002F6C'], ['cremonese', '크레모네세', '#E1001A'],
  ['salernitana', '살레르니타나', '#8B1A1A'], ['frosinone', '프로시노네', '#FFE500'], ['sampdoria', '삼프도리아', '#1B5497'],
  ['palermo', '팔레르모', '#F4A6C0'], ['spezia', '스페치아', '#FFFFFF'],
  // 독일
  ['bayern', '바이에른 뮌헨', '#DC052D'], ['dortmund', '도르트문트', '#FDE100'], ['leverkusen', '레버쿠젠', '#E32221'],
  ['leipzig', '라이프치히', '#DD0741'], ['stuttgart', '슈투트가르트', '#E32219'], ['frankfurt', '프랑크푸르트', '#E1000F'],
  ['wolfsburg', '볼프스부르크', '#65B32E'], ['freiburg', '프라이부르크', '#E2001A'], ['hoffenheim', '호펜하임', '#1961B5'],
  ['mainz', '마인츠', '#C3141E'], ['gladbach', '묀헨글라트바흐', '#000000'], ['mönchengladbach', '묀헨글라트바흐', '#000000'],
  ['union berlin', '우니온 베를린', '#EB1923'], ['bremen', '브레멘', '#1D9053'], ['augsburg', '아우크스부르크', '#BA3733'],
  ['heidenheim', '하이덴하임', '#E30613'], ['bochum', '보훔', '#005CA9'], ['st. pauli', '장크트파울리', '#624839'],
  ['holstein', '홀슈타인 킬', '#003C8F'], ['köln', '쾰른', '#ED1C24'], ['koln', '쾰른', '#ED1C24'],
  ['hamburger', '함부르크', '#0A3F86'], ['darmstadt', '다름슈타트', '#004E9E'], ['hertha', '헤르타', '#005CA9'],
  ['schalke', '샬케', '#004D9D'], ['düsseldorf', '뒤셀도르프', '#ED1C24'], ['hannover', '하노버', '#00A443'],
  ['paderborn', '파더보른', '#005EA8'], ['elversberg', '엘버스베르크', '#000000'], ['kaiserslautern', '카이저슬라우테른', '#C8102E'],
  ['nürnberg', '뉘른베르크', '#AA1124'], ['karlsruhe', '카를스루에', '#00489D'],
  // 프랑스
  ['paris saint-germain', '파리 생제르맹', '#004170'], ['psg', '파리 생제르맹', '#004170'], ['marseille', '마르세유', '#2FAEE0'],
  ['monaco', '모나코', '#E7222E'], ['lille', '릴', '#E01E13'], ['lyon', '리옹', '#DA0812'], ['nice', '니스', '#C8102E'],
  ['lens', '랑스', '#FFD100'], ['rennais', '렌', '#E13327'], ['rennes', '렌', '#E13327'], ['brest', '브레스트', '#E30613'],
  ['strasbourg', '스트라스부르', '#009FE3'], ['toulouse', '툴루즈', '#6A2C91'], ['nantes', '낭트', '#FCD405'],
  ['reims', '랭스', '#E30613'], ['montpellier', '몽펠리에', '#00A0E1'], ['auxerre', '오세르', '#004C9B'],
  ['angers', '앙제', '#000000'], ['le havre', '르아브르', '#0B3A6E'], ['saint-étienne', '생테티엔', '#009639'],
  ['etienne', '생테티엔', '#009639'], ['lorient', '로리앙', '#F58220'], ['metz', '메스', '#7A0A2E'], ['paris fc', '파리 FC', '#002D62'],
  // 네덜란드
  ['ajax', '아약스', '#D2122E'], ['psv', 'PSV', '#ED1C24'], ['feyenoord', '페예노르트', '#ED1C24'],
  ['alkmaar', 'AZ 알크마르', '#DB0021'], [' az ', 'AZ 알크마르', '#DB0021'], ['twente', '트벤테', '#E2001A'], ['utrecht', '위트레흐트', '#E30613'],
  ['heerenveen', '헤이렌베인', '#0073CF'], ['nijmegen', 'NEC', '#E30613'], [' nec ', 'NEC', '#E30613'], ['go ahead', '고어헤드 이글스', '#FFD700'],
  ['sparta', '스파르타 로테르담', '#E30613'], ['sittard', '포르투나 시타르트', '#FFD100'], ['heracles', '헤라클레스', '#FFFFFF'],
  ['zwolle', '즈볼러', '#1C63B7'], ['groningen', '흐로닝언', '#00A651'], ['willem', '빌럼 2세', '#E30613'],
  ['breda', 'NAC 브레다', '#FFD100'], ['waalwijk', '발베이크', '#FFD100'], ['almere', '알메러', '#E30613'],
  ['excelsior', '엑셀시오르', '#E30613'], ['telstar', '텔스타르', '#FFFFFF'], ['volendam', '폴렌담', '#F58220'],
  ['cambuur', '캄뷔르', '#FFD100'], ['dordrecht', '도르드레흐트', '#E30613'],
  // 포르투갈
  ['benfica', '벤피카', '#E83030'], ['fc porto', '포르투', '#00428C'], ['porto', '포르투', '#00428C'],
  ['sporting clube de portugal', '스포르팅 CP', '#008057'], ['sporting cp', '스포르팅 CP', '#008057'],
  ['braga', '브라가', '#E30613'], ['guimarães', '기마랑이스', '#FFFFFF'], ['guimaraes', '기마랑이스', '#FFFFFF'],
  ['famalicão', '파말리캉', '#1C3F94'], ['famalicao', '파말리캉', '#1C3F94'], ['gil vicente', '질 비센트', '#E30613'],
  ['casa pia', '카사 피아', '#1C3F94'], ['estoril', '에스토릴', '#FFD100'], ['moreirense', '모레이렌스', '#00A651'],
  ['rio ave', '히우 아브', '#00A651'], ['arouca', '아로카', '#FFD100'], ['santa clara', '산타 클라라', '#E30613'],
  ['nacional', '나시오날', '#000000'], ['estrela', '에스트렐라 아마도라', '#E30613'], ['avs', 'AVS', '#E30613'],
  ['tondela', '톤델라', '#FFD100'], ['alverca', '알베르카', '#E30613'], ['boavista', '보아비스타', '#000000'],
  ['farense', '파렌스', '#000000'], ['chaves', '샤베스', '#1C3F94'], ['vizela', '비젤라', '#1C3F94'],
  ['portimonense', '포르티모넨스', '#000000'],
].sort((a, b) => b[0].length - a[0].length);

// 프리미어리그는 3글자 약칭으로도 확인 (이름 표기가 바뀌어도 안전하게)
const BY_TLA = { MCI: 'manchester city', MUN: 'manchester united', NOT: 'nottingham', NFO: 'nottingham', WHU: 'west ham', WOL: 'wolverhampton', BHA: 'brighton', AVL: 'aston villa', CRY: 'crystal palace', TOT: 'tottenham' };

const cache = new Map();
function lookup(t) {
  if (cache.has(t.id)) return cache.get(t.id);
  const hay = ` ${(t.short ?? '').toLowerCase()} | ${(t.name ?? '').toLowerCase()} `;
  let hit = null;
  if (BY_TLA[t.tla]) hit = NAMES.find((n) => n[0] === BY_TLA[t.tla]);
  if (!hit) hit = NAMES.find((n) => hay.includes(n[0]));
  cache.set(t.id, hit);
  return hit;
}

export function teamLabel(t) {
  return lookup(t)?.[1] ?? t.short ?? t.name;
}

const PALETTE = ['#e6194b', '#3cb44b', '#ffe119', '#4363d8', '#f58231', '#911eb4', '#46f0f0', '#f032e6', '#bcf60c', '#fabebe', '#008080', '#e6beff', '#9a6324', '#800000', '#aaffc3', '#808000'];
export function teamColor(t) {
  const c = lookup(t)?.[2];
  if (c) return c;
  let h = 0;
  for (const ch of String(t.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** 한국어 이름이 없는 팀 목록 (데이터 받을 때 안내용) */
export function unmappedTeams(teams) {
  return teams.filter((t) => !lookup(t)).map((t) => t.short ?? t.name);
}
