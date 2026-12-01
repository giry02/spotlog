import { useEffect, useRef, useState, type FormEvent } from 'react';
import './group-quote-demo.css';

type Venue = { name: string; total: number; date: string; time: string; guests: number };

type QuoteRequest = {
  date: string;
  time: string;
  guests: number;
  budget: number;
  vegetarian: boolean;
  parking: boolean;
};

type RequestDefaults = Omit<QuoteRequest, 'parking'>;

const venues = [
  {
    id: 'harbor-table', name: '마린 테이블', district: '해운대 · 단체석',
    perGuest: 48000, spaceFee: 0, capacity: 20, vegetarian: true, parking: false,
    opens: '17:00', lastStart: '20:00', included: '코스 요리, 채식 메뉴 요청 가능',
    cancellation: '행사 2일 전까지 무료 취소',
  },
  {
    id: 'bay-room', name: '센텀 다이닝룸', district: '센텀시티 · 독립 공간',
    perGuest: 58000, spaceFee: 60000, capacity: 32, vegetarian: true, parking: true,
    opens: '12:00', lastStart: '20:30', included: '코스 요리, 독립 공간, 채식 메뉴, 2시간 주차',
    cancellation: '행사 3일 전까지 무료 취소',
  },
  {
    id: 'pier-kitchen', name: '수영 포트키친', district: '수영 · 단체석',
    perGuest: 42000, spaceFee: 0, capacity: 12, vegetarian: false, parking: true,
    opens: '11:30', lastStart: '19:30', included: '한식 세트, 1시간 주차',
    cancellation: '행사 1일 전까지 무료 취소',
  },
];

const numberFormat = new Intl.NumberFormat('ko-KR');
const won = (amount: number) => `${numberFormat.format(amount)}원`;
const dateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
});

