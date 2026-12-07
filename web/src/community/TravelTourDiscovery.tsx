import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Check, ChevronRight, ImageOff, MapPin, Star } from 'lucide-react';
import { BottomSheet } from '../BottomSheet';
import type { Journey } from '../data';
import { Button, Field } from '../ui';
import { createDemoTravelTours, type TravelTour, type TravelTourBooking, type TravelTourSession } from './travelTours';
import { isUpcomingTourSession, readTourOperatorState, recordTourReservation, remainingTourSeats, selectPublishedTravelTours,
  TOUR_OPERATOR_CHANGE_EVENT, type TourOperatorState, type TourReservation } from './tourOperatorStore';
import { isTourReportDemo, tourWorkspaceStorage, tourWorkspaceStorageKey } from './tourReportDemo';
import { travelTourStopId } from './travelTourPlacement';
import './travel-tours.css';

export interface TravelToursActions {
  tourTrips?: readonly Journey[];
  onAddTourBooking?: (booking: TravelTourBooking, journeyId?: string) => string | null;
  onOpenTourOperator?: () => void;
}

const dateLabel = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' });
const moneyLabel = new Intl.NumberFormat('ko-KR');
const tourDate = (date: string) => dateLabel.format(new Date(date + 'T00:00:00Z'));
const price = (amount: number) => moneyLabel.format(amount) + '원';
const normalize = (value: string) => value.normalize('NFKC').trim().toLocaleLowerCase('ko-KR');
const availableSeats = (session: TravelTourSession, state: TourOperatorState) =>
  isUpcomingTourSession(session) ? remainingTourSeats(session, state) : 0;

const readTourState = (): TourOperatorState => {
  try { return readTourOperatorState(tourWorkspaceStorage()); }
  catch { return { listings: [], reservations: [] }; }
};

function TourPhoto({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)}/>
    : <span className="travel-landing__no-photo" aria-hidden="true"><ImageOff size={22}/></span>;
}

function TourCard({ tour, featured, state, onOpen }: { tour: TravelTour; featured?: boolean; state: TourOperatorState; onOpen: () => void }) {
  const session = tour.sessions.find(item => availableSeats(item, state) > 0);
  const name = (tour.sponsored ? '광고 · ' : '') + tour.title + ' 투어 상세';
  return (
    <article className={featured ? 'tour-list__feature' : 'travel-landing__place'}>
      <button type="button" aria-haspopup="dialog" aria-label={name} onClick={onOpen}>
        <span className={featured ? 'tour-list__feature-photo' : 'travel-landing__place-photo'}>
          <TourPhoto src={tour.image}/>
          {featured && tour.sponsored && <span className="tour-list__ad">광고</span>}
        </span>
        <span className={featured ? 'tour-list__feature-copy' : 'travel-landing__place-copy'}>
          <small>{!featured && tour.sponsored && '광고 · '}{tour.area} · {tour.category}</small>
          <strong>{tour.title}</strong>
          <small>{tour.operator} · {price(tour.price)} / 1인</small>
          {featured && <small>{session ? <>가까운 일정 {tourDate(session.date)} {session.time}</> : '예약 가능한 날짜 없음'}</small>}
        </span>
        {!featured && <ChevronRight size={17} aria-hidden="true"/>}
      </button>
    </article>
  );
}

