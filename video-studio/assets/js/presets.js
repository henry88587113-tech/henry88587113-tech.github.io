/* 프리셋 · 배경 팔레트 모음 */

// 장면 배경 팔레트 (그라데이션) — 장면마다 골라 쓸 수 있습니다.
export const PALETTES = [
  { name: "딥 퍼플",  from: "#2A1163", to: "#6C3BFF", glow: "#A98BFF", glow2: "#FF7AC6", accent: "#FFD166" },
  { name: "오션 블루", from: "#062A4A", to: "#0E7FB8", glow: "#4FD1FF", glow2: "#7C9BFF", accent: "#FFE066" },
  { name: "선셋 오렌지", from: "#4A1408", to: "#E2611E", glow: "#FFB347", glow2: "#FF5E7E", accent: "#FFE066" },
  { name: "민트 그린", from: "#04322C", to: "#0E9C7E", glow: "#67F0C4", glow2: "#7CD4FF", accent: "#FFF3B0" },
  { name: "미드나잇",  from: "#0A0E1A", to: "#232B45", glow: "#5C7BFF", glow2: "#26E0C8", accent: "#FFD166" },
  { name: "핑크 팝",   from: "#3B0A28", to: "#C0247B", glow: "#FF7AC6", glow2: "#FFC56E", accent: "#FFFFFF" },
  { name: "골드 클래식", from: "#2A2113", to: "#8A6A23", glow: "#FFD98E", glow2: "#C7A0FF", accent: "#FFFFFF" },
  { name: "스카이",    from: "#0B2A5B", to: "#3F7BE0", glow: "#8FC4FF", glow2: "#B5E7FF", accent: "#FFE066" },
  { name: "인디고",    from: "#151A33", to: "#3C4C8A", glow: "#7E8FFF", glow2: "#4FD1FF", accent: "#FFD166" },
];

// 상단 단색 카드용 배경 (단색 느낌)
export const SOLIDS = [
  { name: "먹색", from: "#10131C", to: "#1A1F2E", glow: "#3A4666", glow2: "#2A3350", accent: "#FFD166" },
  { name: "흰색", from: "#F5F7FC", to: "#E6EAF5", glow: "#FFFFFF", glow2: "#D6E0F5", accent: "#3B3FA8", light: true },
];

