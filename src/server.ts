// 내 컴퓨터에서 미리보기용 서버. 켜져 있는 동안 10분마다 경기 결과를 새로 받아옵니다.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize as normPath } from 'node:path';
import { dataFile, updateData } from '../scripts/update-data';
const DATA_FILE = dataFile();

const PORT = Number(process.env.PORT ?? 7800);
const PUBLIC = join(import.meta.dirname, '..', 'public');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

async function refresh() {
  try {
    const r = await updateData();
    console.log(`[${new Date().toLocaleTimeString('ko-KR')}] 데이터 갱신: ${r.played}/${r.total}경기 종료 · ${r.prior}`);
  } catch (e) {
    console.log(`⚠️ 데이터 갱신 실패: ${(e as Error).message}`);
    if (existsSync(DATA_FILE)) console.log('   → 저장돼 있던 데이터로 계속합니다.');
  }
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
  const file = normPath(join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC) || !existsSync(file) || statSync(file).isDirectory()) return res.writeHead(404).end('없는 페이지');
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
  res.end(readFileSync(file));
});

const stale = !existsSync(DATA_FILE) || Date.now() - statSync(DATA_FILE).mtimeMs > 10 * 60_000;
if (stale) await refresh();
if (!existsSync(DATA_FILE)) {
  console.log('\n데이터가 없어서 실행할 수 없어요. .env 의 API 키를 확인한 뒤 다시 실행하세요.');
  process.exit(1);
}
setInterval(refresh, 10 * 60_000);
server.listen(PORT, () => {
  console.log(`\n프리미어리그 시뮬레이터 → http://localhost:${PORT}`);
  console.log('끄려면 Ctrl + C\n');
});
