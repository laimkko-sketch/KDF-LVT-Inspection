/* ============================================================
   수정 이력 — 프로그램의 기능·판정 기준을 언제, 무엇을, 어떻게 바꿨는지
   ------------------------------------------------------------
   · 사이트에 반영하는 변경이 있으면 LOG 맨 위에 한 건을 추가한다.
   · date = 사이트에 반영한 날짜(한국 시간), chg = [항목, 이전, 이후]
   · 이 파일은 공개 저장소에 올라가므로 거래처명·단가·비밀번호는 적지 않는다.
   ============================================================ */
(function () {
'use strict';
const { $, $$, esc } = App;

const CAT = { '판정 기준': 'ng', '검사 입력': 'blue', '출력 · 백업': 'violet', '마스터 샘플': 'warn', '배합 · 원자재': 'ok', '시스템': 'gray' };
const LOG = [
  { date: '2026-12-23', cat: '검사 입력', title: '호기 / 설비 이름을 배합표와 통일', desc: '검사성적서 입력 화면에서 배합표와 같은 인라인 설비 이름을 고릅니다. 다른 이름은 직접 입력할 수 있고, 이미 저장된 성적서의 호기 이름은 바꾸지 않았습니다.',
    chg: [['호기 / 설비 목록', '이전 성적서에 입력한 이름', '인라인1호기(아산), 인라인2~4호기(보령)']] },
  { date: '2026-12-23', cat: '시스템', title: '수정 이력 메뉴 추가', desc: '프로그램에서 바뀐 내용을 날짜와 함께 볼 수 있습니다.' },
  { date: '2026-12-23', cat: '판정 기준', title: '저온 Curl 항목 추가', desc: '성적서마다 「성적서 공개」를 선택합니다. 비공개(기본)이면 출력 성적서와 종합판정에서 빠지고, 규격을 벗어나면 앱과 엑셀에만 「내부 NG」로 표시됩니다.',
    chg: [['저온 Curl', '항목 없음', '±0.50 mm']] },
  { date: '2026-12-23', cat: '검사 입력', title: '엑셀처럼 칸 이동', desc: 'Enter는 바로 아래 칸, Tab은 바로 옆 칸으로 이동하고, Shift를 함께 누르면 반대로 이동합니다. 측정값 표, 가열 전·후 입력창, 배합표, 설정의 검사 항목 표에 적용했습니다. 그 밖의 입력 양식에서는 Enter만 바뀌었습니다.' },
  { date: '2026-12-22', cat: '판정 기준', title: '가열치수변화 기준 변경', desc: '0.15% 초과 ~ 0.167%는 합격이지만 「주의」로 표시합니다. 「주의」는 내부 기준이라 출력 성적서에는 나오지 않습니다. 저장된 성적서의 판정도 새 기준으로 다시 계산합니다.',
    chg: [['불합격 기준', '0.15% 초과', '0.167% 초과'], ['주의 기준', '없음', '0.15% 초과']] },
  { date: '2026-12-22', cat: '판정 기준', title: '마모층 공차 변경', desc: '마이너스를 허용하지 않는 거래처는 +0.02 / −0.00 mm로 판정합니다. 해당 거래처는 「설정 · 백업」의 검사 항목 표에서 확인하고 고칠 수 있습니다.',
    chg: [['마모층', '+0.13 / −0.00 mm', '±0.02 mm']] },
  { date: '2026-12-22', cat: '판정 기준', title: 'Heat Curl(변화량) 항목 추가', desc: '가열 후 Curl에서 가열 전 Curl을 뺀 값을 자동 계산합니다. 가열 전 ±0.50 mm, 가열 후 ±2.00 mm 규격도 그대로 함께 판정합니다.',
    chg: [['Heat Curl', '항목 없음', '±2.00 mm']] },
  { date: '2026-12-22', cat: '검사 입력', title: '가열 전·후 입력창 추가', desc: '전·후 측정값을 넣으면 변화율과 변화량을 자동 계산하고, 측정 원본도 함께 저장합니다. 상세 화면, 출력물, 엑셀에도 전·후 값이 나옵니다.',
    chg: [['가열치수변화', '결과값(%) 직접 입력', '가열 전·후 치수 입력'], ['Curl', '표에 전·후 두 줄 입력', '한 칸을 눌러 전·후 입력']] },
  { date: '2026-12-22', cat: '시스템', title: '품질 분석 그래프 오류 수정', desc: '분석 항목을 바꿔도 이전 항목의 그래프가 남아 있던 문제를 고쳤습니다.' },
  { date: '2026-12-11', cat: '배합 · 원자재', title: '배합표 기본 원자재 오류 수정', desc: '예전 형식의 단가표에서 원부자재가 지워지던 문제를 고쳤습니다. 단가표가 비어 있어도 기본 원자재 6종이 항상 표시됩니다.' },
  { date: '2026-12-11', cat: '마스터 샘플', title: '성적서와 마스터 샘플 자동 연결', desc: '제품명, 인쇄지 코드 등으로 맞는 마스터 샘플을 찾아 사진과 함께 보여주고, 정보가 서로 다르면 알려줍니다.' },
  { date: '2026-12-11', cat: '시스템', title: 'PC · 휴대폰 실시간 공유', desc: '인터넷이 끊겨도 기기에 저장했다가 다시 연결되면 자동으로 올립니다.',
    chg: [['데이터 저장', '사용한 기기에만 저장', '클라우드로 모든 기기 공유']] },
  { date: '2026-12-11', cat: '배합 · 원자재', title: '원자재 단가표 엑셀 연동', desc: '단가표의 원부자재를 가져와 대분류, 중분류 순서로 고릅니다. 기본 원자재 구성(재벌 포함)과 「기본값으로 저장」도 추가했습니다.' },
  { date: '2026-12-11', cat: '시스템', title: '앱 설치와 QR 라벨', desc: 'PC와 휴대폰에 앱으로 설치할 수 있고, 마스터 샘플 라벨과 성적서에 QR 코드를 넣었습니다.' },
  { date: '2026-12-11', cat: '출력 · 백업', title: '엑셀 · PDF 백업 추가', desc: '검사 데이터와 관리대장 엑셀, 성적서 일괄 PDF, 품질 분석 자료를 내려받습니다. 기간을 정해 백업한 뒤 삭제할 수도 있습니다.' },
  { date: '2026-12-11', cat: '마스터 샘플', title: '교체 검토 주기를 거래처별로 설정', desc: '거래처별 주기는 「설정 · 백업」의 마스터 샘플 기준에서 확인하고 고칠 수 있습니다.',
    chg: [['교체 검토 주기', '모든 거래처 12개월', '지정 거래처 12개월, 그 외 24개월']] },
  { date: '2026-12-11', cat: '마스터 샘플', title: '마스터 샘플 관리대장 QF-01 양식 적용', desc: '엑셀 가져오기와 내보내기, 대장표 보기, 교체 이력과 상태 표시를 추가했습니다.' },
  { date: '2026-12-11', cat: '판정 기준', title: '가열치수변화를 절대값으로 판정', desc: '줄어든 값과 늘어난 값을 같은 크기로 봅니다. 성적서에 생산담당자 칸도 추가했습니다.',
    chg: [['가열치수변화', '−0.15 ~ +0.15%', '절대값 0.15% 이하']] },
  { date: '2026-12-11', cat: '출력 · 백업', title: '검사성적서를 A4 한 장으로 출력', desc: '사진을 빼고 A4 한 장에 맞췄습니다.' },
  { date: '2026-12-11', cat: '판정 기준', title: 'KDF 성적서 양식(KDF-F-301-F01) 기준으로 검사 항목 개편', desc: '마모층, 비중, 가열 전·후 Curl 항목을 넣고 Lay-Flat, Gap, 중량 항목을 뺐습니다. 두께, 길이, 폭은 3곳, 직각도는 4곳을 측정합니다.',
    chg: [['두께', '±0.127 mm', '+0.13 / −0.10 mm'], ['가열치수변화', '±0.167%', '±0.15%']] },
  { date: '2026-12-11', cat: '시스템', title: 'KDF LVT Inspection 첫 버전', desc: '검사성적서, 품질 분석(SPC), 마스터 샘플, 배합표 관리대장으로 시작했습니다.' },
];

const WD = ['일', '월', '화', '수', '목', '금', '토'];
const dayText = d => { const [y, m, n] = d.split('-').map(Number); return `${y}년 ${m}월 ${n}일 (${WD[new Date(y, m - 1, n).getDay()]})`; };
let cat = '';

const changeRow = ([k, from, to]) => `<div><dt>${esc(k)}</dt><dd><span class="old">${esc(from)}</span><span class="ar">→</span><b>${esc(to)}</b></dd></div>`;
const entry = l => `<div class="hist-i"><div class="hist-c"><span class="pill ${CAT[l.cat]}">${esc(l.cat)}</span></div>
  <div class="hist-b"><b class="hist-t">${esc(l.title)}</b>${l.chg ? `<dl class="hist-d">${l.chg.map(changeRow).join('')}</dl>` : ''}<p>${esc(l.desc)}</p></div></div>`;

function render(view) {
  App.setHeader('수정 이력', '언제, 무엇을, 어떻게 바꿨는지');
  const count = c => LOG.filter(l => !c || l.cat === c).length;
  view.innerHTML = `<div class="filters hist-f" id="hist-f">${['', ...Object.keys(CAT)].map(c => `<button type="button" class="btn sm" data-c="${esc(c)}">${esc(c || '전체')} <small>${count(c)}</small></button>`).join('')}</div><div id="hist"></div>`;
  const draw = () => {
    $$('#hist-f button').forEach(b => { const on = b.dataset.c === cat; b.classList.toggle('pri', on); b.setAttribute('aria-pressed', on); });
    const list = LOG.filter(l => !cat || l.cat === cat);
    $('#hist').innerHTML = [...new Set(list.map(l => l.date))].map(d => {
      const day = list.filter(l => l.date === d);
      return `<div class="card"><div class="card-h"><h3>${dayText(d)}</h3><span class="hint">${day.length}건</span></div>${day.map(entry).join('')}</div>`;
    }).join('');
  };
  $('#hist-f').onclick = e => { const b = e.target.closest('button[data-c]'); if (!b) return; cat = b.dataset.c; draw(); };
  draw();
}
App.routes.history = { nav: 'history', render };
})();
