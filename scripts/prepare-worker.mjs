// 공개 경로로 빌드한 결과에 언어 주소와 공용 파일을 더한다.
import { localizePages } from "subproject/language";
import release from "./release.config.mjs";

localizePages({
  dist: "dist" + release.mount.slice(0, -1),
  url: "https://subproject.kr" + release.mount,
});
