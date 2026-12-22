// 출처를 확인한 검색 연습용 공개문헌. 각 행의 공보번호를 통해 Google Patents 또는 Europe PMC 원문에 연결한다.
// tags는 이 앱에서만 쓰는 한영 검색 보조어로, 공보 원문의 일부가 아니다.
const PATENT_SAMPLES = [
  {"title":"반사 모듈을 포함하는 카메라 모듈","id":"KR20240151057A","assignee":"삼성전기주식회사","date":"2024-10-17","inventor":"","country":"KR","tags":"카메라 렌즈 광학 모듈 camera lens optics module"},
  {"title":"렌즈 모듈 및 이를 포함하는 카메라 모듈","id":"KR102741440B1","assignee":"삼성전기주식회사","date":"2024-12-10","inventor":"","country":"KR","tags":"카메라 렌즈 광학 모듈 camera lens optics module"},
  {"title":"김치의 현지화 생산을 위한 발효물 제조방법 및 이를 이용한 김치","id":"KR102677947B1","assignee":"(주)농업회사법인 오손도손","date":"2024-06-24","inventor":"김제경","country":"KR","tags":"김치 발효 식품 kimchi fermented food"},
  {"title":"김치 및 이의 제조방법","id":"KR20230147508A","assignee":"박윤경","date":"2023-10-23","inventor":"박윤경","country":"KR","tags":"김치 발효 식품 kimchi fermented food"},
  {"title":"배터리 팩","id":"KR20250079776A","assignee":"주식회사 엘지에너지솔루션","date":"2025-06-04","inventor":"김재상, 최준영, 이영규","country":"KR","tags":"배터리 전지 팩 battery pack"},
  {"title":"배터리 팩","id":"KR20250108560A","assignee":"삼성에스디아이 주식회사","date":"2025-07-15","inventor":"곽노현","country":"KR","tags":"배터리 전지 팩 battery pack"},
  {"title":"반도체 패키지","id":"KR102742639B1","assignee":"삼성전자주식회사","date":"2024-12-16","inventor":"박완호","country":"KR","tags":"반도체 패키지 칩 semiconductor package chip"},
  {"title":"반도체 패키지","id":"KR20240015994A","assignee":"삼성전자주식회사","date":"2024-02-06","inventor":"이종원","country":"KR","tags":"반도체 패키지 칩 semiconductor package chip"},
  {"title":"육가공식품포장용기","id":"KR20250070330A","assignee":"주식회사 한올에프앤비","date":"2025-05-20","inventor":"박민제","country":"KR","tags":"식품 포장 용기 food packaging container"},
  {"title":"음식물 포장용 용기","id":"KR20250030620A","assignee":"주식회사 두레","date":"2025-03-05","inventor":"박종필","country":"KR","tags":"식품 포장 용기 food packaging container"},
  {"title":"인공지능을 활용하여 맞춤형 로봇 모델을 생성하는 방법, 장치, 및 기록 매체","id":"KR102841575B1","assignee":"주식회사 비전스페이스","date":"2025-08-01","inventor":"최원석","country":"KR","tags":"AI 인공지능 로봇 artificial intelligence robot"},
  {"title":"로봇용 인공지능 모델 제공 방법","id":"KR20230009280A","assignee":"주식회사 제타뱅크","date":"2023-01-17","inventor":"최동완","country":"KR","tags":"AI 인공지능 로봇 artificial intelligence robot"},
  {"title":"Mobile zoom using multiple prime cameras","id":"US20240160088A1","assignee":"Apple Inc","date":"2024-05-16","inventor":"Claus Molgaard, Iain A. McAllister","country":"US","tags":"카메라 렌즈 광학 camera lens optics 애플"},
  {"title":"Camera with Folded Optics","id":"US20230229062A1","assignee":"Apple Inc","date":"2023-07-20","inventor":"Alfred N. Mireault, Scott W. Miller","country":"US","tags":"카메라 렌즈 광학 camera lens optics 애플"},
  {"title":"Films for packaging of foodstuffs","id":"EP3822306A1","assignee":"Council for Scientific and Industrial Research CSIR","date":"2021-05-19","inventor":"","country":"EP","tags":"식품 포장 필름 food packaging film"},
  {"title":"Multilayer polymer barrier film for food packaging","id":"EP4019246B1","assignee":"Oerlemans Packaging BV","date":"2025-05-21","inventor":"Patrick Corneel Mathilde Verschaeren, Joan Antonius Adrianus Maria Hanegraaf, Marcus Koen Joannes Maria Van Huijstee","country":"EP","tags":"식품 포장 필름 food packaging film"},
  {"title":"Kimchi and method for producing same","id":"WO2023200051A1","assignee":"박윤경","date":"2023-10-19","inventor":"박윤경","country":"WO","tags":"김치 제조 식품 kimchi food"},
  {"title":"Modular Battery Pack","id":"JP2025520214A","assignee":"LG Energy Solution Ltd","date":"2025-07-01","inventor":"ファン，ソンジュ","country":"JP","tags":"배터리 전지 모듈 팩 battery pack"},
  {"title":"Semiconductor packaging","id":"CN117238859A","assignee":"LG Innotek Co Ltd","date":"2023-12-15","inventor":"","country":"CN","tags":"반도체 패키지 칩 semiconductor chip packaging"},
  {"title":"A chip packaging method","id":"CN113192852B","assignee":"Changsha Xinlei Semiconductor Technology Co ltd","date":"2023-12-15","inventor":"","country":"CN","tags":"반도체 패키지 칩 semiconductor chip packaging"},
  {"title":"Artificial intelligence system trained by robotic process automation system automatically controlling vehicle for user","id":"US20230047697A1","assignee":"Strong Force Tp Portfolio 2022 LLC","date":"2023-02-16","inventor":"Charles Howard Cella","country":"US","tags":"로봇 자동차 자율주행 robot vehicle 인공지능 AI"},
  {"title":"Autonomous Vehicle Compatible Robot","id":"US20220236738A1","assignee":"Uatc LLC","date":"2022-07-28","inventor":"Richard Brian Donnelly","country":"US","tags":"로봇 자동차 자율주행 robot vehicle"},
  {"id":"KR20070062844","title":"METHOD FOR CONTROLLING MOTOR OF KIMCHEE REFRIGERATOR","date":"2007","country":"KR","assignee":"DAEWOO ELECTRONICS CORP","inventor":"EOM YOON DEUK","tags":"김치냉장고 김치 냉장고 모터 제어","origin":"archive"},
];
if (typeof module !== 'undefined') module.exports = PATENT_SAMPLES;