function quoteRequestSample() {
  return {
    date: dateFormat.format(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
    time: '18:00', guests: 8, budget: 70000, vegetarian: true, parking: false,
  };
}

function applyRequestDefaults(request: QuoteRequest, { date, time, guests, budget, vegetarian }: RequestDefaults) {
  return { date, time, guests, budget, vegetarian, parking: request.parking };
}

function unavailableReasons(venue: typeof venues[number], request: QuoteRequest, total: number) {
  const reasons: string[] = [];
  if (request.guests > venue.capacity) reasons.push(`최대 ${venue.capacity}명`);
  if (request.vegetarian && !venue.vegetarian) reasons.push('채식 메뉴 미제공');
  if (request.parking && !venue.parking) reasons.push('주차 미제공');
  if (request.time < venue.opens || request.time > venue.lastStart) {
    reasons.push(`예약 가능 시각 ${venue.opens}~${venue.lastStart}`);
  }
  if (total > request.guests * request.budget) reasons.push('예산 초과');
  return reasons;
}

export default function GroupQuoteDemo({ onSelectVenue, requestDefaults }: {
  onSelectVenue: (venue: Venue) => void;
  requestDefaults?: RequestDefaults;
}) {
  const [sample, setSample] = useState(() => {
    const initial = quoteRequestSample();
    return requestDefaults ? applyRequestDefaults(initial, requestDefaults) : initial;
  });
  const [request, setRequest] = useState<QuoteRequest | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [confirmed, setConfirmed] = useState<Venue | null>(null);
  const [appliedDefaults, setAppliedDefaults] = useState(requestDefaults);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const confirmationHeading = useRef<HTMLHeadingElement>(null);

  if (appliedDefaults !== requestDefaults) {
    setAppliedDefaults(requestDefaults);
    if (requestDefaults) {
      setSample(applyRequestDefaults(sample, requestDefaults));
      setRequest(null);
      setSelectedId('');
      setConfirmed(null);
    }
  }

  const quotes = request ? venues.map(venue => {
    const total = request.guests * venue.perGuest + venue.spaceFee;
    return { ...venue, total, unavailable: unavailableReasons(venue, request, total) };
  }) : [];
  const availableCount = quotes.filter(quote => !quote.unavailable.length).length;
  const selected = quotes.find(quote => quote.id === selectedId && !quote.unavailable.length);

  useEffect(() => {
    if (request) resultHeading.current?.focus();
  }, [request]);

  useEffect(() => {
    if (confirmed) confirmationHeading.current?.focus();
  }, [confirmed]);

  function requestQuotes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRequest({ ...sample });
    setSelectedId('');
    setConfirmed(null);
  }

  function confirmQuote() {
    if (!selected || !request) return;
    const venue = {
      name: selected.name, total: selected.total, date: request.date, time: request.time, guests: request.guests,
    };
    onSelectVenue(venue);
    setConfirmed(venue);
  }

  return <div className="business-rehearsal group-quote-demo">
    <p className="business-rehearsal__meta">부산 고객 방문 시연용입니다. 가상의 업체와 견적을 비교하며 실제 업체에는 요청을 보내지 않아요.</p>
    <form className="business-rehearsal__card" onSubmit={requestQuotes}>
      <h2>단체 요청 조건</h2>
      <div className="business-rehearsal__fields">
        <label>행사 날짜
          <input type="date" required value={sample.date}
            onChange={event => setSample(current => ({ ...current, date: event.target.value }))}/>
        </label>
        <label>식사 시작 시각
          <input type="time" required value={sample.time}
            onChange={event => setSample(current => ({ ...current, time: event.target.value }))}/>
        </label>
        <label>참석 인원 (명)
          <input type="number" inputMode="numeric" required min={2} max={100} value={sample.guests || ''}
            onChange={event => setSample(current => ({ ...current, guests: Number(event.target.value) }))}/>
        </label>
        <label>1인 예산 (원)
          <input type="number" inputMode="numeric" required min={1} max={10000000} value={sample.budget || ''}
            onChange={event => setSample(current => ({ ...current, budget: Number(event.target.value) }))}/>
        </label>
      </div>
      <fieldset className="group-quote-demo__requirements">
        <legend>필수 조건</legend>
        <label><input type="checkbox" checked={sample.vegetarian}
          onChange={event => setSample(current => ({ ...current, vegetarian: event.target.checked }))}/> 채식 메뉴</label>
        <label><input type="checkbox" checked={sample.parking}
          onChange={event => setSample(current => ({ ...current, parking: event.target.checked }))}/> 주차</label>
      </fieldset>
      <div className="business-rehearsal__actions">
        <button className="business-rehearsal__button" type="submit">견적 요청하기</button>
      </div>
    </form>

    {request && <section aria-labelledby="group-quote-results">
      <h2 ref={resultHeading} tabIndex={-1} id="group-quote-results">업체 견적 비교</h2>
      <p className="business-rehearsal__meta">{request.date} {request.time} · {request.guests}명 · 총예산 {won(request.guests * request.budget)}</p>
      {!availableCount && <p className="business-rehearsal__status" role="status">조건에 맞는 견적이 없어요. 예산이나 식사 시각을 바꾼 뒤 다시 요청해 보세요.</p>}
      <fieldset className="group-quote-demo__results">
        <legend>견적 한 곳 선택</legend>
        {quotes.map(quote => <article className="business-rehearsal__card" key={quote.id}>
          <p className="business-rehearsal__meta">{quote.district}</p>
          <h3>{quote.name}</h3>
          <p><strong>{won(quote.total)}</strong> · 1인 {won(Math.ceil(quote.total / request.guests))}</p>
          {quote.spaceFee > 0 && <p className="business-rehearsal__meta">공간 사용료 {won(quote.spaceFee)} 포함</p>}
          <p className="business-rehearsal__meta">{quote.included} · {quote.cancellation}</p>
          {quote.unavailable.length > 0
            ? <p className="business-rehearsal__meta">요청 조건 미충족 · {quote.unavailable.join(', ')}</p>
            : <label className="group-quote-demo__choice">
                <input type="radio" name="demo-venue-quote" checked={selectedId === quote.id} onChange={() => {
                  setSelectedId(quote.id);
                  setConfirmed(null);
                }}/>
                {quote.name} · {request.time} 선택
              </label>}
        </article>)}
      </fieldset>
      {availableCount > 0 && <div className="business-rehearsal__actions">
        <button className="business-rehearsal__button" type="button" disabled={!selected || Boolean(confirmed)} onClick={confirmQuote}>선택한 견적 확정</button>
      </div>}
    </section>}

    {confirmed && <section className="business-rehearsal__card" aria-labelledby="group-quote-confirmation">
      <h2 ref={confirmationHeading} tabIndex={-1} id="group-quote-confirmation">시연 견적 확정</h2>
      <p role="status">{confirmed.name} · {confirmed.date} {confirmed.time} · {confirmed.guests}명 · 총 {won(confirmed.total)}</p>
      <div className="business-rehearsal__actions">
        <a className="business-rehearsal__button" href="#company-event">기업 행사로 가져가기</a>
      </div>
    </section>}
  </div>;
}
