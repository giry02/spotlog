# Spotlog Hybrid

Spotlog는 국내 랜드마크 영상을 발견의 입구로 사용하고, 사용자가 다녀온 여러 여행을 날짜별 동선과 장소 이야기로 남겨 공유하는 모바일 우선 여행일기 서비스입니다.

상용화 이후의 기능 우선순위와 구현 원칙은 [`FUTURE_ROADMAP.md`](./FUTURE_ROADMAP.md)에 정리되어 있습니다.

## 대화 복구·인수인계

2026-10-05 통합 로컬 검수본 전체 백업은 [`codex/full-local-backup-20261005`](https://github.com/giry02/spotlog/tree/codex/full-local-backup-20261005)에 보존. 1·2·3차 소스, 최신 영어 보기/UX 보완, 자료·설계·검수 기록 포함. 단계별 고객 공개 버전과 구분하며 공개 사이트에 자동 적용하지 않음. [백업 내용과 복구](./docs/execution/FULL_LOCAL_BACKUP_20261005.md).

[복구 문서 목차](./docs/handoff/README.md)에 현재 구현 상태, 작업 이력, 공개 금지인 로컬 실험과 계획서 전체 MD를 보존했습니다. 새 작업에서는 이 문서부터 확인합니다. 과거 로드맵보다 **1·2·3차 프런트엔드 우선 → 이후 백엔드**라는 최신 결정을 우선합니다.

## 개발 문서 모음

[문서 모음 열기](https://giry02.github.io/spotlog/spotlog-documents.html) — 전체 계획서·AI 개발·데이터 수집·요약본·디자인·폰트를 한 화면에서 선택해 읽습니다. [로컬 문서](http://127.0.0.1:5173/spotlog-documents.html)도 유지합니다. 2026-09-11 선택 공개에는 문서와 여행기 메뉴의 AI 추천 샘플4개만 포함하며, 홈 AI 만들기·저장/담기 변경·사진 피드 등 다른 로컬 기능은 포함하지 않습니다. 2026-09-13에는 디자인·폰트 가이드와 문서 모음 연결만 추가하며, 제품 폰트 수정은 로컬에 유지합니다.

| 분류 | 독립 HTML | 분량 | MD 기록 |
|---|---|---|---|
| 전체 계획서 | [추가 개발 계획서](./web/public/spotlog-development-plan.html) | 47쪽 | [전체 MD](./docs/handoff/DEVELOPMENT_PLAN.md) |
| AI 개발 | [AI 관광 가이드·자동번역 계획서](./web/public/spotlog-ai-guide-plan.html) | 67쪽 | [전체 MD](./docs/handoff/AI_GUIDE_PLAN.md) |
| 데이터 수집 | [데이터 수집 계획서](./web/public/spotlog-data-supply-plan.html) | 32쪽 | [전체 MD](./docs/handoff/DATA_SUPPLY_PLAN.md) · [관리 원본](./docs/DATA_SUPPLY_AND_NAVER_PLAN.md) |
| 요약본 | [개발 요약](./web/public/spotlog-development-summary.html) · [AI 요약](./web/public/spotlog-ai-guide-summary.html) | 19쪽 · 12쪽 | [개발 MD](./docs/handoff/DEVELOPMENT_SUMMARY.md) · [AI MD](./docs/handoff/AI_GUIDE_SUMMARY.md) |
| 디자인·폰트 | [전체 디자인](./web/public/spotlog-design-guide.html) · [폰트 기준](./web/public/spotlog-design-guide.html#sg-typography) | 화면·역할별 기준 | [디자인 가이드 MD](./docs/STYLE_GUIDE.md) |

각 계획서는 독립 주소로도 열리며 목차·방향키·전체 보기·인쇄/PDF를 지원합니다. 디자인·폰트 가이드는 스크롤형 문서이며 폰트 기준 바로가기를 제공합니다. 문서 모음에서 다른 문서로 전환해도 현재 열려 있는 문서의 페이지와 입력값을 유지합니다. 새로고침 이후의 페이지 복구를 위한 서버 저장 기능은 아닙니다. 개발 계획이며 기능 구현 완료를 의미하지 않습니다. 기존 확장 보고서와 로드맵은 보존합니다.

개별 공개 문서는 [개발 계획서](https://giry02.github.io/spotlog/spotlog-development-plan.html), [AI 계획서](https://giry02.github.io/spotlog/spotlog-ai-guide-plan.html)에서도 확인할 수 있습니다. 문서에 있는 계획·로컬 구현을 모두 공개된 제품 기능으로 해석하지 않습니다.

## 현재 구조

Spotlog의 본체는 모바일웹이고 Expo 앱은 네이티브 기능이 필요할 때만 개입하는 하이브리드 셸입니다.

| 영역 | 담당 |
|---|---|
| `web/` | 추천 홈, 공개 여행기 검색, 영상·지역 안내형 랜드마크 발견, 다중 여행, 날짜별 지도·동선, 장소 공유 등 모바일웹 UI |
| `src/hybrid/HybridShell.tsx` | 모바일웹 로딩, 연결 오류 처리, 웹 메시지 수신 |
| `shared/hybridBridge.ts` | 웹과 앱이 주고받는 메시지 계약 |
| Expo 네이티브 | OS 공유 시트와 향후 카메라·위치·알림·딥링크 |

웹 브라우저에서는 웹 공유 API 또는 클립보드로 동작합니다. 같은 웹을 Expo WebView에서 열면 공유 요청이 브리지를 거쳐 Android·iOS 네이티브 공유 시트를 호출합니다.

이전 React Native 전용 화면은 `src/screens/` 등에 프로토타입 참고용으로 남아 있지만 현재 `App.tsx` 진입점에서는 사용하지 않습니다.

## 실행

처음 한 번 의존성을 설치합니다.

```bash
npm install
```

기본 실행은 모바일웹입니다. 다음 명령을 실행하면 개발 서버를 시작하고 브라우저를 엽니다.

```bash
npm start
```

브라우저에서는 `http://localhost:5173`으로 확인할 수 있습니다.

브라우저를 자동으로 열지 않으려면 `npm run web`을 사용합니다.

터미널 2에서 Expo 앱을 실행합니다.

```bash
npm run android
# 또는 macOS에서
npm run ios
```

Expo 개발 서버만 먼저 열고 싶다면 `npm run app`을 사용합니다.

Android 에뮬레이터는 기본적으로 `http://10.0.2.2:5173`, iOS 시뮬레이터는 `http://localhost:5173`을 불러옵니다. 실제 휴대폰에서는 컴퓨터와 같은 Wi-Fi에 연결한 뒤 컴퓨터의 LAN 주소를 지정합니다.

```powershell
$env:EXPO_PUBLIC_SPOTLOG_WEB_URL='http://192.168.0.10:5173'
npm run android
```

운영 빌드에서는 배포된 HTTPS 모바일웹 주소를 `EXPO_PUBLIC_SPOTLOG_WEB_URL`로 지정합니다.

## Android 설치 파일

휴대폰에 직접 설치할 APK는 EAS의 `preview` 프로필로 빌드합니다. 이 프로필은 개발 서버가 아니라 배포된 `https://giry02.github.io/spotlog/` 모바일웹을 불러오므로 별도 PC 서버 없이 실행됩니다.

```bash
npx eas-cli@latest login
npm run android:apk
```

빌드가 끝나면 EAS가 제공하는 APK 주소를 Android 휴대폰에서 열어 설치합니다. Play 스토어 등록용 AAB는 `npm run android:aab`로 별도 생성합니다.

## 검증

```bash
npm run typecheck
npm run web:typecheck
npm run web:build
```

## 현재 데모 범위

2026-09-10 최신 사용자 지시에 따라 **저장 화면은 GitHub 원본 `81a1085`로 복원했습니다.** 원본 AI 카드·기간 선택·지역별 목록·DAY 담기/해제를 사용하며, 로컬에서 추가한 별도 여행/DAY 선택 진입 화면은 철회했습니다. 기존 저장 장소·여행 데이터와 다른 로컬 작업은 보존했습니다. 커밋·푸시·배포하지 않았습니다. 상세: [로컬 구현 기록](./docs/handoff/PHASE_ONE_IMPLEMENTATION.md).

UI 작업 전 [전체 화면 디자인 가이드](./docs/STYLE_GUIDE.md)와 가장 가까운 기존 화면의 실제 상태를 확인합니다. 홈·여행기 검색·장소 안내/영상/사진·저장·내 여행·상세·편집·프로필·팝업을 모두 기준으로 삼으며, 저장 한 화면을 다른 화면의 공통 모양으로 확대하지 않습니다. 사용자가 좋아한 현재 디자인을 기록하는 문서이지 새 디자인으로 바꾸는 기준이 아닙니다. 기존 `styles.css`와 국소 스타일의 Manrope 제목·DM Sans 본문, 역할별 버튼·카드·여백을 유지하고 `theme.css`·`ui.tsx`는 필요한 값을 재사용합니다. 기존 화면의 글자·버튼·간격을 전역 통일하지 않습니다. 로컬 [전체 화면 디자인 가이드](http://127.0.0.1:5173/#style-guide)에서 화면별 캡처와 역할별 규격·상태를 확인할 수 있습니다. 로컬 실험 화면은 별도로 표시하며, 가이드 수정만으로 제품 변경이나 공개 배포를 승인한 것으로 취급하지 않습니다.

- 당일치기·1박 2일·2박 3일·3박 4일·4박 5일을 포함한 공개 여행기 8개와 Spotlog 추천 일정 7개를 자동 롤링으로 보여주고 프로필로 진입하는 홈
- 하단 `여행기` 메뉴에서 다른 사용자의 공개 여행기를 지역·작성자·여행 기간(`전체·당일치기·1박 2일·2박 3일·3박 이상`)으로 검색하고 상세를 먼저 본 뒤 내 여행으로 담기
- 하단 `장소` 메뉴에서 같은 국내 랜드마크를 `영상`과 `지역 안내` 방식으로 전환해 보고 하나의 저장 목록에 담기
- 국내 랜드마크만 노출하는 실제 MP4 자동재생 영상 피드와 17개 지역·48개 대표 장소를 소형 지역 필터로 훑고 검색·저장할 수 있는 블로그형 안내 카드
- 장소 안내 목록은 모바일 기준 최초 3건을 렌더링하고 목록 끝 280px 전에 다음 3건을 자동으로 불러옵니다. 지역이나 검색 조건이 바뀌면 첫 페이지부터 다시 시작하며, 운영 API도 같은 커서·페이지 단위 계약으로 교체합니다.
- 저장한 장소를 기존 랜드마크와 같은 큰 사진 카드와 지역 필터로 보고, 대상 여행·날짜에 바로 담거나 새 여행·AI 초안을 생성하여 내 여행 상세로 이동하는 흐름
- 저장한 랜드마크의 좌표·지역·체류시간을 분석해 가까운 순서, 날짜별 일정, 도착 시각, 가이드 문단을 자동 작성하는 `AI 여행 만들기` 초안과 제주 4곳 샘플
- `localStorage` 기반 복수 여행 생성·보관
- `내 여행`에는 계획 중 초안과 내가 발행한 여행기만 표시하고 다른 사람의 글은 `여행기` 메뉴로 분리
- 여행기 제목·소개·날짜·본문을 직접 쓰고 DAY를 추가·삭제하면 남은 날짜 번호와 여행 기간이 자동으로 맞춰지는 블록 편집기
- 글 사이에 휴대폰 사진을 넣고 설명을 붙이거나 순서를 바꾸는 기능
- 랜드마크·숙소·맛집·카페를 직접 등록하거나 준비된 목록에서 골라 카드로 삽입하는 기능
- 다른 여행자의 공개 가이드를 내 비공개 여행으로 복사한 뒤 독립적으로 수정하는 기능
- 공개 여행기가 복사될 때 올라가는 `담김` 카운트와 누적 담김 기반 창작자 등급
- 여행기별 빠른 응원, 댓글 작성, 댓글 속 작성자 등급 배지와 상세 하단 작성자 여행기 목록
- 프로필에서 누적 담김·받은 응원·창작 점수·등급 진행도를 확인하고 개인 프로필 아이콘을 업로드하는 기능
- 프로필에서 창작자 푸시를 켜고 끄며 조회수 목표를 `100·500·1,000·5,000·10,000회`로 정하는 기능
- Expo 앱 알림 권한 요청, Android `창작자 성과 알림` 채널, 조회수 달성 테스트 푸시
- `바람을 따라 걷는 제주 서쪽` 완성형 샘플: 주변 풍경·음식·관찰 사진과 장소별 장점·아쉬운 점을 담은 2박 3일 여행 에세이
- 여행별 소개글, 날짜별 이야기, 본문 속 장소 기록
- 실제 좌표 기반 OpenStreetMap 지도와 OSRM 도로 동선·번호 마커·이동 애니메이션·구간별 예상 이동시간·거리
- 장소별 도착 시각과 체류시간을 편집하고 다음 장소까지의 일정 여유·충돌을 확인하는 기능
- 내 여행 상세에서 확인 후 여행기를 영구 삭제하는 기능
- 숙소·맛집·카페를 포함한 모든 장소의 개별 공유와 카카오맵 길찾기
- 전체 여행일기의 브라우저 공유 또는 Expo 네이티브 공유 브리지
- GitHub Pages 경로를 벗어나지 않는 해시 기반 화면 히스토리와 Expo Android 시스템 백버튼 연동
- WebView 연결 상태와 오류·재시도 화면

현재 여행기 편집·복사와 댓글·응원·프로필 아이콘은 브라우저 `localStorage`에서 실제 동작합니다. 선택한 사진은 모바일 크기로 축소해 데모 데이터에 함께 저장합니다. 여러 사용자의 담김 수와 댓글을 실시간으로 공유하려면 운영 단계에서 회원·여행·댓글·응원 API와 데이터베이스로 같은 상태 계약을 교체해야 합니다. 배경 지도와 마커·경로선 표시는 MapLibre와 OpenStreetMap 타일을 사용합니다. 좌표가 있는 장소는 OSRM 공개 데모 서버에서 도로 경로와 예상 이동시간·거리를 받아오며, 실패하면 직선거리 기반 예상치로 자동 전환합니다. 이 값은 실시간 교통을 반영하지 않으므로 정확한 출발 시점의 소요시간은 외부 길찾기에서 다시 확인해야 합니다. 운영 단계에서는 지도·검색·경로 공급자를 다시 결정하고 제품용 API를 서버에서 연결해야 하며, 여러 장의 원본 사진을 위한 오브젝트 스토리지 업로드와 회원 서버 동기화도 추가해야 합니다. 현재 개별 장소 길찾기는 키가 필요 없는 카카오맵 외부 링크를 임시로 엽니다.

현재 `AI 여행 만들기`는 API 키를 모바일웹에 노출하지 않는 제품 데모입니다. 기기 안에서 실제 저장 장소의 거리와 체류시간을 기준으로 편집 가능한 초안을 생성합니다. 사용자 요청으로 샘플 링크와 샘플 생성 경로를 제거했으며, 저장 장소가 없으면 먼저 장소를 저장하도록 안내합니다. 운영 단계에서 생성형 AI를 연결할 때는 같은 입력·출력 계약을 유지하고 서버 API에서 사용자 취향과 계절, 운영시간을 반영하도록 확장합니다.

### 조회수 목표 푸시

웹 프로필의 푸시 설정은 `localStorage`에, Expo 앱에서 확인한 실제 알림 권한은 네이티브 저장소에 보관합니다. 앱에서는 `expo-notifications`로 권한을 요청하고 Android 알림 채널을 만들며, `테스트 푸시 받기`로 즉시 로컬 알림을 확인할 수 있습니다. Android의 원격 푸시는 Expo Go가 아니라 개발 빌드 또는 배포 앱에서 검증해야 합니다.

운영 서버는 다음 순서로 연결합니다.

1. 공개 여행기 조회 API에서 유효 조회수를 원자적으로 증가시킵니다.
2. 사용자가 선택한 목표값을 처음 통과했을 때 `(journeyId, milestone)` 고유 이벤트를 한 번만 기록합니다.
3. 알림을 켠 작성자의 Expo 푸시 토큰으로 `CREATOR_VIEW_MILESTONE` 메시지를 발송합니다.
4. 동일 목표 재발송을 막고, 다음 목표를 선택하면 새 목표부터 다시 감시합니다.

현재 로컬 화면의 조회수와 테스트 알림은 이 서버 연결 전 UI·브리지 검증용입니다. 실제 사용자 간 조회수 집계와 앱이 종료된 상태의 원격 발송에는 회원 ID, 여행기 ID, 푸시 토큰, 목표 달성 이벤트를 저장하는 서버와 데이터베이스가 필요합니다.

현재 피드 영상은 UI 검증을 위한 Cloudinary 공개 데모 자산입니다. 운영 전에는 Spotlog 콘텐츠 저장소와 스트리밍 CDN URL로 교체해야 하며, 장소 데이터의 `video` 필드만 바꾸면 됩니다.

## 프로젝트 원칙

- 모바일웹이 서비스 UI와 비즈니스 흐름의 기본 실행 환경입니다.
- Expo 앱은 기기 권한과 OS 기능이 필요한 경계만 담당합니다.
- HotelNGo와 회원·저장소·런타임을 공유하지 않습니다.
- PMS 또는 HotelNGo를 직접 참조하지 않습니다.
- 가격·재고·예약·정산은 Spotlog 1차 범위가 아닙니다.
- 숙소와 업체는 가격·예약 상품이 아니라 여행일기 속 공유 가능한 장소로 다룹니다.
- 공개 여행기 복사는 원본을 수정하지 않고 출처를 보존한 새 비공개 초안을 만듭니다.
- 향후 예약 연결이 필요해질 때만 독립 API 어댑터로 HotelNGo를 선택 연동합니다.

### In-app directions

GitHub Pages reads these public Actions variables when it builds the mobile web app.

| Variable | Value |
| --- | --- |
| `VITE_GOOGLE_MAPS_EMBED_KEY` | A Google Maps Platform key restricted to the Maps Embed API and the site referrer, such as `https://giry02.github.io/*` |
| `VITE_KAKAO_MAP_JAVASCRIPT_KEY` | The Kakao Maps SDK JavaScript key, with `https://giry02.github.io` registered as a web domain |
| `VITE_PLACE_DIRECTIONS_ENDPOINT` | The HTTPS address of the Spotlog Kakao gateway, ending in `/api/place-directions` |

Run the gateway on a Node.js 22+ host with `node web/server/startPlaceDirections.mjs`. Activate Kakao Map for the walking API, and enable driving directions for the Kakao app. Set `SPOTLOG_KAKAO_REST_API_KEY` in the server's secret settings, `SPOTLOG_DIRECTIONS_ALLOWED_ORIGINS=https://giry02.github.io`, and `SPOTLOG_DIRECTIONS_HOST=0.0.0.0` when running behind the host's HTTPS proxy. The server uses the host's `PORT` or defaults to `8789`. Check `/healthz` before setting the public endpoint and rerunning the Pages deployment. Keep the REST key on the gateway. The gateway uses the socket IP for a per-minute limit, so deployments behind a shared reverse proxy should also apply client rate limits at the edge and tune the gateway limit to their shared quota.

For local development, set `VITE_PLACE_DIRECTIONS_ENDPOINT=/api/place-directions` and `SPOTLOG_PLACE_DIRECTIONS_DEV_TARGET=http://127.0.0.1:8789` in `web/.env.local`. Add the exact Vite origin to the gateway and the browser key restrictions. On the installed app, directions use the updated foreground location bridge. GitHub Pages deployment does not update an installed package.

[Google Maps Embed](https://developers.google.com/maps/documentation/embed/get-started) · [Kakao Maps SDK](https://apis.map.kakao.com/web/guide/) · [Kakao driving](https://developers.kakaomobility.com/guide/navi-api/directions.html) · [Kakao walking](https://developers.kakao.com/docs/en/kakaomap/rest-api#route-walk)
