'use strict';

const TOTAL = 10;
const $app = document.getElementById('app');

const LEVELS = [
  { name: '쉬움' },
  { name: '보통' },
  { name: '어려움' },
];

/* ---------- 유틸 ---------- */
let rng = Math.random;
const rand = (n) => Math.floor(rng() * n);

// 같은 글자(날짜 등)를 넣으면 늘 같은 순서의 난수가 나옴
function seededRng(text) {
  let h = 1779033703 ^ text.length;
  for (const ch of text) {
    h = Math.imul(h ^ ch.charCodeAt(0), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function withRng(seed, fn) {
  const prev = rng;
  rng = seededRng(seed);
  try {
    return fn();
  } finally {
    rng = prev;
  }
}
const pick = (arr) => arr[rand(arr.length)];
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const sample = (arr, k) => shuffle(arr).slice(0, k);
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, k) => from + k);
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false || v == null) continue;
    if (k === 'class') node.className = v;
    else if (k === 'style') node.style.cssText = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid != null && kid !== false) node.append(kid);
  }
  return node;
}

let screenId = 0;
function mount(node) {
  screenId++;
  $app.replaceChildren(node);
  window.scrollTo(0, 0);
  return screenId;
}

/* ---------- 보호자 잠금 ---------- */
// 잠금이 켜져 있으면 버튼을 2초 동안 꾹 눌러야 실행 (아이가 톡톡 누르다 놀이 밖으로 나가지 않게)
// 잠금이 꺼져 있으면 보통 버튼과 같음. 키보드(Enter · Space)는 어른이 쓰는 경우가 많아 바로 실행
const HOLD_MS = 2000;
function holdButton(btn, action) {
  let timer = null;
  const cancel = () => { clearTimeout(timer); timer = null; btn.classList.remove('holding'); };
  btn.addEventListener('click', (e) => {
    if (!settings.parentLock || e.detail === 0) { action(e); return; } // detail 0 = 키보드로 누름
  });
  btn.addEventListener('pointerdown', (e) => {
    if (!settings.parentLock) return;
    e.preventDefault();
    btn.classList.add('holding');
    timer = setTimeout(() => { cancel(); action(e); }, HOLD_MS);
  });
  btn.addEventListener('pointerup', () => {
    if (!settings.parentLock || !timer) return;
    cancel();
    toast('🔒 보호자 잠금 중이에요. 2초 동안 꾹 눌러 주세요');
  });
  btn.addEventListener('pointerleave', () => { if (timer) cancel(); });
  btn.addEventListener('pointercancel', () => { if (timer) cancel(); });
  btn.addEventListener('contextmenu', (e) => { if (settings.parentLock) e.preventDefault(); });
  if (settings.parentLock) { btn.classList.add('lockable'); btn.title = '2초 동안 꾹 누르기'; }
  return btn;
}

/* ---------- 저장 ---------- */
const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  },
};

const settings = {
  sound: store.get('sound', true),
  level: store.get('level', 0), // 처음엔 쉬움부터
  voice: store.get('voice', ''), // 고른 목소리 이름 (없으면 자동)
  pitch: store.get('pitch', 1.1), // 목소리 높이: 높을수록 밝고 어린 느낌 (기본: 보통)
  engine: store.get('engine', 'pulip'), // 목소리: pulip 쑥쑥 목소리(어느 기기나 같음) · device 이 기기 목소리
  rate: store.get('rate', 0.85), // 빠르기 (기본: 조금 느리게 — 천천히 말하면 더 부드럽게 들림)
  coach: store.get('coach', true), // 문제마다 부모 한 문장 (지금 할 말 + 기다릴 시간)
  tips: store.get('tips', true), // 놀이를 시작할 때 보호자 도움말 보이기
  missSound: store.get('missSound', false), // 틀렸을 때 효과음 (소리에 예민한 아이가 많아 기본은 끔)
  autoHint: store.get('autoHint', true), // 한동안 누르지 않으면 정답을 반짝여 도와주기
  choiceN: store.get('choiceN', 0), // 보기 개수: 0 난이도대로 · 2 쉬움 · 3 기본 · 4 도전 (놀이가 되는 범위 안에서만)
  showScore: store.get('showScore', false), // 놀이 중 점수 보이기 (기본은 진행 막대만)
  praise: store.get('praise', 'full'), // 맞혔을 때: full 효과음+말 · voice 말만 · quiet 소리 없이 쑥쑥이만
  praiseVary: store.get('praiseVary', false), // 칭찬 말을 여러 가지로 (기본은 늘 같은 말 = 예측 가능)
  breakEvery: store.get('breakEvery', 0), // 몇 문제마다 쉬는 시간(방울 터뜨리기) — 0이면 끔
  parentLock: store.get('parentLock', false), // 보호자 잠금: 놀이 중 나가기 · 패스, 기록 · 설정 탭을 2초 꾹 눌러야 열림
};

// 목소리 높이 · 빠르기 선택지
const PITCH_OPTIONS = [{ v: 1.1, name: '보통' }, { v: 1.4, name: '밝게' }, { v: 1.7, name: '아주 밝게' }];
const RATE_OPTIONS = [{ v: 0.7, name: '느리게' }, { v: 0.85, name: '조금 느리게' }, { v: 1, name: '보통' }];

/* ---------- 소리 ---------- */
// 한국어 음성을 골라 둠 (태블릿에 따라 기본 음성이 영어라 한국어를 이상하게 읽는 경우가 있음)
let koVoice = null;
// 이 기기에 있는 한국어 목소리 목록
function koreanVoices() {
  if (!('speechSynthesis' in window)) return [];
  return speechSynthesis.getVoices().filter((v) => v.lang?.replace('_', '-').toLowerCase().startsWith('ko'));
}
// 고른 목소리 → 없으면 가장 자연스럽고 부드러운 목소리(점수가 높은 것)
// 기기마다 들어 있는 고품질 음성: 엣지 'Natural'(SunHi 등), 아이폰 '향상됨 · 프리미엄'(유나), 구글 한국어
const SOFT_VOICE_HINTS = ['유나', 'yuna', 'sora', 'female', 'heami', 'sunhi', 'jimin', 'seoyeon', 'google 한국'];
function voiceScore(v) {
  const n = v.name.toLowerCase();
  let sc = 0;
  if (/natural|neural|online/.test(n)) sc += 6;
  if (/premium|enhanced|향상|프리미엄/.test(n)) sc += 5;
  if (/sunhi|선희|yuna|유나/.test(n)) sc += 3;
  if (n.includes('google')) sc += 2;
  if (SOFT_VOICE_HINTS.some((h) => n.includes(h))) sc += 1;
  if (/compact|male|injoon|인준|hyunsu/.test(n)) sc -= 3;
  return sc;
}
function pickKoreanVoice() {
  const voices = [...koreanVoices()].sort((a, b) => voiceScore(b) - voiceScore(a));
  koVoice = voices.find((v) => v.name === settings.voice) ?? voices[0] ?? null;
}
if ('speechSynthesis' in window) {
  pickKoreanVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickKoreanVoice);
}

/* 쑥쑥 목소리: 풀잎TTS(Apache-2.0)의 '서리'(차분하고 부드러운 여자 목소리)를 이 기기 안에서 만들어 읽음
   → 어느 기기 · 브라우저에서나 같은 목소리. 서버로 보내는 글자는 없음 (vendor/pulip-1.0.0)
   처음 한 번 약 9.6MB(모델 + 엔진)를 받고 그 뒤로는 저장된 것을 씀.
   받는 동안 · 이 브라우저에서 안 될 때 · 설정에서 '이 기기 목소리'를 고르면 기기 기본 목소리로 읽음 */
const PULIP_BASE = 'vendor/pulip-1.0.0/';
const PULIP_VOICE = 1; // 0 풀잎 · 1 서리 · 2 바람
// 목소리 높이 설정 → [반음, 억양 폭]. 보통도 조금 밝게(+1.5), 억양 폭은 좁혀(0.85) 차분하고 안정감 있게 (2026-12-27 보호자가 고름)
const PULIP_TONE = { 1.1: [1.5, 0.85], 1.4: [2.5, 0.85], 1.7: [3.5, 0.85] };
const PULIP_RATE = 24000;
const PULIP_WAIT_MS = 6000; // 처음 받는 중이면 이만큼 기다렸다가, 그래도 안 되면 기기 목소리로
const pulip = { worker: null, state: 'idle', id: 0, job: null, nodes: [], cache: new Map() };
function pulipSupported() {
  return typeof WebAssembly === 'object' && typeof Worker === 'function' && 'DecompressionStream' in window
    && typeof BigInt64Array === 'function' && !!(window.AudioContext || window.webkitAudioContext);
}
function usePulip() { return settings.engine === 'pulip' && pulip.state !== 'failed' && pulipSupported(); }
function pulipLoad() {
  if (pulip.state !== 'idle' || !usePulip()) return;
  pulip.state = 'loading';
  try {
    pulip.worker = new Worker(PULIP_BASE + 'voice-worker.js', { type: 'module' });
  } catch { pulipFail(); return; }
  pulip.worker.onerror = () => pulipFail();
  pulip.worker.onmessage = ({ data: m }) => {
    const job = pulip.job;
    if (m.type === 'ready') {
      pulip.state = 'ready';
      if (job && !job.sent) { clearTimeout(job.timer); pulipPost(job); }
    } else if (m.type === 'error') {
      if (m.id === undefined) pulipFail();
      else if (job && m.id === job.id && !job.started) { pulip.job = null; deviceSpeak(job.text); }
    } else if (m.type === 'chunk' && job && m.id === job.id) {
      job.pcm.push(m.pcm);
      if (m.last) {
        pulip.cache.set(job.key, job.pcm);
        if (pulip.cache.size > 80) pulip.cache.delete(pulip.cache.keys().next().value);
      }
      pulipPlay(job, m.pcm, m.last);
    }
  };
  pulip.worker.postMessage({ type: 'init' });
}
// 이 브라우저에서 엔진을 못 띄우면 이번 방문 동안은 기기 목소리로
function pulipFail() {
  pulip.state = 'failed';
  try { pulip.worker?.terminate(); } catch {}
  pulip.worker = null;
  const job = pulip.job;
  if (job && !job.started) { clearTimeout(job.timer); pulip.job = null; deviceSpeak(job.text); }
}
function pulipPost(job) {
  job.sent = true;
  pulip.worker.postMessage({ type: 'speak', id: job.id, text: job.text, voice: PULIP_VOICE, speed: settings.rate, pitch: (PULIP_TONE[settings.pitch] ?? PULIP_TONE[1.1])[0], range: (PULIP_TONE[settings.pitch] ?? PULIP_TONE[1.1])[1] });
}
function soundCtx() {
  // 아이폰은 옆면 무음 스위치가 켜져 있으면 웹 소리가 안 나서, 말소리는 들리게 '재생' 소리로 알림 (iOS 16.4+)
  try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch {}
  audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
// 문장마다 받는 대로 이어서 재생 (문장 사이 0.3초 쉼)
function pulipPlay(job, pcm, last) {
  if (pcm.length) {
    const ctx = soundCtx();
    const buf = ctx.createBuffer(1, pcm.length, PULIP_RATE);
    buf.getChannelData(0).set(pcm);
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = 0.9;
    src.buffer = buf;
    src.connect(gain).connect(ctx.destination);
    const t = Math.max(ctx.currentTime + 0.03, job.next || 0);
    src.start(t);
    job.next = t + buf.duration + 0.3;
    job.started = true;
    job.lastSrc = src;
    pulip.nodes.push(src);
  }
  if (!last) return;
  const done = () => { if (pulip.job === job) { clearTimeout(job.guard); pulip.job = null; pulip.nodes = []; ttsState(false); } };
  if (!job.lastSrc) { done(); return; }
  job.lastSrc.onended = done;
  // 화면을 한 번도 안 만져 소리가 잠긴 기기에서는 끝나지 않으므로, 끝날 때쯤 아직 잠겨 있으면 멈춤 (나중에 뒤늦게 나오지 않게)
  job.guard = setTimeout(() => { if (pulip.job === job && audioCtx?.state !== 'running') stopSpeak(); }, (job.next - audioCtx.currentTime) * 1000 + 1500);
}
function pulipSpeak(text) {
  stopSpeak();
  try { soundCtx(); } catch { deviceSpeak(text); return; }
  const job = { id: pulip.id, text, key: `${settings.rate}|${settings.pitch}|${text}`, pcm: [] };
  pulip.job = job;
  ttsState(true);
  const hit = pulip.cache.get(job.key);
  if (hit) { job.sent = true; hit.forEach((p, i) => pulipPlay(job, p, i === hit.length - 1)); return; }
  if (pulip.state === 'ready') { pulipPost(job); return; }
  pulipLoad();
  job.timer = setTimeout(() => { if (pulip.job === job && !job.sent) { pulip.job = null; deviceSpeak(text); } }, PULIP_WAIT_MS);
}

// force: 말하기 카드처럼 소리 설정과 상관없이 꼭 말해야 할 때
function speak(text, force = false) {
  if (!settings.sound && !force) return;
  // 느낌표는 차분한 말투로, 물결표는 빼서 부드럽게 읽음 (화면 글자는 그대로)
  const t = String(text).replace(/!+/g, '.').replace(/~/g, '');
  if (usePulip()) pulipSpeak(t);
  else { if (pulip.job) stopSpeak(); deviceSpeak(t); }
}

// 기기 기본 목소리로 읽기
function deviceSpeak(text) {
  if (!('speechSynthesis' in window)) { ttsState(false); return; }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ko-KR';
  if (koVoice) u.voice = koVoice;
  u.rate = settings.rate;
  u.pitch = settings.pitch;
  u.volume = 0.9;
  // 읽는 동안 🔊 단추가 ⏹(멈추기)로 바뀌어 반짝임. 끝나거나 멈추면 되돌림
  u.onend = () => ttsState(false);
  u.onerror = (e) => {
    ttsState(false);
    if (['interrupted', 'canceled'].includes(e.error)) return;
    try { sessionStorage.setItem('ttsFailed', '1'); } catch {}
    const p = document.querySelector('.prompt');
    if (p && !document.querySelector('.tts-warn')) p.after(el('p', { class: 'tts-warn', role: 'status' }, ttsWarnText()));
    ttsHelpOnce();
  };
  u.onstart = () => { ttsState(true); try { sessionStorage.removeItem('ttsFailed'); } catch {} };
  clearTimeout(ttsTimer);
  ttsTimer = setTimeout(() => { if (!speechSynthesis.speaking) ttsState(false); }, 3000 + text.length * 260 / settings.rate);
  if (ttsProblem()) ttsHelpOnce();
  // 아이패드에서 음성이 '일시 정지' 상태로 멈춰 있는 경우가 있어 풀어 줌
  speechSynthesis.resume();
  if (speechSynthesis.speaking || speechSynthesis.pending) {
    speechSynthesis.cancel();
    // 일부 안드로이드 태블릿은 취소 직후 바로 말하면 소리가 안 나서 잠깐 쉬었다가 말함
    setTimeout(() => speechSynthesis.speak(u), 80);
  } else {
    speechSynthesis.speak(u);
  }
}

let ttsTimer = 0;
function ttsState(on) {
  document.body.classList.toggle('tts-on', on);
  document.querySelectorAll('.speak-btn').forEach((b) => {
    b.textContent = on ? '⏹' : '🔊';
    b.setAttribute('aria-label', on ? '읽기 멈추기' : '다시 듣기');
  });
}
function stopSpeak() {
  stopVoice();
  pulip.id++;
  if (pulip.job) { clearTimeout(pulip.job.timer); clearTimeout(pulip.job.guard); }
  pulip.job = null;
  for (const n of pulip.nodes) { n.onended = null; try { n.stop(); } catch {} }
  pulip.nodes = [];
  pulip.worker?.postMessage({ type: 'cancel', id: pulip.id });
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  clearTimeout(ttsTimer);
  ttsState(false);
}
// 읽어 주기가 안 되는 이유 (목소리 목록을 아직 못 받았으면 알 수 없어서 null)
function ttsProblem() {
  if (usePulip()) return null;
  if (!('speechSynthesis' in window)) return '이 브라우저는 읽어 주기를 지원하지 않아요. 크롬이나 사파리로 열어 주세요.';
  if (speechSynthesis.getVoices().length && !koreanVoices().length) return '이 기기에 한국어 음성이 없어요. 기기 설정 → 텍스트 음성 변환에서 한국어 음성을 받아 주세요.';
  return null;
}
// 놀이 중에는 한 번만 알려 줌 (같은 창에서 되풀이하지 않게)
function ttsHelpOnce() {
  try { if (sessionStorage.getItem('ttsHelp')) return; sessionStorage.setItem('ttsHelp', '1'); } catch {}
  toast(`🔇 ${ttsProblem() ?? '말소리가 나지 않았어요. 무음 모드를 끄고 볼륨을 올려 주세요.'}`);
}
function isSpeaking() {
  return !!pulip.job || ('speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending));
}
// 🔊 단추: 읽는 중이면 멈추고, 아니면 다시 읽음. 소리가 꺼져 있거나 안 되는 기기면 이유를 알려 줌
function speakToggle(text) {
  if (isSpeaking()) { stopSpeak(); return; }
  if (!settings.sound) { toast('🔇 소리가 꺼져 있어요. 설정 → 🔊 소리를 켜 주세요.'); return; }
  const problem = ttsProblem();
  if (problem) { toast(`🔇 ${problem}`); return; }
  speak(text);
}

// 태블릿·휴대폰은 화면을 한 번 만진 뒤에야 소리를 낼 수 있어서, 첫 터치 때 소리를 켜 둠
function unlockSound() {
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {}
  if (settings.sound) pulipLoad(); // 쑥쑥 목소리를 미리 받아 둠
  if ('speechSynthesis' in window && settings.sound) {
    const silent = new SpeechSynthesisUtterance(' ');
    silent.volume = 0;
    speechSynthesis.speak(silent);
  }
}
document.addEventListener('pointerdown', unlockSound, { once: true, capture: true });

let audioCtx;
function tone(freqs, dur = 0.14) {
  if (!settings.sound) return;
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    freqs.forEach((f, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const t = audioCtx.currentTime + i * dur;
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  } catch {}
}

/* ---------- 실사 사진 ---------- */
// 사진이 있는 그림은 사진으로 보여 줌 (photos/이름.jpg, 출처는 photos/CREDITS.md)
// 사진이 아직 없는 그림은 지금처럼 그림 글자로
const PHOTOS = {
  '🍎': 'apple', '🍌': 'banana', '🐸': 'frog', '🐳': 'whale', '🍇': 'grapes', '🌸': 'flower', '🥕': 'carrot',
  '🚗': 'car', '🎈': 'balloon', '🦋': 'butterfly', '✈️': 'airplane', '🐶': 'dog', '🍯': 'honey', '🥛': 'milk',
  '✏️': 'pencil', '🪥': 'toothbrush', '📒': 'notebook', '🐝': 'bee', '🐥': 'chick',
  '🐄': 'cow', '🥚': 'egg', '🐘': 'elephant', '🥅': 'goal', '☂️': 'umbrella',
  // 기분 알기 얼굴 (실제 얼굴 사진이 사람 얼굴로 더 잘 이어짐)
  '😄': 'face_happy', '😭': 'face_sad', '😡': 'face_angry', '😱': 'face_scared',
  '🐱': 'cat', '🐷': 'pig', '🐰': 'rabbit', '⚽': 'ball', '🚌': 'bus', '🍓': 'strawberry', '🐧': 'penguin', '🦒': 'giraffe',
  '🧸': 'teddy', '🍉': 'watermelon', '🍊': 'orange', '🚲': 'bicycle', '🐟': 'fish', '🍚': 'rice', '🍪': 'cookie',
};

// 한 낱말에 사진 여러 장 (다중 예시: 그 사진 한 장이 아니라 '사과'라는 개념을 익히도록)
// 파일: 이름.jpg, 이름_2.jpg, 이름_3.jpg … 한 문제 안에서는 같은 사진, 문제가 바뀌면 다시 고름
// 사진을 바꾸면 올림 (사진은 하루 동안 저장해 두고 써서, 이름이 같으면 예전 사진이 보일 수 있음)
const PHOTO_VER = 4;
const PHOTO_VARIANTS = { apple: 3, banana: 3, dog: 3, car: 3, butterfly: 3, flower: 3, balloon: 2, elephant: 2, airplane: 2, chick: 2, ball: 3, bee: 2, bicycle: 2, bus: 3, carrot: 3, cat: 3, cookie: 2, frog: 3, giraffe: 3, grapes: 2, orange: 3, penguin: 3, rabbit: 3, strawberry: 2, teddy: 2, whale: 3 };
let photoPicks = {};
const resetPhotoPicks = () => { photoPicks = {}; };
function photoSrc(name) {
  const n = PHOTO_VARIANTS[name] ?? 1;
  const k = n > 1 ? (photoPicks[name] ??= rand(n)) : 0;
  return `photos/${k ? `${name}_${k + 1}` : name}.jpg?v=${PHOTO_VER}`;
}

function pic(e) {
  const name = PHOTOS[e];
  if (!name) return e;
  return el('img', { class: 'photo', src: photoSrc(name), alt: '', draggable: 'false' });
}

// 그림 여러 개를 함께 보여 줄 때: 모두 사진이 있으면 사진으로, 하나라도 없으면 모두 그림 글자로
// (사진과 그림이 섞이면 모양 차이만 보고 답을 고를 수 있어서)
function photoRenderer(items) {
  return items.every((e) => PHOTOS[e]) ? pic : String;
}

/* ---------- 공통 UI ---------- */
function prompt(text, say = true) {
  if (say) speak(text);
  const node = el('div', { class: 'prompt' },
    el('span', {}, text),
    el('button', { class: 'speak-btn', 'aria-label': '다시 듣기', onclick: () => speakToggle(text) }, '🔊'),
  );
  const warn = ttsWarnText();
  return warn ? el('div', { class: 'prompt-wrap' }, node, el('p', { class: 'tts-warn', role: 'status' }, warn)) : node;
}
// 문제 아래에 늘 보이는 말소리 안내 (소리를 켰는데 읽어 주기가 안 되는 기기 · 소리를 내다 실패한 적이 있을 때)
function ttsWarnText() {
  if (!settings.sound) return null;
  const problem = ttsProblem();
  if (problem) return `🔇 말소리가 안 나요. ${problem}`;
  try { if (sessionStorage.getItem('ttsFailed')) return '🔇 말소리가 안 났어요. 무음 모드를 끄고 볼륨을 올려 주세요. 그래도 안 되면 설정 → 🔈 소리 시험하기'; } catch {}
  return null;
}

/* ---------- 쑥쑥이 (새싹 친구 캐릭터) ---------- */
// 표정: smile(기본 미소) · happy(눈웃음 + 활짝 웃는 입)
// 머리 위 모양 (쑥쑥 마을 꾸미기). 모두 줄기에서 자라난 모습으로 그려서 몸과 하나로 보이게
const MASCOT_TOPS = {
  leaf: `<path d="M50 36 V22" stroke="#4fa86f" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="37" cy="20" rx="14" ry="7.5" fill="#6cc08a" transform="rotate(-28 37 20)"/>
    <ellipse cx="63" cy="20" rx="14" ry="7.5" fill="#4fa86f" transform="rotate(28 63 20)"/>`,
  clover: `<path d="M50 36 V24" stroke="#4fa86f" stroke-width="5" stroke-linecap="round"/>
    <g fill="#6cc08a"><circle cx="42" cy="17" r="8"/><circle cx="58" cy="17" r="8"/></g>
    <g fill="#4fa86f"><circle cx="50" cy="9" r="8"/><circle cx="50" cy="24" r="6"/></g><circle cx="50" cy="17" r="3" fill="#8fd19e"/>`,
  flower: `<path d="M50 36 V18" stroke="#4fa86f" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="41" cy="28" rx="8" ry="4.5" fill="#6cc08a" transform="rotate(-25 41 28)"/>
    <g fill="#f8a9c2"><circle cx="50" cy="6" r="6"/><circle cx="58.5" cy="12" r="6"/><circle cx="55.5" cy="21" r="6"/><circle cx="44.5" cy="21" r="6"/><circle cx="41.5" cy="12" r="6"/></g>
    <circle cx="50" cy="14" r="4.5" fill="#ffd76e"/>`,
  heart: `<path d="M50 36 V24" stroke="#4fa86f" stroke-width="5" stroke-linecap="round"/>
    <path d="M50 27 C38 19 36 8 44 6 C48 5 50 8 50 10 C50 8 52 5 56 6 C64 8 62 19 50 27 Z" fill="#f47c8f"/>
    <ellipse cx="45" cy="11" rx="2.5" ry="1.6" fill="#fff" opacity=".7"/>`,
  star: `<path d="M50 36 V24" stroke="#4fa86f" stroke-width="5" stroke-linecap="round"/>
    <path d="M50 2 L54.7 11.6 L65.2 13.1 L57.6 20.5 L59.4 31 L50 26 L40.6 31 L42.4 20.5 L34.8 13.1 L45.3 11.6 Z" fill="#ffd25c" stroke="#f0b93c" stroke-width="1.5" stroke-linejoin="round"/>`,
  tulip: `<path d="M50 36 V20" stroke="#4fa86f" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="60" cy="28" rx="8" ry="4" fill="#4fa86f" transform="rotate(25 60 28)"/>
    <path d="M40 10 L44 15 L50 6 L56 15 L60 10 L60 18 Q60 26 50 26 Q40 26 40 18 Z" fill="#f6a46b"/>
    <path d="M50 6 L56 15 L60 10 L60 18 Q60 26 50 26 Z" fill="#ef8a5a"/>`,
};

function mascotSvg(mood = 'smile', look = null) {
  const body = look?.color ?? '#a9dea1';
  const top = MASCOT_TOPS[look?.top] ?? MASCOT_TOPS.leaf;
  const ink = '#3b3226';
  const eyes = mood === 'happy'
    ? `<path d="M34 59 Q40 52 46 59" stroke="${ink}" stroke-width="3.6" stroke-linecap="round" fill="none"/>
       <path d="M54 59 Q60 52 66 59" stroke="${ink}" stroke-width="3.6" stroke-linecap="round" fill="none"/>`
    : `<circle cx="40" cy="57" r="4.2" fill="${ink}"/><circle cx="60" cy="57" r="4.2" fill="${ink}"/>
       <circle cx="41.4" cy="55.6" r="1.3" fill="#fff"/><circle cx="61.4" cy="55.6" r="1.3" fill="#fff"/>`;
  const mouth = mood === 'happy'
    ? `<path d="M41 66 Q50 80 59 66 Z" fill="${ink}"/><path d="M45.5 72.5 Q50 77 54.5 72.5 Q50 70 45.5 72.5 Z" fill="#f08a80"/>`
    : `<path d="M43 68 Q50 75 57 68" stroke="${ink}" stroke-width="3.2" stroke-linecap="round" fill="none"/>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    ${top}
    <circle cx="50" cy="62" r="28" fill="${body}"/>
    <ellipse cx="40" cy="45" rx="7" ry="4" fill="#fff" opacity=".35" transform="rotate(-30 40 45)"/>
    <circle cx="32" cy="68" r="4.5" fill="#f4a9a0" opacity=".8"/><circle cx="68" cy="68" r="4.5" fill="#f4a9a0" opacity=".8"/>
    ${eyes}${mouth}
  </svg>`;
}

function mascot(mood, cls = '') {
  const node = el('span', { class: `mascot ${cls}` });
  node.innerHTML = mascotSvg(mood);
  return node;
}

// 정답·패스 등에서 쑥쑥이가 나와서 말해 줌
const FEEDBACK = {
  good: ['happy', '잘했어요!'],
  bad: ['smile', '괜찮아요!'],
  pass: ['smile', '다음 문제!'],
  done: ['happy', '다 찾았어요!'],
};

const PRAISE_WORDS = ['잘했어요!', '멋져요!', '맞았어요!', '최고예요!', '해냈어요!'];
function feedback(kind, done) {
  const [mood, base] = FEEDBACK[kind];
  const happy = kind === 'good' || kind === 'done';
  const text = happy && settings.praiseVary ? pick(PRAISE_WORDS) : base;
  if (happy && settings.praise === 'full') tone([660, 880, 1320]);
  else if (kind === 'bad' && settings.missSound) tone([392, 294], 0.18);
  if (!(happy && settings.praise === 'quiet')) speak(text);
  const overlay = el('div', { class: `feedback ${kind}` },
    el('div', { class: 'fb-icon' }, mascot(mood, 'bounce')),
    el('div', { class: 'fb-text' }, text),
  );
  document.body.append(overlay);
  setTimeout(() => {
    overlay.remove();
    done();
  }, 1100);
}

// 보기 개수별 보기 칸 크기 (적을수록 크게)
const CHOICE_SIZE = { 2: 'clamp(calc(110px * var(--k)), min(36vw, 20vh), calc(150px * var(--k)))', 3: 'clamp(calc(72px * var(--k)), min(27vw, 17vh), calc(112px * var(--k)))', 4: 'clamp(calc(58px * var(--k)), 20vw, calc(96px * var(--k)))' };
const choicesStyle = (count) => `--choice-t:${CHOICE_SIZE[count] ?? CHOICE_SIZE[4]}`;

// 틀린 보기는 흐리게 막고 정답 보기를 반짝여 알려준 뒤 다시 고르게 함
// ('오류 없는 학습': 실패로 끝나지 않고 정답을 직접 눌러 보게)
// 한동안 누르지 않으면 정답을 반짝여 도와줌 (시간 지연 촉구). 힌트를 보고 맞히면 '다시 해서 맞음'으로 셈
const AUTO_HINT_MS = 8000;
function autoHint(ctx, right) {
  if (!settings.autoHint || !right) return;
  ctx.later(() => {
    if (!right.isConnected || right.classList.contains('hint') || right.classList.contains('good')) return;
    right.classList.add('hint');
    ctx.nudge('반짝이는 것을 눌러 볼까요?');
  }, AUTO_HINT_MS);
}

// 1번 틀리면: 누른 보기만 흐리게 하고 "다시 찾아볼까?" (보기가 하나 줄어 고르기 쉬워짐)
// 2번 틀리면(또는 남은 오답이 없으면): 정답 테두리를 은은하게 반짝여 아이가 직접 눌러 끝내게
// 빨간 표시는 쓰지 않음. 힌트를 보고 맞혀도 칭찬은 같고, 기록에만 hintUsed로 남음
const choiceMisses = new WeakMap();
function retryChoice(ctx, wrong, right) {
  const n = (choiceMisses.get(right) ?? 0) + 1;
  choiceMisses.set(right, n);
  wrong.classList.add('tried');
  wrong.disabled = true;
  const box = right.parentElement;
  const wrongLeft = box && box.contains(wrong)
    ? [...box.children].some((b) => b !== right && !b.disabled && !b.classList.contains('tried'))
    : true;
  if (n >= 2 || !wrongLeft) {
    right.classList.add('hint');
    ctx.miss('반짝이는 것을 눌러 볼까요?');
  } else {
    ctx.miss('다시 찾아볼까?');
  }
}

// 문제 그림과 보기를 헷갈리지 않도록 보기 위에 다는 안내
function choiceLabel(count) {
  const word = ['', '한', '두', '세', '네'][count] ?? String(count);
  return el('div', { class: 'choice-label' }, `👇 아래 ${word} 보기에서 골라 보세요`);
}

function miniGrid(cells) {
  return el('div', { class: 'mgrid mini' },
    [...Array(9)].map((_, k) => el('div', { class: `mcell${cells.includes(k) ? ' on' : ''}` })),
  );
}

/* ---------- 3×3 칸 모양 ---------- */
// 칸 번호:  0 1 2 / 3 4 5 / 6 7 8
// 이어진 모양이라 흩어진 칸보다 기억하기 쉬움
const GRID_SHAPES = {
  2: [[0, 1]],
  3: [[0, 1, 2], [0, 3, 4], [0, 4, 8], [0, 1, 4]],
  4: [[2, 5, 7, 8], [0, 1, 2, 4], [0, 1, 3, 4], [1, 2, 3, 4], [0, 2, 4, 6], [0, 3, 6, 7]],
  5: [[0, 2, 4, 6, 8], [1, 3, 4, 5, 7], [0, 3, 6, 7, 8], [0, 1, 2, 4, 7], [0, 1, 2, 3, 6]],
};

// 모양을 무작위로 돌리고 뒤집은 뒤, 3×3 안의 아무 자리에 놓기
function randomShape(count) {
  let pts = pick(GRID_SHAPES[count]).map((k) => [Math.floor(k / 3), k % 3]);
  for (let t = rand(4); t > 0; t--) pts = pts.map(([r, c]) => [c, 2 - r]);
  if (rand(2)) pts = pts.map(([r, c]) => [r, 2 - c]);
  const minR = Math.min(...pts.map((p) => p[0]));
  const minC = Math.min(...pts.map((p) => p[1]));
  pts = pts.map(([r, c]) => [r - minR, c - minC]);
  const offR = rand(3 - Math.max(...pts.map((p) => p[0])));
  const offC = rand(3 - Math.max(...pts.map((p) => p[1])));
  return pts.map(([r, c]) => (r + offR) * 3 + (c + offC)).sort((a, b) => a - b);
}

// 눌러서 칠하는 3×3 판
function paintGrid(size, onChange) {
  const selected = new Set();
  const cells = [...Array(9)].map((_, k) =>
    el('button', { class: 'mcell', 'aria-label': `${k + 1}번 칸`, onclick: () => toggle(k) }));
  function toggle(k) {
    if (selected.has(k)) selected.delete(k);
    else selected.add(k);
    cells[k].classList.toggle('on', selected.has(k));
    cells[k].classList.remove('hint');
    tone([selected.has(k) ? 620 : 440], 0.06);
    onChange(selected);
  }
  return {
    node: el('div', { class: `mgrid ${size}` }, cells),
    cells,
    answer: () => [...selected].sort((a, b) => a - b),
    // 틀렸을 때: 잘못 칠한 칸은 지우고, 빠진 칸은 테두리로 알려줌
    showHint(original) {
      for (const k of [...selected]) {
        if (!original.includes(k)) {
          selected.delete(k);
          cells[k].classList.remove('on');
        }
      }
      original.forEach((k) => cells[k].classList.toggle('hint', !selected.has(k)));
      onChange(selected);
    },
  };
}

function gridReview(rec) {
  return el('div', { class: 'compare' },
    el('div', { class: 'compare-col' }, '원본', miniGrid(rec.original)),
    el('div', { class: 'compare-col' }, '내 답', miniGrid(rec.answer)),
  );
}

/* ---------- 놀이 1: 모양 기억하기 ---------- */
// 단계별 [앞 5문제, 뒤 5문제] 칸 수
const MEMORY_COUNTS = [[2, 3], [3, 3], [3, 4]];

const memoryGame = {
  id: 'memory',
  title: '모양 기억하기',
  desc: '칠해진 모양을 기억해요',
  skill: '작업 기억',
  icon: '🧠',
  color: '#f3d6cf',

  round(i, ctx) {
    const count = MEMORY_COUNTS[ctx.level][i < 5 ? 0 : 1];
    const original = randomShape(count);
    const rec = { original, answer: [] };

    const title = el('div');
    const board = paintGrid('big', (selected) => { doneBtn.disabled = selected.size === 0; });
    board.cells.forEach((c) => { c.disabled = true; });
    const timerFill = el('div', { class: 'timer-fill' });
    const timer = el('div', { class: 'timer' }, timerFill);
    const doneBtn = el('button', { class: 'btn-main', disabled: true, onclick: submit }, '다 했어요');
    doneBtn.hidden = true;
    ctx.stage.append(title, board.node, timer, doneBtn);

    // 1단계: 보여주기
    title.replaceChildren(prompt('잘 보고 기억해요!'));
    original.forEach((k) => board.cells[k].classList.add('on'));
    const showMs = 3000 + count * 700;
    timerFill.style.animationDuration = `${showMs}ms`;
    timer.classList.add('run');

    // 2단계: 따라 칠하기
    ctx.later(() => {
      original.forEach((k) => board.cells[k].classList.remove('on'));
      board.cells.forEach((c) => { c.disabled = false; });
      timer.hidden = true;
      doneBtn.hidden = false;
      title.replaceChildren(prompt('똑같이 칠해 보세요'));
    }, showMs);

    function submit() {
      rec.answer = board.answer();
      if (sameSet(rec.answer, original)) ctx.finish(true);
      else {
        board.showHint(original);
        ctx.miss('반짝이는 칸을 칠해 볼까요?');
      }
    }

    return rec;
  },

  review: gridReview,
};

/* ---------- 놀이: 똑같이 칠하기 ---------- */
const COPY_COUNTS = [[2, 3], [3, 4], [4, 5]];

const copyGame = {
  id: 'copy',
  title: '똑같이 칠하기',
  desc: '보면서 똑같이 칠해요',
  skill: '공간 지각',
  icon: '🎨',
  color: '#f9d9c4',

  round(i, ctx) {
    const original = randomShape(COPY_COUNTS[ctx.level][i < 5 ? 0 : 1]);
    const rec = { original, answer: [] };

    const board = paintGrid('mid', (selected) => { doneBtn.disabled = selected.size === 0; });
    const doneBtn = el('button', { class: 'btn-main', disabled: true, onclick: submit }, '다 했어요');
    ctx.stage.append(
      prompt('왼쪽과 똑같이 칠해요'),
      el('div', { class: 'compare' },
        el('div', { class: 'compare-col' }, '원본',
          el('div', { class: 'mgrid mid' },
            [...Array(9)].map((_, k) => el('div', { class: `mcell${original.includes(k) ? ' on' : ''}` })))),
        el('div', { class: 'compare-col' }, '내 답', board.node)),
      doneBtn,
    );

    function submit() {
      rec.answer = board.answer();
      if (sameSet(rec.answer, original)) ctx.finish(true);
      else {
        board.showHint(original);
        ctx.miss('반짝이는 칸을 칠해 볼까요?');
      }
    }

    return rec;
  },

  review: gridReview,
};

/* ---------- 놀이: 선 따라 긋기 ---------- */
// 네모 테두리 위 점 12개 (4×4 격자의 바깥 줄)
const DOTS = [];
for (let r = 0; r < 4; r++) {
  for (let c = 0; c < 4; c++) {
    if (r === 0 || r === 3 || c === 0 || c === 3) DOTS.push({ r, c });
  }
}
const dotXY = (k) => [30 + DOTS[k].c * 80, 30 + DOTS[k].r * 80];
// 같은 변 위의 두 점은 테두리와 겹치므로 선으로 쓰지 않음
const shareSide = (a, b) => {
  const [p, q] = [DOTS[a], DOTS[b]];
  return (p.r === q.r && (p.r === 0 || p.r === 3)) || (p.c === q.c && (p.c === 0 || p.c === 3));
};
// 쉬운 선: 가로 · 세로 곧은 선과 네모의 두 대각선 (꼭짓점끼리)
const isCorner = (k) => (DOTS[k].r === 0 || DOTS[k].r === 3) && (DOTS[k].c === 0 || DOTS[k].c === 3);
const isStraight = (a, b) => DOTS[a].r === DOTS[b].r || DOTS[a].c === DOTS[b].c || (isCorner(a) && isCorner(b));
const lineKey = ([a, b]) => (a < b ? `${a}-${b}` : `${b}-${a}`);
// 단계별 [앞 5문제, 뒤 5문제] 선 개수
const LINE_COUNTS = [[1, 2], [2, 3], [3, 4]];

function randomLines(n, straightOnly) {
  const lines = [];
  const keys = new Set();
  for (let guard = 0; lines.length < n && guard < 500; guard++) {
    const a = rand(DOTS.length);
    const b = rand(DOTS.length);
    if (a === b || shareSide(a, b) || (straightOnly && !isStraight(a, b))) continue;
    const key = lineKey([a, b]);
    if (keys.has(key)) continue;
    keys.add(key);
    lines.push([a, b]);
  }
  return lines;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs = {}, ...kids) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...kids);
  return node;
}

// 손가락이 점에서 이만큼(보드 좌표) 안에 있으면 그 점을 누른 것으로 봄
const DOT_REACH = 38;

const pathData = (pts) => `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')}`;

function dotBoard(size, drawable = false) {
  const hintLayer = svg('g');
  const lineLayer = svg('g');
  const previewLayer = svg('g');
  const dots = DOTS.map((_, k) => {
    const [x, y] = dotXY(k);
    return svg('g', { class: 'dl-dot' }, svg('circle', { cx: x, cy: y, r: 10, class: 'dl-point' }));
  });
  const node = svg('svg', { viewBox: '0 0 300 300', class: `dl-board ${size}${drawable ? ' drawable' : ''}` },
    svg('rect', { x: 30, y: 30, width: 240, height: 240, class: 'dl-frame' }),
    hintLayer,
    lineLayer,
    previewLayer,
    svg('g', {}, ...dots));
  return {
    node,
    dots,
    draw(lines, kind, layer = lineLayer) {
      layer.replaceChildren(...lines.map(([a, b]) => {
        const [x1, y1] = dotXY(a);
        const [x2, y2] = dotXY(b);
        return svg('line', { x1, y1, x2, y2, class: `dl-line ${kind}` });
      }));
    },
    // 그어야 할 선을 흐린 점선으로 보여줌
    hint(lines) {
      this.draw(lines, 'hint', hintLayer);
    },
    // 손으로 그린 자국을 그대로 그림
    drawPaths(paths, kind) {
      lineLayer.replaceChildren(...paths.map((pts) => svg('path', { d: pathData(pts), class: `dl-line ${kind}` })));
    },
    // 지금 그리고 있는 자국
    livePath(points) {
      previewLayer.replaceChildren(...(points ? [svg('path', { d: pathData(points), class: 'dl-line live' })] : []));
    },
    // 화면 좌표 → 보드 좌표
    toBoard(e) {
      const rect = node.getBoundingClientRect();
      return [(e.clientX - rect.left) * 300 / rect.width, (e.clientY - rect.top) * 300 / rect.height];
    },
    nearest(x, y) {
      let best = null;
      let bestDist = DOT_REACH;
      DOTS.forEach((_, k) => {
        const [dx, dy] = dotXY(k);
        const dist = Math.hypot(dx - x, dy - y);
        if (dist <= bestDist) {
          best = k;
          bestDist = dist;
        }
      });
      return best;
    },
  };
}

const linesGame = {
  id: 'lines',
  title: '선 따라 긋기',
  desc: '점을 이어 똑같이 그려요',
  skill: '시지각 · 소근육',
  icon: '✏️',
  color: '#f5e3c8',

  round(i, ctx) {
    const original = randomLines(LINE_COUNTS[ctx.level][i < 5 ? 0 : 1], ctx.level === 0 && i < 5);
    const rec = { original, answer: [] };
    // 아이가 손으로 그린 선: 그린 자국(points)을 그대로 보여 주고, 채점은 시작 점과 끝 점으로 함
    const strokes = []; // [{ line: [시작 점, 끝 점], points: [[x, y], ...] }]
    let drawing = null; // 지금 그리고 있는 선 { from, points }
    let tapFrom = null; // 톡 누른 첫 점 (다음에 다른 점을 톡 누르면 선이 생김)

    const left = dotBoard('mid');
    left.draw(original, 'orig');
    const right = dotBoard('mid', true);
    const resetBtn = el('button', { class: 'btn-main alt', disabled: true, onclick: reset }, '다시 그리기');
    const doneBtn = el('button', { class: 'btn-main', disabled: true, onclick: submit }, '다 했어요');

    ctx.stage.append(
      prompt('왼쪽과 똑같이 선을 그어요'),
      el('div', { class: 'compare' },
        el('div', { class: 'compare-col' }, '원본', left.node),
        el('div', { class: 'compare-col' }, '내 답', right.node)),
      el('div', { class: 'draw-tip' }, '점에서 점까지 손가락으로 그려요 · 점을 톡, 다른 점을 톡 눌러도 돼요'),
      el('div', { class: 'btn-row' }, resetBtn, doneBtn),
    );

    const canJoin = (a, b) => a != null && b != null && a !== b && !shareSide(a, b);
    const drawnLines = () => strokes.map((st) => st.line);

    function refresh() {
      right.drawPaths(strokes.map((st) => st.points), 'mine');
      right.dots.forEach((d, k) => d.classList.toggle('sel', (drawing?.from ?? tapFrom) === k));
      resetBtn.disabled = strokes.length === 0;
      doneBtn.disabled = strokes.length === 0;
      if (rec.missed) {
        const have = drawnLines().map(lineKey);
        right.hint(original.filter((l) => !have.includes(lineKey(l))));
      }
    }

    right.node.addEventListener('pointerdown', (e) => {
      const k = right.nearest(...right.toBoard(e));
      if (k == null) return;
      e.preventDefault();
      if (tapFrom != null && k !== tapFrom) {
        const from = tapFrom;
        tapFrom = null;
        const key = canJoin(from, k) ? lineKey([from, k]) : null;
        if (key && !strokes.some((st) => lineKey(st.line) === key)) {
          strokes.push({ line: [from, k], points: [dotXY(from), dotXY(k)] });
          tone([760], 0.06);
        }
        refresh();
        return;
      }
      right.node.setPointerCapture(e.pointerId);
      drawing = { from: k, points: [dotXY(k)] };
      tone([600], 0.05);
      refresh();
      right.livePath(drawing.points);
    });

    right.node.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const point = right.toBoard(e);
      const [lx, ly] = drawing.points[drawing.points.length - 1];
      if (Math.hypot(point[0] - lx, point[1] - ly) < 3) return;
      drawing.points.push(point);
      right.livePath(drawing.points);
    });

    right.node.addEventListener('pointerup', (e) => {
      if (!drawing) return;
      const { from, points } = drawing;
      drawing = null;
      right.livePath(null);
      // 다른 점에서 손을 떼면 선이 생기고, 아니면 그린 자국은 사라짐
      const to = right.nearest(...right.toBoard(e));
      // 같은 점에서 떼면(톡) 그 점을 골라 둠
      tapFrom = to === from ? (tapFrom === from ? null : from) : null;
      const key = canJoin(from, to) ? lineKey([from, to]) : null;
      if (key && !strokes.some((st) => lineKey(st.line) === key)) {
        points.push(dotXY(to));
        strokes.push({ line: [from, to], points });
        tone([760], 0.06);
      }
      refresh();
    });

    right.node.addEventListener('pointercancel', () => {
      drawing = null;
      right.livePath(null);
      refresh();
    });

    // 그린 선을 모두 지우고 처음부터 다시
    function reset() {
      strokes.length = 0;
      tapFrom = null;
      tone([440], 0.06);
      refresh();
    }

    function submit() {
      rec.answer = drawnLines();
      const want = original.map(lineKey);
      if (sameSet(rec.answer.map(lineKey), want)) {
        ctx.finish(true);
        return;
      }
      // 잘못 그린 선은 지우고, 빠진 선은 점선으로 알려줌
      for (let k = strokes.length - 1; k >= 0; k--) {
        if (!want.includes(lineKey(strokes[k].line))) strokes.splice(k, 1);
      }
      ctx.miss('점선을 따라 그어 볼까요?');
      refresh();
    }

    return rec;
  },

  review(rec) {
    const board = (lines, kind) => {
      const b = dotBoard('mini');
      b.draw(lines, kind);
      return b.node;
    };
    return el('div', { class: 'compare' },
      el('div', { class: 'compare-col' }, '원본', board(rec.original, 'orig')),
      el('div', { class: 'compare-col' }, '내 답', board(rec.answer, 'mine')),
    );
  },
};

/* ---------- 놀이 2: 규칙 찾기 ---------- */
// 아이가 한눈에 구분하도록 색과 모양이 모두 확실히 다른 그림만 씀
// (빨강 사과 · 노랑 바나나 · 초록 개구리 · 파랑 고래 · 보라 포도 · 분홍 꽃 · 회색 코끼리 · 주황 당근, 모두 실사 사진)
const PATTERN_SETS = [
  ['🍎', '🍌', '🐸', '🐳', '🍇', '🌸', '🐘', '🥕', '🐶', '🐧', '⚽', '🚌'],
];
// 숫자가 같으면 같은 그림
const AB = [0, 1];
const AAB = [0, 0, 1];
const ABB = [0, 1, 1];
const ABC = [0, 1, 2];
// 단계별 · 문제 번호별 규칙
const PATTERN_UNITS = [
  [AB, AB, AB, AB, AB, AB, AB, AB, AB, AB],
  [AB, AB, AB, AB, AB, AB, AAB, ABB, AAB, ABB],
  [AB, AB, AB, AAB, ABB, AAB, ABB, ABC, AAB, ABC],
];
// 단계별 보기 개수
const PATTERN_CHOICES = [2, 3, 3];
// 규칙 길이별 묶음 수: 규칙을 보여주는 묶음 1개 + 빈칸이 있는 묶음 1개 (한눈에 보이도록 최소로)
const PATTERN_GROUPS = { 2: 2, 3: 2 };
const PATTERN_TILE = {
  2: 'clamp(calc(100px * var(--k)), min(33vw, 17vh), calc(136px * var(--k)))',
  3: 'clamp(calc(84px * var(--k)), min(26vw, 14vh), calc(104px * var(--k)))',
};

function patternBoard(seq, unitLen, blankTile, tileSize) {
  const groups = [];
  for (let g = 0; g < seq.length / unitLen; g++) {
    groups.push(el('div', { class: 'pgroup' },
      seq.slice(g * unitLen, (g + 1) * unitLen).map((item, k) => {
        const idx = g * unitLen + k;
        return idx === blankTile.index ? blankTile.node : el('div', { class: 'tile' }, pic(item));
      })));
  }
  // 그림을 크게 보여주려고 한 줄에 한 묶음씩
  const cols = 1;
  return el('div', { class: 'pgroups', style: `--t:${tileSize};grid-template-columns:repeat(${cols},auto)` }, groups);
}

const patternGame = {
  id: 'pattern',
  title: '규칙 찾기',
  desc: '빈칸에 들어갈 것은?',
  skill: '패턴 인식',
  icon: '🍎',
  color: '#fbe6b8',

  round(i, ctx) {
    const shape = PATTERN_UNITS[ctx.level][i % TOTAL];
    const set = pick(PATTERN_SETS);
    const kinds = sample(set, Math.max(...shape) + 1);
    const unit = shape.map((k) => kinds[k]);
    const seq = Array.from({ length: PATTERN_GROUPS[unit.length] }, () => unit).flat();
    // 첫 묶음은 규칙을 보여주기 위해 비워두지 않음
    const blank = unit.length + rand(seq.length - unit.length);
    const answer = seq[blank];
    const choiceCount = levelChoices(PATTERN_CHOICES, ctx, i);
    const choices = shuffle([
      answer,
      ...shuffle(kinds.filter((k) => k !== answer)),
      ...sample(set.filter((x) => !kinds.includes(x)), choiceCount),
    ].slice(0, choiceCount));
    const rec = { seq, unitLen: unit.length, blank, answer, chosen: null };

    const blankNode = el('div', { class: 'tile blank' }, '?');
    const board = patternBoard(seq, unit.length, { index: blank, node: blankNode }, PATTERN_TILE[unit.length]);
    const buttons = choices.map((c) => el('button', { class: 'tile choice', 'aria-label': c, onclick: () => choose(c) }, pic(c)));
    const choiceRow = el('div', { class: 'choices', style: choicesStyle(choices.length) }, buttons);

    ctx.stage.append(prompt('빈칸에 들어갈 것은?'), board, choiceLabel(choices.length), choiceRow);

    autoHint(ctx, buttons[choices.indexOf(answer)]);
    function choose(c) {
      if (c !== answer) {
        retryChoice(ctx, buttons[choices.indexOf(c)], buttons[choices.indexOf(answer)]);
        return;
      }
      rec.chosen = c;
      blankNode.replaceChildren(pic(c));
      blankNode.className = 'tile pop good';
      ctx.finish(true);
    }

    return rec;
  },

  review(rec) {
    const ok = rec.chosen === rec.answer;
    const blankNode = el('div', { class: `tile ${rec.chosen == null ? 'blank' : ok ? 'good' : 'bad'}` }, rec.chosen == null ? '?' : pic(rec.chosen));
    return el('div', {},
      patternBoard(rec.seq, rec.unitLen, { index: rec.blank, node: blankNode }, rec.unitLen === 2 ? '40px' : '30px'),
      ok ? null : el('div', { class: 'review-note answer-note' }, '정답: ', pic(rec.answer)),
    );
  },
};

/* ---------- 놀이 3: 몇 개일까? ---------- */
const COUNT_ITEMS = ['🍎', '🐥', '⭐', '🎈', '🐳', '🌸', '🚗', '🦋', '⚽', '🐧', '🍓', '🐟'];
// 단계별 [앞 5문제, 뒤 5문제] 개수 범위
const COUNT_RANGES = [
  [[1, 3], [1, 4]],
  [[1, 4], [2, 5]],
  [[2, 6], [3, 8]],
];

const countGame = {
  id: 'count',
  title: '몇 개일까?',
  desc: '하나, 둘, 셋… 세어 봐요',
  skill: '수 감각',
  icon: '🔢',
  color: '#cfe6f3',

  round(i, ctx) {
    const [lo, hi] = COUNT_RANGES[ctx.level][i < 5 ? 0 : 1];
    const n = lo + rand(hi - lo + 1);
    const emoji = pick(COUNT_ITEMS);
    const near = shuffle([n - 2, n - 1, n + 1, n + 2].filter((x) => x >= 1 && x <= 12));
    const choices = [n, near[0], near[1]].sort((a, b) => a - b);
    const rec = { emoji, n, chosen: null };

    // 4×3 칸 중 무작위 위치에 흩어 놓기
    const slots = sample([...Array(12).keys()], n);
    const board = el('div', { class: 'count-board' },
      slots.map((s, k) => {
        // 조금만 흔들어서 자연스럽게 (그림끼리 겹치면 세기 어려워서 칸 안에서만)
        const left = ((s % 4) + 0.5) / 4 * 100 + (Math.random() * 4 - 2);
        const top = (Math.floor(s / 4) + 0.5) / 3 * 100 + (Math.random() * 6 - 3);
        return el('div', { class: 'count-item', style: `left:${left}%;top:${top}%` },
          el('span', { style: `animation-delay:${k * 0.06}s` }, pic(emoji)));
      }));

    const buttons = choices.map((c) =>
      el('button', { class: 'num-btn', onclick: () => choose(c, buttons[choices.indexOf(c)]) }, String(c)));

    ctx.stage.append(prompt('몇 개일까요?', false), board, choiceLabel(choices.length),
      el('div', { class: 'num-choices' }, buttons));
    speak('몇 개일까요?');

    autoHint(ctx, buttons[choices.indexOf(n)]);
    function choose(c, btn) {
      if (c !== n) {
        retryChoice(ctx, btn, buttons[choices.indexOf(n)]);
        return;
      }
      rec.chosen = c;
      btn.classList.add('good');
      ctx.finish(true);
    }

    return rec;
  },

  review(rec) {
    return el('div', {},
      el('div', { class: 'review-items' }, range(1, rec.n).map(() => pic(rec.emoji))),
      el('div', { class: 'review-note' }, `정답 ${rec.n}개 · 내 답 ${rec.chosen == null ? '-' : `${rec.chosen}개`}`),
    );
  },
};

/* ---------- 놀이 4: 다른 하나 찾기 ---------- */
// 쉬운 짝: 종류도 색도 모양도 완전히 다름 / 어려운 짝: 같은 종류(과일끼리 · 동물끼리)지만 모양이 확실히 다름
// 색만 다르거나(🍎/🍏, ❤️/💙) 모양이 거의 같은(🚗/🚕, 🐻/🐼) 짝은 쓰지 않음 — 미묘한 차이로 어렵게 하지 않기
const ODD_EASY = [
  ['🍎', '🍌'], ['🐸', '🐷'], ['🚗', '🌳'], ['⭐', '🐳'], ['🍇', '🥕'], ['⚽', '🎈'],
  ['🐘', '🌸'], ['🐧', '🌻'], ['✈️', '🍉'], ['🦒', '☂️'], ['🚌', '🐙'], ['🦋', '🍄'],
];
const ODD_HARD = [
  ['🍌', '🍇'], ['🐘', '🐧'], ['🚗', '✈️'], ['🐟', '🐙'], ['⚽', '🧸'], ['🌻', '🌵'], ['🐶', '🐦'], ['🍉', '🥕'],
];
// 단계별 [앞 5문제, 뒤 5문제] 칸 수
const ODD_SIZES = [[4, 4], [4, 6], [6, 6]];

function oddGrid(items, cols, extra = {}) {
  return el('div', { class: `ogrid${extra.mini ? ' mini' : ''}`, style: `grid-template-columns:repeat(${cols},1fr)` },
    items.map((item, k) => el(extra.mini ? 'div' : 'button', {
      class: `otile ${extra.classOf?.(k) ?? ''}`,
      style: `font-size:${extra.mini ? '22px' : cols === 2 ? 'min(30vw, calc(140px * var(--k)))' : 'min(20vw, calc(96px * var(--k)))'};animation-delay:${k * 0.04}s`,
      onclick: extra.onPick && (() => extra.onPick(k)),
    }, (extra.render ?? String)(item))));
}

const oddGame = {
  id: 'odd',
  title: '다른 하나 찾기',
  desc: '모양이 다른 친구를 찾아요',
  skill: '시각 변별',
  icon: '🔍',
  color: '#d6ecd2',

  round(i, ctx) {
    const size = ODD_SIZES[ctx.level][i < 5 ? 0 : 1];
    const cols = size === 4 ? 2 : 3;
    const hard = ctx.level === 2 && i >= 5;
    const [same, diff] = shuffle(pick(hard ? ODD_HARD : ODD_EASY));
    const odd = rand(size);
    const items = Array.from({ length: size }, (_, k) => (k === odd ? diff : same));
    const rec = { items, cols, odd, chosen: null };

    const grid = oddGrid(items, cols, { onPick: choose, render: photoRenderer(items) });
    ctx.stage.append(prompt('다른 하나를 찾아요!'), grid);

    autoHint(ctx, grid.children[odd]);
    function choose(k) {
      if (k !== odd) {
        retryChoice(ctx, grid.children[k], grid.children[odd]);
        return;
      }
      rec.chosen = k;
      grid.children[k].classList.add('good');
      ctx.finish(true);
    }

    return rec;
  },

  review(rec) {
    return el('div', { class: 'review-center' },
      oddGrid(rec.items, rec.cols, {
        mini: true,
        render: photoRenderer(rec.items),
        classOf: (k) => (k === rec.odd ? 'good' : k === rec.chosen ? 'bad' : ''),
      }));
  },
};

/* ---------- 놀이 5: 짝 맞추기 ---------- */
// 동물 얼굴끼리는 헷갈리므로 색과 모양이 다른 그림으로 섞음
const FLIP_ITEMS = ['🍎', '🍌', '🐸', '🐳', '🍇', '🌸', '🚗', '🥕', '🐶', '🐧', '⚽', '🧸', '🦒', '🚌'];
// 단계별 · 판별 짝 개수
const FLIP_PAIRS = [[2, 2, 2, 3, 3], [2, 3, 3, 3, 4], [3, 3, 4, 4, 5]];
// 시작할 때 카드를 미리 보여주는 시간
const FLIP_PEEK = [3000, 2500, 2000];

const flipGame = {
  id: 'flip',
  title: '짝 맞추기',
  desc: '카드를 두 장씩 뒤집어 같은 그림을 찾아요',
  skill: '기억력 · 집중력',
  icon: '🃏',
  color: '#e6dcf5',
  total: 5,

  round(i, ctx) {
    const pairs = FLIP_PAIRS[ctx.level][i];
    const faces = sample(FLIP_ITEMS, pairs);
    const deck = shuffle([...faces, ...faces]);
    const cols = deck.length <= 4 ? 2 : deck.length === 6 ? 3 : 4;
    const rec = { faces, misses: 0, done: false };
    let opened = [];
    let matched = 0;
    let busy = true;

    const title = el('div');
    const cards = deck.map((face, k) =>
      el('button', { class: 'card open', 'aria-label': '카드', onclick: () => flip(k) }, el('span', {}, pic(face))));
    const grid = el('div', {
      class: 'card-grid',
      style: `grid-template-columns:repeat(${cols},1fr);font-size:${{ 2: 'min(30vw, calc(130px * var(--k)))', 3: 'min(21vw, calc(96px * var(--k)))', 4: 'min(15vw, calc(72px * var(--k)))' }[cols] ?? 'min(10vw, calc(48px * var(--k)))'}`,
    }, cards);
    ctx.stage.append(title, grid);

    title.replaceChildren(prompt('카드가 어디에 있는지 잘 보고 기억해요'));
    ctx.later(() => {
      cards.forEach((c) => c.classList.remove('open'));
      busy = false;
      title.replaceChildren(prompt('카드를 두 장 눌러 뒤집어요. 같은 그림이면 짝이에요!'), el('div', { class: 'flip-left' }, `찾을 짝 ${pairs}개`));
    }, FLIP_PEEK[ctx.level]);

    function flip(k) {
      const card = cards[k];
      if (busy || card.classList.contains('open')) return;
      card.classList.add('open');
      tone([600], 0.05);
      opened.push(k);
      if (opened.length < 2) return;

      const [a, b] = opened;
      opened = [];
      if (deck[a] === deck[b]) {
        cards[a].classList.add('matched');
        cards[b].classList.add('matched');
        tone([700, 1000], 0.08);
        title.querySelector('.flip-left')?.replaceChildren(matched + 1 < pairs ? `✅ 짝을 찾았어요! 남은 짝 ${pairs - matched - 1}개` : '✅ 다 찾았어요!');
        if (++matched === pairs) {
          rec.done = true;
          busy = true;
          ctx.later(() => ctx.finish(rec.misses <= pairs, 'done'), 500);
        }
      } else {
        rec.misses++;
        busy = true;
        title.querySelector('.flip-left')?.replaceChildren(`다른 그림이에요. 다시 덮이면 또 찾아봐요 (남은 짝 ${pairs - matched}개)`);
        ctx.later(() => {
          cards[a].classList.remove('open');
          cards[b].classList.remove('open');
          busy = false;
        }, 800);
      }
    }

    return rec;
  },

  review(rec) {
    const note = !rec.done ? '끝까지 하지 못했어요'
      : rec.misses === 0 ? '한 번도 안 틀리고 다 찾았어요'
      : `${rec.misses}번 틀리고 다 찾았어요`;
    return el('div', {},
      el('div', { class: 'review-items' }, rec.faces.join(' ')),
      el('div', { class: 'review-note' }, note),
    );
  },

  // 끝까지 찾았으면 실수가 많아도 '오답' 대신 '완성'으로 표시
  badge(rec) {
    if (rec.passed) return null;
    return rec.correct ? ['good', '잘 찾았어요'] : ['pass', '완성'];
  },
};

/* ---------- 놀이 6: 그림자 찾기 ---------- */
// 그림자는 모양으로만 구분하므로 윤곽이 서로 확실히 다른 것만 씀
// (동물 얼굴, 둥근 과일처럼 그림자가 비슷한 것끼리는 넣지 않음)
const SHADOW_ITEMS = ['🐘', '🦒', '🦋', '🦀', '🐙', '✈️', '🚲', '⛵', '🍌', '🍄', '🌵', '⭐', '❤️', '🌙', '🔑'];

const shadow = (item) => el('span', { class: 'shadow' }, item);

const shadowGame = {
  id: 'shadow',
  title: '그림자 찾기',
  desc: '꼭 맞는 그림자를 골라요',
  skill: '형태 지각',
  icon: '👤',
  color: '#dcdde8',

  round(i, ctx) {
    const [answer, ...others] = sample(SHADOW_ITEMS, ctx.level === 0 ? 2 : 3);
    const choices = shuffle([answer, ...others]);
    const rec = { answer, chosen: null };

    const buttons = choices.map((c) =>
      el('button', { class: 'tile choice', 'aria-label': '그림자', onclick: () => choose(c, buttons[choices.indexOf(c)]) },
        shadow(c)));

    ctx.stage.append(
      prompt('알맞은 그림자를 찾아요!'),
      el('div', { class: 'tile shadow-target' }, answer),
      choiceLabel(choices.length),
      el('div', { class: 'choices', style: choicesStyle(choices.length) }, buttons),
    );

    autoHint(ctx, buttons[choices.indexOf(answer)]);
    function choose(c, btn) {
      if (c !== answer) {
        retryChoice(ctx, btn, buttons[choices.indexOf(answer)]);
        return;
      }
      rec.chosen = c;
      btn.classList.add('good');
      ctx.finish(true);
    }

    return rec;
  },

  review(rec) {
    const ok = rec.chosen === rec.answer;
    return el('div', { class: 'compare' },
      el('div', { class: 'compare-col' }, '그림', el('div', { class: 'tile', style: '--t:64px' }, rec.answer)),
      el('div', { class: 'compare-col' }, '내 답',
        el('div', { class: `tile ${rec.chosen == null ? 'blank' : ok ? 'good' : 'bad'}`, style: '--t:64px' },
          rec.chosen == null ? '?' : shadow(rec.chosen))),
    );
  },
};

/* ---------- 놀이 7: 순서 맞추기 ---------- */
const ORDER_STORIES = [
  { items: ['🥚', '🐣', '🐥', '🐔'], say: '자라는 순서대로 놓아요', level: 0 },
];
// (사람 나이 순서·달 모양·새싹 단계는 그림 차이가 작아서 뺌)
const ORDER_SIZE_ITEMS = ['🎈', '🍎', '⭐', '🐳', '🍩'];
// 단계별 [앞 5문제, 뒤 5문제] 개수
const ORDER_LENGTHS = [[2, 3], [3, 3], [3, 4]];
const ORDER_MAX_NUMBER = [3, 5, 9];

function makeOrderPuzzle(level, len) {
  const stories = ORDER_STORIES.filter((s) => s.level <= level && s.items.length >= len);
  const kind = pick(['size', 'number', ...(stories.length ? ['story'] : [])]);

  if (kind === 'story') {
    const story = pick(stories);
    return { say: story.say, items: story.items.slice(0, len).map((label) => ({ label })) };
  }
  if (kind === 'number') {
    const nums = level === 0 ? range(1, len) : sample(range(1, ORDER_MAX_NUMBER[level]), len).sort((a, b) => a - b);
    return { say: '작은 수부터 순서대로 놓아요', items: nums.map((n) => ({ label: String(n) })) };
  }
  const emoji = pick(ORDER_SIZE_ITEMS);
  return {
    say: '작은 것부터 순서대로 놓아요',
    items: range(0, len - 1).map((k) => ({ label: emoji, scale: 0.4 + (0.6 * k) / (len - 1) })),
  };
}

function orderTile(item, props = {}) {
  return el('div', { class: 'tile', ...props },
    el('span', { class: 'order-face', style: item.scale ? `transform:scale(${item.scale})` : '' }, PHOTOS[item.label] ? pic(item.label) : item.label));
}

const orderGame = {
  id: 'order',
  title: '순서 맞추기',
  desc: '차례대로 줄을 세워요',
  skill: '순서 · 논리',
  icon: '🪜',
  color: '#f6dbe7',

  // makePuzzle을 바꿔 끼워서 '생활 순서' 놀이도 같은 방식으로 씀
  round(i, ctx, makePuzzle = makeOrderPuzzle) {
    const puzzle = makePuzzle(ctx.level, ORDER_LENGTHS[ctx.level][i < 5 ? 0 : 1]);
    const len = puzzle.items.length;
    let order;
    do order = shuffle(range(0, len - 1));
    while (order.every((v, k) => v === k));
    const placed = Array(len).fill(null); // 칸 → 조각 번호
    const rec = { items: puzzle.items, order, chosen: placed };
    const tileSize = len >= 4 ? 'clamp(calc(58px * var(--k)), 20vw, calc(86px * var(--k)))' : len === 3 ? 'clamp(calc(84px * var(--k)), 28vw, calc(108px * var(--k)))' : 'clamp(calc(110px * var(--k)), 36vw, calc(150px * var(--k)))';

    const slotNodes = placed.map((_, s) =>
      el('button', { class: 'tile blank slot', 'aria-label': `${s + 1}번째 자리`, onclick: () => unplace(s) },
        String(s + 1)));
    const pieceNodes = order.map((p) =>
      el('button', { class: `tile choice${puzzle.items[p].text ? ' captioned' : ''}`, onclick: () => place(p) },
        el('span', { class: 'order-face', style: puzzle.items[p].scale ? `transform:scale(${puzzle.items[p].scale})` : '' },
          puzzle.items.every((it) => PHOTOS[it.label]) ? pic(puzzle.items[p].label) : puzzle.items[p].label),
        puzzle.items[p].text ? el('span', { class: 'order-caption' }, puzzle.items[p].text) : null));

    ctx.stage.append(
      prompt(puzzle.say),
      el('div', { class: 'order-slots', style: `--t:${tileSize}` }, slotNodes),
      el('div', { class: 'choices', style: `--choice-t:${tileSize}` }, pieceNodes),
    );

    function place(p) {
      const s = placed.indexOf(null);
      if (s < 0 || placed.includes(p)) return;
      placed[s] = p;
      slotNodes[s].replaceChildren(...pieceNodes[order.indexOf(p)].cloneNode(true).childNodes);
      slotNodes[s].className = `tile slot filled pop${puzzle.items[p].text ? ' captioned' : ''}`;
      pieceNodes[order.indexOf(p)].classList.add('used');
      tone([520 + s * 80], 0.07);
      if (puzzle.items[p].text) speak(puzzle.items[p].text);
      if (!placed.includes(null)) {
        const wrongAt = placed.findIndex((v, k) => v !== k);
        if (wrongAt < 0) {
          slotNodes.forEach((n) => n.classList.add('good'));
          ctx.finish(true);
          return;
        }
        // 처음 틀린 자리부터 다시 놓게 하고, 놓아야 할 그림을 반짝여 알려줌
        for (let k = placed.length - 1; k >= wrongAt; k--) unplace(k);
        rec.missed = true;
        ctx.miss('반짝이는 그림을 놓아 볼까요?');
      }
      guide();
    }

    function guide() {
      pieceNodes.forEach((n) => n.classList.remove('hint'));
      const s = placed.indexOf(null);
      if (rec.missed && s >= 0) pieceNodes[order.indexOf(s)].classList.add('hint');
    }

    function unplace(s) {
      const p = placed[s];
      if (p == null) return;
      placed[s] = null;
      slotNodes[s].replaceChildren(String(s + 1));
      slotNodes[s].className = 'tile blank slot';
      pieceNodes[order.indexOf(p)].classList.remove('used');
      guide();
    }

    return rec;
  },

  review(rec) {
    const ok = rec.chosen.every((v, k) => v === k);
    const row = (indexes, cls) => el('div', { class: 'order-slots', style: '--t:40px' },
      indexes.map((p) => (p == null ? el('div', { class: 'tile blank' }, '?') : orderTile(rec.items[p], { class: `tile ${cls}` }))));
    return el('div', { class: 'order-review' },
      el('div', { class: 'compare-col' }, '정답 순서', row(range(0, rec.items.length - 1), '')),
      el('div', { class: 'compare-col' }, '내 순서', row(rec.chosen, ok ? 'good' : '')),
    );
  },
};

/* ---------- 놀이: 이름 듣고 찾기 ---------- */
// 색과 모양이 서로 확실히 다른 낱말만
const LISTEN_WORDS = [
  ['사과', '🍎'], ['바나나', '🍌'], ['개구리', '🐸'], ['고래', '🐳'], ['포도', '🍇'], ['꽃', '🌸'],
  ['펭귄', '🐧'], ['당근', '🥕'], ['자동차', '🚗'], ['별', '⭐'], ['공', '⚽'], ['풍선', '🎈'],
  ['코끼리', '🐘'], ['나비', '🦋'], ['기린', '🦒'], ['비행기', '✈️'],
];
// 단계별 [앞 5문제, 뒤 5문제] 보기 개수
const LISTEN_CHOICES = [[2, 2], [2, 3], [3, 4]];

// 받침이 있으면 '을', 없으면 '를'
function objectParticle(word) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code % 28 ? '을' : '를';
}

const listenGame = {
  id: 'listen',
  title: '이름 듣고 찾기',
  desc: '말을 듣고 그림을 골라요',
  skill: '말 알아듣기',
  icon: '👂',
  color: '#d4e8f7',

  round(i, ctx) {
    const picked = sample(LISTEN_WORDS, levelChoices(LISTEN_CHOICES, ctx, i));
    const [word, answer] = picked[0];
    const choices = shuffle(picked.map(([, e]) => e));
    const rec = { word, answer, chosen: null };

    const show = photoRenderer(choices);
    const buttons = choices.map((c) => el('button', { class: 'tile choice', 'aria-label': c, onclick: () => choose(c) }, show(c)));
    ctx.stage.append(
      prompt(`${word}${objectParticle(word)} 찾아요`),
      el('div', { class: 'choices', style: choicesStyle(choices.length) }, buttons),
    );

    autoHint(ctx, buttons[choices.indexOf(answer)]);
    function choose(c) {
      if (c !== answer) {
        retryChoice(ctx, buttons[choices.indexOf(c)], buttons[choices.indexOf(answer)]);
        return;
      }
      rec.chosen = c;
      buttons[choices.indexOf(c)].classList.add('good');
      ctx.finish(true);
    }

    return rec;
  },

  review(rec) {
    return el('div', { class: 'compare' },
      el('div', { class: 'compare-col' }, '들은 말', el('div', { class: 'review-word' }, rec.word)),
      el('div', { class: 'compare-col' }, '고른 그림',
        el('div', { class: `tile ${rec.chosen == null ? 'blank' : 'good'}`, style: '--t:64px' }, rec.chosen ? pic(rec.chosen) : '?')),
    );
  },
};

/* ---------- 놀이: 기분 알기 ---------- */
// 표정이 확실히 다른 얼굴만 (😢/😭, 😨/😱처럼 비슷한 얼굴은 함께 쓰지 않음)
const FEELINGS = {
  happy: { face: '😄', word: '기뻐요', adj: '기쁜' },
  sad: { face: '😭', word: '슬퍼요', adj: '슬픈' },
  angry: { face: '😡', word: '화나요', adj: '화난' },
  scared: { face: '😱', word: '무서워요', adj: '무서운' },
};
// 단계별로 쓰는 기분
const FEEL_SETS = [['happy', 'sad'], ['happy', 'sad', 'angry'], ['happy', 'sad', 'angry', 'scared']];
// 상황 문제: avoid는 함께 느낄 수도 있어서 보기로 내지 않는 기분
const FEEL_SITUATIONS = [
  { icon: '🎁', text: '선물을 받았어요', feel: 'happy' },
  { icon: '🎂', text: '생일 케이크를 받았어요', feel: 'happy' },
  { icon: '🎉', text: '친구들과 파티를 해요', feel: 'happy' },
  { icon: '🎠', text: '회전목마를 탔어요', feel: 'happy' },
  { icon: '🍦', text: '아이스크림을 떨어뜨렸어요', feel: 'sad', avoid: ['angry'] },
  { icon: '🎈', text: '풍선이 하늘로 날아갔어요', feel: 'sad', avoid: ['angry'] },
  { icon: '🧸', text: '좋아하는 인형이 찢어졌어요', feel: 'sad', avoid: ['angry'] },
  { icon: '🩹', text: '넘어져서 무릎이 아파요', feel: 'sad', avoid: ['angry', 'scared'] },
  { icon: '🧱', text: '친구가 내 블록을 일부러 무너뜨렸어요', feel: 'angry', avoid: ['sad'] },
  { icon: '⛈️', text: '천둥 번개가 쾅쾅 쳐요', feel: 'scared', avoid: ['sad'] },
];

const feelGame = {
  id: 'feel',
  title: '기분 알기',
  desc: '얼굴 표정을 보고 기분을 알아요',
  skill: '감정 이해',
  icon: '😊',
  color: '#fde2b8',

  round(i, ctx) {
    const set = FEEL_SETS[ctx.level];
    // 앞쪽은 얼굴 찾기, 뒤쪽은 상황 문제 (얼굴 문제는 종류가 적어서 쉬움도 뒤쪽은 상황 문제로)
    const situation = i >= [4, 5, 3][ctx.level]
      ? pick(FEEL_SITUATIONS.filter((s) => set.includes(s.feel)))
      : null;
    const feel = situation ? situation.feel : pick(set);
    const others = set.filter((f) => f !== feel && !situation?.avoid?.includes(f));
    const choices = shuffle([feel, ...sample(others, ctx.level === 0 ? 1 : 2)]);
    const rec = { feel, situation, choices, chosen: null };

    const buttons = choices.map((f) =>
      el('button', { class: 'tile choice face', 'aria-label': FEELINGS[f].word, onclick: () => choose(f) }, pic(FEELINGS[f].face)));
    const row = el('div', { class: 'choices', style: choicesStyle(choices.length) }, buttons);

    if (situation) {
      ctx.stage.append(
        prompt('어떤 기분일까요?', false),
        el('div', { class: 'situation' },
          el('div', { class: 'situation-icon' }, situation.icon),
          el('div', { class: 'situation-text' }, situation.text)),
        choiceLabel(choices.length),
        row,
      );
      speak(`${situation.text}. 어떤 기분일까요?`);
    } else {
      ctx.stage.append(prompt(`${FEELINGS[feel].adj} 얼굴을 찾아요`), row);
    }

    autoHint(ctx, buttons[choices.indexOf(feel)]);
    function choose(f) {
      if (f !== feel) {
        retryChoice(ctx, buttons[choices.indexOf(f)], buttons[choices.indexOf(feel)]);
        return;
      }
      rec.chosen = f;
      buttons[choices.indexOf(f)].classList.add('good');
      ctx.finish(true);
    }

    return rec;
  },

  review(rec) {
    const question = rec.situation
      ? el('div', { class: 'review-word' }, `${rec.situation.icon} ${rec.situation.text}`)
      : el('div', { class: 'review-word' }, `${FEELINGS[rec.feel].adj} 얼굴`);
    return el('div', { class: 'compare' },
      el('div', { class: 'compare-col' }, '문제', question),
      el('div', { class: 'compare-col' }, FEELINGS[rec.feel].word,
        el('div', { class: `tile ${rec.chosen == null ? 'blank' : 'good'}`, style: '--t:64px' },
          rec.chosen ? pic(FEELINGS[rec.chosen].face) : '?')),
    );
  },
};

/* ---------- 놀이: 생활 순서 ---------- */
// 순서가 분명한 생활 습관만 (옷 입기처럼 순서가 사람마다 다른 것은 뺌)
const ROUTINES = [
  { say: '손 씻는 순서대로 놓아요', steps: [['🚰', '물 틀기'], ['🧼', '비누칠'], ['💦', '헹구기'], ['🧻', '닦기']] },
  { say: '밖에 나가는 순서대로 놓아요', steps: [['🧦', '양말 신기'], ['👟', '신발 신기'], ['🚪', '나가기']] },
  { say: '밥 먹는 순서대로 놓아요', steps: [['🧼', '손 씻기'], ['🍚', '밥 먹기'], ['🪥', '이 닦기']] },
  { say: '잠자는 순서대로 놓아요', steps: [['🛁', '목욕'], ['👕', '잠옷 입기'], ['🛏️', '잠자기']] },
  { say: '이 닦는 순서대로 놓아요', steps: [['🪥', '치약 짜기'], ['😁', '이 닦기'], ['🚰', '물로 헹구기']] },
  { say: '아침 순서대로 놓아요', steps: [['⏰', '일어나기'], ['🍚', '아침 먹기'], ['🎒', '유치원 가기']] },
  { say: '화장실 순서대로 놓아요', steps: [['🚽', '변기 쓰기'], ['🧻', '닦기'], ['🧼', '손 씻기']] },
  { say: '그림 그리는 순서대로 놓아요', steps: [['📄', '종이 꺼내기'], ['🖍️', '그리기'], ['🖼️', '완성']] },
];

// 그림 아래 글자가 잘 보이도록 생활 순서는 많아야 3단계까지만 냄
const ROUTINE_MAX_STEPS = 3;

function makeRoutinePuzzle(level, len) {
  const want = Math.min(len, ROUTINE_MAX_STEPS);
  const routine = pick(ROUTINES.filter((r) => r.steps.length >= want));
  const n = want;
  return { say: routine.say, items: routine.steps.slice(0, n).map(([label, text]) => ({ label, text })) };
}

const routineGame = {
  ...orderGame,
  id: 'routine',
  title: '생활 순서',
  desc: '손 씻기, 밥 먹기 순서를 알아요',
  skill: '생활 습관 · 순서',
  icon: '🧼',
  color: '#d9f0ec',

  round(i, ctx) {
    return orderGame.round(i, ctx, makeRoutinePuzzle);
  },
};

/* ---------- 놀이: 어울리는 짝 찾기 ---------- */
// 먹이 짝과 물건 짝을 나눠서, 보기는 늘 다른 쪽에서만 냄 (헷갈릴 만한 보기 없게)
const MATCH_PAIRS = [
  { q: '🐶', name: '강아지', a: '🦴', kind: 'food' },
  { q: '🐝', name: '벌', a: '🍯', kind: 'food' },
  { q: '🐰', name: '토끼', a: '🥕', kind: 'food' },
  { q: '🦋', name: '나비', a: '🌸', kind: 'food' },
  { q: '🐄', name: '젖소', a: '🥛', kind: 'food' },
  { q: '🐔', name: '닭', a: '🥚', kind: 'food' },
  { q: '🌧️', name: '비', a: '☂️', kind: 'thing' },
  { q: '🦷', name: '이', a: '🪥', kind: 'thing' },
  { q: '🔒', name: '자물쇠', a: '🔑', kind: 'thing' },
  { q: '✏️', name: '연필', a: '📒', kind: 'thing' },
  { q: '🦶', name: '발', a: '🧦', kind: 'thing' },
  { q: '⚽', name: '공', a: '🥅', kind: 'thing' },
];
// 단계별 [앞 5문제, 뒤 5문제] 보기 개수
const MATCH_CHOICES = [[2, 2], [2, 3], [3, 3]];

// 받침이 있으면 '과', 없으면 '와'
function withParticle(word) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return `${word}${code >= 0 && code % 28 ? '과' : '와'}`;
}

const matchGame = {
  id: 'match',
  title: '어울리는 짝 찾기',
  desc: '함께 쓰이는 것을 찾아요',
  skill: '쓰임 이해 · 연상',
  icon: '🔗',
  color: '#e8dff5',

  round(i, ctx) {
    const pair = pick(MATCH_PAIRS);
    const others = MATCH_PAIRS.filter((x) => x.kind !== pair.kind).map((x) => x.a);
    const choices = shuffle([pair.a, ...sample(others, levelChoices(MATCH_CHOICES, ctx, i) - 1)]);
    const rec = { pair, chosen: null };

    const show = photoRenderer([pair.q, ...choices]);
    const buttons = choices.map((c) => el('button', { class: 'tile choice', 'aria-label': c, onclick: () => choose(c) }, show(c)));
    ctx.stage.append(
      prompt(`${withParticle(pair.name)} 어울리는 것은?`),
      el('div', { class: 'tile shadow-target' }, show(pair.q)),
      choiceLabel(choices.length),
      el('div', { class: 'choices', style: choicesStyle(choices.length) }, buttons),
    );

    autoHint(ctx, buttons[choices.indexOf(pair.a)]);
    function choose(c) {
      if (c !== pair.a) {
        retryChoice(ctx, buttons[choices.indexOf(c)], buttons[choices.indexOf(pair.a)]);
        return;
      }
      rec.chosen = c;
      buttons[choices.indexOf(c)].classList.add('good');
      ctx.finish(true);
    }

    return rec;
  },

  review(rec) {
    return el('div', { class: 'compare' },
      el('div', { class: 'compare-col' }, rec.pair.name, el('div', { class: 'tile', style: '--t:64px' }, pic(rec.pair.q))),
      el('div', { class: 'compare-col' }, '짝',
        el('div', { class: `tile ${rec.chosen == null ? 'blank' : 'good'}`, style: '--t:64px' }, pic(rec.chosen ?? rec.pair.a))),
    );
  },
};

/* ---------- 놀이: 어디에 있을까? (위 · 아래 · 옆) ---------- */
// 색과 모양이 서로 다른 물건만 (한 그림 안에서 헷갈리지 않게)
const SPACE_ITEMS = [
  { e: '🧦', name: '양말' }, { e: '☕', name: '컵' }, { e: '📘', name: '책' }, { e: '🍓', name: '딸기' },
  { e: '🍌', name: '바나나' }, { e: '⚽', name: '공' }, { e: '🧸', name: '곰인형' }, { e: '🐸', name: '개구리' },
];
const PLACES = {
  top: { word: '위', arrow: '⬆️' },
  under: { word: '아래', arrow: '⬇️' },
  side: { word: '옆', arrow: '➡️' },
};
// 단계별로 쓰는 자리
const SPACE_PLACES = [['top', 'under'], ['top', 'under', 'side'], ['top', 'under', 'side']];

// 받침이 있으면 '은', 없으면 '는'
function topicParticle(word) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return `${word}${code >= 0 && code % 28 ? '은' : '는'}`;
}

// 가구 그림 (책상 · 의자)과 물건 자리. 물건은 그림 글자로 얹음
const FURNITURE = {
  desk: {
    name: '책상',
    draw: `
      <rect x="40" y="112" width="190" height="20" rx="4" fill="#e9b47e"/>
      <rect x="52" y="132" width="166" height="14" rx="3" fill="#d79a62"/>
      <path d="M62 146 L52 226 M208 146 L218 226" stroke="#d79a62" stroke-width="10" stroke-linecap="round"/>
      <path d="M92 146 L98 214 M178 146 L172 214" stroke="#ecc79e" stroke-width="8" stroke-linecap="round"/>`,
    spots: { top: [135, 106, 70], under: [135, 222, 62], side: [290, 222, 62] },
  },
  chair: {
    name: '의자',
    draw: `
      <path d="M70 40 L76 136 M170 40 L164 136" stroke="#c98552" stroke-width="10" stroke-linecap="round"/>
      <rect x="64" y="36" width="112" height="20" rx="6" fill="#d9925b"/>
      <rect x="58" y="134" width="124" height="16" rx="5" fill="#e9b47e"/>
      <path d="M70 150 L62 228 M170 150 L178 228 M92 150 L96 218 M148 150 L144 218" stroke="#c98552" stroke-width="9" stroke-linecap="round"/>`,
    spots: { top: [120, 128, 64], under: [120, 224, 56], side: [270, 224, 62] },
  },
};

function spaceScene(furniture, placed, size = '') {
  const f = FURNITURE[furniture];
  const items = Object.entries(placed).map(([place, item]) => {
    const [x, y, fs] = f.spots[place];
    return `<text x="${x}" y="${y}" font-size="${fs}" text-anchor="middle">${item.e}</text>`;
  }).join('');
  const wrap = el('div', { class: `space-scene ${size}` });
  wrap.innerHTML = `<svg viewBox="0 0 340 240" role="img" aria-label="${f.name} 그림">
    <path d="M10 228 H330" stroke="#e3d8c6" stroke-width="3" stroke-linecap="round"/>${f.draw}${items}</svg>`;
  return wrap;
}

const spaceGame = {
  id: 'space',
  title: '어디에 있을까?',
  desc: '위, 아래, 옆을 알아요',
  skill: '공간 개념',
  icon: '🪑',
  color: '#f3e3cc',

  round(i, ctx) {
    const furniture = pick(Object.keys(FURNITURE));
    const places = SPACE_PLACES[ctx.level];
    // 쉬움은 물건 2개(위·아래), 보통은 앞쪽 2개·뒤쪽 3개, 어려움은 3개
    const used = ctx.level === 0 || (ctx.level === 1 && i < 5) ? sample(places, 2) : places;
    const things = sample(SPACE_ITEMS, used.length + 1);
    const placed = Object.fromEntries(used.map((pl, k) => [pl, things[k]]));
    const extra = things[used.length]; // 그림에 없는 물건 (보기로만)
    const ask = pick(used);
    // 보통 뒤쪽 · 어려움 뒤쪽은 '어디에 있어요?' 문제
    const whereType = ctx.level > 0 && i >= [10, 7, 5][ctx.level];
    const f = FURNITURE[furniture];
    const rec = { furniture, placed, ask, whereType, chosen: null };

    let choices, answer, label, say;
    if (whereType) {
      answer = ask;
      choices = shuffle([...used]);
      label = (pl) => el('span', { class: 'place-btn' }, el('b', {}, PLACES[pl].arrow), PLACES[pl].word);
      say = `${topicParticle(placed[ask].name)} 어디에 있어요?`;
    } else {
      answer = placed[ask].e;
      const pool = [...Object.values(placed)].concat(ctx.level === 0 ? [] : [extra]);
      choices = shuffle(pool.map((t) => t.e));
      label = (c) => c;
      say = `${f.name} ${PLACES[ask].word}에 뭐가 있어요?`;
    }

    const buttons = choices.map((c) => el('button', {
      class: `tile choice${whereType ? ' place' : ''}`,
      'aria-label': whereType ? PLACES[c].word : c,
      onclick: () => choose(c),
    }, label(c)));

    ctx.stage.append(
      prompt(say),
      spaceScene(furniture, placed),
      choiceLabel(choices.length),
      el('div', { class: 'choices', style: choicesStyle(choices.length) }, buttons),
    );

    autoHint(ctx, buttons[choices.indexOf(answer)]);
    function choose(c) {
      if (c !== answer) {
        retryChoice(ctx, buttons[choices.indexOf(c)], buttons[choices.indexOf(answer)]);
        return;
      }
      rec.chosen = c;
      buttons[choices.indexOf(c)].classList.add('good');
      if (!whereType) speak(`${PLACES[ask].word}에 ${placed[ask].name}`);
      ctx.finish(true);
    }

    return rec;
  },

  review(rec) {
    const f = FURNITURE[rec.furniture];
    const q = rec.whereType
      ? `${topicParticle(rec.placed[rec.ask].name)} 어디에? → ${PLACES[rec.ask].word}`
      : `${f.name} ${PLACES[rec.ask].word}에? → ${rec.placed[rec.ask].name}`;
    return el('div', { class: 'space-review' },
      spaceScene(rec.furniture, rec.placed, 'mini'),
      el('div', { class: 'review-note' }, q));
  },
};

/* ---------- 놀이: 길 따라 그리기 (소근육 · 눈과 손 협응) ---------- */
// 길 모양: 300×200 판 위의 꺾은선. 단계가 오를수록 굽은 곳이 많아짐
const traceCurve = (f) => range(0, 24).map((k) => [30 + k * 10, f(k / 24)]);
const TRACE_SHAPES = {
  straight: [[35, 100], [265, 100]],
  hill: traceCurve((t) => 140 - 80 * Math.sin(Math.PI * t)),
  wave: traceCurve((t) => 100 - 50 * Math.sin(2 * Math.PI * t)),
  zigzag: [[35, 55], [112, 150], [188, 55], [265, 150]],
  turn: [[45, 45], [255, 45], [255, 155], [45, 155]],
};
// 단계별 [앞 5문제, 뒤 5문제]에 나오는 길 모양
const TRACE_LEVELS = [
  [['straight'], ['straight', 'hill']],
  [['hill', 'wave'], ['wave', 'zigzag']],
  [['wave', 'zigzag'], ['zigzag', 'turn']],
];
// 단계별 길 폭 (넓을수록 쉬움)
const TRACE_ROAD = [56, 46, 38];
// [움직이는 친구, 도착할 곳]
const TRACE_PAIRS = [['🐛', '🍎'], ['🐝', '🌸'], ['🐰', '🥕'], ['🐶', '🎈'], ['🐸', '🍇']];

function tracePoints(shape, flip) {
  return TRACE_SHAPES[shape].map(([x, y]) => [flip & 1 ? 300 - x : x, flip & 2 ? 200 - y : y]);
}

// 꺾은선을 4칸 간격의 점으로 나눔 (손가락이 길 어디쯤 있는지 찾는 데 씀)
function traceSamples(pts, step = 4) {
  const out = [{ x: pts[0][0], y: pts[0][1] }];
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1];
    const [bx, by] = pts[k];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let j = 1; j <= n; j++) out.push({ x: ax + ((bx - ax) * j) / n, y: ay + ((by - ay) * j) / n });
  }
  return out;
}

const tracePos = (p) => `left:${(p.x / 300) * 100}%;top:${(p.y / 200) * 100}%`;

function traceBoard(rec, mini = false) {
  const d = `M${rec.points.map((p) => p.join(',')).join(' L')}`;
  const board = el('div', { class: `trace-board${mini ? ' mini' : ''}` });
  board.innerHTML = `<svg viewBox="0 0 300 200" aria-hidden="true">
    <path class="trace-edge" d="${d}" stroke-width="${rec.road + 6}"/>
    <path class="trace-road" d="${d}" stroke-width="${rec.road}"/>
    <path class="trace-mid" d="${d}"/>
    <polyline class="trace-trail" stroke-width="${rec.road * 0.42}" points=""/>
  </svg>`;
  const samples = traceSamples(rec.points);
  const goal = el('span', { class: 'trace-goal', style: tracePos(samples[samples.length - 1]) }, pic(rec.pair[1]));
  const mover = el('span', { class: 'trace-mover', style: tracePos(samples[0]) }, rec.pair[0]);
  board.append(goal, mover);
  return { board, samples, goal, mover, trail: board.querySelector('.trace-trail') };
}

const traceGame = {
  id: 'trace',
  title: '길 따라 그리기',
  desc: '친구를 끌어서 길을 따라가요',
  skill: '소근육 · 눈과 손 협응',
  icon: '🐛',
  color: '#dcefd2',

  round(i, ctx) {
    const shape = pick(TRACE_LEVELS[ctx.level][i < 5 ? 0 : 1]);
    const flip = rand(4);
    const pair = pick(TRACE_PAIRS);
    const road = TRACE_ROAD[ctx.level];
    const rec = { shape, flip, pair, road, points: tracePoints(shape, flip), done: false };
    const { board, samples, goal, mover, trail } = traceBoard(rec);
    let at = 0; // 친구가 지금까지 간 곳 (samples 번호)
    let dragging = false;
    mover.classList.add('wiggle');

    ctx.stage.append(
      prompt('길을 따라 끌어 가요'),
      board,
      el('div', { class: 'draw-tip' }, '손가락으로 꾹 누르고 천천히 끌어요 · 친구 앞의 길을 톡톡 눌러도 가요'),
    );

    const toBoard = (e) => {
      const r = board.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * 300, ((e.clientY - r.top) / r.height) * 200];
    };

    function move(x, y) {
      // 지금 위치 근처의 길에서만 찾음 (길이 굽어 가까이 붙은 곳으로 건너뛰지 않게)
      let best = -1;
      let bestDist = Infinity;
      for (let k = Math.max(0, at - 10); k <= Math.min(samples.length - 1, at + 15); k++) {
        const dist = Math.hypot(samples[k].x - x, samples[k].y - y);
        if (dist < bestDist) { bestDist = dist; best = k; }
      }
      if (bestDist > road / 2 + 18) {
        // 길을 벗어나면 친구는 그 자리에 멈추고, 다시 친구를 잡아서 가면 됨
        stop();
        mover.classList.add('wiggle');
        ctx.miss('길을 따라 천천히 가 봐요');
        return;
      }
      if (best <= at) return;
      at = best;
      mover.setAttribute('style', tracePos(samples[at]));
      trail.setAttribute('points', samples.slice(0, at + 1).map((p) => `${p.x},${p.y}`).join(' '));
      if (at >= samples.length - 3) {
        stop();
        rec.done = true;
        mover.setAttribute('style', tracePos(samples[samples.length - 1]));
        goal.classList.add('pop', 'reached');
        ctx.finish(true);
      }
    }

    function stop() {
      dragging = false;
      mover.classList.remove('held');
    }

    board.addEventListener('pointerdown', (e) => {
      if (rec.done) return;
      const [x, y] = toBoard(e);
      if (Math.hypot(samples[at].x - x, samples[at].y - y) > Math.max(45, road)) {
        // 끌기 어려우면 친구 바로 앞의 길을 톡톡 눌러서 가도 됨
        let best = -1, bd = Infinity;
        for (let k = at + 1; k <= Math.min(samples.length - 1, at + 15); k++) {
          const dist = Math.hypot(samples[k].x - x, samples[k].y - y);
          if (dist < bd) { bd = dist; best = k; }
        }
        if (best >= 0 && bd <= road / 2 + 18) { e.preventDefault(); mover.classList.remove('wiggle'); move(samples[best].x, samples[best].y); }
        return;
      }
      e.preventDefault();
      board.setPointerCapture(e.pointerId);
      dragging = true;
      mover.classList.remove('wiggle');
      mover.classList.add('held');
      tone([600], 0.05);
    });
    board.addEventListener('pointermove', (e) => dragging && move(...toBoard(e)));
    board.addEventListener('pointerup', () => {
      if (!dragging) return;
      stop();
      mover.classList.add('wiggle');
    });
    board.addEventListener('pointercancel', stop);

    return rec;
  },

  review(rec) {
    const { board, samples, trail } = traceBoard(rec, true);
    if (rec.done) trail.setAttribute('points', samples.map((p) => `${p.x},${p.y}`).join(' '));
    return el('div', { class: 'review-center' },
      el('div', {}, board,
        el('div', { class: 'review-note' },
          !rec.done ? '끝까지 가지 못했어요' : rec.missed ? '길을 벗어났다가 다시 갔어요' : '길을 따라 끝까지 갔어요')));
  },
};

/* ---------- 놀이: 바구니에 쏙 (소근육 · 분류) ---------- */
// 색과 모양이 서로 확실히 다른 사진만
const SORT_ITEMS = ['🍎', '🍌', '🐸', '🐳', '🍇', '🥕', '🚗', '🎈', '🐶', '🐧', '⚽', '🦒'];
// 단계별 바구니 수
const SORT_BASKETS = [2, 2, 3];
// 단계별 [앞 5문제, 뒤 5문제] 옮길 그림 수
const SORT_COUNTS = [[3, 4], [4, 5], [5, 6]];
const SORT_TILE = 'clamp(calc(70px * var(--k)), 22vw, calc(92px * var(--k)))';

/* ---------- 바구니에 끌어 넣기 (바구니에 쏙 · 같은 무리끼리 모으기가 같이 씀) ---------- */
// baskets: [{ key, label }], keyOf(그림) === 바구니 key 이면 맞는 바구니
function dragSortRound(ctx, { say, items, baskets, keyOf, render, rec }) {
  Object.assign(rec, { items, misses: 0, done: false });
  let selected = null;
  let drag = null;
  let placed = 0;

  const pieces = items.map((it) => el('button', { class: 'tile sort-piece', 'aria-label': '그림' }, render(it)));
  const boxes = baskets.map((b) => el('button', { class: 'basket', 'aria-label': '바구니' },
    el('div', { class: 'basket-label' }, b.label),
    el('div', { class: 'basket-in' })));

  ctx.stage.append(
    prompt(say),
    el('div', { class: 'sort-pieces', style: `--t:${SORT_TILE}` }, pieces),
    el('div', { class: 'draw-tip sort-tip' }, '👇 그림을 끌어서 바구니에 쏙! (끌기 어려우면 그림을 톡, 바구니를 톡)'),
    el('div', { class: 'baskets', style: `grid-template-columns:repeat(${baskets.length},1fr)` }, boxes),
  );

  const hit = (node, e) => {
    const r = node.getBoundingClientRect();
    return e.clientX >= r.left - 10 && e.clientX <= r.right + 10 && e.clientY >= r.top - 10 && e.clientY <= r.bottom + 10;
  };

  function select(k) {
    selected = selected === k ? null : k;
    pieces.forEach((p, j) => p.classList.toggle('sel', j === selected));
  }

  function drop(k, b) {
    selected = null;
    pieces.forEach((p) => p.classList.remove('sel'));
    if (keyOf(items[k]) !== baskets[b].key) {
      // 맞는 바구니를 반짝여 알려주고 다시 옮기게 함
      rec.misses++;
      boxes.forEach((bn, j) => bn.classList.toggle('hint', baskets[j].key === keyOf(items[k])));
      ctx.miss('반짝이는 바구니에 넣어 볼까요?');
      return;
    }
    pieces[k].classList.add('used');
    boxes.forEach((bn) => bn.classList.remove('hint'));
    boxes[b].querySelector('.basket-in').append(el('span', { class: 'basket-got pop' }, render(items[k])));
    tone([520 + placed * 70], 0.07);
    if (++placed === items.length) {
      rec.done = true;
      ctx.finish(true);
    }
  }

  pieces.forEach((p, k) => {
    const reset = () => {
      drag = null;
      p.classList.remove('dragging');
      p.style.transform = '';
      boxes.forEach((b) => b.classList.remove('over'));
    };
    p.addEventListener('pointerdown', (e) => {
      if (p.classList.contains('used') || rec.done) return;
      e.preventDefault();
      p.setPointerCapture(e.pointerId);
      drag = { k, x0: e.clientX, y0: e.clientY, moved: false };
      p.classList.add('dragging');
      tone([600], 0.04);
    });
    p.addEventListener('pointermove', (e) => {
      if (drag?.k !== k) return;
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      if (Math.hypot(dx, dy) > 8) drag.moved = true;
      p.style.transform = `translate(${dx}px, ${dy}px) scale(1.1)`;
      boxes.forEach((b) => b.classList.toggle('over', hit(b, e)));
    });
    p.addEventListener('pointerup', (e) => {
      if (drag?.k !== k) return;
      const { moved } = drag;
      reset();
      // 끌지 않고 톡 누르면 고르기만 하고, 바구니를 눌러서 넣을 수도 있음
      if (!moved) { select(k); return; }
      const b = boxes.findIndex((bn) => hit(bn, e));
      if (b >= 0) drop(k, b);
    });
    p.addEventListener('pointercancel', reset);
  });
  boxes.forEach((b, j) => b.addEventListener('click', () => selected != null && drop(selected, j)));

  return rec;
}

const sortGame = {
  id: 'sort',
  title: '바구니에 쏙',
  desc: '같은 그림 바구니에 옮겨요',
  skill: '소근육 · 분류',
  icon: '🧺',
  color: '#f6e2c4',

  round(i, ctx) {
    const kinds = sample(SORT_ITEMS, SORT_BASKETS[ctx.level]);
    const n = SORT_COUNTS[ctx.level][i < 5 ? 0 : 1];
    const items = shuffle([...kinds, ...range(1, n - kinds.length).map(() => pick(kinds))]);
    return dragSortRound(ctx, {
      say: '같은 그림 바구니에 넣어요',
      items,
      baskets: kinds.map((kd) => ({ key: kd, label: pic(kd) })),
      keyOf: (it) => it,
      render: pic,
      rec: { kinds },
    });
  },

  review(rec) {
    const note = !rec.done ? '끝까지 하지 못했어요'
      : rec.misses === 0 ? '한 번도 안 틀리고 다 넣었어요'
      : `${rec.misses}번 틀리고 다 넣었어요`;
    return el('div', {},
      el('div', { class: 'review-items' }, rec.items.map((it) => pic(it))),
      el('div', { class: 'review-note' }, note),
    );
  },

  badge(rec) {
    if (rec.passed) return null;
    return rec.correct ? ['good', '잘 넣었어요'] : ['pass', '완성'];
  },
};

/* ---------- 게임 놀이: 풍선 터뜨리기 ---------- */
// 색이 서로 확실히 다른 풍선만
const BALLOON_COLORS = [
  { name: '빨간', fill: '#ff6b6b' },
  { name: '노란', fill: '#ffd43b' },
  { name: '파란', fill: '#4dabf7' },
  { name: '초록', fill: '#51cf66' },
];
// 단계별 풍선 색 수, [앞 5문제, 뒤 5문제] 풍선 수
const BALLOON_KINDS = [1, 2, 3];
const BALLOON_COUNTS = [[4, 5], [5, 6], [6, 7]];

function balloonSvg(fill) {
  return `<svg viewBox="0 0 60 92" aria-hidden="true">
    <path d="M30 64 Q26 76 32 84 Q36 90 30 92" stroke="#b9ad9b" stroke-width="2" fill="none"/>
    <path d="M25 66 L35 66 L30 59 Z" fill="${fill}"/>
    <ellipse cx="30" cy="32" rx="26" ry="30" fill="${fill}"/>
    <ellipse cx="20" cy="20" rx="6" ry="10" fill="#fff" opacity=".45" transform="rotate(25 20 20)"/>
  </svg>`;
}

const balloonGame = {
  id: 'balloon',
  title: '풍선 터뜨리기',
  desc: '풍선을 톡톡 눌러 터뜨려요',
  skill: '집중력 · 색깔',
  icon: '🎈',
  color: '#fde2e2',

  round(i, ctx) {
    const n = BALLOON_COUNTS[ctx.level][i < 5 ? 0 : 1];
    const kinds = sample(BALLOON_COLORS, BALLOON_KINDS[ctx.level]);
    const target = kinds[0];
    // 쉬움: 모두 같은 색이라 다 터뜨리면 끝 / 보통 · 어려움: 정한 색만 (절반쯤)
    const targets = kinds.length === 1 ? n : Math.ceil(n / 2);
    const colors = shuffle([
      ...Array(targets).fill(target),
      ...range(1, n - targets).map((k) => kinds[1 + (k % (kinds.length - 1))]),
    ]);
    const rec = { color: target.name, single: kinds.length === 1, n, targets, done: false };
    let popped = 0;

    // 3칸 × 3줄 자리에 흩어 놓기 (조금씩 비뚤게)
    const slots = sample(range(0, 8), n);
    const balloons = colors.map((c, k) => {
      const s = slots[k];
      const node = el('button', {
        class: 'balloon',
        'aria-label': `${c.name} 풍선`,
        style: `left:${18 + (s % 3) * 32 + (Math.random() * 4 - 2)}%;top:${19 + Math.floor(s / 3) * 31 + (Math.random() * 4 - 2)}%;animation-delay:${(Math.random() * -2).toFixed(2)}s`,
        onclick: () => pop(k),
      });
      node.innerHTML = balloonSvg(c.fill);
      return node;
    });
    const say = rec.single ? '풍선을 모두 터뜨려요!' : `${target.name} 풍선을 터뜨려요!`;
    ctx.stage.append(prompt(say), el('div', { class: 'balloon-field' }, balloons));

    function pop(k) {
      const node = balloons[k];
      if (node.classList.contains('popped')) return;
      if (colors[k] !== target) {
        node.classList.remove('nope');
        void node.offsetWidth;
        node.classList.add('nope');
        balloons.forEach((b, j) => b.classList.toggle('hint', colors[j] === target && !b.classList.contains('popped')));
        ctx.miss(`${target.name} 풍선을 찾아요`);
        return;
      }
      node.classList.add('popped');
      node.classList.remove('hint');
      tone([880, 1320], 0.06);
      if (++popped === targets) {
        rec.done = true;
        ctx.later(() => ctx.finish(true), 350);
      }
    }

    return rec;
  },

  review(rec) {
    return el('div', { class: 'review-note' },
      rec.done ? (rec.single ? `풍선 ${rec.n}개를 다 터뜨렸어요` : `${rec.color} 풍선 ${rec.targets}개를 다 터뜨렸어요`) : '끝까지 하지 못했어요');
  },
};

/* ---------- 게임 놀이: 숨은 친구 잡기 ---------- */
// 서로 색과 모양이 확실히 다른 친구들
const MOLE_FRIENDS = [['🐰', '토끼'], ['🐻', '곰'], ['🐸', '개구리'], ['🐷', '돼지']];
// 단계별 구멍 수, 잡을 횟수, 나와 있는 시간(없으면 잡을 때까지 기다림), 다른 친구가 섞여 나올 확률
const MOLE_HOLES = [3, 4, 6];
const MOLE_NEED = [3, 4, 5];
const MOLE_STAY = [0, 2600, 2000];
const MOLE_DECOY = [0, 0, 0.35];

const moleGame = {
  id: 'mole',
  title: '숨은 친구 잡기',
  desc: '쏙 나온 친구를 톡 잡아요',
  skill: '집중력 · 반응',
  icon: '🐰',
  color: '#e3f0d6',

  round(i, ctx) {
    const [target, decoy] = sample(MOLE_FRIENDS, 2);
    const holesN = MOLE_HOLES[ctx.level];
    const need = MOLE_NEED[ctx.level];
    const rec = { target: target[0], decoy: decoy[0], holes: holesN, need, hits: 0, done: false };
    let up = null; // { hole, who }
    let turn = 0; // 지난 차례의 타이머가 새 차례를 건드리지 않게
    let last = -1;

    const holes = range(1, holesN).map((_, h) => el('button', { class: 'mole-hole', 'aria-label': '구멍', onclick: () => tap(h) },
      el('span', { class: 'mole-friend' })));
    const counter = el('div', { class: 'mole-count' });
    ctx.stage.append(
      prompt(MOLE_DECOY[ctx.level] ? `${target[1]}만 잡아요!` : `${target[1]}${objectParticle(target[1])} 잡아요!`),
      counter,
      el('div', { class: `mole-field holes-${holesN}` }, holes),
    );

    function draw() {
      counter.replaceChildren(...range(1, need).map((k) => el('span', { class: k <= rec.hits ? 'on' : '' }, k <= rec.hits ? '⭐' : '☆')));
    }

    function show() {
      const t = ++turn;
      let h;
      do h = rand(holesN);
      while (h === last && holesN > 1);
      last = h;
      const who = Math.random() < MOLE_DECOY[ctx.level] ? decoy[0] : target[0];
      up = { hole: h, who };
      const friend = holes[h].firstChild;
      friend.textContent = who;
      holes[h].classList.add('up');
      if (MOLE_STAY[ctx.level]) {
        ctx.later(() => {
          if (t !== turn) return;
          hide();
          ctx.later(() => t === turn && show(), 450);
        }, who === target[0] ? MOLE_STAY[ctx.level] : MOLE_STAY[ctx.level] * 0.8);
      }
    }

    function hide() {
      if (up) holes[up.hole].classList.remove('up', 'hit');
      up = null;
    }

    function tap(h) {
      if (!up || up.hole !== h || rec.done) return;
      const t = ++turn;
      if (up.who !== target[0]) {
        holes[h].classList.add('nope');
        ctx.later(() => holes[h].classList.remove('nope'), 400);
        ctx.miss(`${target[1]}만 잡아요`);
        hide();
        ctx.later(() => t === turn && show(), 700);
        return;
      }
      rec.hits++;
      holes[h].classList.add('hit');
      tone([700, 1000], 0.07);
      draw();
      if (rec.hits >= need) {
        rec.done = true;
        ctx.later(() => ctx.finish(true), 450);
        return;
      }
      ctx.later(() => {
        if (t !== turn) return;
        hide();
        ctx.later(() => t === turn && show(), 400);
      }, 350);
    }

    draw();
    ctx.later(show, 700);
    return rec;
  },

  review(rec) {
    return el('div', { class: 'review-note' },
      rec.done ? `${rec.target} ${rec.need}번 잡았어요` : `${rec.target} ${rec.hits}번 잡았어요`);
  },
};

/* ---------- 놀이: 몸 어디 있지? ---------- */
const BODY_PART_NAMES = { eye: '눈', nose: '코', mouth: '입', ear: '귀', hair: '머리카락', hand: '손', foot: '발', tummy: '배' };
// 단계별 그림(얼굴 · 온몸)과 물어보는 곳
const BODY_LEVELS = [
  { scene: 'face', parts: ['eye', 'nose', 'mouth'] },
  { scene: 'face', parts: ['eye', 'nose', 'mouth', 'ear', 'hair'] },
  { scene: 'body', parts: ['eye', 'mouth', 'hand', 'foot', 'tummy', 'hair'] },
];

// 얼굴 (200×200). 누르는 곳마다 눈에 보이는 그림보다 넉넉한 투명 영역을 둠
const FACE_SVG = `
  <g class="bp" data-part="ear"><circle cx="30" cy="108" r="19" fill="#f6d2b0"/><circle cx="170" cy="108" r="19" fill="#f6d2b0"/>
    <circle cx="30" cy="108" r="24" fill="transparent"/><circle cx="170" cy="108" r="24" fill="transparent"/></g>
  <circle cx="100" cy="110" r="72" fill="#fbe0c6"/>
  <g class="bp" data-part="hair"><path d="M26 102 Q26 30 100 30 Q174 30 174 102 Q156 60 100 62 Q44 60 26 102Z" fill="#6b4f35"/></g>
  <circle cx="62" cy="134" r="10" fill="#f6b5ac" opacity=".7"/><circle cx="138" cy="134" r="10" fill="#f6b5ac" opacity=".7"/>
  <g class="bp" data-part="eye"><ellipse cx="72" cy="104" rx="9" ry="11" fill="#3b3226"/><ellipse cx="128" cy="104" rx="9" ry="11" fill="#3b3226"/>
    <circle cx="75" cy="100" r="3" fill="#fff"/><circle cx="131" cy="100" r="3" fill="#fff"/>
    <circle cx="72" cy="104" r="21" fill="transparent"/><circle cx="128" cy="104" r="21" fill="transparent"/></g>
  <g class="bp" data-part="nose"><ellipse cx="100" cy="128" rx="9" ry="7" fill="#e8a98a"/><circle cx="100" cy="127" r="15" fill="transparent"/></g>
  <g class="bp" data-part="mouth"><path d="M78 148 Q100 172 122 148" stroke="#d0574f" stroke-width="7" stroke-linecap="round" fill="none"/>
    <rect x="70" y="142" width="60" height="32" fill="transparent"/></g>`;

const BODY_SCENES = {
  face: { viewBox: '0 0 200 200', svg: FACE_SVG },
  body: {
    viewBox: '0 0 200 330',
    // 팔(소매 → 맨팔) 끝에 손이 붙고, 목 · 티셔츠 · 반바지 · 다리 · 신발이 이어지게
    svg: `
      <path d="M70 132 L54 160" stroke="#8fc1e8" stroke-width="24" stroke-linecap="round"/>
      <path d="M130 132 L146 160" stroke="#8fc1e8" stroke-width="24" stroke-linecap="round"/>
      <path d="M55 158 L40 194" stroke="#fbe0c6" stroke-width="16" stroke-linecap="round"/>
      <path d="M145 158 L160 194" stroke="#fbe0c6" stroke-width="16" stroke-linecap="round"/>
      <g class="bp" data-part="hand">
        <circle cx="37" cy="201" r="13" fill="#fbe0c6"/><circle cx="163" cy="201" r="13" fill="#fbe0c6"/>
        <ellipse cx="47" cy="196" rx="5" ry="4" fill="#fbe0c6" transform="rotate(-30 47 196)"/>
        <ellipse cx="153" cy="196" rx="5" ry="4" fill="#fbe0c6" transform="rotate(30 153 196)"/>
        <circle cx="37" cy="201" r="24" fill="transparent"/><circle cx="163" cy="201" r="24" fill="transparent"/></g>
      <rect x="90" y="104" width="20" height="22" rx="6" fill="#f3cfae"/>
      <rect x="77" y="228" width="18" height="50" rx="8" fill="#fbe0c6"/>
      <rect x="105" y="228" width="18" height="50" rx="8" fill="#fbe0c6"/>
      <path d="M66 200 H134 V236 Q134 240 130 240 H104 L100 222 L96 240 H70 Q66 240 66 236Z" fill="#6c8fb3"/>
      <g class="bp" data-part="tummy">
        <path d="M70 120 Q100 112 130 120 Q140 124 140 136 V206 Q140 214 132 214 H68 Q60 214 60 206 V136 Q60 124 70 120Z" fill="#8fc1e8"/>
        <path d="M88 119 Q100 130 112 119" stroke="#6fa6d6" stroke-width="4" fill="none" stroke-linecap="round"/>
        <path d="M100 176 l-9 -9 a6 6 0 0 1 9 -8 a6 6 0 0 1 9 8z" fill="#f7a8b8"/></g>
      <g class="bp" data-part="foot">
        <path d="M60 286 Q60 274 74 274 H92 Q96 274 96 280 V290 Q96 294 90 294 H66 Q60 294 60 286Z" fill="#e07a5f"/>
        <path d="M140 286 Q140 274 126 274 H108 Q104 274 104 280 V290 Q104 294 110 294 H134 Q140 294 140 286Z" fill="#e07a5f"/>
        <rect x="48" y="264" width="104" height="42" fill="transparent"/></g>
      <g transform="translate(40 -4) scale(.6)">${FACE_SVG}</g>`,
  },
};

function bodyScene(scene, extra = {}) {
  const node = el('div', { class: `body-scene ${scene}${extra.mini ? ' mini' : ''}` });
  node.innerHTML = `<svg viewBox="${BODY_SCENES[scene].viewBox}" role="img" aria-label="사람 그림">${BODY_SCENES[scene].svg}</svg>`;
  if (extra.mark) node.querySelector(`[data-part="${extra.mark}"]`)?.classList.add('good');
  return node;
}

const bodyGame = {
  id: 'body',
  title: '몸 어디 있지?',
  desc: '눈, 코, 입은 어디 있을까요?',
  skill: '말 이해 · 신체 개념',
  icon: '👀',
  color: '#fbe0c6',

  round(i, ctx) {
    const { scene, parts } = BODY_LEVELS[ctx.level];
    const part = pick(parts);
    const name = BODY_PART_NAMES[part];
    const rec = { scene, part, chosen: null };
    const board = bodyScene(scene);

    ctx.stage.append(prompt(`${topicParticle(name)} 어디 있어요?`), board);

    board.addEventListener('click', (e) => {
      const g = e.target.closest('.bp');
      if (!g || rec.chosen) return;
      const target = board.querySelector(`[data-part="${part}"]`);
      if (g.dataset.part !== part) {
        g.classList.remove('bad');
        void g.getBoundingClientRect();
        g.classList.add('bad');
        target.classList.add('hint');
        ctx.miss(`반짝이는 곳이 ${name}${topicParticle(name).endsWith('은') ? '이에요' : '예요'}`);
        return;
      }
      rec.chosen = part;
      target.classList.remove('hint');
      target.classList.add('good');
      ctx.finish(true);
    });

    return rec;
  },

  review(rec) {
    const name = BODY_PART_NAMES[rec.part];
    return el('div', { class: 'review-center' },
      el('div', {}, bodyScene(rec.scene, { mini: true, mark: rec.part }),
        el('div', { class: 'review-note' }, rec.chosen ? `${name}${objectParticle(name)} 찾았어요` : `${topicParticle(name)} 여기 있어요`)));
  },
};

/* ---------- 놀이: 큰 것, 작은 것 ---------- */
// 크기만 보고 고르도록 배경 없는 그림 글자로 (사진은 작게 줄이면 알아보기 어려움)
const SIZE_ITEMS = ['🍎', '🎈', '🐘', '🚗', '🐳', '🐸', '🍌', '🦋'];
const SIZE_TILE = { 2: 'clamp(130px, 40vw, calc(180px * var(--k)))', 3: 'clamp(96px, 28vw, calc(140px * var(--k)))' };
// 단계별 [앞 5문제, 뒤 5문제] 크기 비율 (크기 차이가 한눈에 보이게)
const SIZE_SCALES = [
  [[1, 0.45], [1, 0.5]],
  [[1, 0.5], [1, 0.7, 0.42]],
  [[1, 0.7, 0.42], [1, 0.74, 0.5]],
];

function sizeTile(item, scale, props = {}) {
  return el('div', { class: 'tile size-tile', ...props },
    el('span', { class: 'size-face', style: `transform:scale(${scale})` }, item));
}

const sizeGame = {
  id: 'size',
  title: '큰 것, 작은 것',
  desc: '큰 것과 작은 것을 골라요',
  skill: '크기 개념',
  icon: '🐘',
  color: '#e0e6f5',

  round(i, ctx) {
    const scales = shuffle(SIZE_SCALES[ctx.level][i < 5 ? 0 : 1]);
    const item = pick(SIZE_ITEMS);
    const ask = rand(2) ? 'big' : 'small';
    const answer = scales.indexOf(ask === 'big' ? Math.max(...scales) : Math.min(...scales));
    const rec = { item, scales, ask, answer, chosen: null };
    const word = scales.length === 2 ? (ask === 'big' ? '큰 것' : '작은 것') : (ask === 'big' ? '가장 큰 것' : '가장 작은 것');

    const buttons = scales.map((sc, k) => el('button', { class: 'tile choice size-tile', 'aria-label': `${k + 1}번`, onclick: () => choose(k) },
      el('span', { class: 'size-face', style: `transform:scale(${sc})` }, item)));
    ctx.stage.append(prompt(`${word}을 골라요`), choiceLabel(scales.length),
      el('div', { class: 'choices', style: `--choice-t:${SIZE_TILE[scales.length]}` }, buttons));

    autoHint(ctx, buttons[answer]);
    function choose(k) {
      if (k !== answer) {
        retryChoice(ctx, buttons[k], buttons[answer]);
        return;
      }
      rec.chosen = k;
      buttons[k].classList.add('good');
      ctx.finish(true);
    }

    return rec;
  },

  review(rec) {
    return el('div', {},
      el('div', { class: 'size-review' }, rec.scales.map((sc, k) =>
        sizeTile(rec.item, sc, { class: `tile size-tile${k === rec.answer ? ' good' : ''}`, style: '--t:56px' }))),
      el('div', { class: 'review-note' }, rec.ask === 'big' ? '큰 것 고르기' : '작은 것 고르기'));
  },
};

/* ---------- 놀이: 조각 퍼즐 ---------- */
const PUZZLE_PHOTOS = ['🍎', '🎈', '🐘', '🚗', '🐳', '🐸', '🦋', '🐥', '🐶'];
// 단계별 [앞 5문제, 뒤 5문제] [가로 조각 수, 세로 조각 수]
const PUZZLE_GRIDS = [
  [[2, 1], [2, 1]],
  [[2, 1], [2, 2]],
  [[2, 2], [3, 2]],
];
const PUZZLE_SIZE = 'clamp(200px, min(66vw, 38vh), calc(320px * var(--k)))';

function puzzlePiece(src, cols, rows, n) {
  const c = n % cols;
  const r = Math.floor(n / cols);
  return el('span', {
    class: 'puzzle-img',
    style: `background-image:url(${src});background-size:${cols * 100}% ${rows * 100}%;background-position:${cols > 1 ? (c / (cols - 1)) * 100 : 0}% ${rows > 1 ? (r / (rows - 1)) * 100 : 0}%`,
  });
}

const puzzleGame = {
  id: 'puzzle',
  title: '조각 퍼즐',
  desc: '조각을 옮겨 그림을 완성해요',
  skill: '공간 지각 · 소근육',
  icon: '🧩',
  color: '#f9e3c9',

  round(i, ctx) {
    const [cols, rows] = PUZZLE_GRIDS[ctx.level][i < 5 ? 0 : 1];
    const photo = pick(PUZZLE_PHOTOS);
    const src = photoSrc(PHOTOS[photo]);
    const count = cols * rows;
    const rec = { photo, cols, rows, misses: 0, done: false };
    let order;
    do order = shuffle(range(0, count - 1));
    while (count > 1 && order.every((v, k) => v === k));
    let selected = null;
    let drag = null;
    let placed = 0;

    const slots = range(0, count - 1).map((n) => el('button', { class: 'puzzle-slot', 'aria-label': `${n + 1}번 자리`, onclick: () => selected != null && drop(selected, n) }));
    const board = el('div', {
      class: `puzzle-board${ctx.level < 2 ? ' guide' : ''}`,
      style: `--p:${PUZZLE_SIZE};grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr);--guide:url(${src})`,
    }, slots);
    const pieces = order.map((n) => el('button', {
      class: 'puzzle-piece',
      'aria-label': '퍼즐 조각',
      style: `width:calc(var(--p) / ${cols});height:calc(var(--p) / ${rows})`,
    }, puzzlePiece(src, cols, rows, n)));

    ctx.stage.append(
      prompt('조각을 옮겨 그림을 완성해요'),
      board,
      el('div', { class: 'puzzle-pieces', style: `--p:calc(${PUZZLE_SIZE} * .8)` }, pieces),
      el('div', { class: 'draw-tip' }, '👆 조각을 끌어서 놓거나, 조각을 톡 누르고 자리를 톡 눌러요'),
    );

    const hit = (node, e) => {
      const r = node.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    };

    function select(k) {
      selected = selected === k ? null : k;
      pieces.forEach((p, j) => p.classList.toggle('sel', j === selected));
    }

    function drop(k, slot) {
      selected = null;
      pieces.forEach((p) => p.classList.remove('sel'));
      if (order[k] !== slot) {
        rec.misses++;
        slots.forEach((s, j) => s.classList.toggle('hint', j === order[k]));
        ctx.miss('반짝이는 자리에 놓아 볼까요?');
        return;
      }
      pieces[k].classList.add('used');
      slots.forEach((s) => s.classList.remove('hint'));
      slots[slot].replaceChildren(puzzlePiece(src, cols, rows, slot));
      slots[slot].classList.add('filled', 'pop');
      tone([520 + placed * 80], 0.07);
      if (++placed === count) {
        rec.done = true;
        board.classList.add('complete');
        ctx.later(() => ctx.finish(true), 500);
      }
    }

    pieces.forEach((p, k) => {
      const reset = () => {
        drag = null;
        p.classList.remove('dragging');
        p.style.transform = '';
        slots.forEach((s) => s.classList.remove('over'));
      };
      p.addEventListener('pointerdown', (e) => {
        if (p.classList.contains('used') || rec.done) return;
        e.preventDefault();
        p.setPointerCapture(e.pointerId);
        drag = { k, x0: e.clientX, y0: e.clientY, moved: false };
        p.classList.add('dragging');
      });
      p.addEventListener('pointermove', (e) => {
        if (drag?.k !== k) return;
        const dx = e.clientX - drag.x0;
        const dy = e.clientY - drag.y0;
        if (Math.hypot(dx, dy) > 8) drag.moved = true;
        p.style.transform = `translate(${dx}px, ${dy}px)`;
        slots.forEach((s) => s.classList.toggle('over', !s.classList.contains('filled') && hit(s, e)));
      });
      p.addEventListener('pointerup', (e) => {
        if (drag?.k !== k) return;
        const { moved } = drag;
        reset();
        // 끌지 않고 톡 누르면 고르기만 하고, 자리를 눌러서 놓을 수도 있음
        if (!moved) { select(k); return; }
        const s = slots.findIndex((sn) => !sn.classList.contains('filled') && hit(sn, e));
        if (s >= 0) drop(k, s);
      });
      p.addEventListener('pointercancel', reset);
    });

    return rec;
  },

  review(rec) {
    const note = !rec.done ? '끝까지 하지 못했어요'
      : rec.misses === 0 ? '한 번도 안 틀리고 완성했어요'
      : `${rec.misses}번 틀리고 완성했어요`;
    return el('div', {},
      el('div', { class: 'review-items' }, pic(rec.photo), el('span', {}, ` ${rec.cols * rec.rows}조각`)),
      el('div', { class: 'review-note' }, note));
  },

  badge(rec) {
    if (rec.passed) return null;
    return rec.correct ? ['good', '완성'] : ['pass', '완성'];
  },
};

/* ---------- 놀이: 무엇에 쓰는 걸까? (기능 · 종류로 고르기) ---------- */
// 그림마다 해당하는 쓰임 (비행기처럼 두 가지에 다 맞는 것은 다른 문제의 보기로 나오지 않게)
const USE_ITEMS = {
  '🍎': ['eat'], '🍌': ['eat'], '🍇': ['eat'], '🥕': ['eat'], '🍉': ['eat'], '🍪': ['eat'],
  '🚗': ['ride'], '🚌': ['ride'], '🚲': ['ride'], '⛵': ['ride'], '🚂': ['ride'], '✈️': ['ride', 'fly'],
  '👕': ['wear'], '👗': ['wear'], '👖': ['wear'], '🧥': ['wear'],
  '🦋': ['fly'], '🐝': ['fly'], '🐦': ['fly'], '🎈': ['fly'],
  '🪥': ['wash'], '🧼': ['wash'], '🛁': ['wash'],
};
const USE_ASKS = [
  { id: 'eat', say: '먹는 것을 골라요' },
  { id: 'ride', say: '타는 것을 골라요' },
  { id: 'wear', say: '입는 것을 골라요' },
  { id: 'fly', say: '하늘을 나는 것을 골라요' },
  { id: 'wash', say: '씻을 때 쓰는 것을 골라요' },
];
// 단계별 [앞 5문제, 뒤 5문제] 보기 개수, 나오는 쓰임
const USE_CHOICES = [[2, 2], [2, 3], [3, 4]];
const USE_LEVEL_ASKS = [['eat', 'ride', 'wear'], ['eat', 'ride', 'wear', 'fly'], ['eat', 'ride', 'wear', 'fly', 'wash']];

const useGame = {
  id: 'use',
  title: '무엇에 쓰는 걸까?',
  desc: '먹는 것, 타는 것을 골라요',
  skill: '말 이해 · 생각하기',
  icon: '🍽️',
  color: '#fde7d2',

  round(i, ctx) {
    const ask = pick(USE_ASKS.filter((a) => USE_LEVEL_ASKS[ctx.level].includes(a.id)));
    const items = Object.keys(USE_ITEMS);
    const answer = pick(items.filter((e) => USE_ITEMS[e].includes(ask.id)));
    const count = levelChoices(USE_CHOICES, ctx, i);
    // 보기는 서로 다른 쓰임에서 하나씩 (같은 쓰임 그림이 두 개면 헷갈림)
    const otherAsks = shuffle(USE_LEVEL_ASKS[ctx.level].filter((a) => a !== ask.id));
    const wrongs = otherAsks.slice(0, count - 1).map((a) => pick(items.filter((e) => USE_ITEMS[e].includes(a) && !USE_ITEMS[e].includes(ask.id))));
    while (wrongs.length < count - 1) {
      wrongs.push(pick(items.filter((e) => !USE_ITEMS[e].includes(ask.id) && !wrongs.includes(e))));
    }
    const choices = shuffle([answer, ...wrongs]);
    const rec = { ask: ask.id, say: ask.say, answer, choices, chosen: null };
    const render = photoRenderer(choices);

    const buttons = choices.map((c) => el('button', { class: 'tile choice', 'aria-label': c, onclick: () => choose(c) }, render(c)));
    ctx.stage.append(prompt(ask.say), choiceLabel(choices.length),
      el('div', { class: 'choices', style: choicesStyle(choices.length) }, buttons));

    autoHint(ctx, buttons[choices.indexOf(answer)]);
    function choose(c) {
      const btn = buttons[choices.indexOf(c)];
      if (c !== answer) {
        retryChoice(ctx, btn, buttons[choices.indexOf(answer)]);
        return;
      }
      rec.chosen = c;
      btn.classList.add('good');
      ctx.finish(true);
    }

    return rec;
  },

  review(rec) {
    return el('div', {},
      el('div', { class: 'review-items' }, rec.choices.map((c) =>
        el('span', { class: c === rec.answer ? 'use-answer' : '' }, photoRenderer(rec.choices)(c)))),
      el('div', { class: 'review-note' }, `${rec.say.replace('을 골라요', '')}: ${rec.answer}`));
  },
};

/* ---------- 놀이: 쑥쑥이 따라 하기 (동작 모방) ---------- */
// 쑥쑥이가 보여 주는 동작을 아이가 따라 하면 보호자가 '했어요'를 누름
const IMITATE_ACTIONS = [
  { icon: '👏', say: '박수 짝짝', anim: 'clap' },
  { icon: '👋', say: '손 흔들기', anim: 'wave' },
  { icon: '🙌', say: '만세', anim: 'up' },
  { icon: '🙆', say: '머리에 손 올리기', anim: 'bob' },
  { icon: '🦶', say: '발 쿵쿵', anim: 'stomp' },
  { icon: '👃', say: '코 콕', anim: 'poke' },
  { icon: '😝', say: '메롱', anim: 'bob' },
  { icon: '🫶', say: '하트 만들기', anim: 'beat' },
];
// 단계별 한 번에 보여 주는 동작 수
const IMITATE_STEPS = [1, 1, 2];

const imitateGame = {
  id: 'imitate',
  title: '쑥쑥이 따라 하기',
  desc: '쑥쑥이처럼 몸으로 따라 해요',
  skill: '모방 · 몸 놀이',
  icon: '👏',
  color: '#e2f1fb',

  round(i, ctx) {
    const acts = sample(IMITATE_ACTIONS, IMITATE_STEPS[ctx.level]);
    const say = acts.length === 1 ? `${acts[0].say}! 따라 해 봐요` : `${acts[0].say} 하고, ${acts[1].say}! 따라 해 봐요`;
    const rec = { acts: acts.map((a) => a.icon), say, done: false };
    let k = 0;

    const show = el('div', { class: 'imitate-show' });
    function play() {
      // 동작이 두 개면 차례로 보여 줌
      const a = acts[k % acts.length];
      show.replaceChildren(
        el('div', { class: 'imitate-mascot' }, mascot('happy', 'bounce')),
        el('div', { class: `imitate-act anim-${a.anim}` }, a.icon),
        el('div', { class: 'imitate-name' }, acts.map((x, j) => el('span', { class: x === a ? 'on' : '' }, x.say)).flatMap((n, j) => (j ? [' → ', n] : [n]))));
      if (acts.length > 1 && ++k < acts.length) ctx.later(play, 1800);
    }
    play();

    ctx.stage.append(
      prompt(say),
      show,
      el('div', { class: 'imitate-tip' }, '👪 아이가 따라 하면 [했어요]를 눌러 주세요'),
      el('div', { class: 'btn-row' },
        el('button', { class: 'btn-main alt', onclick: () => { k = 0; play(); speak(say); } }, '🔁 다시 보기'),
        el('button', { class: 'btn-main', onclick: () => { rec.done = true; ctx.finish(true); } }, '✅ 했어요!')),
    );

    return rec;
  },

  review(rec) {
    return el('div', {},
      el('div', { class: 'review-items' }, rec.acts.join(' ')),
      el('div', { class: 'review-note' }, rec.say.replace('! 따라 해 봐요', '')));
  },
};

/* ---------- 놀이: 이게 뭐예요? (말해 보기 · 표현 언어) ---------- */
// 쉬움: 듣고 따라 말하기(모방) → 보통: 첫소리 힌트로 말하기 → 어려움: 혼자 이름 말하기
// 아이가 말했는지는 보호자가 [말했어요]로 알려 줌. 힌트 · 같이 말하기를 쓰면 '다시 해서 맞음'
const SAY_PROMPTS = ['따라 말해 볼까요?', '이게 뭐예요?', '이게 뭐예요?'];
// 실제 사진이 있는 쉬운 낱말 (두 글자 안팎, 아이가 자주 보는 것)
const SAY_WORDS = [
  ['사과', '🍎'], ['바나나', '🍌'], ['딸기', '🍓'], ['수박', '🍉'], ['당근', '🥕'], ['우유', '🥛'], ['밥', '🍚'], ['과자', '🍪'],
  ['강아지', '🐶'], ['고양이', '🐱'], ['토끼', '🐰'], ['돼지', '🐷'], ['코끼리', '🐘'], ['기린', '🦒'], ['나비', '🦋'], ['물고기', '🐟'],
  ['공', '⚽'], ['풍선', '🎈'], ['곰인형', '🧸'], ['자동차', '🚗'], ['버스', '🚌'], ['자전거', '🚲'], ['비행기', '✈️'], ['우산', '☂️'],
];

const sayGame = {
  id: 'say',
  title: '이게 뭐예요? (말해 보기)',
  desc: '그림을 보고 이름을 말해요',
  skill: '표현 언어 · 이름 말하기',
  icon: '💬',
  color: '#fde2ec',
  optional: true, // 보호자가 옆에서 들어 줘야 해서 오늘의 학습에서는 뺌

  round(i, ctx) {
    const [word, e] = pick(SAY_WORDS);
    const rec = { word, e };
    const label = el('div', { class: 'say-word' }, word);
    label.hidden = ctx.level > 0;
    const model = () => {
      label.hidden = false;
      if (ctx.level > 0) ctx.nudge(`${word}! 따라 말해 볼까요?`);
      else speak(`${word}! 따라 말해 볼까요?`);
    };
    const firstSound = () => {
      ctx.nudge(`${word[0]}…`);
      label.hidden = false;
      label.textContent = `${word[0]}${'○'.repeat(word.length - 1)}`;
    };
    ctx.stage.append(
      prompt(ctx.level === 0 ? `${word}! ${SAY_PROMPTS[0]}` : SAY_PROMPTS[1]),
      el('div', { class: 'say-pic' }, pic(e)),
      label,
      el('button', { class: 'btn-main say-done', onclick: () => ctx.finish(true) }, '✅ 말했어요!'),
      el('div', { class: 'btn-row say-actions' },
        ctx.level === 1 ? el('button', { class: 'btn-main alt', onclick: firstSound }, '💡 첫소리') : null,
        el('button', { class: 'btn-main alt', onclick: model }, ctx.level === 0 ? '🔁 다시 듣기' : '🔊 같이 말해요')),
      el('div', { class: 'imitate-tip' }, '👪 아이가 말하면 [말했어요]를 눌러 주세요. 비슷하게 말해도 괜찮아요.'),
    );
    return rec;
  },

  review(rec) {
    return el('div', {},
      el('div', { class: 'review-items' }, el('span', {}, pic(rec.e))),
      el('div', { class: 'review-note' }, rec.word));
  },
};

/* ---------- 놀이: 두 단계 지시 따르기 ---------- */
// 단계별 그림 수, 차례로 누를 수
const STEPS_PICS = [4, 6, 6];
const STEPS_COUNT = [2, 2, 3];

const stepsGame = {
  id: 'steps',
  title: '차례대로 눌러요',
  desc: '말을 듣고 순서대로 눌러요',
  skill: '듣기 · 기억',
  icon: '👆',
  color: '#e6e0f7',

  round(i, ctx) {
    const words = sample(LISTEN_WORDS, STEPS_PICS[ctx.level]);
    const seq = words.slice(0, STEPS_COUNT[ctx.level]);
    const shown = shuffle(words);
    const say = `${seq.map(([w]) => `${w}${objectParticle(w)}`).join(' 누르고, ')} 눌러요`;
    const rec = { seq: seq.map(([, e]) => e), words: seq.map(([w]) => w), say, done: false };
    const render = photoRenderer(shown.map(([, e]) => e));
    let at = 0;

    const buttons = shown.map(([w, e]) => el('button', { class: 'tile choice steps-tile', 'aria-label': w, onclick: () => tap(e) },
      render(e), el('span', { class: 'steps-num' })));
    ctx.stage.append(prompt(say),
      el('div', { class: 'choices', style: choicesStyle(shown.length > 4 ? 3 : 2) }, buttons));

    function tap(e) {
      const k = shown.findIndex(([, x]) => x === e);
      if (buttons[k].classList.contains('done')) return;
      if (e !== rec.seq[at]) {
        buttons.forEach((b) => b.classList.remove('hint'));
        buttons[shown.findIndex(([, x]) => x === rec.seq[at])].classList.add('hint');
        ctx.miss(`${rec.words[at]}${objectParticle(rec.words[at])} 먼저 눌러요`);
        return;
      }
      buttons.forEach((b) => b.classList.remove('hint'));
      buttons[k].classList.add('done', 'good');
      buttons[k].querySelector('.steps-num').textContent = String(at + 1);
      tone([600 + at * 120], 0.07);
      if (++at === rec.seq.length) {
        rec.done = true;
        ctx.finish(true);
      }
    }

    return rec;
  },

  review(rec) {
    return el('div', {},
      el('div', { class: 'review-items' }, rec.seq.map((e, k) => el('span', {}, `${k + 1}`, pic(e)))),
      el('div', { class: 'review-note' }, rec.say));
  },
};

/* ---------- 듣고 고르는 놀이의 공통 진행 ---------- */
// 보기 개수별 보기 크기 (그림 하나만 보고 고르므로 크게)
const BIG_CHOICE = {
  2: 'clamp(124px, 38vw, calc(170px * var(--k)))',
  3: 'clamp(96px, 28vw, calc(140px * var(--k)))',
  4: 'clamp(86px, 21vw, calc(124px * var(--k)))',
};
// 보기 중 정답 하나를 고르고, 틀리면 정답이 반짝여 다시 고르게 함
// wide: 문장이 긴 보기는 가로로 긴 줄 모양으로
function choiceRound(ctx, { say, choices, answer, render = String, top = null, rec = {}, wide = false }) {
  Object.assign(rec, { say, choices, answer, chosen: null });
  const ans = choices.indexOf(answer);
  const buttons = choices.map((c, k) => el('button', { class: `tile choice${wide ? ' wide-choice' : ''}`, 'aria-label': `${k + 1}번 보기`, onclick: () => choose(k) }, render(c)));
  ctx.stage.append(...[prompt(say), top, choiceLabel(choices.length),
    el('div', { class: `choices${wide ? ' wide-choices' : ''}`, style: `--choice-t:${BIG_CHOICE[choices.length] ?? BIG_CHOICE[4]}` }, buttons)].filter(Boolean));

  autoHint(ctx, buttons[ans]);
  function choose(k) {
    if (k !== ans) {
      retryChoice(ctx, buttons[k], buttons[ans]);
      return;
    }
    rec.chosen = k;
    buttons[k].classList.add('good');
    ctx.finish(true);
  }
  return rec;
}

// 결과 화면: 보기를 늘어놓고 정답에 표시
function choiceReview(rec, render = String) {
  return el('div', {},
    el('div', { class: 'review-items choice-review' }, rec.choices.map((c) =>
      el('span', { class: c === rec.answer ? 'use-answer' : '' }, render(c)))),
    el('div', { class: 'review-note' }, rec.say));
}

// 단계별 보기 개수 표: [단계] 또는 [단계][앞 5문제, 뒤 5문제]
// 보호자가 '보기 개수'를 정했으면 그 수로 (그 놀이 표의 최대 개수를 넘지 않게, 난이도 알아보기는 그대로)
function levelChoices(table, ctx, i) {
  const row = table[ctx.level];
  const base = Array.isArray(row) ? row[i < 5 ? 0 : 1] : row;
  if (!settings.choiceN || ctx.testRound) return base;
  return Math.max(2, Math.min(settings.choiceN, Math.max(...table.flat())));
}
// 단계별 [앞 5문제, 뒤 5문제] 보기 개수 (여러 놀이가 같이 씀)
const BASIC_CHOICES = [[2, 2], [2, 3], [3, 4]];
const basicChoiceCount = (ctx, i) => levelChoices(BASIC_CHOICES, ctx, i);

/* ---------- 놀이: 소리 듣고 찾기 ---------- */
// 어려움에서는 동물 말고 탈것 · 물건 소리도 나옴
const SOUND_ITEMS = [
  ['🐶', '멍멍', 0], ['🐱', '야옹', 0], ['🐮', '음매', 0], ['🐷', '꿀꿀', 0], ['🐸', '개굴개굴', 0],
  ['🐔', '꼬끼오', 0], ['🦆', '꽥꽥', 1], ['🐑', '메에', 1], ['🐝', '윙윙', 1],
  ['🚗', '빵빵', 2], ['🚂', '칙칙폭폭', 2], ['🚑', '삐뽀삐뽀', 2], ['🔔', '딸랑딸랑', 2], ['⏰', '따르릉', 2],
];

const soundGame = {
  id: 'sound',
  title: '소리 듣고 찾기',
  desc: '멍멍! 누구 소리일까요?',
  skill: '듣고 구분하기',
  icon: '🐶',
  color: '#fbe8d0',

  round(i, ctx) {
    const pool = SOUND_ITEMS.filter(([, , lv]) => lv <= ctx.level);
    const picks = sample(pool, basicChoiceCount(ctx, i));
    const [answer, sound] = picks[0];
    const rec = choiceRound(ctx, {
      say: `"${sound}" 소리는 누구일까요?`,
      choices: shuffle(picks.map(([e]) => e)),
      answer,
      top: el('button', { class: 'sound-play', onclick: () => speak(`${sound}! ${sound}!`) }, '🔊 ', el('b', {}, sound)),
    });
    ctx.later(() => speak(`${sound}! ${sound}!`), 1600);
    return rec;
  },

  review: (rec) => choiceReview(rec),
};

/* ---------- 놀이: 무엇을 하고 있나요? (동작 이해) ---------- */
const VERB_ITEMS = [
  ['🛌', '자는'], ['🏃', '달리는'], ['😭', '우는'], ['🛀', '목욕하는'], ['🏊', '수영하는'],
  ['🚴', '자전거 타는'], ['💃', '춤추는'], ['🧗', '올라가는'], ['😂', '웃는'], ['🙋', '손 드는'],
];

const verbGame = {
  id: 'verb',
  title: '무엇을 하고 있나요?',
  desc: '자는 친구, 달리는 친구를 찾아요',
  skill: '동작 이해',
  icon: '🏃',
  color: '#e1efe0',

  round(i, ctx) {
    const picks = sample(VERB_ITEMS, basicChoiceCount(ctx, i));
    return choiceRound(ctx, {
      say: `${picks[0][1]} 친구를 골라요`,
      choices: shuffle(picks.map(([e]) => e)),
      answer: picks[0][0],
    });
  },

  review: (rec) => choiceReview(rec),
};

/* ---------- 놀이: 색깔 · 모양 이름 ---------- */
const COLOR_NAMES = [['빨간', '#ef4444'], ['노란', '#facc15'], ['파란', '#3b82f6'], ['초록', '#22c55e'], ['보라', '#a855f7'], ['주황', '#f97316']];
// 나란히 놓으면 헷갈리는 색
const COLOR_LOOKALIKE = { 주황: ['빨간', '노란'], 보라: ['파란'] };
const SHAPE_NAMES = { circle: '동그라미', triangle: '세모', square: '네모', star: '별', heart: '하트' };
const SHAPE_PATHS = {
  circle: '<circle cx="50" cy="50" r="40"/>',
  triangle: '<path d="M50 10 L92 86 H8 Z" stroke-linejoin="round"/>',
  square: '<rect x="12" y="12" width="76" height="76" rx="8"/>',
  star: '<path d="M50 6 L62 38 L96 38 L68 58 L79 92 L50 72 L21 92 L32 58 L4 38 L38 38 Z"/>',
  heart: '<path d="M50 88 C10 60 4 34 22 20 C36 9 48 18 50 28 C52 18 64 9 78 20 C96 34 90 60 50 88 Z"/>',
};

// 보기 하나 = [모양, 색 이름]
function shapeNode([shape, color]) {
  const node = el('span', { class: 'shape-pic' });
  const fill = color ? COLOR_NAMES.find(([n]) => n === color)[1] : '#8a8fa0';
  node.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true" fill="${fill}" stroke="${fill}" stroke-width="2">${SHAPE_PATHS[shape]}</svg>`;
  return node;
}

const colorGame = {
  id: 'color',
  title: '색깔 · 모양 이름',
  desc: '빨간색은? 동그라미는?',
  skill: '기초 개념',
  icon: '🎨',
  color: '#fde2e2',

  round(i, ctx) {
    const n = basicChoiceCount(ctx, i);
    let colors = shuffle(COLOR_NAMES.map(([c]) => c));
    // 쉬움 · 보통: 빨강 · 노랑 · 파랑 · 초록처럼 한눈에 다른 색끼리만 (주황 · 보라는 어려움에서)
    if (ctx.level < 2) colors = colors.filter((c) => !COLOR_LOOKALIKE[c]);
    else {
      // 어려움: 주황 · 보라도 나오지만 헷갈리는 색과는 같이 안 나옴 (보기 4개가 안 되면 기본 4색으로)
      const clash = (c, d) => COLOR_LOOKALIKE[c]?.includes(d) || COLOR_LOOKALIKE[d]?.includes(c);
      const ok = colors.reduce((acc, c) => (acc.some((d) => clash(c, d)) ? acc : [...acc, c]), []);
      colors = ok.length >= 4 ? ok : colors.filter((c) => !COLOR_LOOKALIKE[c]);
    }
    const shapes = shuffle(Object.keys(SHAPE_NAMES));
    // 쉬움: 색깔만(모두 동그라미) / 보통: 앞은 색깔, 뒤는 모양(모두 회색) / 어려움: 뒤는 '빨간 세모'처럼 둘 다
    const mode = ctx.level === 0 ? 'color' : ctx.level === 1 ? (i < 5 ? 'color' : 'shape') : (i < 5 ? 'shape' : 'both');
    let choices;
    let say;
    if (mode === 'color') {
      choices = colors.slice(0, n).map((c) => ['circle', c]);
      say = `${choices[0][1]}색을 골라요`;
    } else if (mode === 'shape') {
      choices = shapes.slice(0, n).map((s) => [s, null]);
      say = `${SHAPE_NAMES[choices[0][0]]}${objectParticle(SHAPE_NAMES[choices[0][0]])} 골라요`;
    } else {
      // 정답과 색만 같은 것, 모양만 같은 것을 섞어서 둘 다 들어야 맞힐 수 있게
      const [s0, s1] = shapes;
      const [c0, c1] = colors;
      choices = [[s0, c0], [s0, c1], [s1, c0], [s1, c1]].slice(0, n);
      say = `${c0} ${SHAPE_NAMES[s0]}${objectParticle(SHAPE_NAMES[s0])} 골라요`;
    }
    const answer = choices[0];
    const rec = choiceRound(ctx, { say, choices: shuffle(choices), answer, render: shapeNode });
    rec.key = `${mode}|${answer.join()}|${n}`;
    return rec;
  },

  review: (rec) => choiceReview(rec, shapeNode),
};

/* ---------- 놀이: 숫자와 개수 짝짓기 ---------- */
const NUMBER_WORDS = ['', '한', '두', '세', '네', '다섯'];
const NUMBER_ITEMS = [['🍎', '사과'], ['⭐', '별'], ['🐥', '병아리'], ['🎈', '풍선'], ['🍓', '딸기']];
const NUMBER_MAX = [3, 4, 5];

function dotsNode([emoji, count]) {
  return el('span', { class: `num-dots n${count}` }, range(1, count).map(() => el('i', {}, emoji)));
}

const numberGame = {
  id: 'number',
  title: '숫자와 개수 짝짓기',
  desc: '숫자만큼 있는 것을 찾아요',
  skill: '수 개념',
  icon: '3️⃣',
  color: '#dfe9f7',

  round(i, ctx) {
    const [emoji, name] = pick(NUMBER_ITEMS);
    const counts = sample(range(1, NUMBER_MAX[ctx.level]), basicChoiceCount(ctx, i));
    const n = counts[0];
    const choices = shuffle(counts.map((c) => [emoji, c]));
    return choiceRound(ctx, {
      say: `${name}${topicParticle(name).endsWith('은') ? '이' : '가'} ${NUMBER_WORDS[n]} 개 있는 것을 골라요`,
      choices,
      answer: choices.find(([, c]) => c === n),
      render: dotsNode,
      top: el('div', { class: 'num-big' }, String(n)),
    });
  },

  review: (rec) => choiceReview(rec, dotsNode),
};

/* ---------- 놀이: 반대 개념 (많다 · 적다처럼 서로 맞서는 개념 짝) ---------- */
// 그림 두 장이 서로 반대인 짝. 그림은 [글자 그림] 또는 [그리는 함수]
const svgPic = (body, vb = '0 0 100 100') => () => {
  const n = el('span', { class: 'opp-pic' });
  n.innerHTML = `<svg viewBox="${vb}" aria-hidden="true">${body}</svg>`;
  return n;
};
const manyPic = (n) => () => el('span', { class: `num-dots n${n}` }, range(1, n).map(() => el('i', {}, '🍎')));
const OPPOSITES = [
  { level: 0, a: ['많은 것', manyPic(5)], b: ['적은 것', manyPic(1)] },
  { level: 0, a: ['뜨거운 것', () => '🔥'], b: ['차가운 것', () => '🧊'] },
  { level: 0, a: ['낮', () => '☀️'], b: ['밤', () => '🌙'] },
  { level: 1, a: ['긴 것', svgPic('<rect x="4" y="42" width="92" height="16" rx="8" fill="#f97316"/>')], b: ['짧은 것', svgPic('<rect x="36" y="42" width="28" height="16" rx="8" fill="#f97316"/>')] },
  { level: 1, a: ['열린 책', () => '📖'], b: ['닫힌 책', () => '📕'] },
  { level: 1, a: ['웃는 얼굴', () => '😄'], b: ['우는 얼굴', () => '😭'] },
  { level: 2, a: ['상자 안에 있는 공', svgPic('<rect x="14" y="30" width="72" height="60" rx="6" fill="#d9b07c"/><rect x="20" y="36" width="60" height="48" rx="4" fill="#f3dfbf"/><circle cx="50" cy="66" r="14" fill="#ef4444"/>')],
    b: ['상자 밖에 있는 공', svgPic('<rect x="6" y="40" width="58" height="50" rx="6" fill="#d9b07c"/><rect x="11" y="45" width="48" height="40" rx="4" fill="#f3dfbf"/><circle cx="82" cy="76" r="14" fill="#ef4444"/>')] },
  { level: 2, a: ['가득 찬 컵', svgPic('<path d="M25 15 H75 L68 90 H32 Z" fill="#e8f1fb" stroke="#9fc2e6" stroke-width="3"/><path d="M27 22 H73 L68 88 H32 Z" fill="#60a5fa"/>')],
    b: ['텅 빈 컵', svgPic('<path d="M25 15 H75 L68 90 H32 Z" fill="#e8f1fb" stroke="#9fc2e6" stroke-width="3"/>')] },
];

const oppositeGame = {
  id: 'opposite',
  title: '반대 개념',
  desc: '많다 · 적다, 길다 · 짧다',
  skill: '개념 이해',
  icon: '↔️',
  color: '#e8e1f6',

  round(i, ctx) {
    const pair = pick(OPPOSITES.filter((o) => o.level <= ctx.level));
    const flip = rand(2);
    const [want, other] = flip ? [pair.b, pair.a] : [pair.a, pair.b];
    const rec = choiceRound(ctx, {
      say: `${want[0]}${objectParticle(want[0])} 골라요`,
      choices: shuffle([want, other]),
      answer: want,
      render: ([, draw]) => draw(),
    });
    rec.key = want[0];
    return rec;
  },

  review: (rec) => choiceReview(rec, ([, draw]) => draw()),
};

/* ---------- 놀이: 이럴 땐 어떻게 해요? (원인과 결과) ---------- */
const NEED_CLASH = [['☂️', '🧥'], ['🍚', '🥛'], ['🧻', '🧼']];
const NEEDS = [
  { icon: '🌧️', say: '비가 와요', need: '☂️', level: 0 },
  { icon: '🥶', say: '추워요', need: '🧥', level: 0 },
  { icon: '😋', say: '배고파요', need: '🍚', level: 0 },
  { icon: '😴', say: '졸려요', need: '🛏️', level: 0 },
  { icon: '🖐️', say: '손이 더러워요', need: '🧼', level: 1 },
  { icon: '🏃', say: '많이 뛰어서 목말라요', need: '🥛', level: 1 },
  { icon: '🤧', say: '콧물이 나요', need: '🧻', level: 1 },
  { icon: '🌑', say: '깜깜해요', need: '🔦', level: 2 },
  { icon: '🦷', say: '이에 음식이 끼었어요', need: '🪥', level: 2 },
  { icon: '🦵', say: '무릎이 까졌어요', need: '🩹', level: 2 },
];

const needGame = {
  id: 'need',
  title: '이럴 땐 어떻게 해요?',
  desc: '비가 오면 무엇이 필요할까요?',
  skill: '원인과 결과',
  icon: '☂️',
  color: '#dcecf8',

  round(i, ctx) {
    const pool = NEEDS.filter((x) => x.level <= ctx.level);
    const q = pick(pool);
    // 이것도 맞다고 할 수 있는 보기는 빼기 (비 올 때 외투, 배고플 때 우유, 손이 더러울 때 휴지)
    const clash = NEED_CLASH.filter((pair) => pair.includes(q.need)).flat();
    const wrongs = sample(NEEDS.filter((x) => x !== q && x.need !== q.need && !clash.includes(x.need)), basicChoiceCount(ctx, i) - 1).map((x) => x.need);
    const rec = choiceRound(ctx, {
      say: `${q.say}. 무엇이 필요할까요?`,
      choices: shuffle([q.need, ...wrongs]),
      answer: q.need,
      // 무릎 그림은 정답 그림(밴드)과 같아서 다친 무릎 대신 우는 얼굴로
      top: el('div', { class: 'need-scene' }, q.icon === q.need ? '😣' : q.icon),
    });
    rec.situation = q.say;
    return rec;
  },

  review: (rec) => choiceReview(rec),
};

/* ---------- 놀이: 번갈아 쌓기 (차례 지키기) ---------- */
// 아이와 쑥쑥이가 블록을 하나씩 번갈아 쌓음. 쑥쑥이 차례에 누르면 '기다려요'
const TURN_BLOCKS = [4, 6, 8];
const TURN_WAIT = [1200, 1600, 2200];
const BLOCK_COLORS = ['#ef4444', '#facc15', '#3b82f6', '#22c55e', '#a855f7', '#f97316', '#ec4899', '#14b8a6'];

const turnGame = {
  id: 'turn',
  title: '번갈아 쌓기',
  desc: '쑥쑥이랑 차례차례 쌓아요',
  skill: '차례 지키기',
  icon: '🧱',
  color: '#fbe3d6',
  total: 5,

  round(i, ctx) {
    const total = TURN_BLOCKS[ctx.level];
    const rec = { total, round: i, early: 0, done: false };
    let placed = 0;
    let myTurn = true;

    const slots = range(1, total).map(() => el('div', { class: 'turn-slot' }));
    const tower = el('div', { class: 'turn-tower' }, slots.slice().reverse());
    const who = el('div', { class: 'turn-who' });
    const btn = el('button', { class: 'turn-btn', onclick: tap }, '🧱 내 블록 쌓기');
    ctx.stage.append(prompt('쑥쑥이랑 번갈아 쌓아요'), tower, who, btn);

    function addBlock(mine) {
      slots[placed].replaceWith(slots[placed] = el('div', { class: `turn-block pop${mine ? ' mine' : ''}`, style: `--c:${BLOCK_COLORS[placed % BLOCK_COLORS.length]}` }, mine ? '🙂' : '🌱'));
      placed++;
      tone([440 + placed * 60], 0.07);
    }

    function draw() {
      who.replaceChildren(myTurn
        ? el('span', { class: 'turn-mine' }, '👉 내 차례!')
        : el('span', { class: 'turn-wait' }, mascot('smile'), ' 쑥쑥이 차례 · 기다려요'));
      btn.classList.toggle('waiting', !myTurn);
    }

    function tap() {
      if (rec.done) return;
      if (!myTurn) {
        rec.early++;
        btn.classList.remove('nope');
        void btn.offsetWidth;
        btn.classList.add('nope');
        ctx.miss('기다려요. 지금은 쑥쑥이 차례예요');
        return;
      }
      addBlock(true);
      if (placed >= total) return end();
      myTurn = false;
      draw();
      speak('이번엔 쑥쑥이 차례!');
      ctx.later(() => {
        addBlock(false);
        if (placed >= total) return end();
        myTurn = true;
        draw();
        speak('내 차례!');
      }, TURN_WAIT[ctx.level]);
    }

    function end() {
      rec.done = true;
      who.replaceChildren(el('span', { class: 'turn-mine' }, '🎉 다 쌓았어요!'));
      btn.disabled = true;
      ctx.later(() => ctx.finish(true), 600);
    }

    draw();
    return rec;
  },

  review(rec) {
    return el('div', { class: 'review-note' },
      !rec.done ? '끝까지 하지 못했어요' : rec.early ? `블록 ${rec.total}개 · 차례 전에 ${rec.early}번 눌렀어요` : `블록 ${rec.total}개를 차례대로 잘 쌓았어요`);
  },
};

/* ---------- 놀이: 기다리기 연습 ---------- */
// 모래시계가 다 내려갈 때까지 기다리면 선물 상자가 열림. 중간에 누르면 '아직이에요'
const WAIT_SECONDS = [[3, 5], [5, 8], [8, 12]];
const WAIT_PRIZES = ['⭐', '🍓', '🐥', '🌈', '🎈', '🦋', '🍪', '🧸'];

const waitGame = {
  id: 'wait',
  title: '기다리기 연습',
  desc: '모래시계가 끝날 때까지 기다려요',
  skill: '기다리기 · 참기',
  icon: '⏳',
  color: '#f5ecd3',
  total: 5,

  round(i, ctx) {
    const sec = WAIT_SECONDS[ctx.level][i < 3 ? 0 : 1];
    const prize = pick(WAIT_PRIZES);
    const rec = { sec, prize, early: 0, done: false };
    const start = Date.now();

    const fill = el('div', { class: 'wait-fill' });
    const box = el('button', { class: 'wait-box', 'aria-label': '선물 상자', onclick: tap }, '🎁');
    const left = el('div', { class: 'wait-left' }, `${sec}`);
    ctx.stage.append(
      prompt(`손을 무릎에 두고 기다려요`),
      el('div', { class: 'wait-glass' }, el('div', { class: 'wait-bar' }, fill), left),
      box,
      el('div', { class: 'imitate-tip' }, '모래시계가 다 내려가면 상자가 열려요'));
    fill.style.transition = `width ${sec}s linear`;
    requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = '0%'; }));

    const tick = () => {
      if (rec.done) return;
      const remain = Math.max(0, Math.ceil(sec - (Date.now() - start) / 1000));
      left.textContent = String(remain);
      if (remain === 0) open();
      else ctx.later(tick, 250);
    };
    ctx.later(tick, 250);

    function tap() {
      if (rec.done) return;
      rec.early++;
      box.classList.remove('nope');
      void box.offsetWidth;
      box.classList.add('nope');
      ctx.miss('아직이에요. 조금만 더 기다려요');
    }

    function open() {
      rec.done = true;
      box.textContent = prize;
      box.classList.add('opened', 'pop');
      speak('잘 기다렸어요!');
      tone([523, 659, 784], 0.12);
      ctx.later(() => ctx.finish(true), 900);
    }

    return rec;
  },

  review(rec) {
    return el('div', { class: 'review-note' },
      !rec.done ? '끝까지 하지 못했어요' : rec.early ? `${rec.sec}초 · 중간에 ${rec.early}번 눌렀어요 ${rec.prize}` : `${rec.sec}초를 잘 기다렸어요 ${rec.prize}`);
  },
};

/* ---------- 우리 아이 카드: 내 사진 · 보호자 목소리 (우리 사진 찾기 · 우리 집 말하기 카드 · 오늘의 학습) ---------- */
// 사진과 목소리는 서버로 보내지 않고 이 기기(브라우저)의 IndexedDB에만 저장 (localStorage 5MB 한계를 피함)
// 카드 목록(번호 · 이름)만 localStorage에 두고, 사진 · 목소리는 'img:번호' · 'voice:번호'로 IndexedDB에 둠
// 예전(v156까지)에는 사진을 localStorage에 글자(data URL)로 저장했음 → 처음 열 때 IndexedDB로 옮김
const FAMILY_KEY = 'familyPhotos';
const TALK_CUSTOM_KEY = 'talkCustom';
const CARD_KEYS = [FAMILY_KEY, TALK_CUSTOM_KEY];
const CARD_PX = 400;          // 사진은 400px 정사각형 JPEG로 줄여 저장 (장당 30KB 안팎)
const VOICE_MAX_MS = 6000;    // 녹음은 6초까지 (카드 한 장에 한마디)

let mediaDbP = null;
function mediaDb() {
  mediaDbP ??= new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('idb'));
    const req = indexedDB.open('ssuk-media', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('media');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('idb'));
    req.onblocked = () => reject(new Error('idb'));
  });
  mediaDbP.catch(() => { mediaDbP = null; });
  return mediaDbP;
}
function mediaWrite(fn) {
  return mediaDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction('media', 'readwrite');
    fn(tx.objectStore('media'));
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error || new Error('idb'));
  }));
}
function mediaAll() {
  return mediaDb().then((db) => new Promise((resolve, reject) => {
    const st = db.transaction('media').objectStore('media');
    const keys = st.getAllKeys();
    const vals = st.getAll();
    vals.onsuccess = () => resolve(keys.result.map((k, i) => [k, vals.result[i]]));
    vals.onerror = () => reject(vals.error);
  }));
}

// 화면에서 쓰는 주소 (blob: URL). 열 때 한 번 다 읽어 둠 (카드는 많아야 수십 장)
const mediaUrls = new Map();
let mediaLoaded = false;
function mediaRemember(key, blob) {
  if (mediaUrls.has(key)) URL.revokeObjectURL(mediaUrls.get(key));
  mediaUrls.set(key, URL.createObjectURL(blob));
}
function mediaForget(key) {
  if (mediaUrls.has(key)) URL.revokeObjectURL(mediaUrls.get(key));
  mediaUrls.delete(key);
}
const dataUrlBlob = (url) => fetch(url).then((r) => r.blob());
const blobDataUrl = (blob) => new Promise((resolve, reject) => {
  const fr = new FileReader();
  fr.onload = () => resolve(fr.result);
  fr.onerror = () => reject(fr.error);
  fr.readAsDataURL(blob);
});

// 예전 방식(localStorage 안의 사진 글자)을 IndexedDB로 옮김. 다 옮긴 다음에만 목록에서 사진 글자를 지움
async function migrateCardPhotos() {
  for (const key of CARD_KEYS) {
    const list = store.get(key, []);
    const old = list.filter((p) => typeof p.img === 'string' && p.img.startsWith('data:'));
    if (!old.length) continue;
    const blobs = await Promise.all(old.map((p) => dataUrlBlob(p.img)));
    await mediaWrite((st) => old.forEach((p, i) => st.put(blobs[i], `img:${p.id}`)));
    old.forEach((p, i) => mediaRemember(`img:${p.id}`, blobs[i]));
    store.set(key, list.map(({ img, ...p }) => (img?.startsWith('data:') ? p : { ...p, img })));
  }
}

async function loadMedia() {
  try {
    for (const [k, v] of await mediaAll()) if (v instanceof Blob) mediaRemember(k, v);
    await migrateCardPhotos();
  } catch {}
  mediaLoaded = true;
  // 말하기 탭이 먼저 열려 있었으면 사진을 넣어 다시 그림
  if (document.querySelector('.screen.home .talk-group') && store.get('homeTab', 'today') === 'talk') showHome('talk');
}

// 카드 목록 + 사진 · 목소리 주소 (사진을 못 찾은 카드는 빼고 보여 줌)
const cardImg = (p) => mediaUrls.get(`img:${p.id}`) || p.img || '';
const cardList = (key) => store.get(key, [])
  .map((p) => ({ ...p, img: cardImg(p), voice: mediaUrls.get(`voice:${p.id}`) || null }))
  .filter((p) => p.img || !mediaLoaded);
const familyList = () => cardList(FAMILY_KEY);
const talkCustomList = () => cardList(TALK_CUSTOM_KEY);
const myCardCount = () => familyList().length + talkCustomList().length;

// 사진 고르기 → 가운데를 정사각형으로 잘라 400px JPEG로 줄임
function pickPhoto() {
  return new Promise((resolve) => {
    const input = el('input', { type: 'file', accept: 'image/*' });
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      const img = new Image();
      img.onload = () => {
        const side = Math.min(img.width, img.height);
        const c = document.createElement('canvas');
        c.width = c.height = CARD_PX;
        c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, CARD_PX, CARD_PX);
        URL.revokeObjectURL(img.src);
        c.toBlob((blob) => resolve(blob ? { blob, dataUrl: () => c.toDataURL('image/jpeg', 0.8) } : null), 'image/jpeg', 0.8);
      };
      img.onerror = () => resolve(null);
      img.src = URL.createObjectURL(file);
    });
    input.click();
  });
}

// 저장 공간이 모자라면 false
function savePhotoList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list.map(({ voice, ...p }) => (p.img?.startsWith('blob:') ? (({ img, ...q }) => q)(p) : p))));
    return true;
  } catch {
    toast('저장 공간이 모자라요. 사진을 몇 장 지워 주세요.');
    return false;
  }
}

const photoId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// 사진 카드 하나 더하기: 사진은 IndexedDB에 (안 되는 아주 오래된 브라우저만 예전처럼 목록 안에)
async function addCard(key, name, photo) {
  const id = photoId();
  let entry = { id, name };
  try {
    await mediaWrite((st) => st.put(photo.blob, `img:${id}`));
    mediaRemember(`img:${id}`, photo.blob);
  } catch {
    entry = { id, name, img: photo.dataUrl() };
  }
  if (!savePhotoList(key, [...store.get(key, []), entry])) return false;
  navigator.storage?.persist?.().catch(() => {});
  sendLog({ t: 'result', game: 'mycard', page: 'ssuk_card_create' });
  return true;
}

function deleteCard(key, id) {
  savePhotoList(key, store.get(key, []).filter((p) => p.id !== id));
  mediaWrite((st) => { st.delete(`img:${id}`); st.delete(`voice:${id}`); }).catch(() => {});
  mediaForget(`img:${id}`);
  mediaForget(`voice:${id}`);
}

/* 보호자 목소리: 녹음해서 카드 소리로 씀 */
let voiceAudio = null;
function stopVoice() {
  if (!voiceAudio) return;
  voiceAudio.onended = voiceAudio.onerror = null;
  voiceAudio.pause();
  voiceAudio = null;
}
// 녹음한 목소리를 틀고, 틀 수 없으면 쑥쑥 목소리로 읽음
function playVoice(url, fallbackText) {
  stopSpeak();
  const a = new Audio(url);
  voiceAudio = a;
  const fail = () => { if (voiceAudio === a) { voiceAudio = null; if (fallbackText) speak(fallbackText, true); } };
  a.onended = () => { if (voiceAudio === a) voiceAudio = null; };
  a.onerror = fail;
  a.play().catch(fail);
}
// 내 카드를 누른 기록 (같은 카드는 10초에 한 번만)
const cardPlayAt = new Map();
function logCardPlay(id, voiced) {
  if (Date.now() - (cardPlayAt.get(id) || 0) < 10000) return;
  cardPlayAt.set(id, Date.now());
  sendLog({ t: 'result', game: 'mycard', page: voiced ? 'ssuk_card_play-voice' : 'ssuk_card_play' });
}

let recording = null;
const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
async function startRecording() {
  stopSpeak();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t));
  const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks = [];
  mr.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  const done = new Promise((resolve) => {
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve(chunks.length ? new Blob(chunks, { type: mr.mimeType || type || 'audio/webm' }) : null);
    };
  });
  mr.start();
  return { mr, done, started: Date.now() };
}

// 카드 한 장의 목소리 버튼: 녹음 → 멈추기 → 저장 / 들어 보기 · 다시 녹음 · 지우기
function voiceControls(p, redraw) {
  const box = el('div', { class: 'voice-ctl' });
  const draw = () => {
    if (p.voice) {
      box.replaceChildren(
        el('button', { class: 'chip voice-on', onclick: () => playVoice(p.voice, p.name) }, '▶ 내 목소리'),
        el('button', { class: 'chip', onclick: record }, '🎙️ 다시'),
        el('button', { class: 'chip', onclick: removeVoice }, '목소리 지우기'));
    } else {
      box.replaceChildren(el('button', { class: 'chip voice-rec', onclick: record }, '🎙️ 내 목소리로 녹음'));
    }
  };
  const removeVoice = () => {
    mediaWrite((st) => st.delete(`voice:${p.id}`)).catch(() => {});
    mediaForget(`voice:${p.id}`);
    redraw();
  };
  async function record() {
    if (recording) return;
    if (!canRecord()) { toast('이 브라우저에서는 녹음을 할 수 없어요. 크롬 · 사파리 최신 버전에서 해 주세요.'); return; }
    if (IN_APP) { toast('카카오톡 · 네이버 앱 안에서는 녹음이 안 될 수 있어요. 크롬 · 사파리로 열어 주세요.'); }
    try {
      recording = await startRecording();
    } catch {
      toast('마이크를 쓸 수 없어요. 브라우저에서 마이크를 허용해 주세요.');
      return;
    }
    const rec = recording;
    const stop = () => { clearInterval(tick); clearTimeout(limit); if (rec.mr.state !== 'inactive') rec.mr.stop(); };
    const left = el('span', {}, '');
    const stopBtn = el('button', { class: 'chip voice-stop', onclick: stop }, '⏹ 다 말했어요 ', left);
    const tick = setInterval(() => { left.textContent = `(${Math.max(0, Math.ceil((VOICE_MAX_MS - (Date.now() - rec.started)) / 1000))})`; }, 250);
    const limit = setTimeout(stop, VOICE_MAX_MS);
    box.replaceChildren(el('span', { class: 'voice-dot', 'aria-hidden': 'true' }), el('b', { class: 'voice-say' }, `“${p.name}” 하고 말해 주세요`), stopBtn);
    stopBtn.focus();
    const blob = await rec.done;
    recording = null;
    if (!blob || Date.now() - rec.started < 400) { toast('녹음이 너무 짧아요. 다시 해 주세요.'); draw(); return; }
    try {
      await mediaWrite((st) => st.put(blob, `voice:${p.id}`));
    } catch {
      toast('목소리를 저장하지 못했어요. 기기 저장 공간을 확인해 주세요.');
      draw();
      return;
    }
    mediaRemember(`voice:${p.id}`, blob);
    navigator.storage?.persist?.().catch(() => {});
    sendLog({ t: 'result', game: 'mycard', page: 'ssuk_voice_record' });
    toast('목소리를 저장했어요 🎙️');
    redraw();
  }
  draw();
  return box;
}

// 이 기기에만 저장된다는 안내 + 백업 안내 (사파리는 7일 동안 안 열면 지울 수 있음)
function cardStorageNote() {
  return el('div', { class: 'card-store-note' },
    el('b', {}, '🔒 사진과 목소리는 이 기기에만 저장돼요'),
    el('span', {}, '서버로 보내지 않아요. 대신 휴대폰을 바꾸거나 브라우저 데이터를 지우면 함께 사라져요. 아이폰 사파리는 7일 동안 사이트를 열지 않으면 지울 수도 있어요(홈 화면에 추가해 두면 괜찮아요).'),
    el('button', { class: 'pill-btn', onclick: () => { sendLog({ t: 'result', game: 'mycard', page: 'ssuk_backup_open' }); goBackup(); } }, '💾 기록 옮기기에서 파일로 보관하기'));
}

// 이름 · 문장과 사진을 받아 목록에 더하는 칸 (가족 사진 · 말하기 카드가 같이 씀)
function photoAdder({ key, placeholder, button, redraw }) {
  const name = el('input', { class: 'fb-nick', maxlength: '16', placeholder });
  const status = el('p', { class: 'fb-status', role: 'status' });
  const add = el('button', { class: 'btn-main', onclick: async () => {
    if (!name.value.trim()) { status.textContent = '이름(말)을 먼저 적어 주세요.'; name.focus(); return; }
    const photo = await pickPhoto();
    if (!photo) return;
    if (await addCard(key, name.value.trim(), photo)) {
      toast('카드를 만들었어요. 아래에서 🎙️ 내 목소리로 녹음해 보세요.');
      redraw();
    }
  } }, button);
  return el('section', { class: 'fb-form' }, name, status, add, cardStorageNote());
}

function photoList(key, list, redraw) {
  return el('div', { class: 'my-photos' }, list.length
    ? list.map((p) => el('div', { class: 'my-photo' },
      el('img', { src: p.img, alt: '' }),
      el('b', {}, p.name),
      voiceControls(p, redraw),
      el('button', { class: 'chip', onclick: () => { deleteCard(key, p.id); redraw(); } }, '카드 지우기')))
    : el('p', { class: 'muted my-photos-empty' }, '아직 사진이 없어요.'));
}


function showFamilySetup(after = null) {
  const list = familyList();
  const redraw = () => showFamilySetup(after);
  toolScreen('우리 사진',
    el('p', { class: 'sub' }, '가족, 선생님, 친구 얼굴이나 아이 컵 · 가방 · 좋아하는 장난감 사진을 넣으면 "엄마는 어디 있어요?", "컵은 어디 있어요?" 놀이를 할 수 있어요. 2장 이상 넣어 주세요.'),
    el('p', { class: 'sub' }, '🏫 센터 · 어린이집에서는 교실 물건과 선생님 사진을 넣어 보세요. 아이가 매일 보는 진짜 사진이라 그림보다 쉽게 알아봐요.'),
    photoAdder({
      key: FAMILY_KEY,
      placeholder: '이름 (예: 엄마, 김 선생님, 내 컵, 우리 교실)',
      button: '📷 사진 골라서 넣기',
      redraw,
    }),
    el('h2', { class: 'fb-title' }, `넣은 사진 (${list.length}장)`),
    el('p', { class: 'sub' }, '🎙️ 엄마 · 아빠 목소리로 이름을 녹음해 두면, 말하기 카드에서 누를 때 그 목소리가 나와요. 넣은 사진은 말하기 카드(한 장씩 · 문장 만들기)에 나오고, 2장 이상이면 오늘의 학습 마지막 놀이도 ‘우리 사진 찾기’가 돼요.'),
    photoList(FAMILY_KEY, list, redraw),
    list.length >= 2 ? el('button', { class: 'btn-main', onclick: () => playGame(familyGame) }, '▶ 우리 사진 찾기 놀이 시작') : null);
}

const familyGame = {
  id: 'family',
  title: '우리 사진 찾기',
  desc: '엄마, 선생님, 내 컵… 진짜 사진으로 찾아요',
  skill: '이름 알기 · 사진 일반화',
  icon: '👨‍👩‍👧',
  color: '#fde7ef',
  // 보호자가 사진을 넣어야 하는 놀이라 돌아가며 나오는 오늘의 학습 목록(DAILY_GAMES)에서는 빼 두고,
  // 사진이 2장 이상이면 dailyPlan()이 매일 마지막 놀이(2문제)를 이 놀이로 바꿔 넣음
  optional: true,
  ready: () => familyList().length >= 2,

  round(i, ctx) {
    const people = familyList();
    const face = (id) => {
      const p = people.find((x) => x.id === id);
      return p ? el('img', { class: 'family-face', src: p.img, alt: '' }) : '?';
    };
    // 보통 · 어려움의 뒤쪽 문제: 사진을 보고 이름을 말해 보기 (찾기 → 말하기로 넓힘)
    if (ctx.level > 0 && i >= 5 && i % 2 === 1) {
      const p = pick(people);
      const rec = { answer: p.id, choices: [p.id], speakName: true };
      const label = el('div', { class: 'say-word' }, p.name);
      label.hidden = true;
      ctx.stage.append(
        prompt('이름을 말해 볼까요?'),
        el('div', { class: 'say-pic' }, face(p.id)),
        label,
        el('button', { class: 'btn-main say-done', onclick: () => ctx.finish(true) }, '✅ 말했어요!'),
        el('div', { class: 'btn-row say-actions' },
          el('button', { class: 'btn-main alt', onclick: () => { label.hidden = false; if (p.voice) playVoice(p.voice, p.name); else ctx.nudge(`${p.name}! 따라 말해 볼까요?`); } }, '🔊 같이 말해요')),
        el('div', { class: 'imitate-tip' }, '👪 아이가 말하면 [말했어요]를 눌러 주세요. 손짓이나 비슷한 소리도 좋아요.'),
      );
      return rec;
    }
    const picks = sample(people, Math.min(people.length, levelChoices([2, 3, 4], ctx, i)));
    const answer = picks[0];
    const rec = choiceRound(ctx, {
      say: `${topicParticle(answer.name)} 어디 있어요?`,
      choices: shuffle(picks.map((p) => p.id)),
      answer: answer.id,
      render: face,
    });
    rec.face = face;
    return rec;
  },

  review: (rec) => {
    const mini = (id) => {
      const p = familyList().find((x) => x.id === id);
      return p ? el('img', { class: 'family-face mini', src: p.img, alt: '' }) : '?';
    };
    if (!rec.speakName) return choiceReview(rec, mini);
    const p = familyList().find((x) => x.id === rec.answer);
    return el('div', {}, el('div', { class: 'review-items' }, el('span', {}, mini(rec.answer))), el('div', { class: 'review-note' }, `이름 말하기${p ? `: ${p.name}` : ''}`));
  },
};

function showTalkCardEditor() {
  const list = talkCustomList();
  toolScreen('우리 집 말하기 카드',
    el('p', { class: 'sub' }, '아이가 좋아하는 간식, 장난감, 장소 사진으로 말하기 카드를 만들어요. 누르면 적은 말을 소리로 말해 줘요. 🎙️ 보호자 목소리로 녹음하면 그 목소리로 말해요.'),
    photoAdder({
      key: TALK_CUSTOM_KEY,
      placeholder: '말 (예: 딸기 주세요, 곰 인형 줘요)',
      button: '📷 사진 골라서 카드 만들기',
      redraw: showTalkCardEditor,
    }),
    el('h2', { class: 'fb-title' }, `만든 카드 (${list.length}장)`),
    photoList(TALK_CUSTOM_KEY, list, showTalkCardEditor),
    familyList().length ? el('p', { class: 'sub' }, `‘우리 사진’에 넣은 사진 ${familyList().length}장도 말하기 카드(한 장씩 · 문장 만들기)에 함께 나와요. 오늘의 학습에는 ‘우리 사진’에 넣은 사진만 나와요.`) : null,
    el('button', { class: 'btn-main alt', onclick: () => showHome('talk') }, '🗣️ 말하기로 돌아가기'));
}

/* ---------- 놀이: 이럴 땐 뭐라고 해요? (사회적 말) ---------- */
const SOCIAL_SITUATIONS = [
  { icon: '🎁', say: '선물을 받았어요', answer: ['🙏', '고마워요'] },
  { icon: '💥', say: '친구와 부딪혔어요', answer: ['🙇', '미안해요'] },
  { icon: '🌅', say: '아침에 선생님을 만났어요', answer: ['👋', '안녕하세요'] },
  { icon: '🍚', say: '밥을 먹기 전이에요', answer: ['🥄', '잘 먹겠습니다'] },
  { icon: '🩹', say: '친구가 넘어졌어요', answer: ['🤗', '괜찮아?'] },
  { icon: '🧸', say: '친구랑 같이 놀고 싶어요', answer: ['🤝', '같이 놀자'] },
  { icon: '🌙', say: '잠자러 가요', answer: ['😴', '안녕히 주무세요'] },
  { icon: '🎂', say: '친구의 생일이에요', answer: ['🎉', '생일 축하해'] },
];
const SOCIAL_LEVEL_COUNT = [4, 6, 8];
const phraseCard = ([icon, text]) => el('span', { class: 'phrase-card' }, el('span', { class: 'phrase-icon' }, icon), el('b', {}, text));

const socialGame = {
  id: 'social',
  title: '이럴 땐 뭐라고 해요?',
  desc: '고마워요, 미안해요를 골라요',
  skill: '사회성 · 말하기',
  icon: '🙏',
  color: '#fde2e2',

  round(i, ctx) {
    const pool = SOCIAL_SITUATIONS.slice(0, SOCIAL_LEVEL_COUNT[ctx.level]);
    const q = pick(pool);
    const wrongs = sample(pool.filter((x) => x !== q), basicChoiceCount(ctx, i) - 1).map((x) => x.answer);
    const rec = choiceRound(ctx, {
      say: `${q.say}. 뭐라고 말할까요?`,
      choices: shuffle([q.answer, ...wrongs]),
      answer: q.answer,
      render: phraseCard,
      top: el('div', { class: 'need-scene' }, q.icon),
    });
    rec.situation = q.say;
    return rec;
  },

  review: (rec) => choiceReview(rec, phraseCard),
};

/* ---------- 놀이: 무엇이 없어졌을까? (기억) ---------- */
const MISSING_ITEMS = ['🍎', '🍌', '🚗', '⭐', '🎈', '🐳', '🐸', '🦋', '⚽', '🌸'];
const MISSING_COUNT = [3, 4, 5];
const MISSING_VIEW = [3500, 3500, 3000];

const missingGame = {
  id: 'missing',
  title: '무엇이 없어졌을까?',
  desc: '잘 보고, 사라진 것을 찾아요',
  skill: '기억 · 주의집중',
  icon: '🔎',
  color: '#e1ecf8',

  round(i, ctx) {
    const items = sample(MISSING_ITEMS, MISSING_COUNT[ctx.level]);
    const gone = rand(items.length);
    const missing = items[gone];
    const rec = { items, missing };
    const row = (hide) => el('div', { class: 'missing-row' }, items.map((e, k) =>
      el('div', { class: `tile missing-tile${hide && k === gone ? ' blank' : ''}` }, hide && k === gone ? '?' : e)));

    ctx.stage.append(prompt('잘 보고 기억해요'), row(false));
    ctx.later(() => {
      ctx.stage.replaceChildren();
      // 남아 있는 그림 중에서 보기를 골라, 무엇이 사라졌는지 비교하며 찾게 함
      const others = sample(items.filter((e) => e !== missing), basicChoiceCount(ctx, i) - 1);
      choiceRound(ctx, { say: '무엇이 없어졌나요?', choices: shuffle([missing, ...others]), answer: missing, top: row(true), rec });
    }, MISSING_VIEW[ctx.level]);
    return rec;
  },

  review: (rec) => el('div', {},
    el('div', { class: 'review-items' }, rec.items.join(' ')),
    el('div', { class: 'review-note' }, `없어진 것: ${rec.missing}`)),
};

/* ---------- 놀이: 다른 곳 찾기 (위 · 아래 두 그림 비교) ---------- */
// 차이는 아주 분명하게만: 그림 하나가 통째로 없어지거나, 색과 모양이 전혀 다른 그림으로 바뀜
// 난이도는 차이 개수 · 그림 개수로만 올림. 한 장면 안에 같은 색 묶음 그림은 함께 나오지 않게 함
const DIFF_GROUPS = [
  [['사과', '🍎'], ['풍선', '🎈'], ['자동차', '🚗']],
  [['바나나', '🍌'], ['별', '⭐'], ['버스', '🚌']],
  [['고래', '🐳'], ['나비', '🦋']],
  [['개구리', '🐸'], ['나무', '🌳']],
  [['포도', '🍇'], ['우산', '☂️']],
  [['꽃', '🌸']],
  [['당근', '🥕']],
  [['곰 인형', '🧸']],
  [['공', '⚽']],
  [['코끼리', '🐘']],
];
// 단계별 [앞 5문제, 뒤 5문제]: [그림 수, 다른 곳 수]
const DIFF_LEVELS = [[[3, 1], [3, 1]], [[4, 1], [4, 2]], [[4, 2], [6, 3]]];
const subjectParticle = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c % 28 ? '이' : '가'; };
// 받침이 없거나 ㄹ받침이면 '로', 나머지는 '으로'
const toParticle = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c % 28 && c % 28 !== 8 ? '으로' : '로'; };

function diffPanel(items, cols, onPick, mini = false) {
  return el('div', { class: `diff-panel${mini ? ' mini' : ''}`, style: `--cols:${cols}` },
    items.map((it, k) => {
      const attrs = { class: `tile diff-cell${it ? '' : ' blank'}` };
      if (!mini) {
        attrs['aria-label'] = it ? it[0] : '빈칸';
        attrs.onclick = () => onPick(k);
      }
      return el(mini ? 'div' : 'button', attrs, it ? it[1] : '');
    }));
}

const diffGame = {
  id: 'diff',
  title: '다른 곳 찾기',
  desc: '위와 아래 그림에서 다른 곳을 찾아요',
  skill: '시각 비교 · 주의집중',
  icon: '🪞',
  color: '#f3e3f1',

  round(i, ctx) {
    const [size, count] = DIFF_LEVELS[ctx.level][i < 5 ? 0 : 1];
    const changes = range(1, count).map(() => (Math.random() < 0.5 ? 'gone' : 'swap'));
    const swaps = changes.filter((c) => c === 'swap').length;
    // 색 묶음마다 그림 하나씩: 앞은 장면, 뒤는 바뀔 그림
    const picks = sample(DIFF_GROUPS, size + swaps).map((g) => pick(g));
    const top = picks.slice(0, size);
    const fresh = picks.slice(size);
    const diffs = sample(range(0, size - 1), count).sort((a, b) => a - b);
    const bottom = [...top];
    diffs.forEach((k, n) => { bottom[k] = changes[n] === 'swap' ? fresh.shift() : null; });
    const cols = size <= 4 ? size : 3;
    const rec = { top, bottom, diffs, cols, found: [] };

    const panels = [diffPanel(top, cols, choose), diffPanel(bottom, cols, choose)];
    const cellsAt = (k) => panels.map((p) => p.children[k]);
    const dots = el('div', { class: 'diff-dots', 'aria-label': `다른 곳 ${count}개` }, diffs.map(() => el('i')));
    const say = count === 1 ? '위와 아래에서 다른 곳을 찾아요' : `위와 아래에서 다른 곳 ${count}개를 찾아요`;
    ctx.stage.append(prompt(say), dots,
      el('div', { class: 'diff-board' }, panels[0], el('div', { class: 'diff-split', 'aria-hidden': 'true' }), panels[1]));

    const nextDiff = () => diffs.find((k) => !rec.found.includes(k));
    autoHint(ctx, cellsAt(nextDiff())[1]);
    let done = false;

    function choose(k) {
      if (done || rec.found.includes(k)) return;
      if (!diffs.includes(k)) {
        const wrong = cellsAt(k);
        retryChoice(ctx, wrong[0], cellsAt(nextDiff())[1]);
        wrong[1].classList.add('bad', 'tried');
        wrong[1].disabled = true;
        return;
      }
      rec.found.push(k);
      for (const c of cellsAt(k)) {
        c.classList.remove('hint');
        c.classList.add('good', 'found', 'pop');
      }
      dots.children[rec.found.length - 1].classList.add('on');
      const [a, b] = [top[k], bottom[k]];
      speak(b ? `${a[0]}${subjectParticle(a[0])} ${b[0]}${toParticle(b[0])} 바뀌었어요` : `${a[0]}${subjectParticle(a[0])} 없어졌어요`);
      if (rec.found.length === count) {
        done = true;
        ctx.later(() => ctx.finish(true), 1300);
      } else {
        autoHint(ctx, cellsAt(nextDiff())[1]);
      }
    }
    return rec;
  },

  review(rec) {
    const mark = (panel) => { rec.diffs.forEach((k) => panel.children[k].classList.add('good')); return panel; };
    return el('div', { class: 'diff-board review' },
      mark(diffPanel(rec.top, rec.cols, null, true)),
      mark(diffPanel(rec.bottom, rec.cols, null, true)));
  },
};

/* ---------- 놀이: 반쪽 그림 찾기 (부분과 전체) ---------- */
const HALF_ITEMS = ['🍎', '🐘', '🚗', '🦋', '🐳', '⭐', '🍌', '🐸', '✈️', '🎈', '🌸', '🐧'];
const halfPic = (e, side) => el('span', { class: `half-pic ${side}` }, el('span', {}, e));

const halfGame = {
  id: 'half',
  title: '반쪽 그림 찾기',
  desc: '반쪽만 보고 무엇인지 맞혀요',
  skill: '부분과 전체',
  icon: '🌗',
  color: '#efe6d6',

  round(i, ctx) {
    const picks = sample(HALF_ITEMS, basicChoiceCount(ctx, i));
    const answer = picks[0];
    const side = ctx.level === 2 && rand(2) ? 'right' : 'left';
    const rec = choiceRound(ctx, {
      say: '반쪽 그림은 무엇일까요?',
      choices: shuffle(picks),
      answer,
      top: el('div', { class: 'tile half-tile' }, halfPic(answer, side)),
    });
    rec.side = side;
    return rec;
  },

  review: (rec) => choiceReview(rec),
};

/* ---------- 놀이: 안전한 것 · 위험한 것 ---------- */
const DANGER_ITEMS = ['🔥', '🔪', '🔌', '💊', '✂️'];
// 풍선은 터진 조각이 목에 걸릴 수 있어 '안전한 장난감'에서 뺌
const SAFE_ITEMS = ['🧸', '⚽', '📚', '🖍️', '🧩', '🪀'];

const safetyGame = {
  id: 'safety',
  title: '안전한 것 · 위험한 것',
  desc: '만지면 위험한 것을 알아요',
  skill: '생활 안전',
  icon: '⚠️',
  color: '#fde8cc',

  round(i, ctx) {
    const n = basicChoiceCount(ctx, i);
    // 어려움 뒤쪽은 거꾸로 '안전하게 놀 수 있는 것' 고르기
    const askSafe = ctx.level === 2 && i >= 5 && rand(2);
    const answer = pick(askSafe ? SAFE_ITEMS : DANGER_ITEMS);
    const wrongs = sample(askSafe ? DANGER_ITEMS : SAFE_ITEMS, n - 1);
    const rec = choiceRound(ctx, {
      say: askSafe ? '안전하게 갖고 놀 수 있는 것을 골라요' : '만지면 위험한 것을 골라요',
      choices: shuffle([answer, ...wrongs]),
      answer,
    });
    rec.mode = askSafe ? 'safe' : 'danger';
    return rec;
  },

  review: (rec) => choiceReview(rec),
};

/* ---------- 놀이: 같은 무리끼리 모으기 (종류 나누기) ---------- */
const GROUPS = [
  { key: 'fruit', name: '과일', icon: '🍎', items: ['🍌', '🍇', '🍓', '🍉', '🍊', '🍐'] },
  { key: 'animal', name: '동물', icon: '🐶', items: ['🐱', '🐸', '🐘', '🐰', '🐻', '🐷'] },
  { key: 'ride', name: '탈것', icon: '🚗', items: ['🚌', '✈️', '🚲', '🚂', '⛵', '🚒'] },
  { key: 'cloth', name: '옷', icon: '👕', items: ['👖', '👗', '🧥', '👚', '🩳', '👔'] },
];
const GROUP_BASKETS = [2, 2, 3];
const GROUP_COUNTS = [[3, 4], [4, 5], [5, 6]];

const groupGame = {
  id: 'group',
  title: '같은 무리끼리 모으기',
  desc: '과일은 과일끼리, 동물은 동물끼리',
  skill: '종류 나누기',
  icon: '🗂️',
  color: '#e4f1dc',

  round(i, ctx) {
    const cats = sample(GROUPS, GROUP_BASKETS[ctx.level]);
    const n = GROUP_COUNTS[ctx.level][i < 5 ? 0 : 1];
    // 바구니마다 하나씩은 꼭 들어가게
    const items = shuffle([...cats.map((c) => pick(c.items)), ...range(1, n - cats.length).map(() => pick(pick(cats).items))]);
    const keyOf = (it) => GROUPS.find((g) => g.items.includes(it))?.key;
    return dragSortRound(ctx, {
      say: '같은 무리끼리 바구니에 넣어요',
      items,
      baskets: cats.map((c) => ({ key: c.key, label: el('span', { class: 'group-label' }, el('span', {}, c.icon), el('b', {}, c.name)) })),
      keyOf,
      render: (it) => el('span', { class: 'emoji-piece' }, it),
      rec: { cats: cats.map((c) => c.key) },
    });
  },

  review(rec) {
    return el('div', {},
      el('div', { class: 'review-items' }, rec.items.join(' ')),
      el('div', { class: 'review-note' }, !rec.done ? '끝까지 하지 못했어요' : rec.misses ? `${rec.misses}번 틀리고 다 나눴어요` : '한 번도 안 틀리고 다 나눴어요'));
  },

  badge(rec) {
    if (rec.passed) return null;
    return rec.correct ? ['good', '잘 나눴어요'] : ['pass', '완성'];
  },
};

/* ---------- 놀이: 날씨와 하루 ---------- */
const WEATHER_QS = [
  { tag: 'hot', icon: '☀️', say: '더운 날 입는 옷을 골라요', items: ['🩳', '👒', '🩴'], level: 0 },
  { tag: 'cold', icon: '❄️', say: '추운 날 입는 것을 골라요', items: ['🧣', '🧤', '🧥'], level: 0 },
  { tag: 'rain', icon: '🌧️', say: '비 오는 날 필요한 것을 골라요', items: ['☔', '👢'], level: 0 },
  { tag: 'night', icon: '🌙', say: '밤에 하는 일을 골라요', items: ['😴', '🛏️'], level: 1 },
  { tag: 'morning', icon: '🌅', say: '아침에 일어날 때 울리는 것을 골라요', items: ['⏰'], level: 2 },
];

const weatherGame = {
  id: 'weather',
  title: '날씨와 하루',
  desc: '추운 날, 더운 날 무엇을 입을까?',
  skill: '시간 · 날씨 개념',
  icon: '🌤️',
  color: '#dcefff',

  round(i, ctx) {
    const pool = WEATHER_QS.filter((q) => q.level <= ctx.level);
    const q = pick(pool);
    const answer = pick(q.items);
    const wrongs = sample(pool.filter((x) => x !== q).flatMap((x) => x.items), basicChoiceCount(ctx, i) - 1);
    const rec = choiceRound(ctx, {
      say: q.say,
      choices: shuffle([answer, ...wrongs]),
      answer,
      top: el('div', { class: 'need-scene' }, q.icon),
    });
    rec.tag = q.tag;
    return rec;
  },

  review: (rec) => choiceReview(rec),
};

/* ---------- 놀이: 리듬 따라 치기 (듣고 따라 하기) ---------- */
// 쑥쑥이가 북을 친 횟수만큼 똑같이 치기. 리듬은 '묶음' 배열: [3]은 쿵쿵쿵, [1, 2]는 쿵 — 쿵쿵
const RHYTHM_PLANS = [
  [[2], [3], [1, 1], [2, 1], [1, 2], [1, 1, 1]],
  [[3], [4], [1, 2], [2, 1], [2, 2], [1, 1, 1], [3, 1]],
  [[4], [5], [2, 3], [3, 2], [1, 3], [3, 1], [2, 1, 2], [1, 2, 1], [2, 2, 1]],
];
// 묶음 안 박자 간격 · 묶음 사이 쉬는 간격(ms), 묶음이 하나면 고르게 치는 간격
const RHYTHM_STEP = [520, 450, 380];
const RHYTHM_EVEN = [700, 600, 500];
const RHYTHM_GAP = 950;

function rhythmBeats(plan, level) {
  const beats = [];
  let t = 0;
  plan.forEach((count, g) => {
    if (g) t += RHYTHM_GAP - RHYTHM_STEP[level];
    for (let k = 0; k < count; k++) {
      beats.push({ t, group: g });
      t += plan.length === 1 ? RHYTHM_EVEN[level] : RHYTHM_STEP[level];
    }
  });
  return beats;
}

const rhythmGame = {
  id: 'rhythm',
  title: '리듬 따라 치기',
  desc: '쑥쑥이처럼 북을 쿵쿵 쳐요',
  skill: '듣기 · 모방',
  icon: '🥁',
  color: '#f8e1cf',
  total: 6,

  round(i, ctx) {
    const plan = pick(RHYTHM_PLANS[ctx.level]);
    const beats = rhythmBeats(plan, ctx.level);
    const n = beats.length;
    const rec = { n, plan, sig: plan.join('-'), done: false };
    let taps = 0;
    let listening = true;
    let waitGen = 0; // 지난 기다림 타이머가 새로 친 것을 건드리지 않게

    // 쉬는 자리는 동그라미 사이를 띄워서 리듬이 눈으로도 보이게
    const dots = beats.map((b, k) => el('i', { class: k && b.group !== beats[k - 1].group ? 'gap' : '' }));
    const drum = el('button', { class: 'drum', 'aria-label': '북', onclick: tap }, '🥁');
    const guide = el('div', { class: 'rhythm-guide' });
    ctx.stage.append(prompt('쑥쑥이 북소리를 잘 들어요'), el('div', { class: 'rhythm-dots' }, dots), drum, guide);

    function play() {
      listening = true;
      taps = 0;
      const reset = () => dots.forEach((d, k) => d.classList.remove('show', 'mine'));
      reset();
      guide.replaceChildren(el('span', {}, mascot('smile'), ' 쑥쑥이가 쳐요'));
      beats.forEach(({ t }, k) => ctx.later(() => {
        dots[k].classList.add('show');
        drum.classList.remove('hit'); void drum.offsetWidth; drum.classList.add('hit');
        tone([196], 0.18);
      }, 400 + t));
      ctx.later(() => {
        listening = false;
        reset();
        guide.replaceChildren(el('b', {}, '👉 이제 똑같이 쳐 봐요!'));
        speak('똑같이 쳐 봐요');
      }, 400 + beats[n - 1].t + 700);
    }

    function tap() {
      if (listening || rec.done) return;
      dots[taps].classList.add('mine');
      drum.classList.remove('hit'); void drum.offsetWidth; drum.classList.add('hit');
      tone([262], 0.15);
      taps++;
      const gen = ++waitGen;
      if (taps >= n) {
        rec.done = true;
        ctx.later(() => ctx.finish(true), 500);
        return;
      }
      // 중간에 멈추면 몇 번 쳐야 하는지 다시 들려줌
      ctx.later(() => {
        if (gen !== waitGen || rec.done || listening) return;
        ctx.miss('다시 잘 들어 봐요');
        ctx.later(play, 900);
      }, 2500);
    }

    ctx.later(play, 300);
    return rec;
  },

  review: (rec) => el('div', { class: 'review-note' }, `${rec.plan.map((c) => '쿵'.repeat(c)).join(' — ')} · ${rec.done ? `${rec.n}번 따라 쳤어요` : '끝까지 하지 못했어요'}`),
};

/* ---------- 놀이: 왜 그런 기분일까? (감정의 이유) ---------- */
// '기분 알기'의 거꾸로: 얼굴을 보고 그 기분이 된 까닭(상황)을 고름
const situationCard = (s) => el('span', { class: 'phrase-card' }, el('span', { class: 'phrase-icon' }, s.icon), el('b', {}, s.text));
const WHY_CHOICES = [[2, 2], [2, 3], [3, 3]];

const whyGame = {
  id: 'why',
  title: '왜 그런 기분일까?',
  desc: '슬픈 얼굴, 왜 슬플까요?',
  skill: '감정 이해',
  icon: '🤔',
  color: '#f3e3f6',

  round(i, ctx) {
    const feels = FEEL_SETS[ctx.level];
    const pool = FEEL_SITUATIONS.filter((s) => feels.includes(s.feel));
    const q = pick(pool);
    const f = FEELINGS[q.feel];
    // 그 기분일 수도 있는 상황(avoid)은 보기에서 뺌
    const wrongs = sample(pool.filter((s) => s.feel !== q.feel && !(s.avoid || []).includes(q.feel)), levelChoices(WHY_CHOICES, ctx, i) - 1);
    const rec = choiceRound(ctx, {
      say: `왜 ${f.adj} 얼굴일까요?`,
      choices: shuffle([q, ...wrongs]),
      answer: q,
      render: situationCard,
      wide: true,
      top: el('div', { class: 'need-scene face-scene' }, PHOTOS[f.face] ? pic(f.face) : f.face),
    });
    rec.feel = q.feel;
    return rec;
  },

  review: (rec) => choiceReview(rec, situationCard),
};

/* ---------- 보호자 도움말 (놀이를 시작할 때 한 줄) ---------- */
const CATEGORY_TIPS = {
  see: '고르기 전에 그림을 손가락으로 함께 가리키며 이름을 말해 주세요.',
  hand: '손이 서툴면 아이 손 위에 손을 얹어 함께 움직여 주세요. 끝까지 해낸 것을 칭찬해 주세요.',
  fun: '정답보다 즐거움이 먼저예요. 잘 기다리고 따라 한 순간을 크게 칭찬해 주세요.',
  focus: '보여 주는 동안 "잘 보자" 하며 그림을 함께 짚어 주세요.',
  think: '틀리면 답을 바로 알려 주기보다, 반짝이는 힌트를 함께 보며 다시 해 보게 해 주세요.',
  number: '그림을 하나씩 손가락으로 짚으며 소리 내어 함께 세어 주세요.',
  talk: '아이가 고른 그림의 이름을 또박또박 한 번 더 말해 주세요. 따라 말하면 크게 칭찬해 주세요.',
  life: '놀이 속 상황을 실제 생활에서도 같은 말로 다시 이야기해 주세요.',
};
const GAME_TIPS = {
  diff: '위 그림 하나를 짚고 "아래에도 있어?" 하며 같은 자리를 함께 짚어 보세요. 하나씩 차례로 비교하는 습관이 생겨요.',
  gaze: '아이가 쑥쑥이 눈을 먼저 보도록 화면 속 쑥쑥이 얼굴을 함께 짚어 주세요. 정답을 손가락으로 먼저 가리키지 않아요.',
  fill: '보기를 누르기 전에 3~5초 기다려 아이가 말로 먼저 대답해 볼 기회를 주세요.',
  calm: '속상한 순간이 아닌, 편안할 때 연습해요. 고른 방법(숨 쉬기 · 쉬는 곳)을 실제로 함께 해 보세요.',
  letter: '글자를 읽을 때 손가락으로 짚으며 소리 내어 읽어 주세요. 아직 어려워하면 쉬움(똑같은 글자 찾기)에 머물러도 괜찮아요.',
  say: '바로 답을 알려 주기보다 3~5초 기다려 주세요. 말이 어려운 아이는 말하기 카드를 눌러 대답해도 괜찮아요.',
  family: '사진 속 사람을 가리키며 "엄마 여기 있네!"처럼 함께 말해 주세요.',
  imitate: '보호자가 먼저 동작을 크게 해 보이면 아이가 더 쉽게 따라 해요.',
  wait: '기다리는 동안 "하나, 둘…" 함께 세어 주면 기다리기가 쉬워져요.',
  turn: '"이번엔 누구 차례?" 하고 함께 말하며 차례를 기다려 보세요.',
  rhythm: '먼저 아이와 무릎이나 책상을 "쿵쿵" 치며 함께 연습해 보세요.',
  safety: '위험한 물건은 생활 속에서도 "위험해" 같은 짧고 같은 말로 알려 주세요.',
};
// 결과 화면 맨 아래 '집에서 1분 미션' 한 줄 (모든 놀이에 문장이 있음 — audit에서 확인)
 /* 문제마다 부모 한 문장: 놀이 종류별 고정 틀 + 그 문제의 낱말 (기다리는 시간은 숫자로) */
const COACH_REPEAT = ['say', 'fill', 'imitate', 'sound'];
const HANGUL_WORD = /^[가-힣]{1,6}( [가-힣]{1,4})?$/;
function coachWord(game, rec) {
  if (!rec) return null;
  if (game.id === 'family') return familyList().find((p) => p.id === rec.answer)?.name ?? null;
  const a = rec.answer;
  const cands = [rec.word, a, a?.name, a?.text, Array.isArray(a) ? a.find((x) => typeof x === 'string' && HANGUL_WORD.test(x)) : null];
  return cands.find((x) => typeof x === 'string' && HANGUL_WORD.test(x)) ?? null;
}
function coachText(game, rec) {
  const cat = CATEGORIES.find((c) => c.games.includes(game))?.id;
  const w = coachWord(game, rec);
  if (COACH_REPEAT.includes(game.id)) {
    return w ? `"${w}" 하고 한 번 말한 뒤, 아이가 따라 할 때까지 3~5초 기다려 주세요.`
      : '보호자가 먼저 한 번 보여 주고, 아이가 따라 할 때까지 3~5초 기다려 주세요.';
  }
  if (cat === 'talk') {
    return w ? `정답을 바로 말하지 말고 3초 기다려 주세요. 아이가 고르면 "${w} 맞아!"처럼 한 단어 붙여 다시 말해 주세요.`
      : '정답을 바로 말하지 말고 3초 기다려 주세요. 아이가 고르면 그 이름에 한 단어 붙여 다시 말해 주세요.';
  }
  if (cat === 'life') {
    return w ? `그림 속 표정 · 행동을 몸으로 따라 해 보여 주고 3초 기다려 주세요. 아이가 고르면 "${w}" 하고 대신 말해 주세요.`
      : '그림 속 표정 · 행동을 몸으로 따라 해 보여 주고 3초 기다려 주세요. 아이가 고르면 그 말을 대신 말해 주세요.';
  }
  if (cat === 'hand' || cat === 'fun') {
    return '보호자가 손가락으로 먼저 한 번 보여 주고, 아이 차례에는 3초 기다려 주세요. 해내면 "톡! 잘 눌렀어"처럼 한 일을 말해 주세요.';
  }
  return w ? `"${w}"${objectParticle(w)} 바로 알려 주지 말고, 보기 두 개를 가리키며 "이거? 저거?" 물은 뒤 3초 기다려 주세요.`
    : '정답을 바로 알려 주지 말고, 보기 두 개를 가리키며 "이거? 저거?" 물은 뒤 3초 기다려 주세요.';
}
// 놀이 화면 아래(아이가 누르는 곳과 떨어진 자리)에 붙는 한 줄. '끄기'는 기기에 기억
function coachBar() {
  const text = el('p', {});
  const bar = el('div', { class: 'coach-line', hidden: true }, el('span', { class: 'coach-who' }, '👪 부모님'), text,
    el('button', { class: 'coach-off', onclick: () => { settings.coach = false; store.set('coach', false); bar.hidden = true; toast('부모 한 문장을 껐어요. 설정에서 다시 켤 수 있어요.'); } }, '끄기'));
  return { node: bar, show(t) { bar.hidden = !settings.coach || !t; text.textContent = t ?? ''; } };
}

const WAIT_TIP = '정답을 바로 말하지 말고, 3~5초만 천천히 기다려 주세요.';
// 보기 개수 고르기 (오늘의 학습 시작 화면 · 설정에서 같이 씀)
const CHOICE_OPTIONS = [{ v: 0, name: '난이도대로' }, { v: 2, name: '2개' }, { v: 3, name: '3개' }, { v: 4, name: '4개' }];
function choiceSeg(onPick) {
  return el('div', { class: 'level-seg choice-seg', role: 'radiogroup', 'aria-label': '보기 개수' },
    CHOICE_OPTIONS.map((o) => el('button', {
      class: `seg${o.v === settings.choiceN ? ' on' : ''}`, role: 'radio', 'aria-checked': String(o.v === settings.choiceN),
      onclick: () => { settings.choiceN = o.v; store.set('choiceN', o.v); onPick(); },
    }, el('span', { class: 'seg-name' }, o.name))));
}
function choicePicker() {
  const box = el('div', { class: 'choice-pick' });
  const draw = () => box.replaceChildren(el('span', { class: 'choice-pick-name' }, '👪 보기 개수'), choiceSeg(draw));
  draw();
  return box;
}
const homeMission = (text) => el('div', { class: 'home-try' }, el('b', {}, '🏠 집에서 1분 미션'), el('p', {}, text));
// 놀이가 끝난 뒤 '오늘 집에서 해 보기' (화면에서 한 것을 생활 속 실제 물건 · 상황으로 다시 해 보기 = 일반화)
const HOME_TRY = {
  diff: '똑같은 컵 두 개 중 하나에만 빨대를 꽂아 두고 "뭐가 달라?" 하고 물어보세요. 장난감 하나를 바꿔 놓아도 좋아요.',
  gaze: '아이 앞에서 장난감 쪽으로 천천히 고개를 돌려 바라보며 "와, 저기!" 해 보세요. 아이가 같은 곳을 보면 크게 칭찬해 주세요.',
  yesno: '간식을 보여 주며 "이거 우유야?" 하고 물어보세요. 고개 끄덕이기 · 젓기나 👍 👎 손짓으로 대답해도 좋아요.',
  fill: '"멍멍…" 하고 멈춰 기다려 보세요. 아이가 "강아지!" 하고 이어 말하면 크게 칭찬해 주세요.',
  two: '"빨간 컵 주세요", "큰 공 주세요"처럼 두 가지를 넣어 부탁해 보세요.',
  real: '그림책 속 사과를 보고 냉장고의 진짜 사과를 찾아 나란히 놓아 보세요.',
  share: '간식 시간에 가족 접시마다 하나씩 나눠 놓게 해 보세요. "엄마 하나, 아빠 하나" 함께 세어요.',
  calm: '기분이 좋을 때 미리 "화나면 풍선 숨 쉬기" 연습을 해 두세요. 속상할 때 같은 그림 · 같은 말로 알려 주세요.',
  hidden: '장난감 상자 속에서 "자동차 찾아볼까?" 하고 하나를 찾아보게 해 주세요.',
  wh: '"어디서 자?", "뭐로 이 닦아?" 하고 물어보고, 대답이 어려우면 실제 물건을 보여 주세요.',
  letter: '아이 이름 첫 글자를 크게 써 붙여 두고, 책이나 간판에서 같은 글자를 함께 찾아보세요.',
  fish: '목욕할 때 물에 뜨는 장난감을 띄우고 "빨간 것 잡아 볼까?" 하고 놀아 보세요.',
  tower: '종이컵이나 블록을 아이와 번갈아 한 개씩 높이 쌓아 보세요.',
  seed: '자랄 때마다 "새싹!", "꽃!" 하고 이름을 함께 따라 말해 주세요. 놀이가 끝나면 진짜 화분이나 길가의 꽃을 보며 이름을 말해 봐요.',
  catch: '부드러운 공을 굴리거나 던져 주고 바구니나 상자로 받아 보게 해 주세요.',
  dots: '종이에 숫자 점 3~4개를 찍어 주고 1부터 차례로 이어 그림을 만들어 보세요.',
  egg: '삶은 달걀 껍데기를 함께 톡톡 깨 보며 "알에서 누가 나올까?" 이야기해 보세요.',
  copy: '블록이나 단추 3~4개로 모양을 만들어 보여 주고, 아이가 옆에 똑같이 만들어 보게 해 주세요.',
  lines: '종이에 점 두 개를 찍고 "이어 볼까?" 하며 함께 선을 그어 보세요.',
  listen: '집에 있는 진짜 사과 · 컵 · 공을 놓고 "사과 주세요" 하며 골라 보게 해 주세요.',
  feel: '거울 앞에서 함께 웃는 얼굴, 슬픈 얼굴을 지어 보며 "기뻐요", "슬퍼요" 하고 이름을 말해 주세요.',
  match: '양말 짝 찾기, 숟가락과 그릇 짝 맞추기를 집안일처럼 함께 해 보세요.',
  routine: '손 씻기나 양치를 할 때 "먼저 물, 다음 비누"처럼 순서를 짧게 말해 주세요.',
  space: '인형을 상자 위, 아래, 안에 두며 "곰이 어디 있지?" 하고 찾아보게 해 주세요.',
  memory: '컵 아래에 작은 장난감을 숨기는 것을 보여 주고 "어디 있지?" 하고 찾아보게 해 주세요.',
  pattern: '빨강 · 파랑 · 빨강 · 파랑 블록을 놓고 "다음은 뭘까?" 하고 이어 놓아 보게 해 주세요.',
  count: '계단을 오르거나 과자를 나눌 때 하나씩 짚으며 함께 소리 내어 세어 보세요.',
  odd: '숟가락 3개 사이에 포크 1개를 섞어 두고 "다른 거 찾아볼까?" 해 보세요.',
  flip: '같은 그림 카드 두 쌍을 엎어 두고 함께 짝 찾기를 해 보세요.',
  shadow: '손전등으로 벽에 장난감 그림자를 비추고 "누구 그림자일까?" 하고 맞혀 보게 해 주세요.',
  order: '컵이나 그릇을 작은 것부터 큰 것 순서로 함께 늘어놓아 보세요.',
  trace: '종이에 굵은 길을 그리고 장난감 자동차를 길 따라 굴려 보게 해 주세요.',
  sort: '빨래를 갤 때 양말은 양말끼리, 수건은 수건끼리 바구니에 나눠 담아 보세요.',
  balloon: '진짜 비눗방울이나 풍선을 손가락으로 톡 터뜨리며 "빨간 거!"처럼 색도 말해 보세요.',
  mole: '"까꿍" 놀이로 이불 속에서 얼굴을 내밀었을 때 아이가 톡 치게 해 보세요.',
  body: '목욕할 때 "코 어디 있지?" 하며 아이 몸과 보호자 몸을 번갈아 짚어 보세요.',
  size: '큰 신발 · 작은 신발, 큰 숟가락 · 작은 숟가락을 놓고 "큰 거 주세요" 해 보세요.',
  puzzle: '좋아하는 과자 상자 그림을 2~3조각으로 잘라 함께 맞춰 보세요.',
  use: '식탁에서 "먹는 거 어디 있지?", 현관에서 "신는 거 어디 있지?" 하고 물어보세요.',
  imitate: '노래에 맞춰 박수, 만세, 발 구르기를 보호자가 먼저 하고 아이가 따라 하게 해 보세요.',
  steps: '"공 가져오고, 바구니에 넣어"처럼 두 가지 일을 순서대로 부탁해 보세요.',
  sound: '산책할 때 들리는 소리(자동차, 새, 강아지)를 "빵빵!", "짹짹!"처럼 함께 흉내 내 보세요.',
  verb: '가족이 하는 일을 보며 "아빠 먹어요", "언니 자요"처럼 짧게 말해 주세요.',
  color: '옷을 입을 때 "빨간 옷 입을까, 파란 옷 입을까?" 하고 골라 보게 해 주세요.',
  number: '과자를 줄 때 "두 개" 하며 손가락 두 개를 함께 보여 주세요.',
  opposite: '뜨거운 물 · 찬물을 살짝 만져 보거나, 불을 켜고 끄며 "밝다 · 어둡다"를 말해 주세요.',
  need: '"비가 와요. 뭐가 필요할까?"처럼 외출 전에 실제로 함께 챙겨 보세요.',
  turn: '블록 쌓기를 하며 "엄마 차례, 다음 ○○ 차례" 하고 번갈아 쌓아 보세요.',
  wait: '간식을 줄 때 "하나, 둘, 셋 하면 줄게" 하고 정말 셋에 주세요. 조금씩 늘려 가요.',
  social: '물건을 건넬 때 "고마워요"를, 부딪혔을 때 "미안해요"를 보호자가 먼저 말해 보여 주세요.',
  missing: '장난감 3개를 보여 주고 하나를 숨긴 뒤 "뭐가 없어졌지?" 하고 물어보세요.',
  half: '수건으로 장난감을 반쯤 가리고 "이게 뭘까?" 하고 맞혀 보게 해 주세요.',
  safety: '부엌에서 칼 · 가스레인지를 가리키며 늘 같은 짧은 말로 "위험해, 만지지 않아요"라고 알려 주세요.',
  group: '장난감 정리할 때 자동차는 자동차끼리, 인형은 인형끼리 모아 담아 보세요.',
  weather: '아침에 창밖을 함께 보며 "오늘은 해가 났어요. 뭐 입을까?" 하고 이야기해 보세요.',
  rhythm: '냄비나 책상을 "쿵쿵" 두드리고 아이가 똑같이 따라 치게 해 보세요.',
  why: '아이가 기쁘거나 속상할 때 "선물 받아서 기뻐요"처럼 기분과 이유를 함께 말해 주세요.',
  say: '밥 먹을 때 숟가락을 들고 "이게 뭐야?" 하고 기다려 주세요. 대답하면 "맞아, 숟가락!" 하고 한 번 더 말해 주세요.',
  family: '방금 맞힌 사진 속 실제 물건 · 사람을 가리키며 이름을 한 번만 들려주세요.',
};

function gameTip(game) {
  return GAME_TIPS[game.id] ?? CATEGORY_TIPS[CATEGORIES.find((c) => c.games.includes(game))?.id] ?? null;
}

// 놀이별로 '같은 문제'를 판단하는 기준 (아이 눈에 같아 보이는 것끼리 같다고 봄)
const QUESTION_KEYS = {
  diff: (r) => `${r.top.map((t) => t[1]).join()}|${r.diffs.join()}`,
  gaze: (r) => `${r.spot}|${r.answer}|${r.items.length}`,
  yesno: (r) => `${r.e}|${r.ask}`,
  fill: (r) => `${r.e}|${r.choices.length}`,
  two: (r) => r.key,
  real: (r) => `${r.answer}|${r.flip}|${r.choices.length}`,
  share: (r) => `${r.food}|${r.n}|${r.friends}`,
  calm: (r) => `${r.text}|${r.answer[1]}|${r.choices.length}`,
  hidden: (r) => `${r.target}|${r.find}`,
  wh: (r) => `${r.q}|${r.choices.length}`,
  letter: (r) => `${r.answer}|${r.choices.length}`,
  say: (r) => r.word,
  memory: (r) => r.original.join(),
  copy: (r) => r.original.join(),
  lines: (r) => r.original.map(lineKey).sort().join(),
  pattern: (r) => `${r.seq.join('')}|${r.blank}`,
  count: (r) => `${r.emoji}${r.n}`,
  odd: (r) => [r.items[r.odd], r.items[r.odd === 0 ? 1 : 0]].sort().join(),
  flip: (r) => [...r.faces].sort().join(),
  shadow: (r) => r.answer,
  listen: (r) => r.word,
  feel: (r) => r.situation?.text ?? `${r.feel}|${r.choices.join()}`,
  match: (r) => r.pair.q,
  order: (r) => `${r.items.map((it) => `${it.label}${it.scale ?? ''}`).join()}|${r.order.join()}`,
  routine: (r) => `${r.items.map((it) => it.label).join()}|${r.order.join()}`,
  opposite: (r) => r.key,
  need: (r) => `${r.situation}|${r.choices.length}`,
  turn: (r) => `${r.total}|${r.round}`,
  wait: (r) => `${r.sec}|${r.prize}`,
  social: (r) => `${r.situation}|${r.choices.length}`,
  missing: (r) => `${[...r.items].sort().join()}|${r.missing}`,
  half: (r) => `${r.answer}|${r.side}|${r.choices.length}`,
  safety: (r) => `${r.mode}|${r.answer}|${r.choices.length}`,
  group: (r) => `${r.cats.join()}|${r.items.join()}`,
  weather: (r) => `${r.tag}|${r.answer}|${r.choices.length}`,
  rhythm: (r) => r.sig,
  why: (r) => `${r.feel}|${r.answer.text}|${r.choices.length}`,
  family: (r) => `${r.answer}|${r.choices.length}`,
  sound: (r) => `${r.answer}|${r.choices.length}`,
  verb: (r) => `${r.answer}|${r.choices.length}`,
  color: (r) => r.key,
  number: (r) => `${r.answer.join()}|${r.choices.length}`,
  steps: (r) => r.seq.join(),
  use: (r) => `${r.ask}|${r.answer}|${r.choices.length}`,
  imitate: (r) => r.acts.join(),
  body: (r) => `${r.scene}|${r.part}`,
  size: (r) => `${r.item}|${r.ask}|${r.scales.join()}`,
  puzzle: (r) => `${r.photo}|${r.cols}x${r.rows}`,
  balloon: (r) => `${r.color}|${r.n}`,
  mole: (r) => `${r.target}|${r.decoy}`,
  trace: (r) => `${r.shape}|${r.flip}|${r.pair.join('')}`,
  sort: (r) => `${[...r.kinds].sort().join()}|${r.items.length}`,
  space: (r) => `${r.furniture}|${Object.entries(r.placed).map(([pl, t]) => pl + t.e).join()}|${r.ask}|${r.whereType}`,
};
const questionKey = (game, r) => `${game.id}:${(QUESTION_KEYS[game.id] ?? JSON.stringify)(r)}`;

/* ---------- 게임 놀이: 짧고 손맛 좋은 놀이 5가지 ---------- */
// 모두 실패로 끝나지 않음: 놓치거나 틀리면 부드럽게 다시. 움직임은 느리게, 동작 줄이기 설정이면 천천히 · 멈춤
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* 🐟 물고기 잡기 */
const FISH_COLORS = [['빨간', '#ef6b5b'], ['노란', '#ffc94d'], ['파란', '#5b9be0'], ['초록', '#5fbf7f'], ['보라', '#a98be0']];
const fishSvg = (c) => `<svg viewBox="0 0 60 36" aria-hidden="true"><path d="M44 18 L60 4 L58 18 L60 32 Z" fill="${c}" opacity=".85"/><ellipse cx="26" cy="18" rx="24" ry="15" fill="${c}"/><path d="M20 6 Q26 18 20 30" stroke="#fff" stroke-width="2" opacity=".5" fill="none"/><circle cx="12" cy="14" r="4" fill="#fff"/><circle cx="11" cy="14" r="2.2" fill="#3b3226"/><path d="M6 21 Q9 23 12 21" stroke="#3b3226" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`;
const fishGame = {
  id: 'fish',
  title: '물고기 잡기',
  desc: '헤엄치는 물고기를 톡 잡아요',
  skill: '색깔 · 움직임 따라가기',
  icon: '🐟',
  color: '#d6f0fb',

  round(i, ctx) {
    const colors = sample(FISH_COLORS, [2, 3, 4][ctx.level]);
    const [tName, tCol] = colors[0];
    const rec = { target: tName, color: tCol };
    const speed = [10, 8, 6.5][ctx.level];
    let target = null;
    const sea = el('div', { class: 'arena sea' }, el('span', { class: 'sea-weed w1' }, '🌿'), el('span', { class: 'sea-weed w2' }, '🪸'));
    shuffle(colors).forEach(([name, col], k) => {
      const f = el('button', {
        class: 'fish', 'aria-label': `${name} 물고기`,
        style: `top:${14 + k * (70 / colors.length)}%;animation-duration:${speed + k * 1.3}s;animation-delay:${-k * 2.1}s`,
        onclick: () => {
          if (f !== target) { f.classList.remove('nope'); void f.offsetWidth; f.classList.add('nope'); ctx.miss(`그건 ${name} 물고기예요. ${tName} 물고기를 찾아요`); target.classList.add('hint'); return; }
          f.classList.add('caught');
          ctx.finish(true);
        },
      });
      f.innerHTML = fishSvg(col);
      if (col === tCol) target = f;
      sea.append(f);
    });
    autoHint(ctx, target);
    ctx.stage.append(prompt(`${tName} 물고기를 잡아요`), sea);
    return rec;
  },

  review: (rec) => el('div', { class: 'review-note' }, `${rec.target} 물고기`),
};

/* 🧱 블록 탑 쌓기: 움직이는 블록을 톡 → 떨어짐. 많이 비켜 나도 탑 위에 살짝 걸치게 잡아 줌 */
const TOWER_COLORS = ['#ef8a7a', '#ffd76e', '#7cb7ec', '#8fd19e', '#c8a5ef', '#f6a46b'];
const towerGame = {
  id: 'tower',
  title: '블록 탑 쌓기',
  desc: '톡! 블록을 떨어뜨려 높이 쌓아요',
  skill: '타이밍 · 눈과 손',
  icon: '🧱',
  color: '#fde9d6',

  round(i, ctx) {
    const need = [3, 4, 5][ctx.level];
    const rec = { need };
    const arena = el('div', { class: 'arena tower-arena' }, el('div', { class: 'tower-ground' }));
    const counter = el('div', { class: 'grow-count' }, `0 / ${need}`);
    const placed = [];
    const W = 34; // 블록 너비(%)
    let mover = null;
    const spawn = () => {
      mover = el('div', { class: 'tblock moving', style: `width:${W}%;background:${TOWER_COLORS[placed.length % TOWER_COLORS.length]};bottom:${16 + (placed.length + 1) * 13 + 10}%;animation-duration:${[3.4, 2.8, 2.2][ctx.level]}s` });
      arena.append(mover);
    };
    const drop = () => {
      if (!mover || placed.length >= need) return;
      const a = arena.getBoundingClientRect(), b = mover.getBoundingClientRect();
      let x = ((b.left - a.left) / a.width) * 100;
      const prev = placed.length ? placed[placed.length - 1] : 50 - W / 2;
      x = prev + Math.max(-W * 0.45, Math.min(W * 0.45, x - prev)); // 너무 비켜 나지 않게
      mover.remove();
      const blk = el('div', { class: 'tblock land', style: `width:${W}%;left:${x}%;background:${TOWER_COLORS[placed.length % TOWER_COLORS.length]};bottom:${16 + placed.length * 13}%` });
      arena.append(blk);
      placed.push(x);
      tone([440 + placed.length * 90], 0.08);
      counter.textContent = `${placed.length} / ${need}`;
      if (placed.length >= need) { speak('우와, 높이 쌓았어요'); ctx.later(() => ctx.finish(true), 500); return; }
      spawn();
    };
    arena.addEventListener('pointerdown', drop);
    spawn();
    ctx.stage.append(prompt(`블록을 ${need}개 쌓아요. 톡 누르면 떨어져요`), arena, counter,
      el('button', { class: 'btn-main', onclick: drop }, '⬇️ 톡! 놓기'));
    return rec;
  },

  review: (rec) => el('div', { class: 'review-note' }, `블록 ${rec.need}개 쌓기`),
};

/* 🍎 과일 받기: 바구니를 끌거나 ◀ ▶로 움직여 떨어지는 과일 받기 */
const CATCH_FRUITS = ['🍎', '🍌', '🍓', '🍊', '🍉', '🍇'];
const catchGame = {
  id: 'catch',
  title: '과일 받기',
  desc: '떨어지는 과일을 바구니로 받아요',
  skill: '끌기 · 주의 집중',
  icon: '🧺',
  color: '#fff1c9',

  round(i, ctx) {
    const need = [3, 4, 5][ctx.level];
    const fallMs = [5200, 4200, 3400][ctx.level] * (reduceMotion() ? 1.4 : 1);
    const rec = { need };
    let bx = 50, got = 0, fruit = null, fx = 50, start = 0, alive = true;
    const basket = el('div', { class: 'catch-basket' }, '🧺');
    const arena = el('div', { class: 'arena catch-arena' }, basket);
    const counter = el('div', { class: 'grow-count' }, `🧺 0 / ${need}`);
    const setB = (x) => { bx = Math.max(10, Math.min(90, x)); basket.style.left = `${bx}%`; };
    setB(50);
    const fromEvent = (e) => { const a = arena.getBoundingClientRect(); setB(((e.clientX - a.left) / a.width) * 100); };
    arena.addEventListener('pointerdown', (e) => { try { arena.setPointerCapture(e.pointerId); } catch {} fromEvent(e); });
    arena.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') fromEvent(e); });
    const newFruit = () => {
      fruit?.remove();
      fx = 12 + Math.random() * 76;
      fruit = el('span', { class: 'falling', style: `left:${fx}%;top:-10%` }, pick(CATCH_FRUITS));
      arena.append(fruit);
      start = performance.now();
    };
    const tick = () => {
      if (!alive || !arena.isConnected) return;
      const p = Math.max(0, (performance.now() - start) / fallMs);
      if (fruit) fruit.style.top = `${-10 + p * 92}%`;
      if (p >= 0.92 && fruit) {
        if (Math.abs(fx - bx) < 15) {
          got++;
          tone([660, 880], 0.07);
          counter.textContent = `🧺 ${got} / ${need}`;
          basket.classList.remove('yum'); void basket.offsetWidth; basket.classList.add('yum');
          if (got >= need) { alive = false; fruit.remove(); speak('바구니가 가득 찼어요'); ctx.finish(true); return; }
        } else {
          speak('앗, 다시 받아 봐요');
        }
        newFruit();
      }
      setTimeout(tick, 33);
    };
    newFruit();
    setTimeout(tick, 33);
    ctx.stage.append(prompt(`과일을 ${need}개 받아요. 바구니를 끌거나 ◀ ▶를 눌러요`), arena, counter,
      el('div', { class: 'btn-row' },
        el('button', { class: 'btn-main alt', onclick: () => setB(bx - 14) }, '◀ 왼쪽'),
        el('button', { class: 'btn-main alt', onclick: () => setB(bx + 14) }, '오른쪽 ▶')));
    return rec;
  },

  review: (rec) => el('div', { class: 'review-note' }, `과일 ${rec.need}개 받기`),
};

/* ✏️ 점 잇기 그림: 1 → 2 → 3 … 순서대로 누르면 선이 이어지고 그림이 나타남 */
const DOT_PICTURES = [
  { level: 0, name: '연', emoji: '🪁', color: '#7cb7ec', pts: [[50, 8], [86, 46], [50, 92], [14, 46]] },
  { level: 0, name: '선물 상자', emoji: '🎁', color: '#f29bb5', pts: [[18, 22], [82, 22], [82, 86], [18, 86]] },
  { level: 1, name: '집', emoji: '🏠', color: '#f6a46b', pts: [[50, 8], [88, 40], [88, 90], [12, 90], [12, 40]] },
  { level: 1, name: '튤립', emoji: '🌷', color: '#f29bb5', pts: [[20, 12], [50, 34], [80, 12], [76, 66], [24, 66]] },
  { level: 2, name: '별', emoji: '⭐', color: '#ffd76e', pts: [[50, 6], [61, 36], [94, 38], [68, 58], [78, 92], [50, 72], [22, 92], [32, 58], [6, 38], [39, 36]] },
  { level: 2, name: '물고기', emoji: '🐟', color: '#7cb7ec', pts: [[6, 50], [30, 26], [64, 26], [92, 10], [92, 90], [64, 74], [30, 74]] },
];
const dotsGame = {
  id: 'dots',
  title: '점 잇기 그림',
  desc: '1, 2, 3… 이으면 그림이 나와요',
  skill: '숫자 순서 · 소근육',
  icon: '✏️',
  color: '#e8e1f6',

  round(i, ctx) {
    const pic0 = pick(DOT_PICTURES.filter((d) => d.level === ctx.level));
    const rec = { name: pic0.name, n: pic0.pts.length };
    let next = 0;
    const svgNS = 'http://www.w3.org/2000/svg';
    const box = el('div', { class: 'arena dots-arena' });
    box.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><polygon class="dots-fill" points="${pic0.pts.map((p) => p.join(',')).join(' ')}" fill="${pic0.color}" opacity="0"/><g class="dots-lines"></g></svg>`;
    const lines = box.querySelector('.dots-lines');
    const reveal = el('div', { class: 'dots-reveal' }, pic0.emoji);
    box.append(reveal);
    const btns = pic0.pts.map(([x, y], k) => {
      const b = el('button', { class: 'dot-btn', style: `left:${x}%;top:${y}%`, 'aria-label': `${k + 1}번 점`, onclick: () => {
        if (k !== next) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); ctx.miss(`${next + 1}번을 찾아요`); btns[next].classList.add('hint'); return; }
        b.classList.add('on'); b.classList.remove('hint');
        speak(String(k + 1));
        tone([520 + k * 50], 0.06);
        if (k > 0) {
          const [x1, y1] = pic0.pts[k - 1];
          const ln = document.createElementNS(svgNS, 'line');
          Object.entries({ x1, y1, x2: x, y2: y, stroke: '#4a3f31', 'stroke-width': 2.4, 'stroke-linecap': 'round' }).forEach(([a, v]) => ln.setAttribute(a, v));
          lines.append(ln);
        }
        next++;
        if (next === pic0.pts.length) {
          const [x1, y1] = pic0.pts[next - 1]; const [x2, y2] = pic0.pts[0];
          const ln = document.createElementNS(svgNS, 'line');
          Object.entries({ x1, y1, x2, y2, stroke: '#4a3f31', 'stroke-width': 2.4, 'stroke-linecap': 'round' }).forEach(([a, v]) => ln.setAttribute(a, v));
          lines.append(ln);
          box.querySelector('.dots-fill').setAttribute('opacity', '.55');
          reveal.classList.add('show');
          speak(`${pic0.name}가 나왔어요`);
          ctx.later(() => ctx.finish(true), 900);
        } else {
          autoHint(ctx, btns[next]);
        }
      } }, String(k + 1));
      return b;
    });
    box.append(...btns);
    autoHint(ctx, btns[0]);
    ctx.stage.append(prompt('1번부터 순서대로 점을 이어요'), box);
    return rec;
  },

  review: (rec) => el('div', { class: 'review-note' }, `${rec.name} (점 ${rec.n}개)`),
};

/* 🥚 알 깨기: 톡톡 두드리면 금이 가고 동물이 나옴 → 도감에 모임. 보통부터는 "누가 나왔어요?" */
const EGG_ANIMALS = [['🐥', '병아리'], ['🦆', '오리'], ['🐢', '거북이'], ['🐧', '펭귄'], ['🦖', '공룡'], ['🦜', '앵무새'], ['🦉', '부엉이'], ['🐊', '악어'], ['🐦', '아기 새'], ['🦕', '목 긴 공룡']];
const EGG_ALBUM_KEY = 'eggAlbum';
const eggSvg = (cracks) => `<svg viewBox="0 0 100 120" aria-hidden="true"><ellipse cx="50" cy="112" rx="34" ry="6" fill="#000" opacity=".1"/>
  <path d="M50 6 C78 6 92 50 92 72 C92 98 74 112 50 112 C26 112 8 98 8 72 C8 50 22 6 50 6 Z" fill="#fff6e6" stroke="#ecd9b8" stroke-width="2"/>
  <g fill="#f8c9d6"><circle cx="34" cy="50" r="5"/><circle cx="64" cy="38" r="4"/><circle cx="70" cy="74" r="6"/><circle cx="30" cy="84" r="4"/></g>
  ${cracks > 0 ? '<path d="M50 22 L44 34 L54 42 L46 54" stroke="#a7988a" stroke-width="2.4" fill="none" stroke-linejoin="round"/>' : ''}
  ${cracks > 1 ? '<path d="M46 54 L58 62 L50 74" stroke="#a7988a" stroke-width="2.4" fill="none" stroke-linejoin="round"/>' : ''}
  ${cracks > 2 ? '<path d="M20 64 L32 60 L38 70 L50 66" stroke="#a7988a" stroke-width="2.4" fill="none" stroke-linejoin="round"/>' : ''}
  ${cracks > 3 ? '<path d="M50 66 L62 76 L74 68 L82 74" stroke="#a7988a" stroke-width="2.4" fill="none" stroke-linejoin="round"/>' : ''}</svg>`;
const eggGame = {
  id: 'egg',
  title: '알 깨기',
  desc: '톡톡! 알에서 누가 나올까요?',
  skill: '동물 이름 · 원인과 결과',
  icon: '🥚',
  color: '#fff3d6',

  round(i, ctx) {
    const taps = [3, 4, 5][ctx.level];
    const [e, name] = pick(EGG_ANIMALS);
    const rec = { e, name };
    let n = 0;
    const egg = el('button', { class: 'egg', 'aria-label': '알 두드리기' });
    egg.innerHTML = eggSvg(0);
    const album = new Set(store.get(EGG_ALBUM_KEY, []));
    const note = el('div', { class: 'grow-count' }, `톡톡 ${taps}번 · 도감 ${album.size}/${EGG_ANIMALS.length}`);
    const wrap = el('div', { class: 'egg-wrap' }, egg);
    const hatch = () => {
      album.add(e);
      store.set(EGG_ALBUM_KEY, [...album]);
      const isNew = album.size > (store.get('eggAlbumSeen', 0));
      store.set('eggAlbumSeen', album.size);
      tone([523, 659, 784], 0.1);
      wrap.replaceChildren(el('div', { class: 'egg-out' }, el('span', { class: 'egg-shell l' }, ''), el('span', { class: 'hatched' }, e)));
      if (ctx.level === 0) {
        speak(`${name}가 나왔어요!`);
        note.textContent = `${isNew ? '🆕 도감에 새로 들어왔어요! ' : ''}도감 ${album.size}/${EGG_ANIMALS.length}`;
        ctx.later(() => ctx.finish(true), 1300);
        return;
      }
      // 보통 · 어려움: 누가 나왔는지 고르기
      speak('누가 나왔어요?');
      const others = sample(EGG_ANIMALS.filter(([x]) => x !== e), ctx.level === 1 ? 1 : 2);
      const choices = shuffle([[e, name], ...others]);
      note.textContent = `${isNew ? '🆕 새 친구! ' : ''}도감 ${album.size}/${EGG_ANIMALS.length}`;
      ctx.stage.append(el('div', { class: 'choices', style: choicesStyle(choices.length) }, choices.map(([ce, cn]) => {
        const b = el('button', { class: 'tile choice wide-choice egg-name', onclick: () => {
          if (ce !== e) { retryChoice(ctx, b, right); return; }
          b.classList.add('good'); speak(`맞아요, ${name}`); ctx.finish(true);
        } }, cn);
        if (ce === e) right = b;
        return b;
      })));
      autoHint(ctx, right);
    };
    let right = null;
    egg.addEventListener('click', () => {
      if (n >= taps) return;
      n++;
      egg.classList.remove('wobble'); void egg.offsetWidth; egg.classList.add('wobble');
      tone([380 + n * 70], 0.06);
      egg.innerHTML = eggSvg(Math.round((n / taps) * 4));
      speak('톡');
      if (n >= taps) ctx.later(hatch, 350);
    });
    ctx.stage.append(prompt('알을 톡톡 두드려요. 누가 나올까요?'), wrap, note);
    return rec;
  },

  review: (rec) => el('div', { class: 'review-note' }, `${rec.e} ${rec.name}`),
};

/* ---------- 새 학습 놀이 10가지 (센터 평가 영역에서 비어 있던 것) ---------- */
// 그림 + 이름을 함께 보여 주는 보기 (글자를 아직 못 읽어도 그림으로 고를 수 있게)
const namedCard = ([e, w]) => el('span', { class: 'phrase-card named-card' }, el('span', { class: 'phrase-icon' }, e), el('b', {}, w));
// 받침이 있으면 '이에요', 없으면 '예요'
function copula(word) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return `${word}${code >= 0 && code % 28 ? '이에요' : '예요'}`;
}
// 단계별 [앞 5문제, 뒤 5문제] 보기 개수: 쉬움 2 · 보통 2→3 · 어려움 3→4
const NEW_CHOICES = [[2, 2], [2, 3], [3, 4]];
const newChoiceCount = (ctx, i) => levelChoices(NEW_CHOICES, ctx, i);
// 그림 종류 (보기를 서로 다른 종류에서 골라 헷갈리지 않게)
const KIND_OF = {};
[['과일', '🍎🍌🍇🍓🍉🍊'], ['동물', '🐶🐱🐰🐷🐘🦒🐧🐸🐳🐄🐟'], ['곤충 · 새', '🦋🐝🐥'], ['탈것', '🚗🚌🚲✈️'], ['물건', '🎈⚽🧸☂️'], ['채소 · 꽃', '🥕🌸']]
  .forEach(([kind, list]) => [...list.matchAll(/\p{Extended_Pictographic}️?/gu)].forEach(([e]) => { KIND_OF[e] = kind; }));
// 정답과 다른 종류에서 먼저 고르고, 모자라면 같은 종류에서도
function pickDistractors(answer, pool, n, sameKindOk = false) {
  const others = shuffle(pool.filter((e) => e !== answer));
  const far = others.filter((e) => KIND_OF[e] !== KIND_OF[answer]);
  const near = others.filter((e) => KIND_OF[e] === KIND_OF[answer]);
  const out = [];
  for (const e of sameKindOk ? others : [...far, ...near]) {
    if (out.length >= n) break;
    if (!out.some((o) => KIND_OF[o] === KIND_OF[e]) || far.length < n) out.push(e);
  }
  for (const e of others) if (out.length < n && !out.includes(e)) out.push(e);
  return out;
}

/* 👀 쑥쑥이가 보는 것 찾기: 쑥쑥이가 먼저 아이를 보고 → 물건 쪽으로 눈길을 돌림 (공동주의)
   쉬움: 손가락 + 몸 + 눈 / 보통: 몸 + 눈 / 어려움: 눈만 */
const GAZE_DIRS = { left: [-1, 0, '👈'], right: [1, 0, '👉'], bottom: [0, 1, '👇'], bl: [-1, 1, '👇'], br: [1, 1, '👇'] };
const GAZE_LAYOUT = [['left', 'right'], ['left', 'right', 'bottom'], ['left', 'right', 'bl', 'br']];
function gazeMascotSvg() {
  const look = typeof currentLook === 'function' ? currentLook() : null;
  const body = look?.color ?? '#a9dea1';
  const top = MASCOT_TOPS[look?.top] ?? MASCOT_TOPS.leaf;
  return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    ${top}
    <circle cx="50" cy="62" r="28" fill="${body}"/>
    <circle cx="32" cy="70" r="4.5" fill="#f4a9a0" opacity=".8"/><circle cx="68" cy="70" r="4.5" fill="#f4a9a0" opacity=".8"/>
    <circle cx="40" cy="56" r="8" fill="#fff" stroke="#3b3226" stroke-width="1.6"/><circle cx="60" cy="56" r="8" fill="#fff" stroke="#3b3226" stroke-width="1.6"/>
    <g class="gaze-pupils"><circle cx="40" cy="56" r="4.4" fill="#3b3226"/><circle cx="60" cy="56" r="4.4" fill="#3b3226"/>
      <circle cx="41.4" cy="54.6" r="1.4" fill="#fff"/><circle cx="61.4" cy="54.6" r="1.4" fill="#fff"/></g>
    <path d="M44 72 Q50 77 56 72" stroke="#3b3226" stroke-width="3" stroke-linecap="round" fill="none"/>
  </svg>`;
}
const gazeGame = {
  id: 'gaze',
  title: '쑥쑥이가 보는 것 찾기',
  desc: '쑥쑥이 눈을 따라가 찾아요',
  skill: '함께 보기(공동주의)',
  icon: '👀',
  color: '#e4f3dc',

  round(i, ctx) {
    const spots = GAZE_LAYOUT[ctx.level];
    const words = sample(LISTEN_WORDS, spots.length);
    const at = rand(spots.length);
    const spot = spots[at];
    const answer = words[at][1];
    const rec = { spot, answer, word: words[at][0], items: words.map(([, e]) => e), chosen: null };
    const [dx, dy, hand] = GAZE_DIRS[spot];
    const show = photoRenderer(rec.items);

    const face = el('span', { class: 'gaze-face' });
    face.innerHTML = gazeMascotSvg();
    const finger = el('span', { class: 'gaze-hand' }, ctx.level === 0 ? hand : '');
    const buddy = el('div', { class: `gaze-buddy lv${ctx.level}`, style: `--dx:${dx};--dy:${dy}` }, face, finger);
    const buttons = words.map(([w, e], k) => el('button', {
      class: 'tile choice gaze-item', style: `grid-area:${spots[k]}`, 'aria-label': w, onclick: () => choose(k),
    }, show(e)));
    const field = el('div', { class: `gaze-field n${spots.length}` }, buddy, ...buttons);

    const lookAway = () => {
      buddy.classList.remove('looking');
      ctx.later(() => buddy.classList.add('looking'), 900);
    };
    ctx.stage.append(
      prompt('쑥쑥이가 무엇을 보고 있을까요?'),
      field,
      el('button', { class: 'btn-main alt gaze-again', onclick: () => { speak('쑥쑥이를 봐요'); lookAway(); } }, '🔁 다시 보기'),
    );
    lookAway();
    autoHint(ctx, buttons[at]);
    function choose(k) {
      if (k !== at) {
        retryChoice(ctx, buttons[k], buttons[at]);
        return;
      }
      rec.chosen = answer;
      buttons[k].classList.add('good');
      ctx.finish(true);
    }
    return rec;
  },

  review: (rec) => el('div', {},
    el('div', { class: 'review-items' }, el('span', {}, pic(rec.answer))),
    el('div', { class: 'review-note' }, `쑥쑥이가 본 것: ${rec.word}`)),
};

/* 👍 네? 아니요?: 사진을 보고 "이건 ○○예요?"에 네 / 아니요로 대답
   쉬움: 이름(틀린 이름은 아주 다른 것) / 보통: 이름(비슷한 것도) / 어려움: 이름 + "동물이에요?" 같은 종류 질문 */
const YESNO_KINDS = { 과일: ['🍎', '🍌', '🍓', '🍉'], 동물: ['🐶', '🐱', '🐰', '🐷', '🐘', '🦒', '🐟'], 탈것: ['🚗', '🚌', '🚲', '✈️'] };
const YESNO_BTNS = { yes: ['👍', '네'], no: ['👎', '아니요'] };
const yesnoGame = {
  id: 'yesno',
  title: '네? 아니요?',
  desc: '"이건 사과예요?" 네, 아니요로 대답해요',
  skill: '예 · 아니요 대답하기',
  icon: '👍',
  color: '#e2f0fb',

  round(i, ctx) {
    const [word, e] = pick(SAY_WORDS);
    const yes = rand(2) === 0;
    const kindQ = ctx.level === 2 && i % 2 === 1 && Object.values(YESNO_KINDS).some((l) => l.includes(e));
    let ask;
    if (kindQ) {
      const myKind = Object.keys(YESNO_KINDS).find((k) => YESNO_KINDS[k].includes(e));
      const kind = yes ? myKind : pick(Object.keys(YESNO_KINDS).filter((k) => k !== myKind));
      ask = kind;
    } else if (yes) {
      ask = word;
    } else {
      const pool = SAY_WORDS.filter(([, x]) => x !== e && (ctx.level > 0 || KIND_OF[x] !== KIND_OF[e]));
      ask = pick(pool)[0];
    }
    const say = `이건 ${copula(ask)}?`;
    const rec = choiceRound(ctx, {
      say,
      choices: ['yes', 'no'],
      answer: yes ? 'yes' : 'no',
      render: (c) => el('span', { class: `phrase-card yesno-card ${c}` }, el('span', { class: 'phrase-icon' }, YESNO_BTNS[c][0]), el('b', {}, YESNO_BTNS[c][1])),
      top: el('div', { class: 'say-pic' }, pic(e)),
    });
    Object.assign(rec, { e, word, ask });
    return rec;
  },

  review: (rec) => el('div', {},
    el('div', { class: 'review-items' }, el('span', {}, pic(rec.e))),
    el('div', { class: 'review-note' }, `${rec.say} → ${rec.answer === 'yes' ? '네' : `아니요, ${copula(rec.word)}`}`)),
};

/* 🗨️ 빈칸 말놀이: "멍멍 ___" 하고 멈추면 이어서 대답 (주고받는 말 · 인트라버벌) */
const FILL_ITEMS = [
  // [앞말, 그림, 정답 낱말, 단계]
  ['멍멍', '🐶', '강아지', 0], ['야옹', '🐱', '고양이', 0], ['꿀꿀', '🐷', '돼지', 0], ['음매', '🐄', '소', 0],
  ['부릉부릉', '🚗', '자동차', 0], ['칙칙폭폭', '🚂', '기차', 0], ['꽥꽥', '🦆', '오리', 0], ['윙윙', '🐝', '벌', 0],
  ['엄마, ', '👨', '아빠', 1], ['신발이랑', '🧦', '양말', 1], ['숟가락이랑', '🥢', '젓가락', 1], ['하나, 둘,', '3️⃣', '셋', 1],
  ['가위, 바위,', '✋', '보', 1], ['해님이랑', '🌙', '달님', 1], ['토끼랑', '🐢', '거북이', 1],
  ['하늘에서 반짝반짝 빛나는', '⭐', '별', 2], ['비가 오면 쓰는', '☂️', '우산', 2], ['졸리면 누워 자는', '🛏️', '침대', 2],
  ['목이 마르면 마시는', '🥛', '우유', 2], ['밖에 나갈 때 신는', '👟', '신발', 2], ['손을 씻을 때 쓰는', '🧼', '비누', 2],
];
const fillGame = {
  id: 'fill',
  title: '빈칸 말놀이',
  desc: '"멍멍 ___" 이어서 대답해요',
  skill: '주고받는 말 · 이어 말하기',
  icon: '🗨️',
  color: '#fdecc8',

  round(i, ctx) {
    const pool = FILL_ITEMS.filter(([, , , lv]) => lv <= ctx.level);
    const item = pick(pool.filter(([, , , lv]) => lv === ctx.level).length && rand(3) ? pool.filter(([, , , lv]) => lv === ctx.level) : pool);
    const [front, e, word] = item;
    const others = shuffle(FILL_ITEMS.filter(([, x]) => x !== e)).slice(0, newChoiceCount(ctx, i) - 1);
    const choices = shuffle([[e, word], ...others.map(([, x, w]) => [x, w])]);
    const answer = choices.find(([x]) => x === e);
    const say = `${front} …?`;
    const rec = choiceRound(ctx, {
      say,
      choices,
      answer,
      render: namedCard,
    });
    // 화면 글자는 빈칸으로, 읽어 줄 때는 '…'에서 잠깐 멈춤
    ctx.stage.querySelector('.prompt > span').replaceChildren(`${front.trim()} `, el('span', { class: 'fill-blank' }, '?'));
    Object.assign(rec, { front, e, word });
    return rec;
  },

  review: (rec) => el('div', { class: 'review-note' }, `${rec.front.trim()} ${rec.e} ${rec.word}`),
};

/* 🔴 두 가지 듣고 찾기: "빨간 공" 처럼 색과 이름을 함께 듣고 찾기 (보기는 색만 같거나 이름만 같은 것) */
const TWO_COLORS = [['빨간', '#e8584c'], ['파란', '#4a86d9'], ['노란', '#f4c22b'], ['초록', '#46a865']];
const TWO_THINGS = {
  공: (c) => `<circle cx="50" cy="52" r="36" fill="${c}"/><path d="M16 46 Q50 70 84 46" stroke="#fff" stroke-width="6" fill="none" opacity=".75"/><ellipse cx="36" cy="32" rx="9" ry="5" fill="#fff" opacity=".45" transform="rotate(-30 36 32)"/>`,
  자동차: (c) => `<path d="M14 58 Q14 46 26 46 L32 32 Q34 28 40 28 L62 28 Q67 28 70 33 L76 46 Q88 46 88 58 L88 66 L14 66 Z" fill="${c}"/><path d="M38 34 L62 34 L68 46 L33 46 Z" fill="#dff1ff"/><circle cx="32" cy="68" r="9" fill="#3b3226"/><circle cx="70" cy="68" r="9" fill="#3b3226"/><circle cx="32" cy="68" r="3.5" fill="#ddd"/><circle cx="70" cy="68" r="3.5" fill="#ddd"/>`,
  컵: (c) => `<path d="M24 26 L70 26 L64 82 Q63 88 57 88 L37 88 Q31 88 30 82 Z" fill="${c}"/><path d="M68 40 Q88 40 86 56 Q84 70 64 68" stroke="${c}" stroke-width="7" fill="none"/><rect x="22" y="22" width="50" height="8" rx="4" fill="${c}"/><path d="M33 36 L37 76" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".45"/>`,
  모자: (c) => `<path d="M16 66 Q14 30 48 28 Q78 28 80 60 L80 66 Z" fill="${c}"/><path d="M74 58 Q96 58 98 68 Q97 74 88 74 L60 74 Q66 64 74 58 Z" fill="${c}" opacity=".85"/><circle cx="48" cy="28" r="5" fill="${c}"/><path d="M28 46 Q34 36 44 34" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".45"/>`,
};
const twoThing = ([cName, col, thing]) => {
  const s = el('span', { class: 'two-thing', 'aria-label': `${cName} ${thing}` });
  s.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${TWO_THINGS[thing](col)}</svg>`;
  return s;
};
const twoGame = {
  id: 'two',
  title: '두 가지 듣고 찾기',
  desc: '"빨간 공"처럼 색과 이름을 함께 들어요',
  skill: '듣고 이해하기 2단계',
  icon: '🔴',
  color: '#fde0dc',

  round(i, ctx) {
    const [c0, c1] = sample(TWO_COLORS, 2);
    const [t0, t1] = sample(Object.keys(TWO_THINGS), 2);
    const target = [...c0, t0];
    const sameThing = [...c1, t0];
    const sameColor = [...c0, t1];
    const neither = [...c1, t1];
    const n = newChoiceCount(ctx, i);
    let others;
    if (n === 2) others = [ctx.level === 0 ? (i < 5 ? sameThing : sameColor) : pick([sameThing, sameColor])];
    else others = [sameThing, sameColor, neither].slice(0, n - 1);
    const choices = shuffle([target, ...others]);
    const rec = choiceRound(ctx, { say: `${c0[0]} ${t0}${objectParticle(t0)} 찾아요`, choices, answer: target, render: twoThing });
    rec.key = `${c0[0]}${t0}|${others.map((o) => o[0] + o[2]).join()}`;
    return rec;
  },

  review: (rec) => choiceReview(rec, twoThing),
};

/* 📷 진짜와 그림 짝짓기: 사진 ↔ 그림 (그림에서 배운 것을 실제 모습으로 넓히기 = 일반화) */
const REAL_ITEMS = ['🍎', '🍌', '🍇', '🍓', '🍉', '🍊', '🥕', '🌸', '🐶', '🐱', '🐰', '🐷', '🐘', '🦒', '🐧', '🐸', '🐳', '🐄', '🐟',
  '🦋', '🐝', '🐥', '🚗', '🚌', '🚲', '✈️', '🎈', '⚽', '🧸', '☂️'];
const realGame = {
  id: 'real',
  title: '진짜와 그림 짝짓기',
  desc: '사진과 같은 그림을 찾아요',
  skill: '사진 ↔ 그림 연결 (일반화)',
  icon: '📷',
  color: '#e6eefc',

  round(i, ctx) {
    const answer = pick(REAL_ITEMS);
    const n = newChoiceCount(ctx, i);
    const choices = shuffle([answer, ...pickDistractors(answer, REAL_ITEMS, n - 1, ctx.level === 2)]);
    const flip = ctx.level === 2 && i >= 5; // 어려움 뒤쪽: 그림을 보고 사진 찾기
    const rec = choiceRound(ctx, {
      say: flip ? '그림과 같은 것을 사진에서 찾아요' : '사진과 같은 것을 그림에서 찾아요',
      choices,
      answer,
      render: flip ? pic : (e) => el('span', { class: 'real-emoji' }, e),
      top: el('div', { class: `say-pic${flip ? ' real-emoji-top' : ''}` }, flip ? e2span(answer) : pic(answer)),
    });
    rec.flip = flip;
    return rec;
  },

  review: (rec) => el('div', {},
    el('div', { class: 'review-items' }, el('span', {}, pic(rec.answer)), el('span', {}, '='), el('span', {}, rec.answer))),
};
function e2span(e) { return el('span', { class: 'real-emoji' }, e); }

/* 🍪 하나씩 나눠 주기: 접시마다 하나씩 (1:1 대응 · 셈의 기초) */
const SHARE_FOODS = [['🍪', '쿠키'], ['🍎', '사과'], ['🍓', '딸기'], ['🍩', '도넛'], ['🍙', '주먹밥']];
const SHARE_FRIENDS = ['🐶', '🐱', '🐰', '🐻'];
const COUNT_WORDS = ['하나', '둘', '셋', '넷', '다섯'];
const shareGame = {
  id: 'share',
  title: '하나씩 나눠 주기',
  desc: '접시마다 하나씩 놓아요',
  skill: '하나에 하나씩 (1:1 대응)',
  icon: '🍪',
  color: '#fbe7d3',

  round(i, ctx) {
    const n = [[2, 3], [3, 3], [3, 4]][ctx.level][i < 5 ? 0 : 1];
    const [food, name] = pick(SHARE_FOODS);
    const friends = ctx.level === 2 ? sample(SHARE_FRIENDS, n) : null;
    const rec = { n, food, name, friends: friends?.join('') ?? '' };
    let placed = 0;
    const tray = el('div', { class: 'share-tray' }, range(1, n).map(() => el('span', { class: 'share-food' }, food)));
    const plates = range(1, n).map((k) => el('button', { class: 'share-plate', 'aria-label': `${k}번 접시`, onclick: () => put(k - 1) },
      friends ? el('span', { class: 'share-friend' }, friends[k - 1]) : null, el('span', { class: 'share-dish' }), el('span', { class: 'share-on' })));
    ctx.stage.append(
      prompt(friends ? `친구마다 ${name}${objectParticle(name)} 하나씩 줘요` : `접시마다 ${name}${objectParticle(name)} 하나씩 놓아요`),
      tray,
      el('div', { class: 'share-plates' }, plates),
    );
    autoHint(ctx, plates[0]);
    function put(k) {
      const p = plates[k];
      if (p.classList.contains('full')) {
        const empty = plates.find((x) => !x.classList.contains('full'));
        plates.forEach((x) => x.classList.remove('hint'));
        empty?.classList.add('hint');
        ctx.miss(friends ? '이 친구는 벌써 받았어요. 아직 없는 친구에게 줘요' : '이 접시엔 벌써 있어요. 빈 접시에 놓아요');
        return;
      }
      plates.forEach((x) => x.classList.remove('hint'));
      p.classList.add('full');
      p.querySelector('.share-on').textContent = food;
      tray.children[n - 1 - placed]?.classList.add('gone');
      speak(COUNT_WORDS[placed] ?? String(placed + 1));
      tone([600 + placed * 110], 0.07);
      if (++placed === n) ctx.later(() => ctx.finish(true), 500);
    }
    return rec;
  },

  review: (rec) => el('div', { class: 'review-note' }, `${rec.friends || '접시 '.repeat(rec.n).trim()} → ${rec.food.repeat(rec.n)} (${rec.n}개)`),
};

/* 🌡️ 마음 크기 · 진정하기: 속상한 상황에서 마음 크기를 보고, 도움이 되는 방법 고르기 */
const CALM_SIZES = ['조금', '많이', '아주 많이'];
const CALM_SITUATIONS = [
  // [그림, 상황, 기분, 크기 0~2]
  ['⏳', '기다리는 시간이 길어요', '답답해요', 0],
  ['🧩', '퍼즐이 잘 안 맞아요', '속상해요', 0],
  ['🍦', '아이스크림을 떨어뜨렸어요', '속상해요', 1],
  ['🧱', '블록 탑이 무너졌어요', '화가 나요', 1],
  ['📺', '보던 영상을 그만 봐야 해요', '속상해요', 1],
  ['🔊', '주변 소리가 너무 커요', '힘들어요', 2],
  ['🧸', '친구가 내 장난감을 가져갔어요', '화가 나요', 2],
];
const CALM_GOOD = [['🎈', '숨을 크게 쉬어요'], ['🤗', '안아 달라고 해요'], ['🙏', '"도와주세요" 말해요'], ['🛋️', '조용한 곳에서 쉬어요'], ['🔢', '하나, 둘, 셋 세어요']];
const CALM_GOOD_FOR = { '🔊': [['🎧', '귀마개를 해요'], ['🛋️', '조용한 곳에서 쉬어요']] };
const CALM_BAD = [['💥', '물건을 던져요'], ['😫', '소리를 질러요'], ['🦶', '발로 차요']];
const calmMeter = (size) => el('div', { class: 'calm-meter', 'aria-label': `마음 크기: ${CALM_SIZES[size]}` },
  [0, 1, 2].map((k) => el('span', { class: `calm-bar b${k}${k <= size ? ' on' : ''}` })),
  el('b', {}, CALM_SIZES[size]));
const calmGame = {
  id: 'calm',
  title: '마음 크기 · 진정하기',
  desc: '속상할 때 도움이 되는 방법을 골라요',
  skill: '감정 크기 알기 · 스스로 진정하기',
  icon: '🌡️',
  color: '#e9e3f8',

  round(i, ctx) {
    const pool = CALM_SITUATIONS.filter(([, , , s]) => s <= ctx.level + 0);
    const [icon, text, feel, size] = pick(pool);
    const good = pick(CALM_GOOD_FOR[icon] ?? CALM_GOOD);
    const n = [[2, 2], [2, 3], [3, 3]][ctx.level][i < 5 ? 0 : 1];
    const choices = shuffle([good, ...sample(CALM_BAD, n - 1)]);
    const say = `${text}. 마음이 ${CALM_SIZES[size]} ${feel}. 어떻게 하면 좋을까요?`;
    const rec = choiceRound(ctx, {
      say,
      choices,
      answer: good,
      render: phraseCard,
      wide: true,
      top: el('div', { class: 'calm-top' }, el('span', { class: 'calm-icon' }, icon), el('div', {}, el('div', { class: 'calm-text' }, text), calmMeter(size))),
    });
    Object.assign(rec, { icon, text, size });
    return rec;
  },

  review: (rec) => el('div', {},
    el('div', { class: 'review-note' }, `${rec.icon} ${rec.text} (마음 크기: ${CALM_SIZES[rec.size]})`),
    el('div', { class: 'review-note' }, `→ ${rec.answer[0]} ${rec.answer[1]}`)),
};

/* 🔍 숨은 그림 찾기: 여러 그림 사이에서 찾기 (전경-배경 구분)
   쉬움: 5개 중 1개 / 보통: 9개 중 1개 / 어려움: 12개 중 2개 */
const HIDDEN_SETUP = [{ cols: 3, rows: 2, find: 1 }, { cols: 3, rows: 3, find: 1 }, { cols: 4, rows: 3, find: 2 }];
const hiddenGame = {
  id: 'hidden',
  title: '숨은 그림 찾기',
  desc: '여러 그림 사이에서 찾아요',
  skill: '찾아내기 (시지각)',
  icon: '🔍',
  color: '#fff1c9',

  round(i, ctx) {
    const { cols, rows, find } = HIDDEN_SETUP[ctx.level];
    const [word, target] = pick(LISTEN_WORDS);
    const others = LISTEN_WORDS.filter(([, e]) => e !== target && KIND_OF[e] !== KIND_OF[target]).map(([, e]) => e);
    const total = cols * rows;
    const items = shuffle([...Array(find).fill(target), ...range(1, total - find).map(() => pick(others))]);
    const rec = { word, target, items: items.join(''), find };
    let found = 0;
    const cells = items.map((e, k) => {
      const tilt = ctx.level === 2 ? rand(41) - 20 : rand(17) - 8;
      // 흩뜨리기: 가장자리 칸은 안쪽으로만 밀어서 그림이 화면 밖으로 나가지 않게
      const col = k % cols, row = Math.floor(k / cols);
      const nudge = (pos, last) => { const v = rand(31) - 15; return pos === 0 ? Math.abs(v) : pos === last ? -Math.abs(v) : v; };
      const b = el('button', {
        class: 'hidden-thing', 'aria-label': `${k + 1}번 그림`,
        style: `--r:${tilt}deg;--x:${nudge(col, cols - 1)}%;--y:${nudge(row, rows - 1)}%;--s:${ctx.level === 0 ? 1 : 0.8 + rng() * 0.35}`,
        onclick: () => tap(b, e),
      }, e);
      return b;
    });
    const field = el('div', { class: `hidden-field lv${ctx.level}`, style: `grid-template-columns:repeat(${cols},1fr)` }, cells);
    ctx.stage.append(
      prompt(find > 1 ? `${word}${objectParticle(word)} 두 개 찾아요` : `${word}${objectParticle(word)} 찾아요`),
      el('div', { class: 'hidden-goal' }, el('span', {}, '찾을 그림'), el('b', {}, target), find > 1 ? el('small', { class: 'hidden-count' }, `0 / ${find}`) : null),
      field,
    );
    const firstLeft = () => cells.find((b, k) => items[k] === target && !b.classList.contains('found'));
    autoHint(ctx, firstLeft());
    function tap(b, e) {
      if (b.classList.contains('found')) return;
      if (e !== target) {
        b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope');
        firstLeft()?.classList.add('hint');
        ctx.miss(`그건 아니에요. ${word}${objectParticle(word)} 찾아요`);
        return;
      }
      b.classList.remove('hint');
      b.classList.add('found');
      found += 1;
      const cnt = ctx.stage.querySelector('.hidden-count');
      if (cnt) cnt.textContent = `${found} / ${find}`;
      tone([700 + found * 120], 0.08);
      if (found === find) ctx.finish(true);
      else autoHint(ctx, firstLeft());
    }
    return rec;
  },

  review: (rec) => el('div', { class: 'review-note' }, `${rec.target} ${rec.word} ${rec.find}개 찾기`),
};

/* ❓ 어디서? 누가? 무엇?: 질문을 듣고 그림으로 대답 */
const WH_QS = [
  // [질문, 그림, 이름, 단계]
  ['어디에서 자요?', '🛏️', '침대', 0], ['어디에서 목욕해요?', '🛁', '욕조', 0], ['무엇으로 이를 닦아요?', '🪥', '칫솔', 0],
  ['무엇을 타고 하늘을 날아요?', '✈️', '비행기', 0], ['무엇으로 그림을 그려요?', '🖍️', '크레파스', 0], ['무엇으로 밥을 먹어요?', '🥄', '숟가락', 0],
  ['물고기는 어디에 살아요?', '🌊', '물', 1], ['누가 꿀을 만들어요?', '🐝', '벌', 1], ['누가 우유를 줘요?', '🐄', '소', 1],
  ['무엇을 신고 밖에 나가요?', '👟', '신발', 1], ['어디에 쓰레기를 버려요?', '🗑️', '쓰레기통', 1], ['무엇으로 머리를 감아요?', '🧴', '샴푸', 1],
  ['누가 불을 꺼요?', '🧑‍🚒', '소방관', 2], ['누가 아픈 곳을 고쳐 줘요?', '🧑‍⚕️', '의사 선생님', 2], ['누가 맛있는 요리를 해요?', '🧑‍🍳', '요리사', 2],
  ['누가 길을 지켜 줘요?', '👮', '경찰관', 2], ['언제 잠을 자요?', '🌙', '밤', 2], ['언제 해가 떠요?', '🌅', '아침', 2],
];
// 둘 다 답이 될 수 있는 짝 (밤에 침대, 벌도 하늘을 날고, 목욕할 때 샴푸 · 물도 씀)
const WH_CLASH = [['🛏️', '🌙'], ['✈️', '🐝'], ['🛁', '🧴'], ['🛁', '🌊']];
const whGame = {
  id: 'wh',
  title: '어디서? 누가? 무엇?',
  desc: '질문을 듣고 그림으로 대답해요',
  skill: '질문 알아듣기',
  icon: '❓',
  color: '#dff3ef',

  round(i, ctx) {
    const pool = WH_QS.filter(([, , , lv]) => lv <= ctx.level);
    const fresh = pool.filter(([, , , lv]) => lv === ctx.level);
    const [q, e, w] = pick(fresh.length && rand(3) ? fresh : pool);
    const n = newChoiceCount(ctx, i);
    // 함께 답이 될 수 있는 짝은 보기로 같이 내지 않음 (밤 ↔ 침대)
    const clash = WH_CLASH.filter((pair) => pair.includes(e)).flat();
    const wrongs = shuffle(WH_QS.filter(([, x]) => x !== e && !clash.includes(x))).slice(0, n - 1).map(([, x, y]) => [x, y]);
    const choices = shuffle([[e, w], ...wrongs]);
    const rec = choiceRound(ctx, { say: q, choices, answer: choices.find(([x]) => x === e), render: namedCard });
    rec.q = q;
    return rec;
  },

  review: (rec) => el('div', { class: 'review-note' }, `${rec.q} → ${rec.answer[0]} ${rec.answer[1]}`),
};

/* 가 글자 놀이: 쉬움 똑같은 글자 찾기 → 보통 소리 듣고 글자 찾기 → 어려움 그림의 첫 글자 찾기
   보기 글자는 첫소리가 서로 다른 것만 (가/거, 바/파처럼 비슷한 글자는 함께 내지 않음) */
const LETTER_WORDS = SAY_WORDS.filter(([w], k, arr) => arr.findIndex(([x]) => x[0] === w[0]) === k);
const choseong = (ch) => Math.floor((ch.charCodeAt(0) - 0xac00) / 588);
const SIMILAR_CHO = [[0, 1, 15], [3, 4, 16], [7, 8, 17], [9, 10], [12, 13, 14]]; // ㄱㄲㅋ · ㄷㄸㅌ · ㅂㅃㅍ · ㅅㅆ · ㅈㅉㅊ
const choGroup = (ch) => SIMILAR_CHO.findIndex((g) => g.includes(choseong(ch)));
const sameChoGroup = (a, b) => choseong(a) === choseong(b) || (choGroup(a) >= 0 && choGroup(a) === choGroup(b));
const letterTile = (ch) => el('span', { class: 'letter-glyph' }, ch);
const letterGame = {
  id: 'letter',
  title: '글자 놀이',
  desc: '같은 글자, 첫 글자를 찾아요',
  skill: '한글 첫걸음',
  icon: '가',
  color: '#fff0d9',

  round(i, ctx) {
    const [word, e] = pick(LETTER_WORDS);
    const ch = word[0];
    const n = newChoiceCount(ctx, i);
    const others = [];
    for (const [w] of shuffle(LETTER_WORDS)) {
      if (others.length >= n - 1) break;
      if ([ch, ...others].some((o) => sameChoGroup(o, w[0]))) continue;
      others.push(w[0]);
    }
    const choices = shuffle([ch, ...others]);
    let say, top;
    if (ctx.level === 0) {
      say = '똑같은 글자를 찾아요';
      top = el('div', { class: 'letter-goal' }, letterTile(ch));
    } else if (ctx.level === 1) {
      say = `${ch}! ${word}의 ${ch}. ${ch} 글자를 찾아요`;
      top = el('div', { class: 'letter-goal small' }, el('span', { class: 'letter-pic' }, pic(e)), el('b', {}, word));
    } else {
      say = `${topicParticle(word)} 어떤 글자로 시작해요?`;
      top = el('div', { class: 'say-pic' }, pic(e));
    }
    const rec = choiceRound(ctx, { say, choices, answer: ch, render: letterTile, top });
    Object.assign(rec, { word, e });
    return rec;
  },

  review: (rec) => el('div', {},
    el('div', { class: 'review-items' }, el('span', {}, pic(rec.e)), el('span', { class: 'letter-glyph' }, rec.answer)),
    el('div', { class: 'review-note' }, rec.word)),
};

/* 🌱 씨앗 키우기: 화분을 톡 누르면 씨앗이 떨어지고, 같은 단계 두 개가 닿으면 다음 단계로 자람
   씨앗 → 새싹 → 잎 → 꽃봉오리 → 꽃 → 열매 → 나무. 게임오버 없이 화분이 차거나 4분이 지나면 '정원 완성!'
   점수 대신 오늘 키운 나무 수만 보여 줌. 그림은 캔버스에 직접 그림(쑥쑥 그림체) */
const SEED_STAGES = [
  { name: '씨앗', josa: '이', disc: '#f6e7cf' },
  { name: '새싹', josa: '이', disc: '#e6f4d8' },
  { name: '잎', josa: '이', disc: '#d6efc6' },
  { name: '꽃봉오리', josa: '가', disc: '#fde4ec' },
  { name: '꽃', josa: '이', disc: '#fff3cf' },
  { name: '열매', josa: '가', disc: '#ffe6d6' },
  { name: '나무', josa: '가', disc: '#dcf1e3' },
];
const SEED_FLOWERS = [['#f29bb5', '분홍 꽃'], ['#ffc94d', '노란 꽃'], ['#b9a2ec', '보라 꽃'], ['#7cb7ec', '파란 꽃']];
const SEED_RADII = [5.4, 7.2, 9.2, 11.2, 13.4, 15.6, 17.8]; // 화분 너비 100 기준
const SEED_W = 100, SEED_H = 132, SEED_TOP = 24, SEED_LIMIT_MS = 240000;
const SEED_LEVELS = [
  { scale: 0.82, gravity: 150, spawn: [0, 1], cooldown: 750 },      // 쉬움: 화분이 넓어 보이게(작게), 천천히, 씨앗 · 새싹만
  { scale: 1, gravity: 230, spawn: [0, 0, 1, 1, 2], cooldown: 600 }, // 보통
  { scale: 1, gravity: 280, spawn: [0, 1, 2], cooldown: 550 },       // 어려움(도전): 씨앗~잎 무작위
];
const SEED_TODAY_KEY = 'seedToday';    // { date, trees, sticker }
const SEED_STICKERS_KEY = 'seedStickers'; // 정원을 완성해 칭찬 스티커를 받은 날 목록 (하루 1개)
const SEED_VILLAGE_KEY = 'seedVillage';   // 우리 마을에 심은 나무: 날짜 목록 (나무를 처음 키운 날마다 한 그루, 6그루까지)
const SEED_VILLAGE_MAX = 6;
const seedToday = () => {
  const d = store.get(SEED_TODAY_KEY, {});
  return d.date === dateKey(new Date()) ? d : { date: dateKey(new Date()), trees: 0, sticker: false };
};

// 한 단계를 (x, y) 가운데, 반지름 r로 그림
function drawSeedItem(g, stage, x, y, r, flower = 0) {
  g.save();
  g.translate(x, y);
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2);
  g.fillStyle = SEED_STAGES[stage].disc; g.fill();
  g.lineWidth = r * 0.06; g.strokeStyle = 'rgba(0,0,0,.08)'; g.stroke();
  const u = r / 10;
  const leaf = (lx, ly, w, h, rot, color = '#6cb880') => {
    g.save(); g.translate(lx * u, ly * u); g.rotate(rot);
    g.beginPath(); g.ellipse(0, 0, w * u, h * u, 0, 0, Math.PI * 2); g.fillStyle = color; g.fill(); g.restore();
  };
  const stem = (y1, y2, w = 1.1) => {
    g.beginPath(); g.moveTo(0, y1 * u); g.lineTo(0, y2 * u); g.strokeStyle = '#5aa86e'; g.lineWidth = w * u; g.lineCap = 'round'; g.stroke();
  };
  const eyes = (ey, color = '#4a3f31') => {
    g.fillStyle = color;
    g.beginPath(); g.arc(-1.6 * u, ey * u, 0.7 * u, 0, Math.PI * 2); g.arc(1.6 * u, ey * u, 0.7 * u, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(0, (ey + 0.6) * u, 1.1 * u, 0.15 * Math.PI, 0.85 * Math.PI); g.strokeStyle = color; g.lineWidth = 0.45 * u; g.stroke();
  };
  if (stage === 0) {
    leaf(0, 0.5, 4.6, 6.2, 0.35, '#b9825a');
    leaf(-1.2, -1.6, 1.2, 2.2, 0.35, 'rgba(255,255,255,.35)');
    eyes(0.6, '#fff6e6');
  } else if (stage === 1) {
    stem(6, -1.5);
    leaf(-2.8, -3, 3.2, 1.7, -0.5); leaf(2.8, -3, 3.2, 1.7, 0.5, '#8fd19e');
    g.beginPath(); g.ellipse(0, 6.2 * u, 4.4 * u, 1.4 * u, 0, 0, Math.PI * 2); g.fillStyle = '#c9a27a'; g.fill();
  } else if (stage === 2) {
    stem(7, -5);
    leaf(-3.4, 1.5, 3.6, 1.9, -0.45); leaf(3.4, -0.5, 3.6, 1.9, 0.45, '#8fd19e'); leaf(0, -5.6, 2, 3.4, 0, '#7cc48f');
    g.beginPath(); g.ellipse(0, 7.2 * u, 4.6 * u, 1.4 * u, 0, 0, Math.PI * 2); g.fillStyle = '#c9a27a'; g.fill();
  } else if (stage === 3) {
    stem(8, -2);
    leaf(-3, 3.5, 3.2, 1.6, -0.45); leaf(3, 2, 3.2, 1.6, 0.45, '#8fd19e');
    g.beginPath(); g.moveTo(0, -8 * u);
    g.bezierCurveTo(4.6 * u, -5 * u, 3.6 * u, -1 * u, 0, -0.6 * u); g.bezierCurveTo(-3.6 * u, -1 * u, -4.6 * u, -5 * u, 0, -8 * u);
    g.fillStyle = '#f29bb5'; g.fill();
    leaf(-1.6, -1.6, 1.4, 2.4, 0.5, '#6cb880'); leaf(1.6, -1.6, 1.4, 2.4, -0.5, '#6cb880');
  } else if (stage === 4) {
    const color = SEED_FLOWERS[flower % SEED_FLOWERS.length][0];
    stem(9, 2); leaf(-2.6, 6, 2.6, 1.3, -0.45); leaf(2.6, 5, 2.6, 1.3, 0.45, '#8fd19e');
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
      g.beginPath(); g.arc(Math.cos(a) * 3.6 * u, -1.6 * u + Math.sin(a) * 3.6 * u, 2.9 * u, 0, Math.PI * 2); g.fillStyle = color; g.fill();
    }
    g.beginPath(); g.arc(0, -1.6 * u, 2.5 * u, 0, Math.PI * 2); g.fillStyle = '#ffe08a'; g.fill();
    eyes(-1.9);
  } else if (stage === 5) {
    leaf(1.8, -6.2, 2.6, 1.3, 0.5, '#6cb880');
    g.beginPath(); g.moveTo(0, -6.6 * u); g.lineTo(0, -4.4 * u); g.strokeStyle = '#8a6a4a'; g.lineWidth = 0.9 * u; g.stroke();
    g.beginPath(); g.arc(0, 1 * u, 6.2 * u, 0, Math.PI * 2); g.fillStyle = '#f6865f'; g.fill();
    g.beginPath(); g.ellipse(-2.4 * u, -1.4 * u, 1.4 * u, 2 * u, 0.5, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.45)'; g.fill();
    eyes(1.4);
  } else {
    g.fillStyle = '#a7774f'; g.beginPath(); g.roundRect?.(-1.3 * u, 1 * u, 2.6 * u, 7.5 * u, 0.6 * u); if (!g.roundRect) g.rect(-1.3 * u, 1 * u, 2.6 * u, 7.5 * u); g.fill();
    for (const [cx, cy, cr, c] of [[0, -3.4, 5.4, '#7cc48f'], [-3.6, -0.4, 3.8, '#6cb880'], [3.6, -0.8, 3.8, '#8fd19e']]) {
      g.beginPath(); g.arc(cx * u, cy * u, cr * u, 0, Math.PI * 2); g.fillStyle = c; g.fill();
    }
    g.fillStyle = '#f6865f';
    for (const [cx, cy] of [[-2.6, -4.2], [2.4, -2.2], [0.2, 0.2]]) { g.beginPath(); g.arc(cx * u, cy * u, 0.9 * u, 0, Math.PI * 2); g.fill(); }
    eyes(-2.2);
  }
  g.restore();
}

// 작은 그림 한 장 (단계 안내 줄 · 결과 화면)
function seedIcon(stage, size = 34, flower = 0) {
  const c = el('canvas', { class: 'seed-icon', width: size * 2, height: size * 2, style: `width:${size}px;height:${size}px`, 'aria-hidden': 'true' });
  const g = c.getContext('2d');
  if (g) { g.scale(2, 2); drawSeedItem(g, stage, size / 2, size / 2, size / 2 - 1, flower); }
  return c;
}

const seedGame = {
  id: 'seed',
  title: '씨앗 키우기',
  desc: '같은 것끼리 만나면 쑥쑥 자라 나무가 돼요',
  skill: '낱말 · 눈-손 협응',
  icon: '🌱',
  color: '#e3f3e6',
  total: 1,          // 한 판(3~5분)이 한 문제
  optional: true,    // 길어서 오늘의 학습에서는 뺌

  round(i, ctx) {
    const lv = SEED_LEVELS[ctx.level] ?? SEED_LEVELS[1];
    const rad = (s) => SEED_RADII[s] * lv.scale;
    const rec = { trees: 0, flowers: [], top: 0, secs: 0, how: '' };
    const bodies = [];
    let held = pick(lv.spawn), next = pick(lv.spawn), heldX = 50, lastDrop = 0, flowerN = 0;
    let fullFor = 0, alive = true, lastT = performance.now(), started = lastT, lastSay = 0, ending = false;
    const calm = reduceMotion();

    const canvas = el('canvas', { class: 'seed-canvas', role: 'img', 'aria-label': '화분. 누른 자리에 씨앗이 떨어져요' });
    const pot = el('div', { class: 'arena seed-pot' }, canvas);
    const treeCount = el('div', { class: 'grow-count seed-count', 'aria-live': 'polite' });
    const showCount = () => { treeCount.textContent = `🌳 오늘 키운 나무 ${seedToday().trees}그루`; };
    showCount();
    const ladder = el('div', { class: 'seed-ladder', 'aria-label': '자라는 순서: 씨앗, 새싹, 잎, 꽃봉오리, 꽃, 열매, 나무' },
      SEED_STAGES.map((st, k) => el('span', { class: 'seed-step' }, seedIcon(k, 30), el('small', {}, st.name))));
    ctx.stage.append(prompt('화분을 톡 누르면 씨앗이 떨어져요. 같은 것끼리 닿으면 쑥쑥 자라요!'), pot, treeCount, ladder);

    let scale = 1;
    const g = canvas.getContext('2d');
    const fit = () => {
      if (!canvas.isConnected) return;
      const maxH = Math.max(280, window.innerHeight - 330);
      const w = Math.min((pot.clientWidth || 340) - 12, (maxH * SEED_W) / SEED_H, 520); // 12 = 화분 테두리
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.style.width = `${w}px`; canvas.style.height = `${(w * SEED_H) / SEED_W}px`;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(((w * SEED_H) / SEED_W) * dpr);
      scale = (w * dpr) / SEED_W;
    };
    requestAnimationFrame(fit);
    window.addEventListener('resize', fit);

    const say = (text, force = false) => {
      const now = performance.now();
      if (!force && now - lastSay < 900) return;
      lastSay = now;
      speak(text);
    };

    const drop = (e) => {
      if (ending) return;
      const now = performance.now();
      if (now - lastDrop < lv.cooldown) return;
      const r = canvas.getBoundingClientRect();
      if (e && r.width) heldX = ((e.clientX - r.left) / r.width) * SEED_W;
      const rr = rad(held);
      heldX = Math.max(rr, Math.min(SEED_W - rr, heldX));
      bodies.push({ x: heldX, y: 12, vx: 0, vy: 0, s: held, r: rr, born: now, pop: 1, flower: 0 });
      tone([520 + held * 40], 0.05);
      lastDrop = now;
      held = next; next = pick(lv.spawn);
    };
    canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); drop(e); });

    const grow = (a, b, now) => {
      const s = a.s + 1;
      const nb = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, vx: (a.vx + b.vx) / 2, vy: Math.min(a.vy, b.vy), s, r: rad(s), born: now, pop: calm ? 1 : 0.6, flower: 0 };
      if (s === 4) { nb.flower = flowerN++ % SEED_FLOWERS.length; rec.flowers.push(nb.flower); }
      a.dead = b.dead = true;
      bodies.push(nb);
      rec.top = Math.max(rec.top, s);
      tone([440 + s * 70, 560 + s * 70], 0.08);
      if (s === 6) {
        nb.leaveAt = now + 1100;
        rec.trees++;
        const t = seedToday();
        store.set(SEED_TODAY_KEY, { ...t, trees: t.trees + 1 });
        showCount();
        say('나무가 됐어요! 우와, 쑥쑥 자랐어요', true);
      } else {
        say(`${SEED_STAGES[s].name}${SEED_STAGES[s].josa} 됐어요!`, s >= 3);
      }
    };

    const step = (dt, now) => {
      for (const b of bodies) {
        if (b.dead) continue;
        if (b.leaveAt && now > b.leaveAt) { b.leaving = (b.leaving ?? 0) + dt; b.y -= 60 * dt; if (b.leaving > 1) b.dead = true; continue; }
        b.vy += lv.gravity * dt;
        b.vx *= 0.995;
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.pop < 1) b.pop = Math.min(1, b.pop + dt * 3);
      }
      const live = bodies.filter((b) => !b.dead && !b.leaving);
      for (let it = 0; it < 4; it++) {
        for (let p = 0; p < live.length; p++) {
          const a = live[p];
          if (a.dead) continue;
          for (let q = p + 1; q < live.length; q++) {
            const b = live[q];
            if (b.dead) continue;
            const dx = b.x - a.x, dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 0.01, min = a.r + b.r;
            if (dist >= min) continue;
            if (a.s === b.s && a.s < 6 && !a.leaveAt && !b.leaveAt) { grow(a, b, now); break; }
            const push = (min - dist), nx = dx / dist, ny = dy / dist;
            const ma = a.r * a.r, mb = b.r * b.r, ta = mb / (ma + mb), tb = ma / (ma + mb);
            a.x -= nx * push * ta; a.y -= ny * push * ta; b.x += nx * push * tb; b.y += ny * push * tb;
            const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (rel < 0) { const j = rel * 0.6; a.vx += nx * j * ta; a.vy += ny * j * ta; b.vx -= nx * j * tb; b.vy -= ny * j * tb; }
          }
        }
        for (const b of live) {
          if (b.dead) continue;
          if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.3; }
          if (b.x > SEED_W - b.r) { b.x = SEED_W - b.r; b.vx = -Math.abs(b.vx) * 0.3; }
          if (b.y > SEED_H - b.r) { b.y = SEED_H - b.r; b.vy = -Math.abs(b.vy) * 0.15; b.vx *= 0.9; }
        }
      }
      for (let k = bodies.length - 1; k >= 0; k--) if (bodies[k].dead) bodies.splice(k, 1);
      // 화분이 찼는지: 내려앉은 것이 윗선을 넘은 채로 2초
      const over = bodies.some((b) => !b.leaveAt && now - b.born > 1500 && b.y - b.r < SEED_TOP && Math.abs(b.vy) < 40);
      fullFor = over ? fullFor + dt : 0;
    };

    const draw = (now) => {
      if (!g || !canvas.width) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.setTransform(scale, 0, 0, scale, 0, 0);
      // 화분 안: 하늘색 위 · 흙 아래, 윗선은 점선 (넘치면 정원 완성)
      g.fillStyle = '#f3faf0'; g.fillRect(0, 0, SEED_W, SEED_H);
      g.fillStyle = '#ead7bd'; g.fillRect(0, SEED_H - 4, SEED_W, 4);
      g.setLineDash([2.5, 2.5]); g.strokeStyle = 'rgba(90,168,110,.55)'; g.lineWidth = 0.6;
      g.beginPath(); g.moveTo(2, SEED_TOP); g.lineTo(SEED_W - 2, SEED_TOP); g.stroke(); g.setLineDash([]);
      for (const b of bodies) {
        g.globalAlpha = b.leaving ? Math.max(0, 1 - b.leaving) : 1;
        drawSeedItem(g, b.s, b.x, b.y, b.r * (0.6 + 0.4 * b.pop), b.flower);
      }
      g.globalAlpha = 1;
      if (!ending) {
        // 다음에 떨어질 것: 마지막으로 누른 자리 위에 · 그다음 것은 오른쪽 위에 작게
        const ready = now - lastDrop >= lv.cooldown;
        g.globalAlpha = ready ? 1 : 0.4;
        const hr = rad(held);
        drawSeedItem(g, held, Math.max(hr, Math.min(SEED_W - hr, heldX)), 11, hr);
        g.globalAlpha = 0.75;
        drawSeedItem(g, next, SEED_W - 6, 6, 4.2);
        g.globalAlpha = 1;
      }
    };

    const end = (how) => {
      if (ending) return;
      ending = true;
      rec.how = how;
      rec.secs = Math.round((performance.now() - started) / 1000);
      say('정원 완성! 정말 잘 키웠어요', true);
      tone([523, 659, 784, 1047], 0.12);
      ctx.later(() => { alive = false; ctx.finish(true); }, 1600);
    };

    const loop = () => {
      if (!alive || !canvas.isConnected) { window.removeEventListener('resize', fit); return; }
      // rAF가 주는 시각은 기기마다 기준이 달라, 씨앗을 떨어뜨린 시각과 같은 performance.now()로 잼
      const now = performance.now();
      const dt = Math.max(0, Math.min(0.05, (now - lastT) / 1000));
      lastT = now;
      if (!ending) {
        const n = Math.max(1, Math.ceil(dt / (1 / 120)));
        for (let k = 0; k < n; k++) step(dt / n, now);
        if (fullFor > 2) end('full');
        else if (now - started > SEED_LIMIT_MS) end('time');
      } else {
        for (const b of bodies) if (b.leaving != null) { b.leaving += dt; b.y -= 60 * dt; }
      }
      draw(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    return rec;
  },

  review: (rec) => el('div', { class: 'review-note' }, `나무 ${rec.trees}그루 · 꽃 ${rec.flowers.length}송이 · ${Math.max(1, Math.round(rec.secs / 60))}분`),
  showResult: (session, state) => showSeedResult(session, state),
};

// 우리 마을에 심긴 나무 자리 (풀밭 동그라미 근처, 길 · 건물과 겹치지 않게)
const SEED_TREE_SPOTS = [[31, 31], [69, 31], [69, 68], [38, 38], [62, 38], [62, 63]];
function seedVillageTrees() {
  return store.get(SEED_VILLAGE_KEY, []).slice(0, SEED_VILLAGE_MAX).map((date, k) => {
    const [x, y] = SEED_TREE_SPOTS[k];
    const b = el('button', { class: 'vlife vseedtree', style: `left:${x}%;top:${y}%`, 'aria-label': '씨앗 키우기로 키운 나무',
      onclick: () => poke(b, '씨앗 키우기로 키운 나무예요', [523, 659]) }, seedIcon(6, 40));
    b.title = date;
    return b;
  });
}

// 결과 화면: 점수 대신 오늘 키운 나무 · 칭찬 스티커 · 우리 마을 · "어떤 꽃이 제일 예뻤어?"
function showSeedResult(session, state) {
  const rec = state.records[0] ?? { trees: 0, flowers: [], how: 'pass' };
  const done = !rec.passed && (rec.how === 'full' || rec.how === 'time');
  const today = dateKey(new Date());
  const logAct = (what) => sendLog({ t: 'result', game: 'seed', level: state.level, page: what });
  // 난이도별 걸린 시간 · 끝난 방법 (score = 초)
  sendLog({ t: 'result', game: 'seed', level: state.level, page: `seed-${rec.passed ? 'pass' : rec.how}`, score: rec.secs ?? 0 });

  let newSticker = false, planted = false;
  if (done) {
    const days = store.get(SEED_STICKERS_KEY, []);
    if (!days.includes(today)) { store.set(SEED_STICKERS_KEY, [...days, today].slice(-400)); newSticker = true; }
    const t = seedToday();
    store.set(SEED_TODAY_KEY, { ...t, sticker: true });
  }
  if (rec.trees > 0) {
    const trees = store.get(SEED_VILLAGE_KEY, []);
    if (!trees.includes(today) && trees.length < SEED_VILLAGE_MAX) { store.set(SEED_VILLAGE_KEY, [...trees, today]); planted = true; }
  }

  const flowers = [...new Set(rec.flowers)];
  const choices = flowers.length
    ? flowers.map((f) => ({ icon: seedIcon(4, 64, f), say: `${SEED_FLOWERS[f][1]}이 제일 예뻤어요!`, label: SEED_FLOWERS[f][1] }))
    : [1, 2, 3].map((s) => ({ icon: seedIcon(s, 64), say: `${SEED_STAGES[s].name}${SEED_STAGES[s].josa} 제일 좋았어요!`, label: SEED_STAGES[s].name }));
  const ask = flowers.length ? '어떤 꽃이 제일 예뻤어?' : '어떤 게 제일 좋았어?';
  speak(done ? `정원 완성! 나무를 ${rec.trees}그루 키웠어요. ${ask}` : ask);

  mount(el('div', { class: 'screen result seed-result' },
    el('section', { class: 'result-hero' },
      el('div', { class: 'result-level' }, `${session.title} · ${LEVELS[state.level].name}`),
      el('div', { class: 'result-mascot' }, mascot(done ? 'happy' : 'smile', 'bounce')),
      el('div', { class: 'result-title' }, done ? '🌳 정원 완성!' : '오늘은 여기까지 키웠어요'),
      el('div', { class: 'seed-trees' }, rec.trees ? range(1, Math.min(rec.trees, 8)).map(() => seedIcon(6, 44)) : seedIcon(rec.top ?? 0, 44)),
      el('div', { class: 'result-score seed-score' }, rec.trees ? `이번에 나무 ${rec.trees}그루 · 오늘 모두 ${seedToday().trees}그루` : `${SEED_STAGES[rec.top ?? 0].name}까지 키웠어요`),
      newSticker ? el('div', { class: 'result-sticker pop' },
        el('b', {}, `⭐ 칭찬 스티커를 받았어요! (모두 ${stickerCount()}개)`), stickerCard(true),
        el('button', { class: 'pill-btn reward-go', onclick: () => { logAct('stickers'); goStickers(); } }, '⭐ 스티커판 보러 가기 ›'))
        : done ? el('div', { class: 'result-reward-note' }, el('span', {}, `⭐ 오늘 씨앗 키우기 스티커는 받았어요 · 모두 ${stickerCount()}개`)) : null,
      planted ? el('div', { class: 'result-reward-note seed-planted' },
        el('span', {}, '🏘️ 키운 나무를 우리 마을에 심었어요!'),
        el('button', { class: 'pill-btn reward-go', onclick: () => { logAct('village'); showVillage(); } }, '마을에 가 보기 ›')) : null,
      el('div', { class: 'seed-talk' },
        el('b', {}, `🗣️ ${ask}`),
        el('div', { class: 'seed-talk-cards' }, choices.map((c) => el('button', { class: 'seed-talk-card', onclick: () => { logAct('talk'); speak(c.say, true); } }, c.icon, el('span', {}, c.label)))),
        el('button', { class: 'pill-btn', onclick: () => { logAct('talkcards'); showHome('talk'); } }, '말하기 카드로 더 이야기하기 ›')),
      homeMission(HOME_TRY.seed),
      el('div', { class: 'result-actions' },
        el('button', { class: 'btn-main', onclick: () => { logAct('again'); session.restart(); } }, '다시 키우기'),
        el('button', { class: 'btn-main alt', onclick: () => { logAct('home'); showHome(); } }, '처음으로')))));
}

const GAMES = [
  copyGame, linesGame, listenGame, feelGame, matchGame, routineGame, spaceGame, memoryGame, patternGame,
  countGame, oddGame, flipGame, shadowGame, orderGame, traceGame, sortGame, balloonGame, moleGame,
  bodyGame, sizeGame, puzzleGame, useGame, imitateGame, stepsGame,
  soundGame, verbGame, colorGame, numberGame,
  oppositeGame, needGame, turnGame, waitGame,
  socialGame, missingGame, halfGame, safetyGame, groupGame, weatherGame, rhythmGame, whyGame,
  familyGame, sayGame,
  fishGame, towerGame, catchGame, dotsGame, eggGame,
  gazeGame, yesnoGame, fillGame, twoGame, realGame, shareGame, calmGame, hiddenGame, whGame, letterGame,
  diffGame, seedGame,
];
// 오늘의 학습에 돌아가며 나오는 놀이 (보호자가 준비해야 하는 놀이는 뺌)
const DAILY_GAMES = GAMES.filter((g) => !g.optional);

const bestKey = (game, level) => `best:${game.id}:${level}`;

/* ---------- 오늘의 학습 ---------- */
// 하루에 놀이 4가지를 골라 3·3·2·2문제씩 (모두 10문제)
const DAILY_COUNTS = [3, 3, 2, 2];
const DAILY_TOTAL = DAILY_COUNTS.reduce((a, b) => a + b, 0);
const WEEKDAYS = '일월화수목금토';

const dateKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
};
const dailyKey = (date) => `daily:${date}`;

/* ---------- 학습 기록 ---------- */
// 문제마다 결과를 날짜·놀이별로 모아 둠: stats[날짜][놀이] = { first, retry, pass }
//   first: 처음에 맞힘 / retry: 다시 해서 맞음 / pass: 패스
const STATS_KEY = 'stats';
const STATS_KEEP_DAYS = 120;
const OUTCOMES = [
  { id: 'first', name: '처음에 맞힘' },
  { id: 'retry', name: '다시 해서 맞음' },
  { id: 'pass', name: '패스' },
];

function recordStat(gameId, outcome) {
  const stats = store.get(STATS_KEY, {});
  const day = dateKey(new Date());
  const counts = ((stats[day] ??= {})[gameId] ??= { first: 0, retry: 0, pass: 0 });
  counts[outcome]++;
  const cutoff = dateKey(daysAgo(STATS_KEEP_DAYS));
  for (const d of Object.keys(stats)) if (d < cutoff) delete stats[d];
  store.set(STATS_KEY, stats);
}

// 최근 days일 동안의 놀이별 합계와 학습한 날
function statsSince(days) {
  const cutoff = dateKey(daysAgo(days - 1));
  const perGame = {};
  const activeDays = new Set();
  for (const [day, games] of Object.entries(store.get(STATS_KEY, {}))) {
    if (day < cutoff) continue;
    activeDays.add(day);
    for (const [id, c] of Object.entries(games)) {
      const t = (perGame[id] ??= { first: 0, retry: 0, pass: 0 });
      for (const o of OUTCOMES) t[o.id] += c[o.id] ?? 0;
    }
  }
  return { perGame, activeDays };
}

const totalOf = (c) => c.first + c.retry + c.pass;
const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);

// 놀이를 골고루 돌리기: 모든 놀이를 한 번씩 섞은 '한 바퀴'를 이어 붙이고,
// 날마다 그 줄에서 차례로 4개씩 가져감 → 한 바퀴(9가지)를 다 돌아야 같은 놀이가 다시 나옴
const ROTATION_START = Date.UTC(2026, 0, 1);
const rotationCycles = [];

function dayNumber(date) {
  const [y, m, d] = date.split('-').map(Number);
  return Math.max(0, Math.round((Date.UTC(y, m - 1, d) - ROTATION_START) / 86400000));
}

function rotationCycle(k) {
  const overlap = DAILY_COUNTS.length - 1;
  while (rotationCycles.length <= k) {
    const n = rotationCycles.length;
    const prevTail = n > 0 ? rotationCycles[n - 1].slice(-overlap) : [];
    let order;
    // 바퀴가 바뀌는 날에 같은 놀이가 하루에 두 번 나오지 않도록, 앞 바퀴 끝과 겹치면 다시 섞음
    for (let attempt = 0; attempt < 50; attempt++) {
      order = withRng(`cycle:${n}:${attempt}`, () => shuffle(DAILY_GAMES));
      if (!order.slice(0, overlap).some((g) => prevTail.includes(g))) break;
    }
    rotationCycles.push(order);
  }
  return rotationCycles[k];
}

// 같은 날에는 누가 언제 열어도 같은 놀이 · 같은 문제가 나오도록 날짜로 정함
function dailyPlan(date) {
  const start = dayNumber(date) * DAILY_COUNTS.length;
  const games = DAILY_COUNTS.map((_, g) => {
    const pos = start + g;
    return rotationCycle(Math.floor(pos / DAILY_GAMES.length))[pos % DAILY_GAMES.length];
  });
  // 보호자가 사진을 2장 넘게 넣었으면 마지막 놀이(2문제)는 '우리 사진 찾기'로 (내 사진 · 내 목소리가 매일 섞여 나옴)
  if (familyGame.ready()) games[games.length - 1] = familyGame;
  return games.flatMap((game, g) => {
    const per = DAILY_COUNTS[g];
    const total = game.total ?? TOTAL;
    // 문제 번호를 놀이 전체 범위에 고르게 퍼뜨려서 쉬운 문제 → 조금 어려운 문제 순서로
    return range(0, per - 1).map((j) => ({ game, index: Math.floor((j * total) / per) }));
  });
}

// 최근 7일 중 오늘의 학습을 끝낸 날 수 (연속 기록처럼 하루 쉬었다고 0으로 돌아가지 않음)
function dailyWeekDays() {
  return range(0, 6).filter((n) => store.get(dailyKey(dateKey(daysAgo(n))), null)).length;
}

// 내일 오늘의 학습에 나올 놀이 (날짜로 정해져 있어 미리 알 수 있음)
function tomorrowLine() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const games = [...new Set(dailyPlan(dateKey(d)).map((r) => r.game))];
  return el('p', { class: 'tomorrow-line' }, `🌙 내일은 ${games[0].icon} ${games[0].title} 놀이부터 ${games.length}가지가 와요`);
}

function dailyCard() {
  const today = new Date();
  const date = dateKey(today);
  const games = [...new Set(dailyPlan(date).map((r) => r.game))];
  const done = store.get(dailyKey(date), null);
  const week = dailyWeekDays();
  const info = done ? (settings.showScore ? `✅ 오늘 완료 · ${done.score}점` : `✅ 오늘 ${done.total ?? DAILY_TOTAL}문제 해냈어요`) : `${DAILY_TOTAL}문제`;

  return el('section', { class: `daily-card${done ? ' finished' : ''}` },
    el('div', { class: 'daily-top' },
      el('span', { class: 'daily-tag' }, '오늘의 학습'),
      el('span', { class: 'daily-date' }, `${today.getMonth() + 1}월 ${today.getDate()}일 (${WEEKDAYS[today.getDay()]})`)),
    el('div', { class: 'daily-row' },
      el('div', { class: 'daily-icons' },
        games.map((g) => el('span', { class: 'daily-icon', style: `--c:${g.color}`, title: g.title, 'aria-label': g.title }, g.icon))),
      el('span', { class: 'daily-info' }, info, week > 1 ? el('small', {}, `🌱 이번 주 ${week}일 함께했어요`) : null)),
    done ? null : rewardLine(),
    done ? tomorrowLine() : null,
    el('button', { class: 'daily-go', onclick: playDaily }, done ? '다시 하기' : '▶ 시작하기'),
  );
}

/* ---------- 오늘의 보너스 게임: 쑥쑥이 점프 달리기 ---------- */
// 오늘의 학습을 끝낸 날에만 열림. 화면을 누르면 점프해서 별을 모음
// 지는 것이 없음: 돌에 부딪혀도 '앗!' 하고 계속 달림. 한 판 40초, 하루 3판까지 (끝없이 붙잡지 않게)
const JUMP_KEY = 'jumpRun';
const JUMP_PER_DAY = 3;
const JUMP_SECONDS = 40;
// 모은 별(모든 판 합계)로 열리는 모자. 첫 모자는 금방, 그다음은 천천히
const JUMP_HATS = [[40, '🧢', '야구 모자'], [150, '👑', '왕관'], [300, '🎀', '리본'], [500, '🎩', '신사 모자'], [800, '🌸', '꽃 머리띠'], [1200, '🐰', '토끼 귀']];

function jumpData() {
  const d = store.get(JUMP_KEY, {});
  const today = dateKey(new Date());
  return { best: d.best ?? 0, total: d.total ?? 0, hat: d.hat ?? null, plays: d.date === today ? d.plays ?? 0 : 0, date: today };
}
const jumpOpen = () => Boolean(store.get(dailyKey(dateKey(new Date())), null));
const jumpHatsOwned = (total) => JUMP_HATS.filter(([need]) => total >= need);
const jumpNextHat = (total) => JUMP_HATS.find(([need]) => total < need);
// 고른 모자가 없으면 가장 최근에 받은 모자
function jumpHat(d = jumpData()) {
  const owned = jumpHatsOwned(d.total);
  if (d.hat === 'none') return null;
  return owned.find(([, h]) => h === d.hat)?.[1] ?? owned.at(-1)?.[1] ?? null;
}

// 보너스 칸: 오늘의 학습을 마치면 점프 달리기(별 모으기) · 쑥쑥 정원(별로 씨앗 심고 물 주기) 두 줄
function bonusCard() {
  const open = jumpOpen();
  if (!open) {
    return el('section', { class: 'bonus-card' },
      el('span', { class: 'bonus-icon' }, '🔒'),
      el('div', { class: 'bonus-text' },
        el('b', {}, '🎁 보너스 게임'),
        el('span', {}, '오늘의 학습을 마치면 점프 달리기 · 쑥쑥 정원이 열려요')));
  }
  const d = jumpData();
  const left = JUMP_PER_DAY - d.plays;
  const g = gardenData();
  const watered = gardenWateredToday(g);
  const growing = gardenGrowing(g);
  const empty = g.pots.some((p) => !p);
  const gardenSub = !watered && growing ? '💧 오늘 물 주기가 남았어요'
    : watered ? (growing ? '물 줬어요 ✓ 내일 또 와요' : '꽃이 폈어요! 새 씨앗을 심어요')
    : empty ? `씨앗을 심어요 · ⭐ ${gardenWallet(g)}` : '정원을 둘러봐요';
  const row = (icon, title, sub, btn, onclick, done = false) =>
    el('div', { class: `bonus-row${done ? ' rest' : ''}` },
      el('span', { class: 'bonus-icon' }, icon),
      el('div', { class: 'bonus-text' }, el('b', {}, title), el('span', {}, sub)),
      el('button', { class: 'bonus-go', onclick }, btn));
  return el('section', { class: 'bonus-card open' },
    el('div', { class: 'bonus-head' }, '🎁 오늘의 보너스'),
    row(jumpHat(d) ?? '🏃', '점프 달리기',
      left > 0 ? `${left}판 남았어요${d.best ? ` · 최고 ⭐${d.best}` : ''}` : '오늘은 다 했어요 🌙',
      left > 0 ? '▶ 하기' : '기록', () => playJump('home'), left <= 0),
    row('🌻', '쑥쑥 정원', gardenSub, !watered && growing ? '💧 가기' : '▶ 가기', () => showGarden('home'), watered && growing));
}

function playJump(via = 'home') {
  if (!jumpOpen()) { toast('오늘의 학습을 마치면 열려요 🔒'); return; }
  const d0 = jumpData();
  if (d0.plays >= JUMP_PER_DAY) { jumpDone(d0); return; }
  const runNo = d0.plays; // 0, 1, 2 — 판마다 조금씩 빨라짐
  store.set(JUMP_KEY, { ...store.get(JUMP_KEY, {}), date: d0.date, plays: d0.plays + 1 });
  sendLog({ t: 'start', game: 'jump', level: runNo, page: via });

  const cv = el('canvas', { class: 'jump-canvas', 'aria-label': '쑥쑥이 점프 달리기. 화면을 누르면 점프해요' });
  const starText = el('span', { class: 'jump-stars' }, '⭐ 0');
  const barFill = el('div', { class: 'bar-fill' });
  const help = el('div', { class: 'jump-help' }, '👆 화면을 누르면 점프!');
  const wrap = el('div', { class: 'jump-wrap' }, cv, help);
  const myScreen = mount(el('div', { class: 'screen game jump-screen' },
    el('header', { class: 'topbar' },
      holdButton(el('button', { class: 'icon-btn', 'aria-label': '그만하기' }, '✕'), () => stop(true)),
      el('div', { class: 'bar' }, barFill),
      starText),
    wrap));
  const alive = () => screenId === myScreen;
  speak('화면을 누르면 쑥쑥이가 점프해요!');

  // 쑥쑥이 그림 (꾸민 모습 그대로)
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(mascotSvg('smile', currentLook()).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" '));
  const imgHappy = new Image();
  imgHappy.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(mascotSvg('happy', currentLook()).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" '));
  const hat = jumpHat(d0);

  const g = cv.getContext('2d');
  let W = 0, H = 0, ground = 0, size = 0;
  function fit() {
    const r = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = W * dpr; cv.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    size = Math.max(56, Math.min(96, H * 0.2));
    ground = H - Math.max(48, H * 0.16);
  }
  fit();
  window.addEventListener('resize', fit);

  const slow = reduceMotion() ? 0.8 : 1;
  const P = { y: 0, vy: 0, onGround: true, bump: 0, happy: 0 };
  const things = []; // { kind: 'rock' | 'star', x, y, w, h, got }
  const pops = []; // 별을 먹을 때 떠오르는 +1
  let t = 0, stars = 0, hits = 0, nextRock = 3, nextStar = 1.2, bg = 0, last = 0, raf = 0, over = false;
  const speed = () => W * (0.38 + 0.05 * runNo + 0.004 * t) * slow * (P.bump > 0 ? 0.55 : 1);
  const gravity = () => H * 3.2;
  const jumpV = () => -Math.sqrt(2 * gravity() * size * 1.9);

  function jump() {
    if (over) return;
    help.classList.add('hide');
    if (!P.onGround) return;
    P.vy = jumpV(); P.onGround = false;
    tone([523, 784], 0.06);
  }
  wrap.addEventListener('pointerdown', (e) => { e.preventDefault(); jump(); });
  const onKey = (e) => { if ((e.key === ' ' || e.key === 'ArrowUp') && alive()) { e.preventDefault(); jump(); } };
  document.addEventListener('keydown', onKey);

  function spawn(dt) {
    nextRock -= dt; nextStar -= dt;
    // 돌 사이 간격은 넉넉하게 (점프하고 내려올 시간 + 여유)
    if (nextRock <= 0 && t < JUMP_SECONDS - 1.5) {
      const h = size * (0.42 + Math.random() * 0.18);
      things.push({ kind: 'rock', x: W + 20, y: ground - h, w: h * 1.25, h });
      // 바로 옆 낮은 별은 돌 위로 올려서 겹쳐 보이지 않게
      for (const o of things) if (o.kind === 'star' && o.low && o.x > W - size * 1.6) { o.y = ground - size * 1.9; o.low = false; }
      nextRock = 1.7 + Math.random() * 1.4 - runNo * 0.15;
    }
    if (nextStar <= 0 && t < JUMP_SECONDS - 0.5) {
      // 땅 가까이 별 · 점프해야 닿는 별 · 돌 위 별을 섞음
      const nearRock = things.some((o) => o.kind === 'rock' && o.x > W - size * 2.5);
      const high = nearRock || Math.random() < 0.55;
      const n = Math.random() < 0.35 ? 3 : 1;
      for (let k = 0; k < n; k++) {
        things.push({ kind: 'star', low: !high, x: W + 20 + k * size * 0.7, y: ground - (high ? size * 1.9 : size * 0.55), w: size * 0.5, h: size * 0.5 });
      }
      nextStar = 0.7 + Math.random() * 0.8;
    }
  }

  function drawStar(cx, cy, r) {
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const rr = k % 2 ? r * 0.45 : r;
      g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    g.closePath();
    g.fillStyle = '#ffd25c'; g.fill();
    g.lineWidth = 2; g.strokeStyle = '#e9a92c'; g.stroke();
  }
  function drawRock(o) {
    g.fillStyle = '#9a8f84';
    g.beginPath();
    g.ellipse(o.x + o.w / 2, o.y + o.h * 0.6, o.w / 2, o.h * 0.62, 0, Math.PI, 0);
    g.lineTo(o.x + o.w, ground); g.lineTo(o.x, ground); g.closePath(); g.fill();
    g.fillStyle = '#b8aea3';
    g.beginPath(); g.ellipse(o.x + o.w * 0.38, o.y + o.h * 0.35, o.w * 0.14, o.h * 0.1, -0.4, 0, Math.PI * 2); g.fill();
    if (o.hit) { g.globalAlpha = 0.5; g.fillStyle = '#fff'; g.fill(); g.globalAlpha = 1; }
  }
  function drawScene() {
    // 하늘 · 구름 · 언덕 · 땅
    g.fillStyle = '#dff1fb'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff';
    for (let k = 0; k < 3; k++) {
      const cx = ((k * W * 0.45 - bg * 0.15) % (W * 1.35) + W * 1.35) % (W * 1.35) - W * 0.2;
      const cy = H * (0.14 + k * 0.08);
      g.beginPath(); g.ellipse(cx, cy, size * 0.7, size * 0.28, 0, 0, Math.PI * 2); g.ellipse(cx + size * 0.4, cy - size * 0.12, size * 0.4, size * 0.26, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#c6e7b5';
    for (let k = 0; k < 4; k++) {
      const cx = ((k * W * 0.4 - bg * 0.35) % (W * 1.6) + W * 1.6) % (W * 1.6) - W * 0.3;
      g.beginPath(); g.ellipse(cx, ground, W * 0.22, H * 0.16, 0, Math.PI, 0); g.fill();
    }
    g.fillStyle = '#8fcf7e'; g.fillRect(0, ground, W, H - ground);
    g.fillStyle = '#7cbf6b';
    for (let x = -((bg) % 40); x < W; x += 40) g.fillRect(x, ground, 20, 6);
    g.fillStyle = '#c9a77c'; g.fillRect(0, ground + 14, W, H - ground - 14);
  }

  function frame(now) {
    if (!alive()) { cleanup(); return; }
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
    last = now;
    // 첫 점프 전에는 시간이 천천히 흐름
    t += help.classList.contains('hide') ? dt : dt * 0.25;
    const v = speed();
    bg += v * dt;
    if (help.classList.contains('hide') || t > 1) spawn(dt);
    // 쑥쑥이
    P.vy += gravity() * dt; P.y += P.vy * dt;
    if (P.y >= 0) { P.y = 0; P.vy = 0; P.onGround = true; }
    P.bump = Math.max(0, P.bump - dt); P.happy = Math.max(0, P.happy - dt);
    const px = W * 0.18, py = ground - size + P.y;
    const box = { x: px + size * 0.2, y: py + size * 0.38, w: size * 0.6, h: size * 0.58 };
    for (const o of things) {
      o.x -= v * dt;
      if (o.got || o.hit) continue;
      const hitBox = o.kind === 'rock' ? { x: o.x + o.w * 0.15, y: o.y + o.h * 0.2, w: o.w * 0.7, h: o.h * 0.8 } : o;
      const touch = box.x < hitBox.x + hitBox.w && box.x + box.w > hitBox.x && box.y < hitBox.y + hitBox.h && box.y + box.h > hitBox.y;
      if (!touch) continue;
      if (o.kind === 'star') {
        o.got = true; stars++; P.happy = 0.4;
        pops.push({ x: o.x, y: o.y, life: 0.7 });
        tone([988, 1319], 0.05);
        starText.textContent = `⭐ ${stars}`;
      } else {
        o.hit = true; hits++; P.bump = 0.6;
        if (settings.missSound) tone([330, 262], 0.08);
      }
    }
    while (things.length && things[0].x < -size * 2) things.shift();

    drawScene();
    for (const o of things) {
      if (o.got) continue;
      if (o.kind === 'star') drawStar(o.x + o.w / 2, o.y + o.h / 2 + Math.sin(t * 5 + o.x * 0.02) * 3, o.w / 2);
      else drawRock(o);
    }
    // 그림자 · 쑥쑥이 · 모자
    g.fillStyle = 'rgba(60,50,30,.18)';
    g.beginPath(); g.ellipse(px + size / 2, ground + 4, size * 0.32 * (1 + P.y / (size * 4)), 6, 0, 0, Math.PI * 2); g.fill();
    g.save();
    const squash = P.onGround ? 1 + Math.sin(t * 16) * 0.03 : 1;
    g.translate(px + size / 2, py + size);
    if (P.bump > 0) g.rotate(Math.sin(P.bump * 30) * 0.12);
    g.scale(1 / squash, squash);
    const pic = P.happy > 0 || !P.onGround ? imgHappy : img;
    if (pic.complete) g.drawImage(pic, -size / 2, -size, size, size);
    if (hat) { g.fillStyle = '#000'; g.font = `${size * 0.42}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(hat, 0, -size * 0.74); g.textBaseline = 'alphabetic'; }
    g.restore();
    if (P.bump > 0) {
      g.font = `bold ${size * 0.3}px Jua, sans-serif`; g.textAlign = 'center'; g.fillStyle = '#e0795a';
      g.fillText('앗!', px + size * 0.5, py - size * 0.15);
    }
    for (const p of pops) {
      p.life -= dt; p.y -= 50 * dt;
      g.globalAlpha = Math.max(0, p.life / 0.7);
      g.font = `bold ${size * 0.28}px Jua, sans-serif`; g.fillStyle = '#e9a92c'; g.textAlign = 'center';
      g.fillText('+1', p.x, p.y);
      g.globalAlpha = 1;
    }
    while (pops.length && pops[0].life <= 0) pops.shift();

    barFill.style.width = `${Math.min(100, (t / JUMP_SECONDS) * 100)}%`;
    if (t >= JUMP_SECONDS) { stop(false); return; }
    raf = requestAnimationFrame(frame);
  }
  // 다른 앱으로 가면 멈췄다가 돌아오면 이어서
  const onVis = () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (!over && alive() && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  };
  document.addEventListener('visibilitychange', onVis);
  function cleanup() {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', fit);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVis);
  }
  function stop(quit) {
    if (over) return;
    over = true;
    cleanup();
    const d = jumpData();
    const best = Math.max(d.best, stars);
    const total = d.total + stars;
    const newHat = JUMP_HATS.find(([need]) => d.total < need && total >= need);
    store.set(JUMP_KEY, { ...store.get(JUMP_KEY, {}), best, total, ...(newHat ? { hat: newHat[1] } : {}) });
    sendLog({ t: quit ? 'quit' : 'play', game: 'jump', level: runNo, score: stars });
    if (quit && t < 3) { showHome(); return; } // 바로 나가면 결과 없이
    jumpResult({ stars, prevBest: d.best, newBest: stars > d.best && stars > 0, newHat });
  }
  raf = requestAnimationFrame(frame);
}

function jumpResult({ stars, prevBest, newBest, newHat }) {
  const d = jumpData();
  const left = JUMP_PER_DAY - d.plays;
  const next = jumpNextHat(d.total);
  tone([523, 659, 784, 1047], 0.1);
  speak(`별 ${stars}개 모았어요!${newBest ? ' 최고 기록이에요!' : ''}${newHat ? ` 새 모자 ${newHat[2]}를 받았어요!` : ''}`);
  mount(el('div', { class: 'screen result jump-result' },
    el('section', { class: 'result-hero' },
      el('div', { class: 'result-level' }, '🎁 보너스 게임 · 쑥쑥이 점프 달리기'),
      el('div', { class: 'result-mascot' }, lookMascot('happy'), jumpHat(d) ? el('span', { class: 'jump-hat' }, jumpHat(d)) : null),
      el('div', { class: 'result-title' }, `⭐ 별 ${stars}개 모았어요!`),
      newBest ? el('div', { class: 'result-sticker pop' }, prevBest ? `🏆 최고 기록! (전에는 ${prevBest}개)` : '🏆 첫 기록이에요!') : el('div', { class: 'jump-best' }, `최고 기록 ⭐${d.best}`),
      newHat ? el('div', { class: 'result-mastery pop' }, el('b', {}, `${newHat[1]} 새 모자를 받았어요!`), el('span', {}, `별을 모두 ${d.total}개 모았어요. 다음 판부터 쓰고 달려요.`))
        : next ? el('div', { class: 'jump-next' }, `${next[1]} ${next[2]}까지 별 ${next[0] - d.total}개 남았어요`) : null,
      jumpHatPicker(d),
      el('div', { class: 'result-actions stack' },
        left > 0 ? el('button', { class: 'btn-main', onclick: () => playJump('again') }, `한 판 더 (${left}판 남음)`)
          : el('div', { class: 'jump-rest' }, '🌙 오늘은 여기까지! 내일 학습을 마치면 또 할 수 있어요.'),
        el('button', { class: 'btn-main alt', onclick: () => showGarden('jump') }, `🌻 정원에 가기 (⭐${gardenWallet()})`),
        el('button', { class: 'btn-main alt', onclick: () => showHome() }, '처음으로')))));
}

// 받은 모자 중 골라 쓰기 (모자가 2개 이상일 때만)
function jumpHatPicker(d) {
  const owned = jumpHatsOwned(d.total);
  if (owned.length < 2) return null;
  const cur = jumpHat(d);
  return el('div', { class: 'jump-hats', role: 'group', 'aria-label': '모자 고르기' },
    [[0, 'none', '모자 없이'], ...owned].map(([, h, name]) => el('button', {
      class: `jump-hat-btn${(h === 'none' ? !cur : cur === h) ? ' on' : ''}`, 'aria-label': name,
      onclick: () => { store.set(JUMP_KEY, { ...store.get(JUMP_KEY, {}), hat: h }); jumpResultRefresh(); },
    }, h === 'none' ? '🚫' : h)));
}
function jumpResultRefresh() {
  const box = document.querySelector('.jump-hats');
  if (box) box.replaceWith(jumpHatPicker(jumpData()) ?? el('span'));
  const m = document.querySelector('.jump-result .jump-hat');
  const h = jumpHat();
  if (m) m.textContent = h ?? ''; else if (h) document.querySelector('.jump-result .result-mascot')?.append(el('span', { class: 'jump-hat' }, h));
}

function jumpDone(d) {
  mount(el('div', { class: 'screen result jump-result' },
    el('section', { class: 'result-hero' },
      el('div', { class: 'result-level' }, '🎁 보너스 게임 · 쑥쑥이 점프 달리기'),
      el('div', { class: 'result-mascot' }, lookMascot('smile')),
      el('div', { class: 'result-title' }, '🌙 오늘은 다 했어요!'),
      el('div', { class: 'jump-best' }, `최고 기록 ⭐${d.best} · 모은 별 ${d.total}개`),
      el('div', { class: 'jump-rest' }, '내일 오늘의 학습을 마치면 또 할 수 있어요.'),
      el('div', { class: 'result-actions stack' },
        el('button', { class: 'btn-main', onclick: () => showGarden('jump') }, `🌻 정원에 가기 (⭐${gardenWallet()})`),
        el('button', { class: 'btn-main alt', onclick: () => showHome() }, '처음으로')))));
}

/* ---------- 오늘의 보너스: 쑥쑥 정원 ---------- */
// 점프 달리기에서 모은 별로 씨앗을 사서 화분에 심고, 하루 한 번 물을 주면 한 단계씩 자람 (씨앗 → 새싹 → 봉오리 → 꽃)
// 시들지 않음: 며칠 빠져도 그대로 기다림. 화분 6개가 모두 꽃이 피면 정원 완성 → 앨범에 남기고 새 정원
// 별 사용은 spent로만 셈 (점프 달리기의 모은 별 합계 · 모자 기준은 그대로)
const GARDEN_KEY = 'garden';
const GARDEN_POTS = 6;
const GARDEN_SEEDS = [
  ['daisy', '🌼', '데이지', 0], ['sunflower', '🌻', '해바라기', 15], ['tulip', '🌷', '튤립', 20],
  ['carrot', '🥕', '당근', 20], ['strawberry', '🍓', '딸기', 25], ['rose', '🌹', '장미', 30],
  ['tomato', '🍅', '토마토', 30], ['cactus', '🌵', '선인장', 35], ['blossom', '🌸', '벚꽃나무', 45], ['apple', '🍎', '사과나무', 60],
];
const GARDEN_STAGE_NAMES = ['씨앗', '새싹', '봉오리', '꽃'];
const GARDEN_VISITORS = ['🦋', '🐝', '🐞', '🐦'];

function gardenData() {
  const d = store.get(GARDEN_KEY, {});
  const pots = Array.from({ length: GARDEN_POTS }, (_, k) => d.pots?.[k] ?? null);
  return { pots, spent: d.spent ?? 0, watered: d.watered ?? null, album: d.album ?? [] };
}
const gardenSave = (d) => store.set(GARDEN_KEY, d);
const gardenWallet = (d = gardenData()) => Math.max(0, jumpData().total - d.spent);
const gardenSeed = (id) => GARDEN_SEEDS.find(([s]) => s === id);
const gardenWateredToday = (d = gardenData()) => d.watered === dateKey(new Date());
const gardenGrowing = (d) => d.pots.some((p) => p && p.stage < 3);

function gardenPlant(p) {
  if (!p) return null;
  const [, icon] = gardenSeed(p.seed) ?? GARDEN_SEEDS[0];
  return p.stage >= 3 ? icon : ['🟤', '🌱', '🌿'][p.stage];
}

function showGarden(via = 'home') {
  if (!jumpOpen()) { toast('오늘의 학습을 마치면 열려요 🔒'); return; }
  sendLog({ t: 'start', game: 'garden', page: via });
  let d = gardenData();
  let picking = null; // 씨앗을 고르는 화분 번호
  const myScreen = mount(el('div', { class: 'screen garden-screen' }));
  const root = $app.firstChild;

  const draw = (flash = null) => {
    if (screenId !== myScreen) return;
    d = gardenData();
    const wallet = gardenWallet(d);
    const full = d.pots.every((p) => p && p.stage >= 3);
    const watered = gardenWateredToday(d);
    const growing = gardenGrowing(d);
    root.replaceChildren(...[
      el('header', { class: 'topbar' },
        el('button', { class: 'icon-btn', 'aria-label': '돌아가기', onclick: () => showHome() }, '←'),
        el('h1', { class: 'garden-title' }, '🌻 쑥쑥 정원'),
        el('span', { class: 'garden-wallet', 'aria-label': `별 ${wallet}개` }, `⭐ ${wallet}`)),
      el('section', { class: `garden-bed${flash === 'water' ? ' watering' : ''}` },
        d.pots.map((p, k) => {
          const bloom = p && p.stage >= 3;
          return el('button', {
            class: `pot${p ? '' : ' empty'}${bloom ? ' bloom' : ''}${flash === k ? ' pop' : ''}`,
            'aria-label': p ? `${gardenSeed(p.seed)?.[2] ?? ''} ${GARDEN_STAGE_NAMES[p.stage]}` : '빈 화분, 씨앗 심기',
            onclick: () => {
              if (!p) { picking = k; draw(); return; }
              speak(`${gardenSeed(p.seed)?.[2] ?? ''}, ${GARDEN_STAGE_NAMES[p.stage]}${p.stage < 3 ? '이에요. 물을 주면 자라요.' : '이 폈어요!'}`);
            },
          },
          bloom ? el('span', { class: 'pot-visitor' }, GARDEN_VISITORS[k % GARDEN_VISITORS.length]) : null,
          el('span', { class: `pot-plant stage-${p?.stage ?? 'none'}` }, p ? gardenPlant(p) : '＋'),
          el('span', { class: 'pot-base' }),
          el('span', { class: 'pot-label' }, p ? (bloom ? gardenSeed(p.seed)?.[2] : `${GARDEN_STAGE_NAMES[p.stage]} · ${3 - p.stage}번 더`) : '심기'));
        })),
      full
        ? el('div', { class: 'garden-done pop' },
          el('b', {}, '🎉 정원이 완성됐어요!'),
          el('span', {}, '꽃 6송이가 모두 폈어요. 앨범에 남기고 새 정원을 꾸며요.'),
          el('button', { class: 'btn-main', onclick: () => {
            gardenSave({ ...store.get(GARDEN_KEY, {}), album: [...d.album, d.pots.map((p) => p.seed)], pots: [] });
            tone([523, 659, 784, 1047], 0.1); speak('새 정원을 시작해요!'); draw();
          } }, '📸 앨범에 남기고 새 정원'))
        : el('div', { class: 'garden-water' },
          lookMascot(watered ? 'happy' : 'smile'),
          watered
            ? el('div', { class: 'garden-msg' }, el('b', {}, '오늘은 물을 줬어요 ✓'), el('span', {}, growing ? '내일 또 물 주러 와요 🌙' : '빈 화분에 씨앗을 심어 보세요'))
            : el('button', { class: 'btn-main water-btn', disabled: !growing, onclick: water },
              growing ? '💧 물 주기' : '먼저 씨앗을 심어요')),
      d.album.length ? el('section', { class: 'garden-album' },
        el('h2', {}, `📸 정원 앨범 · ${d.album.length}개`),
        el('div', { class: 'album-row' }, d.album.map((g) => el('span', { class: 'album-item' }, g.map((s) => gardenSeed(s)?.[1] ?? '🌼').join(''))))) : null,
      picking != null ? seedSheet(wallet) : null].filter(Boolean));
  };

  function seedSheet(wallet) {
    const close = () => { picking = null; draw(); };
    return el('div', { class: 'seed-sheet', onclick: (e) => { if (e.target.classList.contains('seed-sheet')) close(); } },
      el('div', { class: 'seed-panel', role: 'dialog', 'aria-label': '씨앗 고르기' },
        el('div', { class: 'seed-head' }, el('b', {}, '어떤 씨앗을 심을까요?'), el('span', {}, `⭐ ${wallet}`),
          el('button', { class: 'icon-btn', 'aria-label': '닫기', onclick: close }, '✕')),
        el('div', { class: 'seed-grid' }, GARDEN_SEEDS.map(([id, icon, name, cost]) => {
          const ok = wallet >= cost;
          return el('button', {
            class: `seed${ok ? '' : ' locked'}`, disabled: !ok,
            onclick: () => {
              const pots = gardenData().pots;
              pots[picking] = { seed: id, stage: 0 };
              gardenSave({ ...store.get(GARDEN_KEY, {}), pots, spent: d.spent + cost });
              tone([660, 880], 0.07); speak(`${name} 씨앗을 심었어요!`);
              const k = picking; picking = null; draw(k);
            },
          }, el('span', { class: 'seed-icon' }, icon), el('b', {}, name),
          el('small', {}, cost === 0 ? '무료' : ok ? `⭐ ${cost}` : `⭐ ${cost - wallet}개 더`));
        })),
        el('p', { class: 'seed-note' }, '별은 🏃 점프 달리기에서 모아요.')));
  }

  function water() {
    const cur = gardenData();
    if (gardenWateredToday(cur) || !gardenGrowing(cur)) return;
    let bloomed = 0;
    const pots = cur.pots.map((p) => {
      if (!p || p.stage >= 3) return p;
      if (p.stage === 2) bloomed++;
      return { ...p, stage: p.stage + 1 };
    });
    gardenSave({ ...store.get(GARDEN_KEY, {}), pots, watered: dateKey(new Date()) });
    sendLog({ t: 'play', game: 'garden', score: pots.filter((p) => p?.stage >= 3).length });
    tone([784, 988, 1175], 0.08);
    speak(bloomed ? `와, 꽃이 ${bloomed}송이 폈어요!` : '쑥쑥 자라라! 내일 또 물 줘요.');
    draw('water');
  }

  draw();
}

/* ---------- 칭찬 스티커판 ---------- */
// 오늘의 학습을 처음 끝낸 날마다 스티커 1개(씨앗 키우기로 정원을 완성한 날도 1개). 10개를 모을 때마다 쑥쑥이가 한 단계 자람
const STICKERS = ['⭐', '🍓', '🐥', '🌈', '🎈', '🦋', '🍀', '🐳', '🌻', '🚗'];
const GROW_STAGES = [['🌱', '새싹'], ['🌿', '잎이 난 새싹'], ['🌷', '꽃'], ['🌳', '나무'], ['🍎', '열매 나무']];
const STICKERS_PER_STAGE = 10;

function stickerCount() {
  let n = 0;
  try {
    for (let k = 0; k < localStorage.length; k++) if (localStorage.key(k).startsWith('daily:')) n++;
  } catch {}
  return n + store.get(SEED_STICKERS_KEY, []).length; // 씨앗 키우기 정원 완성 (하루 1개)
}

function stickerCard(compact = false) {
  const n = stickerCount();
  const stage = Math.min(Math.floor(n / STICKERS_PER_STAGE), GROW_STAGES.length - 1);
  const grownUp = n >= GROW_STAGES.length * STICKERS_PER_STAGE;
  const onBoard = grownUp ? STICKERS_PER_STAGE : n % STICKERS_PER_STAGE;
  const [icon, name] = GROW_STAGES[stage];
  const note = grownUp ? '쑥쑥이가 다 자랐어요! 🎉'
    : stage > 0 && onBoard === 0 ? '쑥쑥이가 한 뼘 자랐어요! 🎉'
    : `${STICKERS_PER_STAGE - onBoard}개 더 모으면 쑥쑥이가 자라요`;
  return el('section', { class: `sticker-card${compact ? ' compact' : ''}` },
    el('div', { class: 'sticker-head' },
      el('span', { class: 'sticker-grow', title: name }, icon),
      el('div', { class: 'sticker-text' },
        el('b', {}, '칭찬 스티커'),
        el('span', {}, note))),
    el('div', { class: 'sticker-board' }, range(0, STICKERS_PER_STAGE - 1).map((k) =>
      el('span', { class: `sticker${k < onBoard ? ' on' : ''}` },
        k < onBoard ? STICKERS[(n - onBoard + k) % STICKERS.length] : ''))));
}

function playDaily() {
  const date = dateKey(new Date());
  const level = settings.level;
  playSession({
    title: '오늘의 학습',
    level,
    rounds: dailyPlan(date),
    seed: `${date}:${level}`,
    showGameName: true,
    schedule: true,
    restart: playDaily,
    save(state) {
      const prev = store.get(dailyKey(date), null);
      if (!prev) state.newSticker = true; // 오늘 처음 끝냄 → 칭찬 스티커
      if (!prev || state.score >= prev.score) {
        store.set(dailyKey(date), { score: state.score, correct: state.correct, total: state.records.length, level });
      }
    },
  });
}

/* ---------- 목적별 코스 (놀이 탭 맨 위) ---------- */
// 처음 온 보호자가 '무엇부터 할지' 고르기 쉽게 목적별로 4가지 놀이 × 3문제(12문제, 10분 안팎)를 묶음
const COURSES = [
  { id: 'talk', icon: '🗣️', name: '말 트이기', desc: '듣고 알아듣기 · 대답하기', color: '#fde2ec', games: ['listen', 'yesno', 'sound', 'fill'] },
  { id: 'hand', icon: '✋', name: '손 · 눈 협응', desc: '보고 정확히 누르고 긋기', color: '#e1efe0', games: ['balloon', 'lines', 'catch', 'trace'] },
  { id: 'life', icon: '🏠', name: '안전 · 생활 습관', desc: '위험한 것 · 생활 순서 · 인사', color: '#fde8cc', games: ['safety', 'routine', 'need', 'social'] },
  { id: 'think', icon: '🧠', name: '생각 키우기', desc: '다른 것 찾기 · 규칙 · 기억', color: '#e6e0f7', games: ['odd', 'pattern', 'memory', 'order'] },
];
const COURSE_PER = 3;
const courseKey = (id) => `course:${id}:${dateKey(new Date())}`;
const courseGames = (c) => c.games.map((id) => GAMES.find((g) => g.id === id)).filter(Boolean);

function playCourse(c) {
  const level = settings.level;
  const rounds = courseGames(c).flatMap((game) => {
    const total = game.total ?? TOTAL;
    return range(0, COURSE_PER - 1).map((j) => ({ game, index: Math.floor((j * total) / COURSE_PER) }));
  });
  playSession({
    title: `${c.icon} ${c.name} 코스`,
    level,
    rounds,
    seed: `course:${c.id}:${dateKey(new Date())}:${level}`,
    showGameName: true,
    schedule: true,
    course: c.id,
    logId: `course-${c.id}`,
    via: 'course',
    restart: () => playCourse(c),
    save(state) { store.set(courseKey(c.id), { score: state.score }); },
  });
}

function courseSection() {
  return el('section', { class: 'course-section' },
    el('div', { class: 'pick-head' }, el('h2', {}, '🎯 목적별 코스')),
    el('p', { class: 'rec-sub' }, `무엇부터 할지 고민되면 · 놀이 4가지를 ${COURSE_PER}문제씩, 10분 안팎`),
    el('div', { class: 'course-grid' }, COURSES.map((c) => {
      const done = store.get(courseKey(c.id), null);
      return el('button', { class: `course-card${done ? ' done' : ''}`, style: `--c:${c.color}`, onclick: () => playCourse(c) },
        el('span', { class: 'course-icon' }, c.icon),
        el('b', {}, c.name),
        el('span', { class: 'course-desc' }, c.desc),
        el('span', { class: 'course-games', 'aria-hidden': 'true' }, courseGames(c).map((g) => g.icon).join(' ')),
        done ? el('span', { class: 'course-done' }, '✅ 오늘 함') : null);
    })));
}

/* ---------- 화면: 홈 ---------- */
// 놀이를 영역별로 묶음 (보호자가 이해하기 쉬운 말로)
const CATEGORIES = [
  { id: 'see', icon: '👀', name: '보고 따라하기', desc: '눈으로 보고 손으로 똑같이 해요', games: [copyGame, shadowGame, oddGame, diffGame, imitateGame, realGame, hiddenGame] },
  { id: 'hand', icon: '✋', name: '손 놀이', desc: '손가락으로 긋고, 끌고, 옮겨요', games: [linesGame, traceGame, sortGame, puzzleGame] },
  { id: 'fun', icon: '🎮', name: '게임 놀이', desc: '톡톡 눌러 신나게 놀아요', games: [balloonGame, moleGame, rhythmGame, fishGame, towerGame, catchGame, dotsGame, eggGame, seedGame] },
  { id: 'focus', icon: '🧠', name: '기억·집중', desc: '잘 보고 기억해요', games: [memoryGame, flipGame, missingGame] },
  { id: 'think', icon: '🔍', name: '생각·규칙', desc: '규칙과 순서, 위치를 찾아요', games: [patternGame, orderGame, spaceGame, sizeGame, colorGame, oppositeGame, needGame, halfGame, groupGame, weatherGame] },
  { id: 'number', icon: '🔢', name: '수', desc: '하나, 둘, 셋 세어 봐요', games: [countGame, numberGame, shareGame] },
  { id: 'talk', icon: '🗣️', name: '말·소통', desc: '말을 듣고 뜻을 알아요', games: [familyGame, gazeGame, listenGame, yesnoGame, twoGame, whGame, fillGame, sayGame, soundGame, verbGame, matchGame, bodyGame, useGame, stepsGame, letterGame] },
  { id: 'life', icon: '💛', name: '마음·생활', desc: '기분과 생활 습관을 익혀요', games: [feelGame, whyGame, calmGame, socialGame, safetyGame, routineGame, turnGame, waitGame] },
];

// 기록 한 장에 쓰는 발달 영역 이름 (선생님이 개별화 목표와 맞춰 보기 쉽게)
const DOMAINS = {
  see: '시지각 · 모방', hand: '소근육 · 눈-손 협응', fun: '주의 · 반응 조절', focus: '기억 · 주의집중',
  think: '인지 · 개념', number: '수 개념', talk: '수용 언어 · 의사소통', life: '사회 · 정서 · 생활 습관',
};
const domainOf = (game) => DOMAINS[CATEGORIES.find((c) => c.games.includes(game))?.id] ?? '';

const HOME_TABS = [
  { id: 'today', icon: '🏠', name: '오늘' },
  { id: 'games', icon: '🧩', name: '놀이' },
  { id: 'talk', icon: '🗣️', name: '말하기' },
  { id: 'records', icon: '📊', name: '기록' },
  { id: 'settings', icon: '⚙️', name: '설정' },
];

// onPick: 난이도를 바꾼 뒤 다시 그릴 화면 (기본은 홈)
function levelPicker(size = '', onPick = () => showHome()) {
  return el('div', { class: `level-seg ${size}`, role: 'radiogroup', 'aria-label': '난이도' },
    LEVELS.map((lv, k) => el('button', {
      class: `seg${k === settings.level ? ' on' : ''}`,
      role: 'radio',
      'aria-checked': String(k === settings.level),
      onclick: () => {
        settings.level = k;
        store.set('level', k);
        onPick();
      },
    }, el('span', { class: 'seg-name' }, lv.name))));
}

/* ---------- 좋아요한 놀이 (이 기기에만 저장, 최근에 누른 것이 앞) ---------- */
const FAV_KEY = 'favGames';
const favIds = () => store.get(FAV_KEY, []).filter((id) => GAMES.some((g) => g.id === id));
const isFav = (g) => favIds().includes(g.id);
function toggleFav(g) {
  const on = !isFav(g);
  store.set(FAV_KEY, on ? [g.id, ...favIds()] : favIds().filter((id) => id !== g.id));
  tone(on ? [660, 990] : [440], 0.08);
  return on;
}
// 하트 버튼. refresh: 누른 뒤 화면을 다시 그려야 할 때(홈의 좋아요 목록)
function favButton(g, refresh = null) {
  const btn = el('button', { class: `fav-btn${isFav(g) ? ' on' : ''}`, 'aria-pressed': String(isFav(g)), 'aria-label': `${g.title} 좋아요` });
  const draw = () => { const on = isFav(g); btn.textContent = on ? '❤️' : '🤍'; btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', String(on)); };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const on = toggleFav(g);
    if (on) toast(`좋아하는 놀이에 담았어요 ❤️ 홈에서 바로 할 수 있어요`);
    if (refresh) refresh(); else draw();
  });
  draw();
  return btn;
}
// 홈을 다시 그려도 보던 자리가 그대로이게
function refreshHomeKeepScroll() {
  const y = window.scrollY;
  showHome('today');
  window.scrollTo(0, y);
}

function favSection() {
  const games = favIds().map((id) => GAMES.find((g) => g.id === id));
  if (!games.length) return null;
  return el('section', { class: 'pick-section fav-section' },
    el('div', { class: 'pick-head' }, el('h2', {}, '❤️ 좋아하는 놀이')),
    el('div', { class: 'pick-grid simple' }, games.map((g) => pickCard(g))));
}

// 카드 전체가 하나의 큰 버튼 (작은 하트는 아이가 잘못 누르기 쉬워서 빼고, 좋아요는 놀이가 끝난 화면에서 고름)
function pickCard(g) {
  return el('div', { class: 'card-wrap' },
    el('button', { class: 'pick-card', style: `--c:${g.color}`, onclick: () => playGame(g) },
      el('span', { class: 'pick-icon' }, g.icon),
      el('b', {}, g.title),
      el('span', {}, g.desc),
      isFav(g) ? el('span', { class: 'fav-mark', 'aria-label': '좋아하는 놀이' }, '❤️') : null));
}

function tabHeader(title, sub) {
  return [el('header', { class: 'home-top' }, el('h1', {}, title)), sub ? el('p', { class: 'sub' }, sub) : null];
}

// 오늘의 학습에 없는 놀이 중 8가지를 예시로 (날마다 바뀜)
function gamePicks(count = 8) {
  const today = dateKey(new Date());
  const inDaily = new Set(dailyPlan(today).map((r) => r.game));
  const picks = withRng(`picks:${today}`, () => sample(GAMES.filter((g) => !inDaily.has(g) && (!g.optional || !g.ready || g.ready())), count));
  return el('section', { class: 'pick-section' },
    el('div', { class: 'pick-head' },
      el('h2', {}, '🧩 이런 놀이도 있어요'),
      el('button', { class: 'pick-all', onclick: () => showHome('games') }, `전체 ${GAMES.length}가지 ›`)),
    el('div', { class: `pick-grid${count <= 4 ? ' simple' : ''}` }, picks.map((g) => pickCard(g))));
}

// 사이트 로고: 왼쪽에 쑥쑥이(새싹 친구), 오른쪽에 장난감 블록 글자 (쑥쑥 · 생각놀이)
const LOGO_SVG = `
<svg viewBox="0 0 410 72" aria-hidden="true" focusable="false">
  <g transform="translate(-4 -6) scale(.8)">
    <path d="M50 36 V22" stroke="#3d9160" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="37" cy="20" rx="14" ry="7.5" fill="#55b07a" transform="rotate(-28 37 20)"/>
    <ellipse cx="63" cy="20" rx="14" ry="7.5" fill="#3d9160" transform="rotate(28 63 20)"/>
    <circle cx="50" cy="62" r="28" fill="#8fcf88"/>
    <circle cx="40" cy="58" r="4.2" fill="#3b3226"/><circle cx="60" cy="58" r="4.2" fill="#3b3226"/>
    <circle cx="41.4" cy="56.6" r="1.3" fill="#fff"/><circle cx="61.4" cy="56.6" r="1.3" fill="#fff"/>
    <circle cx="32" cy="68" r="4.5" fill="#f4a9a0" opacity=".8"/><circle cx="68" cy="68" r="4.5" fill="#f4a9a0" opacity=".8"/>
    <path d="M43 69 Q50 76 57 69" stroke="#3b3226" stroke-width="3.2" stroke-linecap="round" fill="none"/>
  </g>
  <g transform="translate(78 0)">
  <g font-family="Jua, sans-serif" font-size="29" text-anchor="middle">
    <g transform="translate(6 16) rotate(-5 24 24)"><rect width="48" height="48" rx="13" fill="#d4e8cf"/><text x="24" y="34" fill="#3f8f5a">쑥</text></g>
    <g transform="translate(58 16) rotate(4 24 24)"><rect width="48" height="48" rx="13" fill="#d4e8cf"/><text x="24" y="34" fill="#3f8f5a">쑥</text></g>
    <g transform="translate(122 16) rotate(-3 24 24)"><rect width="48" height="48" rx="13" fill="#f8e2b2"/><text x="24" y="34" fill="#5e4f3c">생</text></g>
    <g transform="translate(174 16) rotate(4 24 24)"><rect width="48" height="48" rx="13" fill="#d5e6f6"/><text x="24" y="34" fill="#5e4f3c">각</text></g>
    <g transform="translate(226 16) rotate(-4 24 24)"><rect width="48" height="48" rx="13" fill="#f3d7cf"/><text x="24" y="34" fill="#5e4f3c">놀</text></g>
    <g transform="translate(278 16) rotate(3 24 24)"><rect width="48" height="48" rx="13" fill="#e4dbf3"/><text x="24" y="34" fill="#5e4f3c">이</text></g>
  </g>
  <path d="M48 17 q6 -15 22 -15 q-6 14 -22 15z" fill="#6cc08a"/>
  </g>
</svg>`;

// 로고를 누르면 홈을 처음 상태로 새로 불러옴 (새 버전이 있으면 그것도 받음)
function logoTitle() {
  const h1 = el('h1', { class: 'logo' });
  const btn = el('a', { class: 'logo-link', href: './', 'aria-label': '쑥쑥 생각놀이 처음 화면으로', onclick: (e) => {
    e.preventDefault();
    store.set('homeTab', 'today');
    location.replace(location.pathname);
  } });
  btn.innerHTML = LOGO_SVG;
  h1.append(btn);
  return h1;
}

function todayTab() {
  return [
    el('header', { class: 'home-top' },
      logoTitle(),
      el('div', { class: 'head-actions' }, installTopButton(), shareTopButton())),
    // 3초 안에 '우리 아이 이야기'인지 알 수 있게: 누구를 위한 곳 + 가입 · 광고 없이 하루 10분
    el('section', { class: 'home-hero' },
      el('h2', {}, '말이 늦은 아이, 천천히 배우는 아이를 위한 그림 놀이'),
      el('p', {}, '가입 없이 · 광고 없이 · 하루 10분')),
    inAppBanner(),
    // 처음 온 사람: '첫 놀이 해 보기' 하나만 크게. 스티커 · 마을 · 오늘의 학습은 첫 놀이를 마친 뒤에
    ...(isNewcomer()
      ? [firstVisitCard(), careNote(), levelTestLink(), voiceNotice(), cardbookCard('home')]
      : [levelPicker('compact'), levelTestLink(), voiceNotice(), dailyCard(), bonusCard(), recSection('home'), stickerCard(true), villageCard(), cardbookCard('home'), favSection()]),
    // 처음 온 사람은 예시 놀이, 다시 온 사람은 위의 추천 놀이가 그 자리를 대신함
    isNewcomer() ? gamePicks(4) : null,
    helperCard(true),
    el('footer', { class: 'home-foot' },
      // 의견 · 공유 · 질문 · 소개를 한 줄 버튼으로
      el('nav', { class: 'quick-row', 'aria-label': '더 보기' },
        el('button', { class: 'quick-btn', style: '--c:#fdf3e1', onclick: showFeedback }, el('span', {}, '💬'), el('b', {}, '의견 주세요')),
        el('button', { class: 'quick-btn', style: '--c:#e6f0fb', onclick: shareSite }, el('span', {}, '💌'), el('b', {}, '공유하기')),
        el('a', { class: 'quick-btn', style: '--c:#f1ecfa', href: 'faq.html' }, el('span', {}, '🙋'), el('b', {}, '질문하기')),
        el('button', { class: 'quick-btn', style: '--c:#e9f5ea', onclick: () => showGuide('about') }, el('span', {}, '🌱'), el('b', {}, '소개해요'))),
      el('div', { class: 'home-foot-links' },
        el('button', { class: 'link-btn', onclick: () => showGuide('howto') }, '사용 방법'), ' · ',
        el('a', { href: 'games/' }, '놀이 소개'), ' · ',
        el('a', { href: 'teacher.html' }, '선생님 안내'), ' · ',
        el('a', { href: 'privacy.html' }, '개인정보처리방침'), ' · ',
        el('a', { href: 'terms.html' }, '이용약관'), ' · ', el('span', {}, 'ssukssuknori.app')),
      careNote(),
      // 사업자 정보 (전자상거래법 · 정보통신망법 표시)
      el('p', { class: 'home-foot-biz' },
        '상호 쑥쑥 생각놀이 · 대표 이상희 · 사업자등록번호 547-48-01437', el('br'),
        '경기도 군포시 · 010-9123-4687 · lshbonita1@gmail.com')),
  ];
}

// 인쇄용 AAC 카드북 PDF (판매 페이지는 새 탭). 효과 · 치료 표현은 쓰지 않음
const CARDBOOK_URL = 'https://www.latpeed.com/products/ocNAZ';
function cardbookCard(where) {
  return el('section', { class: 'cardbook' },
    el('div', { class: 'cardbook-tag' }, '🖨️ 발달 지원 · 가정 연계 의사소통 놀이 도구'),
    el('a', { class: 'cardbook-banner', href: CARDBOOK_URL, target: '_blank', rel: 'noopener', onclick: () => sendLog({ t: 'result', game: 'cardbook', page: `open-${where}` }) },
      el('img', { src: 'img/cardbook-banner.jpg', width: 1600, height: 500, loading: 'lazy',
        alt: 'AAC 말하기 카드북 1호: 핵심 말 6칸 보드 + 생활 카드 30장, 우리 집 사진 맞춤 6칸 + 스티커판, A4 10쪽. 인쇄용 PDF 받기' })),
    el('p', { class: 'cardbook-desc' }, '인쇄해서 코팅하는 PDF · 출시 기념 9,900원'));
}

// 치료 대체로 오해하지 않게 (첫 화면 · 화면 아래 · 기록 탭에 늘 둠)
const CARE_TEXT = '이 서비스는 치료를 대신하지 않아요. 걱정이 크면 전문가와 상담해 주세요.';
const careNote = () => el('p', { class: 'care-note' }, CARE_TEXT);

/* ---------- 처음 온 사람 ---------- */
// 놀이를 한 번도 끝까지 하지 않았고, 서로 다른 날 세 번 넘게 오지 않은 기기
// (말하기 카드 · 그림 이야기만 쓰는 사람이 계속 '처음 오셨나요?'를 보지 않게)
const isNewcomer = () => !store.get(SESSIONS_KEY, []).length && store.get('visitDays', []).length < 3;
function countVisitDay() {
  const days = store.get('visitDays', []);
  const today = dateKey(new Date());
  if (days.length < 3 && !days.includes(today)) store.set('visitDays', [...days, today]);
}
const FIRST_PLAY = { game: () => listenGame, total: 5, level: 0 };

function firstVisitCard() {
  const game = FIRST_PLAY.game();
  return el('section', { class: 'first-card' },
    el('div', { class: 'first-head' },
      mascot('happy', 'bounce'),
      el('div', {},
        el('h2', {}, '처음 오셨나요?'),
        el('p', {}, '그림을 보고 고르는 놀이예요. 문제를 소리로 읽어 줘서 글을 몰라도 할 수 있어요.'))),
    el('button', { class: 'btn-main first-go', onclick: () => playGame(game, { total: FIRST_PLAY.total, level: FIRST_PLAY.level, via: 'first' }) },
      el('b', {}, '▶ 오늘 놀이 시작하기'),
      el('small', {}, `${game.icon} ${game.title} · ${LEVELS[FIRST_PLAY.level].name} · ${FIRST_PLAY.total}문제`)),
    el('p', { class: 'first-note' }, '첫 놀이를 마치면 오늘의 학습 · 칭찬 스티커 · 우리 마을이 열려요.'));
}

/* ---------- 앱 안 브라우저 안내 ---------- */
// 카톡 · 네이버 · 인스타 · 밴드 안에서 열면 말소리가 안 나거나, 기록이 그 앱 안에만 남아 나중에 못 찾을 수 있음
const IN_APP = (() => {
  const ua = navigator.userAgent;
  return /KAKAOTALK/i.test(ua) ? '카카오톡'
    : /NAVER/.test(ua) ? '네이버 앱'
    : /BAND\//.test(ua) ? '밴드'
    : /Barcelona/.test(ua) ? '스레드'
    : /Instagram/.test(ua) ? '인스타그램'
    : /FBAN|FBAV/.test(ua) ? '페이스북'
    : /DaumApps/.test(ua) ? '다음 앱'
    : /Line\//.test(ua) ? '라인'
    : null;
})();

function openInBrowser() {
  const url = `${location.origin}${location.pathname}`;
  const android = /Android/.test(navigator.userAgent);
  // 카카오톡은 바깥 브라우저로 여는 주소를 따로 지원함 (아이폰 · 안드로이드 모두)
  if (IN_APP === '카카오톡') location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
  // 안드로이드는 기본 브라우저(크롬 · 삼성 인터넷)로 넘김
  else if (android) location.href = `intent://${location.host}${location.pathname}#Intent;scheme=https;end`;
}

function inAppBanner() {
  if (!IN_APP || store.get('inAppOff', '') === dateKey(new Date())) return null;
  const direct = IN_APP === '카카오톡' || /Android/.test(navigator.userAgent);
  const steps = el('ol', { class: 'ib-steps' },
    el('li', {}, '오른쪽 위나 아래의 ··· 또는 ⋮ 버튼을 눌러요'),
    el('li', {}, '‘다른 브라우저로 열기’ 또는 ‘Safari로 열기’를 눌러요'));
  steps.hidden = true;
  const box = el('section', { class: 'inapp-banner', role: 'note' },
    el('span', { class: 'ib-icon', 'aria-hidden': 'true' }, '🌐'),
    el('div', { class: 'ib-text' },
      el('b', {}, `지금 ${IN_APP} 안에서 열려 있어요`),
      el('span', {}, '크롬이나 사파리로 열면 문제를 읽어 주는 말소리가 잘 나고, 놀이 기록도 한곳에 잘 모여요.')),
    steps,
    el('div', { class: 'ib-actions' },
      el('button', { class: 'ib-close', onclick: () => { store.set('inAppOff', dateKey(new Date())); box.remove(); } }, '오늘은 그냥 볼게요'),
      el('button', { class: 'ib-go', onclick: () => {
        steps.hidden = false;
        if (direct) openInBrowser();
      } }, direct ? '크롬 · 사파리로 열기' : '여는 방법 보기')));
  return box;
}

/* ---------- 말소리 안내 ---------- */
// 기기에 목소리는 있는데 한국어 목소리만 없으면, 문제를 읽어 주지 못해요 → 홈에 보호자용 안내 (닫으면 다시 안 보임)
// 목소리 목록이 늦게 들어오는 기기가 많아서 잠깐 기다렸다가 확인하고, 목록이 비어 있으면(확인 불가) 띄우지 않음
function voiceNotice() {
  if (!settings.sound || store.get('voiceNoticeOff', false)) return null;
  const slot = el('div', { class: 'voice-notice-slot' });
  const show = (text) => slot.replaceChildren(el('section', { class: 'voice-notice', role: 'status' },
    el('span', { class: 'vn-icon', 'aria-hidden': 'true' }, '🔇'),
    el('div', { class: 'vn-text' },
      el('b', {}, '이 기기에서는 문제를 읽어 주는 말소리가 안 나요'),
      el('span', {}, text)),
    el('div', { class: 'vn-actions' },
      el('button', { class: 'vn-go', onclick: () => showHome('settings') }, '방법 보기'),
      el('button', { class: 'vn-close', onclick: () => { store.set('voiceNoticeOff', true); slot.remove(); } }, '닫기'))));
  setTimeout(() => {
    if (!slot.isConnected || usePulip()) return;
    if (!('speechSynthesis' in window)) show('크롬이나 사파리로 열면 말소리가 나요.');
    else if (speechSynthesis.getVoices().length && !koreanVoices().length) show('기기 설정의 ‘텍스트 음성 변환’에서 한국어 음성을 받으면 소리가 나요.');
  }, 2500);
  return slot;
}

/* ---------- 홈 화면에 추가 ---------- */
// 안드로이드(크롬 · 삼성 인터넷)는 설치 창을 바로 띄울 수 있고, 아이폰 · 앱 안 브라우저는 방법을 보여 줌
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
});
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
const INSTALL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="3" fill="none" stroke-width="2"/><path d="M12 8v7M8.5 11.5h7" fill="none" stroke-width="2.2" stroke-linecap="round"/></svg>';

function installTopButton() {
  if (isStandalone()) return null;
  const btn = el('button', { class: 'share-top install-top', 'aria-label': '홈 화면에 추가', title: '홈 화면에 추가', onclick: installApp });
  btn.innerHTML = `${INSTALL_ICON}<span>홈 추가</span>`;
  return btn;
}

async function installApp() {
  if (installPrompt) {
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice.catch(() => ({}));
    installPrompt = null;
    if (outcome === 'accepted') toast('홈 화면에 추가했어요 🌱');
    return;
  }
  showInstallGuide();
}

function showInstallGuide() {
  const ua = navigator.userAgent;
  const inApp = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//i.test(ua);
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const steps = inApp
    ? [['⋮', '오른쪽 위(또는 아래)의 ⋮ 또는 ··· 버튼을 눌러요'], ['🌐', '‘다른 브라우저로 열기’를 눌러요 (아이폰은 사파리, 안드로이드는 크롬)'], ['📲', '열린 화면에서 다시 ‘홈 추가’ 버튼을 눌러요']]
    : ios
      ? [['⬆️', '화면 아래(아이패드는 위)의 공유 버튼(네모에 위 화살표)을 눌러요'], ['➕', '목록을 올려 ‘홈 화면에 추가’를 눌러요'], ['✅', '오른쪽 위 ‘추가’를 누르면 홈 화면에 쑥쑥이 아이콘이 생겨요']]
      : [['⋮', '오른쪽 위 ⋮ 메뉴를 눌러요'], ['📲', '‘홈 화면에 추가’ 또는 ‘앱 설치’를 눌러요'], ['✅', '‘추가’ 또는 ‘설치’를 누르면 홈 화면에 쑥쑥이 아이콘이 생겨요']];
  toolScreen('홈 화면에 추가',
    el('p', { class: 'sub' }, inApp ? '지금은 앱 안의 브라우저라 바로 추가할 수 없어요. 아래처럼 다른 브라우저로 열어 주세요.' : '홈 화면에 추가하면 앱처럼 아이콘을 눌러 바로 열 수 있어요.'),
    el('ol', { class: 'step-list install-steps' }, steps.map(([icon, text], k) => el('li', {},
      el('span', { class: 'step-num' }, String(k + 1)),
      el('span', { class: 'feature-icon' }, icon),
      el('div', {}, el('span', {}, text))))),
    el('button', { class: 'btn-main', onclick: () => showHome('today') }, '확인했어요'));
}

/* ---------- 공유하기 ---------- */
// 많은 앱이 쓰는 공유 모양(점 세 개를 선으로 이은 그림) + '공유' 글자
const SHARE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.6 15.4 6.4M8.6 13.4l6.8 4.2" fill="none" stroke-width="2" stroke-linecap="round"/></svg>';
function shareTopButton() {
  const btn = el('button', { class: 'share-top', 'aria-label': '공유하기', title: '친구에게 공유하기', onclick: shareSite });
  btn.innerHTML = `${SHARE_ICON}<span>공유</span>`;
  return btn;
}
const SITE_URL = 'https://ssukssuknori.app/';
const SHARE_TEXT = '아이와 함께하는 그림 생각놀이, 쑥쑥 생각놀이예요. 하루 10문제, 설치 없이 바로 해요!';


// 휴대폰은 공유 창(카카오톡 · 문자 등)을 열고, 안 되는 곳에서는 주소를 복사함
async function shareSite() {
  if (navigator.share) {
    try {
      await navigator.share({ title: '쑥쑥 생각놀이', text: SHARE_TEXT, url: SITE_URL });
    } catch {}
    return;
  }
  const text = `${SHARE_TEXT}\n${SITE_URL}`;
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    const box = el('textarea', { style: 'position:fixed;opacity:0' });
    box.value = text;
    document.body.append(box);
    box.select();
    try { copied = document.execCommand('copy'); } catch {}
    box.remove();
  }
  toast(copied ? '주소를 복사했어요. 친구에게 붙여 넣어 보내 주세요!' : `이 주소를 보내 주세요: ${SITE_URL}`);
}

function toast(text) {
  document.querySelector('.toast')?.remove();
  const node = el('div', { class: 'toast', role: 'status' }, text);
  document.body.append(node);
  setTimeout(() => node.remove(), 2800);
}

/* ---------- 놀이 탭: 추천 놀이 ---------- */
// 아이 기록(sessions)을 보고 4가지를 골라 이유와 함께 보여 줘요. 같은 날에는 같은 추천 (새로 그려도 안 바뀜)
// 순서: 한 단계 올려 볼 놀이 → 다시 연습할 놀이 → 오랜만인 놀이 → 처음 해 볼 놀이(덜 해 본 영역에서). 기록이 없으면 처음 하기 좋은 놀이
const REC_STARTERS = ['listen', 'match', 'yesno', 'memory'];
function recommendGames(count = 4) {
  const ok = (g) => g && (!g.optional || !g.ready || g.ready());
  const rows = store.get(SESSIONS_KEY, []);
  const byId = (id) => GAMES.find((g) => g.id === id);
  if (!rows.length) {
    const starters = REC_STARTERS.map(byId).filter(ok);
    return starters.slice(0, count).map((g) => ({ g, why: '🌱 처음 하기 좋아요' }));
  }
  const today = dateKey(new Date());
  return withRng(`rec:${today}:${settings.level}`, () => {
    const out = [];
    const used = new Set();
    const add = (g, why, level) => { if (ok(g) && !used.has(g.id) && out.length < count) { used.add(g.id); out.push({ g, why, level }); } };
    // 놀이별 최근 기록: 마지막 날, 지금 단계에서 푼 수 · 처음에 맞힌 수
    const stat = new Map();
    for (const r of rows) {
      const t = stat.get(r.g) ?? { last: '', n: 0, f: 0, times: 0 };
      if (r.d > t.last) t.last = r.d;
      t.times++;
      if (r.lv === settings.level) { t.n += r.n; t.f += r.f; }
      stat.set(r.g, t);
    }
    const played = [...stat.keys()].map(byId).filter(ok);
    // 1. 지금 단계를 잘해요 → 한 단계 위로 (그 놀이만 올려서 해 봄)
    if (settings.level < 2) for (const g of sample(played.filter((g) => masteredAt(g.id, settings.level)), 1)) add(g, '⬆️ 한 단계 올려 봐요', settings.level + 1);
    // 2. 처음에 맞힌 비율이 낮은 놀이 → 다시 연습
    for (const g of sample(played.filter((g) => { const t = stat.get(g.id); return t.n >= 5 && pct(t.f, t.n) < 50; }), 1)) add(g, '🔁 다시 연습해요');
    // 3. 여러 번 했는데 1주일 넘게 안 한 놀이 → 오랜만이에요
    const weekAgo = dateKey(daysAgo(7));
    const old = played.filter((g) => stat.get(g.id).last < weekAgo).sort((a, b) => stat.get(b.id).times - stat.get(a.id).times);
    for (const g of old.slice(0, 1)) add(g, '👋 오랜만이에요');
    // 4. 아직 안 해 본 놀이: 덜 해 본 영역부터
    const areaCount = (c) => c.games.filter((g) => stat.has(g.id)).length;
    for (const c of [...CATEGORIES].sort((a, b) => areaCount(a) - areaCount(b))) {
      for (const g of sample(c.games.filter((g) => !stat.has(g.id)), 1)) add(g, `✨ 처음 해 봐요 · ${c.name}`);
    }
    // 그래도 모자라면 가장 오래전에 한 놀이
    for (const g of played.sort((a, b) => (stat.get(a.id).last < stat.get(b.id).last ? -1 : 1))) add(g, '👋 오랜만이에요');
    return out;
  });
}

// where: 'games'(놀이 탭) · 'home'(오늘 탭, 전체 보기 링크 · 하트 누르면 홈 다시 그림)
function recSection(where = 'games') {
  const recs = recommendGames(4);
  const home = where === 'home';
  if (!recs.length) return null;
  return el('section', { class: 'pick-section rec-section' },
    el('div', { class: 'pick-head' }, el('h2', {}, '⭐ 추천 놀이'),
      home ? el('button', { class: 'pick-all', onclick: () => showHome('games') }, `전체 ${GAMES.length}가지 ›`) : null),
    el('p', { class: 'rec-sub' }, store.get(SESSIONS_KEY, []).length ? '지금까지 한 놀이를 보고 골랐어요' : '처음이라면 이것부터 해 보세요'),
    el('div', { class: 'pick-grid simple rec-grid' }, recs.map(({ g, why, level }) => el('div', { class: 'card-wrap' },
      el('button', { class: 'pick-card rec-card', style: `--c:${g.color}`,
        onclick: () => playGame(g, { via: home ? 'rec-home' : 'rec', ...(level != null ? { level } : {}) }) },
      el('span', { class: 'pick-icon' }, g.icon),
      el('b', {}, g.title),
      el('em', { class: 'rec-why' }, why))))));
}

function gamesTab() {
  const current = store.get('gameCat', 'all');
  const tabs = [{ id: 'all', icon: '✨', name: '전체' }, ...CATEGORIES];
  const shown = current === 'all' ? CATEGORIES : CATEGORIES.filter((c) => c.id === current);
  return [
    ...tabHeader('놀이', '하고 싶은 놀이를 골라요'),
    el('button', { class: 'report-link ws-link', onclick: () => showWorksheets() }, '🖨️ 종이 학습지로 인쇄해서 하기 ›'),
    el('div', { class: 'level-label' }, '난이도'),
    levelPicker(),
    courseSection(),
    recSection(),
    el('div', { class: 'cat-tabs', role: 'tablist' },
      tabs.map((c) => el('button', {
        class: `cat-tab${c.id === current ? ' on' : ''}`,
        role: 'tab',
        'aria-selected': String(c.id === current),
        onclick: () => {
          store.set('gameCat', c.id);
          showHome('games');
        },
      }, `${c.icon} ${c.name}`))),
    ...shown.map((c) => el('section', { class: 'cat-section' },
      el('h2', { class: 'cat-title' }, `${c.icon} ${c.name}`),
      el('p', { class: 'cat-desc' }, c.desc),
      // 그림 크게 + 이름만 (설명은 놀이를 시작하면 나와요). 하트는 이 자리에서 바로 바뀜
      el('div', { class: 'pick-grid simple' }, c.games.map((g) => pickCard(g))))),
  ];
}

// 놀이 하나의 결과 비율 막대 (처음에 맞힘 / 다시 해서 맞음 / 패스)
function outcomeBar(c) {
  const total = totalOf(c);
  return el('div', { class: 'obar', role: 'img',
    'aria-label': OUTCOMES.map((o) => `${o.name} ${c[o.id]}개`).join(', ') },
  OUTCOMES.filter((o) => c[o.id] > 0).map((o) => el('span', {
    class: `obar-seg ${o.id}`,
    style: `flex-grow:${c[o.id]}`,
    title: `${o.name} ${c[o.id]}개 (${pct(c[o.id], total)}%)`,
  })));
}

// 최근 4주 달력: ⭐ 오늘의 학습 완료, 초록 바탕 놀이를 한 날
function recordCalendar(activeDays) {
  const start = daysAgo(27);
  const lead = start.getDay(); // 첫 줄을 일요일부터 맞춤
  const cells = [];
  for (let k = 0; k < lead; k++) cells.push(el('span', { class: 'cal-cell blank' }));
  for (let n = 27; n >= 0; n--) {
    const d = daysAgo(n);
    const key = dateKey(d);
    const daily = store.get(dailyKey(key), null);
    cells.push(el('span', {
      class: `cal-cell${activeDays.has(key) || daily ? ' played' : ''}${n === 0 ? ' today' : ''}`,
      title: daily ? `${d.getMonth() + 1}월 ${d.getDate()}일 오늘의 학습 완료${settings.showScore ? ` · ${daily.score}점` : ''}` : null,
    }, el('span', { class: 'cal-date' }, String(d.getDate())), daily ? el('span', { class: 'cal-mark' }, '⭐') : null));
  }
  return el('div', { class: 'calendar' },
    [...WEEKDAYS].map((w) => el('span', { class: 'cal-head' }, w)),
    cells);
}

/* ---------- 다음 단계 기준 (숙달 기준) ---------- */
// 센터에서 흔히 쓰는 기준: 같은 단계에서 '서로 다른 날' 2번 연속, 처음 시도에 80% 이상 맞히면 다음 단계
const MASTERY = { pct: 80, times: 2, minN: 3 };
const SESSIONS_KEY = 'sessions';

// 놀이를 마칠 때 놀이별로 한 줄씩 남김 { d: 날짜, g: 놀이, lv: 단계, n: 문제 수, f: 처음에 맞힌 수 }
function logSessions(state) {
  const by = new Map();
  for (const r of state.records) {
    const row = by.get(r.game.id) ?? { d: dateKey(new Date()), g: r.game.id, lv: state.level, n: 0, f: 0, h: 0 };
    row.n++;
    if (r.hintUsed) row.h++; // 힌트를 보고 맞힌 문제 수
    if (r.correct) row.f++;
    by.set(r.game.id, row);
  }
  store.set(SESSIONS_KEY, [...store.get(SESSIONS_KEY, []), ...by.values()].slice(-400));
}

// 이 놀이를 이 단계에서 숙달했는지: 문제를 3개 넘게 푼 마지막 두 날이 모두 80% 이상
function masteredAt(gameId, level) {
  const days = new Map(); // 날짜별 합계 (같은 날 여러 번 하면 합쳐서 봄)
  for (const r of store.get(SESSIONS_KEY, [])) {
    if (r.g !== gameId || r.lv !== level) continue;
    const t = days.get(r.d) ?? { n: 0, f: 0 };
    t.n += r.n; t.f += r.f;
    days.set(r.d, t);
  }
  const recent = [...days].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([, t]) => t).filter((t) => t.n >= MASTERY.minN).slice(0, MASTERY.times);
  return recent.length === MASTERY.times && recent.every((t) => pct(t.f, t.n) >= MASTERY.pct);
}

function levelUpButton(label = '다음 단계로 올리기') {
  if (settings.level >= 2) return null;
  return el('button', { class: 'alert-btn', onclick: () => {
    settings.level += 1;
    store.set('level', settings.level);
    toast(`난이도를 '${LEVELS[settings.level].name}'으로 바꿨어요. 어려워하면 언제든 다시 내려도 돼요.`);
    showHome('records');
  } }, label);
}

// 어려워하는 놀이 / 잘하는 놀이 알림 (놀이마다 5문제 이상 풀었을 때만)
const ALERT_MIN = 5;
function recordAlerts(perGame) {
  const rows = GAMES.map((g) => ({ g, c: perGame[g.id] })).filter((x) => x.c && totalOf(x.c) >= ALERT_MIN);
  const hard = rows.filter((x) => pct(x.c.first, totalOf(x.c)) < 50)
    .sort((a, b) => a.c.first / totalOf(a.c) - b.c.first / totalOf(b.c));
  // 잘하는 놀이 = 지금 단계에서 숙달 기준을 넘은 놀이
  const good = GAMES.filter((g) => masteredAt(g.id, settings.level)).map((g) => ({ g, c: perGame[g.id] }));
  if (!hard.length && !good.length) {
    return el('p', { class: 'empty' }, `아직 알림이 없어요. 한 놀이를 ${ALERT_MIN}문제 넘게 풀면 알려 드려요.`);
  }
  return el('div', { class: 'alerts' },
    hard.map(({ g, c }) => el('div', { class: 'alert hard' },
      el('div', { class: 'alert-icon' }, '🌱'),
      el('div', { class: 'alert-body' },
        el('b', {}, `${g.title} 놀이를 어려워해요`),
        el('span', {}, `처음에 맞힌 문제가 ${pct(c.first, totalOf(c))}%예요. 조금 더 연습해 보세요.`)),
      el('button', { class: 'alert-btn', onclick: () => playGame(g) }, '해 보기'))),
    good.map(({ g }) => el('div', { class: 'alert good' },
      el('div', { class: 'alert-icon' }, '🌟'),
      el('div', { class: 'alert-body' },
        el('b', {}, settings.level < 2 ? `${g.title}: 다음 단계를 해 볼 때예요` : `${g.title} 놀이를 잘해요`),
        el('span', {}, `'${LEVELS[settings.level].name}'에서 서로 다른 날 ${MASTERY.times}번 연속, 처음 시도에 ${MASTERY.pct}% 넘게 맞혔어요.`)),
      levelUpButton('올리기'))),
  );
}

/* 기록 해석 3줄: ① 이번 주 변화 ② 잘하는 · 어려워하는 영역 ③ 다음 연습 — 모두 이 기기 기록에서 계산
   (진단 · 발달 수준을 말하지 않고 '놀이' 기준으로만) */
const INSIGHT_MIN = 10; // 한 주에 이만큼은 풀어야 비교
function recordInsights() {
  const week = statsSince(7);
  const two = statsSince(14);
  const sum = (pg) => Object.values(pg).reduce((t, c) => ({ first: t.first + c.first, n: t.n + totalOf(c) }), { first: 0, n: 0 });
  const cur = sum(week.perGame);
  const both = sum(two.perGame);
  const prev = { first: both.first - cur.first, n: both.n - cur.n };
  const allDays = Object.keys(store.get(STATS_KEY, {})).sort();
  const since = allDays.length ? Math.round((Date.now() - new Date(`${allDays[0]}T00:00:00`).getTime()) / 86400000) : 0;
  const box = (lines, extra = null) => el('section', { class: 'panel insight' },
    el('h2', { class: 'panel-title' }, '🔎 이번 주 우리 아이'),
    el('ol', { class: 'insight-list' }, lines.map((t) => el('li', {}, t))), extra);
  if (cur.n < INSIGHT_MIN || since < 6) {
    return box([`일주일만 해 보면 변화가 보여요. 지금까지 ${allDays.length}일 · 문제 ${sum(statsSince(STATS_KEEP_DAYS).perGame).n}개를 했어요.`]);
  }
  const lines = [];
  // ① 변화
  const c = pct(cur.first, cur.n);
  if (prev.n >= INSIGHT_MIN) {
    const p = pct(prev.first, prev.n);
    lines.push(c - p >= 5 ? `이번 주 ${week.activeDays.size}일 · ${cur.n}문제를 했고, 처음에 맞힌 문제가 ${p}% → ${c}%로 늘었어요.`
      : p - c >= 5 ? `이번 주 ${week.activeDays.size}일 · ${cur.n}문제를 했어요. 처음에 맞힌 문제가 ${p}% → ${c}%로 줄었어요. 새 놀이가 많았거나 단계가 올라갔을 수 있어요.`
        : `이번 주 ${week.activeDays.size}일 · ${cur.n}문제를 했고, 처음에 맞힌 문제는 지난주와 비슷한 ${c}%예요.`);
  } else {
    lines.push(`이번 주 ${week.activeDays.size}일 · ${cur.n}문제를 했고, 처음에 맞힌 문제는 ${c}%예요.`);
  }
  // ② 영역 (영역마다 5문제 넘게 푼 것만)
  const cats = CATEGORIES.map((cat) => {
    const t = cat.games.reduce((a, g) => { const x = week.perGame[g.id]; return x ? { first: a.first + x.first, n: a.n + totalOf(x) } : a; }, { first: 0, n: 0 });
    return { cat, n: t.n, rate: pct(t.first, t.n) };
  }).filter((x) => x.n >= 5).sort((a, b) => b.rate - a.rate);
  const best = cats[0];
  const worst = cats.length > 1 && best.rate - cats[cats.length - 1].rate >= 15 ? cats[cats.length - 1] : null;
  if (best && worst) lines.push(`‘${best.cat.name}’ 놀이는 잘하고, ‘${worst.cat.name}’ 놀이를 어려워해요.`);
  else if (best) lines.push(`‘${best.cat.name}’ 놀이를 가장 잘해요 (처음에 맞힘 ${best.rate}%).`);
  // ③ 다음 연습: 어려워한 영역에서 처음에 맞힌 비율이 가장 낮은 놀이, 없으면 아직 안 해 본 놀이
  const area = (worst ?? cats[cats.length - 1])?.cat;
  const tried = (area?.games ?? GAMES).filter((g) => week.perGame[g.id] && totalOf(week.perGame[g.id]) >= 3)
    .map((g) => ({ g, rate: pct(week.perGame[g.id].first, totalOf(week.perGame[g.id])) }))
    .filter((x) => x.rate < 80).sort((a, b) => a.rate - b.rate);
  let next = tried[0]?.g;
  if (next) lines.push(`다음 주에는 ‘${next.title}’ 놀이를 2~3번 더 해 보세요.`);
  else {
    next = (area?.games ?? GAMES).find((g) => !week.perGame[g.id] && DAILY_GAMES.includes(g)) ?? null;
    lines.push(next ? `잘하고 있어요. 새 놀이 ‘${next.title}’도 해 보세요.` : '잘하고 있어요. 지금처럼 하루 10분이면 충분해요.');
  }
  return box(lines, next ? el('button', { class: 'pill-btn insight-go', onclick: () => playGame(next, { via: 'insight' }) }, `${next.icon} ${next.title} 해 보기 ›`) : null);
}

function recordsTab() {
  const range7 = store.get('recRange', 7);
  const { perGame, activeDays } = statsSince(range7);
  const sum = Object.values(perGame).reduce((t, c) => ({
    first: t.first + c.first, retry: t.retry + c.retry, pass: t.pass + c.pass,
  }), { first: 0, retry: 0, pass: 0 });
  const total = totalOf(sum);
  const played = GAMES.filter((g) => perGame[g.id] && totalOf(perGame[g.id]) > 0)
    .sort((a, b) => totalOf(perGame[b.id]) - totalOf(perGame[a.id]));
  const notPlayed = GAMES.filter((g) => !played.includes(g));
  const dailies = range(0, 13)
    .map((n) => ({ d: daysAgo(n), rec: store.get(dailyKey(dateKey(daysAgo(n))), null) }))
    .filter((x) => x.rec);
  const { activeDays: calendarDays } = statsSince(28);

  return [
    ...tabHeader('기록', '이 기기에서 한 학습이 저장돼요'),
    recordInsights(),
    el('div', { class: 'keep-row' },
      el('span', {}, '⚠️ 브라우저 데이터를 지우면 기록이 사라져요'),
      el('button', { class: 'pill-btn', onclick: async () => toast(await saveBackupFile()) }, '📤 기록 파일로 저장')),
    el('button', { class: 'report-link', onclick: showReport }, '📋 선생님께 보여 드릴 기록 한 장 ›'),
    el('div', { class: 'level-seg range-seg', role: 'radiogroup', 'aria-label': '기간' },
      [7, 30].map((n) => el('button', {
        class: `seg${n === range7 ? ' on' : ''}`,
        role: 'radio',
        'aria-checked': String(n === range7),
        onclick: () => {
          store.set('recRange', n);
          showHome('records');
        },
      }, `최근 ${n}일`))),
    el('div', { class: 'stat-tiles' },
      el('div', { class: 'stat-tile' }, el('b', {}, `${activeDays.size}일`), el('span', {}, '학습한 날')),
      el('div', { class: 'stat-tile' }, el('b', {}, `${total}개`), el('span', {}, '푼 문제')),
      el('div', { class: 'stat-tile' }, el('b', {}, total ? `${pct(sum.first, total)}%` : '-'), el('span', {}, '처음에 맞힘'))),
    el('section', { class: 'panel' },
      el('h2', { class: 'panel-title' }, '💡 알림'),
      recordAlerts(perGame)),
    el('section', { class: 'panel' },
      el('h2', { class: 'panel-title' }, '🧩 놀이별 결과'),
      played.length
        ? [
          el('div', { class: 'obar-legend' },
            OUTCOMES.map((o) => el('span', {}, el('i', { class: `swatch ${o.id}` }), o.name))),
          el('ul', { class: 'obar-list' }, played.map((g) => {
            const c = perGame[g.id];
            const t = totalOf(c);
            return el('li', {},
              el('div', { class: 'obar-head' },
                el('span', {}, `${g.icon} ${g.title}`),
                el('span', { class: 'obar-num' }, `${t}문제 · 처음에 맞힘 ${pct(c.first, t)}%`)),
              outcomeBar(c),
              el('div', { class: 'obar-detail' },
                OUTCOMES.map((o) => `${o.name} ${c[o.id]}`).join(' · ')));
          })),
        ]
        : el('p', { class: 'empty' }, '아직 기록이 없어요. 놀이를 해 보세요!'),
      notPlayed.length && played.length
        ? el('details', { class: 'not-played' },
          el('summary', {}, `🌱 아직 안 한 놀이 ${notPlayed.length}가지 보기`),
          el('div', { class: 'np-list' }, notPlayed.map((g) => el('button', { class: 'chip', onclick: () => playGame(g) }, `${g.icon} ${g.title}`))))
        : null),
    el('section', { class: 'panel' },
      el('h2', { class: 'panel-title' }, '📅 최근 4주'),
      recordCalendar(calendarDays),
      el('p', { class: 'cal-legend' }, '⭐ 오늘의 학습을 끝낸 날 · 초록색 놀이를 한 날')),
    el('section', { class: 'panel' },
      el('h2', { class: 'panel-title' }, settings.showScore ? '📋 오늘의 학습 점수 (최근 2주)' : '📋 오늘의 학습 (최근 2주)'),
      dailies.length
        ? el('ul', { class: 'rec-list' }, dailies.map(({ d, rec }) => el('li', {},
          el('span', {}, `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`),
          el('span', { class: 'rec-meta' }, `${LEVELS[rec.level]?.name ?? ''} · ${rec.correct}/${rec.total} 맞음`),
          el('b', {}, settings.showScore ? `${rec.score}점` : '✅'))))
        : el('p', { class: 'empty' }, '아직 기록이 없어요. 오늘의 학습을 해 보세요!')),
    el('p', { class: 'care-note' }, '이 기록은 놀이 결과예요. 발달 진단이 아니에요. ', CARE_TEXT),
  ];
}

// 목소리 고르기 · 높이 · 빠르기 · 들어 보기
function voiceSettings() {
  const voices = [...koreanVoices()].sort((a, b) => voiceScore(b) - voiceScore(a));
  const preview = () => {
    unlockSound();
    speak('안녕! 나는 쑥쑥이야. 같이 놀자!');
  };
  const optionSeg = (options, current, key) => el('div', { class: 'level-seg voice-seg', role: 'radiogroup' },
    options.map((o) => el('button', {
      class: `seg${o.v === current ? ' on' : ''}`,
      role: 'radio',
      'aria-checked': String(o.v === current),
      onclick: () => {
        settings[key] = o.v;
        store.set(key, o.v);
        preview();
        showHome('settings');
      },
    }, el('span', { class: 'seg-name' }, o.name))));
  const select = el('select', {
    id: 'voice-select',
    class: 'voice-select',
    'aria-label': '목소리',
    onchange: (e) => {
      settings.voice = e.target.value;
      store.set('voice', settings.voice);
      pickKoreanVoice();
      preview();
    },
  },
  el('option', { value: '' }, '자동으로 고르기'),
  voices.map((v, k) => el('option', { value: v.name, selected: v.name === settings.voice }, k === 0 && voiceScore(v) > 0 ? `${v.name} (부드러움 추천)` : v.name)));
  const ENGINE_OPTIONS = [{ v: 'pulip', name: '쑥쑥 목소리' }, { v: 'device', name: '이 기기 목소리' }];
  const device = settings.engine === 'device' || !pulipSupported();
  return el('div', { class: 'voice-box' },
    el('div', { class: 'setting-name' }, '🗣️ 목소리'),
    pulipSupported() ? optionSeg(ENGINE_OPTIONS, settings.engine, 'engine') : null,
    !device ? el('p', { class: 'setting-desc' }, pulip.state === 'failed'
      ? '이 기기에서 쑥쑥 목소리를 불러오지 못해서 지금은 기기 목소리로 읽어요. 사이트를 다시 열면 또 시도해요.'
      : '부드러운 여자 목소리로, 어느 기기에서나 똑같이 들려요. 처음 한 번 약 10MB를 받아요(와이파이 추천). 목소리: 풀잎TTS(서리), 이 기기 안에서 만들어요.')
      : null,
    !pulipSupported() ? el('p', { class: 'setting-desc' }, '이 브라우저에서는 쑥쑥 목소리가 안 돼서 기기 목소리로 읽어요. 최신 크롬이나 사파리에서는 쑥쑥 목소리가 나와요.') : null,
    device ? (voices.length > 1 ? select : el('p', { class: 'setting-desc' },
      voices.length ? `이 기기의 한국어 목소리: ${voices[0].name}` : '이 기기에서 한국어 목소리를 찾지 못했어요.')) : null,
    !device ? null : el('p', { class: 'setting-desc voice-help' }, '더 부드러운 목소리를 받을 수 있어요 — 아이폰 · 아이패드: 설정 › 손쉬운 사용 › 읽기 및 말하기 › 음성 › 한국어에서 "유나(향상됨 또는 프리미엄)" 받기 · 갤럭시: 설정 › 일반 › 텍스트 음성 변환에서 "Google 음성 인식 및 합성"의 한국어 음성 받기'),
    el('div', { class: 'setting-desc voice-label' }, '목소리 높이'),
    optionSeg(PITCH_OPTIONS, settings.pitch, 'pitch'),
    el('div', { class: 'setting-desc voice-label' }, '빠르기'),
    optionSeg(RATE_OPTIONS, settings.rate, 'rate'),
    el('button', { class: 'more-games', disabled: !settings.sound, onclick: preview },
      el('span', {}, '▶ 목소리 들어 보기'), el('span', {}, '🔊')),
  );
}

// 여러 개 중 하나 고르기 한 줄 (settings[key]를 바꾸고 저장)
function segRow(key, name, desc, options) {
  return el('div', { class: 'setting-row seg-row' },
    el('div', {}, el('div', { class: 'setting-name' }, name), el('div', { class: 'setting-desc' }, desc)),
    el('div', { class: 'level-seg voice-seg', role: 'radiogroup', 'aria-label': name },
      options.map((o) => el('button', {
        class: `seg${o.v === settings[key] ? ' on' : ''}`,
        role: 'radio',
        'aria-checked': String(o.v === settings[key]),
        onclick: () => { settings[key] = o.v; store.set(key, o.v); showHome('settings'); },
      }, el('span', { class: 'seg-name' }, o.name)))));
}

// 켬 · 끔 한 줄 (settings[key]를 바꾸고 저장)
function switchRow(key, name, desc) {
  const on = settings[key];
  return el('div', { class: 'setting-row' },
    el('div', {}, el('div', { class: 'setting-name' }, name), el('div', { class: 'setting-desc' }, desc)),
    el('button', {
      class: `switch${on ? ' on' : ''}`,
      role: 'switch',
      'aria-checked': String(on),
      onclick: () => {
        settings[key] = !settings[key];
        store.set(key, settings[key]);
        const y = window.scrollY;
        showHome('settings');
        window.scrollTo(0, y);
      },
    }, on ? '켬' : '끔'));
}

function settingsTab() {
  const soundBtn = el('button', {
    class: `switch${settings.sound ? ' on' : ''}`,
    role: 'switch',
    'aria-checked': String(settings.sound),
    onclick: () => {
      settings.sound = !settings.sound;
      store.set('sound', settings.sound);
      showHome('settings');
    },
  }, settings.sound ? '켬' : '끔');
  const tipsBtn = el('button', {
    class: `switch${settings.tips ? ' on' : ''}`,
    role: 'switch',
    'aria-checked': String(settings.tips),
    onclick: () => {
      settings.tips = !settings.tips;
      store.set('tips', settings.tips);
      showHome('settings');
    },
  }, settings.tips ? '켬' : '끔');
  return [
    ...tabHeader('설정'),
    el('section', { class: 'panel' },
      el('h2', { class: 'panel-title' }, '⭐ 자주 바꾸는 것'),
      el('div', { class: 'setting-name' }, '난이도'),
      levelPicker(),
      levelTestLink(),
      el('hr', { class: 'setting-sep' }),
      el('div', { class: 'setting-row' },
        el('div', {}, el('div', { class: 'setting-name' }, '🔊 소리'), el('div', { class: 'setting-desc' }, '문제 읽어주기와 효과음')),
        soundBtn),
      el('div', { class: 'setting-row' },
        el('div', {}, el('div', { class: 'setting-name' }, '👪 보호자 도움말'), el('div', { class: 'setting-desc' }, '놀이를 시작할 때 맨 위에 한 줄 도움말')),
        tipsBtn),
      el('button', {
        class: 'more-games sound-test',
        disabled: !settings.sound,
        onclick: () => {
          unlockSound();
          tone([660, 880, 1320]);
          speak('안녕하세요. 쑥쑥 생각놀이예요. 소리가 잘 들리나요?');
        },
      }, el('span', {}, '🔈 소리 시험하기'), el('span', {}, '▶')),
      el('p', { class: 'setting-desc sound-help' },
        usePulip()
          ? '소리가 안 나면: 무음 모드를 끄고 볼륨을 올려 주세요. 처음에는 쑥쑥 목소리를 받는 동안 몇 초 걸릴 수 있어요.'
          : '소리가 안 나면: 무음 모드를 끄고 볼륨을 올려 주세요. 효과음만 나고 말소리가 안 나면 기기 설정의 ‘텍스트 음성 변환’에서 한국어 음성을 받아 주세요.')),
    el('section', { class: 'panel' },
      el('h2', { class: 'panel-title' }, '🔒 아이 혼자 쓸 때'),
      switchRow('parentLock', '🔒 보호자 잠금', '켜면 놀이 중 나가기(✕) · 패스, 기록 · 설정 메뉴를 2초 동안 꾹 눌러야 열려요')),
    backupPanel(),
    el('section', { class: 'panel' },
      el('h2', { class: 'panel-title' }, '🧩 우리 아이에게 맞추기'),
      switchRow('coach', '👪 문제마다 부모 한 문장', '놀이 화면 아래 · 말하기 탭 위에 지금 할 말과 기다릴 시간을 알려 줘요'),
      switchRow('autoHint', '💡 기다리면 힌트', '8초 동안 누르지 않으면 정답이 반짝여요'),
      switchRow('missSound', '🔔 틀렸을 때 소리', '소리에 예민하면 꺼 두세요 (말 안내는 그대로)'),
      segRow('choiceN', '🔢 보기 개수', '한 문제에 나오는 보기 수예요. 놀이마다 되는 만큼만 바뀌고, 2개만 되는 놀이는 그대로예요', CHOICE_OPTIONS),
      switchRow('showScore', '💯 점수 보이기', '끄면 점수 대신 해낸 문제 수로 보여요 (놀이 중에는 진행 막대만)'),
      el('h3', { class: 'setting-group' }, '🌟 칭찬 · 쉬는 시간'),
      segRow('praise', '🎉 맞혔을 때', '소리에 예민하면 "말만"이나 "조용히"를 골라 주세요',
        [{ v: 'full', name: '소리+말' }, { v: 'voice', name: '말만' }, { v: 'quiet', name: '조용히' }]),
      segRow('praiseVary', '💬 칭찬하는 말', '"늘 같게"는 예측하기 쉬워 편안해요. 익숙해지면 "여러 가지"로',
        [{ v: false, name: '늘 같게' }, { v: true, name: '여러 가지' }]),
      segRow('breakEvery', '🫧 쉬는 시간', '정한 문제 수마다 10초 동안 방울을 터뜨리며 쉬어요',
        [{ v: 0, name: '끔' }, { v: 3, name: '3문제마다' }, { v: 5, name: '5문제마다' }])),
    // 목소리는 한 번 정하면 잘 안 바꾸고 설명이 길어서 접어 둠
    el('details', { class: 'panel voice-panel', open: sessionStorage.getItem('voiceOpen') === '1', ontoggle: (e) => { try { sessionStorage.setItem('voiceOpen', e.target.open ? '1' : ''); } catch {} } },
      el('summary', { class: 'panel-title' }, '🗣️ 목소리 바꾸기 (높이 · 빠르기)'),
      voiceSettings()),
    el('section', { class: 'panel' },
      el('h2', { class: 'panel-title' }, '👪 보호자 안내'),
      el('a', { class: 'more-games', href: 'faq.html' },
        el('span', {}, '❓ 자주 묻는 질문'), el('span', {}, '›')),
      el('button', { class: 'more-games', onclick: () => showFamilySetup() },
        el('span', {}, '📸 우리 사진 넣기'), el('span', {}, '›')),
      el('button', { class: 'more-games', onclick: () => showWorksheets() },
        el('span', {}, '🖨️ 종이 학습지 인쇄'), el('span', {}, '›')),
      el('button', { class: 'more-games', onclick: showFeedback },
        el('span', {}, '💬 의견 게시판'), el('span', {}, '›')),
      el('button', { class: 'more-games', onclick: () => showGuide('about') },
        el('span', {}, '🌱 쑥쑥 생각놀이 소개'), el('span', {}, '›')),
      el('button', { class: 'more-games', onclick: () => showGuide('howto') },
        el('span', {}, '📖 사용 방법'), el('span', {}, '›'))),
  ];
}

/* ---------- 기록 옮기기 (코드 · QR, 파일로 저장 · 불러오기) ---------- */
// 로그인이 없어 기록이 기기에만 있으므로, 새 기기 · 선생님 태블릿으로 옮길 때 쓰는 두 가지 방법
// ① 코드 · QR: 보호자가 '코드 만들기'를 누른 때에만 기록을 서버(api/transfer.js)에 24시간 맡기고, 다른 기기에서 받아 가면 바로 지움
// ② 파일: 이용자 기기에만 저장되고 사이트(서버)로 보내지 않음
// 방문 통계용 번호(vid) · 관리자 표시는 옮기지 않음
const BACKUP_SKIP = ['vid', 'isAdminDevice'];
const MOVE_URL = 'https://ssukssuknori.app/?move=';
// 코드로 옮길 때는 사진 카드(사진 · 목소리 · 카드 목록)를 빼고 기록만 보냄: 사진과 목소리는 서버로 보내지 않음
function backupData(forCode = false) {
  const data = {};
  try { for (const k of Object.keys(localStorage)) if (!BACKUP_SKIP.includes(k) && !(forCode && CARD_KEYS.includes(k))) data[k] = localStorage.getItem(k); } catch {}
  return data;
}
// 파일에 넣을 사진 · 목소리 ('img:번호' · 'voice:번호' → data URL)
async function backupMedia() {
  const out = {};
  try { for (const [k, v] of await mediaAll()) if (v instanceof Blob) out[k] = await blobDataUrl(v); } catch {}
  return out;
}
// 파일에서 불러온 사진 · 목소리로 바꿈 (media가 없으면 이 기기의 사진 카드를 그대로 둠)
async function restoreMedia(media) {
  const entries = await Promise.all(Object.entries(media)
    .filter(([k, v]) => /^(img|voice):[\w-]+$/.test(k) && typeof v === 'string' && v.startsWith('data:'))
    .map(async ([k, v]) => [k, await dataUrlBlob(v)]));
  await mediaWrite((st) => { st.clear(); for (const [k, b] of entries) st.put(b, k); });
}
// 기록을 옮겨 두었으면 '기록을 안전하게 보관하세요' 안내를 다시 띄우지 않음
const markBackedUp = () => store.set('backupDone', dateKey(new Date()));

// 이 기기의 기록을 받은 내용으로 바꿀지 묻고 바꿈 (파일 · 코드 둘 다)
// media: 파일에 든 사진 · 목소리 (코드로 받을 때는 null → 이 기기의 사진 카드는 그대로 둠)
function askReplace(status, data, from, media = null) {
  const days = Object.keys(data).filter((k) => k.startsWith('daily:')).length;
  const plays = (() => { try { return JSON.parse(data[SESSIONS_KEY] || '[]').length; } catch { return 0; } })();
  status.replaceChildren(
    el('b', {}, `이 기기의 기록을 ${from} 기록으로 바꿀까요?`), el('br'),
    `받은 기록: 오늘의 학습 ${days}일 · 놀이 ${plays}번. 지금 이 기기에 있는 기록은 사라져요.`, el('br'),
    el('span', { class: 'backup-ask' },
      el('button', { class: 'pill-btn', onclick: async () => {
        const keep = media ? [...BACKUP_SKIP] : [...BACKUP_SKIP, ...CARD_KEYS];
        try {
          if (media) await restoreMedia(media);
          for (const k of Object.keys(localStorage)) if (!keep.includes(k)) localStorage.removeItem(k);
          for (const [k, v] of Object.entries(data)) if (!keep.includes(k) && typeof v === 'string') localStorage.setItem(k, v);
          store.set('backupDone', dateKey(new Date()));
        } catch {
          status.textContent = '불러오지 못했어요. 기기 저장 공간이 부족한지 확인해 주세요.';
          return;
        }
        toast('기록을 불러왔어요 🌱');
        try { sessionStorage.removeItem('moveCode'); } catch {}
        setTimeout(() => location.replace(location.pathname), 600);
      } }, '바꾸기'),
      el('button', { class: 'pill-btn alt', onclick: () => { status.textContent = ''; } }, '그만두기')));
}

async function transferApi(body) {
  const resp = await fetch('/api/transfer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(json.error || '잠시 뒤 다시 해 주세요.');
  return json;
}

// QR 그리는 도구는 코드를 만들 때만 받아 옴 (평소에는 사이트를 가볍게)
let qrLib = null;
function loadQr() {
  qrLib ??= new Promise((resolve, reject) => {
    const s = el('script', { src: 'vendor/qrcode-1.4.4.js' });
    s.onload = () => (window.qrcode ? resolve(window.qrcode) : reject(new Error('qr')));
    s.onerror = () => { qrLib = null; reject(new Error('qr')); };
    document.head.append(s);
  });
  return qrLib;
}
function qrSvg(text) {
  return loadQr().then((qrcode) => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4},${r + 4}h1v1h-1z`;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${n + 8} ${n + 8}`);
    svg.setAttribute('class', 'move-qr');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '기록 옮기기 QR 코드');
    svg.setAttribute('shape-rendering', 'crispEdges');
    const bg = document.createElementNS(ns, 'rect');
    bg.setAttribute('width', '100%'); bg.setAttribute('height', '100%'); bg.setAttribute('fill', '#fff');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d); path.setAttribute('fill', '#000');
    svg.append(bg, path);
    return svg;
  });
}

// 기록 파일로 저장 (설정 · 기록 탭에서 같이 씀). version 2: 사진 · 목소리(media)도 함께
async function saveBackupFile() {
  const blob = new Blob([JSON.stringify({ app: 'ssukssuknori', version: 2, savedAt: new Date().toISOString(), data: backupData(), media: await backupMedia() })], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: `쑥쑥생각놀이-기록-${dateKey(new Date())}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  markBackedUp();
  return IN_APP ? '카카오톡 · 네이버 앱 안에서는 저장이 안 될 수 있어요. 크롬 · 사파리로 열어 다시 해 주세요.' : '파일을 저장했어요. 새 기기에서 ‘파일에서 불러오기’로 열어 주세요.';
}

function backupPanel() {
  const status = el('p', { class: 'setting-desc backup-status', 'aria-live': 'polite' });
  const input = el('input', { type: 'file', accept: '.json,application/json', hidden: true, id: 'backup-file' });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    let data, media;
    try {
      const json = JSON.parse(await file.text());
      if (json.app !== 'ssukssuknori' || typeof json.data !== 'object') throw new Error('kind');
      data = json.data;
      media = json.media && typeof json.media === 'object' ? json.media : {};
    } catch {
      status.textContent = '쑥쑥 생각놀이에서 저장한 기록 파일이 아니에요. 파일을 다시 골라 주세요.';
      return;
    }
    askReplace(status, data, '파일의', media);
  });
  const save = async () => { status.textContent = await saveBackupFile(); };

  // ① 코드 만들기 (보내는 기기)
  const made = el('div', { class: 'move-made', 'aria-live': 'polite' });
  let making = false;
  const makeCode = async () => {
    if (making) return;
    making = true;
    made.replaceChildren(el('p', { class: 'setting-desc' }, '코드를 만들고 있어요…'));
    try {
      const { code } = await transferApi({ action: 'make', data: JSON.stringify(backupData(true)) });
      markBackedUp();
      const box = el('div', { class: 'move-code-box' },
        el('div', { class: 'move-code', 'aria-label': `옮기기 코드 ${code.split('').join(' ')}` }, `${code.slice(0, 3)} ${code.slice(3)}`),
        el('p', { class: 'setting-desc' }, '새 기기에서 카메라로 QR을 찍거나, 쑥쑥 생각놀이 설정의 ‘코드 넣기’에 숫자 6자리를 넣어 주세요.'),
        el('p', { class: 'setting-desc move-note' }, '⏰ 24시간 안에 한 번만 쓸 수 있어요. 받아 가면 서버에서 바로 지워져요.'));
      made.replaceChildren(box);
      qrSvg(MOVE_URL + code).then((svg) => box.prepend(svg)).catch(() => {});
    } catch (e) {
      made.replaceChildren(el('p', { class: 'setting-desc' }, `코드를 만들지 못했어요. ${e.message} 인터넷이 안 되면 아래 ‘기록 파일로 저장’을 써 주세요.`));
    }
    making = false;
  };

  // ② 코드 넣기 (받는 기기)
  let pending = '';
  try { pending = sessionStorage.getItem('moveCode') || ''; } catch {}
  const codeInput = el('input', {
    class: 'move-input', type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 7,
    placeholder: '숫자 6자리', 'aria-label': '옮기기 코드 숫자 6자리', value: pending,
  });
  const takeCode = async () => {
    const code = codeInput.value.replace(/\D/g, '');
    if (code.length !== 6) { status.textContent = '숫자 6자리를 넣어 주세요.'; codeInput.focus(); return; }
    status.textContent = '기록을 받고 있어요…';
    try {
      const { data } = await transferApi({ action: 'take', code });
      const parsed = JSON.parse(data);
      try { sessionStorage.removeItem('moveCode'); } catch {}
      askReplace(status, parsed, '받은');
    } catch (e) {
      status.textContent = e.message;
    }
  };
  codeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') takeCode(); });

  return el('section', { class: 'panel backup-panel', id: 'backup' },
    el('h2', { class: 'panel-title' }, '💾 기록 옮기기'),
    el('p', { class: 'setting-desc' }, '회원가입 없이 기록 · 칭찬 스티커 · 우리 마을 · 설정을 새 휴대폰이나 선생님 태블릿으로 옮겨요. 휴대폰을 바꾸거나 브라우저 데이터를 지우기 전에 해 두세요.'),
    el('div', { class: 'setting-name' }, '📲 코드 · QR로 옮기기'),
    el('p', { class: 'setting-desc move-step' }, '① 지금 기록이 있는 기기에서'),
    el('button', { class: 'more-games', onclick: makeCode }, el('span', {}, '🔢 옮기기 코드 만들기'), el('span', {}, '›')),
    made,
    el('p', { class: 'setting-desc move-step' }, '② 새 기기에서 코드 넣기 (QR을 찍었다면 숫자가 이미 들어 있어요)'),
    el('div', { class: 'move-take' },
      codeInput,
      el('button', { class: 'pill-btn', onclick: takeCode }, '📥 불러오기')),
    el('p', { class: 'setting-desc move-note' }, '코드를 만들 때만 기록을 사이트에 24시간 맡겨요. 이름 · 연락처는 받지 않고, 받아 가면 바로 지워요. 📸 내 사진 카드와 🎙️ 녹음한 목소리는 서버로 보내지 않아서 코드로는 옮겨지지 않아요. 아래 파일로 옮겨 주세요.'),
    el('hr', { class: 'setting-sep' }),
    el('div', { class: 'setting-name' }, '📁 파일로 옮기기 (인터넷 없이 · 사진과 목소리까지)'),
    el('button', { class: 'more-games', onclick: save }, el('span', {}, '📤 기록 파일로 저장'), el('span', {}, '›')),
    el('button', { class: 'more-games', onclick: () => input.click() }, el('span', {}, '📥 파일에서 불러오기'), el('span', {}, '›')),
    el('p', { class: 'setting-desc move-note' }, '파일은 이 기기에만 저장되고 사이트로 보내지 않아요.'),
    input, status);
}
// 설정 탭의 기록 옮기기 칸으로 바로 감 (QR · 안내 카드에서)
function goBackup() {
  showHome('settings');
  requestAnimationFrame(() => {
    const panel = document.getElementById('backup');
    panel?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    panel?.querySelector('.move-input')?.value && panel.querySelector('.move-take .pill-btn')?.focus();
  });
}

// 놀이를 10번 넘게 했는데 아직 기록을 옮겨 둔 적이 없으면, 결과 화면에서 한 번만 알려 줌
function backupNudge() {
  if (store.get('backupNudged', false) || store.get('backupDone', null)) return null;
  if (store.get(SESSIONS_KEY, []).length < 10) return null;
  store.set('backupNudged', dateKey(new Date()));
  sendLog({ t: 'result', game: 'backup', page: 'nudge' });
  return el('div', { class: 'backup-nudge pop' },
    el('b', {}, '💾 기록을 안전하게 보관하세요'),
    el('span', {}, '기록과 칭찬 스티커는 이 기기에만 있어서, 휴대폰을 바꾸거나 브라우저 데이터를 지우면 사라져요. 옮기기 코드나 파일로 미리 보관해 두세요.'),
    settings.parentLock
      ? el('small', {}, '설정 → 💾 기록 옮기기')
      : el('button', { class: 'pill-btn', onclick: () => { sendLog({ t: 'result', game: 'backup', page: 'nudge-go' }); goBackup(); } }, '기록 옮기기 열기'));
}

/* ---------- 화면: 소개 · 사용 방법 ---------- */
// 만든 원칙 (실제로 사이트에 들어간 기능만 적음)
const PRINCIPLES = [
  { icon: '🔍', title: '한눈에 구분되는 큰 그림', text: '색과 모양이 확실히 다른 그림만 크게 보여 줘요. 비슷해서 헷갈리는 그림은 함께 나오지 않아요.' },
  { icon: '🔊', title: '소리로 읽어 주는 문제', text: '글을 몰라도 할 수 있도록 문제를 읽어 줘요. 🔊 버튼으로 몇 번이고 다시 들을 수 있어요.' },
  { icon: '💡', title: '틀려도 괜찮아요', text: '틀리면 정답이 반짝이고 직접 눌러서 끝내요. 실패로 끝나지 않고 맞힌 경험이 쌓여요.' },
  { icon: '📋', title: '미리 아는 순서', text: '오늘 할 놀이를 일정표로 먼저 보여 주고, 하나 끝날 때마다 ✔ 표시해요.' },
  { icon: '⏱️', title: '하루 5분, 매일 조금씩', text: '오늘의 학습은 10문제예요. 날마다 놀이가 골고루 바뀌어서 여러 능력을 고르게 연습해요.' },
];

const HOWTO_STEPS = [
  { icon: '🎚️', title: '난이도 고르기', text: '처음이면 오늘 탭의 ‘🧪 우리 아이 난이도 알아보기’로 알맞은 단계를 찾아 보세요. 기록 탭에 ‘다음 단계를 해 볼 때예요’가 나오면(서로 다른 날 2번 연속 80% 이상) 한 단계 올려 보세요.' },
  { icon: '📅', title: '오늘의 학습 시작', text: '‘오늘의 학습’을 누르면 일정표가 나와요. ‘🎁 다 하면 뭐 할까?’로 끝나고 할 일을 먼저 골라 두면 시작하기 쉬워요.' },
  { icon: '👆', title: '문제 풀기', text: '그림을 눌러 답해요. 🔊는 다시 듣기, ‘패스’는 넘어가기예요. 틀리면 반짝이는 정답을 눌러 끝내요.' },
  { icon: '⭐', title: '결과와 칭찬 스티커', text: '끝나면 문제마다 결과가 나와요. 오늘의 학습을 처음 끝낸 날마다 칭찬 스티커를 받고, 10개 모으면 쑥쑥이가 자라요.' },
  { icon: '🧩', title: '놀이 골라 하기', text: '놀이 탭에서 영역별로 원하는 놀이를 골라 할 수 있어요. ‘🖨️ 종이 학습지’로 인쇄해서 연필로 할 수도 있어요.' },
  { icon: '🗣️', title: '말하기 카드', text: '아래 ‘말하기’ 메뉴에서 그림을 누르면 “물 주세요”, “도와주세요”를 대신 말해 줘요.' },
  { icon: '🧰', title: '생활 도우미', text: '그림 이야기(병원 · 미용실 등 미리 보기), 먼저 · 다음 보드, 숨 쉬기를 생활 속에서 써 보세요.' },
  { icon: '📊', title: '기록 확인', text: '기록 탭에서 놀이별 결과를 보고, ‘📋 기록 한 장’은 선생님께 보여 드릴 수 있게 인쇄 · 저장할 수 있어요.' },
  { icon: '💬', title: '의견 남기기', text: '있었으면 하는 놀이나 불편한 점은 의견 게시판에 남겨 주세요. 하나하나 읽고 고쳐 나가요.' },
];

const PARENT_TIPS = [
  '아이 옆에 앉아 함께 해 주세요. 그림 이름을 소리 내어 말해 주면 더 좋아요.',
  '맞혔을 때뿐 아니라 끝까지 해 본 것도 칭찬해 주세요.',
  '매일 비슷한 시간에 하면 아이가 순서를 예상하기 쉬워요.',
  '힘들어하면 바로 멈추세요. 오늘의 학습은 다음에 다시 열어도 같은 문제가 나와요.',
  '소리에 예민하면 설정에서 소리를 끌 수 있어요.',
];

function guideAbout() {
  return [
    el('section', { class: 'guide-hero' },
      el('div', { class: 'guide-hero-icon' }, '🌱'),
      el('h2', {}, '쑥쑥 생각놀이는'),
      el('p', {}, '또래보다 천천히 배우는 아이가 집에서 놀이하듯 기초 인지를 연습하는 무료 학습 놀이예요. 짧고 쉬운 문제를 매일 조금씩, 아이의 속도에 맞춰 해요.')),
    el('section', { class: 'panel intro-video' },
      el('h2', { class: 'panel-title' }, '🎬 30초 만에 둘러보기'),
      // 눌러야 받기 시작함 (데이터 아끼기). 영상은 운영자가 만든 소개 영상(H.264로 바꿔 어느 기기에서나 재생)
      el('video', { src: 'media/intro.mp4?v=5', poster: 'media/intro-poster.jpg?v=2', controls: true, playsinline: true, preload: 'none' })),
    el('section', { class: 'panel' },
      el('h2', { class: 'panel-title' }, '이렇게 만들었어요'),
      el('ul', { class: 'feature-list' }, PRINCIPLES.map((p) => el('li', {},
        el('span', { class: 'feature-icon' }, p.icon),
        el('div', {}, el('b', {}, p.title), el('span', {}, p.text)))))),
    el('section', { class: 'panel' },
      el('h2', { class: 'panel-title' }, `놀이 ${GAMES.length}가지, ${CATEGORIES.length}가지 영역`),
      CATEGORIES.map((c) => el('div', { class: 'guide-cat' },
        el('div', { class: 'guide-cat-name' }, `${c.icon} ${c.name}`, el('small', {}, c.desc)),
        el('div', { class: 'guide-cat-games' }, c.games.map((g) => el('span', { style: `--c:${g.color}` }, `${g.icon} ${g.title}`)))))),
    el('section', { class: 'panel note-panel' },
      el('h2', { class: 'panel-title' }, '꼭 알아 두세요'),
      el('ul', { class: 'guide-list' },
        el('li', {}, '쑥쑥 생각놀이는 집에서 하는 연습 도구예요. 진단이나 치료를 대신하지 않아요.'),
        el('li', {}, '아이를 맡고 계신 치료사 · 특수교사 선생님과 목표를 함께 정하면 더 좋아요.'),
        el('li', {}, '로그인이 없어요. 아이의 학습 기록(맞힌 문제 · 달력)은 이 기기의 브라우저에 저장돼요. 사이트에는 이름 없이 놀이를 시작 · 끝냈는지 같은 이용 통계만 남아요. 휴대폰을 바꿀 때는 설정의 ‘💾 기록 옮기기’로 옮겨 주세요.'),
        el('li', {}, '사이트 운영을 위해 접속 정보(접속 시간 · IP 주소 · 기기 종류)를 모아요. ',
          el('a', { href: 'privacy.html', target: '_blank', rel: 'noopener' }, '개인정보처리방침 보기')),
        el('li', {}, '무료인지, 기록은 어디에 저장되는지 등 궁금한 점은 ',
          el('a', { href: 'faq.html' }, '자주 묻는 질문'), '에 모아 두었어요.'),
        el('li', {}, '실사 사진은 누구나 무료로 쓸 수 있는 사진(CC0 · 퍼블릭 도메인, 일부 사진은 출처 표시 조건)과 쑥쑥 생각놀이가 AI로 만든 사진이에요. ',
          el('a', { href: 'https://github.com/lshbonita1/kids-thinking-play/blob/main/photos/CREDITS.md', target: '_blank', rel: 'noopener' }, '사진 출처 보기')))),
  ];
}

function guideHowto() {
  return [
    el('section', { class: 'panel' },
      el('h2', { class: 'panel-title' }, '이렇게 해요'),
      el('ol', { class: 'step-list' }, HOWTO_STEPS.map((st, k) => el('li', {},
        el('span', { class: 'step-num' }, String(k + 1)),
        el('span', { class: 'feature-icon' }, st.icon),
        el('div', {}, el('b', {}, st.title), el('span', {}, st.text)))))),
    el('section', { class: 'panel' },
      el('h2', { class: 'panel-title' }, '👪 보호자 도움말'),
      el('ul', { class: 'guide-list' }, PARENT_TIPS.map((t) => el('li', {}, t)))),
    el('section', { class: 'panel' },
      el('h2', { class: 'panel-title' }, '📱 휴대폰 홈 화면에 추가하기'),
      el('p', { class: 'guide-p' }, '앱처럼 아이콘을 눌러 바로 열 수 있어요.'),
      el('ul', { class: 'guide-list' },
        el('li', {}, '아이폰(사파리): 아래 공유 버튼 → ‘홈 화면에 추가’'),
        el('li', {}, '안드로이드(크롬): 오른쪽 위 ⋮ → ‘홈 화면에 추가’'))),
    el('button', { class: 'btn-main', onclick: () => { store.set('homeTab', 'today'); showHome('today'); } }, '📅 오늘의 학습 하러 가기'),
  ];
}

function showGuide(section) {
  stopSpeak();
  const tabs = [{ id: 'about', name: '소개' }, { id: 'howto', name: '사용 방법' }];
  mount(el('div', { class: 'screen guide' },
    el('header', { class: 'guide-top' },
      el('button', { class: 'icon-btn', 'aria-label': '돌아가기', onclick: () => showHome() }, '←'),
      el('h1', {}, '쑥쑥 생각놀이 안내')),
    el('div', { class: 'level-seg range-seg', role: 'tablist' },
      tabs.map((t) => el('button', {
        class: `seg${t.id === section ? ' on' : ''}`,
        role: 'tab',
        'aria-selected': String(t.id === section),
        onclick: () => showGuide(t.id),
      }, t.name))),
    ...(section === 'howto' ? guideHowto() : guideAbout()),
  ));
}

function tabBar(current) {
  return el('nav', { class: 'tab-bar', 'aria-label': '메뉴' },
    HOME_TABS.map((t) => {
      const locked = settings.parentLock && (t.id === 'records' || t.id === 'settings') && t.id !== current;
      const btn = el('button', {
        class: `tab-btn${t.id === current ? ' on' : ''}`,
        'aria-current': t.id === current ? 'page' : null,
      }, el('span', { class: 'tab-icon' }, locked ? '🔒' : t.icon), el('span', {}, t.name));
      return locked ? holdButton(btn, () => showHome(t.id)) : (btn.addEventListener('click', () => showHome(t.id)), btn);
    }));
}

function showHome(tab) {
  stopSpeak();
  // 버튼에서 바로 불리면 이벤트가 넘어오므로, 글자가 아니면 마지막으로 본 탭으로
  if (typeof tab !== 'string' || !HOME_TABS.some((t) => t.id === tab)) tab = store.get('homeTab', 'today');
  store.set('homeTab', tab);
  const content = { today: todayTab, games: gamesTab, talk: talkTab, records: recordsTab, settings: settingsTab }[tab]();
  mount(el('div', { class: 'screen home' }, ...content, tabBar(tab)));
}

/* ---------- 말하기 카드 (그림을 누르면 대신 말해 줌) ---------- */
// 말이 아직 어려운 아이가 그림을 눌러 하고 싶은 말을 전하는 도구 (설정에서 소리를 꺼도 말함)
const TALK_GROUPS = [
  { name: '필요해요', color: '#dbeefd', cards: [['💧', '물 주세요'], ['🍚', '밥 주세요'], ['🍪', '간식 주세요'], ['🚽', '화장실 가고 싶어요'], ['😴', '졸려요']] },
  { name: '부탁해요', color: '#fdeccf', cards: [['🤗', '안아 주세요'], ['🛋️', '쉬고 싶어요'], ['⏳', '기다려 주세요'], ['👀', '보여 주세요'], ['🧑‍🤝‍🧑', '같이 해요']] },
  { name: '내 기분', color: '#fde2e2', cards: [['😄', '좋아요'], ['😨', '무서워요'], ['🤕', '아파요'], ['😢', '슬퍼요'], ['😠', '화나요']] },
  { name: '하고 싶어요', color: '#e3f3e6', cards: [['⚽', '공놀이 하고 싶어요'], ['📚', '책 읽고 싶어요'], ['🛝', '놀이터 가고 싶어요'], ['🎵', '노래 듣고 싶어요'], ['🏠', '집에 가고 싶어요']] },
];

// 어디서나 자주 쓰는 핵심 낱말: 손이 위치를 기억하도록 늘 같은 자리 · 같은 순서에 둠 (보완대체의사소통 원칙)
// 핵심 말 보드: 처음 말을 트는 아이용 6개. 순서 · 자리를 절대 바꾸지 않음 (손이 자리를 기억하게)
const TALK_CORE_BOARD = [['➕', '더'], ['✋', '그만'], ['🙏', '주세요'], ['🙅', '싫어요'], ['🤲', '도와주세요'], ['🚽', '화장실']];
const TALK_CORE = [['➕', '더'], ['✋', '그만'], ['🙏', '도와줘요'], ['🙅', '싫어요'], ['👉', '이거요'], ['🏁', '다 했어요']];

// 문장 만들기 낱말 카드: 누구 · 무엇 · 어떻게 (동작 낱말은 누른 순서와 상관없이 문장 끝으로)
const BUILD_GROUPS = [
  { id: 'who', name: '🙋 누구', color: '#fde2e2', cards: [['🙋', '나'], ['👩', '엄마'], ['👨', '아빠'], ['🧑‍🏫', '선생님'], ['🧒', '친구']] },
  { id: 'what', name: '🍪 무엇', color: '#dbeefd', cards: [['💧', '물'], ['🍚', '밥'], ['🍪', '과자'], ['🍌', '바나나'], ['🥛', '우유'], ['⚽', '공'], ['📚', '책'], ['🧸', '인형'], ['🛝', '놀이터'], ['🚽', '화장실']] },
  { id: 'more', name: '➕ 더하기', color: '#fff1c9', cards: [['➕', '더'], ['🔁', '또'], ['🤝', '같이']] },
  { id: 'act', name: '🏃 어떻게', color: '#e3f3e6', cards: [['🙏', '주세요'], ['🍽️', '먹고 싶어요'], ['🎈', '놀고 싶어요'], ['🚶', '가고 싶어요'], ['👀', '보고 싶어요'], ['🙅', '싫어요'], ['✋', '그만해요'], ['🤗', '안아 주세요']] },
];
const BUILD_MAX = 4;

// 만든 문장은 화면을 나갔다 와도 · 새로고침해도 남음 (사진 카드는 id로 기억했다가 지금 사진으로 다시 붙임)
const BUILD_KEY = 'talkSentence';
function sentenceBuilder(onSay = () => {}) {
  const mineNow = [...talkCustomList(), ...familyList()];
  const picked = store.get(BUILD_KEY, []).flatMap((w) => {
    if (!w.mine) return [w];
    const c = mineNow.find((m) => m.id === w.mine);
    return c ? [{ ...w, text: c.name, img: c.img }] : [];
  }).slice(-BUILD_MAX);
  const keep = () => store.set(BUILD_KEY, picked.map(({ icon, text, act, mine }) => ({ icon, text, act, mine })));
  const strip = el('div', { class: 'build-strip', 'aria-live': 'polite' });
  const sentence = () => {
    // 누른 차례를 지키되 '주세요 · 싫어요' 같은 동작 낱말은 끝으로 (과자 + 주세요 → "과자 주세요")
    const acts = picked.filter((w) => w.act);
    return [...picked.filter((w) => !w.act), ...acts].map((w) => w.text).join(' ');
  };
  const draw = () => {
    strip.replaceChildren(...(picked.length
      ? picked.map((w) => el('span', { class: 'build-chip' }, el('span', { class: 'build-chip-icon' }, w.img ? el('img', { class: 'build-chip-img', src: w.img, alt: '' }) : w.icon), el('b', {}, w.text)))
      : [el('span', { class: 'talk-said-hint' }, '카드를 차례로 눌러 문장을 만들어요')]));
    playBtn.disabled = !picked.length;
    keep();
  };
  const playBtn = el('button', { class: 'btn-main build-play', onclick: () => { if (picked.length) { speak(sentence(), true); onSay(sentence()); } } }, '▶ 말하기');
  const add = (icon, text, act, node, mine = null) => {
    if (picked.length >= BUILD_MAX) picked.shift();
    picked.push({ icon, text, act, img: mine?.img, mine: mine?.id });
    if (mine) logCardPlay(mine.id, !!mine.voice);
    if (mine?.voice) playVoice(mine.voice, text); else speak(text, true);
    onSay(text);
    node.classList.remove('pop');
    void node.offsetWidth;
    node.classList.add('pop');
    draw();
  };
  const card = ([icon, text], color, act) => {
    const node = el('button', { class: 'talk-card', style: `--c:${color}`, onclick: () => add(icon, text, act, node) },
      el('span', { class: 'talk-icon' }, icon), el('span', { class: 'talk-text' }, text));
    return node;
  };
  // 보호자가 만든 사진 카드 (우리 사진 · 우리 집 말하기 카드): 문장 만들기에서도 맨 앞에
  const mine = [...talkCustomList(), ...familyList()];
  const mineCard = (c) => {
    const node = el('button', { class: `talk-card photo${c.voice ? ' voiced' : ''}`, style: '--c:#fff3c4', onclick: () => add('', c.name, false, node, c) },
      el('img', { class: 'talk-photo', src: c.img, alt: '' }), el('span', { class: 'talk-text' }, c.voice ? `🎙️ ${c.name}` : c.name));
    return node;
  };
  draw();
  return [
    el('div', { class: 'build-box' },
      strip,
      el('div', { class: 'build-actions' },
        el('button', { class: 'btn-main alt', onclick: () => { picked.pop(); draw(); } }, '⌫ 하나 지우기'),
        el('button', { class: 'btn-main alt', onclick: () => { picked.length = 0; draw(); } }, '🗑️ 처음부터'),
        playBtn)),
    settings.tips ? el('p', { class: 'talk-tip' }, '👪 처음엔 [과자]+[주세요]처럼 두 장부터 해요. 아이가 한 장만 눌러도 "과자 주세요" 하고 이어서 말해 주세요.') : null,
    el('section', { class: 'talk-group' },
      el('h2', {}, '⭐ 우리 집 카드'),
      el('div', { class: 'talk-grid' }, mine.map(mineCard),
        el('button', { class: 'talk-card add', style: '--c:#fffaf0', onclick: showTalkCardEditor }, el('span', { class: 'talk-icon' }, '➕'), el('span', { class: 'talk-text' }, '사진으로 카드 만들기')))),
    ...BUILD_GROUPS.map((g) => el('section', { class: 'talk-group' },
      el('h2', {}, g.name),
      el('div', { class: 'talk-grid' }, g.cards.map((c) => card(c, g.color, g.id === 'act'))))),
  ];
}

// 홈 화면에 추가해 두면 밖에서도 바로 꺼내 말할 수 있다는 안내 (이미 앱처럼 열었으면 안 보임)
function talkInstallNote() {
  if (isStandalone()) return null;
  return el('div', { class: 'talk-install' },
    el('span', {}, '📲 홈 화면에 추가해 두면 밖에서도 바로 눌러서 말할 수 있어요'),
    el('button', { class: 'pill-btn', onclick: installApp }, '홈 추가'));
}

function talkTab() {
  const mode = store.get('talkMode', 'one');
  const modeSeg = el('div', { class: 'level-seg talk-mode', role: 'radiogroup', 'aria-label': '말하기 방식' },
    [['core', '⭐ 핵심 말'], ['one', '💬 한 장씩'], ['build', '🧩 문장 만들기']].map(([v, name]) => el('button', {
      class: `seg${v === mode ? ' on' : ''}`, role: 'radio', 'aria-checked': String(v === mode),
      onclick: () => { store.set('talkMode', v); showHome('talk'); },
    }, el('span', { class: 'seg-name' }, name))));
  const waitTip = settings.coach ? el('p', { class: 'talk-wait-tip' }, `👪 ${WAIT_TIP}`) : null;
  // 카드를 누르면 그 낱말로 부모 한 문장 (따라 말하기 + 3초 기다리기)
  const coachTalk = (text) => { if (waitTip) waitTip.textContent = `👪 "${text}" 하고 한 번 더 말해 주고, 아이가 따라 할 때까지 3초 기다려 주세요.`; };
  if (mode === 'build') return [...tabHeader('말하기', '낱말 카드를 이어 문장으로 말해요'), talkInstallNote(), modeSeg, waitTip, ...sentenceBuilder(coachTalk).filter(Boolean), helperCard(), cardbookCard('talk')];
  const said = el('div', { class: 'talk-said', 'aria-live': 'polite' }, el('span', { class: 'talk-said-hint' }, '그림을 누르면 말해 줘요'));
  const say = (icon, text, node, voice = null) => {
    if (voice) playVoice(voice, text); else speak(text, true);
    coachTalk(text);
    said.replaceChildren(el('span', { class: 'talk-said-icon' }, icon), el('b', {}, text));
    node.classList.remove('pop');
    void node.offsetWidth;
    node.classList.add('pop');
  };
  const card = ([icon, text], color, cls = '') => {
    const node = el('button', { class: `talk-card ${cls}`, style: `--c:${color}`, onclick: () => say(icon, text, node) },
      el('span', { class: 'talk-icon' }, icon), el('span', { class: 'talk-text' }, text));
    return node;
  };
  if (mode === 'core') {
    return [
      ...tabHeader('말하기', '가장 많이 쓰는 말 6개예요'),
      talkInstallNote(),
      modeSeg,
      waitTip,
      said,
      el('div', { class: 'talk-board' }, TALK_CORE_BOARD.map((c) => card(c, '#fff1c9', 'board'))),
      settings.tips ? el('p', { class: 'talk-tip' }, '👪 보호자가 먼저 카드를 눌러 말해 보여 주세요. 6개는 늘 같은 자리에 있어요. 익숙해지면 ‘💬 한 장씩’으로 넓혀 가요.') : null,
      cardbookCard('talk'),
    ];
  }
  return [
    ...tabHeader('말하기', '하고 싶은 말을 그림으로 눌러요'),
    talkInstallNote(),
    modeSeg,
    waitTip,
    said,
    el('div', { class: 'talk-yesno' }, card(['👍', '네'], '#d5f0dc', 'big'), card(['👎', '아니요'], '#fbdcdc', 'big')),
    el('section', { class: 'talk-group talk-core' },
      el('h2', {}, '📌 자주 쓰는 말'),
      el('div', { class: 'talk-grid' }, TALK_CORE.map((c) => card(c, '#fff1c9'))),
      settings.tips ? el('p', { class: 'talk-tip' }, '👪 보호자가 먼저 카드를 눌러 보여 주세요. "더?" 하며 카드를 함께 누르면 아이가 따라 하기 쉬워요. 이 줄은 늘 같은 자리에 있어요.') : null),
    el('section', { class: 'talk-group' },
      el('h2', {}, '⭐ 우리 집 카드'),
      el('div', { class: 'talk-grid' },
        [...talkCustomList(), ...familyList()].map((c) => {
          const node = el('button', {
            class: `talk-card photo${c.voice ? ' voiced' : ''}`, style: '--c:#fff3c4',
            onclick: () => { logCardPlay(c.id, !!c.voice); say(el('img', { class: 'talk-said-img', src: c.img, alt: '' }), c.name, node, c.voice); },
          },
            el('img', { class: 'talk-photo', src: c.img, alt: '' }), el('span', { class: 'talk-text' }, c.voice ? `🎙️ ${c.name}` : c.name));
          return node;
        }),
        el('button', { class: 'talk-card add', style: '--c:#fffaf0', onclick: showTalkCardEditor }, el('span', { class: 'talk-icon' }, '➕'), el('span', { class: 'talk-text' }, '사진으로 카드 만들기')))),
    ...TALK_GROUPS.map((g) => el('section', { class: 'talk-group' },
      el('h2', {}, g.name),
      el('div', { class: 'talk-grid' }, g.cards.map((c) => card(c, g.color))))),
    helperCard(),
    cardbookCard('talk'),
  ];
}

/* ---------- 생활 도우미: 그림 이야기 · 먼저 다음 · 숨 쉬기 ---------- */
// folded: 오늘 탭에서는 한 줄로 접어 두고 누르면 펼침 (말하기 탭에는 펼친 채로 있어서 첫 화면을 가볍게)
function helperCard(folded = false) {
  const grid = el('div', { class: 'helper-grid' },
      el('button', { class: 'helper-btn', style: '--c:#fdeccf', onclick: () => showStories() }, el('span', {}, '📖'), el('b', {}, '그림 이야기')),
      el('button', { class: 'helper-btn', style: '--c:#dbeefd', onclick: showFirstThen }, el('span', {}, '➡️'), el('b', {}, '먼저 · 다음')),
      el('button', { class: 'helper-btn', style: '--c:#e3f3e6', onclick: showBreathing }, el('span', {}, '🎈'), el('b', {}, '숨 쉬기')),
      el('button', { class: 'helper-btn', style: '--c:#fde2e2', onclick: showRewardPicker }, el('span', {}, '🎁'), el('b', {}, '다 하면 뭐 할까?')),
      el('button', { class: 'helper-btn', style: '--c:#e8e1f6', onclick: showReport }, el('span', {}, '📋'), el('b', {}, '기록 한 장')),
      el('button', { class: 'helper-btn', style: '--c:#f5ecd3', onclick: () => showWorksheets() }, el('span', {}, '🖨️'), el('b', {}, '종이 학습지')));
  if (folded) {
    return el('details', { class: 'helper-card folded' },
      el('summary', {}, el('b', {}, '🧰 생활 도우미'), el('span', {}, '그림 이야기 · 먼저 · 다음 · 숨 쉬기 · 학습지')),
      grid);
  }
  return el('section', { class: 'helper-card' }, el('h2', {}, '🧰 생활 도우미'), grid);
}

function toolScreen(title, ...kids) {
  stopSpeak();
  return mount(el('div', { class: 'screen guide tool' },
    el('header', { class: 'guide-top' },
      el('button', { class: 'icon-btn', 'aria-label': '돌아가기', onclick: () => showHome() }, '←'),
      el('h1', {}, title)),
    ...kids));
}

// 처음 가 보는 곳 · 지켜야 할 일을 미리 그림으로 보여 주는 짧은 이야기 (묶음별)
const STORY_GROUPS = [
  { name: '생활 습관', stories: [
    { icon: '🚽', title: '화장실에 가요', pages: [
      ['🚽', '쉬가 마려운 느낌이 들면 화장실에 갈 시간이에요.'],
      ['👖', '나는 바지를 내리고 변기에 앉을 수 있어요.'],
      ['🧻', '다 하면 휴지로 닦아요.'],
      ['💦', '물을 내리면 쏴아 소리가 나요. 소리는 금방 멈춰요.'],
      ['🧼', '손을 씻으면 손이 깨끗해져요.'],
      ['😊', '혼자 화장실에 다녀오면 엄마 아빠가 기뻐해요.'],
    ] },
    { icon: '🧴', title: '머리를 감아요', pages: [
      ['🛁', '목욕할 때 머리도 감아요. 머리가 깨끗해지면 기분이 좋아요.'],
      ['🙈', '고개를 숙이고 눈을 꼭 감으면 물이 눈에 덜 들어가요.'],
      ['🫧', '거품을 보글보글 묻혀요. 조금 간지러울 수 있어요.'],
      ['🚿', '물로 쏴아 헹궈요. 보통 금방 끝나요.'],
      ['🙋', '물이 싫으면 "잠깐만요" 하고 말해 볼 수 있어요.'],
      ['😊', '수건으로 닦으면 머리가 보송보송해져요.'],
    ] },
    { icon: '✂️', title: '손톱을 깎아요', pages: [
      ['🖐️', '손톱은 조금씩 자라요. 길어지면 깎아요.'],
      ['🪑', '나는 엄마 아빠 무릎에 앉을 수 있어요.'],
      ['✂️', '똑똑 소리가 나요. 손톱은 깎아도 보통 아프지 않아요.'],
      ['🔟', '손가락 열 개를 하나씩 깎아요. 하나, 둘, 셋 세어 볼 수 있어요.'],
      ['✨', '손톱이 깔끔해지면 엄마 아빠가 "잘했어" 해 줘요.'],
    ] },
    { icon: '👕', title: '옷을 입어요', pages: [
      ['👕', '아침에 일어나면 옷을 갈아입어요.'],
      ['🙆', '윗옷 구멍에 머리를 쏙 넣어요.'],
      ['💪', '팔을 하나씩 쏙쏙 넣어요.'],
      ['👖', '바지에 다리를 하나씩 넣어요. 어려우면 "도와주세요" 할 수 있어요.'],
      ['🧦', '양말까지 신으면 다 입었어요.'],
      ['🌟', '혼자 입어 보면 나도 기분이 뿌듯해요.'],
    ] },
    { icon: '🌙', title: '잠자기 전에', pages: [
      ['🌙', '밤이 되면 밖이 깜깜해져요. 잘 준비를 할 시간이에요.'],
      ['🪥', '이를 닦아요.'],
      ['👚', '잠옷으로 갈아입어요. 잠옷은 부드럽고 편해요.'],
      ['📖', '엄마 아빠와 책을 한 권 읽을 수 있어요.'],
      ['😴', '불을 끄고 눈을 감아요. 자고 나면 아침이 와요.'],
    ] },
  ] },
  { name: '밖에 나가요', stories: [
    { icon: '🏫', title: '어린이집에 가요', pages: [
      ['🎒', '아침이 되면 가방을 메고 어린이집에 가요.'],
      ['👋', '엄마 아빠와 "안녕" 인사해요. 헤어질 때 조금 슬플 수 있어요.'],
      ['🧑‍🏫', '선생님과 친구들이 나를 반갑게 맞아 줘요.'],
      ['🧸', '어린이집에서 친구들과 놀고, 밥도 먹어요.'],
      ['🤗', '놀고 나면 엄마 아빠가 다시 데리러 와요.'],
      ['😊', '엄마 아빠는 어린이집 이야기를 듣는 것을 좋아해요.'],
    ] },
    { icon: '🚌', title: '버스를 타요', pages: [
      ['🚏', '버스는 정류장에서 기다려요. 조금 기다려야 할 때도 있어요.'],
      ['🚌', '버스가 오면 사람들이 차례대로 타요.'],
      ['💺', '나는 자리에 앉거나 손잡이를 꼭 잡을 수 있어요.'],
      ['🤫', '버스에는 사람이 많아서 작은 목소리로 말하면 모두 편해요.'],
      ['🔔', '내릴 곳이 가까워지면 벨을 눌러요. 띵동 소리가 나요.'],
    ] },
    { icon: '🛗', title: '엘리베이터를 타요', pages: [
      ['🛗', '엘리베이터는 위아래 층으로 데려다주는 작은 방이에요.'],
      ['🔘', '버튼을 누르고 문이 열릴 때까지 기다려요.'],
      ['🚪', '문이 열리면 안으로 들어가요.'],
      ['🧍', '문에서 조금 떨어져 서 있으면 안전해요.'],
      ['🔢', '가고 싶은 층 숫자를 눌러 볼 수 있어요.'],
      ['👋', '문이 열리면 내려요. 도착했어요!'],
    ] },
    { icon: '🚦', title: '찻길을 건너요', pages: [
      ['🚦', '찻길에는 자동차가 빠르게 다녀요. 그래서 횡단보도에서 건너요.'],
      ['🤝', '찻길을 건널 때는 엄마 아빠 손을 꼭 잡아요.'],
      ['🔴', '빨간 불이면 자동차가 지나가요. 멈춰서 기다려요.'],
      ['🟢', '초록 불이 켜지면 건널 수 있어요.'],
      ['👀', '차가 오는지 왼쪽, 오른쪽을 함께 봐요.'],
      ['😊', '안전하게 건너면 엄마 아빠가 안심해요.'],
    ] },
    { icon: '💉', title: '예방주사를 맞아요', pages: [
      ['🏥', '예방주사는 아프지 않고 튼튼하게 지내도록 도와줘요.'],
      ['👕', '간호사 선생님이 소매를 걷고 팔을 볼 거예요.'],
      ['😮‍💨', '나는 숨을 크게 쉬어 볼 수 있어요. 하나, 둘, 셋!'],
      ['🩹', '주사는 따끔해요. 따끔한 느낌은 금방 지나가요. 밴드를 붙여요.'],
      ['😢', '울어도 괜찮아요. 엄마 아빠가 옆에 있어요.'],
      ['🏅', '주사를 다 맞으면 끝이에요.'],
    ] },
    { icon: '🏥', title: '병원에 가요', pages: [
      ['🤒', '몸이 아프면 병원에 가요. 의사 선생님이 낫도록 도와줘요.'],
      ['🪑', '병원에서는 이름을 부를 때까지 의자에 앉아 기다려요.'],
      ['🩺', '의사 선생님이 "아" 해 보래요. 나는 입을 크게 벌려 볼 수 있어요.'],
      ['👂', '선생님이 귀와 배를 살펴볼 수도 있어요. 보통 아프지 않아요.'],
      ['💊', '약을 먹으면 몸이 조금씩 나아져요.'],
      ['🌟', '진료가 끝나면 집에 가요.'],
    ] },
    { icon: '🦷', title: '치과에 가요', pages: [
      ['🦷', '치과는 이가 튼튼한지 봐 주는 곳이에요.'],
      ['🛋️', '치과에는 커다란 의자가 있어요. 의자가 천천히 눕혀져요.'],
      ['💡', '밝은 불이 켜져요. 눈을 감아도 괜찮아요.'],
      ['😮', '입을 "아" 크게 벌려요. 윙 하는 소리가 날 수 있어요.'],
      ['✋', '잠깐 쉬고 싶으면 손을 들어 볼 수 있어요.'],
      ['✨', '이가 반짝반짝 깨끗해지면 끝이에요.'],
    ] },
    { icon: '💇', title: '미용실에 가요', pages: [
      ['💇', '머리가 길면 미용실에 가서 잘라요.'],
      ['🪑', '의자에 앉아요. 가만히 있으면 미용사 선생님이 자르기 쉬워요.'],
      ['✂️', '가위가 싹둑싹둑 소리를 내요. 머리카락은 잘라도 아프지 않아요.'],
      ['🧣', '목에 머리카락이 붙으면 간지러울 수 있어요.'],
      ['💨', '드라이어가 윙 하고 따뜻한 바람을 불어요. 소리가 크면 귀를 막아도 돼요.'],
      ['🪞', '거울을 보면 머리가 짧고 깔끔해졌어요.'],
    ] },
    { icon: '🛒', title: '마트에 가요', pages: [
      ['🛒', '엄마 아빠랑 마트에 가요. 마트에는 물건이 아주 많아요.'],
      ['🤝', '사람이 많아서 손을 잡고 함께 걸으면 안전해요.'],
      ['🍎', '살 것을 카트에 담아요. 사고 싶은 것을 다 살 수는 없어요.'],
      ['💳', '계산대에서는 사람들이 차례를 기다려요.'],
      ['🏠', '다 사면 집으로 가요.'],
    ] },
  ] },
  { name: '마음 · 친구', stories: [
    { icon: '🛝', title: '차례를 기다려요', pages: [
      ['🛝', '미끄럼틀에 친구들이 줄을 서 있어요.'],
      ['🧍', '친구들도 미끄럼틀을 타고 싶어요. 나는 맨 뒤에 설 수 있어요.'],
      ['⏳', '기다리는 건 조금 힘들어요. 친구가 타는 것을 보며 기다려요.'],
      ['😄', '내 차례가 오면 신나게 타요.'],
      ['👏', '차례를 기다리면 친구들도 나와 함께 놀고 싶어해요.'],
    ] },
    { icon: '🧸', title: '함께 나눠 써요', pages: [
      ['🧸', '친구도 내 장난감을 갖고 놀고 싶어요.'],
      ['🗣️', '나는 "같이 놀자" 하고 말해 볼 수 있어요.'],
      ['🔄', '한 번은 내가, 한 번은 친구가 놀아요.'],
      ['🙋', '친구 것을 갖고 싶으면 "빌려줘" 하고 물어봐요. 친구가 "싫어" 할 때도 있어요.'],
      ['😊', '함께 놀면 친구가 기뻐해요. 나도 더 재미있어요.'],
    ] },
    { icon: '🔊', title: '큰 소리가 나면', pages: [
      ['🔊', '가끔 큰 소리가 나서 깜짝 놀랄 수 있어요.'],
      ['🙉', '소리가 너무 크면 귀를 손으로 막아도 괜찮아요.'],
      ['🗣️', '엄마 아빠에게 "시끄러워요" 하고 말해 볼 수 있어요.'],
      ['🎈', '풍선처럼 천천히 숨을 쉬면 몸이 편해져요.'],
      ['🌈', '큰 소리는 대부분 곧 멈춰요. 멈추면 다시 편안해져요.'],
    ] },
    { icon: '😢', title: '속상할 때', pages: [
      ['😢', '누구나 속상할 때가 있어요. 속상하면 눈물이 날 수 있어요.'],
      ['🗣️', '나는 "속상해요" 하고 말로 알려 볼 수 있어요.'],
      ['🤗', '엄마 아빠는 내가 속상한 걸 알면 도와주고 싶어해요.'],
      ['🎈', '숨을 천천히 쉬면 마음이 조금씩 가라앉아요.'],
      ['😊', '기분이 나아지면 다시 놀 수 있어요.'],
    ] },
  ] },
];
const STORIES = STORY_GROUPS.flatMap((g) => g.stories);

function showStories(story = null, page = 0) {
  if (!story) {
    toolScreen('그림 이야기',
      el('p', { class: 'sub' }, '처음 가는 곳, 지켜야 할 일을 미리 그림으로 봐요'),
      ...STORY_GROUPS.map((g) => el('section', { class: 'story-group' },
        el('h2', {}, g.name),
        el('div', { class: 'story-list' }, g.stories.map((st) =>
          el('button', { class: 'story-item', onclick: () => showStories(st, 0) }, el('span', {}, st.icon), el('b', {}, st.title)))))));
    return;
  }
  const [icon, text] = story.pages[page];
  const last = page === story.pages.length - 1;
  toolScreen(story.title,
    el('section', { class: 'story-page' },
      el('div', { class: 'story-scene pop' }, icon),
      el('p', { class: 'story-text' }, text),
      el('button', { class: 'speak-btn', 'aria-label': '다시 듣기', onclick: () => speakToggle(text) }, '🔊')),
    el('div', { class: 'story-dots' }, story.pages.map((_, k) => el('i', { class: k === page ? 'on' : '' }))),
    el('div', { class: 'btn-row' },
      el('button', { class: 'btn-main alt', disabled: page === 0, onclick: () => showStories(story, page - 1) }, '◀ 앞으로'),
      last
        ? el('button', { class: 'btn-main', onclick: () => showStories() }, '✅ 다 읽었어요')
        : el('button', { class: 'btn-main', onclick: () => showStories(story, page + 1) }, '다음 ▶')));
  speak(text);
}

// 먼저 할 일 → 다음에 할 일 (좋아하는 일을 '다음'에 두면 먼저 할 일을 하기 쉬워짐)
const FIRST_THEN_ITEMS = [
  ['🪥', '양치'], ['🍚', '밥 먹기'], ['👕', '옷 입기'], ['🛁', '목욕'], ['🚽', '화장실'], ['🧸', '장난감 정리'],
  ['🌱', '쑥쑥 놀이'], ['📚', '책 읽기'], ['🛝', '놀이터'], ['📺', '텔레비전'], ['🍪', '간식'], ['😴', '잠자기'],
];
const FIRST_THEN_TIMES = [0, 1, 3, 5];

function showFirstThen() {
  const saved = store.get('firstThen', { first: 0, then: 8, minutes: 0 });
  const st = { ...saved, slot: 'first', running: false, doneFirst: false, endAt: 0 };
  const box = (slot) => {
    const [icon, name] = FIRST_THEN_ITEMS[st[slot]];
    return el('button', {
      class: `ft-box${st.slot === slot && !st.running ? ' sel' : ''}${slot === 'first' && st.doneFirst ? ' done' : ''}${slot === 'then' && st.doneFirst ? ' now' : ''}`,
      onclick: () => { if (!st.running) { st.slot = slot; draw(); } },
    },
    el('span', { class: 'ft-label' }, slot === 'first' ? '먼저' : '다음'),
    el('span', { class: 'ft-icon' }, slot === 'first' && st.doneFirst ? '✅' : icon),
    el('b', {}, name),
    slot === 'first' && st.running && st.minutes ? el('span', { class: 'ft-timer' }) : null);
  };
  const root = el('div', { class: 'ft-wrap' });
  let tick = null;

  function say() {
    speak(`먼저 ${FIRST_THEN_ITEMS[st.first][1]}, 다음에 ${FIRST_THEN_ITEMS[st.then][1]}!`);
  }

  function draw() {
    const kids = [
      el('div', { class: 'ft-boards' }, box('first'), el('span', { class: 'ft-arrow' }, '➜'), box('then')),
    ];
    if (!st.running) {
      kids.push(
        el('p', { class: 'ft-help' }, `${st.slot === 'first' ? '먼저' : '다음'} 칸에 넣을 그림을 골라요`),
        el('div', { class: 'ft-pick' }, FIRST_THEN_ITEMS.map(([icon, name], k) =>
          el('button', { class: `ft-item${st[st.slot] === k ? ' on' : ''}`, onclick: () => {
            st[st.slot] = k;
            if (st.slot === 'first') st.slot = 'then';
            draw();
          } }, el('span', {}, icon), el('small', {}, name)))),
        el('div', { class: 'ft-times' }, el('span', {}, '⏱️ 먼저 할 시간'),
          FIRST_THEN_TIMES.map((m) => el('button', { class: `chip${st.minutes === m ? ' on' : ''}`, onclick: () => { st.minutes = m; draw(); } }, m ? `${m}분` : '없음'))),
        el('button', { class: 'btn-main', onclick: start }, '▶ 보여 주기'));
    } else {
      kids.push(st.doneFirst
        ? el('div', { class: 'btn-row' },
          el('button', { class: 'btn-main alt', onclick: () => { st.running = false; st.doneFirst = false; draw(); } }, '처음부터'))
        : el('div', { class: 'btn-row' },
          el('button', { class: 'btn-main alt', onclick: say }, '🔊 다시 말하기'),
          el('button', { class: 'btn-main', onclick: finishFirst }, '✅ 먼저 끝!')));
    }
    root.replaceChildren(...kids);
    updateTimer();
  }

  function start() {
    store.set('firstThen', { first: st.first, then: st.then, minutes: st.minutes });
    st.running = true;
    st.doneFirst = false;
    st.endAt = st.minutes ? Date.now() + st.minutes * 60000 : 0;
    draw();
    say();
    clearInterval(tick);
    if (st.minutes) tick = setInterval(updateTimer, 500);
  }

  function updateTimer() {
    const t = root.querySelector('.ft-timer');
    if (!root.isConnected && tick) { clearInterval(tick); return; }
    if (!t || !st.endAt) return;
    const left = Math.max(0, st.endAt - Date.now());
    t.style.setProperty('--p', `${(left / (st.minutes * 60000)) * 100}%`);
    t.textContent = `${Math.floor(left / 60000)}:${String(Math.ceil((left % 60000) / 1000) % 60).padStart(2, '0')}`;
    if (left === 0) {
      clearInterval(tick);
      st.endAt = 0;
      tone([660, 880, 660], 0.15);
      speak(`${FIRST_THEN_ITEMS[st.first][1]} 시간이 끝났어요`, true);
    }
  }

  function finishFirst() {
    clearInterval(tick);
    st.doneFirst = true;
    st.endAt = 0;
    draw();
    tone([523, 659, 784], 0.12);
    speak(`잘했어요! 이제 ${FIRST_THEN_ITEMS[st.then][1]}!`);
  }

  toolScreen('먼저 · 다음', root);
  draw();
}

// 풍선이 커지면 숨을 들이쉬고, 작아지면 내쉬어요 (4초씩, 5번)
function showBreathing() {
  const ROUNDS = 5;
  const PHASE = 4000;
  const ball = el('div', { class: 'breath-ball' }, '🎈');
  const word = el('div', { class: 'breath-word' }, '준비됐나요?');
  const count = el('div', { class: 'breath-count' }, range(1, ROUNDS).map(() => el('i')));
  const btn = el('button', { class: 'btn-main', onclick: start }, '▶ 시작하기');
  let timer = null;
  let n = 0;

  function step(phase) {
    if (!ball.isConnected) return;
    if (phase === 'in') {
      ball.className = 'breath-ball grow';
      word.textContent = '코로 숨을 들이쉬어요';
      speak('들이쉬고');
      timer = setTimeout(() => step('out'), PHASE);
    } else {
      ball.className = 'breath-ball shrink';
      word.textContent = '입으로 후 내쉬어요';
      speak('후 내쉬고');
      timer = setTimeout(() => {
        count.children[n]?.classList.add('on');
        if (++n < ROUNDS) step('in');
        else {
          ball.className = 'breath-ball';
          word.textContent = '잘했어요! 마음이 편안해졌어요 😊';
          speak('잘했어요. 마음이 편안해졌어요.');
          btn.textContent = '한 번 더 하기';
          btn.disabled = false;
        }
      }, PHASE);
    }
  }

  function start() {
    clearTimeout(timer);
    n = 0;
    [...count.children].forEach((c) => c.classList.remove('on'));
    btn.disabled = true;
    step('in');
  }

  toolScreen('숨 쉬기',
    el('p', { class: 'sub' }, '속상하거나 화날 때, 풍선과 함께 천천히 숨 쉬어요'),
    el('div', { class: 'breath-stage' }, ball), word, count, btn);
}

/* ---------- 의견 게시판 ('이런 놀이도 만들어 주세요') ---------- */
const FEEDBACK_KINDS = [['idea', '💡 놀이 제안'], ['issue', '🛠️ 불편한 점'], ['etc', '💌 칭찬 · 기타']];


function showFeedback() {
  let kind = 'idea';
  const kindRow = el('div', { class: 'fb-kinds' });
  const drawKinds = () => kindRow.replaceChildren(...FEEDBACK_KINDS.map(([id, name]) =>
    el('button', { class: `chip${kind === id ? ' on' : ''}`, onclick: () => { kind = id; drawKinds(); } }, name)));
  drawKinds();
  const message = el('textarea', { class: 'fb-message', maxlength: '500', rows: '4', placeholder: '예) 동물 소리 듣고 찾는 놀이가 있으면 좋겠어요' });
  const nickname = el('input', { class: 'fb-nick', maxlength: '12', placeholder: '닉네임 (안 써도 돼요)' });
  const status = el('p', { class: 'fb-status', role: 'status' });
  const send = el('button', { class: 'btn-main', onclick: submit }, '의견 남기기');
  const list = el('div', { class: 'fb-list' }, el('p', { class: 'muted' }, '불러오는 중이에요…'));

  async function submit() {
    if (message.value.trim().length < 2) {
      status.textContent = '의견을 두 글자 이상 적어 주세요.';
      message.focus();
      return;
    }
    send.disabled = true;
    status.textContent = '';
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, message: message.value, nickname: nickname.value, vid: visitorId() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '잠시 뒤 다시 해 주세요.');
      message.value = '';
      toast('고마워요! 의견이 잘 남겨졌어요 🌱');
      loadList();
    } catch (e) {
      status.textContent = e.message;
    } finally {
      send.disabled = false;
    }
  }

  async function loadList() {
    try {
      const res = await fetch('/api/feedback', { cache: 'no-store' });
      if (!res.ok) throw new Error();
      const { posts } = await res.json();
      list.replaceChildren(...(posts.length ? posts.map(feedbackPost) : [el('p', { class: 'muted' }, '아직 남겨진 의견이 없어요. 첫 의견을 남겨 주세요!')]));
    } catch {
      list.replaceChildren(el('p', { class: 'muted' }, '의견을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'));
    }
  }

  toolScreen('의견 게시판',
    el('p', { class: 'sub' }, '있었으면 하는 놀이, 불편한 점을 알려 주세요. 하나하나 읽고 고쳐 나갈게요.'),
    el('section', { class: 'fb-form' },
      kindRow, message, nickname,
      el('p', { class: 'fb-note' }, '🔒 아이 이름, 연락처 같은 개인정보는 적지 말아 주세요. 남긴 글은 모두가 볼 수 있어요.'),
      status, send),
    el('h2', { class: 'fb-title' }, '남겨 주신 의견'),
    list);
  loadList();
}

function feedbackPost(p) {
  const kindName = (FEEDBACK_KINDS.find(([id]) => id === p.kind) ?? FEEDBACK_KINDS[0])[1];
  const day = new Date(p.created_at).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
  return el('article', { class: 'fb-post' },
    el('div', { class: 'fb-post-head' },
      el('span', { class: `fb-kind ${p.kind}` }, kindName),
      el('span', { class: 'fb-who' }, `${p.nickname || '보호자'} · ${day}`)),
    el('p', { class: 'fb-text' }, p.message),
    p.admin_reply ? el('div', { class: 'fb-reply' }, el('b', {}, '🌱 만든 사람'), el('p', {}, p.admin_reply)) : null);
}

/* ---------- 다 하면 뭐 할까? (보상 고르기) ---------- */
// 오늘의 학습 전에 끝나고 할 좋아하는 일을 골라 두면 시작할 마음이 생김
const REWARDS = [
  ['🛝', '놀이터'], ['🍪', '간식'], ['📺', '영상 보기'], ['🫧', '비눗방울'],
  ['📚', '책 읽기'], ['🧸', '장난감 놀이'], ['🤗', '꼭 안아 주기'], ['🎵', '노래 부르기'],
];

function rewardToday() {
  const r = store.get('reward', null);
  return r && r.date === dateKey(new Date()) ? REWARDS[r.k] : null;
}

function rewardLine() {
  const r = rewardToday();
  return el('button', { class: `reward-line${r ? ' set' : ''}`, onclick: showRewardPicker },
    r ? [el('span', {}, '🎁 다 하면'), el('b', {}, `${r[0]} ${r[1]}`), el('small', {}, '바꾸기')] : [el('span', {}, '🎁 다 하면 뭐 할까?'), el('small', {}, '고르기 ›')]);
}

function showRewardPicker() {
  const now = store.get('reward', null);
  toolScreen('다 하면 뭐 할까?',
    el('p', { class: 'sub' }, '오늘의 학습을 다 하면 할 일을 아이와 함께 골라요'),
    el('div', { class: 'reward-grid' }, REWARDS.map(([icon, name], k) =>
      el('button', {
        class: `reward-item${now && now.date === dateKey(new Date()) && now.k === k ? ' on' : ''}`,
        onclick: () => {
          store.set('reward', { date: dateKey(new Date()), k });
          speak(`좋아요! 다 하면 ${name}!`);
          showHome('today');
        },
      }, el('span', {}, icon), el('b', {}, name)))));
}

/* ---------- 우리 아이 기록 한 장 (선생님께 보여 드리기) ---------- */
function showReport() {
  const DAYS = 30;
  const { perGame, activeDays } = statsSince(DAYS);
  const rows = GAMES.filter((g) => perGame[g.id] && totalOf(perGame[g.id]) > 0).map((g) => {
    const c = perGame[g.id];
    const n = totalOf(c);
    return { g, n, first: pct(c.first, n), retry: pct(c.retry, n) };
  }).sort((a, b) => b.n - a.n);
  const sum = rows.reduce((t, r) => ({ n: t.n + r.n, first: t.first + perGame[r.g.id].first }), { n: 0, first: 0 });
  // 3문제 이상 푼 놀이만 잘함 · 연습 필요로 나눔
  const enough = rows.filter((r) => r.n >= 3);
  const strong = [...enough].sort((a, b) => b.first - a.first).slice(0, 3).filter((r) => r.first >= 60);
  const weak = [...enough].sort((a, b) => a.first - b.first).slice(0, 3).filter((r) => r.first < 60);
  const test = store.get('levelTest', null);
  const from = daysAgo(DAYS - 1);
  const fmtDay = (d) => `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
  const names = (list) => (list.length ? list.map((r) => `${r.g.icon} ${r.g.title} (${r.first}%)`).join(', ') : '아직 판단하기 어려워요');

  toolScreen('우리 아이 기록',
    el('section', { class: 'report' },
      el('div', { class: 'report-head' },
        el('b', {}, '🌱 쑥쑥 생각놀이 학습 기록'),
        el('span', {}, `${fmtDay(from)} ~ ${fmtDay(new Date())} (최근 ${DAYS}일)`)),
      el('div', { class: 'stat-tiles' },
        el('div', { class: 'stat-tile' }, el('b', {}, `${activeDays.size}일`), el('span', {}, '학습한 날')),
        el('div', { class: 'stat-tile' }, el('b', {}, `${sum.n}개`), el('span', {}, '푼 문제')),
        el('div', { class: 'stat-tile' }, el('b', {}, sum.n ? `${pct(sum.first, sum.n)}%` : '-'), el('span', {}, '처음에 맞힘'))),
      el('dl', { class: 'report-facts' },
        el('dt', {}, '지금 난이도'), el('dd', {}, LEVELS[settings.level].name),
        el('dt', {}, '난이도 알아보기'), el('dd', {}, test ? `${LEVELS[test.level].name} 추천 (${test.date}, 보통 ${test.mid}/6 · 어려움 ${test.hard}/6)` : '아직 안 했어요'),
        el('dt', {}, '칭찬 스티커'), el('dd', {}, `${stickerCount()}개 (오늘의 학습 · 씨앗 키우기 정원 완성)`),
        el('dt', {}, '👍 잘하는 놀이'), el('dd', {}, names(strong)),
        el('dt', {}, '🌱 연습이 더 필요한 놀이'), el('dd', {}, names(weak))),
      rows.length ? (() => {
        // 발달 영역별 합계
        const byDomain = new Map();
        for (const r of rows) {
          const d = domainOf(r.g);
          const t = byDomain.get(d) ?? { n: 0, first: 0 };
          t.n += r.n; t.first += perGame[r.g.id].first;
          byDomain.set(d, t);
        }
        return el('table', { class: 'report-table domain-table' },
          el('thead', {}, el('tr', {}, el('th', {}, '발달 영역'), el('th', {}, '문제'), el('th', {}, '처음에 맞힘'))),
          el('tbody', {}, [...byDomain].sort((a, b) => b[1].n - a[1].n).map(([d, t]) => el('tr', {},
            el('td', {}, d), el('td', {}, `${t.n}`), el('td', {}, `${pct(t.first, t.n)}%`)))));
      })() : null,
      rows.length
        ? el('table', { class: 'report-table' },
          el('thead', {}, el('tr', {}, el('th', {}, '놀이 (영역)'), el('th', {}, '문제'), el('th', {}, '처음에 맞힘'), el('th', {}, '다시 해서 맞힘'))),
          el('tbody', {}, rows.map((r) => el('tr', {},
            el('td', {}, `${r.g.icon} ${r.g.title}`, masteredAt(r.g.id, settings.level) ? ' ✅' : '', el('small', { class: 'report-domain' }, domainOf(r.g))),
            el('td', {}, `${r.n}`), el('td', {}, `${r.first}%`), el('td', {}, `${r.retry}%`)))))
        : el('p', { class: 'muted' }, '최근 30일 동안 푼 문제가 없어요.'),
      el('p', { class: 'report-note' }, `✅ 지금 단계(${LEVELS[settings.level].name})에서 서로 다른 날 ${MASTERY.times}번 연속, 처음 시도에 ${MASTERY.pct}% 넘게 맞힌 놀이 (다음 단계 기준)`),
      el('p', { class: 'report-note' }, '※ 이 기기에서 한 놀이만 모은 기록이에요. 진단이나 평가 결과가 아니라 집에서 한 연습의 참고 자료로 봐 주세요. 힌트를 보고 맞힌 문제는 ‘다시 해서 맞힘’으로 세요.')),
    el('div', { class: 'btn-row report-actions' },
      el('button', { class: 'btn-main', onclick: () => window.print() }, '🖨️ 인쇄 · PDF로 저장')),
    el('p', { class: 'report-tip' }, '화면을 캡처해서 선생님께 보내 드려도 돼요.'));
}

/* ---------- 종이 학습지 (A4로 인쇄해서 연필로 하는 놀이) ---------- */
const svgBox = (vb, body, cls = 'ws-svg') => {
  const n = el('span', { class: cls });
  n.innerHTML = `<svg viewBox="${vb}" aria-hidden="true">${body}</svg>`;
  return n;
};
// 4×4 점판 (선 따라 긋기와 같은 점 위치)
const wsDots = (lines = []) => svgBox('0 0 300 300',
  lines.map(([a, b]) => { const [x1, y1] = dotXY(a); const [x2, y2] = dotXY(b); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#333" stroke-width="9" stroke-linecap="round"/>`; }).join('')
  + DOTS.map((_, k) => { const [x, y] = dotXY(k); return `<circle cx="${x}" cy="${y}" r="11" fill="#555"/>`; }).join(''), 'ws-board');
// 3×3 칸 (색칠 따라 하기)
const wsGrid = (filled = []) => svgBox('0 0 300 300',
  range(0, 8).map((k) => `<rect x="${6 + (k % 3) * 96}" y="${6 + Math.floor(k / 3) * 96}" width="96" height="96" fill="${filled.includes(k) ? '#555' : '#fff'}" stroke="#333" stroke-width="4"/>`).join(''), 'ws-board');
const wsDot = () => el('span', { class: 'ws-dot' });
const wsItem = (e, cls = '') => el('span', { class: `ws-e ${cls}` }, e);
// 잇기: 왼쪽 · 오른쪽 그림을 점까지 선으로
const wsConnect = (left, right) => el('div', { class: 'ws-connect' },
  el('div', { class: 'ws-col' }, left.map((n) => el('div', { class: 'ws-cell' }, n, wsDot()))),
  el('div', { class: 'ws-col right' }, right.map((n) => el('div', { class: 'ws-cell' }, wsDot(), n))));

const WORKSHEETS = [
  {
    id: 'trace', icon: '🐛', title: '길 따라 그리기', say: '친구가 도착할 수 있게 점선을 따라 그어요',
    make(lv) {
      const shapes = [['straight', 'hill', 'straight', 'hill', 'straight', 'hill'], ['hill', 'wave', 'hill', 'wave', 'zigzag', 'zigzag'], ['wave', 'zigzag', 'wave', 'zigzag', 'turn', 'turn']][lv];
      return el('div', { class: 'ws-grid2' }, shapes.map((shape) => {
        const pts = tracePoints(shape, rand(4));
        const d = `M${pts.map((p) => p.join(',')).join(' L')}`;
        const [a, b] = pick(TRACE_PAIRS);
        const [s, e] = [pts[0], pts[pts.length - 1]];
        return svgBox('0 0 300 200', `<path d="${d}" fill="none" stroke="#eee" stroke-width="${TRACE_ROAD[lv]}" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="${d}" fill="none" stroke="#777" stroke-width="3.5" stroke-dasharray="7 8" stroke-linecap="round" stroke-linejoin="round"/>
          <text x="${s[0]}" y="${s[1] + 12}" font-size="36" text-anchor="middle">${a}</text><text x="${e[0]}" y="${e[1] + 12}" font-size="36" text-anchor="middle">${b}</text>`, 'ws-board wide');
      }));
    },
  },
  {
    id: 'lines', icon: '✏️', title: '선 따라 긋기', say: '왼쪽과 똑같이 오른쪽 점에 선을 그어요',
    make(lv) {
      return el('div', { class: 'ws-pairs' }, range(1, 3).map(() =>
        el('div', { class: 'ws-pair' }, wsDots(randomLines(LINE_COUNTS[lv][1], lv === 0)), el('span', { class: 'ws-arrow' }, '→'), wsDots())));
    },
  },
  {
    id: 'copy', icon: '🎨', title: '똑같이 칠하기', say: '왼쪽과 똑같이 오른쪽 칸을 색칠해요',
    make(lv) {
      return el('div', { class: 'ws-pairs' }, range(1, 3).map(() =>
        el('div', { class: 'ws-pair' }, wsGrid(randomShape(COPY_COUNTS[lv][1])), el('span', { class: 'ws-arrow' }, '→'), wsGrid())));
    },
  },
  {
    id: 'match', icon: '🔗', title: '같은 그림 잇기', say: '같은 그림끼리 선으로 이어요',
    make(lv) {
      const items = sample(LISTEN_WORDS, [3, 4, 5][lv]).map(([, e]) => e);
      return wsConnect(items.map((e) => wsItem(e)), shuffle(items).map((e) => wsItem(e)));
    },
  },
  {
    id: 'shadow', icon: '👤', title: '그림자 잇기', say: '그림과 꼭 맞는 그림자를 선으로 이어요',
    make(lv) {
      const items = sample(SHADOW_ITEMS, [3, 4, 5][lv]);
      return wsConnect(items.map((e) => wsItem(e)), shuffle(items).map((e) => wsItem(e, 'shade')));
    },
  },
  {
    id: 'odd', icon: '🔍', title: '다른 하나 찾기', say: '모양이 다른 하나에 동그라미 해요',
    make(lv) {
      return el('div', { class: 'ws-rows' }, range(1, 4).map(() => {
        const [same, diff] = shuffle(pick(lv === 2 ? ODD_HARD : ODD_EASY));
        const n = [3, 4, 5][lv];
        const odd = rand(n);
        return el('div', { class: 'ws-row' }, range(0, n - 1).map((k) => wsItem(k === odd ? diff : same)));
      }));
    },
  },
  {
    id: 'count', icon: '🔢', title: '세어 보기', say: '몇 개인지 세어서 숫자에 동그라미 해요',
    make(lv) {
      const max = COUNT_RANGES[lv][1][1];
      return el('div', { class: 'ws-rows' }, range(1, 4).map(() => {
        const n = 1 + rand(Math.min(max, 6));
        const e = pick(COUNT_ITEMS);
        return el('div', { class: 'ws-row spread' },
          el('span', { class: 'ws-group' }, range(1, n).map(() => wsItem(e, 'small'))),
          el('span', { class: 'ws-nums' }, range(1, Math.min(max, 6)).map((k) => el('b', {}, String(k)))));
      }));
    },
  },
  {
    id: 'pattern', icon: '🍎', title: '규칙 찾기', say: '빈칸에 들어갈 그림에 동그라미 해요',
    make(lv) {
      return el('div', { class: 'ws-rows' }, range(1, 4).map((_, r) => {
        const shape = PATTERN_UNITS[lv][r * 2 + 2];
        const kinds = sample(PATTERN_SETS[0], Math.max(...shape) + 1);
        const unit = shape.map((k) => kinds[k]);
        const seq = [...unit, ...unit];
        const answer = seq[seq.length - 1];
        const other = pick(kinds.filter((k) => k !== answer).concat(PATTERN_SETS[0].filter((x) => !kinds.includes(x))));
        return el('div', { class: 'ws-row spread' },
          el('span', { class: 'ws-group' }, seq.slice(0, -1).map((e) => wsItem(e, 'small')), el('span', { class: 'ws-blank' }, '?')),
          el('span', { class: 'ws-choose' }, shuffle([answer, other]).map((e) => wsItem(e, 'small'))));
      }));
    },
  },
  {
    id: 'size', icon: '🐘', title: '큰 것 · 작은 것', say: '큰 것에는 ○, 작은 것에는 △ 해요',
    make(lv) {
      return el('div', { class: 'ws-rows' }, range(1, 4).map(() => {
        const scales = shuffle(lv === 0 ? [1, 0.45] : [1, 0.7, 0.42]);
        const e = pick(SIZE_ITEMS);
        return el('div', { class: 'ws-row' }, scales.map((sc) => el('span', { class: 'ws-e', style: `font-size:calc(var(--ws-e) * ${sc * 1.25})` }, e)));
      }));
    },
  },
  {
    id: 'number', icon: '3️⃣', title: '숫자와 개수 잇기', say: '숫자와 개수가 같은 것끼리 이어요',
    make(lv) {
      const nums = sample(range(1, NUMBER_MAX[lv]), [3, 4, 5][lv]);
      const e = pick(NUMBER_ITEMS)[0];
      return wsConnect(nums.map((n) => el('b', { class: 'ws-num' }, String(n))),
        shuffle(nums).map((n) => el('span', { class: 'ws-group' }, range(1, n).map(() => wsItem(e, 'tiny')))));
    },
  },
];

function showWorksheets(id = store.get('wsType', 'trace')) {
  const ws = WORKSHEETS.find((w) => w.id === id) ?? WORKSHEETS[0];
  store.set('wsType', ws.id);
  const lv = settings.level;
  const page = el('section', { class: 'ws-page' },
    el('header', { class: 'ws-head' },
      el('div', { class: 'ws-title' }, `${ws.icon} ${ws.title}`),
      el('div', { class: 'ws-name' }, '이름 ____________   날짜 ______')),
    el('p', { class: 'ws-say' }, ws.say),
    ws.make(lv),
    el('footer', { class: 'ws-foot' }, `🌱 쑥쑥 생각놀이 · ${LEVELS[lv].name} · ssukssuknori.app`));

  const preview = el('div', { class: 'ws-preview' }, page);
  toolScreen('종이 학습지',
    el('p', { class: 'sub' }, '인쇄해서 연필로 해요. 난이도는 지금 고른 단계를 따라요.'),
    el('div', { class: 'ws-types' }, WORKSHEETS.map((w) =>
      el('button', { class: `chip${w.id === ws.id ? ' on' : ''}`, onclick: () => showWorksheets(w.id) }, `${w.icon} ${w.title}`))),
    levelPicker('compact ws-level', () => showWorksheets(ws.id)),
    preview,
    el('div', { class: 'btn-row ws-actions' },
      el('button', { class: 'btn-main alt', onclick: () => showWorksheets(ws.id) }, '🔀 다른 문제'),
      el('button', { class: 'btn-main', onclick: () => printWorksheet(ws.id, lv) }, '🖨️ 인쇄')));
  // 미리보기는 학습지를 A4 비율 그대로 그린 뒤 화면 폭에 맞게 줄여서 보여 줌 (좁은 화면에서 그림이 겹치지 않게)
  const fit = () => { page.style.zoom = String(Math.min(1, (preview.clientWidth - 20) / WS_PREVIEW_WIDTH)); };
  fit();
  window.addEventListener('resize', fit, { once: true });
}

const WS_PREVIEW_WIDTH = 560;

// 학습지 한 장만 인쇄되게 (다른 화면 요소는 숨김)
// 인쇄 버튼을 누를 때마다 기록 (학습지 종류 · 난이도 · 이번 방문이 들어온 곳). 실제로 종이에 인쇄했는지는 알 수 없음
function printWorksheet(id, level) {
  sendLog({ t: 'sheet', game: id, level, page: visitSource });
  document.documentElement.classList.add('print-ws');
  const done = () => { document.documentElement.classList.remove('print-ws'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
  setTimeout(done, 1000);
}

/* ---------- 화면: 놀이 ---------- */
// opts: { total, level, via } — 첫 놀이는 쉬움 · 5문제, via는 어디서 시작했는지 기록 (first | link | next)
function playGame(game, opts = {}) {
  if (game.ready && !game.ready()) {
    showFamilySetup();
    return;
  }
  const total = opts.total ?? game.total ?? TOTAL;
  playSession({
    title: game.title,
    level: opts.level ?? settings.level,
    via: opts.via,
    showResult: game.showResult,
    rounds: range(0, total - 1).map((index) => ({ game, index })),
    restart: () => playGame(game, { ...opts, via: 'again' }),
    save(state) {
      const best = store.get(bestKey(game, state.level), 0);
      if (state.score > best) store.set(bestKey(game, state.level), state.score);
    },
  });
}

// 이어지는 같은 놀이 문제를 한 단계로 묶음 → [{ game, start, count }]
function scheduleSteps(rounds) {
  const steps = [];
  rounds.forEach(({ game }, i) => {
    const last = steps[steps.length - 1];
    if (last && last.game === game) last.count++;
    else steps.push({ game, start: i, count: 1 });
  });
  return steps;
}

const ORDINALS = ['첫', '두', '세', '네', '다섯', '여섯'];

// 시각 일정표: 오늘 할 놀이를 순서대로 보여주고, 끝난 것은 ✔, 지금 할 것은 크게 표시
function scheduleBoard(steps, current) {
  return el('div', { class: 'schedule' },
    el('div', { class: 'schedule-title' },
      mascot(current === 0 ? 'smile' : 'happy', 'bounce'),
      el('span', { class: 'bubble' }, current === 0 ? '오늘 할 일이에요!' : '잘했어요! 다음 놀이예요')),
    el('ol', { class: 'schedule-list' },
      steps.map((step, k) => {
        const status = k < current ? 'done' : k === current ? 'now' : 'later';
        return el('li', { class: `schedule-item ${status}`, style: `--c:${step.game.color}` },
          el('span', { class: 'schedule-num' }, k < current ? '✔' : String(k + 1)),
          el('span', { class: 'schedule-icon' }, step.game.icon),
          el('span', { class: 'schedule-name' }, step.game.title,
            el('small', {}, `${step.count}문제`)),
          el('span', { class: 'schedule-state' }, { done: '다 했어요', now: '지금 해요', later: '' }[status]));
      })),
  );
}

// 푸는 동안 위에 보이는 작은 일정 줄
function scheduleStrip(steps, current) {
  return steps.map((step, k) =>
    el('span', { class: `strip-step ${k < current ? 'done' : k === current ? 'now' : 'later'}`, style: `--c:${step.game.color}` },
      k < current ? '✔' : step.game.icon,
      k === current ? el('span', { class: 'strip-name' }, step.game.title) : null));
}

// session: { title, level, rounds: [{ game, index }], seed?, showGameName?, schedule?, restart, save }
function playSession(session) {
  const { level, rounds } = session;
  const total = rounds.length;
  const points = Math.round(100 / total);
  const state = { level, index: 0, score: 0, correct: 0, records: [] };
  let rec = null;
  let locked = false;
  let timers = [];

  const counter = el('div', { class: 'counter' });
  const barFill = el('div', { class: 'bar-fill' });
  const score = el('div', { class: 'score' });
  const gameName = el('div', { class: 'round-chip' });
  gameName.hidden = !session.showGameName || session.schedule;
  const steps = session.schedule ? scheduleSteps(rounds) : null;
  const strip = el('div', { class: 'schedule-strip' });
  strip.hidden = !steps;
  const announced = new Set();
  const usedKeys = new Set(); // 이번에 이미 나온 문제
  let lastKey = null;
  const stage = el('main', { class: 'stage' });
  const coach = coachBar();
  // 한 가지 놀이를 골라 할 때만 보호자 도움말 (오늘의 학습은 일정표가 있어 화면이 복잡해지지 않게 뺌)
  const tipBar = () => {
    if (!settings.tips || session.logId) return null;
    if (settings.coach && (session.schedule || new Set(rounds.map((r) => r.game)).size !== 1 || !gameTip(rounds[0].game))) return null;
    const tip = !session.schedule && new Set(rounds.map((r) => r.game)).size === 1 ? gameTip(rounds[0].game) : null;
    // 모든 놀이 시작에 늘 같은 코칭 한 줄 (오늘의 학습은 일정표가 있어 이 줄만)
    const bar = el('div', { class: 'parent-tip' }, el('span', {}, '👪'),
      // 부모 한 문장을 켜 두면 기다리기는 문제마다 아래에 나오므로 위에는 놀이 도움말만
      el('p', {}, settings.coach ? null : el('b', { class: 'wait-tip' }, WAIT_TIP), tip && !settings.coach ? el('br') : null, tip),
      el('button', { class: 'parent-tip-x', 'aria-label': '도움말 닫기', onclick: () => bar.remove() }, '✕'));
    return bar;
  };

  score.hidden = !settings.showScore || total === 1;

  // 이용 흐름 기록: 시작 → (중간에 그만둠 | 끝까지 함). 그만두면 몇 번째 문제였는지 score 칸에 남김
  const logGame = session.logId ?? (session.schedule ? 'daily' : rounds[0].game.id);
  let ended = false;
  const logQuit = (how) => {
    if (ended) return;
    ended = true;
    window.removeEventListener('pagehide', onLeave);
    sendLog({ t: 'quit', game: logGame, level, score: Math.min(state.index + 1, total), page: how });
  };
  // 놀이 중에 창을 닫거나 다른 주소로 떠남
  const onLeave = () => { if (alive()) logQuit('close'); };
  window.addEventListener('pagehide', onLeave);
  sendLog({ t: 'start', game: logGame, level, page: session.via ?? null });

  // ✕를 실수로 눌러도 바로 끝나지 않게 한 번 묻기 (계속하기를 크게)
  const askQuit = () => {
    if (screenEl.querySelector('.quit-ask')) return;
    stopSpeak();
    const close = () => box.remove();
    const box = el('div', { class: 'quit-ask', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'quit-title', onclick: (e) => { if (e.target === box) close(); } },
      el('div', { class: 'quit-card' },
        el('div', { class: 'quit-mascot' }, mascot('smile')),
        el('h2', { class: 'quit-title', id: 'quit-title' }, '그만할까요?'),
        el('p', { class: 'quit-sub' }, total === 1 ? '지금 그만하면 처음부터 다시 해요' : `${total}문제 중 ${Math.min(state.index + 1, total)}번째 문제를 하고 있어요`),
        el('button', { class: 'btn-main', onclick: close }, '▶ 계속하기'),
        el('button', { class: 'quit-stop', onclick: () => { logQuit('x'); showHome(); } }, '그만하기')));
    screenEl.append(box);
    box.querySelector('.btn-main').focus();
  };

  const screenEl = el('div', { class: 'screen game' },
    el('header', { class: 'topbar' },
      holdButton(el('button', { class: 'icon-btn', 'aria-label': '그만하기' }, '✕'), askQuit),
      counter,
      el('div', { class: 'bar' }, barFill),
      score,
      holdButton(el('button', { class: 'pill-btn' }, '패스'), () => finish(false, 'pass'))),
    gameName,
    strip,
    tipBar(),
    stage,
    coach.node,
  );
  const myScreen = mount(screenEl);
  const alive = () => screenId === myScreen;

  const ctx = {
    stage,
    level,
    finish: (correct, kind) => finish(correct, kind),
    // 틀렸지만 힌트를 보고 다시 해 보는 중 (첫 시도에 맞힌 것만 점수)
    miss(message) {
      if (locked || !rec) return;
      rec.missed = true;
      if (settings.missSound) tone([392, 330], 0.15);
      speak(message);
    },
    // 기다려도 누르지 않아 힌트를 보여 줌 (틀린 건 아니라 효과음 없이)
    nudge(message) {
      if (locked || !rec) return;
      rec.missed = true;
      speak(message);
    },
    later(fn, ms) {
      timers.push(setTimeout(() => alive() && fn(), ms));
    },
  };

  const breaks = new Set();
  function next() {
    timers.forEach(clearTimeout);
    timers = [];
    if (state.index >= total) {
      session.save(state);
      // 난이도 알아보기는 문제마다 단계가 달라서 숙달 기록에서 뺌
      const before = session.logId ? null : GAMES.filter((g) => masteredAt(g.id, state.level));
      if (!session.logId) logSessions(state);
      state.newlyMastered = before ? GAMES.filter((g) => !before.includes(g) && masteredAt(g.id, state.level)) : [];
      ended = true;
      window.removeEventListener('pagehide', onLeave);
      sendLog({ t: 'play', game: logGame, level, score: state.score });
      (session.showResult ?? showResult)(session, state);
      return;
    }
    // 정해 둔 문제 수마다 쉬는 시간 (강화: 방울 터뜨리기 10초)
    const every = settings.breakEvery;
    if (every && !session.logId && state.index > 0 && state.index % every === 0 && !breaks.has(state.index)) {
      breaks.add(state.index);
      rec = null;
      coach.show(null);
      stage.replaceChildren(breakTime(ctx, next));
      return;
    }
    const { game, index } = rounds[state.index];
    resetPhotoPicks();
    // 난이도 알아보기처럼 문제마다 단계가 다를 수 있음
    ctx.level = rounds[state.index].level ?? level;
    ctx.testRound = rounds[state.index].level != null;
    counter.textContent = `${state.index + 1} / ${total}`;
    // 한 판이 한 문제인 놀이(씨앗 키우기)는 '1 / 1'과 진행 막대가 뜻이 없어 숨김
    counter.style.visibility = barFill.parentElement.style.visibility = total === 1 ? 'hidden' : '';
    barFill.style.width = `${((state.index + 1) / total) * 100}%`;
    score.textContent = `${state.score}점`;
    gameName.style.setProperty('--c', game.color);
    gameName.textContent = `${game.icon} ${game.title}`;
    stage.replaceChildren();

    // 새 놀이로 넘어갈 때마다 일정표를 먼저 보여주고, 아이가 버튼을 눌러야 시작
    if (steps) {
      const current = steps.findIndex((st) => state.index >= st.start && state.index < st.start + st.count);
      strip.replaceChildren(...scheduleStrip(steps, current));
      if (!announced.has(current)) {
        announced.add(current);
        rec = null; // 일정표를 보는 동안에는 패스가 눌리지 않게
        coach.show(null);
        const step = steps[current];
        const prev = steps[current - 1];
        stage.append(
          ...[scheduleBoard(steps, current),
            current === 0 && rewardToday() ? el('div', { class: 'reward-chip' }, `🎁 다 하면 ${rewardToday().join(' ')}!`) : null,
            current === 0 ? choicePicker() : null,
            el('button', { class: 'btn-main', onclick: next }, current === 0 ? '▶ 시작하기' : '▶ 다음 놀이 하기')].filter(Boolean),
        );
        speak(current === 0
          ? `오늘은 ${ORDINALS[steps.length - 1] ?? steps.length} 가지 놀이를 해요. ${ORDINALS[0]} 번째는 ${step.game.title} 놀이예요.`
          : `${prev.game.title} 끝! 다음은 ${step.game.title} 놀이예요.`);
        return;
      }
    }

    locked = false;
    // 놀이가 rec을 나중에 고쳐 쓰므로 복사하지 않고 그대로 씀
    const make = () => Object.assign(game.round(index, ctx), { game });
    // 이미 나온 문제면 다시 만듦. 문제 종류가 적어 다 써 버렸을 때는 바로 앞 문제와만 다르게
    let key;
    for (let attempt = 0; ; attempt++) {
      if (attempt > 0) {
        stage.replaceChildren();
        timers.forEach(clearTimeout);
        timers = [];
      }
      rec = session.seed ? withRng(`${session.seed}:${state.index}:${attempt}`, make) : make();
      key = questionKey(game, rec);
      if (!usedKeys.has(key) || (attempt >= 30 && key !== lastKey) || attempt >= 60) break;
    }
    usedKeys.add(key);
    lastKey = key;
    coach.show(coachText(game, rec));
  }

  function finish(correct, kind) {
    if (locked || !rec) return;
    locked = true;
    timers.forEach(clearTimeout);
    timers = [];
    const passed = kind === 'pass';
    const retried = correct && !!rec.missed;
    correct = correct && !rec.missed;
    // hintUsed: 틀린 뒤 힌트를 보거나 기다려서 반짝임을 보고 맞힘 (성장 기록용, 화면 연출은 같음)
    state.records.push({ ...rec, correct, retried, passed, hintUsed: !passed && !!rec.missed, testLevel: ctx.level });
    // 짝 맞추기의 '완성'(실수가 많았지만 끝까지 함)은 다시 해서 맞음으로 셈
    recordStat(rec.game.id, passed ? 'pass' : correct ? 'first' : 'retry');
    if (correct) {
      state.correct++;
      state.score = Math.min(100, state.score + points);
    }
    score.textContent = `${state.score}점`;
    feedback(kind ?? (correct || retried ? 'good' : 'bad'), () => {
      if (!alive()) return;
      state.index++;
      next();
    });
  }

  next();
}

/* 쉬는 시간: 방울이 떠오르면 톡톡 터뜨림. 10초 뒤나 [계속하기]를 누르면 다음 문제 */
function breakTime(ctx, go) {
  let left = 10;
  let popped = 0;
  const arena = el('div', { class: 'arena break-arena' });
  const count = el('div', { class: 'break-count' }, '🫧 0');
  const btn = el('button', { class: 'btn-main', onclick: () => { left = -1; go(); } }, '▶ 계속하기');
  const bubble = () => {
    if (left < 0) return;
    const b = el('button', { class: 'break-bubble', 'aria-label': '방울', style: `left:${8 + rand(76)}%;--d:${4 + rand(3)}s;--h:${rand(360)}` });
    b.onclick = () => {
      if (b.classList.contains('pop')) return;
      b.classList.add('pop');
      popped++;
      count.textContent = `🫧 ${popped}`;
      tone([520 + rand(6) * 80], 0.08);
      setTimeout(() => b.remove(), 300);
    };
    b.addEventListener('animationend', () => b.remove());
    arena.append(b);
    ctx.later(bubble, 650);
  };
  const tick = () => {
    if (left < 0) return;
    if (--left <= 0) { left = -1; go(); return; }
    ctx.later(tick, 1000);
  };
  speak('쉬는 시간! 방울을 톡톡 터뜨려요');
  ctx.later(bubble, 300);
  ctx.later(tick, 1000);
  return el('div', { class: 'break-wrap' }, prompt('쉬는 시간! 방울을 톡톡', false), count, arena, btn);
}

/* ---------- 우리 아이 난이도 알아보기 ---------- */
// 보통 문제 6개 → 어려움 문제 6개를 풀고, 처음 시도에 맞힌 수로 알맞은 난이도를 추천
const LEVEL_TEST_GAMES = () => [listenGame, countGame, oddGame, patternGame, shadowGame, sizeGame];
const LEVEL_TEST_REASONS = [
  '쉬운 문제부터 차근차근 해요. 익숙해지면 다시 알아보기를 해 보세요.',
  '보통 문제를 잘 풀었어요. 어려운 문제는 보통 단계에서 조금 더 연습해요.',
  '어려운 문제도 잘 풀었어요! 어려움 단계로 해 보세요.',
];

function levelTestLink() {
  const last = store.get('levelTest', null);
  return el('button', { class: 'level-test-link', onclick: showLevelTestIntro },
    last ? `🧪 추천 난이도 ${LEVELS[last.level].name} · 다시 알아보기 ›` : '🧪 우리 아이 난이도 알아보기 ›');
}

function showLevelTestIntro() {
  const n = LEVEL_TEST_GAMES().length;
  mount(el('div', { class: 'screen result' },
    el('section', { class: 'result-hero' },
      el('div', { class: 'result-level' }, '우리 아이 난이도 알아보기'),
      el('div', { class: 'result-mascot' }, mascot('smile', 'bounce')),
      el('div', { class: 'result-title' }, '놀이를 해 보고 난이도를 알려 드려요'),
      el('ul', { class: 'test-notes' },
        el('li', {}, `${n * 2}문제 · 약 4분 (보통 ${n}문제 → 어려움 ${n}문제)`),
        el('li', {}, '틀려도 괜찮아요. 반짝이는 힌트를 보고 다시 해 봐요.'),
        el('li', {}, '보호자가 옆에서 함께 봐 주세요. 답은 알려 주지 말아 주세요.')),
      el('div', { class: 'result-actions stack' },
        el('button', { class: 'btn-main', onclick: playLevelTest }, '▶ 시작하기'),
        el('button', { class: 'btn-main alt', onclick: () => showHome() }, '처음으로')))));
  speak('놀이를 해 보고 알맞은 난이도를 알려 줄게요.');
}

function playLevelTest() {
  const games = LEVEL_TEST_GAMES();
  playSession({
    title: '난이도 알아보기',
    level: 1,
    rounds: [1, 2].flatMap((lv) => games.map((game) => ({ game, index: 7, level: lv }))),
    showGameName: true,
    logId: 'leveltest',
    restart: playLevelTest,
    save() {},
    showResult: showLevelTestResult,
  });
}

function showLevelTestResult(session, state) {
  const n = LEVEL_TEST_GAMES().length;
  const firstTry = (lv) => state.records.filter((r) => r.testLevel === lv && r.correct).length;
  const mid = firstTry(1);
  const hard = firstTry(2);
  // 보통을 거의 다 맞히고 어려움도 많이 맞히면 어려움, 보통을 대부분 맞히면 보통, 아니면 쉬움
  const pick = mid >= n - 1 && hard >= n - 2 ? 2 : mid >= n - 2 ? 1 : 0;
  const name = LEVELS[pick].name;
  store.set('levelTest', { date: dateKey(new Date()), mid, hard, level: pick });
  tone([523, 659, 784, 1047], 0.12);
  speak(`끝까지 잘했어요! 추천 난이도는 ${name}이에요.`);

  const choose = () => {
    settings.level = pick;
    store.set('level', pick);
    showHome();
    toast(`난이도를 ${name}으로 정했어요`);
  };
  mount(el('div', { class: 'screen result' },
    el('section', { class: 'result-hero' },
      el('div', { class: 'result-level' }, '우리 아이 난이도 알아보기'),
      el('div', { class: 'result-mascot' }, mascot('happy', 'bounce')),
      el('div', { class: 'result-title' }, '끝까지 잘했어요!'),
      el('div', { class: 'test-pick' }, el('span', {}, '추천 난이도'), el('b', {}, name)),
      el('div', { class: 'test-bars' },
        [[1, mid], [2, hard]].map(([lv, got]) => el('div', { class: 'test-bar' },
          el('span', { class: 'test-bar-name' }, `${LEVELS[lv].name} 문제`),
          el('span', { class: 'test-dots' }, range(1, n).map((k) => el('i', { class: k <= got ? 'on' : '' }))),
          el('span', { class: 'test-bar-num' }, `${got} / ${n}`)))),
      el('p', { class: 'test-why' }, LEVEL_TEST_REASONS[pick]),
      el('p', { class: 'test-why muted' }, '그날 아이 컨디션에 따라 결과가 달라질 수 있어요. 언제든 다시 알아볼 수 있어요.'),
      el('div', { class: 'result-actions stack' },
        el('button', { class: 'btn-main', onclick: choose }, `${name}으로 정하기`),
        el('button', { class: 'btn-main alt', onclick: () => showHome() }, '처음으로')))));
}

/* ---------- 화면: 결과 ---------- */
// 결과 화면의 '다음 놀이': 같은 영역에서 아직 안 해 본 놀이 → 없으면 전체에서 안 해 본 놀이 → 모두 해 봤으면 같은 영역에서 가장 오래전에 한 놀이
function nextGameFor(game) {
  const ok = (g) => g !== game && (!g.optional || !g.ready || g.ready());
  const done = store.get(SESSIONS_KEY, []).map((r) => r.g);
  const played = new Set(done);
  const area = CATEGORIES.find((c) => c.games.includes(game))?.games ?? [];
  for (const pool of [area, GAMES]) {
    const fresh = pool.filter((g) => ok(g) && !played.has(g.id));
    if (fresh.length) return sample(fresh, 1)[0];
  }
  const pool = (area.length > 1 ? area : GAMES).filter(ok);
  return pool.sort((a, b) => done.lastIndexOf(a.id) - done.lastIndexOf(b.id))[0] ?? null;
}

function showResult(session, state) {
  const total = state.records.length;
  const { correct } = state;
  const ratio = correct / total;
  const stars = ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : ratio >= 0.3 ? 1 : 0;

  const message = ['다음엔 더 잘할 수 있어요!', '조금씩 늘고 있어요!', '정말 잘했어요!', '최고예요!'][stars];
  tone([523, 659, 784, 1047], 0.12);
  speak(`${total}개 중에 ${correct}개 맞았어요. ${message}`);

  // 한 가지 놀이를 마쳤을 때만 다음 놀이를 추천 (오늘의 학습은 여러 놀이를 이미 했으니 자랑하기 · 처음으로)
  const played = [...new Set(state.records.map((r) => r.game))];
  const nextGame = !session.schedule && played.length === 1 ? nextGameFor(played[0]) : null;
  const logGame = session.logId ?? (session.schedule ? 'daily' : played[0]?.id);
  // 결과 화면에서 무엇을 눌렀는지 (이어서 했는지 보려고)
  const logAct = (what, to = null) => sendLog({ t: 'result', game: logGame, level: state.level, page: to ? `${what}-${to}` : what });

  const badgeOf = (r) => r.game.badge?.(r)
    ?? (r.passed ? ['pass', '패스'] : r.correct ? ['good', '정답'] : r.retried ? ['retry', '다시 해서 맞음'] : ['bad', '오답']);

  mount(el('div', { class: 'screen result' },
    el('section', { class: 'result-hero' },
      el('div', { class: 'result-level' }, `${session.title} · ${LEVELS[state.level].name}`),
      el('div', { class: 'result-mascot' }, mascot(stars >= 2 ? 'happy' : 'smile', 'bounce')),
      el('div', { class: 'stars' }, [0, 1, 2].map((k) => el('span', { class: `star${k < stars ? '' : ' off'}` }, '⭐'))),
      el('div', { class: 'result-title' }, `${total}개 중 ${correct}개 맞았어요! ${message}`),
      settings.showScore ? el('div', { class: 'result-score' }, `${state.score}점`) : null,
      state.newlyMastered?.length ? el('div', { class: 'result-mastery pop' },
        el('b', {}, `🎉 ${state.newlyMastered.map((g) => g.title).join(' · ')}`),
        el('span', {}, `서로 다른 날 ${MASTERY.times}번 연속 ${MASTERY.pct}% 넘게 맞혔어요! ${state.level < 2 ? '다음 단계를 해 볼 때예요.' : '정말 잘하고 있어요.'}`),
        levelUpButton(state.level < 2 ? `'${LEVELS[state.level + 1].name}'으로 올리기` : undefined)) : null,
      resultReward(session, state, logAct),
      backupNudge(),
      resultNext(session, logAct),
      nextGame ? el('button', { class: 'btn-main next-game', onclick: () => { logAct('next', nextGame.id); playGame(nextGame, { via: 'next' }); } },
        el('small', {}, '▶ 다음 놀이'),
        el('b', {}, `${nextGame.icon} ${nextGame.title}`)) : null,
      session.schedule && !session.course && rewardToday() ? el('div', { class: 'result-reward pop' }, `🎁 약속한 ${rewardToday().join(' ')} 시간이에요!`) : null,
      session.schedule && !session.course ? tomorrowLine() : null,
      session.schedule && !session.course ? el('button', { class: 'brag-btn', onclick: () => shareBrag(stars) }, '💌 가족에게 자랑하기') : null,
      (() => {
        const games = new Set(state.records.map((r) => r.game));
        if (session.schedule || games.size !== 1) return null;
        const g = [...games][0];
        return el('div', { class: 'fav-result' }, el('span', {}, '이 놀이가 좋았나요?'), favButton(g), el('small', {}, '누르면 홈에 모여요 · 다시 누르면 빠져요'));
      })(),
      (() => {
        // 집에서 1분 미션: 화면에서 한 것을 생활로 (가장 많이 푼 놀이로 (오늘의 학습은 여러 놀이가 섞여 있음)
        const counts = new Map();
        for (const r of state.records) counts.set(r.game, (counts.get(r.game) ?? 0) + 1);
        const g = [...counts].sort((a, b) => b[1] - a[1]).map(([game]) => game).find((game) => HOME_TRY[game.id]);
        return g ? homeMission(HOME_TRY[g.id]) : null;
      })(),
      session.schedule && !session.course ? cardbookCard('daily') : null,
      el('div', { class: `result-actions${nextGame ? ' small' : ''}` },
        el('button', { class: `btn-main${nextGame ? ' alt' : ''}`, onclick: () => { logAct('again'); session.restart(); } }, '다시 하기'),
        el('button', { class: 'btn-main alt', onclick: () => { logAct('home'); showHome(); } }, '처음으로'))),
    el('section', { class: 'records' },
      state.records.map((r, k) => {
        const [cls, text] = badgeOf(r);
        return el('article', { class: 'rcard' },
          el('div', { class: 'rcard-head' },
            el('span', { class: 'rnum' }, String(k + 1),
              session.showGameName ? el('span', { class: 'rgame' }, `${r.game.icon} ${r.game.title}`) : null),
            el('span', { class: `badge ${cls}` }, text)),
          r.game.review(r));
      })),
  ));
}

// 결과 화면의 보상: 오늘 받은 칭찬 스티커를 스티커판 그대로 보여 주고 스티커판으로 가기.
// 한 가지 놀이 · 코스는 스티커가 없으니, 오늘의 학습을 했는지에 따라 받는 법이나 모은 스티커를 알려 줌
function goStickers() {
  showHome('today');
  requestAnimationFrame(() => document.querySelector('.sticker-card')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
}
function resultReward(session, state, logAct) {
  const toBoard = (label) => el('button', { class: 'pill-btn reward-go', onclick: () => { logAct('stickers'); goStickers(); } }, label);
  if (state.newSticker) {
    return el('div', { class: 'result-sticker pop' },
      el('b', {}, `⭐ 칭찬 스티커를 받았어요! (모두 ${stickerCount()}개)`),
      stickerCard(true),
      toBoard('⭐ 스티커판 보러 가기 ›'));
  }
  if (session.schedule && !session.course) return null; // 오늘 이미 받은 날 다시 한 오늘의 학습
  if (jumpOpen()) {
    return el('div', { class: 'result-reward-note' },
      el('span', {}, `⭐ 오늘 칭찬 스티커는 받았어요 · 모두 ${stickerCount()}개`), toBoard('스티커판 보기 ›'));
  }
  return el('div', { class: 'result-reward-note' },
    el('span', {}, '🎁 오늘의 학습을 마치면 칭찬 스티커와 보너스 게임을 받아요'),
    el('button', { class: 'pill-btn reward-go', onclick: () => { logAct('daily'); playDaily(); } }, '▶ 오늘의 학습 하기'));
}

// 결과 화면의 '다음에 할 일' (오늘의 학습 · 코스). 한 가지 놀이는 '다음 놀이' 단추가 따로 있음
function resultNext(session, logAct) {
  if (!session.schedule) return null;
  if (session.course) {
    return el('div', { class: 'result-next' },
      el('b', {}, '👉 다음에 할 일'),
      el('button', { class: 'bonus-unlock', onclick: () => { logAct('courses'); showHome('games'); } },
        el('small', {}, '다른 코스도 해 볼까요?'), el('b', {}, '🎯 다른 코스 고르기')),
      jumpOpen() ? null : el('span', { class: 'result-next-sub' }, '🎁 오늘의 학습을 마치면 보너스 게임이 열려요'));
  }
  if (!jumpOpen()) return null;
  const left = JUMP_PER_DAY - jumpData().plays;
  const g = gardenData();
  const water = !gardenWateredToday(g) && gardenGrowing(g);
  const items = [
    left > 0 ? el('button', { class: 'bonus-unlock pop', onclick: () => { logAct('bonus'); playJump('result'); } },
      el('small', {}, `🎁 보너스 게임이 열렸어요! (${left}판 남음)`), el('b', {}, '🏃 쑥쑥이 점프 달리기')) : null,
    el('button', { class: `bonus-unlock garden${left > 0 ? '' : ' pop'}`, onclick: () => { logAct('garden'); showGarden('result'); } },
      el('small', {}, water ? '💧 오늘 물 주기가 남았어요' : '씨앗을 심고 꽃을 키워요'), el('b', {}, '🌻 쑥쑥 정원')),
  ];
  return el('div', { class: 'result-next' }, el('b', {}, '👉 다음에 할 일'), ...items.filter(Boolean),
    left > 0 || water ? null : el('span', { class: 'result-next-sub' }, '🌙 오늘 할 일을 다 했어요. 내일 또 만나요!'));
}

/* ---------- 오늘의 학습 자랑 카드 (가족 단톡방 · 선생님께 보내기) ---------- */
// 아이 이름 · 점수 없이 날짜 · 별 · 칭찬 스티커만 그린 그림 한 장 (기기 안에서 만들고, 서버로 보내지 않음)
async function bragImage(stars, stickers) {
  const W = 1080;
  const cv = el('canvas', { width: W, height: W });
  const x = cv.getContext('2d');
  try { await document.fonts.load('80px Jua'); } catch {}
  x.fillStyle = '#fbf8f2';
  x.fillRect(0, 0, W, W);
  for (const [c, cx, cy, r] of [['#ffe3b8', 150, 170, 220], ['#d8efd3', 930, 250, 240], ['#dcebfb', 900, 920, 260], ['#fbd9df', 140, 900, 220]]) {
    x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
  }
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(mascotSvg('happy').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))}`;
  try { await img.decode(); x.drawImage(img, W / 2 - 170, 90, 340, 340); } catch {}
  const d = new Date();
  x.textAlign = 'center';
  x.font = '44px Jua, sans-serif'; x.fillStyle = '#8a7a62';
  x.fillText(`${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`, W / 2, 505);
  x.font = '100px Jua, sans-serif'; x.fillStyle = '#4a3f31';
  x.fillText('오늘의 학습', W / 2, 630);
  x.fillText('다 했어요!', W / 2, 745);
  x.font = '88px sans-serif';
  x.fillText('⭐'.repeat(Math.max(1, stars)), W / 2, 870);
  x.font = '46px Jua, sans-serif'; x.fillStyle = '#3f8a55';
  x.fillText(`칭찬 스티커 ${stickers}개 모았어요`, W / 2, 950);
  x.font = '34px Jua, sans-serif'; x.fillStyle = '#a0907a';
  x.fillText('쑥쑥 생각놀이 · ssukssuknori.app', W / 2, 1035);
  return new Promise((r) => cv.toBlob(r, 'image/png'));
}

async function shareBrag(stars) {
  const url = `${SITE_URL}?qr=brag`;
  const text = '오늘의 학습을 다 했어요! 🌱 칭찬해 주세요.';
  try {
    const blob = await bragImage(stars, stickerCount());
    const file = new File([blob], 'ssukssuk-today.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: `${text}\n${url}` });
      return;
    }
    if (navigator.share) {
      await navigator.share({ title: '쑥쑥 생각놀이', text, url });
      return;
    }
    // 공유 창이 없는 컴퓨터: 그림을 내려받아 직접 보내게
    const a = el('a', { href: URL.createObjectURL(blob), download: 'ssukssuk-today.png' });
    document.body.append(a);
    a.click();
    a.remove();
    toast('그림을 저장했어요. 가족 단톡방에 보내 주세요 💌');
  } catch {}
}

/* ---------- 쑥쑥 마을 (가상 마을에서 미리 연습하기) ---------- */
// 실제로 가기 전에 마트 · 버스 · 병원을 화면에서 한 단계씩 해 보는 곳 (사전 노출 · 비디오 모델링처럼)
// 한 화면에 할 일은 하나, 갑작스러운 소리나 번쩍임 없이, 실패 없이 끝까지 가도록
const VILLAGE_PLACES = [
  { id: 'home', icon: '🏠', name: '우리 집', x: 18, y: 19, color: '#fde2e2' },
  { id: 'dress', icon: '👕', name: '옷 입기', x: 50, y: 17, color: '#dcefff' },
  { id: 'shop', icon: '🛒', name: '마트', x: 82, y: 19, color: '#fff1c9' },
  { id: 'cross', icon: '🚦', name: '횡단보도', x: 15, y: 53, color: '#e8f3e1' },
  { id: 'playground', icon: '🛝', name: '놀이터', x: 85, y: 53, color: '#fdeccf' },
  { id: 'bus', icon: '🚏', name: '버스 정류장', x: 18, y: 83, color: '#dbeefd' },
  { id: 'farm', icon: '🐮', name: '농장', x: 50, y: 87, color: '#eef6dc' },
  { id: 'hospital', icon: '🏥', name: '병원', x: 82, y: 83, color: '#e3f3e6' },
];
const VILLAGE_DONE_KEY = 'villageDone';
const villageDone = () => store.get(VILLAGE_DONE_KEY, 0);
const villageCounts = () => store.get('villageCounts', {}); // 장소별로 끝낸 횟수 (도장)
const villageBonus = () => store.get('villageBonus', 0); // 보물상자로 받은 별
const SCENE_PLACES = () => VILLAGE_PLACES.filter((p) => p.id !== 'home');

// 오늘의 미션: 날마다 정해지는 장소 3곳. 다 하면 보물상자
function todayMission() {
  const date = dateKey(new Date());
  const saved = store.get('villageMission', null);
  if (saved?.date === date) return saved;
  const ids = withRng(`mission:${date}`, () => sample(SCENE_PLACES().map((p) => p.id), 3));
  const m = { date, ids, done: [], claimed: false };
  store.set('villageMission', m);
  return m;
}

// 배지
const VILLAGE_BADGES = [
  { icon: '🥉', name: '첫 나들이', desc: '마을에서 첫 도장을 받았어요', ok: (n) => n.stamps >= 1 },
  { icon: '🥈', name: '마을 탐험가', desc: '도장 4개를 모았어요', ok: (n) => n.stamps >= 4 },
  { icon: '🥇', name: '마을 박사', desc: '도장 7개를 모두 모았어요', ok: (n) => n.stamps >= 7 },
  { icon: '🏆', name: '미션 대장', desc: '오늘의 미션을 3번 끝냈어요', ok: (n) => n.missions >= 3 },
  { icon: '💎', name: '연습 왕', desc: '마을 연습을 20번 했어요', ok: (n) => n.done >= 20 },
  { icon: '🎉', name: '축제 친구', desc: '계절 축제나 생일 파티를 했어요', ok: (n) => n.fest >= 1 },
];
const stampCount = () => SCENE_PLACES().filter((p) => villageCounts()[p.id]).length;
const badgeStats = () => ({ stamps: stampCount(), missions: store.get('missionClears', 0), done: villageDone(), fest: EVENT_IDS.reduce((t, id) => t + (villageCounts()[id] ?? 0), 0) });
const earnedBadges = () => VILLAGE_BADGES.filter((b) => b.ok(badgeStats()));

// 쑥쑥이 꾸미기: 몸 색깔과 머리 위 모양 (별로 열림)
const LOOK_COLORS = [['#a9dea1', '연두', 0], ['#ffe38a', '노랑', 1], ['#f9c4d2', '분홍', 3], ['#b9dcf7', '하늘', 5], ['#d9c8f2', '보라', 7], ['#ffd2b0', '살구', 9]];
const LOOK_TOPS = [['leaf', '새싹 잎', 0], ['clover', '네잎클로버', 2], ['flower', '꽃', 4], ['heart', '하트', 6], ['star', '별', 10], ['tulip', '튤립', 14]];
function currentLook() {
  const stars = roomStars();
  const want = store.get('look', {});
  const color = LOOK_COLORS.find(([c, , cost]) => c === want.color && stars >= cost)?.[0] ?? LOOK_COLORS[0][0];
  const top = LOOK_TOPS.find(([t, , cost]) => t === want.top && stars >= cost)?.[0] ?? 'leaf';
  return { color, top };
}
function lookMascot(mood, look = currentLook()) {
  const node = el('span', { class: 'mascot' });
  node.innerHTML = mascotSvg(mood, look);
  return node;
}
function hero(mood = 'smile', cls = '') {
  return el('span', { class: `hero ${cls}` }, lookMascot(mood));
}

/* ---------- 쑥쑥 마을 그림 (직접 그린 SVG) ---------- */
// 건물은 80×80 칸 안에 그림. 바닥 그림자 · 부드러운 색 · 굵은 외곽선 없이
const SHADOW = '<ellipse cx="40" cy="75" rx="31" ry="5" fill="#000" opacity=".12"/>';
const VILLAGE_ART = {
  home: `${SHADOW}
    <rect x="15" y="36" width="50" height="37" rx="4" fill="#fff4e2"/><rect x="15" y="36" width="50" height="6" fill="#f3e3c6"/>
    <g class="smoke"><circle cx="57" cy="8" r="3.5" fill="#fff"/><circle cx="60" cy="2" r="4.5" fill="#fff"/><circle cx="56" cy="-5" r="5" fill="#fff"/></g>
    <rect x="53" y="12" width="8" height="16" rx="1.5" fill="#c9604f"/>
    <path d="M7 40 L40 11 L73 40 Z" fill="#ef7d6a"/><path d="M7 40 L40 11 L40 17 L13 41 Z" fill="#f59a87"/>
    <rect x="34" y="50" width="13" height="23" rx="3" fill="#b9825a"/><circle cx="44" cy="62" r="1.3" fill="#ffd76e"/>
    <rect x="19" y="47" width="11" height="10" rx="2" fill="#bfe3f7"/><rect x="51" y="47" width="11" height="10" rx="2" fill="#bfe3f7"/>
    <path d="M24.5 47 V57 M19 52 H30 M56.5 47 V57 M51 52 H62" stroke="#fff" stroke-width="1.4"/>`,
  dress: `${SHADOW}
    <rect x="10" y="28" width="60" height="45" rx="4" fill="#fdf6ec"/>
    <rect x="20" y="8" width="40" height="15" rx="5" fill="#5b9be0"/>
    <path d="M34 11 L31 13 L32.5 16 L34 15 V21 H46 V15 L47.5 16 L49 13 L46 11 Q40 14 34 11 Z" fill="#fff"/>
    <path d="M8 28 H72 V36 Q68 40 64 36 Q60 40 56 36 Q52 40 48 36 Q44 40 40 36 Q36 40 32 36 Q28 40 24 36 Q20 40 16 36 Q12 40 8 36 Z" fill="#7cb7ec"/>
    <path d="M16 28 V36 M32 28 V36 M48 28 V36 M64 28 V36" stroke="#fff" stroke-width="6" opacity=".9"/>
    <rect x="15" y="44" width="24" height="20" rx="3" fill="#dceefd"/><path d="M22 49 L20 51 L21 53 L22 52.5 V60 H32 V52.5 L33 53 L34 51 L32 49 Q27 51 22 49 Z" fill="#f29bb5"/>
    <rect x="46" y="46" width="16" height="27" rx="3" fill="#9fc6ee"/><rect x="47.5" y="48" width="13" height="23" rx="2" fill="#cfe6fb"/>`,
  shop: `${SHADOW}
    <rect x="5" y="28" width="70" height="45" rx="4" fill="#fffaf0"/>
    <rect x="14" y="8" width="52" height="16" rx="5" fill="#4fb06f"/>
    <text x="40" y="20.5" text-anchor="middle" font-family="Jua, sans-serif" font-size="11" fill="#fff">마트</text>
    <path d="M3 28 H77 V36 Q73 40 69 36 Q65 40 61 36 Q57 40 53 36 Q49 40 45 36 Q41 40 37 36 Q33 40 29 36 Q25 40 21 36 Q17 40 13 36 Q9 40 5 36 L3 36 Z" fill="#6cc08a"/>
    <path d="M12 28 V36 M28 28 V36 M44 28 V36 M60 28 V36" stroke="#fff" stroke-width="6" opacity=".85"/>
    <rect x="28" y="45" width="24" height="28" rx="2" fill="#9fd3c7"/><path d="M40 45 V73" stroke="#fff" stroke-width="1.5"/><rect x="30" y="47" width="8.5" height="24" fill="#d8f1eb"/><rect x="41.5" y="47" width="8.5" height="24" fill="#d8f1eb"/>
    <rect x="9" y="44" width="15" height="13" rx="2" fill="#ffe7a8"/><circle cx="13.5" cy="50" r="2.6" fill="#ef4444"/><circle cx="19" cy="51" r="2.6" fill="#f6a46b"/>
    <rect x="56" y="44" width="15" height="13" rx="2" fill="#ffe7a8"/><path d="M59 52 Q63 46 68 51" stroke="#facc15" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  cross: `<ellipse cx="40" cy="75" rx="31" ry="5" fill="#000" opacity=".1"/>
    <g fill="#fff"><rect x="10" y="62" width="9" height="12" rx="1"/><rect x="24" y="62" width="9" height="12" rx="1"/><rect x="38" y="62" width="9" height="12" rx="1"/><rect x="52" y="62" width="9" height="12" rx="1"/><rect x="66" y="62" width="6" height="12" rx="1"/></g>
    <rect x="37" y="26" width="6" height="40" rx="2" fill="#8a929c"/>
    <rect x="29" y="4" width="22" height="40" rx="7" fill="#3a3f47"/>
    <circle cx="40" cy="14" r="5.5" fill="#ef4444"/><circle cx="40" cy="26" r="5.5" fill="#facc15" opacity=".45"/><circle cx="40" cy="38" r="5.5" fill="#22c55e" opacity=".45"/>`,
  playground: `${SHADOW}
    <rect x="6" y="64" width="68" height="9" rx="4" fill="#f6e3b4"/>
    <path d="M12 72 L22 22 M34 72 L22 22" stroke="#7cb7ec" stroke-width="4" stroke-linecap="round"/>
    <path d="M14 34 H30 M13 46 H31 M11 58 H33" stroke="#7cb7ec" stroke-width="2.5"/>
    <rect x="18" y="20" width="10" height="5" rx="2" fill="#5b9be0"/>
    <path d="M27 24 Q36 30 40 50 Q43 66 52 68" stroke="#f6a46b" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M52 72 L60 26 L70 72" stroke="#f29bb5" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M56 26 H66" stroke="#f29bb5" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M58 28 V52 M64 28 V52" stroke="#a7988a" stroke-width="1.3"/><rect x="55.5" y="51" width="11" height="3.5" rx="1.5" fill="#ffd76e"/>`,
  bus: `${SHADOW}
    <rect x="8" y="18" width="52" height="7" rx="3" fill="#4c8bd6"/>
    <rect x="11" y="25" width="3.5" height="47" fill="#9aa6b2"/><rect x="53" y="25" width="3.5" height="47" fill="#9aa6b2"/>
    <rect x="14.5" y="28" width="38.5" height="30" fill="#dceefd" opacity=".85"/>
    <rect x="18" y="56" width="31" height="5" rx="2" fill="#c78b5b"/><rect x="20" y="61" width="3" height="11" fill="#a96f45"/><rect x="44" y="61" width="3" height="11" fill="#a96f45"/>
    <rect x="66" y="22" width="3" height="51" fill="#8a929c"/>
    <circle cx="67.5" cy="18" r="9" fill="#ffd76e"/><rect x="61.5" y="13" width="12" height="9" rx="2" fill="#4c8bd6"/><rect x="63" y="14.5" width="9" height="3.5" fill="#dceefd"/><circle cx="64" cy="23" r="1.4" fill="#3a3f47"/><circle cx="71" cy="23" r="1.4" fill="#3a3f47"/>`,
  farm: `${SHADOW}
    <rect x="18" y="32" width="44" height="41" fill="#e45f4f"/>
    <path d="M13 36 L40 11 L67 36 Z" fill="#b8473a"/><path d="M13 36 L40 11 L40 16 L18 37 Z" fill="#cc5547"/>
    <rect x="32" y="20" width="16" height="9" rx="2" fill="#fff4e2"/>
    <rect x="29" y="47" width="22" height="26" fill="#fff4e2"/><path d="M29 47 L51 73 M51 47 L29 73" stroke="#e45f4f" stroke-width="3"/>
    <g fill="#fff"><rect x="3" y="58" width="3" height="15" rx="1"/><rect x="11" y="58" width="3" height="15" rx="1"/><rect x="66" y="58" width="3" height="15" rx="1"/><rect x="74" y="58" width="3" height="15" rx="1"/></g>
    <path d="M2 62 H17 M63 62 H78 M2 68 H17 M63 68 H78" stroke="#fff" stroke-width="2"/>`,
  hospital: `${SHADOW}
    <rect x="10" y="20" width="60" height="53" rx="4" fill="#ffffff"/><rect x="10" y="20" width="60" height="7" rx="3" fill="#9fd3c7"/>
    <circle cx="40" cy="14" r="10" fill="#fff"/><rect x="37" y="7" width="6" height="14" rx="1.5" fill="#ef5b5b"/><rect x="33" y="11" width="14" height="6" rx="1.5" fill="#ef5b5b"/>
    <g fill="#bfe3f7"><rect x="15" y="32" width="10" height="9" rx="2"/><rect x="28" y="32" width="10" height="9" rx="2"/><rect x="42" y="32" width="10" height="9" rx="2"/><rect x="55" y="32" width="10" height="9" rx="2"/>
    <rect x="15" y="45" width="10" height="9" rx="2"/><rect x="55" y="45" width="10" height="9" rx="2"/></g>
    <rect x="30" y="50" width="20" height="23" rx="2" fill="#9fd3c7"/><path d="M40 50 V73" stroke="#fff" stroke-width="1.5"/>`,
};

// 마을 바닥: 풀밭 · 길(인도 · 차선) · 나무 · 꽃 · 연못 (360×360)
const VILLAGE_GROUND_ART = `<svg viewBox="0 0 360 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <radialGradient id="vg2" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#e9f7dd"/><stop offset="1" stop-color="#c6e5b2"/></radialGradient>
    <g id="tree"><ellipse cx="0" cy="13" rx="10" ry="3" fill="#000" opacity=".1"/><rect x="-2" y="2" width="4" height="11" rx="1" fill="#a7774f"/><circle cx="0" cy="-4" r="10" fill="#7cc48f"/><circle cx="-5" cy="0" r="7" fill="#6cb880"/><circle cx="5" cy="-1" r="7" fill="#8fd19e"/></g>
    <g id="flw"><circle r="2.4" fill="#f29bb5"/><circle cx="4" cy="2" r="2" fill="#ffd76e"/><circle cx="-3" cy="3" r="2" fill="#fff"/></g>
  </defs>
  <rect width="360" height="360" fill="url(#vg2)"/>
  <g fill="#d6eec8" opacity=".8"><circle cx="110" cy="110" r="22"/><circle cx="250" cy="250" r="26"/><circle cx="252" cy="108" r="18"/><circle cx="108" cy="252" r="18"/></g>
  <rect x="58" y="157" width="244" height="46" rx="14" fill="#f4ead2"/><rect x="157" y="58" width="46" height="244" rx="14" fill="#f4ead2"/>
  <rect x="64" y="163" width="232" height="34" rx="10" fill="#a9b0b8"/><rect x="163" y="64" width="34" height="232" rx="10" fill="#a9b0b8"/>
  <path d="M74 180 H158 M202 180 H286 M180 74 V158 M180 202 V286" stroke="#fff" stroke-width="2.5" stroke-dasharray="9 8" stroke-linecap="round"/>
  <g fill="#fff" opacity=".95"><rect x="139" y="166" width="6" height="28" rx="1"/><rect x="148" y="166" width="6" height="28" rx="1"/><rect x="206" y="166" width="6" height="28" rx="1"/><rect x="215" y="166" width="6" height="28" rx="1"/></g>
  <ellipse cx="112" cy="250" rx="30" ry="15" fill="#a7d8f0"/><ellipse cx="106" cy="246" rx="11" ry="3.5" fill="#d9f1fb"/>
  <use href="#tree" x="128" y="118"/><use href="#tree" x="236" y="122"/><use href="#tree" x="246" y="236"/><use href="#tree" x="34" y="132"/><use href="#tree" x="326" y="228"/><use href="#tree" x="320" y="128"/>
  <use href="#flw" x="104" y="120"/><use href="#flw" x="262" y="104"/><use href="#flw" x="236" y="266"/><use href="#flw" x="142" y="236"/><use href="#flw" x="60" y="300"/><use href="#flw" x="300" y="64"/>
</svg>`;

// 장면 위쪽 배경 그림 (360×110)
const SCENE_BACKDROPS = {
  shop: `<rect width="360" height="110" fill="#fff6e0"/>
    <g fill="#e9d3a6"><rect y="34" width="360" height="5"/><rect y="72" width="360" height="5"/></g>
    ${[...Array(16)].map((_, k) => `<rect x="${8 + k * 22}" y="${14 + (k % 3) * 2}" width="16" height="${20 - (k % 3) * 2}" rx="3" fill="${['#ef8a7a', '#7cb7ec', '#8fd19e', '#ffd76e'][k % 4]}"/>`).join('')}
    ${[...Array(16)].map((_, k) => `<circle cx="${18 + k * 22}" cy="62" r="${7 + (k % 2) * 2}" fill="${['#ef4444', '#facc15', '#f6a46b', '#6cc08a'][k % 4]}"/>`).join('')}
    <rect y="96" width="360" height="14" fill="#f3e3c6"/>`,
  bus: `<rect width="360" height="110" fill="#e7f1fb"/>
    <rect x="12" y="14" width="336" height="70" rx="14" fill="#cbe7ff"/>
    <g class="bd-move"><circle cx="40" cy="70" r="18" fill="#8fd19e"/><circle cx="130" cy="74" r="14" fill="#7cc48f"/><rect x="190" y="44" width="34" height="40" fill="#f3d7cf"/><rect x="232" y="54" width="26" height="30" fill="#fde9d6"/><circle cx="300" cy="70" r="20" fill="#8fd19e"/></g>
    <rect x="12" y="78" width="336" height="6" fill="#a9b0b8"/>
    <path d="M120 14 V84 M240 14 V84" stroke="#e7f1fb" stroke-width="8"/>
    <g fill="none" stroke="#9aa6b2" stroke-width="3"><path d="M60 0 V8"/><circle cx="60" cy="13" r="5"/><path d="M180 0 V8"/><circle cx="180" cy="13" r="5"/><path d="M300 0 V8"/><circle cx="300" cy="13" r="5"/></g>
    <rect y="92" width="360" height="18" fill="#5b9be0"/>`,
  hospital: `<rect width="360" height="110" fill="#eef8f5"/>
    <rect y="80" width="360" height="30" fill="#d6ece6"/>
    <circle cx="300" cy="38" r="20" fill="#fff"/><rect x="295" y="24" width="10" height="28" rx="2" fill="#ef5b5b"/><rect x="286" y="33" width="28" height="10" rx="2" fill="#ef5b5b"/>
    <rect x="30" y="20" width="70" height="44" rx="6" fill="#fff"/><rect x="36" y="26" width="58" height="32" rx="4" fill="#bfe3f7"/>
    <g fill="#9fd3c7"><rect x="140" y="60" width="26" height="22" rx="5"/><rect x="172" y="60" width="26" height="22" rx="5"/><rect x="204" y="60" width="26" height="22" rx="5"/></g>`,
  cross: `<rect width="360" height="110" fill="#e9f5fd"/>
    <g fill="#f3d7cf"><rect x="10" y="20" width="60" height="56"/><rect x="290" y="28" width="60" height="48"/></g><g fill="#fde9d6"><rect x="80" y="36" width="44" height="40"/><rect x="236" y="14" width="46" height="62"/></g>
    <rect y="76" width="360" height="34" fill="#a9b0b8"/>
    <g fill="#fff">${[...Array(12)].map((_, k) => `<rect x="${12 + k * 30}" y="82" width="16" height="22" rx="2"/>`).join('')}</g>`,
  playground: `<rect width="360" height="110" fill="#e9f5fd"/>
    <circle cx="320" cy="26" r="16" fill="#ffd76e"/>
    <path d="M0 80 Q90 60 180 78 T360 74 V110 H0 Z" fill="#a9db9a"/>
    <path d="M60 96 L76 40 M92 96 L76 40" stroke="#7cb7ec" stroke-width="4"/><path d="M82 46 Q100 60 104 80 Q108 94 122 96" stroke="#f6a46b" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M220 96 L236 44 L252 96 M236 44 H276 M276 44 L292 96" stroke="#f29bb5" stroke-width="3.5" fill="none"/><path d="M256 46 V76 M266 46 V76" stroke="#a7988a" stroke-width="1.3"/><rect x="252" y="75" width="18" height="4" rx="2" fill="#ffd76e"/>`,
  farm: `<rect width="360" height="110" fill="#e9f5fd"/>
    <path d="M0 70 Q80 40 170 66 T360 58 V110 H0 Z" fill="#b8e0a4"/><path d="M0 90 Q120 74 240 92 T360 88 V110 H0 Z" fill="#9fd38b"/>
    <rect x="250" y="34" width="56" height="44" fill="#e45f4f"/><path d="M244 38 L278 14 L312 38 Z" fill="#b8473a"/><rect x="268" y="52" width="20" height="26" fill="#fff4e2"/>
    <g fill="#fff"><rect x="20" y="70" width="4" height="22"/><rect x="50" y="70" width="4" height="22"/><rect x="80" y="70" width="4" height="22"/><rect x="110" y="70" width="4" height="22"/></g><path d="M18 76 H116 M18 86 H116" stroke="#fff" stroke-width="3"/>`,
  snowman: `<rect width="360" height="110" fill="#dcecf8"/>
    <path d="M0 70 Q90 50 180 68 T360 62 V110 H0 Z" fill="#fff"/><path d="M0 92 Q120 80 240 94 T360 90 V110 H0 Z" fill="#eef6fd"/>
    <g fill="#fff">${[...Array(18)].map((_, k) => `<circle cx="${(k * 53) % 360}" cy="${8 + ((k * 29) % 56)}" r="${2 + (k % 3)}"/>`).join('')}</g>
    <path d="M300 70 L316 36 L332 70 Z" fill="#6cb880"/><path d="M304 56 L316 28 L328 56 Z" fill="#7cc48f"/><path d="M300 70 L316 36 L332 70 Z" fill="#fff" opacity=".35"/>`,
  birthday: `<rect width="360" height="110" fill="#fff0f5"/>
    <path d="M0 10 Q45 34 90 10 Q135 34 180 10 Q225 34 270 10 Q315 34 360 10" stroke="#e9b4c4" stroke-width="2" fill="none"/>
    ${[...Array(8)].map((_, k) => `<path d="M${22 + k * 45} 16 l10 0 l-5 14 z" fill="${['#f29bb5', '#ffd76e', '#7cb7ec', '#8fd19e'][k % 4]}"/>`).join('')}
    ${[[40, 60, '#f29bb5'], [80, 50, '#7cb7ec'], [290, 56, '#ffd76e'], [325, 48, '#8fd19e']].map(([x, y, c]) => `<ellipse cx="${x}" cy="${y}" rx="13" ry="16" fill="${c}"/><path d="M${x} ${y + 16} q4 10 -2 20" stroke="#c9b8a8" fill="none"/>`).join('')}
    <rect y="94" width="360" height="16" fill="#fde2ec"/>`,
  spring: `<rect width="360" height="110" fill="#eaf6ff"/><circle cx="320" cy="24" r="14" fill="#ffd76e"/>
    <path d="M0 76 Q100 60 200 74 T360 70 V110 H0 Z" fill="#b8e0a4"/>
    ${[...Array(9)].map((_, k) => `<g transform="translate(${20 + k * 38} ${78 + (k % 2) * 8})"><path d="M0 0 V14" stroke="#6cb880" stroke-width="2"/><circle r="6" fill="${['#f29bb5', '#ffd76e', '#fff', '#f6a46b'][k % 4]}"/><circle r="2.4" fill="#f6a46b"/></g>`).join('')}`,
  summer: `<rect width="360" height="110" fill="#d6f1fb"/><circle cx="60" cy="26" r="16" fill="#ffd76e"/>
    <rect y="58" width="360" height="30" fill="#7cc8ea"/><path d="M0 64 q15 -6 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0" stroke="#fff" stroke-width="2" fill="none"/>
    <rect y="86" width="360" height="24" fill="#f6e3b4"/><path d="M290 86 L300 40 L310 86" fill="none" stroke="#a7774f" stroke-width="3"/><path d="M270 46 Q300 22 330 46 Z" fill="#ef6b5b"/>`,
  autumn: `<rect width="360" height="110" fill="#fdf1e3"/>
    <path d="M0 80 Q100 66 200 80 T360 76 V110 H0 Z" fill="#e8c48c"/>
    ${[[50, '#f6a46b'], [140, '#ef6b5b'], [250, '#facc15'], [320, '#f6a46b']].map(([x, c]) => `<rect x="${x - 3}" y="52" width="6" height="30" fill="#a7774f"/><circle cx="${x}" cy="44" r="20" fill="${c}"/>`).join('')}
    ${[...Array(10)].map((_, k) => `<circle cx="${15 + k * 35}" cy="${92 + (k % 3) * 4}" r="3" fill="${['#ef6b5b', '#facc15', '#a7774f'][k % 3]}"/>`).join('')}`,
  dress: `<rect width="360" height="110" fill="#fdf2e6"/>
    <rect x="120" y="10" width="120" height="80" rx="8" fill="#fff"/><rect x="128" y="18" width="104" height="64" rx="4" fill="#cbe7ff"/>
    <path d="M120 10 Q150 50 136 90 L120 90 Z M240 10 Q210 50 224 90 L240 90 Z" fill="#f29bb5" opacity=".85"/>
    <rect x="30" y="30" width="60" height="70" rx="6" fill="#e9b47e"/><path d="M60 30 V100" stroke="#d79a62" stroke-width="2"/>
    <rect x="270" y="40" width="60" height="6" rx="3" fill="#a7988a"/><path d="M282 46 L276 70 H294 L288 46 M310 46 L304 74 H322 L316 46" fill="#7cb7ec"/>`,
};

function svgArt(body, viewBox, cls, aspect = 'xMidYMid meet') {
  const n = el('span', { class: cls, 'aria-hidden': 'true' });
  n.innerHTML = `<svg viewBox="${viewBox}" preserveAspectRatio="${aspect}">${body}</svg>`;
  return n;
}

function villageCard() {
  const m = todayMission();
  const stars = roomStars();
  const s = currentSeason();
  // 미니 마을 그림: 건물 다섯 채 + 길 + 내 쑥쑥이
  const scene = el('button', { class: 'vh-scene', 'aria-label': '쑥쑥 마을로 가기', onclick: showVillage });
  const builds = ['home', 'shop', 'playground', 'hospital', 'farm'];
  const winter = s.id === 'winter';
  const hill1 = winter ? '#e3eef8' : '#bfe3a9', hill2 = winter ? '#f4f9fe' : '#a6d891';
  const cloud = (x, y, k) => `<g class="vh-cloud" style="animation-delay:${-k * 9}s"><g transform="translate(${x} ${y})" fill="#fff"><ellipse cx="0" cy="6" rx="22" ry="8"/><circle cx="-8" cy="1" r="9"/><circle cx="6" cy="-2" r="11"/><circle cx="17" cy="4" r="7"/></g></g>`;
  scene.innerHTML = `<svg viewBox="0 0 360 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="vhsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${winter ? '#cfe4f6' : '#b9e3fb'}"/><stop offset="1" stop-color="#f1f9ff"/></linearGradient>
      <radialGradient id="vhsun"><stop offset="0" stop-color="#fff6c8"/><stop offset=".55" stop-color="#ffd76e"/><stop offset="1" stop-color="#ffd76e" stop-opacity="0"/></radialGradient>
      <g id="vhtree"><ellipse cx="0" cy="11" rx="8" ry="2.2" fill="#000" opacity=".12"/><rect x="-1.6" y="2" width="3.2" height="9" rx="1" fill="#a7774f"/><circle cx="0" cy="-3" r="8" fill="${winter ? '#8cc79c' : '#7cc48f'}"/><circle cx="-4" cy="0" r="5.5" fill="#6cb880"/><circle cx="4" cy="-1" r="5.5" fill="#8fd19e"/>${winter ? '<path d="M-7 -6 Q0 -13 7 -6 Q0 -9 -7 -6Z" fill="#fff"/>' : ''}</g>
    </defs>
    <rect width="360" height="120" fill="url(#vhsky)"/>
    <circle cx="34" cy="24" r="26" fill="url(#vhsun)"/><circle cx="34" cy="24" r="10" fill="#ffd25c"/>
    ${cloud(110, 18, 0)}${cloud(250, 12, 1)}
    <path d="M128 26 q4 -4 8 0 q4 -4 8 0" stroke="#7a8794" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M150 18 q3 -3 6 0 q3 -3 6 0" stroke="#7a8794" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <path d="M0 70 Q60 46 130 62 T260 56 T360 60 V120 H0 Z" fill="${hill1}"/>
    <path d="M0 84 Q90 66 180 80 T360 76 V120 H0 Z" fill="${hill2}"/>
    ${[['home', 0, 40], ['shop', 66, 38], ['playground', 136, 42], ['hospital', 210, 36], ['farm', 284, 40]].map(([id, x, y]) => `<g transform="translate(${x + 4} ${y}) scale(.68)">${VILLAGE_ART[id]}</g>`).join('')}
    <use href="#vhtree" x="60" y="80"/><use href="#vhtree" x="128" y="82"/><use href="#vhtree" x="202" y="80"/><use href="#vhtree" x="278" y="82"/><use href="#vhtree" x="352" y="80"/>
    <rect x="0" y="92" width="360" height="7" fill="#f4ead2"/><rect x="0" y="98.5" width="360" height="1.5" fill="#e2d3b0"/>
    ${[22, 96, 170, 244, 318].map((x, k) => `<g transform="translate(${x} 95)"><circle r="1.8" fill="${['#f29bb5', '#ffd76e', '#fff', '#f6a46b', '#f29bb5'][k]}"/><circle cx="5" cy="1" r="1.5" fill="#ffd76e"/></g>`).join('')}
    <rect x="0" y="100" width="360" height="20" fill="#a3abb4"/>
    <path d="M6 110 H354" stroke="#fff" stroke-width="2" stroke-dasharray="11 9" stroke-linecap="round"/>
    <g fill="#fff" opacity=".9">${[0, 1, 2, 3, 4].map((k) => `<rect x="${118 + k * 7}" y="101" width="4" height="18" rx="1"/>`).join('')}</g>
  </svg>`;
  scene.append(
    el('span', { class: 'vh-hero' }, hero('happy'), el('span', { class: 'vtalk' }, m.claimed ? '내일 또 놀자!' : '놀러 와!')),
    el('span', { class: `vfx fx-${s.id}` }, [...Array(7)].map((_, k) => el('i', { style: `left:${(k * 41) % 100}%;animation-delay:${-(k * 1.6)}s;animation-duration:${8 + (k % 3) * 2}s;font-size:${11 + (k % 3) * 3}px` }, s.fx))));

  const missionDone = m.done.length;
  scene.append(
    el('span', { class: 'vh-fest-chip', role: 'button', onclick: (e) => { e.stopPropagation(); playScene(s.make()); } }, `${s.icon} 축제`));
  return el('section', { class: 'village-home compact' },
    el('button', { class: 'vh-head', onclick: showVillage },
      el('span', { class: 'vh-title' }, '🏘️ 쑥쑥 마을'),
      el('span', { class: 'vh-sub' }, '마트 · 버스 · 병원을 미리 연습해요'),
      el('span', { class: 'faq-go' }, '›')),
    scene,
    el('div', { class: 'vh-row' },
      el('span', { class: 'vh-mini' }, `⭐ ${stars}`),
      el('span', { class: 'vh-mini' }, `🎒 ${stampCount()}/${SCENE_PLACES().length}`),
      el('button', { class: `vh-mini mission${missionDone >= 3 && !m.claimed ? ' ready' : ''}`, onclick: showVillage },
        m.claimed ? '🎉 미션 완료' : missionDone >= 3 ? '🎁 보물상자!' : `🗺️ 미션 ${missionDone}/3`,
        el('span', { class: 'vh-mission-icons' }, m.ids.map((id) => el('span', { class: m.done.includes(id) ? 'got' : '' }, VILLAGE_PLACES.find((x) => x.id === id).icon)))),
      el('button', { class: 'vh-go small', 'aria-label': '마을로 놀러 가기', onclick: showVillage }, '▶')));
}

// 마을 바닥 그림 (풀밭 · 길 · 차선 · 연못)
const VILLAGE_GROUND = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
  <defs><radialGradient id="vg" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#e6f5da"/><stop offset="1" stop-color="#c9e7b8"/></radialGradient></defs>
  <rect width="100" height="100" fill="url(#vg)"/>
  <g fill="#bfe0a9" opacity=".6"><circle cx="30" cy="30" r="5"/><circle cx="70" cy="68" r="6"/><circle cx="68" cy="28" r="4"/><circle cx="30" cy="72" r="4"/></g>
  <rect x="4" y="44" width="92" height="12" rx="4" fill="#efe2c4"/><rect x="44" y="4" width="12" height="92" rx="4" fill="#efe2c4"/>
  <rect x="4" y="44" width="92" height="12" rx="4" fill="none" stroke="#e2d1aa" stroke-width=".6"/>
  <path d="M8 50 H40 M60 50 H92 M50 8 V40 M50 60 V92" stroke="#fff" stroke-width="1" stroke-dasharray="3 3"/>
  <g fill="#fff" opacity=".9"><rect x="41" y="45" width="2" height="10"/><rect x="57" y="45" width="2" height="10"/></g>
  <ellipse cx="33" cy="66" rx="7" ry="4" fill="#a7d8f0"/><ellipse cx="31.5" cy="65" rx="2.5" ry="1" fill="#d9f1fb"/>
</svg>`;

function showVillage() {
  stopSpeak();
  const at = VILLAGE_PLACES.find((p) => p.id === store.get('villagePos', '')) ?? { x: 50, y: 50 };
  const talk = el('span', { class: 'vtalk' }, '어디 갈까?');
  const walker = el('div', { class: 'vwalker', style: `left:${at.x}%;top:${at.y}%` }, hero('smile'), talk);
  const mission = todayMission();
  const counts = villageCounts();
  let moving = false;
  const map = el('div', { class: `vmap art${currentSeason().id === 'winter' ? ' winter' : ''}` },
    el('div', { class: 'vground' }),
    el('div', { class: 'vcloud c1' }, '☁️'), el('div', { class: 'vcloud c2' }, '☁️'),
    ...villageLife(),
    ...seedVillageTrees(),
    seasonFx(),
    VILLAGE_PLACES.map((p) => {
      const n = counts[p.id] ?? 0;
      const isMission = mission.ids.includes(p.id);
      const missionDone = mission.done.includes(p.id);
      return el('button', {
        class: `vplace${isMission && !missionDone ? ' quest' : ''}`, style: `left:${p.x}%;top:${p.y}%;--c:${p.color}`,
        'aria-label': `${p.name}${isMission ? (missionDone ? ', 오늘의 미션 끝' : ', 오늘의 미션') : ''}`,
        onclick: () => {
          if (moving) return;
          moving = true;
          speak(`${p.name}에 가요`);
          talk.textContent = `${p.name} 가자!`;
          walk(walker, at, p, () => { if (screenId === my) openPlace(p.id); });
          store.set('villagePos', p.id);
        },
      },
      isMission ? el('span', { class: `vquest${missionDone ? ' done' : ''}` }, missionDone ? '✅' : '⭐') : null,
      svgArt(VILLAGE_ART[p.id], '0 0 80 80', 'vbuild'), el('b', {}, p.name),
      p.id === 'home' ? null : el('small', { class: 'vpips' }, [0, 1, 2].map((k) => (k < Math.min(n, 3) ? '★' : '☆')).join('')));
    }),
    walker);
  map.firstChild.innerHTML = VILLAGE_GROUND_ART;

  const all = mission.done.length >= 3;
  const missionBar = el('div', { class: `vmission${all && !mission.claimed ? ' ready' : ''}` },
    el('b', {}, mission.claimed ? '🎉 오늘의 미션 완료!' : '🗺️ 오늘의 미션'),
    el('div', { class: 'vmission-icons' }, mission.ids.map((id) => {
      const p = VILLAGE_PLACES.find((x) => x.id === id);
      return el('span', { class: mission.done.includes(id) ? 'got' : '' }, p.icon, mission.done.includes(id) ? el('i', {}, '✓') : null);
    })),
    all && !mission.claimed
      ? el('button', { class: 'chest-btn pop', onclick: openChest }, '🎁 보물상자 열기')
      : el('small', {}, mission.claimed ? '내일 새 미션이 열려요' : `⭐ 표시한 곳 3곳을 다녀오면 보물상자! (${mission.done.length}/3)`));

  const my = mount(el('div', { class: 'screen village' },
    el('header', { class: 'guide-top' },
      el('button', { class: 'icon-btn', 'aria-label': '돌아가기', onclick: () => showHome() }, '←'),
      el('h1', {}, '🏘️ 쑥쑥 마을')),
    el('div', { class: 'vhud' },
      el('span', { class: 'vhud-pill' }, `⭐ ${roomStars()}`),
      el('button', { class: 'vhud-pill btn', onclick: showStamps }, `🎒 도장 ${stampCount()}/${SCENE_PLACES().length}`),
      el('button', { class: 'vhud-pill btn', onclick: showRoom }, '🎨 꾸미기')),
    missionBar,
    festivalBar(),
    map,
    el('p', { class: 'village-tip' }, '👪 내일 병원이나 마트에 간다면 오늘 미리 연습해 보세요. 한 번에 한 가지씩, 아이 속도에 맞춰 눌러요.'),
  ));
  speak(mission.claimed ? '쑥쑥 마을이에요. 가고 싶은 곳을 눌러요' : '쑥쑥 마을이에요. 별 표시가 있는 곳이 오늘의 미션이에요');
  return my;
}

// 길을 따라 걷기: 지금 자리 → 가운데 네거리 → 가고 싶은 곳
// 마을 곳곳의 움직이는 친구들: 누르면 소리를 내요
function poke(node, say, freqs) {
  speak(say);
  tone(freqs, 0.08);
  node.classList.remove('poked');
  void node.offsetWidth;
  node.classList.add('poked');
}
const CAR_SVG = (body, roof) => `<svg viewBox="0 0 40 24" aria-hidden="true"><ellipse cx="20" cy="22" rx="16" ry="2.5" fill="#000" opacity=".15"/><rect x="3" y="9" width="34" height="10" rx="5" fill="${body}"/><path d="M10 9 Q12 2 20 2 Q28 2 30 9 Z" fill="${roof}"/><rect x="13" y="4" width="6" height="5" rx="1.5" fill="#dff1ff"/><rect x="21" y="4" width="6" height="5" rx="1.5" fill="#dff1ff"/><circle cx="11" cy="19" r="3.6" fill="#3a3f47"/><circle cx="29" cy="19" r="3.6" fill="#3a3f47"/><circle cx="11" cy="19" r="1.4" fill="#cfd6dd"/><circle cx="29" cy="19" r="1.4" fill="#cfd6dd"/><circle cx="36" cy="13" r="1.5" fill="#ffe7a8"/></svg>`;
function villageLife() {
  const car = el('button', { class: 'vlife vcar h', 'aria-label': '자동차', onclick: () => poke(car, '빵빵!', [520, 520]) });
  car.innerHTML = CAR_SVG('#ef6b5b', '#f59a87');
  const bus = el('button', { class: 'vlife vcar v', 'aria-label': '버스', onclick: () => poke(bus, '부릉부릉!', [330, 392]) });
  bus.innerHTML = CAR_SVG('#ffc94d', '#ffd76e');
  const duck = el('button', { class: 'vlife vduck', 'aria-label': '오리', onclick: () => poke(duck, '꽥꽥!', [700, 600]) }, '🦆');
  const sheep = el('button', { class: 'vlife vsheep', 'aria-label': '양', onclick: () => poke(sheep, '메에~', [440, 400]) }, '🐑');
  const bf1 = el('button', { class: 'vlife vfly f1', 'aria-label': '나비', onclick: () => poke(bf1, '팔랑팔랑~', [900, 1100]) }, '🦋');
  const bf2 = el('button', { class: 'vlife vfly f2', 'aria-label': '무당벌레', onclick: () => poke(bf2, '안녕!', [880, 990]) }, '🐞');
  return [car, bus, duck, sheep, bf1, bf2];
}

function walk(walker, from, to, then) {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const path = [];
  if (from.x !== 50 || from.y !== 50) path.push({ x: 50, y: 50 });
  path.push(to);
  walker.classList.add('walking');
  let k = 0;
  const step = () => {
    if (k >= path.length) { walker.classList.remove('walking'); return setTimeout(then, 150); }
    walker.style.left = `${path[k].x}%`;
    walker.style.top = `${path[k].y}%`;
    k++;
    setTimeout(step, reduce ? 50 : 700);
  };
  step();
}

function openChest() {
  const m = todayMission();
  if (m.claimed || m.done.length < 3) return;
  m.claimed = true;
  store.set('villageMission', m);
  store.set('villageBonus', villageBonus() + 3);
  store.set('missionClears', store.get('missionClears', 0) + 1);
  tone([523, 659, 784, 1047, 1319], 0.12);
  speak('보물상자를 열었어요! 별 세 개를 받았어요');
  const box = el('div', { class: 'chest-pop' },
    el('div', { class: 'chest-big' }, '🎁'),
    el('b', {}, '보물상자를 열었어요!'),
    el('div', { class: 'chest-stars' }, '⭐ ⭐ ⭐'),
    el('span', {}, '별 3개를 받았어요. 우리 집을 꾸미거나 쑥쑥이 모자를 열어 보세요.'),
    el('button', { class: 'btn-main', onclick: () => { box.remove(); showVillage(); } }, '좋아요!'));
  document.body.append(box, confetti());
  setTimeout(() => box.querySelector('.chest-big').textContent = '💝', 600);
}

// 잔잔한 축하 조각 (동작 줄이기를 켠 기기에서는 없음)
function confetti() {
  const box = el('div', { class: 'confetti', 'aria-hidden': 'true' });
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return box;
  const colors = ['#ffd76e', '#8fd19e', '#7cc3ef', '#f29bb5', '#f6a46b'];
  for (let k = 0; k < 22; k++) {
    box.append(el('i', { style: `left:${Math.random() * 100}%;background:${colors[k % colors.length]};animation-delay:${Math.random() * 0.6}s;animation-duration:${2.2 + Math.random()}s;transform:rotate(${Math.random() * 360}deg)` }));
  }
  setTimeout(() => box.remove(), 3800);
  return box;
}

// 도장판 · 배지
function showStamps() {
  stopSpeak();
  const counts = villageCounts();
  const got = earnedBadges();
  mount(el('div', { class: 'screen guide tool' },
    el('header', { class: 'guide-top' },
      el('button', { class: 'icon-btn', 'aria-label': '마을로', onclick: showVillage }, '←'),
      el('h1', {}, '🎒 마을 도장판')),
    el('p', { class: 'room-note' }, '장소를 처음 끝내면 도장을 받아요. 같은 곳을 또 하면 별(★)이 늘어요.'),
    el('div', { class: 'stamp-grid' }, SCENE_PLACES().map((p) => {
      const n = counts[p.id] ?? 0;
      return el('div', { class: `stamp${n ? ' on' : ''}`, style: `--c:${p.color}` },
        el('span', { class: 'stamp-icon' }, n ? p.icon : '❔'),
        el('b', {}, p.name),
        el('small', {}, n ? `${n}번 · ${'★'.repeat(Math.min(n, 3))}` : '아직이에요'));
    })),
    el('h2', { class: 'stamp-h' }, '🏅 배지'),
    el('div', { class: 'badge-list' }, VILLAGE_BADGES.map((b) => {
      const on = got.includes(b);
      return el('div', { class: `vbadge${on ? ' on' : ''}` },
        el('span', { class: 'vbadge-icon' }, on ? b.icon : '🔒'),
        el('div', {}, el('b', {}, b.name), el('small', {}, b.desc)));
    })),
  ));
  speak(`도장 ${stampCount()}개를 모았어요`);
}

function openPlace(id) {
  if (id === 'home') return showRoom();
  if (id === 'shop') return playScene(shopScene());
  if (id === 'bus') return playScene(busScene());
  if (id === 'cross') return playScene(crossScene());
  if (id === 'playground') return playScene(playgroundScene());
  if (id === 'farm') return playScene(farmScene());
  if (id === 'dress') return playScene(dressScene());
  return playScene(hospitalScene());
}

// 장면: 할 일을 한 단계씩. step = { icon, say, view(done, alive) }
function playScene(scene) {
  stopSpeak();
  let k = 0;
  const strip = el('div', { class: 'schedule-strip scene-strip' });
  const stage = el('main', { class: 'stage scene-stage' });
  const my = mount(el('div', { class: 'screen game scene', style: `--scene:${scene.color}` },
    el('header', { class: 'topbar' },
      el('button', { class: 'icon-btn', 'aria-label': '마을로', onclick: showVillage }, '✕'),
      el('div', { class: 'scene-title' }, `${scene.icon} ${scene.title}`),
      el('span', { class: 'scene-count' }, '')),
    strip,
    stage));
  const alive = () => screenId === my;
  const counter = document.querySelector('.scene-count');
  function show() {
    if (!alive()) return;
    strip.replaceChildren(...scene.steps.map((s, i) =>
      el('span', { class: `strip-step ${i < k ? 'done' : i === k ? 'now' : 'later'}`, style: `--c:${scene.color}` }, i < k ? '✔' : s.icon)));
    if (counter) counter.textContent = k < scene.steps.length ? `${k + 1} / ${scene.steps.length}` : '';
    if (k >= scene.steps.length) return finishScene(scene, stage);
    const step = scene.steps[k];
    let finished = false;
    const done = () => {
      if (finished || !alive()) return;
      finished = true;
      tone([660, 880], 0.1);
      const cheer = el('div', { class: 'step-cheer' }, pick(['잘했어요!', '좋아요!', '멋져요!']));
      stage.append(cheer);
      // 별 반짝 · 쑥쑥이 깡충
      const card = stage.querySelector('.scene-card');
      if (card && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        const b = el('div', { class: 'burst' });
        for (let j = 0; j < 8; j++) {
          const a = (Math.PI * 2 * j) / 8;
          b.append(el('i', { style: `--dx:${Math.round(Math.cos(a) * 90)}px;--dy:${Math.round(Math.sin(a) * 70)}px` }, pick(['⭐', '✨', '💛'])));
        }
        card.append(b);
      }
      stage.querySelector('.bubble-hero')?.classList.add('jump');
      k++;
      setTimeout(show, 1000);
    };
    speak(step.say);
    stage.replaceChildren(...[
      SCENE_BACKDROPS[scene.id] ? svgArt(SCENE_BACKDROPS[scene.id], '0 0 360 110', 'scene-backdrop', 'xMidYMid slice') : null,
      el('div', { class: 'scene-bubble' }, hero(k === 0 ? 'smile' : 'happy', 'bubble-hero'),
        el('div', { class: 'bubble-text' }, el('span', {}, step.say),
          el('button', { class: 'speak-btn', 'aria-label': '다시 듣기', onclick: () => speakToggle(step.say) }, '🔊'))),
      el('div', { class: 'scene-card scene-in' }, step.view(done, alive))].filter(Boolean));
  }
  show();
}

function finishScene(scene, stage) {
  const counts = villageCounts();
  const first = !counts[scene.id];
  const badgesBefore = earnedBadges();
  counts[scene.id] = (counts[scene.id] ?? 0) + 1;
  store.set('villageCounts', counts);
  store.set(VILLAGE_DONE_KEY, villageDone() + 1);
  const m = todayMission();
  const missionNow = m.ids.includes(scene.id) && !m.done.includes(scene.id);
  if (missionNow) { m.done.push(scene.id); store.set('villageMission', m); }
  const newBadges = earnedBadges().filter((b) => !badgesBefore.includes(b));
  sendLog({ t: 'play', game: `village-${scene.id}`, level: settings.level, score: 100 });
  tone([523, 659, 784, 1047], 0.12);
  speak(`잘했어요! ${scene.done} 별을 하나 받았어요.${first ? ' 새 도장도 받았어요!' : ''}`);
  stage.replaceChildren(
    el('div', { class: 'scene-end' },
      scene.trophy ? el('div', { class: 'trophy-row' }, scene.trophy(), hero('happy', 'bounce')) : el('div', { class: 'result-mascot' }, hero('happy', 'bounce')),
      el('div', { class: 'result-title' }, `잘했어요! ${scene.done}`),
      el('div', { class: 'reward-row' },
        el('div', { class: 'reward-chip-big pop' }, el('span', { class: 'fly-star' }, '⭐'), el('b', {}, '+1'), el('small', {}, `별 ${roomStars()}개`)),
        first && !EVENT_IDS.includes(scene.id) ? el('div', { class: 'reward-chip-big stamp-new pop', style: `--c:${scene.color}` }, el('span', {}, scene.icon), el('b', {}, '새 도장!'), el('small', {}, `도장 ${stampCount()}/${SCENE_PLACES().length}`)) : null,
        missionNow ? el('div', { class: 'reward-chip-big pop' }, el('span', {}, '🗺️'), el('b', {}, `미션 ${m.done.length}/3`), el('small', {}, m.done.length >= 3 ? '보물상자를 열어요!' : '오늘의 미션')) : null),
      newBadges.map((b) => el('div', { class: 'badge-new pop' }, el('span', {}, b.icon), el('b', {}, `배지 받았어요: ${b.name}`))),
      HOME_TRY_VILLAGE[scene.id] && settings.tips ? el('div', { class: 'home-try' }, el('b', {}, '🏠 실제로 해 보기'), el('p', {}, HOME_TRY_VILLAGE[scene.id])) : null,
      el('div', { class: 'result-actions' },
        el('button', { class: 'btn-main', onclick: () => playScene(scene.remake()) }, '다시 하기'),
        el('button', { class: 'btn-main alt', onclick: showVillage }, m.done.length >= 3 && !m.claimed ? '🎁 마을로' : '마을로'))));
  document.body.append(confetti());
}

const HOME_TRY_VILLAGE = {
  shop: '마트에 가기 전에 그림이나 사진으로 장보기 목록을 2~3개 만들어 아이가 직접 찾아 담게 해 보세요.',
  bus: '버스를 탈 때 "기다려요 → 카드 찍어요 → 앉아요 → 벨 눌러요" 순서를 똑같은 말로 짧게 알려 주세요.',
  hospital: '병원 가기 전날 이 연습을 함께 하고, 그림 이야기 "병원에 가요"도 같이 보면 좋아요.',
  cross: '횡단보도 앞에서 "멈춰요 → 손잡아요 → 초록 불 → 왼쪽 오른쪽 → 건너요"를 늘 같은 말로 해 주세요.',
  playground: '놀이터에서 "줄 맨 뒤에 서요", "이번엔 친구 차례" 같은 말을 똑같이 써 주세요.',
  farm: '동물 그림책이나 실제 동물을 보며 "토끼는 당근을 먹어요"처럼 짧게 이야기해 주세요.',
  dress: '아침에 창밖 날씨를 함께 보고, 아이가 직접 옷 하나를 골라 보게 해 주세요.',
  snowman: '눈이 오면 장갑 · 목도리를 같이 챙기고, 작은 눈덩이를 함께 굴려 보세요.',
  birthday: '가족 생일에 초를 함께 세어 꽂고, 촛불 끄기 전에 "후~" 연습을 해 보세요.',
  spring: '작은 화분에 씨앗을 심고, 매일 같은 시간에 아이가 물을 주게 해 보세요.',
  summer: '물놀이 가기 전에 "선크림 → 튜브 → 수경" 챙기는 순서를 그림으로 보여 주세요.',
  autumn: '공원에서 도토리 · 나뭇잎을 주워 같은 것끼리 나눠 보세요.',
};

// 큰 버튼 하나로 끝나는 단계
const tapStep = (icon, label) => (done) => el('div', { class: 'scene-one' },
  el('div', { class: 'scene-big' }, icon),
  el('button', { class: 'btn-main', onclick: done }, label));

// 기다리는 단계: 막대가 다 차면 버튼이 켜짐
function waitStep(seconds, icon, waitingText, readyLabel, onReadySay) {
  return (done, alive) => {
    const fill = el('div', { class: 'scene-wait-fill' });
    const btn = el('button', { class: 'btn-main', disabled: true, onclick: done }, waitingText);
    const box = el('div', { class: 'scene-one' },
      el('div', { class: 'scene-big' }, icon),
      el('div', { class: 'scene-wait' }, fill),
      btn);
    requestAnimationFrame(() => { fill.style.transition = `width ${seconds}s linear`; fill.style.width = '100%'; });
    setTimeout(() => {
      if (!alive()) return;
      btn.disabled = false;
      btn.textContent = readyLabel;
      btn.classList.add('pop');
      if (onReadySay) speak(onReadySay);
    }, seconds * 1000);
    return box;
  };
}

/* 마트: 목록 보기 → 목록에 있는 것 담기 → 계산대에서 차례 기다리기 → 인사 */
const SHOP_ITEMS = [['🍎', '사과'], ['🍌', '바나나'], ['🥛', '우유'], ['🥕', '당근'], ['🍓', '딸기'], ['🍪', '과자'], ['🍉', '수박'], ['🍊', '오렌지'], ['🥚', '달걀'], ['🍯', '꿀']];
function shopScene() {
  const lv = settings.level;
  const shelf = sample(SHOP_ITEMS, [4, 6, 8][lv]);
  const list = sample(shelf, [2, 3, 4][lv]);
  const names = list.map(([, n]) => n).join(', ');
  const listView = (taken) => el('div', { class: 'shop-list' },
    el('span', { class: 'shop-list-title' }, '📝 장보기 목록'),
    list.map(([e, n]) => el('span', { class: `shop-need${taken.has(e) ? ' got' : ''}` }, pic(e), el('small', {}, taken.has(e) ? '✔' : n))));
  return {
    id: 'shop', icon: '🛒', title: '마트에 가요', color: '#fff1c9', done: '장보기를 다 했어요!', remake: shopScene,
    steps: [
      { icon: '🛒', say: '마트에 왔어요. 카트를 잡아요', view: tapStep('🛒', '🛒 카트 잡기') },
      { icon: '📝', say: `장보기 목록이에요. ${names}를 사요`, view: (done) => el('div', { class: 'scene-one' }, listView(new Set()), el('button', { class: 'btn-main', onclick: done }, '알았어요! 찾으러 가요')) },
      { icon: '🍎', say: '목록에 있는 것을 카트에 담아요', view: (done, alive) => {
        const taken = new Set();
        const listBox = el('div', {}, listView(taken));
        const cart = el('div', { class: 'shop-cart' }, '🛒');
        const buttons = shelf.map(([e, n]) => {
          const b = el('button', { class: 'tile choice shop-item', 'aria-label': n, onclick: () => {
            if (taken.has(e)) return;
            if (!list.some(([x]) => x === e)) {
              b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope');
              speak(`${n}는 목록에 없어요. 목록을 다시 볼까요?`);
              return;
            }
            taken.add(e);
            b.classList.add('in-cart');
            b.disabled = true;
            cart.textContent = `🛒 ${[...taken].join(' ')}`;
            listBox.replaceChildren(listView(taken));
            speak(n);
            if (taken.size === list.length) done();
          } }, pic(e));
          return b;
        });
        // 한동안 못 찾으면 담아야 할 것 하나를 반짝여 줌
        const nudge = () => {
          if (!alive() || taken.size === list.length) return;
          const need = buttons.find((b, k) => !taken.has(shelf[k][0]) && list.some(([x]) => x === shelf[k][0]));
          if (settings.autoHint && need && !need.classList.contains('hint')) need.classList.add('hint');
          setTimeout(nudge, 8000);
        };
        setTimeout(nudge, 8000);
        return el('div', {}, listBox, el('div', { class: 'choices shop-shelf', style: choicesStyle(Math.min(shelf.length, 4)) }, buttons), cart);
      } },
      { icon: '⏳', say: '계산대에서 차례를 기다려요', view: (done, alive) => {
        let ahead = [1, 2, 2][lv];
        const people = ['🧑', '👵', '👨'];
        const line = el('div', { class: 'shop-line' });
        const btn = el('button', { class: 'btn-main', disabled: true, onclick: done }, '기다려요…');
        const draw = () => line.replaceChildren(...people.slice(0, ahead).map((p) => el('span', {}, p)), el('span', { class: 'me' }, mascot('smile')));
        draw();
        const tick = () => {
          if (!alive()) return;
          ahead--;
          draw();
          if (ahead > 0) return setTimeout(tick, 2600);
          btn.disabled = false;
          btn.textContent = '💳 내 차례예요! 계산하기';
          btn.classList.add('pop');
          speak('내 차례예요!');
        };
        setTimeout(tick, 2600);
        return el('div', { class: 'scene-one' }, el('div', { class: 'scene-big small' }, '🧾'), line, btn);
      } },
      { icon: '👋', say: '"감사합니다" 인사하고 집에 가요', view: tapStep('🛍️', '👋 감사합니다') },
    ],
  };
}

/* 버스: 기다리기 → 카드 찍기 → 빈자리 앉기 → 우리 집 앞에서 벨 → 내리기 */
const BUS_STOPS = [['🏫', '학교 앞'], ['🌳', '공원 앞'], ['🏥', '병원 앞'], ['🛒', '마트 앞']];
function busScene() {
  const lv = settings.level;
  const stops = [...sample(BUS_STOPS, [1, 2, 3][lv]), ['🏠', '우리 집 앞']];
  return {
    id: 'bus', icon: '🚌', title: '버스를 타요', color: '#dbeefd', done: '버스를 잘 탔어요!', remake: busScene,
    steps: [
      { icon: '🚏', say: '정류장에서 버스를 기다려요', view: waitStep([4, 5, 6][lv], '🚏', '기다려요…', '🚌 버스가 왔어요! 타요', '버스가 왔어요!') },
      { icon: '💳', say: '카드를 찍어요', view: (done) => {
        const reader = el('div', { class: 'scene-big' }, '📟');
        return el('div', { class: 'scene-one' }, reader,
          el('button', { class: 'btn-main', onclick: () => { reader.textContent = '✅'; speak('삑!'); setTimeout(done, 400); } }, '💳 카드 찍기'));
      } },
      { icon: '💺', say: '빈자리에 앉아요', view: (done) => {
        const taken = new Set(sample([0, 1, 2, 3, 4, 5], [2, 3, 4][lv]));
        return el('div', { class: 'scene-one' },
          el('div', { class: 'bus-seats' }, [0, 1, 2, 3, 4, 5].map((k) => {
            const b = el('button', { class: `bus-seat${taken.has(k) ? ' taken' : ''}`, 'aria-label': taken.has(k) ? '사람이 있는 자리' : '빈자리', onclick: () => {
              if (taken.has(k)) { speak('다른 사람이 앉아 있어요. 빈자리를 찾아요'); return; }
              b.replaceChildren(mascot('happy'));
              done();
            } }, taken.has(k) ? '🧑' : '💺');
            return b;
          })));
      } },
      { icon: '🔔', say: '우리 집 앞에 오면 벨을 눌러요', view: (done, alive) => {
        let at = 0;
        const sign = el('div', { class: 'bus-sign' });
        const show = () => {
          const [e, n] = stops[at];
          sign.replaceChildren(el('span', { class: 'bus-sign-icon' }, e), el('b', {}, `이번 정류장: ${n}`));
          speak(`이번 정류장은 ${n}이에요`);
        };
        show();
        const next = () => {
          if (!alive() || at >= stops.length - 1) return;
          at++;
          show();
          if (at < stops.length - 1) setTimeout(next, 3200);
        };
        setTimeout(next, 3200);
        return el('div', { class: 'scene-one' },
          el('div', { class: 'bus-window' }, el('span', { class: 'bus-ride' }, '🚌')),
          sign,
          el('button', { class: 'btn-main bell', onclick: () => {
            if (at < stops.length - 1) { speak('아직이에요. 우리 집 앞에서 눌러요'); return; }
            speak('띵동!');
            done();
          } }, '🔔 벨 누르기'));
      } },
      { icon: '🚪', say: '버스가 멈췄어요. 손잡이를 잡고 천천히 내려요', view: tapStep('🚪', '🚶 내리기') },
    ],
  };
}

/* 병원: 이름 부를 때까지 기다리기 → "아" → 청진기 → 약 받기 → 칭찬 스티커 */
function hospitalScene() {
  const lv = settings.level;
  return {
    id: 'hospital', icon: '🏥', title: '병원에 가요', color: '#e3f3e6', done: '병원 진료를 잘 받았어요!', remake: hospitalScene,
    steps: [
      { icon: '🪑', say: '이름을 부를 때까지 의자에 앉아 기다려요', view: waitStep([4, 6, 8][lv], '🪑', '기다려요…', '🙋 네! 들어가요', '쑥쑥이 어린이, 들어오세요') },
      { icon: '😮', say: '의사 선생님이 "아" 해 보래요. 입을 크게 벌려요', view: tapStep('🧑‍⚕️', '😮 아~') },
      { icon: '🩺', say: '청진기로 가슴 소리를 들어요. 차가울 수 있어요', view: (done) => {
        const heart = el('div', { class: 'scene-big' }, '🩺');
        const btn = el('button', { class: 'btn-main', onclick: () => {
          btn.disabled = true;
          heart.textContent = '💓';
          speak('쿵쿵, 쿵쿵. 가만히 있어요');
          setTimeout(done, 2500);
        } }, '🩺 가만히 있기');
        return el('div', { class: 'scene-one' }, heart, btn);
      } },
      { icon: '💊', say: '약을 받아요. 약은 어른과 함께 먹어요', view: tapStep('💊', '💊 약 받기') },
      { icon: '🌟', say: '다 끝났어요! 잘 참았어요', view: tapStep('🌟', '🌟 칭찬 스티커 받기') },
    ],
  };
}

// 보기에서 하나 고르기 (틀리면 안내만 하고 다시 고르게)
function pickStep(prompt2, choices, answer, render, wrongSay, hintAfter = 8000) {
  return (done, alive) => {
    let ok = false;
    const buttons = choices.map((c) => {
      const b = el('button', { class: 'tile choice', onclick: () => {
        if (ok) return;
        if (c !== answer) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); speak(wrongSay(c)); return; }
        ok = true; b.classList.add('good'); done();
      } }, render(c));
      return b;
    });
    setTimeout(() => { if (alive() && !ok && settings.autoHint) buttons[choices.indexOf(answer)].classList.add('hint'); }, hintAfter);
    return el('div', { class: 'scene-one' }, prompt2, el('div', { class: 'choices', style: choicesStyle(choices.length) }, buttons));
  };
}

/* 횡단보도: 멈추기 → 손잡기 → 초록 불 기다리기 → 왼쪽 · 오른쪽 보기 → 건너기 */
function crossScene() {
  const lv = settings.level;
  return {
    id: 'cross', icon: '🚦', title: '찻길을 건너요', color: '#e8f3e1', done: '안전하게 건넜어요!', remake: crossScene,
    steps: [
      { icon: '✋', say: '찻길 앞에서는 먼저 멈춰요', view: tapStep('🚸', '✋ 멈춰요') },
      { icon: '🤝', say: '엄마 아빠 손을 꼭 잡아요', view: tapStep('🤝', '🤝 손잡기') },
      { icon: '🚦', say: '빨간 불이에요. 초록 불이 켜질 때까지 기다려요', view: (done, alive) => {
        let green = false;
        const light = el('div', { class: 'tlight' }, el('span', { class: 'red on' }), el('span', { class: 'green' }));
        const btn = el('button', { class: 'btn-main', onclick: () => {
          if (!green) { speak('빨간 불이에요. 멈춰서 기다려요'); return; }
          done();
        } }, '🚶 건너도 될까요?');
        setTimeout(() => {
          if (!alive()) return;
          green = true;
          light.children[0].classList.remove('on');
          light.children[1].classList.add('on');
          btn.textContent = '🟢 초록 불! 건널 준비';
          btn.classList.add('pop');
          speak('초록 불이 켜졌어요');
        }, [4, 5, 7][lv] * 1000);
        return el('div', { class: 'scene-one' }, light, btn);
      } },
      { icon: '👀', say: '차가 오는지 왼쪽, 오른쪽을 봐요', view: (done) => {
        const seen = new Set();
        const look = (side, b) => {
          seen.add(side);
          b.disabled = true;
          b.textContent = side === 'L' ? '👈 왼쪽 ✔' : '👉 오른쪽 ✔';
          speak(side === 'L' ? '왼쪽, 차가 없어요' : '오른쪽, 차가 없어요');
          if (seen.size === 2) setTimeout(done, 700);
        };
        const l = el('button', { class: 'btn-main alt', onclick: () => look('L', l) }, '👈 왼쪽 보기');
        const r = el('button', { class: 'btn-main alt', onclick: () => look('R', r) }, '👉 오른쪽 보기');
        return el('div', { class: 'scene-one' }, el('div', { class: 'scene-big' }, '🛣️'), el('div', { class: 'btn-row' }, l, r));
      } },
      { icon: '🚶', say: '손을 잡고 천천히 건너요', view: (done) => {
        const walker = el('span', { class: 'cross-walker' }, mascot('happy'));
        const road = el('div', { class: 'crosswalk' }, walker);
        const btn = el('button', { class: 'btn-main', onclick: () => {
          btn.disabled = true;
          road.classList.add('go');
          setTimeout(done, 1800);
        } }, '🚶 천천히 건너기');
        return el('div', { class: 'scene-one' }, road, btn);
      } },
    ],
  };
}

/* 놀이터: 줄 맨 뒤에 서기 → 차례 기다려 미끄럼틀 → 그네 번갈아 타기 → 인사 */
function playgroundScene() {
  const lv = settings.level;
  const kids = ['👧', '👦', '🧒'].slice(0, [1, 2, 3][lv]);
  return {
    id: 'playground', icon: '🛝', title: '놀이터에 가요', color: '#fdeccf', done: '친구들과 사이좋게 놀았어요!', remake: playgroundScene,
    steps: [
      { icon: '🧍', say: '미끄럼틀에 친구들이 줄을 서 있어요. 맨 뒤에 서요', view: (done) => {
        const spots = [...kids, null].map((k, i) => el('button', { class: `queue-spot${k ? ' kid' : ' empty'}`, onclick: () => {
          if (k) { speak('친구가 서 있어요. 맨 뒤에 서요'); return; }
          spots[i].replaceChildren(mascot('smile'));
          done();
        } }, k ?? '⬜'));
        return el('div', { class: 'scene-one' }, el('div', { class: 'scene-big small' }, '🛝'), el('div', { class: 'queue-row' }, spots));
      } },
      { icon: '⏳', say: '내 차례가 올 때까지 기다려요', view: (done, alive) => {
        let ahead = kids.length;
        const line = el('div', { class: 'shop-line' });
        const btn = el('button', { class: 'btn-main', disabled: true, onclick: done }, '기다려요…');
        const draw = () => line.replaceChildren(...kids.slice(kids.length - ahead).map((p) => el('span', {}, p)), el('span', { class: 'me' }, mascot('smile')));
        draw();
        const tick = () => {
          if (!alive()) return;
          ahead--;
          draw();
          speak('슝~');
          if (ahead > 0) return setTimeout(tick, 2400);
          btn.disabled = false;
          btn.textContent = '🛝 내 차례! 슝~ 타기';
          btn.classList.add('pop');
          speak('내 차례예요!');
        };
        setTimeout(tick, 2400);
        return el('div', { class: 'scene-one' }, el('div', { class: 'scene-big small' }, '🛝'), line, btn);
      } },
      { icon: '🔄', say: '그네는 친구와 번갈아 타요', view: (done, alive) => {
        let left = [2, 2, 3][lv];
        const who = el('div', { class: 'swing-who' });
        const btn = el('button', { class: 'btn-main' }, '');
        const friendTurn = () => {
          who.replaceChildren(el('span', { class: 'swing' }, '👧'), el('b', {}, '친구 차례예요. 기다려요'));
          btn.disabled = true;
          btn.textContent = '기다려요…';
          setTimeout(() => {
            if (!alive()) return;
            who.replaceChildren(el('span', { class: 'swing me' }, mascot('happy')), el('b', {}, '내 차례예요!'));
            btn.disabled = false;
            btn.textContent = '🔄 그네 타기';
            speak('내 차례예요');
          }, 2200);
        };
        btn.onclick = () => {
          left--;
          speak('슝~ 이제 친구 차례');
          if (left <= 0) { btn.disabled = true; setTimeout(done, 800); return; }
          friendTurn();
        };
        friendTurn();
        return el('div', { class: 'scene-one' }, who, btn);
      } },
      { icon: '👋', say: '다 놀았어요. 친구에게 "안녕" 인사해요', view: tapStep('👋', '👋 안녕, 또 놀자') },
    ],
  };
}

/* 농장: 인사 → 먹이 주기 → 소리 듣고 동물 찾기 → 손 씻기 */
const FARM_FEED = [['🐰', '토끼', '🥕'], ['🐶', '강아지', '🦴'], ['🐄', '젖소', '🌾'], ['🐔', '닭', '🌽'], ['🐷', '돼지', '🍎']];
const FARM_SOUND = [['🐄', '음매'], ['🐷', '꿀꿀'], ['🐶', '멍멍'], ['🐑', '메에'], ['🦆', '꽥꽥'], ['🐱', '야옹']];
function farmScene() {
  const lv = settings.level;
  const feedN = [2, 3, 3][lv];
  const feeds = sample(FARM_FEED, feedN);
  const snd = sample(FARM_SOUND, [2, 3, 3][lv]);
  const sAns = snd[0];
  const feedSteps = feeds.map(([a, name, food], i) => {
    const others = FARM_FEED.filter((f) => f[2] !== food);
    const choices = shuffle([food, ...sample(others, [1, 2, 2][lv]).map((f) => f[2])]);
    return { icon: a, say: `${name}에게 먹이를 줘요. 무엇을 먹을까요?`, view: pickStep(
      el('div', { class: 'need-scene' }, pic(a)), choices, food, (c) => c,
      () => `${name}는 그걸 먹지 않아요. 다시 골라 볼까요?`) };
  });
  return {
    id: 'farm', icon: '🐮', title: '농장에 가요', color: '#e3f3e6', done: '동물 친구들과 잘 놀았어요!', remake: farmScene,
    steps: [
      { icon: '👋', say: '농장에 왔어요. 동물 친구에게 살살 인사해요', view: tapStep('🐮', '👋 안녕, 동물 친구들') },
      ...feedSteps,
      { icon: '🔊', say: `"${sAns[1]}" 소리를 내는 동물은 누구일까요?`, view: pickStep(
        el('button', { class: 'sound-play', onclick: () => speak(`${sAns[1]}! ${sAns[1]}!`) }, '🔊 ', el('b', {}, sAns[1])),
        shuffle(snd.map(([e]) => e)), sAns[0], (c) => (PHOTOS[c] && snd.every(([e]) => PHOTOS[e]) ? pic(c) : c),
        () => `다시 들어 봐요. ${sAns[1]}!`) },
      { icon: '🧼', say: '동물을 만진 뒤에는 손을 깨끗이 씻어요', view: tapStep('🧼', '🧼 손 씻기') },
    ],
  };
}

/* 옷 입기: 오늘 날씨 보기 → 날씨에 맞는 옷 고르기 → 거울 보기 */
const WEATHER_DRESS = [
  { key: 'hot', icon: '☀️', say: '오늘은 해가 쨍쨍, 더워요', items: [['🩳', '반바지'], ['👒', '모자'], ['🩴', '샌들'], ['🕶️', '선글라스']] },
  { key: 'cold', icon: '❄️', say: '오늘은 눈이 와요, 추워요', items: [['🧥', '외투'], ['🧣', '목도리'], ['🧤', '장갑'], ['🥾', '부츠']] },
  { key: 'rain', icon: '🌧️', say: '오늘은 비가 와요', items: [['☂️', '우산'], ['👢', '장화']] },
];
function dressScene() {
  const lv = settings.level;
  const w = pick(WEATHER_DRESS);
  const need = sample(w.items, Math.min([2, 2, 3][lv], w.items.length));
  const wrong = sample(WEATHER_DRESS.filter((x) => x !== w).flatMap((x) => x.items), [2, 3, 4][lv]);
  const all = shuffle([...need, ...wrong]);
  return {
    id: 'dress', icon: '👕', title: '날씨에 맞게 입어요', color: '#dcefff', done: '날씨에 맞게 잘 입었어요!', remake: dressScene,
    steps: [
      { icon: w.icon, say: `창밖을 봐요. ${w.say}`, view: tapStep(w.icon, '알았어요!') },
      { icon: '👕', say: `날씨에 맞는 것을 ${need.length}개 골라 쑥쑥이에게 입혀요`, view: (done, alive) => {
        const worn = new Set();
        const body = el('div', { class: 'dress-body' }, mascot('smile'), el('div', { class: 'dress-worn' }));
        const buttons = all.map(([e, n]) => {
          const b = el('button', { class: 'tile choice dress-item', 'aria-label': n, onclick: () => {
            if (worn.has(e)) return;
            if (!need.some(([x]) => x === e)) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); speak(`${w.say}. ${n}는 오늘 안 맞아요`); return; }
            worn.add(e);
            b.classList.add('in-cart'); b.disabled = true;
            body.lastChild.textContent = [...worn].join(' ');
            speak(n);
            if (worn.size === need.length) done();
          } }, el('span', { class: 'dress-emoji' }, e), el('small', {}, n));
          return b;
        });
        const nudge = () => {
          if (!alive() || worn.size === need.length) return;
          const b = buttons.find((x, k) => need.some(([e]) => e === all[k][0]) && !worn.has(all[k][0]));
          if (settings.autoHint && b) b.classList.add('hint');
        };
        setTimeout(nudge, 9000);
        return el('div', { class: 'scene-one' }, el('div', { class: 'dress-weather' }, w.icon), body, el('div', { class: 'choices', style: choicesStyle(4) }, buttons));
      } },
      { icon: '🪞', say: '다 입었어요! 거울을 봐요', view: tapStep('🪞', '🪞 멋져요!') },
    ],
  };
}

/* ---------- 계절 축제 · 생일 파티 ---------- */
// 계절마다 열리는 축제 하나 + 언제나 열리는 생일 파티. 마을 지도 위에도 계절이 보임(눈 · 꽃잎 · 낙엽 · 햇살)
const SEASONS = [
  { id: 'spring', months: [3, 4, 5], icon: '🌸', name: '봄 꽃 심기', fx: '🌸', make: () => springScene() },
  { id: 'summer', months: [6, 7, 8], icon: '🍉', name: '여름 물놀이', fx: '✨', make: () => summerScene() },
  { id: 'autumn', months: [9, 10], icon: '🌰', name: '가을 열매 줍기', fx: '🍂', make: () => autumnScene() },
  { id: 'winter', months: [11, 12, 1, 2], icon: '⛄', name: '겨울 눈사람 만들기', fx: '❄️', make: () => snowmanScene() },
];
const EVENT_IDS = ['spring', 'summer', 'autumn', 'snowman', 'birthday'];
const currentSeason = () => SEASONS.find((s) => s.months.includes(new Date().getMonth() + 1));

function festivalBar() {
  const s = currentSeason();
  const counts = villageCounts();
  const sid = s.id === 'winter' ? 'snowman' : s.id;
  return el('div', { class: 'vfest' },
    el('button', { class: `fest-btn season-${s.id}`, onclick: () => playScene(s.make()) },
      el('span', { class: 'fest-icon' }, s.icon),
      el('span', { class: 'fest-text' }, el('b', {}, s.name), el('small', {}, counts[sid] ? `지금만 열리는 계절 축제 · ${counts[sid]}번 했어요` : '지금만 열리는 계절 축제!')),
      el('span', { class: 'fest-new' }, 'NEW')),
    el('button', { class: 'fest-btn bday', onclick: () => playScene(birthdayScene()) },
      el('span', { class: 'fest-icon' }, '🎂'),
      el('span', { class: 'fest-text' }, el('b', {}, '생일 파티'), el('small', {}, '친구 생일을 축하해요'))));
}

// 지도 위로 천천히 내리는 계절 조각
function seasonFx() {
  const s = currentSeason();
  const box = el('div', { class: `vfx fx-${s.id}`, 'aria-hidden': 'true' });
  for (let k = 0; k < 12; k++) box.append(el('i', { style: `left:${(k * 37) % 100}%;animation-delay:${-(k * 1.3)}s;animation-duration:${9 + (k % 4) * 2}s;font-size:${12 + (k % 3) * 4}px` }, s.fx));
  return box;
}

// 버튼 여러 개를 모두 한 번씩 누르면 끝 (장갑 · 목도리처럼)
function multiTap(visual, items, onEach) {
  return (done) => {
    const got = new Set();
    const row = el('div', { class: 'btn-row multi-tap' }, items.map(([key, label]) => {
      const b = el('button', { class: 'btn-main alt', onclick: () => {
        if (got.has(key)) return;
        got.add(key);
        b.disabled = true;
        b.textContent = `${label} ✔`;
        onEach?.(key);
        speak(label.replace(/^\S+\s/, ''));
        if (got.size === items.length) setTimeout(done, 600);
      } }, label);
      return b;
    }));
    return el('div', { class: 'scene-one' }, typeof visual === 'function' ? visual() : visual, row);
  };
}

// 여러 번 눌러서 키우기 (눈덩이 굴리기 · 물 주기)
function growTap(visual, label, times, onTap, sayEach) {
  return (done) => {
    let n = 0;
    const btn = el('button', { class: 'btn-main', onclick: () => {
      n++;
      onTap(n / times, n);
      tone([520 + n * 60], 0.06);
      if (sayEach) speak(sayEach(n));
      if (n >= times) { btn.disabled = true; setTimeout(done, 700); }
    } }, label);
    return el('div', { class: 'scene-one' }, visual, el('div', { class: 'grow-count' }, `${times}번 눌러요`), btn);
  };
}

/* ⛄ 겨울: 따뜻하게 입기 → 큰 눈덩이 → 작은 눈덩이 올리기 → 얼굴 꾸미기 → 사진 */
function snowmanSvg(st) {
  const bodyR = 18 + 34 * st.body;
  const headR = 10 + 20 * st.head;
  const by = 182 - bodyR;
  const hy = st.placed ? by - bodyR - headR + 10 : 182 - headR;
  const hx = st.placed ? 100 : 160;
  const d = st.decor;
  return `<svg viewBox="0 0 220 200" aria-hidden="true">
    <ellipse cx="110" cy="186" rx="96" ry="12" fill="#e8f2fb"/>
    ${st.body > 0 ? `<circle cx="100" cy="${by}" r="${bodyR}" fill="#fff" stroke="#d6e6f5" stroke-width="3"/>` : ''}
    ${st.head > 0 ? `<circle cx="${hx}" cy="${hy}" r="${headR}" fill="#fff" stroke="#d6e6f5" stroke-width="3"/>` : ''}
    ${d.has('scarf') ? `<path d="M${hx - headR + 4} ${hy + headR - 6} Q${hx} ${hy + headR + 4} ${hx + headR - 4} ${hy + headR - 6} L${hx + headR - 2} ${hy + headR + 2} Q${hx} ${hy + headR + 12} ${hx - headR + 2} ${hy + headR + 2} Z" fill="#ef6b5b"/><rect x="${hx + 6}" y="${hy + headR}" width="9" height="22" rx="3" fill="#ef6b5b"/>` : ''}
    ${d.has('eyes') ? `<circle cx="${hx - 8}" cy="${hy - 4}" r="3.5" fill="#3b3226"/><circle cx="${hx + 8}" cy="${hy - 4}" r="3.5" fill="#3b3226"/>` : ''}
    ${d.has('nose') ? `<path d="M${hx} ${hy + 1} L${hx + 22} ${hy + 5} L${hx} ${hy + 8} Z" fill="#f6a46b"/>` : ''}
    ${d.has('mouth') ? `<path d="M${hx - 9} ${hy + 12} Q${hx} ${hy + 19} ${hx + 9} ${hy + 12}" stroke="#3b3226" stroke-width="3" fill="none" stroke-linecap="round"/>` : ''}
    ${d.has('hat') ? `<rect x="${hx - 20}" y="${hy - headR - 2}" width="40" height="6" rx="3" fill="#3a3f47"/><rect x="${hx - 13}" y="${hy - headR - 26}" width="26" height="26" rx="4" fill="#3a3f47"/><rect x="${hx - 13}" y="${hy - headR - 9}" width="26" height="5" fill="#ef6b5b"/>` : ''}
    ${d.has('buttons') && st.body > 0 ? `<circle cx="100" cy="${by - 10}" r="4" fill="#5b9be0"/><circle cx="100" cy="${by + 8}" r="4" fill="#5b9be0"/>` : ''}
  </svg>`;
}
function snowmanScene() {
  const lv = settings.level;
  const st = { body: 0, head: 0, placed: false, decor: new Set() };
  const pic2 = el('div', { class: 'snowman' });
  const draw = () => { pic2.innerHTML = snowmanSvg(st); };
  draw();
  const faces = [['eyes', '👀 눈'], ['nose', '🥕 당근 코'], ['mouth', '😊 웃는 입'], ['hat', '🎩 모자'], ['scarf', '🧣 목도리'], ['buttons', '🔵 단추']].slice(0, [3, 4, 6][lv]);
  return {
    id: 'snowman', icon: '⛄', title: '눈사람을 만들어요', color: '#e4f1fb', done: '멋진 눈사람을 만들었어요!', remake: snowmanScene,
    trophy: () => { const t = el('div', { class: 'snowman trophy' }); t.innerHTML = snowmanSvg(st); return t; },
    steps: [
      { icon: '🧤', say: '하얀 눈이 왔어요! 밖에 나가기 전에 따뜻하게 입어요', view: multiTap(el('div', { class: 'scene-big' }, '❄️'), [['glove', '🧤 장갑'], ['scarf', '🧣 목도리']]) },
      { icon: '⚪', say: '눈을 데굴데굴 굴려서 큰 눈덩이를 만들어요', view: growTap(pic2, '⚪ 데굴데굴 굴리기', [3, 4, 5][lv], (r) => { st.body = r; draw(); }) },
      { icon: '⚪', say: '작은 눈덩이도 만들어요', view: growTap(pic2, '⚪ 데굴데굴', [2, 3, 3][lv], (r) => { st.head = r; draw(); }) },
      { icon: '⬆️', say: '작은 눈덩이를 큰 눈덩이 위에 올려요', view: (done) => el('div', { class: 'scene-one' }, pic2,
        el('button', { class: 'btn-main', onclick: (e) => { e.currentTarget.disabled = true; st.placed = true; draw(); speak('영차!'); setTimeout(done, 700); } }, '⬆️ 영차, 올리기')) },
      { icon: '🥕', say: '눈사람 얼굴을 꾸며요', view: multiTap(pic2, faces, (k) => { st.decor.add(k); draw(); }) },
      { icon: '📸', say: '다 만들었어요! 사진을 찍어요. 하나, 둘, 셋!', view: (done) => el('div', { class: 'scene-one' }, pic2,
        el('button', { class: 'btn-main', onclick: (e) => { e.currentTarget.disabled = true; pic2.classList.add('snap'); speak('찰칵!'); setTimeout(done, 900); } }, '📸 찰칵')) },
    ],
  };
}

/* 🎂 생일 파티: 선물 고르기 → 초 꽂기(나이만큼) → 노래 → 촛불 끄기 → 케이크 나누기 → 축하 인사 */
const BDAY_FRIENDS = [['🐰', '토끼'], ['🐻', '곰돌이'], ['🐶', '강아지'], ['🐱', '고양이']];
// '생일 축하합니다'(Happy Birthday to You, 저작권 만료) 가락
const BDAY_TUNE = [[392, 1], [392, 1], [440, 2], [392, 2], [523, 2], [494, 4], [392, 1], [392, 1], [440, 2], [392, 2], [587, 2], [523, 4]];
function playTune(alive) {
  let t = 0;
  for (const [f, d] of BDAY_TUNE) {
    setTimeout(() => { if (alive()) tone([f], 0.22); }, t);
    t += d * 230;
  }
  return t;
}
function cakeView(age, lit, put) {
  return el('div', { class: 'cake' },
    el('div', { class: 'candles' }, [...Array(put)].map((_, k) => el('span', { class: `candle${k < lit ? ' lit' : ''}` }, el('i', {})))),
    el('div', { class: 'cake-top' }), el('div', { class: 'cake-body' }, el('span', {}, '🍓 🍓 🍓')));
}
function birthdayScene() {
  const lv = settings.level;
  const [fe, fn] = pick(BDAY_FRIENDS);
  const age = [3, 4, 5][lv];
  const guests = sample(BDAY_FRIENDS.filter(([e]) => e !== fe), [2, 3, 3][lv]);
  const subj = topicParticle(fn);
  return {
    id: 'birthday', icon: '🎂', title: '생일 파티', color: '#fde2ec', done: `${fn}의 생일을 축하했어요!`, remake: birthdayScene,
    steps: [
      { icon: '🎁', say: `오늘은 ${fn} 생일이에요. 선물을 하나 골라요`, view: (done) => el('div', { class: 'scene-one' },
        el('div', { class: 'scene-big' }, fe),
        el('div', { class: 'choices', style: choicesStyle(4) }, ['🧸', '⚽', '📚', '🖍️'].map((g) =>
          el('button', { class: 'tile choice', onclick: (e) => { e.currentTarget.classList.add('good'); speak(`좋아요! ${subj} 정말 좋아할 거예요`); setTimeout(done, 500); } }, g)))) },
      { icon: '🕯️', say: `${subj} ${age}살이 되었어요. 케이크에 초를 ${age}개 꽂아요`, view: (done) => {
        let put = 0;
        const box = el('div', {}, cakeView(age, 0, 0));
        const btn = el('button', { class: 'btn-main', onclick: () => {
          put++;
          box.replaceChildren(cakeView(age, 0, put));
          speak(['하나', '둘', '셋', '넷', '다섯'][put - 1]);
          if (put >= age) { btn.disabled = true; setTimeout(done, 800); }
        } }, '🕯️ 초 꽂기');
        return el('div', { class: 'scene-one' }, box, el('div', { class: 'grow-count' }, `초 ${age}개`), btn);
      } },
      { icon: '🎵', say: '불을 켜고, 다 같이 생일 축하 노래를 불러요', view: (done, alive) => {
        const box = el('div', {}, cakeView(age, age, age));
        const btn = el('button', { class: 'btn-main', onclick: () => {
          btn.disabled = true;
          btn.textContent = '🎶 생일 축하합니다~';
          const ms = playTune(alive);
          setTimeout(() => { if (alive()) done(); }, ms + 300);
        } }, '▶ 노래 부르기');
        return el('div', { class: 'scene-one' }, box, el('div', { class: 'party-guests' }, [[fe], ...guests].map(([e]) => el('span', {}, e))), btn);
      } },
      { icon: '🌬️', say: '후~ 불어서 촛불을 하나씩 꺼요', view: (done) => {
        let lit = age;
        const box = el('div', {});
        const draw = () => {
          box.replaceChildren(cakeView(age, lit, age));
          box.querySelectorAll('.candle').forEach((c, k) => c.addEventListener('click', () => {
            if (k >= lit) return;
            lit = k;
            speak('후~');
            tone([700, 500], 0.08);
            draw();
            if (lit === 0) setTimeout(done, 600);
          }));
        };
        draw();
        return el('div', { class: 'scene-one' }, box, el('div', { class: 'grow-count' }, '촛불을 눌러 꺼요'),
          el('button', { class: 'btn-main alt', onclick: () => { lit = Math.max(0, lit - 1); speak('후~'); draw(); if (lit === 0) setTimeout(done, 600); } }, '🌬️ 후~ 불기'));
      } },
      { icon: '🍰', say: '케이크를 친구들과 나눠 먹어요. 접시에 하나씩 놓아요', view: (done) => {
        const given = new Set();
        const people = [[fe, fn], ...guests];
        return el('div', { class: 'scene-one' }, el('div', { class: 'plates' }, people.map(([e, n], k) => {
          const plate = el('button', { class: 'plate', 'aria-label': `${n} 접시`, onclick: () => {
            if (given.has(k)) return;
            given.add(k);
            plate.querySelector('.plate-cake').textContent = '🍰';
            speak(`${n}에게`);
            if (given.size === people.length) setTimeout(done, 700);
          } }, el('span', { class: 'plate-who' }, e), el('span', { class: 'plate-cake' }, '🍽️'));
          return plate;
        })));
      } },
      { icon: '🎉', say: `${fn}에게 축하 인사를 해요`, view: tapStep('🎉', '🎉 생일 축하해!') },
    ],
  };
}

/* 🌸 봄: 흙 담기 → 씨앗 심기 → 물 주기 → 햇볕 → 꽃 */
function springScene() {
  const lv = settings.level;
  const plant = el('div', { class: 'scene-big' }, '🪴');
  return {
    id: 'spring', icon: '🌸', title: '봄 꽃 심기', color: '#fde7ef', done: '예쁜 꽃이 피었어요!', remake: springScene,
    steps: [
      { icon: '🪴', say: '따뜻한 봄이에요. 화분에 흙을 담아요', view: tapStep('🪴', '🪣 흙 담기') },
      { icon: '🌰', say: '씨앗을 쏙 심어요', view: tapStep('🌰', '👇 씨앗 심기') },
      { icon: '💧', say: '물을 주면 싹이 자라요', view: growTap(plant, '💧 물 주기', [2, 3, 4][lv], (r) => { plant.textContent = r < 0.5 ? '🌱' : '🌿'; }) },
      { icon: '☀️', say: '햇볕을 쬐어요. 기다려요', view: waitStep([3, 4, 5][lv], '☀️', '쑥쑥 자라요…', '🌷 꽃이 피었어요! 보기', '꽃이 피었어요!') },
      { icon: '🌷', say: '예쁜 꽃 냄새를 맡아요. 음~', view: tapStep('🌷', '👃 음~ 좋은 냄새') },
    ],
  };
}

/* 🍉 여름: 선크림 → 물놀이 챙기기 → 물장구 → 수건 */
function summerScene() {
  const lv = settings.level;
  const pool = el('div', { class: 'scene-big' }, '🏊');
  return {
    id: 'summer', icon: '🍉', title: '여름 물놀이', color: '#dcf2fb', done: '신나게 물놀이를 했어요!', remake: summerScene,
    steps: [
      { icon: '🧴', say: '햇볕이 뜨거워요. 선크림을 발라요', view: multiTap(el('div', { class: 'scene-big' }, '🧴'), [['face', '😊 얼굴'], ['arm', '💪 팔'], ['leg', '🦵 다리']].slice(0, [2, 3, 3][lv])) },
      { icon: '🛟', say: '물놀이에 필요한 것을 챙겨요', view: multiTap(el('div', { class: 'scene-big' }, '🎒'), [['tube', '🛟 튜브'], ['goggle', '🥽 수경'], ['hat', '👒 모자']].slice(0, [2, 2, 3][lv])) },
      { icon: '🌊', say: '첨벙첨벙 물장구를 쳐요', view: growTap(pool, '💦 첨벙!', [3, 4, 5][lv], () => { pool.classList.remove('splash'); void pool.offsetWidth; pool.classList.add('splash'); }, () => '첨벙!') },
      { icon: '🏖️', say: '물놀이가 끝나면 수건으로 닦아요', view: tapStep('🧺', '🏖️ 수건으로 닦기') },
      { icon: '🍉', say: '시원한 수박을 먹어요', view: tapStep('🍉', '😋 냠냠') },
    ],
  };
}

/* 🌰 가을: 바구니 → 도토리만 줍기 → 다람쥐에게 나눠 주기 */
function autumnScene() {
  const lv = settings.level;
  const need = [3, 4, 5][lv];
  return {
    id: 'autumn', icon: '🌰', title: '가을 열매 줍기', color: '#fbeedb', done: '도토리를 많이 주웠어요!', remake: autumnScene,
    steps: [
      { icon: '🧺', say: '알록달록 가을이에요. 바구니를 들어요', view: tapStep('🧺', '🧺 바구니 들기') },
      { icon: '🌰', say: `떨어진 도토리만 ${need}개 주워요`, view: (done) => {
        let got = 0;
        const items = shuffle([...Array(need).fill('🌰'), ...sample(['🍂', '🍁', '🍂', '🍁', '🪨'], [2, 3, 4][lv])]);
        const basket = el('div', { class: 'shop-cart' }, '🧺');
        return el('div', { class: 'scene-one' },
          el('div', { class: 'choices', style: choicesStyle(4) }, items.map((e) => {
            const b = el('button', { class: 'tile choice', onclick: () => {
              if (b.disabled) return;
              if (e !== '🌰') { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); speak(e === '🪨' ? '이건 돌멩이예요' : '이건 나뭇잎이에요'); return; }
              b.disabled = true; b.classList.add('in-cart');
              got++;
              basket.textContent = `🧺 ${'🌰'.repeat(got)}`;
              speak(['하나', '둘', '셋', '넷', '다섯'][got - 1]);
              if (got >= need) setTimeout(done, 600);
            } }, e);
            return b;
          })), basket);
      } },
      { icon: '🐿️', say: '다람쥐에게 도토리를 나눠 줘요', view: tapStep('🐿️', '🌰 나눠 주기') },
      { icon: '🍂', say: '나뭇잎을 밟으면 바스락 소리가 나요', view: growTap(el('div', { class: 'scene-big' }, '🍂'), '👟 바스락', [2, 3, 3][lv], () => {}, () => '바스락!') },
    ],
  };
}

/* 우리 집: 모은 별로 내 방 꾸미기 (오늘의 학습 스티커 + 마을 연습) */
const ROOM_ITEMS = [['🛏️', 0], ['🧸', 0], ['🪴', 1], ['🖼️', 2], ['🚂', 3], ['🎈', 4], ['📚', 5], ['🐠', 6], ['🎹', 8], ['🪁', 10], ['🌟', 12], ['🏰', 15]];
const ROOM_SLOTS = 9;
const roomStars = () => stickerCount() + villageDone() + villageBonus();

function showRoom() {
  stopSpeak();
  const stars = roomStars();
  const room = store.get('room', Array(ROOM_SLOTS).fill(null));
  const save = () => { store.set('room', room); showRoomBody(); };
  const body = el('div', {});
  function showRoomBody() {
    const next = ROOM_ITEMS.find(([, c]) => c > stars);
    body.replaceChildren(
      el('div', { class: 'room' },
        el('div', { class: 'room-wall' }, el('span', { class: 'room-window' }, '🪟')),
        el('div', { class: 'room-grid' }, room.map((e, k) => el('button', {
          class: `room-slot${e ? ' on' : ''}`, 'aria-label': e ? '빼기' : '빈 자리',
          onclick: () => { if (e) { room[k] = null; save(); } },
        }, e ?? '')))),
      el('p', { class: 'room-note' }, `⭐ 별 ${stars}개 · 아래에서 고르면 방에 놓여요. 놓인 것을 누르면 빠져요.`),
      el('div', { class: 'room-tray' }, ROOM_ITEMS.map(([e, cost]) => {
        const open = stars >= cost;
        return el('button', {
          class: `room-item${open ? '' : ' locked'}`, disabled: !open, 'aria-label': open ? e : `별 ${cost}개가 있으면 열려요`,
          onclick: () => {
            const k = room.indexOf(null);
            if (k < 0) { toast('방이 꽉 찼어요. 놓인 것을 눌러 빼 보세요'); return; }
            room[k] = e;
            tone([700], 0.06);
            save();
          },
        }, open ? e : el('span', {}, '🔒', el('small', {}, `⭐${cost}`)));
      })),
      next ? el('p', { class: 'room-next' }, `다음 선물 ${next[0]} : 별 ${next[1]}개 (지금 ${stars}개). 오늘의 학습을 끝내거나 마을에서 연습하면 별을 받아요.`) : el('p', { class: 'room-next' }, '선물을 다 열었어요! 🎉'),
      el('h2', { class: 'stamp-h' }, '🎨 쑥쑥이 꾸미기'),
      (() => {
        const look = currentLook();
        const choose = (key, value, name) => {
          store.set('look', { ...look, [key]: value });
          tone([760], 0.06);
          speak(name);
          showRoomBody();
        };
        const option = (open, on, label, cost, content, onclick) => el('button', {
          class: `look-btn${on ? ' on' : ''}${open ? '' : ' locked'}`, disabled: !open, 'aria-label': open ? label : `별 ${cost}개가 있으면 열려요`, onclick,
        }, open ? content : el('span', {}, '🔒', el('small', {}, `⭐${cost}`)));
        return el('div', { class: 'wardrobe' },
          el('div', { class: 'wardrobe-preview' }, lookMascot('happy', look)),
          el('div', { class: 'wardrobe-sets' },
            el('b', {}, '몸 색깔'),
            el('div', { class: 'look-row' }, LOOK_COLORS.map(([c, name, cost]) => option(stars >= cost, look.color === c, name, cost,
              el('span', { class: 'swatch', style: `background:${c}` }), () => choose('color', c, name)))),
            el('b', {}, '머리 위'),
            el('div', { class: 'look-row' }, LOOK_TOPS.map(([t, name, cost]) => option(stars >= cost, look.top === t, name, cost,
              lookMascot('smile', { color: look.color, top: t }), () => choose('top', t, name))))));
      })(),
    );
  }
  showRoomBody();
  mount(el('div', { class: 'screen guide tool' },
    el('header', { class: 'guide-top' },
      el('button', { class: 'icon-btn', 'aria-label': '마을로', onclick: showVillage }, '←'),
      el('h1', {}, '🏠 우리 집 꾸미기')),
    body));
  speak('우리 집이에요. 별로 방을 꾸며요');
}

/* ---------- 방문 기록 (관리자 통계용, api/visit.js) ---------- */
// 기기마다 무작위 번호를 하나 만들어 둠 (이름 · 연락처 같은 정보는 보내지 않음)
function visitorId() {
  let id = store.get('vid', null);
  if (!id) {
    id = window.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
    store.set('vid', id);
  }
  return id;
}

function sendLog(data) {
  // 실제 사이트에서만 보냄 (내 컴퓨터에서 시험할 때는 안 보냄)
  // 진짜 주소에서만 기록 (배포 미리보기 주소 *.vercel.app은 Vercel 봇이 열어 보므로 빼기)
  if (!/(^|\.)ssukssuknori\.app$/.test(location.hostname)) return;
  try {
    const body = JSON.stringify({ vid: visitorId(), admin: store.get('isAdminDevice', false), ...data });
    const sent = navigator.sendBeacon?.('/api/visit', new Blob([body], { type: 'text/plain' }));
    if (!sent) fetch('/api/visit', { method: 'POST', body, keepalive: true }).catch(() => {});
  } catch {}
}

// 이번 방문이 어디서 왔는지 (qr-이름 · utm-출처-캠페인 · home). 학습지 인쇄 기록에도 같이 남김
let visitSource = 'home';

function logVisit() {
  let ref = null;
  try {
    const r = document.referrer ? new URL(document.referrer) : null;
    if (r && r.hostname !== location.hostname) ref = `${r.hostname}${r.pathname}`.slice(0, 120);
  } catch {}
  // QR 코드로 들어오면 주소에 ?qr=이름 이 붙어 있음 → 'qr-이름'으로 따로 기록하고, 주소창에서는 지움(공유할 때 따라가지 않게)
  // 인스타 · 스레드 링크는 ?utm_source=instagram|threads (&utm_campaign=sheet|play) → 'utm-threads-sheet'처럼 기록
  let page = 'home';
  try {
    const url = new URL(location.href);
    const tag = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 16);
    const qr = url.searchParams.get('qr');
    const utm = tag(url.searchParams.get('utm_source'));
    if (qr && /^[a-z0-9-]{1,20}$/i.test(qr)) page = `qr-${qr.toLowerCase()}`;
    else if (utm) page = ['utm', utm, tag(url.searchParams.get('utm_campaign'))].filter(Boolean).join('-').slice(0, 40);
    // 놀이 소개 페이지의 '지금 해 보기'로 들어옴
    else if (/^[a-z]{2,12}$/.test(url.searchParams.get('play') || '')) page = `game-${url.searchParams.get('play')}`;
    else if (/^[a-z]{2,12}$/.test(url.searchParams.get('ws') || '')) page = `ws-${url.searchParams.get('ws')}`;
    else if (url.searchParams.has('move')) page = 'move'; // 기록 옮기기 QR로 들어옴
    let changed = false;
    for (const k of ['qr', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
      if (url.searchParams.has(k)) { url.searchParams.delete(k); changed = true; }
    }
    if (changed) history.replaceState(null, '', url.pathname + url.search + url.hash);
  } catch {}
  visitSource = page;
  sendLog({ t: 'visit', page, ref });
}

/* ---------- 새 버전 확인 ---------- */
// index.html의 ?v= 숫자와 항상 같게 맞춰야 함
const APP_VERSION = 165;

// 휴대폰이 예전 페이지를 저장해 두고 쓰는 경우, 새 버전이 올라와 있으면 한 번 새로 불러옴
// 놀이 소개 페이지(games/*.html)의 '지금 해 보기'(?play=놀이) → 그 놀이를 바로 시작 · ?ws=학습지 → 그 학습지를 바로 엶
function openFromLink() {
  try {
    const url = new URL(location.href);
    // 학습지 바로가기: ?ws=shadow → 그 학습지 화면을 바로 엶 (인스타 · 스레드 학습지 글에서 옴)
    const ws = url.searchParams.get('ws');
    if (ws) {
      url.searchParams.delete('ws');
      history.replaceState(null, '', url.pathname + url.search + url.hash);
      if (WORKSHEETS.some((w) => w.id === ws)) showWorksheets(ws);
      return;
    }
    // 기록 옮기기 QR: ?move=123456 → 설정의 기록 옮기기 칸을 열고 코드를 넣어 둠 (새 버전으로 다시 불러와도 남게 sessionStorage에)
    const move = (url.searchParams.get('move') || '').replace(/\D/g, '');
    if (url.searchParams.has('move')) {
      url.searchParams.delete('move');
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
    let pendingMove = move.length === 6 ? move : '';
    try {
      if (pendingMove) sessionStorage.setItem('moveCode', pendingMove);
      else pendingMove = sessionStorage.getItem('moveCode') || '';
    } catch {}
    if (pendingMove) { goBackup(); return; }
    const id = url.searchParams.get('play');
    if (!id) return;
    url.searchParams.delete('play');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
    const game = GAMES.find((g) => g.id === id);
    if (game) playGame(game, { via: 'link' });
  } catch {}
}

let lastUpdateCheck = 0;
async function checkForUpdate() {
  // 페이지를 열 때와 화면이 다시 보일 때가 겹치므로 1분 안에는 한 번만 확인
  if (Date.now() - lastUpdateCheck < 60000) return;
  lastUpdateCheck = Date.now();
  try {
    const res = await fetch(`./?check=${Date.now()}`, { cache: 'no-store' });
    const latest = Number((await res.text()).match(/app\.js\?v=(\d+)/)?.[1]);
    if (!(latest > APP_VERSION)) return;
    // 혹시 숫자를 잘못 맞춰도 계속 새로고침되지 않도록 버전마다 한 번만
    if (sessionStorage.getItem('reloadedTo') === String(latest)) return;
    sessionStorage.setItem('reloadedTo', String(latest));
    const url = new URL(location.href);
    url.searchParams.set('v', latest);
    location.replace(url);
  } catch {}
}

countVisitDay();
loadMedia();
// 새로 열면 늘 '오늘' 탭으로 (예전에 마지막으로 본 탭이 설정이면 처음 화면이 설정으로 보였음)
// 같은 창 안에서 새 버전으로 다시 불러올 때만 보던 탭을 그대로 둠
{
  let opened = false;
  try { opened = sessionStorage.getItem('homeOpened') === '1'; sessionStorage.setItem('homeOpened', '1'); } catch {}
  showHome(opened ? undefined : 'today');
}
logVisit();
openFromLink();
checkForUpdate();

// 오프라인에서도 열리게 (sw.js): 화면 파일을 저장해 두고, 사진도 미리 받아 둠
function allPhotoUrls() {
  return [...new Set(Object.values(PHOTOS))].flatMap((name) =>
    range(1, PHOTO_VARIANTS[name] ?? 1).map((k) => `photos/${k > 1 ? `${name}_${k}` : name}.jpg?v=${PHOTO_VER}`));
}
// 내 컴퓨터(localhost)에서 고치며 볼 때는 저장본이 헷갈리지 않게 끔 (?sw=1 을 붙이면 켜서 시험)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || new URLSearchParams(location.search).has('sw'))) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`sw.js?v=${APP_VERSION}`)
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => reg.active?.postMessage({ type: 'precache', urls: allPhotoUrls() }))
      .catch(() => {});
  });
}
// 휴대폰에서 다른 앱을 쓰다가 돌아왔을 때도 확인
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkForUpdate();
});
