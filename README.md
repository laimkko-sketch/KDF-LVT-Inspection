# KDF LVT Inspection (v1)

KDF 전용 LVT 검사 웹앱. 빌드 없이 정적 파일로 동작하며 GitHub Pages에 그대로 올릴 수 있습니다.

- 접속 비밀번호: 관리자에게 문의 (설정에서 변경, 기기별 저장)
- 데이터: 브라우저 IndexedDB에 저장(사진 포함, 자동 압축). 설정 > 전체 백업/복원으로 기기 간 이동
- 메뉴: 대시보드 / 검사성적서 입력·목록·출력 / 품질 분석(SPC) / 마스터 샘플 / 배합표 작성·관리대장·원자재
- 모든 출력물: KDF 로고 + "KDF 지적자산" 문구 + 워터마크
- 검사자 성명 미입력 시 '검사 완료' 불가 (임시저장은 가능)
- 시스템 > 수정 이력: 사이트에 반영하는 변경이 있으면 js/history.js 의 LOG 맨 위에 날짜와 내용을 한 건 추가

구조: index.html, css/app.css, js/(core, spc, charts, inspection, analysis, master, formula, history, main).js, assets/
