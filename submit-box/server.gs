/**
 * 자료 제출함 — 구글 Apps Script 서버 v1.6 (2026.12.25)
 * 제작: 과학교사 구인회
 *
 * 이 코드는 선생님의 구글 드라이브에 「학생 제출함」 폴더와 「학생 제출함 기록」 시트를 만들고,
 * 학생이 보낸 파일을 과제 → 학년·반 폴더에 "3-2-05_홍길동01.jpg" 같은 이름으로 저장합니다.
 * 고칠 곳은 없습니다. 통째로 붙여 넣고 [배포 → 새 배포 → 웹 앱]으로 배포하세요.
 */

var SERVER_VER = 1.6;   // 앱 화면이 이 숫자로 서버가 새 버전인지 확인함
var ROOT_NAME = '학생 제출함';
var SHEET_NAME = '학생 제출함 기록';
var HEAD = ['제출 시각', '과제 ID', '과제명', '학년', '반', '번호', '이름', '저장 파일명', '원래 파일명',
  '크기(KB)', '출처', '설명', '파일 ID', '상태', '순번', '삭제 키'];
var COL = { time: 0, aid: 1, title: 2, g: 3, c: 4, n: 5, name: 6, fname: 7, orig: 8, kb: 9, src: 10, note: 11,
  fid: 12, state: 13, seq: 14, token: 15 };
var TYPES = {
  img: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'heic', 'heif'],
  pdf: ['pdf'],
  hwp: ['hwp', 'hwpx'],
  xls: ['xls', 'xlsx'],
  vid: ['mp4', 'mov', 'm4v', 'webm', '3gp']
};
var VID_MIME = { mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/x-m4v', webm: 'video/webm', '3gp': 'video/3gpp' };
var MIME_EXT = {
  'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp',
  'image/bmp': 'bmp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf'
};
var EXT_MIME = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
  heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf', hwp: 'application/x-hwp',
  hwpx: 'application/haansofthwpx', xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
};

/* ---------- 들어오는 곳 ---------- */
function doGet() {
  return ContentService.createTextOutput('자료 제출함 서버가 작동하고 있습니다. 이 주소를 제출함 앱의 [설정]에 붙여 넣으세요.');
}

