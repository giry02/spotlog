import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, CalendarDays, MapPin, Megaphone, Plus, Ticket, Users } from 'lucide-react';
import { BottomSheet } from '../BottomSheet';
import type { Place } from '../data';
import { publicPlaceRegion } from '../homeDiscovery';
import { getPhotoSource } from '../photoSources';
import { koreaDay, shiftDay } from '../together/discovery';
import { hasLocation } from '../tripPlan';
import { Button, Field } from '../ui';
import { createDemoTravelTours, type TravelTour } from './travelTours';
import {
  isUpcomingTourSession, publishTourPromotion, readTourOperatorState, registerTourDraft,
  TOUR_OPERATOR_CHANGE_EVENT, type TourDraftInput, type TourOperatorState,
} from './tourOperatorStore';
import { hasUnpublishedReportDraft, isTourReportDemo, prepareNextReportTourDraft, tourWorkspaceStorage, tourWorkspaceStorageKey } from './tourReportDemo';
import './tour-operator.css';

type MeetingChoice = TravelTour['meeting'] & {
  id: string;
  region: string;
  area: string;
  image: string;
  photoCredit?: TravelTour['photoCredit'];
};

const exampleMeetingId = 'haeundae-operator-example';
const numberLabel = new Intl.NumberFormat('ko-KR');
const formatPrice = (amount: number) => `${numberLabel.format(amount)}원`;
const errorCopy = (error: unknown) => error instanceof Error ? error.message : '시연 정보를 다시 확인해 주세요.';

function readWorkspace(): { state: TourOperatorState; error: string } {
  try {
    return { state: readTourOperatorState(tourWorkspaceStorage()), error: '' };
  } catch (error) {
    return { state: { listings: [], reservations: [] }, error: errorCopy(error) };
  }
}

function collectMeetings(places: readonly Place[], sampleTour: TravelTour): MeetingChoice[] {
  const sample = { ...sampleTour.meeting, id: exampleMeetingId, region: sampleTour.region, area: sampleTour.area, image: sampleTour.image, photoCredit: sampleTour.photoCredit };
  const seen = new Set([`${sample.name}:${sample.region}`]);
  const publicPlaces = places.flatMap(place => {
    if (place.personal || !place.address.trim() || !hasLocation(place)) return [];
    const region = publicPlaceRegion(place, []);
    const key = `${place.name}:${region}`;
    if (!region || seen.has(key)) return [];
    seen.add(key);
    const source = getPhotoSource(place.image);
    const creditedSource = source?.sourceUrl.startsWith('https://') ? source : undefined;
    return [{
      id: place.id, name: place.name, address: place.address, lat: place.lat, lng: place.lng,
      area: place.area, region, image: creditedSource ? place.image : '',
      ...(creditedSource ? { photoCredit: { label: `${creditedSource.owner} · ${creditedSource.author} · ${creditedSource.license}`, url: creditedSource.sourceUrl } } : {}),
    }];
  });
  return [sample, ...publicPlaces];
}

