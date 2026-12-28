# 배포

`https://subproject.kr/workload-balance/`에 전용 Cloudflare Worker `workload-balance`로 배포합니다. 공용 코드와 배포 도구의 기준은 [subproject 앱 공통 기준](https://github.com/yimsemin/subproject/blob/main/docs/app-standard.md)을 따릅니다.

## 빌드 확인

```sh
npm ci
npm test
npm run build:site
```

결과는 `dist/workload-balance/`에 생깁니다. `main`에 올리면 GitHub Actions(**CI**)가 실행되고, 앱에 영향이 있는 파일이 바뀌었으며 저장소 변수 `PRODUCTION_DEPLOY_ENABLED`가 `true`일 때 배포합니다. `README.md`와 `docs/`의 문서만 바꾸면 CI를 실행하지 않습니다.

## 처음 한 번

정식판 자동 배포는 개발 미리보기가 정식판을 바꾸지 않는 것을 확인한 뒤에 켭니다.

1. GitHub 저장소 `yimsemin/workload-balance`를 만들고 첫 커밋을 올립니다. 첫 푸시의 CI는 비교할 이전 커밋이 없어 실패합니다. 8번에서 다시 실행합니다.
2. Cloudflare에 Worker `workload-balance`를 만듭니다. 배포 도구는 이미 있는 Worker의 새 버전만 올립니다.
3. Worker에 Zone Route `subproject.kr/workload-balance/*`를 연결합니다.
4. 저장소에 GitHub 환경 `production-workers`(`main`만)와 `public-develop-preview`(`develop`만)를 만들고, 각 환경에 비밀값 `CLOUDFLARE_WORKER_TOKEN`을 넣습니다. 저장소 변수는 `CLOUDFLARE_ACCOUNT_ID`, `PUBLIC_DEVELOP_PREVIEW_ENABLED=true`입니다.
5. `main`에서 `develop` 브랜치를 만들어 올리고 **Actions → CI → Run workflow → develop**을 실행합니다.
6. Cloudflare에 표시된 미리보기 주소가 `scripts/release.config.mjs`의 `preview`와 다르면 실행이 접속 확인에서 실패합니다. 값을 표시된 주소로 고쳐 다시 실행하고, 정식판이 바뀌지 않았는지 확인합니다.
7. [`subproject`](https://github.com/yimsemin/subproject) 저장소의 `deploy/preview-gateway/worker.mjs`에 `/workload-balance/` 경로와 6번의 주소를 등록합니다([미리보기 운영 기준](https://github.com/yimsemin/subproject/blob/main/deploy/preview-gateway/README.md)).
8. 저장소 변수 `PRODUCTION_DEPLOY_ENABLED=true`를 추가하고 **Run workflow → main**으로 배포한 뒤 `https://subproject.kr/workload-balance/`에서 자동 배정이 되는지 확인합니다.
9. `main`을 보호하고 이후 변경은 PR로 올립니다.

## 개발 미리보기

`develop`에서 CI를 수동 실행하면 `https://develop.subproject.workers.dev/workload-balance/`가 갱신됩니다. 다른 앱과 브라우저 저장소를 함께 쓰는 공개 주소이므로 실제 명단을 넣지 않습니다.

## 홈페이지에 연결

[`subproject`](https://github.com/yimsemin/subproject) 저장소에서 바꿉니다.

| 파일 | 내용 |
| --- | --- |
| `src/worker.mjs`, `wrangler.jsonc` | 슬래시 없는 `/workload-balance`를 `/workload-balance/`로 이동 |
| `docs/cloudflare-cutover.md` | 운영 지도에 경로·저장소·Worker 추가 |
| `src/data/projects.json` | 정식 주소를 확인한 뒤 프로젝트 목록에 등록(한국어·영어 소개) |

## 주의

`subproject.kr`의 앱들은 브라우저 저장소를 함께 씁니다. 업무저울은 `workload-balance:`로 시작하는 키만 씁니다.
