// POST /api/transfer — 기록 옮기기 (회원가입 없이 6자리 코드 · QR로 다른 기기에 옮김)
//   { action: 'make', data }  → 기록을 24시간 맡아 두고 { code, expiresAt }
//   { action: 'take', code }  → 맡긴 기록을 돌려주고 바로 지움 { data }
// 코드를 주소에 남기지 않으려고 둘 다 POST로 받음. 기록은 보호자가 누른 때에만 오고, 받아 가면 곧바로 지움
import { randomInt } from 'node:crypto';
import { sbSelect, sbInsert, sbDelete } from '../lib/supabase.js';
import { getClientIp, readBody } from '../lib/request.js';

const TABLE = 'ssuk_transfer';
const MISSES = 'ssuk_transfer_misses';
const KEEP_MS = 24 * 3600000;
const MAX_BYTES = 4_000_000;     // Vercel 함수가 받는 본문은 4.5MB까지 (사진 카드가 많아도 이 안에 들어옴)
const MAKE_PER_HOUR = 10;        // 같은 IP에서 1시간에 만들 수 있는 코드 수
const MISS_PER_HOUR = 10;        // 같은 IP에서 1시간에 틀릴 수 있는 횟수 (코드 맞히기 막기)

const hourAgo = () => new Date(Date.now() - 3600000).toISOString();

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST만 돼요.' });
    return;
  }
  try {
    const body = readBody(req);
    const ip = getClientIp(req);
    const now = new Date().toISOString();

    if (body.action === 'make') {
      const data = typeof body.data === 'string' ? body.data : '';
      if (!data || data.length > MAX_BYTES) {
        res.status(400).json({ error: data ? '기록이 너무 커요. 우리 집 사진 카드를 조금 줄이거나 파일로 저장해 주세요.' : '옮길 기록이 없어요.' });
        return;
      }
      try {
        const parsed = JSON.parse(data);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('kind');
      } catch {
        res.status(400).json({ error: '기록을 읽지 못했어요.' });
        return;
      }
      // 시간이 지난 코드는 여기서 함께 지움 (따로 도는 작업 없이)
      await sbDelete(TABLE, { expires_at: `lt.${now}` });
      await sbDelete(MISSES, { created_at: `lt.${new Date(Date.now() - KEEP_MS).toISOString()}` });
      if (ip) {
        const recent = await sbSelect(TABLE, { select: 'code', ip_address: `eq.${ip}`, created_at: `gte.${hourAgo()}` });
        if (recent.length >= MAKE_PER_HOUR) {
          res.status(429).json({ error: '조금 뒤에 다시 해 주세요.' });
          return;
        }
      }
      const expiresAt = new Date(Date.now() + KEEP_MS).toISOString();
      for (let tries = 0; tries < 6; tries++) {
        const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
        try {
          await sbInsert(TABLE, { code, data, ip_address: ip, expires_at: expiresAt });
          res.status(201).json({ code, expiresAt });
          return;
        } catch (e) {
          if (!/ 409 /.test(e.message)) throw e; // 이미 쓰는 코드면 다른 번호로
        }
      }
      throw new Error('코드 만들기 실패');
    }

    if (body.action === 'take') {
      const code = String(body.code ?? '').replace(/\D/g, '');
      if (code.length !== 6) {
        res.status(400).json({ error: '숫자 6자리를 넣어 주세요.' });
        return;
      }
      if (ip) {
        const misses = await sbSelect(MISSES, { select: 'id', ip_address: `eq.${ip}`, created_at: `gte.${hourAgo()}` });
        if (misses.length >= MISS_PER_HOUR) {
          res.status(429).json({ error: '여러 번 틀려서 잠시 막혔어요. 1시간 뒤에 다시 해 주세요.' });
          return;
        }
      }
      const rows = await sbSelect(TABLE, { select: 'data', code: `eq.${code}`, expires_at: `gt.${now}` });
      if (!rows.length) {
        await sbInsert(MISSES, { ip_address: ip });
        res.status(404).json({ error: '맞는 코드가 없어요. 숫자를 다시 확인해 주세요. (코드는 24시간 안에 한 번만 쓸 수 있어요)' });
        return;
      }
      await sbDelete(TABLE, { code: `eq.${code}` });
      res.status(200).json({ data: rows[0].data });
      return;
    }

    res.status(400).json({ error: '알 수 없는 요청이에요.' });
  } catch (e) {
    // 누구나 부르는 주소라 서버 오류 내용은 보여 주지 않고 기록만 남김
    console.error('transfer', e.message);
    res.status(500).json({ error: '잠시 뒤 다시 해 주세요.' });
  }
}
