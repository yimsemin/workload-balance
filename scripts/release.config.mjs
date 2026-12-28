// 공용 배포 도구에 넘기는 이 앱의 설정. 항목 설명은 subproject의 .github/actions/static-worker-release/package.mjs에 있다.
export default {
  repository: "yimsemin/workload-balance",
  worker: "workload-balance",
  mount: "/workload-balance/",
  // 첫 개발 미리보기 배포 뒤 Cloudflare에 표시된 주소로 바꾼다.
  preview: "https://develop-workload-balance.subproject.workers.dev",
  languages: ["ko"],
  security: {
    // 배정 계산(HiGHS, WebAssembly) 실행
    csp: { "script-src": ["'wasm-unsafe-eval'"] },
  },
  required: [/^assets\/worker-.*\.js$/, /^assets\/.*\.wasm$/],
  runtime: [/^scripts\/prepare-worker\.mjs$/],
};
