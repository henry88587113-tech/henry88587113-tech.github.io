# KOREA 3D — 서울 광화문 · 독도 고퀄리티 3D 디자인 샘플

기존 `battlelingo-learn/public/dokdo-3d/`(네모·세모 블록 스타일)와 **확연히 다른 퀄리티**를 보여 주는 0원 제작 비교 샘플입니다.
실제 자유 라이선스 **사진 배경(하이브리드)** + 상세 3D 모델 + PBR 조명/그림자 + 실시간 파도 셰이더 + 귀여운 3D 아바타를 한 페이지에 담았습니다.

- **라이브:** https://henry88587113-tech.github.io/dokdo-hd-sample/
- **소스 폴더:** `henry88587113-tech/henry88587113-tech.github.io` `main` 의 `dokdo-hd-sample/` (다른 폴더는 건드리지 않음)
- **빌드/서버 불필요 · 외부 요청 0:** Three.js r160은 `vendor/`에 내장, 텍스처·모델·아바타는 전부 이 페이지에서 생성
- **자동번역 차단:** `<meta name="google" content="notranslate" />`, `<html lang="ko" translate="no" class="notranslate">`, `<body translate="no" class="notranslate">`

## 구성 (2개 씬 전환)

우상단의 `① 서울 광화문` · `② 독도` 전환 버튼과 `한국어 / EN` 토글만 배치했습니다. 미니맵·비교 칩 없음.

### ① 서울 · 광화문 광장
- **실사 배경 하이브리드:** 진짜 북악산·경복궁 담장 실사 사진(CC0)을 원통형 스카이 백드롭으로 배치하고, 그 앞에 상세 3D 광화문을 세웠습니다. 하늘은 직접 그린 그라데이션 돔 + 실제 구름 사진 밴드(퍼블릭 도메인)가 천천히 흐릅니다.
- **3D 광화문:** 2단 월대(계단), 화강암 석축·3개의 홍예 아치·나무 문(못 장식), 태극기 4개, 문양 벽돌 난간, 붉은 기둥 8개, 격자 창살, **단청·연화 문양·기와·막새(수막새 끝)·현판 光化門**까지 실사 사진 크롭 텍스처로 표현했습니다.
  - 팔작지붕은 직접 만든 곡면 하이프 지붕(`buildHipRoof`)으로 처마 들림·곡선·용마루·치미·내림마루를 구현, 지붕 밑은 단청 텍스처 소피트.
  - 좌우로 이어지는 궁장(석축 + 문양 벽돌 + 기와 담장), 뒤편 궁궐 숲(인스턴싱)이 배경 사진과 이어집니다.
- **광장:** 화강암 보도 타일(절차적 텍스처), 중앙 어도(황금 인레이), 잔디밭·화단(인스턴싱 420송이), 벚꽃/녹음수, 가로등·벤치, **세종대왕 금빛 좌상(금속 PBR)** 과 **이순신 장군 동상** , 멀리 흐릿한 서울 빌딩.
- **조명:** PMREM 환경 반사(하늘+태양), ACES 톤매핑, PCFSoft 그림자(정적 그림자 맵 1회 렌더로 최적화), 따뜻한 햇살 + 하늘 반구광, FogExp2 원근 안개.

### ② 독도 · 동도 선착장
- **실시간 바다 셰이더:** 정점 파도(4중 사인파, 섬 근처 진폭 감쇠) + 프레넬 하늘 반사 + 태양 글리터 + 잔물결 노멀 + 섬 주변 청록 얕은 물 + 밀려오는 흰 거품(shoreline foam) + 거리 안개. 반짝임은 카메라 근거리에서만.
- **3D 독도:** 사진 질감(바위 절벽)을 입힌 절차적 지형 메시(동도·서도), 흰/빨강 등대 + 등탑 발광, 바람에 펄럭이는 **태극기 셰이더**(정점 파동), 흰 벽 · 파란 지붕의 독도 경비초소, `독도` 표지석, 나무 선착장(판자·기둥·밑줄 로프·구명환·`독도 선착장` 간판), 바다 기둥(sea stacks), 날아다니는 갈매기 9마리, 거품 링.
- **실사 원경:** 동쪽 먼 바다에 실제 독도 사진(CC BY-SA 2.0)을 안개와 함께 배치해 진짜 동해 느낌을 더했습니다.
- 선착장에서 걸어 내려 섬 능선 길을 따라 올라갈 수 있습니다(지형 높이 함수 기반 이동).

### 귀여운 3D 아바타
- 라운드 캡슐 체형, 큰 머리, 눈 깜빡임(랜덤), 볼터치·웃는 입, 탐험 모자, 배낭, 목에 카메라.
- 걷기(팔다리 스윙·바운스·기울기), 점프(공중 자세), 손 흔들기(오른팔 흔들기 2.4초) 애니메이션.

### 조작
- **데스크톱:** `WASD` / 방향키 이동 · 마우스 드래그로 시점 회전 · 휠 확대/축소 · `Space` 점프 · `E` 손 흔들기
- **모바일(터치):** 좌하단 가상 조이스틱 이동 · 화면 한 손가락 드래그로 시점 회전 · 우하단 `손 흔들기` · `점프` 버튼
- 세로 화면(390×844)에서는 자동으로 화각·카메라 거리를 넓혀 랜드마크가 화면에 들어오게 합니다.

## 파일 구조

