// 쑥쑥 생각놀이 읽어 주기: 풀잎TTS(Apache-2.0)로 이 기기 안에서 목소리를 만듦 (서버로 보내는 글자 없음)
// app.js가 module worker로 띄움. 화면이 멈추지 않게 합성은 모두 여기서 함.
// 받는 말: {type:'init'} · {type:'speak', id, text, voice, speed, pitch, range} · {type:'cancel', id}
// 보내는 말: {type:'ready'} · {type:'chunk', id, pcm(24kHz Float32Array), last} · {type:'error', id?, message}
import * as ort from './ort.wasm.min.mjs';
import './korean-g2p.js';

const BASE = new URL('./', import.meta.url).href;
let session = null;
let latest = 0;

// .gz 파일을 받아 풀어 줌 (서버가 이미 풀어서 주면 그대로)
async function gunzip(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

async function init() {
  try {
    ort.env.wasm.numThreads = 1; // COOP/COEP 헤더가 없어도 되게
    ort.env.wasm.wasmPaths = BASE;
    const [wasm, model] = await Promise.all([gunzip(BASE + 'ort-wasm-simd-threaded.wasm.gz'), gunzip(BASE + 'model.int8.onnx.gz')]);
    ort.env.wasm.wasmBinary = wasm.buffer;
    session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    postMessage({ type: 'ready' });
  } catch (e) {
    postMessage({ type: 'error', message: String(e?.message || e) });
  }
}

// 모델이 앞뒤에 붙이는 무음을 잘라 냄 (풀잎TTS 예제와 같은 방법)
function trim(x) {
  let a = 0, b = x.length - 1;
  while (a < x.length && Math.abs(x[a]) < 0.008) a++;
  if (a >= x.length) return new Float32Array(0);
  while (b > a && Math.abs(x[b]) < 0.008) b--;
  const out = x.slice(Math.max(0, a - 600), Math.min(x.length, b + 1320));
  const n = Math.min(192, out.length);
  for (let i = 0; i < n; i++) out[out.length - 1 - i] *= i / n;
  return out;
}

// 문장마다 만들어 바로 보냄 → 긴 글도 첫 문장부터 곧바로 읽기 시작
async function speak({ id, text, voice, speed, pitch, range = 1 }) {
  const i64 = (a) => BigInt64Array.from(a, BigInt);
  const f32 = (v) => new ort.Tensor('float32', Float32Array.of(v), [1]);
  const sentences = globalThis.PulipG2P.splitSentences(text);
  for (let i = 0; i < sentences.length; i++) {
    await new Promise((r) => setTimeout(r)); // 그 사이 새 말이 오면 이 말은 버림
    if (id !== latest) return;
    const ph = globalThis.PulipG2P.phonemize(sentences[i]);
    let pcm = new Float32Array(0);
    if (ph.ids.length > 2) {
      const out = await session.run({
        tokens: new ort.Tensor('int64', i64(ph.ids), [1, ph.ids.length]),
        stress: new ort.Tensor('int64', i64(ph.stress), [1, ph.ids.length]),
        voice: new ort.Tensor('int64', i64([voice]), [1]),
        speed: f32(speed),
        pitch_shift: f32(pitch * 0.057762265), // 반음 수 × ln2/12
        pitch_range: f32(range), // 억양 폭: 클수록 생기 있게
      });
      if (id !== latest) return;
      pcm = trim(Float32Array.from(out.audio.data));
    }
    postMessage({ type: 'chunk', id, pcm, last: i === sentences.length - 1 }, [pcm.buffer]);
  }
}

onmessage = ({ data }) => {
  if (data.type === 'init') init();
  else if (data.type === 'cancel') latest = data.id;
  else if (data.type === 'speak') {
    latest = data.id;
    if (!session) { postMessage({ type: 'error', id: data.id, message: 'not ready' }); return; }
    speak(data).catch((e) => postMessage({ type: 'error', id: data.id, message: String(e?.message || e) }));
  }
};
