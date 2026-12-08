# OpenSource Radar Phase 06.4

## IntelliJ에서 로컬 실행

저장소의 06.4 작업 트리를 열고 터미널에서 Node.js 24와 npm을 사용한다.

```powershell
npm run dev -- --port 8811
npm run check
```

Chrome에서 `http://127.0.0.1:8811/`을 연다. `dev`는 Wrangler `4.171.1`로 `DB`의 로컬 마이그레이션을 적용하고, `public`과 `src`를 감시하여 Worker 번들을 갱신한다. `DB` 상태는 `.wrangler/radar-local`에 저장된다. 초기 합성 데이터는 로컬 전용 Worker가 기존 쓰기 API를 통해 한 번 입력한다. 최초 실행에는 Wrangler를 내려받을 npm 연결이 필요할 수 있다.

로컬 소유자 화면이 필요한 경우 전용 서버를 실행한다.

```powershell
npm run dev -- --port 8812 --inspector-port 9231 --var RADAR_LOCAL_OWNER:1
```

두 명령은 같은 로컬 DB를 사용한다. 공개 모드에서 요청이 보내는 자동 인증 헤더는 제거되며 소유자 신원은 명시적으로 켠 로컬 서버에서만 적용된다.

## 화면과 데이터 흐름

- `public/phase64-intro.js`와 `public/phase64-intro.css`는 해안의 픽셀 그래픽을 생성한다. 정적 계층을 캐시하고 물과 포말을 별도로 그린다. 조각은 선택·끌기·키보드로 조립할 수 있다. 조립 후 같은 타임라인에서 돛 전개와 출항이 이어진다.
- `public/phase64-lab.js`와 `public/phase64-lab.css`는 프로젝트 필터, 서버 페이지 이동, 연결 연구 보드·흐름·목록을 구현한다. 흐름 화살표는 서버에서 방향이 기록된 관계에만 표시한다. 연구 검색 범위는 불러온 관계이며 하단에서 다음 페이지를 추가할 수 있다.
- `public/phase64-home.js`, `public/phase64-documents.js`, `public/phase64.css`는 탐색, 연결 연구와 보관함을 같은 셸에서 연결한다. 최근 보고서와 상세 보고서는 같은 문서 디자인을 사용한다. 보고서 검색·기간 필터·내보내기·권한 처리는 기존 기능을 사용한다.
- 운영 Worker 소스와 SQL 마이그레이션의 변경 없이 프론트엔드 빌드 및 로컬 전용 진입점으로 구성한다. 외부 디자인 소스나 레퍼런스 그래픽 파일을 제품에 포함하지 않았다.
