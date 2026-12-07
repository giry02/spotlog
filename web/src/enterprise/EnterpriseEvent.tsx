import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AppointmentInput } from '../community/platformModel';
import { businessVenueExamples, businessVenueIssues } from './businessVenueExamples';
import { CompanyVenueChooser } from './CompanyEventPlanning';
import { conditionsForQuote, eventConditions, itinerary, quoteIssues, sameVenue, toMinutes, venueSearch, won,
  type CompanyVenueChoice, type Conditions, type Plan, type VenueQuote } from './companyEventPlan';
import './company-event-demo.css';

interface Props {
  reportSample: boolean;
  plan?: Plan;
  quote?: VenueQuote;
  appointmentId?: string;
  onSavePlan: (plan: Plan) => boolean;
  onOpenQuotes: () => void;
  onOpenSettlement: () => void;
  onSaveAppointment?: (input: AppointmentInput) => void;
  onOpenAppointment?: (id: string, view: 'detail' | 'chat') => void;
}

function readConditions(form: HTMLFormElement): Conditions {
  const values = new FormData(form);
  const input = (key: string) => String(values.get(key) ?? '').trim();
  return {
    title: input('title'), date: input('date'), start: input('start'), end: input('end'),
    attendees: Number(values.get('attendees')), unitBudget: Number(values.get('unitBudget')),
    vegetarian: Number(values.get('vegetarian')), indoor: values.has('indoor'),
    meetingPoint: input('meetingPoint'), visit: input('visit'),
  };
}

function sourceLabel(quote: VenueQuote) {
  return quote.source === 'MANUAL' ? '직접 받은 견적' : '예시 견적';
}