function TourRegistrationForm({ meetings, onSave }: {
  meetings: readonly MeetingChoice[];
  onSave: (draft: TourDraftInput) => Promise<void>;
}) {
  const form = useId();
  const [draft, setDraft] = useState({
    title: '', operator: '', category: '', description: '', date: '', time: '',
    seats: '', price: '', durationMinutes: '',
  });
  const [region, setRegion] = useState('');
  const [meetingId, setMeetingId] = useState('');
  const [meetingQuery, setMeetingQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const regions = useMemo(() => [...new Set(meetings.map(place => place.region))].sort((a, b) => a.localeCompare(b, 'ko')), [meetings]);
  const query = meetingQuery.trim().normalize('NFKC').toLocaleLowerCase('ko-KR');
  const availableMeetings = meetings.filter(place => place.region === region
    && (place.id === meetingId || `${place.name} ${place.area} ${place.address}`.normalize('NFKC').toLocaleLowerCase('ko-KR').includes(query)));
  const meeting = availableMeetings.find(place => place.id === meetingId);
  const update = (field: keyof typeof draft, value: string) => setDraft(current => ({ ...current, [field]: value }));

  const fillExample = () => {
    setDraft({
      title: '해운대 아침 바다 산책', operator: '파도빛 로컬투어', category: '해안·도보',
      description: '가이드와 해운대 해변에서 만나 동백섬 해안길을 천천히 걷습니다. 바다를 보며 사진을 찍는 90분 코스입니다.',
      date: shiftDay(koreaDay(), 2), time: '10:00', seats: '8', price: '25000', durationMinutes: '90',
    });
    setRegion('부산');
    setMeetingQuery('');
    setMeetingId(exampleMeetingId);
    setError('');
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (!meeting) { setError('공개 장소 목록에서 집결 장소를 선택해 주세요.'); return; }
    const { name, address, lat, lng, area, image, photoCredit } = meeting;
    setSaving(true);
    setError('');
    try {
      await onSave({
        ...draft, area, region, image, photoCredit, meeting: { name, address, lat, lng },
        seats: Number(draft.seats), price: Number(draft.price), durationMinutes: Number(draft.durationMinutes),
      });
    } catch (error) {
      setError(errorCopy(error));
    } finally {
      setSaving(false);
    }
  };

  return <form className="tour-operator-form" onSubmit={submit}>
    <div className="tour-operator-form__intro">
      <span>등록 후 여행 탭에 홍보할 수 있어요.</span>
      <Button variant="secondary" size="compact" onClick={fillExample} disabled={saving}>예시 채우기</Button>
    </div>
    <fieldset disabled={saving}>
      <legend>투어 정보</legend>
      <Field label="투어 이름"><input required maxLength={65} value={draft.title} onChange={event => update('title', event.target.value)} /></Field>
      <Field label="가이드·업체명"><input required maxLength={45} value={draft.operator} onChange={event => update('operator', event.target.value)} /></Field>
      <Field label="투어 종류"><input required maxLength={25} value={draft.category} onChange={event => update('category', event.target.value)} placeholder="해안·도보" /></Field>
      <Field label="투어 소개"><textarea required rows={3} maxLength={400} value={draft.description} onChange={event => update('description', event.target.value)} /></Field>
      <Field label="지역"><select required value={region} onChange={event => { setRegion(event.target.value); setMeetingQuery(''); setMeetingId(''); }}>
        <option value="">지역 선택</option>
        {regions.map(value => <option key={value} value={value}>{value}</option>)}
      </select></Field>
      {region && <Field label="집결 장소 검색"><input type="search" placeholder="장소 이름이나 주소" value={meetingQuery} onChange={event => setMeetingQuery(event.target.value)} /></Field>}
      <Field label="집결 장소">
        <select required aria-describedby={meeting ? `${form}-meeting-address` : undefined}
          value={meetingId} onChange={event => setMeetingId(event.target.value)} disabled={!region}>
          <option value="">{!region ? '지역을 먼저 선택' : !availableMeetings.length ? '검색 결과 없음' : '공개 장소 선택'}</option>
          {availableMeetings.map(place => <option key={place.id} value={place.id}>{place.name} · {place.area}</option>)}
        </select>
      </Field>
      {meeting && <p className="tour-operator-form__address" id={`${form}-meeting-address`}><MapPin size={15} aria-hidden="true" />{meeting.address}</p>}
    </fieldset>
    <fieldset disabled={saving}>
      <legend>예약 받을 일정</legend>
      <div className="tour-operator-form__pair">
        <Field label="투어 날짜"><input type="date" required min={koreaDay()} value={draft.date} onChange={event => update('date', event.target.value)} /></Field>
        <Field label="시작 시간"><input type="time" required value={draft.time} onChange={event => update('time', event.target.value)} /></Field>
      </div>
      <div className="tour-operator-form__pair">
        <Field label="정원 (명)"><input type="number" required min={1} max={100} step={1} inputMode="numeric" value={draft.seats} onChange={event => update('seats', event.target.value)} /></Field>
        <Field label="소요 시간 (분)"><input type="number" required min={1} max={1440} step={1} inputMode="numeric" value={draft.durationMinutes} onChange={event => update('durationMinutes', event.target.value)} /></Field>
      </div>
      <Field label="1인 가격 (원)"><input type="number" required min={0} max={10000000} step={1} inputMode="numeric" value={draft.price} onChange={event => update('price', event.target.value)} /></Field>
    </fieldset>
    {error && <p className="ui-error" role="alert">{error}</p>}
    <Button type="submit" loading={saving}>투어 등록</Button>
  </form>;
}

export default function TravelTourOperator({ places, onTravel }: {
  places: readonly Place[];
  onTravel: () => void;
}) {
  const uid = useId();
  const [workspace, setWorkspace] = useState(readWorkspace);
  const [notice, setNotice] = useState('');
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [promoting, setPromoting] = useState('');
  const [preparing, setPreparing] = useState(false);
  const reportDemo = isTourReportDemo();
  const sample = useMemo(() => createDemoTravelTours()[0], []);
  const meetings = useMemo(() => collectMeetings(places, sample), [places, sample]);
  const { state, error } = workspace;

  useEffect(() => {
    const refresh = () => setWorkspace(readWorkspace());
    const onStorage = (event: StorageEvent) => { if (event.key === tourWorkspaceStorageKey() || event.key === null) refresh(); };
    window.addEventListener('storage', onStorage);
    window.addEventListener(TOUR_OPERATOR_CHANGE_EVENT, refresh);
    if (reportDemo) window.addEventListener('focus', refresh);
    refresh();
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(TOUR_OPERATOR_CHANGE_EVENT, refresh);
      if (reportDemo) window.removeEventListener('focus', refresh);
    };
  }, [reportDemo]);

  const toursById = new Map([[sample.id, sample], ...state.listings.map(({ tour }) => [tour.id, tour] as const)]);
  const reservations = state.reservations.filter(reservation => toursById.has(reservation.tourId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const participants = reservations.reduce((sum, item) => sum + item.partySize, 0);
  const reservationsByTour = new Map<string, number>();
  for (const booking of reservations) {
    reservationsByTour.set(booking.tourId, (reservationsByTour.get(booking.tourId) ?? 0) + booking.partySize);
  }

  const register = async (input: TourDraftInput) => {
    const updated = await registerTourDraft(input, tourWorkspaceStorage());
    setWorkspace({ state: updated, error: '' });
    setRegistrationOpen(false);
    setNotice('투어를 등록했어요. 홍보를 올리면 여행 탭에 표시됩니다.');
  };

  const publish = async (tour: TravelTour) => {
    if (promoting) return;
    setNotice('');
    setPromoting(tour.id);
    try {
      const updated = await publishTourPromotion(tour.id, tourWorkspaceStorage());
      setWorkspace({ state: updated, error: '' });
      setNotice(`${tour.title} 홍보를 여행 탭에 올렸어요.`);
    } catch (error) {
      setWorkspace(current => ({ ...current, error: errorCopy(error) }));
    } finally {
      setPromoting('');
    }
  };

  const prepareNext = async () => {
    if (preparing) return;
    setNotice('');
    setPreparing(true);
    try {
      const updated = await prepareNextReportTourDraft();
      setWorkspace({ state: updated, error: '' });
      setNotice('다음 시연용 투어를 등록했어요. 홍보를 올리면 여행 탭에 표시됩니다.');
    } catch (error) {
      setWorkspace(current => ({ ...current, error: errorCopy(error) }));
    } finally {
      setPreparing(false);
    }
  };

  return <section className="tour-operator" aria-labelledby={`${uid}-operator`}>
    <header className="tour-operator__header">
      <div>
        <p className="tour-operator__meta">업체 시연</p>
        <h2 id={`${uid}-operator`}>가이드·투어 업체</h2>
      </div>
      <Button size="compact" onClick={() => setRegistrationOpen(true)} aria-haspopup="dialog"><Plus size={17} aria-hidden="true" />투어 등록</Button>
    </header>
    <p className="tour-operator__intro">{reportDemo
      ? '예시 투어와 2명이 예약한 내역이 들어 있어요. 미게시 투어로 홍보부터 체험할 수 있습니다.'
      : '투어 등록과 예약 내역은 이 브라우저에 저장됩니다.'}</p>
    {error && <p className="ui-error" role="alert">{error}</p>}
    {notice && <p className="tour-operator__notice" role="status">{notice}</p>}
    <section className="tour-operator__section" aria-labelledby={`${uid}-listings`}>
      <h3 id={`${uid}-listings`}>등록한 투어</h3>
      {reportDemo && !hasUnpublishedReportDraft(state) && <Button variant="secondary" size="compact" loading={preparing} onClick={() => void prepareNext()}>다음 예시 투어 준비</Button>}
      {!state.listings.length ? <p className="tour-operator__empty">등록한 투어가 없어요. 투어 등록에서 예시를 채워 시연할 수 있어요.</p> :
        <ul className="tour-operator__list">{state.listings.map(({ tour, published }) => {
          const session = tour.sessions[0];
          const upcoming = tour.sessions.some(item => isUpcomingTourSession(item));
          const status = !upcoming ? '일정 종료' : published ? '홍보 중' : '등록 완료 · 미게시';
          return <li className="tour-operator__listing" key={tour.id}>
            <div className="tour-operator__listing-top">
              <span className="tour-operator__badge" data-published={published && upcoming}>{status}</span>
              <span className="tour-operator__meta">{formatPrice(tour.price)} / 1인</span>
            </div>
            <strong>{tour.title}</strong>
            <span className="tour-operator__meta">{tour.operator} · {tour.area}</span>
            <p><MapPin size={15} aria-hidden="true"/>{tour.meeting.name}</p>
            <p><CalendarDays size={15} aria-hidden="true"/>{session.date} · {session.time}</p>
            <p><Users size={15} aria-hidden="true"/>{reservationsByTour.get(tour.id) ?? 0}명 예약 / 정원 {session.seats}명</p>
            {upcoming && (published
              ? <Button variant="secondary" size="compact" onClick={onTravel}>여행 탭에서 보기<ArrowRight size={16} aria-hidden="true"/></Button>
              : <Button size="compact" loading={promoting === tour.id} disabled={Boolean(promoting)} onClick={() => void publish(tour)}><Megaphone size={16} aria-hidden="true"/>여행 탭에 홍보 올리기</Button>)}
          </li>;
        })}</ul>}
    </section>
    <section className="tour-operator__section" aria-labelledby={`${uid}-orders`}>
      <h3 id={`${uid}-orders`}>예약·참가 인원</h3>
      <dl className="tour-operator__metrics" aria-live="polite">
        <div><dt><Ticket size={16} aria-hidden="true"/>예약</dt><dd>{numberLabel.format(reservations.length)}건</dd></div>
        <div><dt><Users size={16} aria-hidden="true"/>참가 인원</dt><dd>{numberLabel.format(participants)}명</dd></div>
      </dl>
      {!reservations.length ? <p className="tour-operator__empty">아직 들어온 예약이 없어요. 여행 탭에서 시연 예약을 하면 여기에 표시됩니다.</p> :
        <ul className="tour-operator__list">{reservations.map(booking => {
          const tour = toursById.get(booking.tourId)!;
          return <li className="tour-operator__booking" key={booking.id}>
            <div><strong>{tour.title}</strong><span className="tour-operator__meta">{booking.date} · {booking.time}</span></div>
            <div><strong>{booking.partySize}명</strong><span className="tour-operator__meta">{formatPrice(booking.total)}</span></div>
          </li>;
        })}</ul>}
    </section>
    <Button variant="secondary" onClick={onTravel}>여행 탭으로 이동<ArrowRight size={16} aria-hidden="true"/></Button>
    {registrationOpen && <BottomSheet title="투어 등록" onClose={() => setRegistrationOpen(false)}>
      <TourRegistrationForm meetings={meetings} onSave={register} />
    </BottomSheet>}
  </section>;
}
