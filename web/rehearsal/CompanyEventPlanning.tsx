import { useId, useState } from 'react';
import { MapPin, Sparkles } from 'lucide-react';
import { businessVenueExamples, businessVenueIssues, estimateBusinessVenue, type BusinessVenueExample, type BusinessVenueRequest } from './businessVenueExamples';

export type CompanyVenueChoice = { name: string; venueId?: string; origin: 'direct' | 'recommended' };
type VenueSearch = BusinessVenueRequest & { indoor: boolean };
type PlaceMode = 'list' | 'recommend';

const money = new Intl.NumberFormat('ko-KR');
const won = (amount: number) => `${money.format(amount)}원`;

function recommendationBenefits(venue: BusinessVenueExample, search: VenueSearch) {
  const remains = search.guests * search.budget - estimateBusinessVenue(venue, search.guests);
  return [
    `${search.guests}명 단체 좌석 · 최대 ${venue.capacity}명`,
    `예상 식사비를 빼면 전체 행사 예산에서 ${won(remains)}이 남아요.`,
    ...(search.vegetarian ? ['시연 자료에 채식 메뉴가 있어요.'] : []),
    ...(venue.privateRoom ? ['독립 공간에서 식사와 실내 미팅을 이어갈 수 있어요.'] : []),
  ];
}

export function CompanyVenueChooser({ search, choice, onChange }: {
  search: VenueSearch; choice?: CompanyVenueChoice; onChange: (venue?: CompanyVenueChoice) => void;
}) {
  const [mode, setMode] = useState<PlaceMode>();
  const [custom, setCustom] = useState(false);
  const recommendationsId = useId();
  const validSearch = Number.isInteger(search.guests) && search.guests > 0
    && Number.isInteger(search.budget) && search.budget > 0 && Boolean(search.time);
  const recommendations = mode === 'recommend' && validSearch
    ? businessVenueExamples
      .filter(venue => businessVenueIssues(venue, search).length === 0)
      .sort((left, right) => (search.indoor ? Number(right.privateRoom) - Number(left.privateRoom) : 0)
        || estimateBusinessVenue(left, search.guests) - estimateBusinessVenue(right, search.guests))
    : [];

  function chooseVenue(venue: BusinessVenueExample, origin: CompanyVenueChoice['origin']) {
    setCustom(false);
    onChange({ name: venue.name, venueId: venue.id, origin });
  }

  return <section className="company-event-demo__venue-panel" aria-label="행사 장소 선택">
    <h3>행사 장소 <small>선택</small></h3>
    <div className="business-rehearsal__actions company-event-demo__venue-actions" role="group" aria-label="장소 고르는 방법">
      <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" aria-pressed={mode === 'list'} onClick={() => setMode('list')}>
        <MapPin size={16} aria-hidden="true"/>장소 직접 선택
      </button>
      <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" aria-pressed={mode === 'recommend'} aria-controls={recommendationsId} onClick={() => setMode('recommend')}>
        <Sparkles size={16} aria-hidden="true"/>AI 장소 추천
      </button>
    </div>
    {mode === 'list' && <div className="company-event-demo__venue-input">
      <label>장소 목록<select value={custom ? 'custom' : choice?.venueId ?? (choice ? 'custom' : '')} onChange={event => {
        const venue = businessVenueExamples.find(item => item.id === event.target.value);
        if (venue) chooseVenue(venue, 'direct');
        else {
          setCustom(event.target.value === 'custom');
          onChange();
        }
      }}>
        <option value="">장소를 선택해 주세요</option>
        {businessVenueExamples.map(venue => <option key={venue.id} value={venue.id}>{venue.name} · 시연 장소</option>)}
        <option value="custom">다른 장소 이름 직접 입력</option>
      </select></label>
      {(custom || choice && !choice.venueId) && <label>직접 입력할 장소<input type="text" maxLength={80} value={choice?.venueId ? '' : choice?.name ?? ''} onChange={event => onChange({ name: event.target.value, origin: 'direct' })}/></label>}
    </div>}
    <div id={recommendationsId} hidden={mode !== 'recommend'}>
      <p className="business-rehearsal__meta">AI 추천 시연 · 가상 장소의 인원, 예산, 채식, 식사 시각을 비교해요. AI 서버 연결 전에는 등록된 예시 조건을 사용해요.</p>
      {validSearch ? recommendations.length > 0 ? <ul className="company-event-demo__venue-results">
        {recommendations.map(venue => <li key={venue.id}>
          <strong>{venue.name}</strong>
          <p className="business-rehearsal__meta">{venue.district} · 시연 예상 식사비 {won(estimateBusinessVenue(venue, search.guests))}</p>
          <p className="company-event-demo__venue-reason">추천 이유</p>
          <ul>{recommendationBenefits(venue, search).map(benefit => <li key={benefit}>{benefit}</li>)}</ul>
          {!venue.parking && <p className="business-rehearsal__meta">주차 제공 없음</p>}
          <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" aria-label={`${venue.name} 선택`} aria-pressed={choice?.venueId === venue.id} onClick={() => chooseVenue(venue, 'recommended')}>
            {choice?.venueId === venue.id ? '선택됨' : '이 장소 선택'}
          </button>
        </li>)}
      </ul> : <p className="business-rehearsal__status" role="status">조건이 맞는 가상 장소가 없어요. 예산·인원·행사 시간을 바꾸거나 장소를 직접 입력해 보세요.</p>
        : <p className="business-rehearsal__status" role="status">인원, 예산, 시작·종료 시간을 먼저 확인해 주세요.</p>}
    </div>
    {choice?.name.trim() && <div className="company-event-demo__venue-selection">
      <span>선택한 장소 <strong>{choice.name.trim()}</strong></span>
      <button className="company-event-demo__remove" type="button" onClick={() => { setCustom(false); onChange(); }}>선택 취소</button>
    </div>}
  </section>;
}