export default function EnterpriseEvent({ reportSample, plan, quote, appointmentId, onSavePlan, onOpenQuotes,
  onOpenSettlement, onSaveAppointment, onOpenAppointment }: Props) {
  const [conditions, setConditions] = useState(() => plan?.conditions ?? eventConditions(reportSample));
  const [search, setSearch] = useState(() => venueSearch(conditions));
  const [placeChoice, setPlaceChoice] = useState<CompanyVenueChoice>();
  const [editing, setEditing] = useState(!plan);
  const [guest, setGuest] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const conditionForm = useRef<HTMLFormElement>(null);
  const draftTitle = useRef<HTMLHeadingElement>(null);
  const guestTitle = useRef<HTMLHeadingElement>(null);
  const schedule = plan ? itinerary(plan).stops : [];
  const budget = plan ? plan.conditions.attendees * plan.conditions.unitBudget : 0;
  const newVenue = quote && !sameVenue(quote, plan?.venue) ? quote : undefined;
  const venueIssues = newVenue && plan ? quoteIssues(newVenue, plan.conditions) : [];

  useEffect(() => {
    if (!editing && plan && !plan.confirmed) draftTitle.current?.focus();
  }, [editing, plan]);
  useEffect(() => { if (guest) guestTitle.current?.focus(); }, [guest]);

  function createPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = readConditions(event.currentTarget);
    if (!next.title) { setError('행사 이름을 입력해 주세요.'); return; }
    if (next.vegetarian > next.attendees) { setError('채식 인원은 전체 인원보다 많을 수 없어요.'); return; }
    if (toMinutes(next.end) - toMinutes(next.start) < 30) { setError('종료는 시작보다 최소 30분 뒤로 설정해 주세요.'); return; }
    const place = placeChoice?.name.trim() ? { ...placeChoice, name: placeChoice.name.trim() } : undefined;
    const example = businessVenueExamples.find(item => item.id === place?.venueId);
    if (place?.origin === 'recommended' && (!example || businessVenueIssues(example, venueSearch(next)).length > 0)) {
      setError('선택한 추천 장소가 지금 조건과 맞지 않아요. 다른 장소를 선택하거나 선택을 취소해 주세요.');
      return;
    }
    const venue = [plan?.venue, quote].find(value => value && !quoteIssues(value, next).length && (!place || place.name === value.name));
    if (!onSavePlan({ conditions: next, venue, place, confirmed: false })) return;
    setConditions(next);
    setEditing(false);
    setGuest(false);
    setError('');
    setNotice('');
  }

  function prefillVenue(venue: VenueQuote) {
    const form = conditionForm.current;
    const next = conditionsForQuote(form ? readConditions(form) : plan?.conditions ?? conditions, venue);
    if (form) {
      for (const key of ['date', 'attendees', 'vegetarian', 'start', 'end'] as const) {
        const field = form.elements.namedItem(key);
        if (field instanceof HTMLInputElement) field.value = String(next[key]);
      }
    } else {
      setConditions(next);
      setEditing(true);
    }
    setPlaceChoice(undefined);
    setSearch(venueSearch(next));
    setError('');
    setNotice('견적의 날짜와 인원을 입력했어요. 시간과 나머지 조건을 확인해 주세요.');
  }

  function applyVenue() {
    if (!newVenue || !plan || venueIssues.length) return;
    if (!onSavePlan({ ...plan, venue: newVenue, place: plan.place?.name === newVenue.name ? plan.place : undefined, confirmed: false })) return;
    setGuest(false);
    setNotice(newVenue.name + ' 견적을 일정 초안에 반영했어요.');
  }

  function saveAppointment() {
    if (!plan?.confirmed || !onSaveAppointment) return;
    const notes = schedule.map(stop => stop.time + ' ' + stop.title + ' · ' + stop.detail);
    if (plan.venue) notes.push(sourceLabel(plan.venue) + ' ' + won(plan.venue.total) + ' · 예상 지출');
    onSaveAppointment({ title: plan.conditions.title, date: plan.conditions.date, startTime: plan.conditions.start,
      meetingPoint: plan.conditions.meetingPoint, description: notes.join('\n') });
  }

  async function copyGuestPlan() {
    if (!plan?.confirmed) return;
    const { title, date } = plan.conditions;
    const text = [title, date, ...schedule.map(stop => stop.time + ' ' + stop.title)].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setNotice('손님 안내 문구를 복사했어요.');
    } catch {
      setNotice('복사가 안 되면 안내 문구를 화면에서 선택해 복사해 주세요.');
    }
  }

  return <div className="business-rehearsal company-event-demo">
    {reportSample && <p className="business-rehearsal__meta">부산 고객 방문의 예시 일정이에요. 행사 조건과 견적을 바꾸고 정산을 이어갈 수 있어요.</p>}
    {editing ? <section className="business-rehearsal__card" aria-label="행사 조건">
      <form className="company-event-demo__form" ref={conditionForm} onChange={event => setSearch(venueSearch(readConditions(event.currentTarget)))} onSubmit={createPlan}>
        <h2>행사 조건</h2>
        {newVenue && <div className="company-event-demo__quote">
          <p className="business-rehearsal__meta">{sourceLabel(newVenue)} · {newVenue.name} · {newVenue.date} {newVenue.time} · {newVenue.guests}명</p>
          <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={() => prefillVenue(newVenue)}>견적 조건으로 입력</button>
        </div>}
        <div className="business-rehearsal__fields">
          <label className="company-event-demo__full">행사 이름<input name="title" required maxLength={80} defaultValue={conditions.title}/></label>
          <label className="company-event-demo__full">행사 날짜<input name="date" type="date" required defaultValue={conditions.date}/></label>
          <label>시작 시간<input name="start" type="time" required defaultValue={conditions.start}/></label>
          <label>종료 시간<input name="end" type="time" required defaultValue={conditions.end}/></label>
          <label>참석 인원<input name="attendees" type="number" required min={1} max={300} defaultValue={conditions.attendees}/></label>
          <label>1인 예산<input name="unitBudget" type="number" required min={1} max={10_000_000} step={1} defaultValue={conditions.unitBudget}/></label>
          <label>채식 인원<input name="vegetarian" type="number" required min={0} max={300} defaultValue={conditions.vegetarian}/></label>
          <label className="company-event-demo__check"><input name="indoor" type="checkbox" defaultChecked={conditions.indoor}/>실내 일정 우선</label>
          <label className="company-event-demo__full">집합 장소<input name="meetingPoint" maxLength={120} defaultValue={conditions.meetingPoint}/></label>
          <label className="company-event-demo__full">주요 일정<input name="visit" maxLength={120} placeholder="예. 거래처 미팅" defaultValue={conditions.visit}/></label>
          {!reportSample && <label className="company-event-demo__full">식사 장소<input name="foodPlace" maxLength={80}
            value={placeChoice?.name ?? ''} onChange={event => setPlaceChoice({ name: event.target.value, origin: 'direct' })}/></label>}
        </div>
        {reportSample && <CompanyVenueChooser search={search} choice={placeChoice} onChange={choice => {
          setPlaceChoice(choice);
          setError('');
        }}/>}
        {error && <p className="business-rehearsal__status" role="alert">{error}</p>}
        <div className="business-rehearsal__actions">
          <button className="business-rehearsal__button" type="submit">일정 초안 만들기</button>
          {plan && <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={() => { setEditing(false); setError(''); }}>수정 취소</button>}
        </div>
      </form>
    </section> : plan && <>
      <section className="business-rehearsal__card" aria-label="행사 일정">
        <h2 ref={draftTitle} tabIndex={-1}>{plan.confirmed ? '확정 일정' : '일정 초안'}</h2>
        <p className="business-rehearsal__meta">{plan.conditions.title} · {plan.conditions.date} · {plan.conditions.attendees}명 · 총예산 {won(budget)}</p>
        {plan.venue && <p className="business-rehearsal__status">{sourceLabel(plan.venue)} · {plan.venue.name} · {plan.venue.time} · {won(plan.venue.total)}
          {plan.venue.total > budget && ' · 행사 예산 ' + won(plan.venue.total - budget) + ' 초과'}</p>}
        <ol className="company-event-demo__schedule">
          {schedule.map(stop => <li key={stop.time}><time dateTime={stop.time}>{stop.time}</time><div><strong>{stop.title}</strong><p>{stop.detail}</p></div></li>)}
        </ol>
        {newVenue && <div className="company-event-demo__quote">
          <p className="business-rehearsal__meta">{newVenue.name} 견적 · {newVenue.date} {newVenue.time} · {newVenue.guests}명 · {won(newVenue.total)}</p>
          {venueIssues.length ? <>
            <p className="business-rehearsal__status">{venueIssues.join(' ')} 행사 조건을 먼저 확인해 주세요.</p>
            <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={() => prefillVenue(newVenue)}>견적 조건으로 입력</button>
          </> : <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={applyVenue}>견적을 일정에 반영</button>}
        </div>}
        <div className="business-rehearsal__actions">
          {plan.confirmed ? <button className="business-rehearsal__button" type="button" onClick={() => setGuest(!guest)} aria-expanded={guest}>{guest ? '손님 안내 닫기' : '손님 화면 보기'}</button>
            : <button className="business-rehearsal__button" type="button" onClick={() => { if (onSavePlan({ ...plan, confirmed: true })) setNotice('일정을 확정했어요.'); }}>일정 확정</button>}
          <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={() => {
            setConditions(plan.conditions); setPlaceChoice(plan.place); setSearch(venueSearch(plan.conditions)); setEditing(true); setNotice('');
          }}>조건 수정</button>
          <button type="button" className="business-rehearsal__button business-rehearsal__button--secondary" onClick={onOpenQuotes}>단체 견적 비교</button>
          {plan.confirmed && <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={onOpenSettlement}>행사 정산 열기</button>}
          {onSaveAppointment && plan.confirmed && !appointmentId && <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={saveAppointment}>내 약속에 저장</button>}
          {appointmentId && onOpenAppointment && <>
            <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={() => onOpenAppointment(appointmentId, 'detail')}>내 약속 보기</button>
            <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={() => onOpenAppointment(appointmentId, 'chat')}>약속 대화·AI 요약</button>
          </>}
        </div>
      </section>
      {plan.confirmed && guest && <section className="business-rehearsal__card company-event-demo__guest" aria-label="손님 안내">
        <h2 ref={guestTitle} tabIndex={-1}>손님 안내</h2>
        <p><strong>{plan.conditions.title}</strong> · {plan.conditions.date}</p>
        <ol className="company-event-demo__schedule">
          {schedule.map(stop => <li key={stop.time}><time dateTime={stop.time}>{stop.time}</time><strong>{stop.title}</strong></li>)}
        </ol>
        <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={() => void copyGuestPlan()}>안내 문구 복사</button>
      </section>}
    </>}
    {notice && <p className="business-rehearsal__status" role="status">{notice}</p>}
  </div>;
}