function doPost(e) {
  var out;
  try {
    var q = JSON.parse(e.postData.contents);
    out = route_(q);
  } catch (err) {
    out = { ok: false, error: (err && err.userMsg) ? err.userMsg : '서버에서 문제가 생겼어요: ' + (err && err.message ? err.message : err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function route_(q) {
  switch (q.action) {
    case 'ping': return { ok: true, ready: !!prop_().getProperty('pw'), ver: SERVER_VER };
    case 'info': return info_();
    case 'mat': return mat_(q.aid, q.id, false);
    case 'matThumb': return mat_(q.aid, q.id, true);
    case 'lookup': return lookup_(q);
    case 'upload': return upload_(q);
    case 'vidStart': return vidStart_(q);
    case 'vidPart': return vidPart_(q);
    case 'remove': return remove_(q);
    case 'setup': return setup_(q);
  }
  checkPw_(q.pw);
  switch (q.action) {
    case 'login': return { ok: true };
    case 'admin': return admin_();
    case 'saveAsg': return saveAsg_(q.asg);
    case 'tplSave': return tplSave_(q);
    case 'tplDel': return tplDel_(q.id);
    case 'translate': return translate_(q.lines);
    case 'deleteAsg': return deleteAsg_(q.id);
    case 'saveRoster': return saveRoster_(q.text, q.mode);
    case 'removeStudent': return removeStudent_(q.key, q.n);
    case 'clearRoster': return clearRoster_(q.key);
    case 'roster': return { ok: true, list: getJ_('r_' + q.key, []) };
    case 'overview': return overview_(q.aid);
    case 'matList': return { ok: true, list: getJ_('m_' + q.aid, []) };
    case 'matAdd': return matAdd_(q);
    case 'matShow': return matShow_(q);
    case 'matRemove': return matRemove_(q);
    case 'removeFile': return removeFile_(q.id);
    case 'status': return status_(q.aid, q.g, q.c);
    case 'thumb': return thumb_(q.id);
    case 'file': return file_(q.id);
    case 'vidTest': return vidTest_();
    case 'changePw': return changePw_(q.newPw);
  }
  fail_('알 수 없는 요청이에요.');
}

/* ---------- 도우미 ---------- */
function fail_(msg) { var e = new Error(msg); e.userMsg = msg; throw e; }
function prop_() { return PropertiesService.getScriptProperties(); }
function getJ_(k, d) { var v = prop_().getProperty(k); return v ? JSON.parse(v) : d; }
function setJ_(k, v) { prop_().setProperty(k, JSON.stringify(v)); }
function hash_(s) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'submit-box:' + s, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(b);
}
function int_(v, lo, hi, label) {
  var n = parseInt(v, 10);
  if (isNaN(n) || n < lo || n > hi) fail_(label + '을(를) 다시 골라 주세요.');
  return n;
}
function pad_(n) { return (n < 10 ? '0' : '') + n; }
function cleanName_(s) { return String(s || '').replace(/[\\\/:*?"<>|\s]+/g, '').slice(0, 20); }
function extOf_(name) { var m = /\.([a-z0-9]+)$/i.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; }
function isOpen_(a) { return !!a.open && (!a.deadline || Date.now() < a.deadline); }
function now_() { return Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss'); }

function checkPw_(pw) {
  var stored = prop_().getProperty('pw');
  if (!stored) fail_('먼저 교사 비밀번호를 정해 주세요.');
  var cache = CacheService.getScriptCache();
  var tries = parseInt(cache.get('pwfail') || '0', 10);
  if (tries >= 10) fail_('비밀번호를 여러 번 틀려서 10분 동안 잠겼어요.');
  if (hash_(String(pw || '')) !== stored) {
    cache.put('pwfail', String(tries + 1), 600);
    fail_('비밀번호가 맞지 않아요.');
  }
}

/* ---------- 드라이브와 시트 ---------- */
function cfg_() {
  var c = getJ_('cfg', null);
  if (c) {
    try { DriveApp.getFolderById(c.rootId); SpreadsheetApp.openById(c.sheetId); return c; } catch (e) { /* 지워졌으면 새로 만듦 */ }
  }
  var folder = DriveApp.createFolder(ROOT_NAME);
  var ss = SpreadsheetApp.create(SHEET_NAME);
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  var sh = ss.getSheets()[0];
  sh.setName('제출 기록');
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
  sh.setFrozenRows(1);
  c = { rootId: folder.getId(), sheetId: ss.getId() };
  setJ_('cfg', c);
  return c;
}
function sheet_() { return SpreadsheetApp.openById(cfg_().sheetId).getSheets()[0]; }
function rows_() {
  var v = sheet_().getDataRange().getValues();
  var out = [];
  for (var i = 1; i < v.length; i++) { v[i].row = i + 1; out.push(v[i]); }
  return out;
}

function asgFolder_(a) {
  if (a.folderId) { try { return DriveApp.getFolderById(a.folderId); } catch (e) { } }
  var f = DriveApp.getFolderById(cfg_().rootId).createFolder(a.title);
  a.folderId = f.getId();
  setJ_('a_' + a.id, a);
  return f;
}
function classFolder_(a, g, c, make) {
  var key = 'f_' + a.id + '_' + g + '_' + c;
  var id = prop_().getProperty(key);
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  var parent = asgFolder_(a);
  var name = g + '학년 ' + c + '반';
  var it = parent.getFoldersByName(name);
  var f = it.hasNext() ? it.next() : (make ? parent.createFolder(name) : null);
  if (f) prop_().setProperty(key, f.getId());
  return f;
}

/* ---------- 과제 ---------- */
function asgList_() {
  var ids = getJ_('alist', []);
  var out = [];
  ids.forEach(function (id) { var a = getJ_('a_' + id, null); if (a) out.push(a); });
  return out;
}
function getAsg_(id) { return id ? getJ_('a_' + id, null) : null; }
function pub_(a) {
  return { id: a.id, title: a.title, desc: a.desc || '', open: isOpen_(a), closedByTime: !!(a.open && a.deadline && Date.now() >= a.deadline),
    deadline: a.deadline || null, maxFiles: a.maxFiles, maxMB: a.maxMB, maxVid: a.maxVid || 100, srcOn: !!a.srcOn, srcReq: !!a.srcReq, noteOn: !!a.noteOn,
    needCode: !!a.code, types: a.types, grades: a.grades || [], ai: a.ai || null };
}

function info_() {
  var list = asgList_().filter(function (a) { return a.open; }).map(function (a) {
    var p = pub_(a);
    p.mats = getJ_('m_' + a.id, []).filter(function (m) { return m.show; });
    return p;
  });
  return { ok: true, ready: !!prop_().getProperty('pw'), assignments: list, rosters: getJ_('rkeys', []) };
}

function lookup_(q) {
  var g = int_(q.g, 1, 6, '학년'), c = int_(q.c, 1, 30, '반'), n = int_(q.n, 1, 60, '번호');
  var roster = getJ_('r_' + g + '-' + c, null);
  var name = null;
  if (roster) { roster.forEach(function (s) { if (s.n === n) name = s.name; }); }
  var count = 0;
  if (q.aid) count = activeRows_(q.aid, g, c, n).length;
  return { ok: true, hasRoster: !!roster, name: name, count: count };
}

function activeRows_(aid, g, c, n) {
  return rows_().filter(function (r) {
    return String(r[COL.aid]) === String(aid) && Number(r[COL.g]) === g && Number(r[COL.c]) === c &&
      (n == null || Number(r[COL.n]) === n) && r[COL.state] === '제출';
  });
}

/* ---------- 제출 ---------- */
// 과제·학년·반·번호·이름·출처를 확인(파일을 받기 전에)
function who_(q) {
  var a = getAsg_(q.aid);
  if (!a || !a.open) fail_('지금은 받지 않는 과제예요.');
  if (a.deadline && Date.now() >= a.deadline) fail_('제출 마감 시간이 지났어요.');
  if (a.code && String(q.code || '').trim() !== a.code) fail_('제출 코드가 맞지 않아요. 선생님께 물어보세요.');
  var g = int_(q.g, 1, 6, '학년'), c = int_(q.c, 1, 30, '반'), n = int_(q.n, 1, 60, '번호');
  if (a.grades && a.grades.length && a.grades.indexOf(g) < 0) fail_(g + '학년은 이 과제를 내는 학년이 아니에요.');

  var name = cleanName_(q.name);
  var roster = getJ_('r_' + g + '-' + c, null);
  if (roster) {
    var hit = null;
    roster.forEach(function (s) { if (s.n === n) hit = s; });
    // 명단에 있는 번호는 늘 명단 이름으로 저장(학생이 바꿀 수 없음). 명단에 없는 번호는 학생이 적은 이름으로 받음
    if (hit) name = cleanName_(hit.name);
    else if (!name) fail_(g + '학년 ' + c + '반 명단에 ' + n + '번이 없어요. 번호가 맞으면 이름을 적어 주세요.');
  }
  if (!name) fail_('이름을 적어 주세요.');

  var src = a.srcOn ? String(q.src || '').trim().slice(0, 500) : '';
  if (a.srcOn && a.srcReq && !src) fail_('출처(사진을 찾은 곳)를 적어 주세요.');
  var note = a.noteOn ? String(q.note || '').trim().slice(0, 300) : '';
  // 학생이 쓴 AI 프롬프트는 기록 시트의 열을 늘리지 않고 「설명」 칸 뒤에 이어 적음
  var pr = a.ai ? String(q.prompt || '').trim().slice(0, 4500) : '';
  if (pr) note += (note ? '\n\n' : '') + PMARK + '\n' + pr;
  return { a: a, g: g, c: c, n: n, name: name, src: src, note: note };
}

function upload_(q) {
  var w = who_(q), a = w.a, src = w.src;

  // 파일 내용 받기
  var blob, orig, ext;
  if (q.url) {
    var url = String(q.url).trim();
    if (!/^https?:\/\//i.test(url)) fail_('사진 주소는 http로 시작해야 해요.');
    var res;
    try {
      res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0' } });
    } catch (e) { fail_('그 주소에서 사진을 가져오지 못했어요. 사진을 저장한 뒤 파일로 올려 주세요.'); }
    if (res.getResponseCode() >= 400) fail_('그 주소에서 사진을 가져오지 못했어요. 사진을 저장한 뒤 파일로 올려 주세요.');
    blob = res.getBlob();
    var ct = String(blob.getContentType() || '').split(';')[0].toLowerCase();
    ext = MIME_EXT[ct] || extOf_(url.split('?')[0]);
    if (!MIME_EXT[ct] && !(EXT_MIME[ext] && /^image\//.test(EXT_MIME[ext]))) fail_('그 주소는 사진이 아니에요. 사진을 저장한 뒤 파일로 올려 주세요.');
    orig = url.slice(0, 200);
    if (!src && a.srcOn) src = url.slice(0, 500);
  } else {
    if (!q.data) fail_('파일이 비어 있어요.');
    orig = String(q.fileName || 'file').slice(0, 200);
    ext = extOf_(orig);
    var bytes = Utilities.base64Decode(q.data);
    blob = Utilities.newBlob(bytes, q.mime || EXT_MIME[ext] || 'application/octet-stream', orig);
  }
  if (ext === 'jpeg') ext = 'jpg';
  var allowed = [];
  Object.keys(TYPES).forEach(function (k) { if (k !== 'vid' && a.types && a.types[k]) allowed = allowed.concat(TYPES[k]); });
  if (a.ai && a.ai.res) allowed.push('txt');   // 「AI가 만든 글」(1), 학생이 쓴 「배운 점」(2)·「고친 글」(3)
  if (allowed.indexOf(ext) < 0) fail_('이 과제에는 .' + (ext || '?') + ' 파일을 낼 수 없어요.');
  var size = blob.getBytes().length;
  if (size === 0) fail_('파일이 비어 있어요.');
  if (size > a.maxMB * 1024 * 1024) fail_('파일이 너무 커요. 한 파일은 ' + a.maxMB + 'MB까지 낼 수 있어요.');

  w.src = src;
  return save_(w, ext, orig, size, function (fname) {
    blob.setName(fname);
    return classFolder_(a, w.g, w.c, true).createFile(blob);
  });
}

// 번호를 붙여 저장하고 기록 시트에 한 줄 적기. put(저장 이름)이 드라이브 파일을 돌려줌
function save_(w, ext, orig, size, put) {
  var a = w.a, g = w.g, c = w.c, n = w.n;
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var mine = activeRows_(a.id, g, c, n);
    if (mine.length >= a.maxFiles) fail_('이미 ' + a.maxFiles + '개를 다 냈어요. 더 낼 수 없어요.');
    var seq = 0;
    rows_().forEach(function (r) {   // 지운 파일 번호는 다시 쓰지 않음(헷갈리지 않게)
      if (String(r[COL.aid]) === String(a.id) && Number(r[COL.g]) === g && Number(r[COL.c]) === c && Number(r[COL.n]) === n)
        seq = Math.max(seq, Number(r[COL.seq]) || 0);
    });
    seq += 1;
    var fname = g + '-' + c + '-' + pad_(n) + '_' + w.name + pad_(seq) + '.' + ext;
    var file = put(fname);
    var desc = [];
    if (w.src) desc.push('출처: ' + w.src);
    if (w.note) desc.push('설명: ' + w.note);
    if (desc.length) file.setDescription(desc.join('\n'));
    var token = Utilities.getUuid();
    sheet_().appendRow([now_(), a.id, a.title, g, c, n, w.name, fname, orig, Math.round(size / 102.4) / 10, w.src, w.note,
      file.getId(), '제출', seq, token]);
    var out = { ok: true, fileName: fname, token: token, count: mine.length + 1, max: a.maxFiles, name: w.name };
    if (w.key) cPut_('vr_' + w.key, out);
    return out;
  } finally {
    lock.releaseLock();
  }
}

/* ---------- 동영상(조각내어 받기) ----------
 * Apps Script는 한 번에 50MB까지만 받으므로, 학생 화면이 8MB씩 차례로 보내고
 * 서버는 받은 조각을 드라이브의 「이어 올리기」(resumable upload)로 바로 넘깁니다.
 * 마지막 조각이 도착해야 드라이브에 파일이 생기므로, 도중에 그만두면 아무것도 남지 않습니다.
 * Apps Script의 「서비스 ＋」에 Google Drive API가 있어야 합니다. */
var PART = 8 * 1024 * 1024;   // 드라이브 규칙: 마지막 조각 말고는 256KB의 배수
var VID_MAX = 100;            // MB
function cPut_(k, v) { CacheService.getScriptCache().put(k, JSON.stringify(v), 21600); }
function cGet_(k) { var s = CacheService.getScriptCache().get(k); return s ? JSON.parse(s) : null; }

function vidOpen_(name, folderId, mime, size) {
  var res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id', {
    method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(size) },
    payload: JSON.stringify({ name: name, parents: [folderId], mimeType: mime })
  });
  var h = res.getHeaders(), url = h.Location || h.location;
  if (res.getResponseCode() !== 200 || !url) vidErr_(res);
  return url;
}
function vidErr_(res) {
  var code = res.getResponseCode(), s = String(res.getContentText() || '');
  if (/accessNotConfigured|SERVICE_DISABLED|has not been used|is disabled/i.test(s))
    fail_('동영상 받기 설정이 아직 안 됐어요. (선생님께: Apps Script 왼쪽 「서비스 ＋」에서 Google Drive API를 추가하고 새 버전으로 다시 배포해 주세요)');
  if (/insufficient.*(scope|permission)|ACCESS_TOKEN_SCOPE/i.test(s))
    fail_('동영상을 저장할 권한이 없어요. (선생님께: Apps Script에서 함수를 한 번 ▶ 실행해 권한을 승인해 주세요)');
  if (/storageQuotaExceeded|quota.*storage|storage quota/i.test(s)) fail_('선생님 드라이브 공간이 가득 찼어요. 선생님께 알려 주세요.');
  fail_('드라이브가 동영상을 받지 못했어요(' + code + '). 잠시 뒤 다시 보내 보세요.');
}

function vidStart_(q) {
  var w = who_(q), a = w.a;
  var orig = String(q.fileName || 'video').slice(0, 200), ext = extOf_(orig);
  if (!a.types || !a.types.vid) fail_('이 과제는 동영상을 받지 않아요.');
  if (!VID_MIME[ext]) fail_('이 과제에는 .' + (ext || '?') + ' 파일을 낼 수 없어요.');
  var size = Math.floor(Number(q.size)), max = a.maxVid || VID_MAX;
  if (!(size > 0)) fail_('파일이 비어 있어요.');
  if (size > max * 1024 * 1024) fail_('동영상이 너무 커요. 한 개는 ' + max + 'MB까지 낼 수 있어요.');
  if (activeRows_(a.id, w.g, w.c, w.n).length >= a.maxFiles) fail_('이미 ' + a.maxFiles + '개를 다 냈어요. 더 낼 수 없어요.');
  var folder = matLock_(function () { return classFolder_(a, w.g, w.c, true); });
  var url = vidOpen_(w.g + '-' + w.c + '-' + pad_(w.n) + '_' + w.name + '.' + ext, folder.getId(), VID_MIME[ext], size);
  var key = Utilities.getUuid();
  cPut_('v_' + key, { url: url, off: 0, size: size, ext: ext, orig: orig, aid: a.id, g: w.g, c: w.c, n: w.n, name: w.name, src: w.src, note: w.note });
  return { ok: true, key: key, next: 0, part: PART };
}

// 조각 하나 받기. 응답이 끊겨 같은 조각이 또 와도 괜찮음: 늘 「다음에 보낼 자리」(next)를 알려 줌
function vidPart_(q) {
  var key = String(q.key || ''), done = cGet_('vr_' + key), s = cGet_('v_' + key);
  if (done) return done;
  if (!s) fail_('보내던 기록이 사라졌어요. 처음부터 다시 보내 주세요.');
  if (s.fid) return vidDone_(key, s);
  var off = Number(q.off);
  if (off !== s.off) return { ok: true, next: s.off };
  var bytes = Utilities.base64Decode(String(q.data || '')), len = bytes.length, last = off + len === s.size;
  if (!len || off + len > s.size || (!last && len !== PART)) fail_('동영상 조각이 잘못됐어요. 처음부터 다시 보내 주세요.');
  var res = vidPut_(s, 'bytes ' + off + '-' + (off + len - 1) + '/' + s.size, bytes);
  var code = res.getResponseCode();
  // 앞서 보낸 같은 조각이 이미 들어간 경우 등: 드라이브에 어디까지 받았는지 물어봄
  if (code !== 200 && code !== 201 && code !== 308) { var ask = vidPut_(s, 'bytes */' + s.size, null); if (ask.getResponseCode() < 400) { res = ask; code = res.getResponseCode(); } }
  if (code === 404 || code === 410) fail_('보내던 기록이 사라졌어요. 처음부터 다시 보내 주세요.');
  if (code === 200 || code === 201) {
    s.fid = JSON.parse(res.getContentText()).id;
    s.off = s.size;
    cPut_('v_' + key, s);
    return vidDone_(key, s);
  }
  if (code !== 308) vidErr_(res);
  var h = res.getHeaders(), m = /-(\d+)/.exec(String(h.Range || h.range || ''));
  s.off = m ? Number(m[1]) + 1 : 0;
  cPut_('v_' + key, s);
  return { ok: true, next: s.off };
}
function vidPut_(s, range, bytes) {
  var o = { method: 'put', muteHttpExceptions: true, followRedirects: false, headers: { 'Content-Range': range } };
  if (bytes) { o.contentType = VID_MIME[s.ext]; o.payload = bytes; }
  return UrlFetchApp.fetch(s.url, o);
}
// 드라이브에 다 들어온 동영상에 번호 이름을 붙이고 기록
function vidDone_(key, s) {
  var a = getAsg_(s.aid);
  if (!a) fail_('지금은 받지 않는 과제예요.');
  s.a = a; s.key = key;
  var again = null;
  try {
    return save_(s, s.ext, s.orig, s.size, function (fname) {
      again = cGet_('vr_' + key);   // 같은 요청이 겹쳐 먼저 끝났으면 두 번 적지 않음
      if (again) throw new Error('again');
      var f = DriveApp.getFileById(s.fid);
      f.setName(fname);
      return f;
    });
  } catch (e) {
    again = again || cGet_('vr_' + key);
    if (again) return again;
    if (e.userMsg) { try { DriveApp.getFileById(s.fid).setTrashed(true); } catch (x) { } }
    throw e;
  }
}
// 교사: 동영상 받기 설정이 됐는지 확인(열기만 하고 보내지 않으므로 파일은 생기지 않음)
function vidTest_() {
  vidOpen_('동영상 점검.mp4', cfg_().rootId, 'video/mp4', 1);
  return { ok: true };
}

function remove_(q) {
  var token = String(q.token || '');
  if (!token) fail_('지울 파일을 찾지 못했어요.');
  var sh = sheet_();
  var hit = null;
  rows_().forEach(function (r) { if (r[COL.token] === token) hit = r; });
  if (!hit || hit[COL.state] !== '제출') fail_('이미 지웠거나 찾을 수 없는 파일이에요.');
  var a = getAsg_(hit[COL.aid]);
  if (!a || !isOpen_(a)) fail_('마감된 과제의 파일은 지울 수 없어요. 선생님께 말씀드리세요.');
  try { DriveApp.getFileById(hit[COL.fid]).setTrashed(true); } catch (e) { }
  sh.getRange(hit.row, COL.state + 1).setValue('삭제');
  return { ok: true };
}

// 교사가 제출 현황에서 지우기(비밀번호 확인 뒤에만 불림, 마감된 과제도 됨). 제출 기록에 있는 파일만 휴지통으로
function removeFile_(id) {
  id = String(id || '');
  var hit = null;
  rows_().forEach(function (r) { if (id && r[COL.fid] === id) hit = r; });
  if (!hit) fail_('제출 기록에서 그 파일을 찾지 못했어요.');
  if (hit[COL.state] !== '제출') return { ok: true };
  var f = null;
  try { f = DriveApp.getFileById(id); } catch (e) { /* 드라이브에서 이미 지운 파일이면 기록만 고침 */ }
  if (f) f.setTrashed(true);
  sheet_().getRange(hit.row, COL.state + 1).setValue('삭제');
  return { ok: true };
}

/* ---------- 교사: 처음 설정·비밀번호 ---------- */
function setup_(q) {
  if (prop_().getProperty('pw')) fail_('이미 비밀번호가 정해져 있어요. 로그인해 주세요.');
  var pw = String(q.pw || '');
  if (pw.length < 4) fail_('비밀번호는 4자 이상으로 정해 주세요.');
  prop_().setProperty('pw', hash_(pw));
  cfg_();
  return { ok: true };
}
function changePw_(newPw) {
  newPw = String(newPw || '');
  if (newPw.length < 4) fail_('비밀번호는 4자 이상으로 정해 주세요.');
  prop_().setProperty('pw', hash_(newPw));
  return { ok: true };
}

function admin_() {
  var c = cfg_();
  var counts = {};
  rows_().forEach(function (r) {
    if (r[COL.state] !== '제출') return;
    var k = String(r[COL.aid]);
    counts[k] = counts[k] || { files: 0, students: {} };
    counts[k].files++;
    counts[k].students[r[COL.g] + '-' + r[COL.c] + '-' + r[COL.n]] = 1;
  });
  var list = asgList_().map(function (a) {
    var p = pub_(a);
    p.enabled = !!a.open;
    p.matCount = getJ_('m_' + a.id, []).length;
    p.code = a.code || '';
    var k = counts[a.id];
    p.files = k ? k.files : 0;
    p.students = k ? Object.keys(k.students).length : 0;
    p.folderUrl = a.folderId ? 'https://drive.google.com/drive/folders/' + a.folderId : '';
    return p;
  });
  var rk = getJ_('rkeys', []);
  var rosters = rk.map(function (k) { return { key: k, count: getJ_('r_' + k, []).length }; });
  return { ok: true, ver: SERVER_VER, assignments: list, rosters: rosters, tpls: tpls_(),
    rootUrl: 'https://drive.google.com/drive/folders/' + c.rootId,
    sheetUrl: 'https://docs.google.com/spreadsheets/d/' + c.sheetId + '/edit' };
}

function saveAsg_(x) {
  if (!x) fail_('과제 내용이 없어요.');
  var title = String(x.title || '').replace(/[\\\/:*?"<>|]/g, ' ').trim().slice(0, 40);
  if (!title) fail_('과제 이름을 적어 주세요.');
  var a = x.id ? getAsg_(x.id) : null;
  var isNew = !a;
  if (isNew) a = { id: 'a' + Date.now().toString(36), created: now_() };
  var oldTitle = a.title;
  a.title = title;
  a.desc = String(x.desc || '').slice(0, 300);
  a.open = !!x.open;
  a.deadline = x.deadline ? Number(x.deadline) : null;
  a.maxFiles = Math.max(1, Math.min(50, parseInt(x.maxFiles, 10) || 10));
  a.maxMB = Math.max(1, Math.min(20, parseInt(x.maxMB, 10) || 10));
  a.maxVid = Math.max(1, Math.min(VID_MAX, parseInt(x.maxVid, 10) || VID_MAX));
  a.srcOn = !!x.srcOn;
  a.srcReq = !!x.srcOn && !!x.srcReq;
  a.noteOn = !!x.noteOn;
  a.code = String(x.code || '').trim().slice(0, 20);
  if (x.ai !== undefined) a.ai = ai_(x.ai);   // 예전 화면이 보낸 요청이면 그대로 둠
  var t = x.types || {};
  a.types = { img: !!t.img, pdf: !!t.pdf, hwp: !!t.hwp, xls: !!t.xls, vid: !!t.vid };
  if (!a.types.img && !a.types.pdf && !a.types.hwp && !a.types.xls && !a.types.vid && !(a.ai && a.ai.res)) fail_('받을 파일 종류를 하나 이상 골라 주세요.');
  a.grades = (x.grades || []).map(Number).filter(function (g) { return g >= 1 && g <= 6; });
  size_(a);
  setJ_('a_' + a.id, a);
  var f = asgFolder_(a);
  if (!isNew && oldTitle !== title) { try { f.setName(title); } catch (e) { } }
  if (isNew) { var ids = getJ_('alist', []); ids.unshift(a.id); setJ_('alist', ids); }
  return { ok: true, id: a.id };
}

// AI 프롬프트 만들기: 선생님이 정한 틀. 문장은 학생 화면이 만듦(서버는 AI를 부르지 않음)
var PMARK = '[AI 프롬프트]';
function ai_(p) {
  if (!p) return null;
  var s = function (v, n) { return String(v || '').trim().slice(0, n); };
  var fields = (p.fields || []).slice(0, 8).map(function (f) {
    return { t: f.t === 'l' || f.t === 'c' ? f.t : 's', n: s(f.n, 20), h: s(f.h, 40), r: !!f.r, m: Math.max(5, Math.min(2000, parseInt(f.m, 10) || 100)),
      o: (f.o || []).slice(0, 10).map(function (o) { return s(o, 30); }) };
  }).filter(function (f) { return f.n; });
  if (!s(p.task, 200) || !fields.length) fail_('AI에게 시킬 일과 학생이 채울 칸을 적어 주세요.');
  return { task: s(p.task, 200), topic: s(p.topic, 100), info: s(p.info, 200), fields: fields, rules: s(p.rules, 400), en: !!p.en, rulesEn: p.en ? s(p.rulesEn, 1200) : '',
    checks: (p.checks || []).slice(0, 5).map(function (c) { return s(c, 60); }), res: [2, 3].indexOf(Number(p.res)) >= 0 ? Number(p.res) : p.res ? 1 : 0, fix: !!p.fix, fixT: s(p.fixT, 30) };
}
// 속성 하나에는 9KB까지만 들어감
function size_(o) { if (Utilities.newBlob(JSON.stringify(o)).getBytes().length > 8800) fail_('적은 내용이 너무 길어요. 조금 줄여 주세요.'); }
// 내 틀: tlist에 id, tp_id에 {id,name,ai}
function tpls_() { return getJ_('tlist', []).map(function (id) { return getJ_('tp_' + id, null); }).filter(Boolean); }
function tplSave_(q) {
  var name = String(q.name || '').trim().slice(0, 20);
  if (!name) fail_('틀 이름을 적어 주세요.');
  var list = getJ_('tlist', []), hit = tpls_().filter(function (t) { return t.name === name; })[0];
  if (!hit && list.length >= 20) fail_('내 틀은 20개까지 저장할 수 있어요.');
  var t = { id: hit ? hit.id : Date.now().toString(36), name: name, ai: ai_(q.ai) };
  size_(t);
  setJ_('tp_' + t.id, t);
  if (!hit) { list.push(t.id); setJ_('tlist', list); }
  return { ok: true, id: t.id, tpls: tpls_() };
}
function tplDel_(id) {
  setJ_('tlist', getJ_('tlist', []).filter(function (x) { return x !== id; }));
  prop_().deleteProperty('tp_' + id);
  return { ok: true, tpls: tpls_() };
}

// 「AI가 지킬 것」을 저장할 때 영어로(학생이 프롬프트를 읽고 고치기 어렵게, 결과는 ai.rulesEn). 한 번에 12줄까지
function translate_(lines) {
  return { ok: true, lines: (lines || []).slice(0, 12).map(function (x) {
    x = String(x || '').trim().slice(0, 200);
    return x ? LanguageApp.translate(x, 'ko', 'en') : '';
  }) };
}

function deleteAsg_(id) {
  var ids = getJ_('alist', []).filter(function (x) { return x !== id; });
  setJ_('alist', ids);
  var a = getAsg_(id);
  if (a) { a.open = false; setJ_('a_' + id, a); }
  return { ok: true };
}

/* ---------- 학생 명단 ---------- */
// mode 'add': 저장된 명단에 더하기(같은 번호는 새 이름으로) / 그 밖: 그 반 명단을 통째로 바꾸기
function saveRoster_(text, mode) {
  var groups = {}, skipped = 0, added = 0, changed = 0;
  String(text || '').split(/\r?\n/).forEach(function (line) {
    line = line.trim();
    if (!line) return;
    var p = line.split(/[\t,]+|\s+/).filter(function (s) { return s !== ''; });
    if (p.length < 4) { skipped++; return; }
    var g = parseInt(String(p[0]).replace(/학년/, ''), 10), c = parseInt(String(p[1]).replace(/반/, ''), 10),
      n = parseInt(String(p[2]).replace(/번/, ''), 10);
    var name = cleanName_(p.slice(3).join(''));
    if (isNaN(g) || isNaN(c) || isNaN(n) || g < 1 || g > 6 || c < 1 || c > 30 || n < 1 || n > 60 || !name) { skipped++; return; }
    var k = g + '-' + c;
    groups[k] = groups[k] || {};
    groups[k][n] = name;
  });
  var keys = Object.keys(groups);
  if (!keys.length) fail_('명단을 읽지 못했어요. 학년·반·번호·이름 네 칸을 붙여 넣어 주세요.');
  var rk = getJ_('rkeys', []);
  keys.forEach(function (k) {
    var merged = {};
    if (mode === 'add') getJ_('r_' + k, []).forEach(function (s) { merged[s.n] = s.name; });
    Object.keys(groups[k]).forEach(function (n) {
      if (merged[n] === undefined) added++;
      else if (merged[n] !== groups[k][n]) changed++;
      merged[n] = groups[k][n];
    });
    var list = Object.keys(merged).map(function (n) { return { n: Number(n), name: merged[n] }; })
      .sort(function (x, y) { return x.n - y.n; });
    setJ_('r_' + k, list);
    if (rk.indexOf(k) < 0) rk.push(k);
  });
  rk.sort(function (x, y) { var a = x.split('-').map(Number), b = y.split('-').map(Number); return a[0] - b[0] || a[1] - b[1]; });
  setJ_('rkeys', rk);
  return { ok: true, classes: keys.length, keys: keys, skipped: skipped, added: added, changed: changed, mode: mode === 'add' ? 'add' : 'replace' };
}
function removeStudent_(key, n) {
  n = Number(n);
  var list = getJ_('r_' + key, []).filter(function (s) { return s.n !== n; });
  if (!list.length) return clearRoster_(key);
  setJ_('r_' + key, list);
  return { ok: true, count: list.length };
}
function clearRoster_(key) {
  prop_().deleteProperty('r_' + key);
  setJ_('rkeys', getJ_('rkeys', []).filter(function (k) { return k !== key; }));
  return { ok: true };
}

/* ---------- 제출 현황 ---------- */
function overview_(aid) {
  var a = getAsg_(aid);
  if (!a) fail_('과제를 찾지 못했어요.');
  var map = {};
  rows_().forEach(function (r) {
    if (String(r[COL.aid]) !== String(aid) || r[COL.state] !== '제출') return;
    var k = r[COL.g] + '-' + r[COL.c];
    map[k] = map[k] || { files: 0, st: {} };
    map[k].files++;
    map[k].st[r[COL.n]] = 1;
  });
  getJ_('rkeys', []).forEach(function (k) {
    var g = Number(k.split('-')[0]);
    if (a.grades && a.grades.length && a.grades.indexOf(g) < 0) return;
    map[k] = map[k] || { files: 0, st: {} };
  });
  var out = Object.keys(map).map(function (k) {
    return { key: k, files: map[k].files, students: Object.keys(map[k].st).length, roster: getJ_('r_' + k, []).length };
  }).sort(function (x, y) { var p = x.key.split('-').map(Number), q = y.key.split('-').map(Number); return p[0] - q[0] || p[1] - q[1]; });
  return { ok: true, classes: out, folderUrl: a.folderId ? 'https://drive.google.com/drive/folders/' + a.folderId : '' };
}

function status_(aid, g, c) {
  var a = getAsg_(aid);
  if (!a) fail_('과제를 찾지 못했어요.');
  g = Number(g); c = Number(c);
  var roster = getJ_('r_' + g + '-' + c, []);
  var st = {};
  roster.forEach(function (s) { st[s.n] = { n: s.n, name: s.name, files: [], inRoster: true }; });
  activeRows_(aid, g, c, null).forEach(function (r) {
    var n = Number(r[COL.n]);
    if (!st[n]) st[n] = { n: n, name: r[COL.name], files: [], inRoster: false };
    var ext = extOf_(r[COL.fname]), note = String(r[COL.note] || ''), k = note.indexOf(PMARK);
    st[n].files.push({ id: r[COL.fid], name: r[COL.fname], src: r[COL.src], note: k < 0 ? note : note.slice(0, k).trim(), prompt: k < 0 ? '' : note.slice(k + PMARK.length).trim(), time: String(r[COL.time]),
      kb: r[COL.kb], img: TYPES.img.indexOf(ext) >= 0, vid: TYPES.vid.indexOf(ext) >= 0, ext: ext });
  });
  var list = Object.keys(st).map(function (k) { return st[k]; }).sort(function (x, y) { return x.n - y.n; });
  var f = classFolder_(a, g, c, false);
  return { ok: true, students: list, folderUrl: f ? 'https://drive.google.com/drive/folders/' + f.getId() : '' };
}

/* ---------- 선생님 자료 ----------
 * 과제 폴더 안 「선생님 자료」 폴더에 저장. 목록은 속성 m_과제ID에 [{id,name,ext,kb,img,show}].
 * show가 true인 것만, 받는 중인 과제에서만 학생이 볼 수 있음(파일 자체는 드라이브에서 비공개 그대로) */
var MAT_MAX = 30;
function matLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function matAdd_(q) {
  var a = getAsg_(q.aid);
  if (!a) fail_('과제를 찾지 못했어요.');
  if (!q.data) fail_('파일이 비어 있어요.');
  var ext = extOf_(q.fileName);
  if (ext === 'jpeg') ext = 'jpg';
  if (!EXT_MIME[ext]) fail_('.' + (ext || '?') + ' 파일은 올릴 수 없어요.');
  var bytes = Utilities.base64Decode(q.data);
  if (bytes.length > 20 * 1024 * 1024) fail_('파일이 너무 커요. 20MB까지 올릴 수 있어요.');
  var base = String(q.name || String(q.fileName).replace(/\.[^.]+$/, '')).replace(/[\\\/:*?"<>|\r\n\t]/g, ' ').trim().slice(0, 40) || '자료';
  return matLock_(function () {
    var list = getJ_('m_' + a.id, []);
    if (list.length >= MAT_MAX) fail_('선생님 자료는 과제마다 ' + MAT_MAX + '개까지 올릴 수 있어요.');
    var name = base + '.' + ext;
    for (var i = 2; list.some(function (m) { return m.name === name; }); i++) name = base + ' (' + i + ').' + ext;
    var parent = asgFolder_(a), it = parent.getFoldersByName('선생님 자료');
    var folder = it.hasNext() ? it.next() : parent.createFolder('선생님 자료');
    var file = folder.createFile(Utilities.newBlob(bytes, EXT_MIME[ext], name));
    list.push({ id: file.getId(), name: name, ext: ext, kb: Math.round(bytes.length / 1024), img: TYPES.img.indexOf(ext) >= 0, show: !!q.show });
    setJ_('m_' + a.id, list);
    return { ok: true, list: list };
  });
}
function matShow_(q) {
  return matLock_(function () {
    var list = getJ_('m_' + q.aid, []);
    list.forEach(function (m) { if (m.id === q.id) m.show = !!q.show; });
    setJ_('m_' + q.aid, list);
    return { ok: true, list: list };
  });
}
function matRemove_(q) {
  return matLock_(function () {
    var list = getJ_('m_' + q.aid, []);
    if (list.some(function (m) { return m.id === q.id; })) {
      var f = null;
      try { f = DriveApp.getFileById(q.id); } catch (e) { }
      if (f) f.setTrashed(true);
      list = list.filter(function (m) { return m.id !== q.id; });
      setJ_('m_' + q.aid, list);
    }
    return { ok: true, list: list };
  });
}
// 학생용: 보이기로 한 자료만 내줌
function mat_(aid, id, small) {
  var a = getAsg_(aid);
  var ok = a && a.open && getJ_('m_' + aid, []).some(function (m) { return m.id === id && m.show; });
  if (!ok) fail_('지금은 볼 수 없는 자료예요. 새로 고침해 보세요.');
  if (!small) { var r = file_(id); delete r.url; return r; }
  // 한 반이 한꺼번에 열어도 드라이브를 매번 읽지 않게 6시간 기억
  var cache = CacheService.getScriptCache(), hit = cache.get('mt_' + id);
  if (hit) return JSON.parse(hit);
  var t = thumb_(id), s = JSON.stringify(t);
  if (t.data && s.length < 95000) cache.put('mt_' + id, s, 21600);
  return t;
}

function thumb_(id) {
  var f = DriveApp.getFileById(id);
  var b = null;
  try { b = f.getThumbnail(); } catch (e) { }
  if (!b && /^image\//.test(f.getMimeType()) && f.getSize() < 3 * 1024 * 1024) b = f.getBlob();
  if (!b) return { ok: true, data: null };
  return { ok: true, mime: b.getContentType() || 'image/png', data: Utilities.base64Encode(b.getBytes()) };
}

function file_(id) {
  var f = DriveApp.getFileById(id);
  if (f.getSize() > 20 * 1024 * 1024) fail_('파일이 커서 여기서는 열 수 없어요. 드라이브에서 열어 주세요.');
  var b = f.getBlob();
  return { ok: true, mime: f.getMimeType(), data: Utilities.base64Encode(b.getBytes()), url: f.getUrl() };
}
