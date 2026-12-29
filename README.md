# 우민 웹사이트

글, 논문, 뉴스를 파일로 넣으면 사이트가 만들어집니다. 서버나 데이터베이스는 없습니다.

## 내 컴퓨터에서 보기

[Node.js](https://nodejs.org) 24를 설치한 뒤, 이 폴더에서 실행합니다.

```bash
npm install
npm run dev
```

`http://localhost:4321`을 열면 보입니다. 파일을 저장하면 화면도 바로 바뀝니다.

## 무엇이 어디에 있나

첫 화면의 computer science를 누르면 프로젝트와 공부 기록이 보입니다. 공부 기록은 아직 없고, 하나라도 넣으면 첫 화면에도 최근 글이 나타납니다.

| 바꿀 내용 | 파일 |
| --- | --- |
| 이름, 이메일, GitHub, LinkedIn, Google Scholar, 관심 분야, 주제 목록 | `site.config.mjs` |
| 연구 | `content/papers.json` |
| 첫 화면의 Highlights | `content/highlights.json` |
| 논문 포스터와 수상 사진 | `content/images/` |
| 이력서 | `content/resume.json` |
| 공부 기록 | `content/computer-science/` |
| 직접 저장한 기사 | `content/news/` |
| 매일 뉴스 달력 | `personal_assistant` 저장소의 `docs/data/`에서 바로 읽음 (주소는 `site.config.mjs`의 `briefings`) |
| 숨은 책장 (맨 아래 이름을 누르면 열림) | `content/shelf.json` |
| 숨은 게임 (Interests의 AI security를 누르면 열림) | `src/scripts/game.ts` |
| 프로젝트 (결과물, Article, Log) | `content/projects/프로젝트이름/` |
| Uno Chess 게임 | 규칙은 `src/scripts/chess/rules.ts`, 문구는 `src/scripts/chess/words.ts`, 상대 엔진은 `public/stockfish/` (스톡피시 19, GPL-3.0) |
| 첫 화면의 큰 문장 | `src/pages/index.astro` |

이메일, GitHub, LinkedIn, Google Scholar는 비워 두면 사이트에 나오지 않습니다.

## 뉴스 저장하기

```bash
npm run new -- news https://example.com/article
```

기사 제목을 읽어서 `content/news/`에 파일을 만듭니다. 제목을 읽지 못하면 주소 뒤에 직접 적습니다.

```bash
npm run new -- news https://example.com/article "기사 제목"
```

만들어진 파일에서 이런 것을 적을 수 있습니다.

- `note`: 나중에 무엇을 확인할지
- `revisit: 2027-01-08`: 다시 볼 날짜. 그날이 되면 목록에 "Time to look again"이라고 나옵니다. 파일에 저장되므로 휴대폰에서도 똑같이 보입니다.
- `auto: true`: 프로그램이 대신 모은 글이라는 표시

`---` 아래에 내용을 쓰면 그 기사에 따로 페이지가 생깁니다. 비워 두면 제목이 원문으로 바로 연결됩니다.

## 공부 기록 쓰기

```bash
npm run new -- post "제목"
```

`content/computer-science/`에 초안이 생깁니다. 다 쓰고 나서 `draft: true` 줄을 지워야 사이트에 올라갑니다.

- `link`: 관련 주소 (선택)
- `kind`: `Study note`, `Paper note`, `Talk`, `Tutorial` 중 하나
- `topics`: `site.config.mjs`의 주제 목록에 있는 것만
- `paper`: 논문의 `id`. 적어 두면 글과 연구 페이지가 서로 연결됩니다.
- `cover`: 대표 이미지. 글 파일 옆에 이미지를 두고 `./image.png`처럼 적습니다.

본문에서 `**굵게**` 표시한 부분은 화면에서 밝게 보입니다.

논문 PDF는 `public/papers/`에 넣고, `papers.json`에 `"pdf": "/papers/파일이름.pdf"`라고 적습니다.

## 프로젝트 올리기

```bash
npm run new -- project "제목"
```

`content/projects/`에 폴더와 `index.md`가 생깁니다. 페이지는 결과물, Article, Log 순서로 나오고, 비어 있는 부분은 나오지 않습니다.

- 결과물: `link`(주소)나 `image`(그림)를 적습니다. Uno Chess처럼 페이지에서 바로 돌아가는 것은 `demo`를 쓰는데, 새로 만들려면 `src/components/Project.astro`에 연결해야 합니다.
- Article: `index.md`의 두 번째 `---` 아래에 씁니다.
- Log: 계속 바뀌는 프로젝트에만 씁니다. 아래처럼 하나씩 추가하면 최신순으로 쌓입니다.

```bash
npm run new -- log uno-chess "제목"
```

프로젝트도 로그도 다 쓰고 나서 `draft: true` 줄을 지워야 사이트에 나옵니다.

## 올리기 전에 확인하기

```bash
npm run check
```

사이트를 만들고 끊어진 내부 링크, 빠진 페이지, 초안이 새어 나갔는지를 확인합니다. 날짜나 주제를 잘못 적으면 어느 파일이 문제인지 알려 주고 멈춥니다.

## 인터넷에 올리기 (GitHub Pages)

저장소는 `WoomKim/WoomKim.github.io`, 사이트 주소는 `https://woomkim.github.io`입니다.

1. GitHub에서 `WoomKim.github.io`라는 이름으로 공개 저장소를 만듭니다. README 같은 파일은 추가하지 않습니다.
2. 저장소의 Settings → Pages → Source에서 GitHub Actions를 고릅니다.
3. 이 폴더에서 아래를 실행합니다.

```bash
git init -b main
git add .
git commit -m "First version"
git remote add origin https://github.com/WoomKim/WoomKim.github.io.git
git push -u origin main
```

그다음부터는 `main`에 올릴 때마다 확인을 거쳐 자동으로 바뀝니다. 확인에서 걸리면 기존 사이트가 그대로 유지됩니다.

## 알아 둘 것

- 글 목록의 Save와 뉴스의 Revisit 버튼은 누른 브라우저에만 저장됩니다. 모든 기기에서 보려면 뉴스 파일에 `revisit`을 적습니다.
- `npm install` 뒤에 보안 경고가 나올 수 있습니다. 사이트를 만드는 도구에 관한 것이고 완성된 사이트에는 들어가지 않습니다. `npm audit fix --force`는 Astro를 예전 버전으로 되돌리니 실행하지 마세요.
- 공개 저장소에서는 `draft: true`인 글도 파일로는 누구나 볼 수 있습니다. 아직 공개하면 안 되는 글은 올리지 마세요.
