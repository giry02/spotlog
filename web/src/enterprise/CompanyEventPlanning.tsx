import { useId, useState } from 'react';
import { MapPin, Sparkles } from 'lucide-react';
import { businessVenueExamples, businessVenueIssues, estimateBusinessVenue, type BusinessVenueExample, type BusinessVenueRequest } from './businessVenueExamples';

import type { CompanyVenueChoice } from './companyEventPlan';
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
        <Sparkles size={16} aria-hidden="true"/>예시 장소 추천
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
      <p className="business-rehearsal__meta">가상 장소의 인원, 예산, 채식, 식사 시각을 기준으로 비교해요.</p>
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