/* 프리셋 = 화면 비율 + 장면 묶음 */
export const PRESETS = [
  {
    id: "battlelingo",
    name: "배틀링고",
    tag: "BATTLELINGO",
    sub: "한국어 배틀 · 신규 유입",
    buttonGrad: "linear-gradient(135deg,#4A1FA3,#7C5CFF 60%,#22D3EE)",
    ratio: "9:16",
    scenes: [
      {
        kind: "card", bg: 0, title: "한국어, 게임처럼", subtitle: "외우지 말고 배틀하세요",
        narration: "한국어 공부, 아직도 단어만 외우고 있나요? 이제는 게임처럼 즐기면서 배우세요.",
      },
      {
        kind: "card", bg: 7, title: "1 대 1 실시간 대결", subtitle: "전 세계 학습자와 매일 배틀",
        narration: "전 세계 학습자와 실시간으로 붙어서, 매일 새로운 문제로 실력을 키웁니다.",
      },
      {
        kind: "card", bg: 1, title: "하루 5분이면 충분", subtitle: "출퇴근길에도 한 판",
        narration: "하루 오 분이면 충분합니다. 버스에서도, 잠들기 전에도 딱 한 판이면 돼요.",
      },
      {
        kind: "card", bg: 0, title: "지금 무료로 시작", subtitle: "battlelingo.com",
        narration: "지금 배틀링고에서 무료로 시작해 보세요. 회원가입은 삼십 초면 끝납니다.",
      },
    ],
  },
  {
    id: "younggo",
    name: "영고",
    tag: "SPEAK YOUNG GO",
    sub: "영어 스피킹 · 원어민 AI",
    buttonGrad: "linear-gradient(135deg,#0B3E7A,#1E88E5 55%,#4DD0E1)",
    ratio: "9:16",
    scenes: [
      {
        kind: "card", bg: 1, title: "영어, 입이 트인다", subtitle: "AI 원어민과 매일 대화",
        narration: "영어 공부, 아직도 문법책만 보고 있나요? 말을 해야 느는 거죠.",
      },
      {
        kind: "card", bg: 7, title: "AI 원어민과 1 대 1", subtitle: "부끄러움 없이 실수하며 배우기",
        narration: "AI 원어민 tutor와 일대일로 대화합니다. 틀려도 괜찮아요. 실수할수록 빨리 늡니다.",
      },
      {
        kind: "card", bg: 0, title: "매일 쓰는 표현만", subtitle: "카페 · 여행 · 비즈니스",
        narration: "카페에서 주문하기부터 여행지에서 길 묻기까지, 실제로 쓰는 표현만 골라 연습합니다.",
      },
      {
        kind: "card", bg: 1, title: "오늘 10분 시작", subtitle: "younggo.academy",
        narration: "오늘 십 분만 투자해 보세요. 한 달 뒤에는 영어로 인사하는 나를 만납니다.",
      },
    ],
  },
  {
    id: "malmunclick",
    name: "말문클릭",
    tag: "KOREAN CLICK",
    sub: "외국인 학습자 · 한국어",
    buttonGrad: "linear-gradient(135deg,#06453A,#0E9C7E 60%,#67F0C4)",
    ratio: "9:16",
    scenes: [
      {
        kind: "card", bg: 3, title: "한국어가 열린다", subtitle: "말문클릭과 함께",
        narration: "한국어가 어렵게만 느껴지세요? 말문클릭은 첫 대화부터 열리게 만듭니다.",
      },
      {
        kind: "card", bg: 1, title: "실전 대화 연습", subtitle: "주문하기 · 길 묻기 · 일상",
        narration: "주문하기부터 길 묻기까지, 실제 생활에서 바로 쓰는 표현을 연습합니다.",
      },
      {
        kind: "card", bg: 3, title: "AI 선생님과 발음", subtitle: "매일 5분이면 충분",
        narration: "AI 선생님이 발음을 잡아 줍니다. 하루 오 분, 매일 조금씩.",
      },
      {
        kind: "card", bg: 1, title: "지금 1단계 시작", subtitle: "무료로 시작하세요",
        narration: "지금 무료로 첫 수업을 시작해 보세요. 내일부터 한국어로 말합니다.",
      },
    ],
  },
  {
    id: "playon",
    name: "플레이온",
    tag: "PLAY ON ACADEMY",
    sub: "학원 관리 · 원장님용",
    buttonGrad: "linear-gradient(135deg,#5A1B0F,#E2611E 55%,#FF7AC6)",
    ratio: "16:9",
    scenes: [
      {
        kind: "card", bg: 2, title: "학원 운영, 이제 자동으로", subtitle: "플레이온",
        narration: "출석, 성적, 학부모 연락. 아직도 손으로 하고 계신가요?",
      },
      {
        kind: "card", bg: 2, title: "1초 결석 알림", subtitle: "학부모 앱으로 바로 전송",
        narration: "결석 처리는 일 초면 끝납니다. 학부모님께는 바로 알림이 갑니다.",
      },
      {
        kind: "card", bg: 5, title: "성장이 보이는 리포트", subtitle: "학생마다 자동 제공",
        narration: "학생마다 성장 기록이 자동으로 쌓이고, 학부모 리포트도 그대로 나갑니다.",
      },
      {
        kind: "card", bg: 2, title: "가맹 문의 받습니다", subtitle: "플레이온 학원 사업",
        narration: "가맹 상담을 받고 있습니다. 지금 문의하시면 첫 달 사용료를 지원합니다.",
      },
    ],
  },
  {
    id: "class-notice",
    name: "수업 안내",
    tag: "CLASS NOTICE",
    sub: "학부모 대상 · 안내문",
    buttonGrad: "linear-gradient(135deg,#1B2140,#3C4C8A 60%,#5C7BFF)",
    ratio: "9:16",
    scenes: [
      {
        kind: "card", bg: 8, title: "12월 수업 안내", subtitle: "겨울 특강 일정을 확인해 주세요",
        narration: "학부모님, 안녕하세요. 십이월 수업 안내입니다. 겨울 특강 일정을 꼭 확인해 주세요.",
      },
      {
        kind: "card", bg: 4, title: "1월 7일 최종 점검", subtitle: "앱 아이콘 · 업데이트 확인",
        narration: "일월 칠일 최종 점검입니다. 앱 아이콘을 확인하시고 업데이트를 완료해 주세요.",
      },
      {
        kind: "card", bg: 8, title: "앱 다운로드", subtitle: "구글플레이 · 앱스토어",
        narration: "구글 플레이와 앱스토어에서 앱을 설치하시면 알림을 바로 받으실 수 있습니다.",
      },
      {
        kind: "card", bg: 1, title: "궁금한 점은", subtitle: "문의 남겨 주세요",
        narration: "궁금한 점은 문의를 남겨 주시면 빠르게 답변드리겠습니다. 감사합니다.",
      },
    ],
  },
];

export const BRAND_TAGS = PRESETS.reduce((acc, p) => { acc[p.id] = p.tag; return acc; }, {});