const sampleChat = [
  { id: 'first', speaker: '지우', text: '처음에는 오후 2시에 해운대역에서 모이는 건 어떨까요?' },
  { id: 'latest', speaker: '민서', text: '고객 도착 시간을 확인했어요. 해운대역 집합은 오후 3시로 변경해서 확정해요.' },
  { id: 'meal', speaker: '지우', text: '식당은 아직 미정이에요. 채식 1인 메뉴와 단체석이 가능한지 제가 확인할게요.' },
  { id: 'material', speaker: '서준', text: '고객용 자료 8부와 발표용 HDMI 어댑터는 제가 챙길게요.' },
  { id: 'weather', speaker: '민서', text: '비가 오면 해안 산책 대신 실내 일정을 알아봐야 해요. 우천 대안은 제가 확인할게요.' },
] as const;

const summaryRows = [
  { id: 'meeting', heading: '결정된 내용', text: '해운대역 오후 3시 집합 확정.', sourceIds: ['latest'] },
  { id: 'previous', heading: '변경된 이전 의견', text: '오후 2시 집합 제안은 오후 3시로 바뀌었어요.', sourceIds: ['first', 'latest'] },
  { id: 'meal', heading: '미정·확인할 내용', text: '식당 미정. 지우가 채식 1인 메뉴와 단체석 가능 여부를 확인해요.', sourceIds: ['meal'], task: '지우 · 채식 1인 메뉴와 단체석 확인' },
  { id: 'weather', heading: '미정·확인할 내용', text: '민서가 비가 올 때의 실내 일정을 확인해요.', sourceIds: ['weather'], task: '민서 · 우천 시 실내 일정 확인' },
  { id: 'material', heading: '준비물·담당자', text: '서준이 고객용 자료 8부와 HDMI 어댑터를 챙겨요.', sourceIds: ['material'], task: '서준 · 고객용 자료 8부와 HDMI 어댑터' },
] as const;
const relatedMessages = (ids: readonly string[]) => sampleChat.filter(message => ids.includes(message.id));

export function CompanyEventDigest() {
  const [open, setOpen] = useState(false);
  const [taskIds, setTaskIds] = useState<string[]>([]);
  const [checked, setChecked] = useState<string[]>([]);
  const contentId = useId();
  const tasks = summaryRows.filter(row => 'task' in row && taskIds.includes(row.id));
  const anyNewTasks = summaryRows.some(row => 'task' in row && !taskIds.includes(row.id));

  return <section className="business-rehearsal__card company-event-demo__digest" aria-label="기업 행사 대화 요약">
    <button className="business-rehearsal__button business-rehearsal__button--secondary company-event-demo__digest-toggle" type="button" aria-controls={contentId} aria-expanded={open} onClick={() => setOpen(!open)}>
      <Sparkles size={16} aria-hidden="true"/>AI 대화 요약 시연
    </button>
    <div id={contentId} hidden={!open}>
      <p className="business-rehearsal__meta">부산 고객 방문의 가상 대화 5건을 정리한 시연 결과예요.</p>
      <details>
        <summary>예시 대화 5건 보기</summary>
        {sampleChat.map(message => <blockquote key={message.id}><strong>{message.speaker}</strong><p>{message.text}</p></blockquote>)}
      </details>
      <ul className="company-event-demo__summary-list" aria-label="대화 요약 결과">
        {summaryRows.map(row => <li key={row.id}>
          <strong>{row.heading}</strong>
          <p>{row.text}</p>
          <details>
            <summary>근거 원문 {row.sourceIds.length}건</summary>
            {relatedMessages(row.sourceIds).map(message => <blockquote key={message.id}><strong>{message.speaker}</strong><p>{message.text}</p></blockquote>)}
          </details>
        </li>)}
      </ul>
      <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" disabled={!anyNewTasks} onClick={() => setTaskIds(summaryRows.filter(row => 'task' in row).map(row => row.id))}>준비 목록에 담기</button>
      {tasks.length > 0 && <fieldset className="company-event-demo__summary-tasks">
        <legend>행사 준비 목록 <span>{checked.length}/{tasks.length} 완료</span></legend>
        {tasks.map(row => 'task' in row && <label key={row.id}><input type="checkbox" checked={checked.includes(row.id)} onChange={event => {
          const complete = event.target.checked;
          setChecked(current => complete ? [...current, row.id] : current.filter(id => id !== row.id));
        }}/>{row.task}</label>)}
      </fieldset>}
    </div>
  </section>;
}