```
dokdo-hd-sample/
  index.html            UI (상단 전환·언어 토글, 장소 태그, 힌트, 터치 조이스틱, 사진 출처 패널, 로딩)
  README.md
  css/style.css         글래스모피즘 여행 어드벤처 UI (데스크톱 · 모바일 반응형)
  js/main.js            앱 부트스트랩, 씬 전환, 입력(키보드·드래그·조이스틱·버튼), 카메라, 이동/점프, i18n
  js/util.js            시드 RNG, value-noise/fbm, 캔버스 텍스처 유틸, 곡면 한옥 지붕 생성기(하이프·스커트)
  js/textures.js        사진 텍스처 로더 + 절차적 캔버스 텍스처(보도·화강암·나무·잔디·태극기·표지석·창문·문)
  js/env.js             하늘 돔 셰이더, 구름 밴드, 실사 포토 백드롭, PMREM 환경, 태양/반구광
  js/avatar.js          고디테일 귀여운 아바타 + 애니메이션
  js/scenes/seoul.js    서울 광화문 씬
  js/scenes/dokdo.js    독도 씬 (바다 셰이더·지형 메시·등대·태극기·선착장·갈매기)
  assets/               아래 라이선스 표의 사진 크롭본(총 ~1.3 MB)
  vendor/three.module.min.js       Three.js r160 (MIT)
  vendor/fonts/baloo2-latin.woff2  Baloo 2 라틴 서브셋 (SIL OFL 1.1)
```

## 사진 출처 · 라이선스 (모두 Wikimedia Commons에서 라이선스 확인)

| 이 파일 (`assets/`) | 원본 | 작가 | 라이선스 | 원본 페이지 |
|---|---|---|---|---|
| `seoul-backdrop.jpg` — 북악산·경복궁 담장 배경 | Gwanghwamun December 2023.jpg | Huntsmanleader | **CC0 1.0** | https://commons.wikimedia.org/wiki/File:Gwanghwamun_December_2023.jpg |
| `cloud-sky.jpg` — 하늘 구름 밴드 | Kwanghwamun.JPG | Pulgasari | **Public domain** | https://commons.wikimedia.org/wiki/File:Kwanghwamun.JPG |
| `gate-sign.jpg` — 현판 光化門 | Gwanghwamun Close Up of Roof and Title.jpg | Huntsmanleader | **CC0 1.0** | https://commons.wikimedia.org/wiki/File:Gwanghwamun_Close_Up_of_Roof_and_Title.jpg |
| `gate-dancheong.jpg` — 공포 단청 띠 | 〃 | Huntsmanleader | **CC0 1.0** | 〃 |
| `gate-lotus.jpg` — 연화(로터스) 문양 띠 | 〃 | Huntsmanleader | **CC0 1.0** | 〃 |
| `gate-lattice.jpg` — 격자 창살 | 〃 | Huntsmanleader | **CC0 1.0** | 〃 |
| `gate-eave.jpg` — 수막새·서까래 끝 | 〃 | Huntsmanleader | **CC0 1.0** | 〃 |
| `gate-roof.jpg` — 기와 지붕 | 〃 | Huntsmanleader | **CC0 1.0** | 〃 |
| `gate-wall-brick.jpg` — 궁장 문양 벽돌 | 〃 | Huntsmanleader | **CC0 1.0** | 〃 |
| `dokdo-backdrop.jpg` — 독도 원경(동도) | Koreanet Honorary Reporters Dokdo 01 (29851741801).jpg | Korea.net Honorary Reporters (Republic of Korea) | **CC BY-SA 2.0** | https://commons.wikimedia.org/wiki/File:Koreanet_Honorary_Reporters_Dokdo_01_(29851741801).jpg |
| `dokdo-rock.jpg` — 독도 바위 절벽 질감 | Dokdo-West-Isle.JPG | Ulleungdont | **CC BY-SA 3.0** | https://commons.wikimedia.org/wiki/File:Dokdo-West-Isle.JPG |

- CC BY-SA 자료로 만든 파생 텍스처(`dokdo-backdrop.jpg`, `dokdo-rock.jpg`)는 동일 라이선스(CC BY-SA 2.0 / 3.0)로 공유됩니다.
- 나머지 3D 모델·지형·캔버스 텍스처·아바타·셰이더·UI는 이 페이지를 위해 직접 제작(procedural)했습니다.
- Three.js r160 — MIT License · Baloo 2 글꼴 — SIL Open Font License 1.1.
- 페이지 좌하단(모바일은 장소 태그 옆) `ⓘ 사진 출처` 버튼에서도 같은 출처를 확인할 수 있습니다.

## 검증 (Playwright, 라이브 URL)

- 데스크톱 1280×720 · 모바일 390×844(touch, DPR 2) 모두 **콘솔 에러 0 · 페이지 에러 0 · 실패 요청 0**
- 씬 전환(서울 ↔ 독도 왕복), `WASD` 이동, 드래그 시점 회전, `Space` 점프, `E` 손 흔들기, 모바일 조이스틱 이동, 점프 버튼, `한국어 / EN` 토글이 동작함을 상태값과 스크린샷으로 확인
- 스크린샷: `/workspace/downloads/qa-dokdo-hd-sample/` (`seoul-desktop.png`, `dokdo-desktop.png`, `seoul-mobile.png`, `dokdo-mobile.png` 등) 및 `qa-report.json`

## 메모
- 성능: 그림자 맵은 씬 전환 때 1회만 렌더(`shadowMap.autoUpdate=false`)하고, 수목·화단은 인스턴싱, 지형은 단일 BufferGeometry입니다.
- `?lang=en` 으로 영문 시작, `?scene=dokdo` 로 독도 씬 바로 시작할 수 있습니다.
