import { useEffect, useRef, useState, type FormEvent } from 'react';
import { businessVenueExamples, businessVenueIssues, estimateBusinessVenue } from './businessVenueExamples';
import { sameVenue, won, type VenueQuote } from './companyEventPlan';
import './group-quote-demo.css';

type Venue = VenueQuote;

type QuoteRequest = {
  date: string;
  time: string;
  guests: number;
  budget: number;
  vegetarian: boolean;
  parking: boolean;
};

export type RequestDefaults = Omit<QuoteRequest, 'parking'>;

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

export default function EnterpriseQuotes({ onSelectVenue, requestDefaults, onOpenCompany, reportSample, savedQuote }: {
  onSelectVenue: (venue: Venue) => boolean | void;
  onOpenCompany: () => void;
  reportSample: boolean;
  savedQuote?: Venue;
  requestDefaults?: RequestDefaults;
}) {
  const [sample, setSample] = useState(() => {
    const initial = quoteRequestSample();
    return requestDefaults ? applyRequestDefaults(initial, requestDefaults) : initial;
  });
  const [request, setRequest] = useState<QuoteRequest | null>(() => reportSample ? sample : null);
  const [selectedId, setSelectedId] = useState('');
  const [confirmed, setConfirmed] = useState<Venue | null>(() => savedQuote ?? null);
  const [inputError, setInputError] = useState('');
  const [appliedDefaults, setAppliedDefaults] = useState(requestDefaults);
  const [appliedQuote, setAppliedQuote] = useState(savedQuote);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const focusNextResults = useRef(false);
  const confirmationHeading = useRef<HTMLHeadingElement>(null);
  const focusConfirmation = useRef(false);

  if (appliedDefaults !== requestDefaults) {
    setAppliedDefaults(requestDefaults);
    if (requestDefaults) {
      const next = applyRequestDefaults(sample, requestDefaults);
      setSample(next);
      setRequest(reportSample ? next : null);
      setSelectedId('');
      setConfirmed(savedQuote ?? null);
    }
  }

  if (savedQuote ? !sameVenue(savedQuote, appliedQuote) : Boolean(appliedQuote)) {
    setAppliedQuote(savedQuote);
    setConfirmed(savedQuote ?? null);
  }

  const quotes = request ? businessVenueExamples.map(venue => ({
    ...venue, total: estimateBusinessVenue(venue, request.guests), unavailable: businessVenueIssues(venue, request),
  })) : [];
  const availableCount = quotes.filter(quote => !quote.unavailable.length).length;
  const selected = quotes.find(quote => quote.id === selectedId && !quote.unavailable.length);

  useEffect(() => {
    if (!request || !focusNextResults.current) return;
    focusNextResults.current = false;
    resultHeading.current?.focus();
  }, [request]);

  useEffect(() => {
    if (confirmed && focusConfirmation.current) {
      focusConfirmation.current = false;
      confirmationHeading.current?.focus();
    }
  }, [confirmed]);

  function requestQuotes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    focusNextResults.current = true;
    setRequest({ ...sample });
    setSelectedId('');
    setConfirmed(null);
  }

  function confirmQuote() {
    if (!selected || !request) return;
    const venue = {
      name: selected.name, total: selected.total, date: request.date, time: request.time, guests: request.guests, source: 'EXAMPLE' as const,
    };
    if (onSelectVenue(venue) !== false) {
      focusConfirmation.current = true;
      setConfirmed(venue);
    }
  }

  function saveManualQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const name = String(fields.get('venueName') ?? '').trim();
    const total = Number(fields.get('venueTotal'));
    const guests = Number(fields.get('venueGuests'));
    if (!name || !Number.isSafeInteger(total) || total < 1 || !Number.isInteger(guests) || guests < 1 || guests > 300) {
      setInputError('업체 이름, 견적 총액과 인원을 확인해 주세요.');
      return;
    }
    const venue = { name, total, guests, source: 'MANUAL' as const,
      date: String(fields.get('venueDate')), time: String(fields.get('venueTime')) };
    if (onSelectVenue(venue) === false) return;
    setInputError('');
    focusConfirmation.current = true;
    setConfirmed(venue);
  }

  const manualDefaults = savedQuote?.source === 'MANUAL' ? savedQuote : undefined;
  const formId = [requestDefaults?.date, requestDefaults?.time, requestDefaults?.guests].join('|');

  return <div className="business-rehearsal group-quote-demo">
    {!reportSample && <form className="business-rehearsal__card" key={formId} onSubmit={saveManualQuote}>
      <h2>직접 받은 견적 입력</h2>
      <p className="business-rehearsal__meta">업체와 확인한 가격을 입력해 행사 예산과 비교하세요.</p>
      <div className="business-rehearsal__fields">
        <label className="company-event-demo__full">업체 이름<input name="venueName" maxLength={80} required defaultValue={manualDefaults?.name}/></label>
        <label className="company-event-demo__full">견적 총액 (원)<input name="venueTotal" type="number" inputMode="numeric" min={1} max={3_000_000_000} step={1} required defaultValue={manualDefaults?.total}/></label>
        <label>이용 날짜<input name="venueDate" type="date" required defaultValue={requestDefaults?.date ?? manualDefaults?.date ?? sample.date}/></label>
        <label>식사 시각<input name="venueTime" type="time" required defaultValue={requestDefaults?.time ?? manualDefaults?.time ?? sample.time}/></label>
        <label>이용 인원<input name="venueGuests" type="number" inputMode="numeric" min={1} max={300} step={1} required defaultValue={requestDefaults?.guests ?? manualDefaults?.guests ?? sample.guests}/></label>
      </div>
      {inputError && <p className="business-rehearsal__status" role="alert">{inputError}</p>}
      <div className="business-rehearsal__actions"><button className="business-rehearsal__button" type="submit">받은 견적 저장</button></div>
    </form>}
    <details className="business-rehearsal__card group-quote-demo__examples" open={reportSample || undefined}>
      <summary>{reportSample ? '단체 요청 조건' : '가상 업체의 견적 예시 비교'}</summary>
      <p className="business-rehearsal__meta">가상의 업체에 대한 가격 예시예요. 실제 견적 요청은 업체에 별도로 문의해 주세요.</p>
    <form onSubmit={requestQuotes}>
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
        <button className="business-rehearsal__button" type="submit">예시 견적 계산</button>
      </div>
    </form>

    {request && <section aria-labelledby="group-quote-results">
      <h2 ref={resultHeading} tabIndex={-1} id="group-quote-results">예시 업체 견적 비교</h2>
      <p className="business-rehearsal__meta">{request.date} {request.time} · {request.guests}명 · 총예산 {won(request.guests * request.budget)}</p>
      {!availableCount && <p className="business-rehearsal__status" role="status">조건에 맞는 견적이 없어요. 예산이나 식사 시각을 바꾼 뒤 다시 비교해 보세요.</p>}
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
        <button className="business-rehearsal__button" type="button" disabled={!selected || confirmed?.source === 'EXAMPLE'} onClick={confirmQuote}>{reportSample ? '선택한 견적 확정' : '선택한 예시 견적 사용'}</button>
      </div>}
    </section>}

    </details>

    {confirmed && <section className="business-rehearsal__card" aria-labelledby="group-quote-confirmation">
      <h2 ref={confirmationHeading} tabIndex={-1} id="group-quote-confirmation">{confirmed.source === 'MANUAL' ? '받은 견적 저장됨' : '예시 견적 선택'}</h2>
      <p role="status">{confirmed.name} · {confirmed.date} {confirmed.time} · {confirmed.guests}명 · 총 {won(confirmed.total)}</p>
      <div className="business-rehearsal__actions">
        <a className="business-rehearsal__button" href="#company-event" onClick={event => { event.preventDefault(); onOpenCompany(); }}>기업 행사로 가져가기</a>
      </div>
    </section>}
  </div>;
}