function TourBookingSheet({ tour, tourTrips, state, onAddTourBooking, onClose }: {
  tour: TravelTour;
  tourTrips: readonly Journey[];
  state: TourOperatorState;
  onAddTourBooking: NonNullable<TravelToursActions['onAddTourBooking']>;
  onClose: () => void;
}) {
  const [sessionId, setSessionId] = useState(() => tour.sessions.find(session => availableSeats(session, state) > 0
    || state.reservations.some(item => item.tourId === tour.id && item.sessionId === session.id))?.id ?? '');
  const [partySize, setPartySize] = useState(1);
  const [receipt, setReceipt] = useState<TourReservation | null>(null);
  const [saving, setSaving] = useState(false);
  const saveInProgress = useRef(false);
  const [targetId, setTargetId] = useState('');
  const [error, setError] = useState('');
  const bookingHeading = useRef<HTMLHeadingElement>(null);
  const session = tour.sessions.find(item => item.id === sessionId);
  const previousReservation = (id: string) => state.reservations.find(item => item.tourId === tour.id && item.sessionId === id);
  const existing = session && previousReservation(session.id);
  const seats = session ? availableSeats(session, state) : 0;
  const bookingDate = receipt?.date ?? session?.date;
  const stopId = session ? travelTourStopId(tour.id, session.id) : '';
  const compatible = tourTrips.flatMap(journey => {
    const day = journey.days.find(item => item.date === bookingDate);
    if (!journey.isMine || journey.visibility !== 'PRIVATE' || journey.trash || !day) return [];
    return [{ id: journey.id, title: journey.title, day: day.day, containsTour: day.places.some(place => place.id === stopId) }];
  });
  const target = compatible.find(journey => journey.id === targetId);

  useLayoutEffect(() => {
    const heading = bookingHeading.current;
    if (receipt && heading) {
      heading.closest('.phase-sheet-body')?.scrollTo(0, 0);
      heading.focus({ preventScroll: true });
    }
  }, [receipt]);

  const confirm = async (event: FormEvent) => {
    event.preventDefault();
    if (saveInProgress.current || !session || !existing && (partySize < 1 || partySize > seats)) return;
    saveInProgress.current = true;
    setError('');
    setSaving(true);
    try {
      const saved = await recordTourReservation({ tourId: tour.id, sessionId, partySize: existing?.partySize ?? partySize }, createDemoTravelTours(), tourWorkspaceStorage());
      setTargetId(compatible.find(journey => journey.containsTour)?.id ?? compatible[0]?.id ?? '');
      setReceipt(saved);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '시연 예약을 저장하지 못했어요. 다시 시도해 주세요.');
    } finally {
      saveInProgress.current = false;
      setSaving(false);
    }
  };
  const addToTrip = (event: FormEvent) => {
    event.preventDefault();
    if (!receipt) return;
    const result = onAddTourBooking(receipt, targetId || undefined);
    if (result === null) onClose();
    else setError(result);
  };
  const changeSelection = () => {
    setError('');
    setReceipt(null);
  };

  return (
    <BottomSheet title={receipt ? '내 여행 일정에 담기' : tour.title} description={tour.operator + ' · ' + tour.area} onClose={onClose}>
      {receipt ? <form className="tour-booking" onSubmit={addToTrip}>
        <div className="tour-booking__confirmed">
          <h3 ref={bookingHeading} tabIndex={-1}><Check size={18} aria-hidden="true"/>시연 예약 완료</h3>
          <strong>{tour.title}</strong>
          <span>{tourDate(receipt.date)} {receipt.time} · {receipt.partySize}명 · {price(receipt.total)}</span>
          <span>{tour.meeting.name}에서 만나요</span>
        </div>
        {compatible.length > 0 ? <Field label="담을 여행">
          <select value={targetId} onChange={event => { setTargetId(event.target.value); setError(''); }}>
            {compatible.map(journey => <option key={journey.id} value={journey.id}>{journey.title} · DAY {journey.day}</option>)}
            <option value="">새 여행 만들기 · DAY 1</option>
          </select>
        </Field> : <p className="tour-booking__hint">예약 날짜로 새 여행을 만들어 DAY 1에 담아요.</p>}
        {error && <p className="ui-error" role="alert">{error}</p>}
        <Button type="submit" disabled={Boolean(targetId && !target)}>
          <MapPin size={18} aria-hidden="true"/>{target ? 'DAY ' + target.day + '에 담기' : '새 여행에 담기'}
        </Button>
        <Button variant="secondary" onClick={changeSelection}>다른 회차 보기</Button>
      </form> : <form className="tour-booking" onSubmit={confirm}>
        <div className="tour-booking__media"><TourPhoto src={tour.image}/></div>
        {tour.photoCredit && <a className="tour-booking__credit" href={tour.photoCredit.url} target="_blank" rel="noopener noreferrer">{tour.photoCredit.label}</a>}
        <div className="tour-booking__facts">
          <strong>{price(tour.price)} <small>/ 1인</small></strong>
          <span>{tour.category} · {tour.durationMinutes}분{tour.sponsored ? ' · 광고' : ''}</span>
        </div>
        <p>{tour.description}</p>
        <div className="tour-booking__meetup">
          <MapPin size={18} aria-hidden="true"/>
          <div><strong>집결 장소 · {tour.meeting.name}</strong><span>{tour.meeting.address}</span></div>
        </div>
        {tour.review.text && <section className="tour-booking__review" aria-label="시연 후기">
          <strong><Star size={15} aria-hidden="true"/>{tour.review.score.toFixed(1)} · 시연 후기</strong>
          <p>{tour.review.text} <span>· {tour.review.author}</span></p>
        </section>}
        <Field label="예약 날짜와 시간">
          <select aria-label="예약 날짜와 시간" value={sessionId} disabled={saving || !tour.sessions.length} onChange={event => { setSessionId(event.target.value); setPartySize(1); setError(''); }}>
            {!sessionId && <option value="" disabled>예약 가능한 날짜 없음</option>}
            {tour.sessions.map(item => {
              const remaining = availableSeats(item, state);
              const booked = previousReservation(item.id);
              return <option key={item.id} value={item.id} disabled={!booked && remaining < 1}>
                {tourDate(item.date)} {item.time} · {booked ? '예약됨' : remaining > 0 ? '잔여 ' + remaining + '석' : '마감'}
              </option>;
            })}
          </select>
        </Field>
        {!existing && seats > 0 && <Field label="참가 인원">
          <select aria-label="참가 인원" value={partySize} disabled={saving} onChange={event => setPartySize(Number(event.target.value))}>
            {Array.from({ length: seats }, (_, index) => index + 1).map(count => <option key={count} value={count}>{count}명</option>)}
          </select>
        </Field>}
        {existing ? <p className="tour-booking__hint">이 회차는 {existing.partySize}명으로 시연 예약했어요.</p>
          : seats > 0 && <div className="tour-booking__total" aria-live="polite"><span>예상 비용</span><strong>{price(tour.price * partySize)}</strong></div>}
        {error && <p className="ui-error" role="alert">{error}</p>}
        <p className="tour-booking__hint">시연 예약은 결제 없이 내 여행에 담을 수 있어요.</p>
        <Button type="submit" loading={saving} disabled={!session || !existing && (seats === 0 || partySize > seats)}>{existing ? '시연 예약 확인' : '시연 예약하기'}<ArrowRight size={17} aria-hidden="true"/></Button>
      </form>}
    </BottomSheet>
  );
}

