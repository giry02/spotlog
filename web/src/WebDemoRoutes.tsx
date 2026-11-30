import { lazy, Suspense, useState } from 'react';
import { LocateFixed } from 'lucide-react';
import { placeCatalog, type Journey, type JourneyDay, type Place } from './data';
import { DayNavigation } from './DayNavigation';
import GoogleDirectionsButton from './GoogleDirectionsButton';
import { PersonalTrip } from './PersonalTrip';
import { SEOUL_FOREST_ROUTE_DESTINATION, SK_C_ROUTE_ORIGIN } from './directionsDemo';
import ActivityPlacesRoute from './together/ActivityPlacesRoute';
import { createEmptyState } from './together/model';
import './web-demo-routes.css';

const RouteMap = lazy(() => import('./RouteMap'));
const screens = [
  ['route-appointment', '약속'], ['route-travel', '여행'], ['route-days', 'DAY별 지도'],
] as const;
type RouteScene = (typeof screens)[number][0];

const seoulForest = placeCatalog.find(place => place.id === SEOUL_FOREST_ROUTE_DESTINATION.id) ?? SEOUL_FOREST_ROUTE_DESTINATION;
const seongsu = placeCatalog.find(place => place.id === 'seoul-seongsu-yeonbang')!;
const riverside = placeCatalog.find(place => place.id === 'seoul-tukseom-hangang')!;
const demoCatalog = [SK_C_ROUTE_ORIGIN, seoulForest, seongsu, riverside];
const demoViewer = 'route-demo-member';

function day(number: number, places: Place[]): JourneyDay {
  return { day: number, dayId: `route-demo-day-${number}`, date: '', title: `DAY ${number}`, story: '', blocks: [],
    places: places.map((place, index) => ({ ...place, visitId: `route-demo-day-${number}-${index + 1}` })) };
}

const trip: Journey = {
  id: 'route-demo-trip', title: '서울숲과 성수 1박 2일', purpose: 'PLAN', planStage: 'READY',
  region: '서울', dateRange: '', duration: '1박 2일', status: 'PLANNING', visibility: 'PRIVATE',
  cover: seoulForest.image, summary: '', story: '', tags: [], saves: 0, author: '시연 여행자', isMine: true,
  days: [day(1, [SK_C_ROUTE_ORIGIN, seoulForest, seongsu]), day(2, [seongsu, riverside, seoulForest])],
};

const appointmentState = createEmptyState(demoViewer, '시연 여행자');
appointmentState.groups.push({ id: 'route-demo-space', name: '서울숲에서 만나요', kind: 'FRIENDS', region: '서울', introduction: '', cover: '',
  spaceType: 'ACTIVITY', visibility: 'PRIVATE', ownerId: demoViewer, memberIds: [demoViewer], managerIds: [], archived: false, promotionPublished: false });
appointmentState.activities.push({ id: 'route-demo-appointment', groupId: 'route-demo-space', title: '서울숲에서 만나요', kind: 'MEETUP',
  date: '', endDate: '', meetingPoint: seoulForest.name, venuePlaceId: seoulForest.id, description: '', status: 'PLANNED',
  journey: { ...trip, id: 'route-demo-appointment-plan', title: '서울숲에서 만나요', duration: '당일', isMine: false, days: [day(1, [seoulForest, seongsu, riverside])] },
  leadId: demoViewer, editorIds: [], participants: {}, arrivedIds: [], revision: 1 });

function linkTo(scene: RouteScene) {
  const url = new URL(window.location.href);
  url.searchParams.set('routeDemo', 'sk-c');
  url.hash = scene;
  return url.pathname + url.search + url.hash;
}

export default function WebDemoRoutes({ scene }: { scene: RouteScene }) {
  const [activeDay, setActiveDay] = useState(1);
  const [journey, setJourney] = useState(trip);
  const dayToShow = trip.days[activeDay - 1];
  const backToAppointment = () => { window.location.hash = 'route-appointment'; };
  return <div className="web-demo-routes">
    <nav className="web-demo-routes__nav" aria-label="길찾기 시연 화면">
      {screens.map(([id, label]) => <a key={id} href={linkTo(id)} aria-current={scene === id ? 'page' : undefined}>{label}</a>)}
    </nav>
    <div className="web-demo-routes__origin"><LocateFixed size={19} aria-hidden="true"/><div><strong>현재 위치 · SK-C타워</strong><small>시연용 출발지 · 서울 중구 충무로 15</small></div></div>
    {scene === 'route-appointment' && <ActivityPlacesRoute state={appointmentState} userId={demoViewer} groupId="route-demo-space" activityId="route-demo-appointment" places={demoCatalog}/>}
    {scene === 'route-travel' && <>
      <div className="web-demo-routes__quick"><strong>서울숲으로 가는 길</strong><GoogleDirectionsButton place={seoulForest}/></div>
      <PersonalTrip journey={journey} initialDay={1} catalog={demoCatalog} savedPlaces={[]} onBack={backToAppointment}
        onChange={next => { setJourney(next); return true; }} onAddLandmark={() => {}} onCopy={() => {}} onJournal={() => {}} onSaveBusiness={() => false}
        renderMap={(places, selected, onSelect, onResolve) => <Suspense fallback={<p role="status">동선 지도를 불러오는 중…</p>}><RouteMap places={places} selectedVisitId={selected} onSelectVisit={onSelect} onResolveWarning={onResolve}/></Suspense>}/>
    </>}
    {scene === 'route-days' && <section className="web-demo-routes__days" aria-label="DAY별 방문 동선">
      <DayNavigation compact showBack={false} days={trip.days} selectedDay={activeDay} onSelect={setActiveDay} onBack={backToAppointment}/>
      <h2>DAY {activeDay} · {dayToShow.places.length}곳</h2>
      <Suspense fallback={<p role="status">동선 지도를 불러오는 중…</p>}><RouteMap places={dayToShow.places}/></Suspense>
      <ol>{dayToShow.places.map(place => <li key={place.visitId}>{place.name}</li>)}</ol>
    </section>}
  </div>;
}
