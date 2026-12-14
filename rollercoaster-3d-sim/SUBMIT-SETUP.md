# 롤러코스터 3D 시뮬레이터 — 설계도 제출함 만들기

학생이 앱의 **📐 설계도 → 📮 선생님께 제출**을 누르면, 설계도 PDF가 선생님 구글 드라이브의
`롤러코스터 설계도 제출` 폴더에 바로 저장됩니다. 파일 이름은 `1215_1410_우주 여행 설계도 (김민준, 이서연).pdf`처럼
제출 날짜·시각, 롤러코스터 이름, 모둠원으로 만들어집니다.

## 한 번만 하는 준비 (약 5분)
1. https://script.google.com 에 학교 구글 계정으로 들어가 **새 프로젝트**를 만듭니다.
2. 처음 있던 코드를 모두 지우고 아래 코드를 붙여 넣은 뒤 저장합니다(프로젝트 이름: 롤러코스터 설계도 제출함).
3. 오른쪽 위 **배포 → 새 배포** → 톱니바퀴에서 **웹 앱**을 고릅니다.
   - 다음 사용자 인증 정보로 실행: **나**
   - 액세스 권한이 있는 사용자: **모든 사용자**
4. **배포**를 누르고, 권한 허용 창이 뜨면 본인 계정으로 허용합니다.
5. 나온 **웹 앱 URL**(`https://script.google.com/macros/s/…/exec`)을 복사해 Claude에게 알려 주면 앱에 연결합니다.

```javascript
// 롤러코스터 3D 시뮬레이터 설계도 제출함 — 제작: 과학교사 구인회
const FOLDER_NAME = '롤러코스터 설계도 제출';
const MAX_BYTES = 8 * 1024 * 1024; // 8 MB보다 큰 파일은 받지 않음
const SUBMIT_CODE = '바꿔주세요'; // 제출 암호: 수업 시간에 칠판에 적어 주세요 (대소문자·띄어쓰기 구분 없음)

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.app !== 'coaster-3d-sim' || !d.pdf) throw new Error('잘못된 요청');
    const norm = s => String(s || '').replace(/\s+/g, '').toUpperCase();
    if (norm(d.code) !== norm(SUBMIT_CODE)) return json_({ ok: false, error: 'code' });
    const bytes = Utilities.base64Decode(d.pdf);
    if (bytes.length > MAX_BYTES) throw new Error('파일이 너무 커요');
    const clean = s => String(s || '').replace(/[\\/:*?"<>|]/g, ' ').slice(0, 120).trim();
    const stamp = Utilities.formatDate(new Date(), 'Asia/Seoul', 'MMdd_HHmm');
    const file = getFolder_().createFile(
      Utilities.newBlob(bytes, 'application/pdf', stamp + '_' + (clean(d.fileName) || '설계도.pdf')));
    file.setDescription('롤러코스터 이름: ' + clean(d.name) + '\n모둠원: ' + clean(d.members) + '\n시뮬레이션 결과: ' + clean(d.result));
    return json_({ ok: true, file: file.getName() });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function doGet() { return json_({ ok: true, app: 'coaster-3d-sim 제출함' }); }

function getFolder_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
```

## 참고
- **제출 암호**는 코드 맨 위 `SUBMIT_CODE`에만 있고 GitHub에는 올리지 않습니다. 바꾼 뒤에는 아래처럼 새 버전으로 다시 배포합니다. 학생은 설계도 창의 '제출 암호' 칸에 적고 냅니다(기기에 저장되지 않음).
- 웹 앱 주소는 앱 코드의 `SUBMIT_URL`에 넣습니다. 비어 있으면 학생 화면에 "아직 선생님이 제출함을 연결하지 않았어요"가 뜨고, PDF 내려받기로 대신 낼 수 있습니다.
- 코드를 고친 뒤에는 **배포 관리 → 수정(연필) → 버전: 새 버전**으로 다시 배포해야 주소가 그대로 유지된 채 반영됩니다.
- 같은 모둠이 여러 번 내면 파일이 그만큼 쌓입니다(제출 시각이 파일 이름 앞에 붙어 구분됨).
