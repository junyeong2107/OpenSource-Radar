const reportLabels={daily:"일간",weekly:"주간",monthly:"월간",urgent:"긴급",deep:"심층 기술 분석"};
const ideaLabels={application:"응용",combination:"결합",monetization:"수익화",development:"개발"};
const statusLabels={pending:"검토 대기",review:"검토 중",candidate:"개발 후보",building:"개발 진행",hold:"보류",excluded:"제외"};
const evaluationLabels={technical:"기술적 가치",growth:"신규성·성장",application:"응용",monetization:"수익화",soloFit:"1인 개발 적합성",differentiation:"차별화",licenseMaintenance:"라이선스·유지보수"};
const evaluationWeights={technical:15,growth:15,application:15,monetization:20,soloFit:15,differentiation:10,licenseMaintenance:10};
const evaluationStates={verified:"확인",estimated:"추정",unverified:"미확인"};
const restoreLimit=8_000_000;
const restoreLimitLabel="8 MB(8,000,000바이트)";
const triggers={scheduled:"정기 실행",manual:"수동 실행",unknown:"실행 유형 미확인"};
const publicationLabels={posted:"게시 완료",no_update:"신규 게시 없음",failed:"게시 실패",unknown:"미확인"};
const runLabels={success:"정상",error:"오류",missed:"누락",paused:"중단",resumed:"재개",waiting:"실행 대기"};
const basic={repo:"GitHub 저장소",githubId:"GitHub 저장소 ID",category:"기술 분야",language:"프로그래밍 언어",license:"라이선스",summary:"핵심 기능",firstPublicAt:"최초 공개일",discoveredAt:"발견일",stars:"Star",forks:"Fork",metricsAt:"측정 시각",score:"평가 점수",applicationScore:"응용 가능성 (0~100)",monetizationScore:"수익화 가능성 (0~100)",difficulty:"개발 난이도",verification:"검증 수준"};
const technical={technicalValue:"기술적 가치",coreTechnologies:"핵심 기술",codeStructure:"소스 코드 구조",algorithms:"주요 알고리즘",modules:"재사용 가능한 코드와 모듈",libraries:"외부 라이브러리",performance:"성능과 자원 사용량",security:"보안 및 라이선스 검증",scoreReason:"평가 근거"};
const research={applications:"응용 가능성",combinations:"결합 가능성",monetization:"수익화 방안",competition:"경쟁 프로젝트 및 서비스",developmentPlan:"개발 계획",marketDemand:"시장 수요",differentiation:"차별화 전략",developmentCost:"예상 개발 비용",operatingCost:"예상 운영 비용",revenueModel:"수익 모델",soloFit:"개인 개발 적합성",businessRisk:"사업적 위험",crossDomain:"다른 분야에서의 활용",algorithmReuse:"핵심 알고리즘 응용",featureExpansion:"기능 확장",optimization:"경량화 및 최적화",serviceImprovement:"기존 서비스 개선",productRedesign:"신제품 재설계",koreanMarket:"국내 시장 특화"};

const projectFields={...basic,...technical,...research};

export {basic, evaluationLabels, evaluationStates, evaluationWeights, ideaLabels, projectFields, publicationLabels, reportLabels, research, restoreLimit, restoreLimitLabel, runLabels, statusLabels, technical, triggers};
