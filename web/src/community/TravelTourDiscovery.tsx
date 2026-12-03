import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Check, ChevronRight, ImageOff, MapPin, Star } from 'lucide-react';
import { BottomSheet } from '../BottomSheet';
import type { Journey } from '../data';
import { Button, Field } from '../ui';
import { createDemoTravelTours, type TravelTour, type TravelTourBooking } from './travelTours';
import './travel-tours.css';

export interface TravelToursActions {
  tourTrips?: readonly Journey[];
  onAddTourBooking?: (booking: TravelTourBooking, journeyId?: string) => string | null;
}

const dateLabel = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' });
const moneyLabel = new Intl.NumberFormat('ko-KR');
const tourDate = (date: string) => dateLabel.format(new Date(date + 'T00:00:00Z'));
const price = (amount: number) => moneyLabel.format(amount) + '원';
const normalize = (value: string) => value.normalize('NFKC').trim().toLocaleLowerCase('ko-KR');

function TourPhoto({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)}/>
    : <span className="travel-landing__no-photo" aria-hidden="true"><ImageOff size={22}/></span>;
}

function TourCard({ tour, featured, onOpen }: { tour: TravelTour; featured?: boolean; onOpen: () => void }) {
  const session = tour.sessions.find(item => item.seats > 0);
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

function TourBookingSheet({ tour, tourTrips, onAddTourBooking, onClose }: {
  tour: TravelTour;
  tourTrips: readonly Journey[];
  onAddTourBooking: NonNullable<TravelToursActions['onAddTourBooking']>;
  onClose: () => void;
}) {
  const [sessionId, setSessionId] = useState(tour.sessions.find(session => session.seats > 0)?.id ?? '');
  const [partySize, setPartySize] = useState(1);
  const [booked, setBooked] = useState(false);
  const [targetId, setTargetId] = useState('');
  const [error, setError] = useState('');
  const bookingHeading = useRef<HTMLHeadingElement>(null);
  const session = tour.sessions.find(item => item.id === sessionId);
  const seats = session?.seats ?? 0;
  const compatible = tourTrips.flatMap(journey => {
    const day = journey.days.find(item => item.date === session?.date);
    return journey.isMine && journey.visibility === 'PRIVATE' && !journey.trash && day ? [{ id: journey.id, title: journey.title, day: day.day }] : [];
  });
  const target = compatible.find(journey => journey.id === targetId);

  useLayoutEffect(() => {
    const heading = bookingHeading.current;
    if (booked && heading) {
      heading.closest('.phase-sheet-body')?.scrollTo(0, 0);
      heading.focus({ preventScroll: true });
    }
  }, [booked]);

  const confirm = (event: FormEvent) => {
    event.preventDefault();
    if (!session || partySize < 1 || partySize > seats) return;
    setTargetId(compatible[0]?.id ?? '');
    setBooked(true);
  };
  const addToTrip = (event: FormEvent) => {
    event.preventDefault();
    const result = onAddTourBooking({ tourId: tour.id, sessionId, partySize }, targetId || undefined);
    if (result === null) onClose();
    else setError(result);
  };
  const changeSelection = () => {
    setError('');
    setBooked(false);
  };

  return (
    <BottomSheet title={booked ? '내 여행 일정에 담기' : tour.title} description={tour.operator + ' · ' + tour.area} onClose={onClose}>
      {booked && session ? <form className="tour-booking" onSubmit={addToTrip}>
        <div className="tour-booking__confirmed">
          <h3 ref={bookingHeading} tabIndex={-1}><Check size={18} aria-hidden="true"/>시연 예약 완료</h3>
          <strong>{tour.title}</strong>
          <span>{tourDate(session.date)} {session.time} · {partySize}명 · {price(tour.price * partySize)}</span>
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
        <Button variant="secondary" onClick={changeSelection}>예약 조건 바꾸기</Button>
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
        <section className="tour-booking__review" aria-label="시연 후기">
          <strong><Star size={15} aria-hidden="true"/>{tour.review.score.toFixed(1)} · 시연 후기</strong>
          <p>{tour.review.text} <span>· {tour.review.author}</span></p>
        </section>
        <Field label="예약 날짜와 시간">
          <select value={sessionId} disabled={seats === 0} onChange={event => { setSessionId(event.target.value); setPartySize(1); }}>
            {!sessionId && <option value="" disabled>예약 가능한 날짜 없음</option>}
            {tour.sessions.map(item => <option key={item.id} value={item.id} disabled={item.seats < 1}>
              {tourDate(item.date)} {item.time} · {item.seats > 0 ? '잔여 ' + item.seats + '석' : '마감'}
            </option>)}
          </select>
        </Field>
        {seats > 0 && <Field label="참가 인원">
          <select value={partySize} onChange={event => setPartySize(Number(event.target.value))}>
            {Array.from({ length: seats }, (_, index) => index + 1).map(count => <option key={count} value={count}>{count}명</option>)}
          </select>
        </Field>}
        {seats > 0 && <div className="tour-booking__total" aria-live="polite"><span>예상 비용</span><strong>{price(tour.price * partySize)}</strong></div>}
        <p className="tour-booking__hint">시연 예약은 결제 없이 내 여행에 담을 수 있어요.</p>
        <Button type="submit" disabled={!session || seats === 0}>시연 예약하기<ArrowRight size={17} aria-hidden="true"/></Button>
      </form>}
    </BottomSheet>
  );
}

export function TravelTourDiscovery({ region, query, onMore, tourTrips = [], onAddTourBooking }: TravelToursActions & {
  region: string;
  query: string;
  onMore?: () => void;
}) {
  const heading = useId();
  const [tours] = useState(createDemoTravelTours);
  const [selected, setSelected] = useState<TravelTour | null>(null);
  const search = normalize(query);
  const scope = normalize(region);
  const filtered = tours.filter(tour => (!scope || normalize(tour.region) === scope)
    && (!search || normalize([tour.title, tour.operator, tour.area, tour.category, tour.description].join(' ')).includes(search)));
  const featured = filtered.find(tour => tour.sponsored);
  const rows = filtered.filter(tour => tour !== featured);
  if (!onAddTourBooking || onMore && !filtered.length) return null;
  return (
    <section className="travel-landing__section tour-list" aria-labelledby={heading}>
      <div className="travel-landing__heading">
        <h2 id={heading}>가이드·투어</h2>
        {onMore && <button type="button" onClick={onMore}>투어 더 보기<ChevronRight size={16} aria-hidden="true"/></button>}
      </div>
      <p className="travel-landing__journal-guide">{onMore ? '시연용 투어' : '시연용 투어를 둘러보고 결제 없이 내 여행에 담아보세요.'}</p>
      {featured && <TourCard tour={featured} featured onOpen={() => setSelected(featured)}/>}
      {(!onMore || !featured) && (onMore ? rows.slice(0, 1) : rows).map(tour =>
        <TourCard key={tour.id} tour={tour} onOpen={() => setSelected(tour)}/>)}
      {!filtered.length && <p className="travel-landing__none">이 조건에 맞는 투어가 없어요. 지역이나 검색어를 바꾸어 보세요.</p>}
      {selected && <TourBookingSheet key={selected.id} tour={selected} tourTrips={tourTrips} onAddTourBooking={onAddTourBooking} onClose={() => setSelected(null)}/>}
    </section>
  );
}
