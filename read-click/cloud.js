/* 읽기클릭(ReadClick) 클라우드 — 공용 Firebase REST 모듈 (유료 API 0원 · Firebase SDK 없음)
 *
 * ① 한 아이디 로그인 — 말문클릭(korean-click-flow) Firebase Auth 이메일/비밀번호 계정을 그대로 쓴다.
 *    · 회원가입은 korean-click-flow Firebase Auth 에 계정을 만들고 users/{uid} 문서도 함께 만든다(말문클릭과 같은 계정).
 *    · 말문클릭 계정이 없고 영고(speak-young-go-live) records(User)에 같은 이메일 계정이 있으면
 *      그 비밀번호(PBKDF2 해시)를 브라우저에서 확인해 영고 계정으로도 로그인할 수 있다.
 *    · 2026-12-28 v1.1.4 — 영고 Google 가입 계정(비밀번호 없음)을 위해 [Google로 로그인] 추가 · 가입 방식 조회(lookupAccount) · 비밀번호 재설정 메일(sendPasswordReset)
 *    · 비밀번호는 절대 저장하지 않는다. 저장소에는 { email, name, provider } 만 남긴다.
 * ② 통합 이력·보상 — playon-academy Firestore
 *    · student_history/{emailKey}   : 배틀링고·영고·말문클릭과 같은 통합 이력 문서 (session = 읽은 지문 1개)
 *    · unified_rewards/{emailKey}   : 앱별 학습 보상 합계 (sites.readclick / sites.malmun / sites.younggo …)
 *      emailKey = 'e_' + sha256('unified-history-v1:' + email).slice(0,32) — unifiedHistory.js 와 같은 규칙
 * ③ 후기 — playon-academy readclick_reviews (읽기 공개 · 익명 세션 쓰기)
 * ④ 활동 비콘 — 기존 5개 사이트와 같은 스키마: site_visits/{site} · live_activity/{day}_{sid}_{site}_{event}_{hash}
 *    이벤트: visit · start · share_click · install_click · review_submit · leave
 *    v1.1.7 추가: duet_start · duet_complete · duet_share (🎤 15초 듀엣 챌린지 — 같은 live_activity 스키마 그대로, 문서 id 해시에 이벤트 이름만 다름)
 *    v1.1.8 추가: 익명 3칸 tz(시간대→국가 추정) · lang(브라우저 언어) · src(?from=/?utm_source=, 탭 첫 진입 1회 기억) — IP·정밀 위치 저장 0%
 *    v1.1.9 추가: 익명 방문자 ID vid(localStorage bl_vid · 'v'+무작위 16진수 20자리) — 배틀링고 liveActivityTracker 와 같은 규칙·같은 스키마
 *      · 모든 live_activity 문서에 vid · is_internal(운영진·검수·로봇 boolean)
 *      · visit 문서에만 returning(boolean) — 이 브라우저가 오늘(KST) 이전 날에 이미 방문했으면 true (재방문 D1+). 방문 날짜는 localStorage bl_vdays 에 최근 30일만
 *      · IP·이름·이메일 저장 0 · 하루가 지나도 같은 무작위 값이라 재방문률(D1·누적 2일+)을 셀 수 있다
 *    하드 제외(아예 보내지 않음): ?qa=1·?e2e=1·?robot=1·?me=1·?exclude=1 · bmn_exclude_visit=1 · localhost
 *    헤드리스·Playwright(webdriver)·?internal=1 검수 세션은 버리지 않고 is_internal:true 로 남긴다 — 실사용 집계는 is_internal:true 를 빼고 센다.
 *    site_visits(방문자 수 카운터)는 예전처럼 헤드리스·검수 세션을 넣지 않는다.
 */
