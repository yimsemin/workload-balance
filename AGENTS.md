# AGENTS.md

## 프로젝트

업무저울은 업무 난이도와 조건에 따라 사람을 배정하는 웹 계산기다. 사용자는 업무를 나누는 담당자(비개발자 포함)다. 성공 기준은 AI 없이 반드시 조건을 모두 지킨 배정을 만들거나, 어떤 조건이 부딪치는지 알려 주는 것이다.

- **핵심 방향**(사용자 확정): 일이 손에 익은 몇 사람에게 쏠리는 문제를, 난이도 합과 조건을 함께 따져 고르게 나눈 배정표로 해결한다.
- 계산은 브라우저 안에서 하고 입력한 명단·업무를 서버로 보내지 않는다.
- 배정 계산에는 랜덤을 쓰지 않는다. 예제에는 가상의 이름만 쓴다.

## 실행과 검증

- 설치: `npm ci`
- 실행: `업무저울 실행.cmd` 더블클릭 또는 `npm start` (이 컴퓨터에서만 접속, 기본 포트 5186)
- 검증: `npm test`, `npm run build`
- 배포: [배포 안내](docs/deploy.md).

## 작업 방식

- 조건을 추가할 때는 `src/model.ts`의 검사와 `src/solver.ts`의 계산식을 함께 고치고 테스트를 더한다.
- 저장 형식 번호(`schema`)는 첫 출시 `0.1.0`에서 1이다. 출시 뒤에 형식을 바꿀 때는 번호를 올리고 `src/storage.ts`에서 이전에 저장한 내용과 파일을 이어받게 한다.

## 버전과 변경 이력

- 사용자에게 달라지는 점은 그 변경과 같은 커밋에서 `CHANGELOG.md`의 `[Unreleased]`에 적는다.
- 릴리스는 요청받았을 때 한다. 새 기능이 있으면 minor, 없으면 patch를 올리고 `package.json`·`package-lock.json`·`CHANGELOG.md`를 함께 고친다. 배포를 확인한 뒤 `main`에 annotated 태그 `vX.Y.Z`를 달고 같은 이름의 GitHub Release를 만든다.

## 화면과 문구

- 주 사용 환경은 데스크톱이다. 왼쪽 메뉴와 요약 숫자, 표로 구성하고 녹색 계열, Pretendard, 자석판 소품 그림을 쓴다.
- 안내는 "~합니다", 요청은 "~하세요"로 짧게 쓴다.
- `aria-label`·`aria-pressed`·`role="status"`를 유지하고 색만으로 구분하지 않는다.
- 되돌리기, 덮어쓰기 전 확인, 계산 중단을 유지하고 한글 조합 중의 Enter는 무시한다.

<!-- ysm-baseline:start rev=3136399305 -->
## 공통 작업 규칙

이 구역은 [`ysm-skills` 프로젝트 적용 표준](https://github.com/yimsemin/ysm-skills/blob/main/baseline/project-standard.md)에 따라 갱신한다. 프로젝트 고유 규칙과 채택한 [조건부 기준](https://github.com/yimsemin/ysm-skills/blob/main/baseline/conditional-rules.md)은 관리 구역 밖에 둔다.

- Git 훅은 `core.hooksPath=.githooks`로 활성화한다. 커밋 메시지와 PR 제목·본문에는 기여자와 봇 모두 AI 표식·트레일러를 넣지 않는다.
- 저장소 내부 작업 브랜치는 `feat/`, `fix/`, `docs/`, `chore/`, `ci/` 뒤에 kebab-case를 권장한다. 커밋·PR 제목은 `<type>(<선택 scope>): <요약>` 형식을 따른다.
- `main`과 `develop`은 PR로 갱신한다. `main`의 첫 커밋과 쓰기 권한자가 한 명인 저장소의 직행 선언은 예외다. 보호 브랜치와 태그의 강제 변경은 팀의 승인과 [표준에 명시된 보호 절차](https://github.com/yimsemin/ysm-skills/blob/main/baseline/project-standard.md#git-예외와-프로젝트별-설정)를 따른다.
- Dependabot이 지원하는 의존성 또는 외부 GitHub Actions를 실제로 사용하는 활성 저장소에는 Dependabot을 설정한다. Dependabot PR은 유지관리자가 검토 후 승인해 병합하고 작업 브랜치를 정리한다. 자동 병합은 금지한다.
- 프로젝트 전용 의존성, 가상환경, 캐시와 생성물을 프로젝트 폴더에 둔다. 폴더를 삭제하면 프로젝트 전용 설치물과 파일도 함께 삭제되는 구성을 유지한다.
- 기술 CI는 [자동 검증 범위](https://github.com/yimsemin/ysm-skills/blob/main/docs/project-operating-guide.md#자동-검증-범위-정하기)에 따라 최소로 실행한다. 문서와 설명 문구만 바뀌면 생략하고, 같은 검사를 PR·병합·태그마다 반복하지 않는다.
- 비밀값과 개인·운영 데이터는 Git에 넣지 않는다. GitHub Actions는 기본 읽기 권한을 쓰고 필요한 작업에만 쓰기 권한을 준다. 포크 PR에 시크릿을 노출하지 않는다.
<!-- ysm-baseline:end -->
