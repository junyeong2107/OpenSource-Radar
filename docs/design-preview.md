# OpenSource Radar 디자인 검수 환경

`phase-06.4-frontend-rebuild`에 푸시하면 GitHub Actions가 회귀 테스트를 먼저 실행한다. 성공하면 메모리 SQLite와 합성 데이터로 검수 Worker를 실행해 네 장면의 PC·모바일 스크린샷, 전환 영상, 프레임 간격·메인 스레드 사용률·JS 힙 수치, 읽기 권한 검증 결과를 생성한다. Cloudflare D1에 대한 로컬 재현은 아래 Wrangler 명령을 사용한다. 해당 커밋의 `Check OpenSource Radar` 실행에서 `radar-design-review-<SHA>`를 받을 수 있다. 자료 보존 기간은 3일이다.

## Cloudflare 첫 설정

1. Cloudflare 계정 이메일을 인증한다. `npx wrangler@4.171.1 whoami`로 로그인한 계정을 확인한다. Worker는 `opensource-radar-design-review`, 검수 D1은 `opensource-radar-design-review-fixture`를 사용한다. 검수 D1 UUID는 `scripts/preview/prepare.mjs`에 고정되어 있다.
2. 검수 브랜치에서 아래 명령을 실행한다. Cloudflare CLI가 반환한 고정 Preview URL을 사용한다. 고정 URL은 같은 `--name`으로 배포할 때 최신 검수 커밋을 가리킨다.

```powershell
npm run check
node scripts/preview/prepare.mjs
npx wrangler@4.171.1 d1 migrations apply PREVIEW_DB --remote --config dist/review-worker/wrangler.preview.json
npx wrangler@4.171.1 preview --config dist/review-worker/wrangler.preview.json --name phase-06-4-review --ignore-base-config --json
```

3. GitHub 저장소 Actions 변수 `RADAR_PREVIEW_ACCOUNT_ID`와 `RADAR_PREVIEW_URL`을 설정한다. 대상 계정의 Workers Scripts 편집과 D1 편집 권한을 가진 API 토큰을 Actions 시크릿 `RADAR_PREVIEW_CLOUDFLARE_TOKEN`으로 설정한다. 확인이 끝나면 Actions 변수 `RADAR_PREVIEW_ENABLED`를 `true`로 설정한다.
4. 같은 브랜치에 푸시하면 테스트와 Playwright가 통과한 뒤 Preview를 갱신한다. 배포 작업은 외부 응답의 `x-radar-review-commit`이 해당 SHA와 일치하는지 확인하고, 프로젝트가 합성 자료만 반환하며 관리·백업·쓰기 경로가 차단되는지 검사한다. 성공한 경우 Actions 요약의 URL과 SHA로 검수한다.

## 로컬 실행과 증거 다시 생성

```powershell
npm run build
node scripts/preview/prepare.mjs --local
npx wrangler@4.171.1 d1 migrations apply PREVIEW_DB --local --persist-to dist/review-d1 --config dist/review-worker/wrangler.local.json
npx wrangler@4.171.1 dev --local --ip 127.0.0.1 --port 8814 --persist-to dist/review-d1 --config dist/review-worker/wrangler.local.json
```

두 번째 터미널에서 Playwright를 실행한다. 설치된 Chrome을 사용하려면 `RADAR_REVIEW_CHANNEL`을 `chrome`으로 지정한다. 외부 Preview를 직접 검증할 때는 `RADAR_REVIEW_URL`과 `RADAR_REVIEW_COMMIT`을 설정한다.

```powershell
npm ci --prefix scripts/preview
npm exec --prefix scripts/preview -- playwright install chromium
node scripts/preview/review.mjs
```

검수 Worker가 사용 가능한 공개 읽기 경로를 제한한다. 요청의 사용자 인증 헤더는 Worker에 전달되지 않으며, 데이터 생성은 번들에 포함된 합성 자료로 내부 초기화 시에만 수행한다. 운영 리소스용 바인딩과 스케줄러가 구성에 들어있지 않다.

[Cloudflare Preview 설정](https://developers.cloudflare.com/workers/previews/get-started/) · [GitHub Actions 연동](https://developers.cloudflare.com/workers/previews/examples/)