export function TravelTourDiscovery({ region, query, onMore, tourTrips = [], onAddTourBooking, onOpenTourOperator }: TravelToursActions & {
  region: string;
  query: string;
  onMore?: () => void;
}) {
  const heading = useId();
  const [state, setState] = useState(readTourState);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const reportDemo = isTourReportDemo();
  const tours = selectPublishedTravelTours(state, createDemoTravelTours()).filter(tour => tour.sessions.some(session => isUpcomingTourSession(session)));
  const selected = tours.find(tour => tour.id === selectedId);
  useEffect(() => {
    const refresh = () => setState(readTourState());
    const onStorage = (event: StorageEvent) => { if (event.key === tourWorkspaceStorageKey() || event.key === null) refresh(); };
    window.addEventListener('storage', onStorage);
    window.addEventListener(TOUR_OPERATOR_CHANGE_EVENT, refresh);
    window.addEventListener('focus', refresh);
    refresh();
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(TOUR_OPERATOR_CHANGE_EVENT, refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  const search = normalize(query);
  const scope = normalize(region);
  const filtered = tours.filter(tour => (!scope || normalize(tour.region) === scope)
    && (!search || normalize([tour.title, tour.operator, tour.area, tour.category, tour.description].join(' ')).includes(search)));
  const firstBookableAd = reportDemo ? filtered.find(tour => tour.sponsored && tour.sessions.some(session =>
    availableSeats(session, state) > 0 && !state.reservations.some(item => item.sessionId === session.id))) : undefined;
  const featured = firstBookableAd ?? filtered.find(tour => tour.sponsored);
  const rows = filtered.filter(tour => tour !== featured);
  if (!onAddTourBooking || onMore && !filtered.length) return null;
  return (
    <section className="travel-landing__section tour-list" aria-labelledby={heading}>
      <div className="travel-landing__heading">
        <h2 id={heading}>가이드·투어</h2>
        {onMore && <button type="button" onClick={onMore}>투어 더 보기<ChevronRight size={16} aria-hidden="true"/></button>}
        {!onMore && onOpenTourOperator && <button type="button" onClick={onOpenTourOperator}>업체 운영<ChevronRight size={16} aria-hidden="true"/></button>}
      </div>
      <p className="travel-landing__journal-guide">{onMore ? '시연용 투어' : '시연용 투어를 둘러보고 결제 없이 내 여행에 담아보세요.'}</p>
      {featured && <TourCard tour={featured} state={state} featured onOpen={() => setSelectedId(featured.id)}/>}
      {(!onMore || !featured) && (onMore ? rows.slice(0, 1) : rows).map(tour =>
        <TourCard key={tour.id} tour={tour} state={state} onOpen={() => setSelectedId(tour.id)}/>)}
      {!filtered.length && <p className="travel-landing__none">이 조건에 맞는 투어가 없어요. 지역이나 검색어를 바꾸어 보세요.</p>}
      {selected && <TourBookingSheet key={selected.id} tour={selected} tourTrips={tourTrips} state={state} onAddTourBooking={onAddTourBooking} onClose={() => setSelectedId(null)}/>}
    </section>
  );
}
