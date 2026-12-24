export const site = {
  url: 'https://blog.po24lio.com',
  author: 'Ruo Lee',
  authorKo: '이루오',
  portfolio: 'https://ruo.po24lio.com',
  worldtrip: 'https://backpacking.po24lio.com',
  github: 'https://github.com/comsa33',
  email: 'comsa333@gmail.com',
  title: { ko: '이루오 — 기록', en: 'Ruo Lee — Notes' },
  description: {
    ko: 'AI 엔지니어의 설계 기록. 무엇을 만들었는지가 아니라, 왜 그렇게 정했는지.',
    en: 'Design notes from an AI engineer. Not what was built, but why it was decided that way.',
  },
} as const;

/**
 * Where a first-time reader is sent: who the author is, then two decisions that
 * were the author's own. Slugs; the index shows them under the hero. Three at
 * most, and not simply the newest — those are already at the top of the list.
 */
export const START_HERE = [
  {
    slug: 'two-and-a-half-years-of-agent-platforms',
    why: { ko: '이 글들을 쓴 사람', en: 'who writes these' },
  },
  {
    slug: 'people-are-the-bottleneck',
    why: { ko: '안전장치를 빼기로 한 이유', en: 'why I took a safeguard out' },
  },
  {
    slug: 'measuring-abuse-then-doing-nothing',
    why: { ko: '아무것도 안 하기로 한 이유', en: 'why I decided to do nothing' },
  },
];

export const LANGS = ['ko', 'en'] as const;
export type Lang = (typeof LANGS)[number];

/** Korean keeps the address it has always had; readers are subscribed to it. */
export const feedPath = (lang: Lang) => (lang === 'ko' ? '/rss.xml' : `/${lang}/rss.xml`);

export const t = {
  contents: { ko: '목차', en: 'Contents' },
  backToIndex: { ko: '목록', en: 'Index' },
  minutes: { ko: '분', en: ' min' },
  empty: { ko: '아직 글이 없습니다.', en: 'Nothing here yet.' },
  copy: { ko: '복사', en: 'Copy' },
  nextSection: { ko: '다음 섹션', en: 'Next section' },
  backToTop: { ko: '맨 위로', en: 'Back to top' },
  /* Why a post is offered at the end of another — the label says which rule
     put it there, rather than leaving the reader to guess. */
  /* The word that closes every post. Its full stop is drawn, not typed. */
  theEnd: { ko: '끝', en: 'End' },
  readNext: { ko: '이어서', en: 'Read next' },
  sameTopic: { ko: '같은 토픽', en: 'Same topic' },
  olderPost: { ko: '이전 글', en: 'Older' },
  newerPost: { ko: '다음 글', en: 'Newer' },
  copied: { ko: '복사됨', en: 'Copied' },
  search: { ko: '검색', en: 'Search' },
  found: { ko: '건', en: ' found' },
  noMatch: { ko: '일치하는 글이 없습니다.', en: 'Nothing matches.' },
  startHere: { ko: '처음 오셨다면', en: 'Start here' },
  topics: { ko: '토픽으로 거르기', en: 'Filter by topic' },
  skip: { ko: '본문으로 건너뛰기', en: 'Skip to content' },
  mainNav: { ko: '주 메뉴', en: 'Main' },
  switchLang: { ko: 'Read this page in English', en: '이 페이지를 한국어로 읽기' },
  toggleTheme: { ko: '테마 전환', en: 'Toggle theme' },
  zoom: { ko: '크게 보기', en: 'Enlarge' },
  close: { ko: '닫기', en: 'Close' },
  copyCode: { ko: '코드 복사', en: 'Copy code' },

  /* Labels the diagram kit carries itself, so a post does not have to. */
  structure: { ko: '구조도', en: 'Architecture diagram' },
  structureHint: {
    ko: '노드를 누르거나 가리키면 연결과 설명이 나타납니다.',
    en: 'Tap or point at a node to see its connections and notes.',
  },
  sequence: { ko: '시퀀스 다이어그램', en: 'Sequence diagram' },
  prevStep: { ko: '이전 단계', en: 'Previous step' },
  nextStep: { ko: '다음 단계', en: 'Next step' },
  play: { ko: '재생', en: 'Play' },
  pause: { ko: '멈춤', en: 'Pause' },
  step: { ko: '단계', en: 'Step' },
  shipped: { ko: '채택', en: 'shipped' },
  none: { ko: '없음', en: 'none' },
  pointForName: { ko: '가리키면 이름이 나온다', en: 'point at a tick for its name' },
  caught: { ko: '잡힘', en: 'caught' },
  wronglyMerged: { ko: '잘못 덮어씀', en: 'wrongly overwritten' },
  leftAlone: { ko: '안 건드림', en: 'left alone' },
  route: { ko: '경로', en: 'route' },
  readable: { ko: '읽힘', en: 'readable' },
  unreadable: { ko: '안 읽힘', en: 'not readable' },
  input: { ko: '입력', en: 'Input' },
  output: { ko: '결과', en: 'Output' },
  passed: { ko: '통과', en: 'pass' },
  failed: { ko: '실패', en: 'fail' },

  searchScope: {
    ko: '제목 · 요약 · 토픽 · 태그에서 찾음 · ↑↓ 이동 · esc 지우기',
    en: 'Title · summary · topic · tags · ↑↓ move · esc clear',
  },
  views: { ko: '회', en: ' views' },
  posts: { ko: '편', en: ' posts' },
  axisHint: { ko: '글 하나가 눈금 하나', en: 'One tick per post' },
  portfolio: { ko: '포트폴리오', en: 'Portfolio' },
  worldtrip: { ko: '세계일주', en: 'World Trip' },
  siteLinks: { ko: '사이트 링크', en: 'Site links' },
  today: { ko: '오늘', en: 'today' },
  viewsBasis: {
    ko: 'KST 기준 · 오늘 00:00부터 · 한 사람 하루 1회',
    en: 'KST · since 00:00 today · one per person per day',
  },
} as const;