(function () {
  'use strict';

  const PLAYON = { projectId: 'playon-academy', apiKey: 'AIzaSyC9HzfiqS21HlJfK31lkr7YpIV4HLUTMqQ' };
  const KCF = { projectId: 'korean-click-flow', apiKey: 'AIzaSyClwPnSFcLPbn3-urvwyhShoa_hBb-QlRQ' };
  const SYG = { projectId: 'speak-young-go-live', apiKey: 'AIzaSyBUDg34BilICTAVUHBr4NTVMwHUXSP9mRI' };
  const SITE = 'readclick';
  const SITE_LABEL = '읽기클릭';

  const ACTIVITY_COLLECTION = 'live_activity';
  const VISIT_COLLECTION = 'site_visits';
  const REVIEW_COLLECTION = 'readclick_reviews';
  const HISTORY_COLLECTION = 'student_history';
  const REWARDS_COLLECTION = 'unified_rewards';

  const TOKEN_KEY = 'bmn_install_token_v1'; // playon-academy 익명 세션 토큰 (다른 사이트 비콘과 같은 키)
  const VISIT_KEY = 'bmn_site_visit_day_v1_' + SITE;
  const SID_KEY = 'bmn_act_sid_v1';
  const DONE_KEY = 'bmn_act_done_v1';
  const COUNT_KEY = 'bmn_act_count_v1';
  const FROM_KEY = 'readclick_from_v1';
  const SRC_KEY = 'bmn_src_v1'; // 익명 유입 경로 꼬리표(?from=/?utm_source=) — 탭(세션) 첫 진입 1회 기억
  const SYG_TOKEN_KEY = 'bmn_syg_anon_token_v1';
  const EXCLUDE_KEY = 'bmn_exclude_visit';
  const VID_KEY = 'bl_vid'; // 익명 방문자 ID (브라우저에 1번 생성 · 하루 지나도 유지) — 배틀링고와 같은 키·같은 형식
  const VDAYS_KEY = 'bl_vdays'; // 이 브라우저가 visit 를 보낸 KST 날짜 목록(최근 30일) — 재방문(D1+) 판정용
  const INTERNAL_KEY = 'bl_internal'; // '1' 이면 이 브라우저는 운영진·검수·로봇 (실사용 집계에서 제외)
  const MAX_VISIT_DAYS = 30;
  const AUTH_KEY = 'readclick_auth_v1';
  const MAX_EVENTS_PER_SESSION = 20;
  const EVENTS = ['visit', 'start', 'share_click', 'install_click', 'review_submit', 'leave', 'duet_start', 'duet_complete', 'duet_share'];
  const EXCLUDE_UA_RE = /HeadlessChrome|Playwright|Puppeteer|bot|crawler|spider/i;
  const EXCLUDE_URL_RE = /(?:^|[?&#])(?:qa|e2e|robot|exclude|me)=1(?:&|$)/i;
  const OPT_OUT_URL_RE = /(?:^|[?&#])(?:exclude|me)=1(?:&|$)/i;
  const INTERNAL_URL_RE = /(?:^|[?&#])internal=1(?:&|$)/i;
  const FROM_KEEP_MS = 90 * 24 * 60 * 60 * 1000;

  const PB = `projects/${PLAYON.projectId}/databases/(default)/documents`;
  const KB = `projects/${KCF.projectId}/databases/(default)/documents`;
  const SB = `projects/${SYG.projectId}/databases/(default)/documents`;

  /* ───────────────────────── 공통 유틸 ───────────────────────── */
  function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 무시 */ } }
  function safeRemove(k) { try { localStorage.removeItem(k); } catch (e) { /* 무시 */ } }
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* 무시 */ } }
  function ssRemove(k) { try { sessionStorage.removeItem(k); } catch (e) { /* 무시 */ } }
  function jsonGet(raw, fallback) { try { const v = JSON.parse(raw || 'null'); return v == null ? fallback : v; } catch (e) { return fallback; } }

  function kstDay(ms) {
    const d = new Date((ms == null ? Date.now() : ms) + 9 * 60 * 60 * 1000);
    const p = (n) => (n < 10 ? '0' : '') + n;
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
  }

  function randHex(n) {
    try {
      const buf = new Uint8Array(n);
      (window.crypto || window.msCrypto).getRandomValues(buf);
      return Array.prototype.map.call(buf, (b) => ('0' + b.toString(16)).slice(-2)).join('');
    } catch (e) {
      let s = '';
      for (let i = 0; i < n * 2; i += 1) s += Math.floor(Math.random() * 16).toString(16);
      return s;
    }
  }
  function hash36(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return h.toString(36);
  }
  function normEmail(e) { return String(e || '').trim().toLowerCase(); }
  function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e); }

  /* ───────────────────────── SHA-256 (동기 · 순수 JS · unifiedHistory.js 와 같은 해시) ───────────────────────── */
  function sha256Hex(str) {
    const bytes = [];
    for (let i = 0; i < str.length; i += 1) {
      let c = str.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) { bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63)); }
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        const c2 = str.charCodeAt(++i);
        const cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      } else { bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); }
    }
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    const hi = Math.floor(bitLen / 0x100000000);
    const lo = bitLen >>> 0;
    bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
    bytes.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const W = new Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < bytes.length; off += 64) {
      for (let i = 0; i < 16; i += 1) {
        W[i] = ((bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3]) | 0;
      }
      for (let i = 16; i < 64; i += 1) {
        const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let i = 0; i < 64; i += 1) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + SHA_K[i] + W[i]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  const SHA_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  /** 이메일 → 4개 사이트 공용 통합 키 (unifiedHistory.js 와 같은 규칙: 'e_' + sha256(...).slice(0,32)) */
  function emailKey(email) {
    const e = normEmail(email);
    if (!validEmail(e)) return '';
    return 'e_' + sha256Hex('unified-history-v1:' + e).slice(0, 32);
  }

  /* ───────────────────────── Firestore 값 변환 ───────────────────────── */
  function toFs(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'string') return { stringValue: v };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(toFs) } };
    if (typeof v === 'object') {
      const fields = {};
      for (const k of Object.keys(v)) { if (k.indexOf('__') === 0 || v[k] === undefined) continue; fields[k] = toFs(v[k]); }
      return { mapValue: { fields } };
    }
    return { nullValue: null };
  }
  function fromFs(v) {
    if (!v || typeof v !== 'object') return null;
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return Number(v.doubleValue);
    if ('booleanValue' in v) return !!v.booleanValue;
    if ('nullValue' in v) return null;
    if ('timestampValue' in v) return v.timestampValue;
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFs);
    if ('mapValue' in v) {
      const out = {};
      const f = v.mapValue.fields || {};
      for (const k of Object.keys(f)) out[k] = fromFs(f[k]);
      return out;
    }
    return null;
  }
  function docToObj(doc) {
    if (!doc || !doc.fields) return null;
    const out = {};
    for (const k of Object.keys(doc.fields)) out[k] = fromFs(doc.fields[k]);
    out.__name = doc.name || '';
    out.__updateTime = doc.updateTime || '';
    return out;
  }

  /* ───────────────────────── 익명 세션 토큰 (playon-academy · 쓰기용) ───────────────────────── */
  let tokenCache = '';
  let tokenExpiry = 0;
  let tokenPromise = null;
  async function getPlayonToken(force) {
    if (!force && tokenCache && Date.now() < tokenExpiry) return tokenCache;
    if (!force && tokenPromise) return tokenPromise;
    tokenPromise = (async () => {
      try {
        const saved = jsonGet(ssGet(TOKEN_KEY), null);
        if (!force && saved && saved.token && Date.now() < saved.exp) {
          tokenCache = saved.token; tokenExpiry = saved.exp; return tokenCache;
        }
      } catch (e) { /* 무시 */ }
      try {
        const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${PLAYON.apiKey}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ returnSecureToken: true }),
        });
        if (!res.ok) return '';
        const json = await res.json().catch(() => ({}));
        const token = json.idToken || '';
        if (token) {
          tokenCache = token;
          tokenExpiry = Date.now() + 50 * 60 * 1000;
          ssSet(TOKEN_KEY, JSON.stringify({ token, exp: tokenExpiry }));
        }
        return token;
      } catch (e) { return ''; }
    })().then((t) => { tokenPromise = null; return t; }, () => { tokenPromise = null; return ''; });
    return tokenPromise;
  }
  function invalidatePlayonToken() {
    tokenCache = ''; tokenExpiry = 0; ssRemove(TOKEN_KEY);
  }

  /* ───────────────────────── Firestore REST (playon-academy) ───────────────────────── */
  /** 문서 하나 읽기 — :batchGet 사용(없는 문서도 HTTP 200 {missing:…} → 콘솔 404 0건) */
  async function fsFetchOne(path) {
    const docs = await fsBatchGet([path]);
    if (docs === undefined) return { err: true, doc: null };
    return { err: false, doc: docs[0] || null };
  }
  async function fsGetDoc(path, key) {
    try {
      const res = await fetch(`https://firestore.googleapis.com/v1/${PB}/${path}?key=${key || PLAYON.apiKey}`, { cache: 'no-store' });
      if (res.status === 404) return null;
      if (!res.ok) return undefined;
      return await res.json().catch(() => undefined);
    } catch (e) { return undefined; }
  }
  async function fsBatchGet(paths) {
    try {
      const full = paths.map((p) => `${PB}/${p}`);
      const res = await fetch(`https://firestore.googleapis.com/v1/${PB}:batchGet?key=${PLAYON.apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documents: full }),
      });
      if (!res.ok) return undefined;
      const arr = await res.json().catch(() => null);
      if (!Array.isArray(arr)) return undefined;
      // ⚠️ :batchGet 응답은 요청 순서와 다를 수 있다 → 문서 name 으로 다시 맞춘다.
      const byName = {};
      for (const row of arr) {
        if (row && row.found && row.found.name) byName[row.found.name] = row.found;
      }
      return paths.map((p) => byName[`${PB}/${p}`] || null);
    } catch (e) { return undefined; }
  }
  async function fsCommit(writes) {
    const token = await getPlayonToken();
    if (!token) return { ok: false, status: 0 };
    try {
      const res = await fetch(`https://firestore.googleapis.com/v1/${PB}:commit?key=${PLAYON.apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ writes }), keepalive: true,
      });
      if (res.ok) return { ok: true, status: 200 };
      if (res.status === 401 || res.status === 403) invalidatePlayonToken();
      return { ok: false, status: res.status };
    } catch (e) { return { ok: false, status: 0 }; }
  }
  /**
   * 문서 하나를 읽고 → mutate(cur) 로 새 필드 맵을 받아 → updateTime 조건과 함께 커밋 (충돌 시 재시도).
   * mutate 가 null 을 돌려주면 쓰지 않는다. fieldPaths 로 바꿀(중첩 가능한) 필드만 지정한다.
   */
  async function fsUpdateDoc(path, mutate, fieldPaths, retries) {
    const tries = retries || 3;
    const docName = `${PB}/${path}`;
    for (let attempt = 0; attempt < tries; attempt += 1) {
      const got = await fsFetchOne(path);
      if (got.err) { if (attempt + 1 < tries) continue; return { ok: false, status: 0 }; }
      const cur = got.doc;
      const data = cur ? docToObj(cur) : null;
      let out = null;
      try { out = mutate(data); } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
      if (out === null || out === undefined) return { ok: true, skipped: true };
      const fields = {};
      for (const k of Object.keys(out)) { if (k.indexOf('__') === 0 || out[k] === undefined) continue; fields[k] = toFs(out[k]); }
      const write = {
        update: { name: docName, fields },
        updateMask: { fieldPaths: fieldPaths.filter((p) => Object.prototype.hasOwnProperty.call(out, p.split('.')[0])) },
        currentDocument: cur && cur.updateTime ? { updateTime: cur.updateTime } : { exists: false },
      };
      const res = await fsCommit([write]);
      if (res.ok) return { ok: true, data: out };
      if (res.status === 409 || res.status === 400 || res.status === 401 || res.status === 403) continue;
      return { ok: false, status: res.status };
    }
    return { ok: false, status: 409 };
  }

  /* ───────────────────────── ① 로그인 (한 아이디) ───────────────────────── */
  function getSession() {
    const s = jsonGet(safeGet(AUTH_KEY), null);
    if (!s || !s.email) return null;
    return s;
  }
  function setSession(s) { safeSet(AUTH_KEY, JSON.stringify(s)); return s; }

  async function authCall(project, path, body) {
    try {
      const res = await fetch(`https://identitytoolkit.googleapis.com/v1/${path}?key=${project.apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) return { ok: true, json };
      const code = (json && json.error && json.error.message) || `HTTP_${res.status}`;
      return { ok: false, code: String(code).split(' ')[0], raw: json && json.error };
    } catch (e) { return { ok: false, code: 'NETWORK' }; }
  }

  /** 말문클릭 Firebase Auth 계정의 users/{uid} 문서 읽기(공개 읽기) — 표시 이름용. 없는 문서도 404 없이 null */
  async function kcfUserDoc(uid) {
    if (!uid) return null;
    try {
      const full = `${KB}/users/${uid}`;
      const res = await fetch(`https://firestore.googleapis.com/v1/projects/${KCF.projectId}/databases/(default)/documents:batchGet?key=${KCF.apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ documents: [full] }),
      });
      if (!res.ok) return null;
      const arr = await res.json().catch(() => null);
      if (!Array.isArray(arr)) return null;
      const hit = arr.find((row) => row && row.found && row.found.name === full);
      return hit ? docToObj(hit.found) : null;
    } catch (e) { return null; }
  }

  /** 회원가입 — korean-click-flow Firebase Auth 에 계정을 만든다(= 말문클릭과 같은 계정) */
  async function signUpEmail(email, password, name) {
    const e = normEmail(email);
    if (!validEmail(e)) return { ok: false, code: 'INVALID_EMAIL' };
    if (String(password || '').length < 6) return { ok: false, code: 'WEAK_PASSWORD' };
    const out = await authCall(KCF, 'accounts:signUp', { email: e, password: String(password), returnSecureToken: true });
    if (!out.ok) return { ok: false, code: out.code };
    const uid = out.json.localId || '';
    const idToken = out.json.idToken || '';
    const display = String(name || '').trim() || e.split('@')[0];
    // 말문클릭 쪽 사용자 문서(users/{uid})도 함께 만들어 둔다 (실패해도 로그인은 계속)
    if (uid && idToken) {
      try {
        const now = new Date().toISOString();
        const fields = {
          email: toFs(e), full_name: toFs(display), display_name: toFs(display), role: toFs('user'),
          owner_user_id: toFs(uid), created_by_id: toFs(uid),
          created_date: toFs(now), updated_date: toFs(now),
        };
        await fetch(`https://firestore.googleapis.com/v1/${KB}:commit?key=${KCF.apiKey}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
          body: JSON.stringify({ writes: [{ update: { name: `${KB}/users/${uid}`, fields }, currentDocument: { exists: false } }] }),
        }).catch(() => null);
      } catch (e) { /* 무시 */ }
    }
    return { ok: true, session: setSession({ email: e, name: display, provider: 'malmun', uid, at: new Date().toISOString() }) };
  }

  function b64Bytes(buf) {
    const bytes = new Uint8Array(buf);
    let out = '';
    for (let i = 0; i < bytes.length; i += 1) out += String.fromCharCode(bytes[i]);
    return btoa(out);
  }
  function unb64(text) {
    const raw = atob(String(text));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
    return out;
  }

  /** 영고(speak-young-go-live records → User) 이메일 계정 확인 — PBKDF2 해시를 브라우저에서 검증한다 */
  /** 영고(speak-young-go-live records → User)에서 같은 이메일의 회원 기록을 찾는다 (읽기 전용 · 공개 읽기) */
  async function findYounggoUserRecord(email) {
    try {
      const anon = await authCall(SYG, 'accounts:signUp', { returnSecureToken: true });
      if (!anon.ok || !anon.json.idToken) return null;
      const token = anon.json.idToken;
      const res = await fetch(`https://firestore.googleapis.com/v1/${SB}:runQuery?key=${SYG.apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'records' }],
            where: { fieldFilter: { field: { fieldPath: '__entity' }, op: 'EQUAL', value: { stringValue: 'User' } } },
            limit: 300,
          },
        }),
      });
      if (!res.ok) return null;
      const rows = await res.json().catch(() => null);
      if (!Array.isArray(rows)) return null;
      for (const row of rows) {
        const f = row && row.document && row.document.fields;
        if (!f) continue;
        const em = f.email && f.email.stringValue;
        if (em && normEmail(em) === normEmail(email)) {
          const obj = {};
          for (const k of Object.keys(f)) obj[k] = fromFs(f[k]);
          obj.__id = (row.document.name || '').split('/').pop();
          return obj;
        }
      }
      return null;
    } catch (e) { return null; }
  }

  /** 영고 PBKDF2 이메일·비밀번호 확인 — 맞으면 { id, name }, 아니면 null */
  async function verifyYounggoAccount(email, password) {
    try {
      const hit = await findYounggoUserRecord(email);
      if (!hit || !hit.password_hash || !hit.password_salt) return null;
      const algo = String(hit.password_algo || '');
      const m = /^pbkdf2-sha256-(\d+)$/.exec(algo);
      if (!m) return null; // 지원하지 않는 해시 형식은 거절
      const iterations = Number(m[1]) || 120000;
      const subtle = typeof crypto !== 'undefined' ? crypto.subtle : null;
      if (!subtle) return null;
      const key = await subtle.importKey('raw', new TextEncoder().encode(String(password)), 'PBKDF2', false, ['deriveBits']);
      const bits = await subtle.deriveBits({ name: 'PBKDF2', salt: unb64(hit.password_salt), iterations, hash: 'SHA-256' }, key, 256);
      const hex = b64Bytes(bits);
      if (hex !== hit.password_hash) return null;
      return { id: hit.id || hit.__id || '', name: hit.full_name || '' };
    } catch (e) { return null; }
  }

  /**
   * 이 이메일이 영고에서 어떤 방식으로 가입했는지 읽기 전용으로 확인 (비밀번호 값은 절대 읽어 오지 않는다)
   *   → { found, kind: 'google' | 'password' | 'nopass' | 'none', name }
   */
  async function lookupAccount(email) {
    const e = normEmail(email);
    if (!validEmail(e)) return { found: false, kind: 'invalid', name: '' };
    const rec = await findYounggoUserRecord(e);
    if (!rec) return { found: false, kind: 'none', name: '' };
    const name = String(rec.full_name || '').slice(0, 40);
    const hasPw = !!(rec.password_hash && rec.password_salt && /^pbkdf2-sha256-\d+$/.test(String(rec.password_algo || '')));
    if (hasPw) return { found: true, kind: 'password', name };
    const ch = String(rec.signup_channel || '').toLowerCase();
    if (ch.indexOf('google') >= 0) return { found: true, kind: 'google', name };
    return { found: true, kind: 'nopass', name };
  }

  /**
   * 로그인 — ① 말문클릭 Firebase Auth 계정 → ② 없으면 영고 이메일 계정(PBKDF2 검증)
   * 실패하면 ③ 영고 가입 방식 확인 → Google 가입 계정이면 USE_GOOGLE 로 정확히 안내
   */
  async function signInEmail(email, password) {
    const e = normEmail(email);
    if (!validEmail(e)) return { ok: false, code: 'INVALID_EMAIL' };
    if (!password) return { ok: false, code: 'EMPTY_PASSWORD' };
    const out = await authCall(KCF, 'accounts:signInWithPassword', { email: e, password: String(password), returnSecureToken: true });
    if (out.ok) {
      const uid = out.json.localId || '';
      const doc = await kcfUserDoc(uid);
      const name = (doc && (doc.full_name || doc.display_name)) || out.json.displayName || e.split('@')[0];
      return { ok: true, session: setSession({ email: e, name, provider: 'malmun', uid, at: new Date().toISOString() }) };
    }
    if (out.code === 'INVALID_LOGIN_CREDENTIALS' || out.code === 'EMAIL_NOT_FOUND') {
      const yg = await verifyYounggoAccount(e, password);
      if (yg) {
        return { ok: true, session: setSession({ email: e, name: yg.name || e.split('@')[0], provider: 'younggo', uid: yg.id, at: new Date().toISOString() }) };
      }
      const who = await lookupAccount(e);
      if (who.kind === 'google') return { ok: false, code: 'USE_GOOGLE' };
      if (who.kind === 'password') return { ok: false, code: 'INVALID_LOGIN_CREDENTIALS' };
      return { ok: false, code: 'CHECK_CREDENTIALS' };
    }
    return { ok: false, code: out.code };
  }

  /** 비밀번호 재설정 메일 — 말문클릭 Firebase Auth 계정에만 보낼 수 있다 (영고 Google 계정은 안내만) */
  async function sendPasswordReset(email) {
    const e = normEmail(email);
    if (!validEmail(e)) return { ok: false, hint: 'invalid' };
    const who = await lookupAccount(e);
    if (who.kind === 'google') return { ok: false, hint: 'google' };
    if (who.kind === 'password') return { ok: false, hint: 'younggo-pw' };
    const out = await authCall(KCF, 'accounts:sendOobCode', {
      requestType: 'PASSWORD_RESET', email: e, continueUrl: 'https://henry88587113-tech.github.io/read-click/',
    });
    if (out.ok) return { ok: true, hint: 'sent' };
    if (out.code === 'EMAIL_NOT_FOUND') return { ok: false, hint: 'no-account' };
    if (out.code === 'INVALID_EMAIL') return { ok: false, hint: 'invalid' };
    return { ok: false, hint: 'fail' };
  }

  /* ─────────── Google 로그인 (영고와 같은 speak-young-go-live Firebase Auth · 필요할 때만 SDK 를 불러온다) ─────────── */
  const GOOGLE_SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const GOOGLE_REDIRECT_KEY = 'readclick_google_redirect_v1';
  let googleAuthPromise = null;
  async function loadGoogleAuth() {
    if (googleAuthPromise) return googleAuthPromise;
    googleAuthPromise = (async () => {
      const appMod = await import(GOOGLE_SDK + 'firebase-app.js');
      const authMod = await import(GOOGLE_SDK + 'firebase-auth.js');
      const cfg = { apiKey: SYG.apiKey, authDomain: SYG.projectId + '.firebaseapp.com', projectId: SYG.projectId };
      let app = null;
      try { app = appMod.getApps().find((a) => a.name === 'readclick-google') || null; } catch (e) { app = null; }
      if (!app) app = appMod.initializeApp(cfg, 'readclick-google');
      return { authMod, auth: authMod.getAuth(app) };
    })().catch((e) => { googleAuthPromise = null; throw e; });
    return googleAuthPromise;
  }
  function finishGoogleUser(fbUser) {
    const email = normEmail(fbUser && fbUser.email);
    if (!validEmail(email)) return { ok: false, code: 'GOOGLE_FAILED' };
    const name = String((fbUser && (fbUser.displayName || '')) || email.split('@')[0]).trim().slice(0, 40);
    return {
      ok: true,
      session: setSession({ email, name, provider: 'younggo', via: 'google', uid: (fbUser && fbUser.uid) || '', at: new Date().toISOString() }),
    };
  }
  /** Google 로그인 — 팝업 우선, 팝업이 막히면 리디렉트 폴백(아래 completeGoogleRedirect 가 이어받는다) */
  async function signInWithGoogle() {
    let mod;
    try { mod = await loadGoogleAuth(); } catch (e) { return { ok: false, code: 'GOOGLE_UNAVAILABLE' }; }
    const authMod = mod.authMod, auth = mod.auth;
    let provider;
    try {
      provider = new authMod.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await authMod.signInWithPopup(auth, provider);
      return finishGoogleUser(result && result.user);
    } catch (e) {
      const code = String((e && e.code) || '');
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' || code === 'auth/user-cancelled') {
        return { ok: false, code: 'GOOGLE_CANCELLED' };
      }
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/web-storage-unsupported') {
        try {
          ssSet(GOOGLE_REDIRECT_KEY, '1');
          await authMod.signInWithRedirect(auth, provider || new authMod.GoogleAuthProvider());
          return { ok: false, code: 'GOOGLE_REDIRECT' };
        } catch (e2) { ssRemove(GOOGLE_REDIRECT_KEY); return { ok: false, code: 'GOOGLE_UNAVAILABLE' }; }
      }
      if (code === 'auth/unauthorized-domain' || code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        return { ok: false, code: 'GOOGLE_UNAVAILABLE' };
      }
      return { ok: false, code: 'GOOGLE_FAILED' };
    }
  }
  /** 리디렉트로 돌아왔을 때 Google 로그인 결과를 이어받는다 */
  async function completeGoogleRedirect() {
    if (ssGet(GOOGLE_REDIRECT_KEY) !== '1') return { ok: false, skipped: 'no-pending' };
    ssRemove(GOOGLE_REDIRECT_KEY);
    try {
      const mod = await loadGoogleAuth();
      const res = await mod.authMod.getRedirectResult(mod.auth);
      if (res && res.user) return finishGoogleUser(res.user);
    } catch (e) { /* */ }
    return { ok: false, code: 'GOOGLE_CANCELLED' };
  }
  function hasPendingGoogleRedirect() { return ssGet(GOOGLE_REDIRECT_KEY) === '1'; }

  function signOut() {
    safeRemove(AUTH_KEY);
    try { googleAuthPromise && googleAuthPromise.then((m) => { try { m.authMod.signOut(m.auth); } catch (e) { /* */ } }).catch(() => {}); } catch (e) { /* */ }
  }

  /* ───────────────────────── ② 통합 이력 · 통합 보상 ───────────────────────── */
  function emptySiteSummary() {
    return { sentences: 0, passages: 0, stars: 0, xp: 0, streak: 0, bestStreak: 0, lastDay: '', days: {} };
  }

  function mergeSiteSummary(prev, next) {
    // 같은 계정 여러 기기 기록은 중복 합산을 막기 위해 '더 큰 값'으로 합친다(최댓값 = 중복 계산 0).
    const p = prev && typeof prev === 'object' ? prev : {};
    const out = {
      sentences: Math.max(Number(p.sentences) || 0, next.sentences),
      passages: Math.max(Number(p.passages) || 0, next.passages),
      stars: Math.max(Number(p.stars) || 0, next.stars),
      xp: Math.max(Number(p.xp) || 0, next.xp),
      streak: Math.max(Number(p.streak) || 0, next.streak),
      bestStreak: Math.max(Number(p.bestStreak) || 0, next.bestStreak),
      lastDay: String(p.lastDay || '') > String(next.lastDay || '') ? String(p.lastDay) : String(next.lastDay || ''),
      days: {},
      updated_at: next.updated_at,
    };
    const pd = (p.days && typeof p.days === 'object') ? p.days : {};
    const keys = Array.from(new Set(Object.keys(pd).concat(Object.keys(next.days)))).sort().slice(-90);
    for (const d of keys) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
      const a = pd[d] || {};
      const b = next.days[d] || {};
      out.days[d] = {
        sent: Math.max(Number(a.sent) || 0, Number(b.sent) || 0),
        pass: Math.max(Number(a.pass) || 0, Number(b.pass) || 0),
        stars: Math.max(Number(a.stars) || 0, Number(b.stars) || 0),
        xp: Math.max(Number(a.xp) || 0, Number(b.xp) || 0),
      };
    }
    return out;
  }

  /** 읽기클릭 보상 요약을 unified_rewards/{emailKey}.sites.readclick 에 저장 (다른 앱 필드는 건드리지 않음) */
  async function syncReadclick(summary) {
    const s = getSession();
    if (!s || !s.email) return { ok: false, skipped: 'guest' };
    const key = emailKey(s.email);
    if (!key) return { ok: false, skipped: 'no-key' };
    const now = new Date().toISOString();
    const clean = {
      sentences: Math.max(0, Math.round(Number(summary && summary.sentences) || 0)),
      passages: Math.max(0, Math.round(Number(summary && summary.passages) || 0)),
      stars: Math.max(0, Math.round(Number(summary && summary.stars) || 0)),
      xp: Math.max(0, Math.round(Number(summary && summary.xp) || 0)),
      streak: Math.max(0, Math.round(Number(summary && summary.streak) || 0)),
      bestStreak: Math.max(0, Math.round(Number(summary && summary.bestStreak) || 0)),
      lastDay: String((summary && summary.lastDay) || '').slice(0, 10),
      days: {},
      updated_at: now,
    };
    const days = (summary && summary.days) || {};
    const keys = Object.keys(days).sort().slice(-90);
    for (const d of keys) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
      const row = days[d] || {};
      clean.days[d] = {
        sent: Math.max(0, Math.round(Number(row.sent) || 0)),
        pass: Math.max(0, Math.round(Number(row.pass) || 0)),
        stars: Math.max(0, Math.round(Number(row.stars) || 0)),
        xp: Math.max(0, Math.round(Number(row.xp) || 0)),
      };
    }
    // 중첩 필드(sites.readclick)만 바꾼다 — 말문클릭·영고가 동시에 sites.malmun / sites.younggo 를 써도 안전
    const res = await fsUpdateDoc(`${REWARDS_COLLECTION}/${key}`, (cur) => {
      const prev = cur && cur.sites && cur.sites.readclick ? cur.sites.readclick : null;
      return {
        key, v: 1,
        sites: { readclick: mergeSiteSummary(prev, clean) },
        updated_at: now,
      };
    }, ['key', 'v', 'sites.readclick', 'updated_at'], 3);
    return res.ok ? { ok: true, key } : { ok: false, status: res.status };
  }

  const MAX_SESSIONS = 150;
  /** 읽은 지문 1개 = 통합 이력(student_history) 세션 1개. 같은 id 는 한 번만 들어간다(중복 합산 0). */
  async function pushSession(sess) {
    const s = getSession();
    if (!s || !s.email) return { ok: false, skipped: 'guest' };
    const key = emailKey(s.email);
    if (!key) return { ok: false, skipped: 'no-key' };
    if (!sess || !sess.id) return { ok: false, skipped: 'no-session' };
    const clean = {
      id: String(sess.id).slice(0, 120),
      site: SITE,
      game: String(sess.game || 'reading').slice(0, 40),
      at: sess.at || new Date().toISOString(),
      d: sess.d || kstDay(),
      min: Math.min(240, Math.max(0, Math.round(Number(sess.min) || 2))),
      score: Math.max(0, Math.round(Number(sess.score) || 0)),
      total: Math.max(0, Math.round(Number(sess.total) || 0)),
      acc: Math.max(0, Math.min(100, Math.round(Number(sess.acc) || 0))),
    };
    let added = false;
    const res = await fsUpdateDoc(`${HISTORY_COLLECTION}/${key}`, (cur) => {
      const list = Array.isArray(cur && cur.sessions) ? cur.sessions.slice() : [];
      const has = list.some((x) => x && x.id === clean.id);
      added = !has;
      if (!has) list.push(clean);
      list.sort((a, b) => String(b.at).localeCompare(String(a.at)));
      const wrong = Array.isArray(cur && cur.wrong) ? cur.wrong.slice() : [];
      return { key, v: 1, sessions: list.slice(0, MAX_SESSIONS), wrong, updated_at: new Date().toISOString() };
    }, ['key', 'v', 'sessions', 'wrong', 'updated_at'], 3);
    return { ok: !!res.ok, key, added };
  }

  /** 통합 보상 문서 + 통합 이력 문서를 한 번에 읽는다 (공개 읽기 → 로그인 없이도 GET 가능) */
  async function readUnified() {
    const s = getSession();
    if (!s || !s.email) return { ok: false, skipped: 'guest' };
    const key = emailKey(s.email);
    if (!key) return { ok: false, skipped: 'no-key' };
    const docs = await fsBatchGet([`${REWARDS_COLLECTION}/${key}`, `${HISTORY_COLLECTION}/${key}`]);
    if (docs === undefined) return { ok: false, error: 'network' };
    let rewards = docToObj(docs[0]);
    let history = docToObj(docs[1]);
    // 안전장치: 응답 순서가 어긋난 경우 필드 모양으로 바로잡는다.
    if ((!rewards || !('sites' in rewards)) && (history && 'sites' in history)) { const t = rewards; rewards = history; history = t; }
    // 말문클릭(korean-click-flow) · 영고(speak-young-go-live)는 자기 프로젝트 `unified_rewards/{key}` 에 보상 칸을 쓴다
    // (각 사이트 도메인에서만 쓸 수 있는 무료 API 키 도메인 제한 때문에) — 여기서 모두 읽어 합친다.
    const extra = await Promise.all([readKcfRewardsDoc(key), readSygRewardsDoc(key)]);
    const sites = Object.assign({}, (rewards && rewards.sites) || {});
    if (extra[0] && (extra[0].stars !== undefined || extra[0].xp !== undefined)) sites.malmun = Object.assign({}, sites.malmun || {}, extra[0], { site: 'malmun' });
    if (extra[1] && (extra[1].stars !== undefined || extra[1].xp !== undefined)) sites.younggo = Object.assign({}, sites.younggo || {}, extra[1], { site: 'younggo' });
    rewards = Object.assign({}, rewards || {}, { sites });
    return { ok: true, key, rewards, history };
  }

  /** 말문클릭 프로젝트의 unified_rewards/{key} (읽기 공개) */
  async function readKcfRewardsDoc(key) {
    try {
      const full = `${KB}/${REWARDS_COLLECTION}/${key}`;
      const res = await fetch(`https://firestore.googleapis.com/v1/${KB}:batchGet?key=${KCF.apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ documents: [full] }),
      });
      if (!res.ok) return null;
      const arr = await res.json().catch(() => null);
      const hit = Array.isArray(arr) ? arr.find((r) => r && r.found && r.found.name === full) : null;
      return hit ? docToObj(hit.found) : null;
    } catch (e) { return null; }
  }

  /** 영고 프로젝트의 통합 보상 칸 — 영고는 records/UnifiedRewards:{key} (익명 세션 토큰 필요 · github.io 도메인 허용) */
  async function readSygRewardsDoc(key) {
    try {
      const token = await getSygAnonToken();
      if (!token) return null;
      const full = `${SB}/records/UnifiedRewards:${key}`;
      const res = await fetch(`https://firestore.googleapis.com/v1/${SB}:batchGet?key=${SYG.apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ documents: [full] }),
      });
      if (!res.ok) return null;
      const arr = await res.json().catch(() => null);
      const hit = Array.isArray(arr) ? arr.find((r) => r && r.found && r.found.name === full) : null;
      return hit ? docToObj(hit.found) : null;
    } catch (e) { return null; }
  }

  /** 영고 speak-young-go-live 익명 세션 토큰 (세션 동안 재사용) */
  async function getSygAnonToken() {
    try {
      const saved = jsonGet(ssGet(SYG_TOKEN_KEY), null);
      if (saved && saved.token && Date.now() < saved.exp) return saved.token;
    } catch (e) { /* 무시 */ }
    try {
      const anon = await authCall(SYG, 'accounts:signUp', { returnSecureToken: true });
      if (!anon.ok || !anon.json || !anon.json.idToken) return '';
      const token = anon.json.idToken;
      ssSet(SYG_TOKEN_KEY, JSON.stringify({ token, exp: Date.now() + 50 * 60 * 1000 }));
      return token;
    } catch (e) { return ''; }
  }

  /* ───────────────────────── ③ 후기 (readclick_reviews) ───────────────────────── */
  const URL_RE = /(https?:\/\/|www\.|t\.me\/|bit\.ly|[a-z0-9-]+\.(?:com|net|org|kr|io|ly|me|gg|xyz|app|co)\b)/i;

  function validateReview(input) {
    const rating = Math.round(Number(input && input.rating));
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, code: 'NEED_RATING' };
    const text = String((input && input.text) || '').replace(/\s+/g, ' ').trim();
    if (text.length < 2) return { ok: false, code: 'TOO_SHORT' };
    if (text.length > 200) return { ok: false, code: 'TOO_LONG' };
    if (URL_RE.test(text)) return { ok: false, code: 'NO_URL' };
    let nick = String((input && input.nick) || '').replace(/\s+/g, ' ').trim().slice(0, 20);
    if (URL_RE.test(nick)) return { ok: false, code: 'NO_URL' };
    if (!nick) nick = '익명';
    return { ok: true, rating, text, nick, lang: String((input && input.lang) || 'ko').slice(0, 5) };
  }

  async function fetchReviews(limit) {
    try {
      const res = await fetch(`https://firestore.googleapis.com/v1/${PB}/${REVIEW_COLLECTION}?pageSize=${Math.min(100, limit || 60)}&key=${PLAYON.apiKey}`, { cache: 'no-store' });
      if (!res.ok) return { ok: false, status: res.status, reviews: [] };
      const json = await res.json().catch(() => ({}));
      const docs = Array.isArray(json.documents) ? json.documents : [];
      const reviews = docs.map((doc) => {
        const o = docToObj(doc) || {};
        const id = String(doc.name || '').split('/').pop();
        const created = o.created_at || o.__updateTime || new Date(0).toISOString();
        return {
          id, site: o.site || SITE, rating: Math.max(1, Math.min(5, Number(o.rating) || 5)),
          nick: String(o.nick || '익명').slice(0, 20), text: String(o.text || '').slice(0, 200),
          lang: String(o.lang || ''), day: String(o.day || ''), created_at: created,
          author: String(o.author || ''),
        };
      }).filter((r) => r.text).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      return { ok: true, reviews };
    } catch (e) { return { ok: false, reviews: [], error: 'network' }; }
  }

  async function submitReview(input) {
    const v = validateReview(input);
    if (!v.ok) return v;
    const s = getSession();
    const key = s && s.email ? emailKey(s.email) : '';
    const sid = getSid();
    const id = 'rv_' + Date.now().toString(36) + '_' + randHex(4);
    const now = new Date().toISOString();
    const fields = {
      site: toFs(SITE), rating: toFs(v.rating), nick: toFs(v.nick), text: toFs(v.text), lang: toFs(v.lang),
      day: toFs(kstDay()), author: toFs(key || ('anon_' + sid)), created_at: toFs(now),
    };
    const res = await fsCommit([{ update: { name: `${PB}/${REVIEW_COLLECTION}/${id}`, fields }, currentDocument: { exists: false } }]);
    if (!res.ok) return { ok: false, code: 'SAVE_FAILED', status: res.status };
    return { ok: true, id, review: { id, site: SITE, rating: v.rating, nick: v.nick, text: v.text, lang: v.lang, day: kstDay(), created_at: now, author: key || ('anon_' + sid), mine: true } };
  }

  async function deleteReview(id) {
    if (!id || !/^[A-Za-z0-9_\-]+$/.test(id)) return { ok: false };
    const token = await getPlayonToken();
    if (!token) return { ok: false };
    try {
      const res = await fetch(`https://firestore.googleapis.com/v1/${PB}/${REVIEW_COLLECTION}/${encodeURIComponent(id)}?key=${PLAYON.apiKey}`, {
        method: 'DELETE', headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) return { ok: true };
      if (res.status === 401 || res.status === 403) invalidatePlayonToken();
      return { ok: false, status: res.status };
    } catch (e) { return { ok: false }; }
  }

  /* ───────────────────────── ④ 활동 비콘 (기존 5개 사이트와 같은 스키마) ───────────────────────── */
  function isLocal() {
    const h = typeof location !== 'undefined' ? location.hostname : '';
    return h === 'localhost' || h === '127.0.0.1' || h === '' || h.endsWith('.local');
  }
  function urlFlagStr() {
    try { return typeof location !== 'undefined' ? `${location.search || ''}&${location.hash || ''}` : ''; } catch (e) { return ''; }
  }
  /* 하드 제외 — 요청·문서 0건: ?qa=1·e2e=1·robot=1·exclude=1·me=1 · bmn_exclude_visit=1 · localhost */
  function isOptOutOrExcluded() {
    if (typeof location !== 'undefined') {
      try {
        const url = urlFlagStr();
        if (EXCLUDE_URL_RE.test(url)) {
          if (OPT_OUT_URL_RE.test(url)) safeSet(EXCLUDE_KEY, '1');
          return true;
        }
        if (isLocal()) return true;
      } catch (e) { /* 무시 */ }
    }
    if (safeGet(EXCLUDE_KEY) === '1') return true;
    return false;
  }
  /* 운영진·검수·로봇 — 버리지 않고 is_internal:true 로 남긴다(실사용 집계에서 뺀다): ?internal=1 · webdriver · Headless UA · localStorage bl_internal='1' */
  function isInternalVisitor() {
    if (typeof location !== 'undefined') {
      try {
        if (INTERNAL_URL_RE.test(urlFlagStr())) { safeSet(INTERNAL_KEY, '1'); return true; }
      } catch (e) { /* 무시 */ }
    }
    if (typeof navigator !== 'undefined') {
      try {
        if (navigator.webdriver === true) return true;
        if (EXCLUDE_UA_RE.test(navigator.userAgent || '')) return true;
      } catch (e) { /* 무시 */ }
    }
    return safeGet(INTERNAL_KEY) === '1';
  }
  /* 예전 이름(호환) — 자동화·헤드리스·QA·옵트아웃이면 true. site_visits(방문자 수) 와 검증 스크립트가 쓴다. */
  function isAutomatedOrExcluded() {
    return isOptOutOrExcluded() || isInternalVisitor();
  }
  function sanitizeFrom(v) { return String(v || '').trim().toLowerCase().replace(/[^a-z0-9._\-가-힣]/g, '').slice(0, 40); }
  function captureFrom() {
    let v = '';
    try {
      const sp = new URLSearchParams(location.search || '');
      v = sp.get('from') || sp.get('ref') || '';
      if (!v && location.hash && location.hash.indexOf('?') >= 0) {
        const hs = new URLSearchParams(location.hash.slice(location.hash.indexOf('?') + 1));
        v = hs.get('from') || hs.get('ref') || '';
      }
    } catch (e) { v = ''; }
    v = sanitizeFrom(v);
    if (v) { safeSet(FROM_KEY, JSON.stringify({ v, at: Date.now() })); return v; }
    try {
      const saved = jsonGet(safeGet(FROM_KEY), null);
      if (saved && saved.v && Date.now() - Number(saved.at || 0) < FROM_KEEP_MS) return sanitizeFrom(saved.v);
    } catch (e) { /* 무시 */ }
    return '';
  }
  /* 2026-12-30 익명 3칸 — 시간대(국가 추정) · 언어 · 유입 경로(?from=/?utm_source=)
   *  · IP 주소·정밀 위치·쿠키 추적 0. 브라우저가 스스로 알려 주는 값만 남긴다.
   *  · tz: Intl 시간대 이름(최대 48자) · lang: navigator.language(최대 16자) · src: 영문·숫자·_·-(최대 32자) */
  function visitorTz() {
    try { return String(Intl.DateTimeFormat().resolvedOptions().timeZone || '').replace(/[^A-Za-z0-9_+\-/]/g, '').slice(0, 48); } catch (e) { return ''; }
  }
  function visitorLang() {
    try { return String(navigator.language || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16); } catch (e) { return ''; }
  }
  function sanitizeSrc(v) { return String(v == null ? '' : v).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32); }
  function captureSrc() {
    const saved = sanitizeSrc(ssGet(SRC_KEY) || '');
    if (saved) return saved;
    let v = '';
    try {
      const sp = new URLSearchParams(location.search || '');
      v = sp.get('from') || sp.get('utm_source') || '';
      if (!v && location.hash && location.hash.indexOf('?') >= 0) {
        const hs = new URLSearchParams(location.hash.slice(location.hash.indexOf('?') + 1));
        v = hs.get('from') || hs.get('utm_source') || '';
      }
    } catch (e) { v = ''; }
    v = sanitizeSrc(v);
    if (v) ssSet(SRC_KEY, v);
    return v;
  }
  /* 이 브라우저의 익명 방문자 ID(localStorage bl_vid) — 한 번 만들면 하루가 지나도 유지된다. 배틀링고와 같은 형식('v'+16진수 20자리) */
  function getVid() {
    const saved = safeGet(VID_KEY);
    if (saved && /^[a-z0-9]{6,32}$/.test(saved)) return saved;
    const vid = 'v' + randHex(10);
    safeSet(VID_KEY, vid);
    return vid;
  }
  function visitDays() {
    const arr = jsonGet(safeGet(VDAYS_KEY), []);
    return Array.isArray(arr) ? arr.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) : [];
  }
  /* 오늘(KST) 이전 날에 이미 방문했으면 true — 재방문(D1+) */
  function isReturningToday(day) {
    const d = day || kstDay();
    const days = visitDays();
    for (let i = 0; i < days.length; i += 1) if (days[i] !== d) return true;
    return false;
  }
  /* 오늘 방문한 날짜를 기억한다(최근 30일) */
  function markVisitedDay(day) {
    const d = day || kstDay();
    const days = visitDays().filter((x) => x !== d);
    days.push(d);
    safeSet(VDAYS_KEY, JSON.stringify(days.slice(-MAX_VISIT_DAYS)));
  }
  function getSid() {
    const saved = ssGet(SID_KEY);
    if (saved && /^[a-z0-9]{6,32}$/.test(saved)) return saved;
    const sid = 's' + randHex(10);
    ssSet(SID_KEY, sid);
    return sid;
  }
  function deviceOf() {
    try {
      const ua = navigator.userAgent || '';
      if (/Android|iPhone|iPad|iPod|Windows Phone|Mobile/i.test(ua)) return 'mobile';
      if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return 'mobile';
    } catch (e) { /* 무시 */ }
    return 'desktop';
  }
  function currentRoute() {
    try { return (location.pathname || '/read-click/').slice(-64); } catch (e) { return '/'; }
  }
  function doneList() { const a = jsonGet(ssGet(DONE_KEY), []); return Array.isArray(a) ? a : []; }
  function markDone(key) {
    const arr = doneList();
    if (arr.indexOf(key) === -1) arr.push(key);
    ssSet(DONE_KEY, JSON.stringify(arr.slice(-80)));
  }
  function sentCount() { return Number(ssGet(COUNT_KEY) || 0) || 0; }
  function bumpSentCount() { ssSet(COUNT_KEY, String(sentCount() + 1)); }

  async function sendActivity(event, route) {
    const token = await getPlayonToken();
    if (!token) return { ok: false, error: 'no-session' };
    const day = kstDay();
    const sid = getSid();
    const docId = `${day}_${sid}_${SITE}_${event}_${hash36(route)}`;
    const from = captureFrom();
    const returning = event === 'visit' ? isReturningToday(day) : false;
    const fields = {
      site: { stringValue: SITE }, event: { stringValue: event }, route: { stringValue: route },
      device: { stringValue: deviceOf() }, sid: { stringValue: sid }, day: { stringValue: day },
      siteDay: { stringValue: `${SITE}|${day}` }, bucket: { stringValue: `${SITE}|${day}|${event}` },
      vid: { stringValue: getVid() },
      is_internal: { booleanValue: isInternalVisitor() },
    };
    if (event === 'visit') fields.returning = { booleanValue: returning };
    if (from) fields.from = { stringValue: from };
    const tz = visitorTz();
    const lang = visitorLang();
    const src = captureSrc();
    if (tz) fields.tz = { stringValue: tz };
    if (lang) fields.lang = { stringValue: lang };
    if (src) fields.src = { stringValue: src };
    const write = {
      update: { name: `${PB}/${ACTIVITY_COLLECTION}/${docId}`, fields },
      updateMask: { fieldPaths: Object.keys(fields) },
      updateTransforms: [{ fieldPath: 'ts', setToServerValue: 'REQUEST_TIME' }],
    };
    return fsCommit([write]).then((r) => {
      if (r.ok) {
        if (event === 'visit') markVisitedDay(day); // 오늘 방문 날짜를 기억 → 내일부터 returning:true
        return { ok: true, id: docId };
      }
      return { ok: false, error: `HTTP ${r.status}` };
    });
  }

  function track(event) {
    if (EVENTS.indexOf(event) === -1) return Promise.resolve({ ok: false, error: 'bad-event' });
    if (typeof window === 'undefined' || isLocal()) return Promise.resolve({ ok: false, skipped: 'local' });
    if (isOptOutOrExcluded()) return Promise.resolve({ ok: false, skipped: 'excluded' });
    const done = doneList();
    if (done.indexOf(event) !== -1) return Promise.resolve({ ok: false, skipped: 'already' });
    if (sentCount() >= MAX_EVENTS_PER_SESSION) return Promise.resolve({ ok: false, skipped: 'cap' });
    markDone(event);
    bumpSentCount();
    return sendActivity(event, currentRoute());
  }

  function readNum(field) { return Number((field && (field.integerValue || field.doubleValue)) || 0) || 0; }
  async function sendVisit(day) {
    const token = await getPlayonToken();
    if (!token) return { ok: false };
    const docName = `${PB}/${VISIT_COLLECTION}/${SITE}`;
    const from = captureFrom();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const got = await fsFetchOne(`${VISIT_COLLECTION}/${SITE}`);
      if (got.err) continue;
      const doc = got.doc;
      let write;
      if (!doc || !doc.fields) {
        const fields = {
          today: { integerValue: '1' }, todayDate: { stringValue: day }, total: { integerValue: '1' },
          updated_at: { timestampValue: new Date().toISOString() },
        };
        if (from) fields.from = { stringValue: from };
        write = { update: { name: docName, fields }, currentDocument: { exists: false } };
      } else {
        const f = doc.fields;
        const sameDay = (f.todayDate && f.todayDate.stringValue) === day;
        const fields = {
          today: { integerValue: String(sameDay ? readNum(f.today) + 1 : 1) },
          todayDate: { stringValue: day },
          total: { integerValue: String(readNum(f.total) + 1) },
          updated_at: { timestampValue: new Date().toISOString() },
        };
        const mask = ['today', 'todayDate', 'total', 'updated_at'];
        if (from) { fields.from = { stringValue: from }; mask.push('from'); }
        write = { update: { name: docName, fields }, updateMask: { fieldPaths: mask }, currentDocument: doc.updateTime ? { updateTime: doc.updateTime } : { exists: true } };
      }
      const out = await fsCommit([write]);
      if (out.ok) return { ok: true };
      if (out.status === 409 || out.status === 400) continue;
      return { ok: false };
    }
    return { ok: false };
  }
  async function countSiteVisit() {
    if (typeof window === 'undefined' || isLocal()) return { ok: false, skipped: 'local' };
    if (isAutomatedOrExcluded()) return { ok: false, skipped: 'automated' };
    const day = kstDay();
    if (safeGet(VISIT_KEY) === day) return { ok: false, skipped: 'already' };
    const out = await sendVisit(day);
    if (out.ok) safeSet(VISIT_KEY, day);
    return out;
  }

  window.ReadClickCloud = {
    SITE, SITE_LABEL,
    emailKey, kstDay, getSid, validEmail,
    // auth
    getSession, signUpEmail, signInEmail, signOut,
    lookupAccount, sendPasswordReset, signInWithGoogle, completeGoogleRedirect, hasPendingGoogleRedirect,
    // unified history & rewards
    syncReadclick, pushSession, readUnified,
    // reviews
    validateReview, fetchReviews, submitReview, deleteReview,
    // beacon
    track, countSiteVisit, captureFrom, captureSrc, visitorTz, visitorLang, isAutomatedOrExcluded,
    getVid, isReturningToday, isInternalVisitor,
    getBeaconState: () => ({ excluded: isAutomatedOrExcluded(), sid: getSid(), vid: getVid(), internal: isInternalVisitor(), sent: sentCount(), done: doneList(), visitDays: visitDays(), visitCountedToday: safeGet(VISIT_KEY) === kstDay() }),
    _sha256Hex: sha256Hex,
  };
})();
