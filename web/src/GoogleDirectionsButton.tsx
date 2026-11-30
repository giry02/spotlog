import { lazy, Suspense, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { ArrowUpRight, Car, LocateFixed, Navigation, TrainFront, Footprints } from 'lucide-react';
import { BottomSheet, useBottomSheetDetail } from './BottomSheet';
import { discoveryLandmarks, type Place } from './data';
import { isSkCRouteDemo, SEOUL_FOREST_ROUTE_DESTINATION, SK_C_ROUTE_ORIGIN, SK_C_TRANSIT_EMBED } from './directionsDemo';
import { isNativeShell, openExternal } from './nativeBridge';
import { googleDirectionsUrl, kakaoDirectionsUrl, naverDirectionsUrl, type DirectionsPlace, type GoogleTravelMode } from './placeDirections';
import { distanceKm } from './routeData';
import './google-directions.css';

const RouteMap = lazy(() => import('./RouteMap'));
const googleEmbedKey = import.meta.env.VITE_GOOGLE_MAPS_EMBED_KEY?.trim();
const configuredRoadEndpoint = import.meta.env.VITE_ROUTE_ENDPOINT?.trim();
const roadEndpoint = typeof window !== 'undefined' && configuredRoadEndpoint && (() => {
  const origin = window.location.origin;
  if (!configuredRoadEndpoint.startsWith('/api/') && !configuredRoadEndpoint.startsWith(`${origin}/api/`)) return false;
  try {
    const url = new URL(configuredRoadEndpoint, origin);
    return url.origin === origin && url.pathname.startsWith('/api/') && url.pathname.length > '/api/'.length
      && !url.username && !url.password && !url.hash && !url.search;
  } catch { return false; }
})();
const canUseOsmRoads = !configuredRoadEndpoint && !import.meta.env.VITE_NAVER_MAP_CLIENT_ID?.trim();

const modes = [
  { value: 'transit', ko: '대중교통', en: 'Public transit', icon: TrainFront },
  { value: 'driving', ko: '자동차', en: 'Driving', icon: Car },
  { value: 'walking', ko: '도보', en: 'Walking', icon: Footprints },
] as const;

type Props = {
  place: DirectionsPlace;
  className?: string;
  iconOnly?: boolean;
  label?: string;
  en?: boolean;
  beforeLaunch?: () => boolean | void;
};

function routePoint(place: DirectionsPlace, id: string): Place | null {
  const { lat, lng } = place;
  if (place.locationVerified === false || typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)
    || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  return { id, lat, lng, locationVerified: true, name: place.name, address: place.address ?? '', area: place.area ?? '', kind: 'LANDMARK', image: '', description: '', note: '', duration: '' };
}

function DirectionsOptions({ place, en, beforeLaunch }: Pick<Props, 'place' | 'en' | 'beforeLaunch'>) {
  const demo = isSkCRouteDemo(place);
  const requestedDestination = routePoint(place, 'directions-destination');
  const publicDestination = requestedDestination && canUseOsmRoads
    ? discoveryLandmarks.find(candidate => !candidate.personal && candidate.name === requestedDestination.name
      && routePoint(candidate, candidate.id) && distanceKm(candidate, requestedDestination) < .02) ?? null
    : null;
  const destination = demo ? SEOUL_FOREST_ROUTE_DESTINATION : roadEndpoint ? requestedDestination : publicDestination;
  const [mode, setMode] = useState<GoogleTravelMode>('transit');
  const [origin, setOrigin] = useState<Place | null>(demo ? SK_C_ROUTE_ORIGIN : null);
  const [manualOriginId, setManualOriginId] = useState('');
  const [problem, setProblem] = useState('');
  const [locating, setLocating] = useState(false);
  const requestId = useRef(0);
  useEffect(() => () => { requestId.current++; }, []);
  const publicStarts = useMemo(() => {
    if (demo || !destination || (!roadEndpoint && !canUseOsmRoads)) return [];
    const publicPlaces = discoveryLandmarks.filter(candidate => !candidate.personal && routePoint(candidate, candidate.id));
    return publicPlaces.map(candidate => ({ candidate, km: distanceKm(candidate, destination) }))
      .filter(({ km }) => km >= .02 && km <= 50).sort((a, b) => a.km - b.km).slice(0, 12).map(({ candidate }) => candidate);
  }, [demo, destination?.lat, destination?.lng, destination?.name]);

  const chooseMode = (value: GoogleTravelMode) => {
    if (value === mode) return;
    requestId.current++;
    setMode(value);
    setLocating(false);
    setProblem('');
    if (!demo) setOrigin(null);
  };

  const locate = () => {
    if (locating || beforeLaunch?.() === false) return;
    setProblem('');
    if (!navigator.geolocation) {
      setProblem(en ? 'Location is unavailable. You can open an external map.' : '현재 위치를 사용할 수 없어요. 외부 지도로 길찾기할 수 있어요.');
      return;
    }
    const request = ++requestId.current;
    setLocating(true);
    const onError = () => {
      if (request !== requestId.current) return;
      setLocating(false);
      setProblem(en ? 'Check location permissions or use an external map.' : '위치 권한이나 기기 설정을 확인해 주세요. 외부 지도로도 길찾기할 수 있어요.');
    };
    try {
      navigator.geolocation.getCurrentPosition(position => {
        if (request !== requestId.current) return;
        setLocating(false);
        const point = routePoint({ name: en ? 'Current location' : '현재 위치', lat: position.coords.latitude, lng: position.coords.longitude }, 'directions-current-location');
        setOrigin(point);
        if (!point) setProblem(en ? 'Could not determine your location.' : '현재 위치를 확인하지 못했어요.');
      }, onError, { enableHighAccuracy: false, maximumAge: 0, timeout: 10000 });
    } catch { onError(); }
  };

  const handleLaunch = (event: MouseEvent<HTMLAnchorElement>) => {
    if (beforeLaunch?.() === false) {
      event.preventDefault();
    } else if (isNativeShell()) {
      event.preventDefault();
      openExternal(event.currentTarget.href);
    }
  };
  const googleUrl = googleDirectionsUrl(demo ? { name: SEOUL_FOREST_ROUTE_DESTINATION.name, address: SEOUL_FOREST_ROUTE_DESTINATION.address } : place,
    mode, demo ? { name: SK_C_ROUTE_ORIGIN.name, address: SK_C_ROUTE_ORIGIN.address } : undefined)!;
  const kakaoUrl = origin && origin.id !== 'directions-current-location' && destination ? kakaoDirectionsUrl(destination, 'driving', origin) : null;
  const googleDestination = new URL(googleUrl).searchParams.get('destination');
  const transitMap = demo ? SK_C_TRANSIT_EMBED : googleEmbedKey && origin && googleDestination
    ? `https://www.google.com/maps/embed/v1/directions?${new URLSearchParams({ key: googleEmbedKey, origin: `${origin.lat},${origin.lng}`, destination: googleDestination, mode: 'transit', language: en ? 'en' : 'ko' })}`
    : null;
  const isDriving = mode === 'driving';
  const canLocate = !demo && Boolean(mode === 'transit' ? googleEmbedKey && googleDestination : mode === 'driving' && roadEndpoint && destination);
  const showRoad = isDriving && origin && destination;
  const selectedStart = publicStarts.find(candidate => candidate.id === manualOriginId);
  const locationProvider = isDriving ? 'NAVER' : 'Google';

  return <div className="google-directions-options">
    <div className="google-directions-origin">
      <LocateFixed size={19} aria-hidden="true" />
      <span><strong>{demo ? 'SK-C타워' : origin?.name ?? (en ? 'Current location' : '현재 위치')}</strong>
        <small>{demo ? (en ? 'Demo start · 15 Chungmu-ro, Jung-gu, Seoul' : '시연 출발지 · 서울 중구 충무로 15') : en ? 'Starting point' : '출발지'}</small></span>
    </div>
    <div className="google-directions-modes" role="group" aria-label={en ? 'Travel mode' : '이동수단'}>
      {modes.map(({ value, ko, en: english, icon: Icon }) => <button type="button" key={value} aria-pressed={mode === value} onClick={() => chooseMode(value)}>
        <Icon size={17} aria-hidden="true" />{en ? english : ko}
      </button>)}
    </div>

    {canLocate && !origin && <div className="google-directions-setup">
      <p>{en ? `To calculate the route, send your current coordinates and the destination to ${locationProvider}. The app does not save your current coordinates.`
        : `경로 검색을 위해 현재 위치 좌표와 목적지를 ${locationProvider}에 전송해요. 현재 위치 좌표를 앱에 저장하지 않아요.`}</p>
      <button type="button" className="google-directions-primary" onClick={locate} disabled={locating}>{locating ? (en ? 'Finding location…' : '현재 위치 확인 중…') : (en ? 'Use current location' : '현재 위치로 경로 보기')}</button>
    </div>}
    {problem && <p className="google-directions-note" role="status">{problem}</p>}
    {isDriving && !demo && publicStarts.length > 0 && <div className="google-directions-setup">
      <label>{en ? 'Landmark as starting point' : '등록된 장소를 출발지로 선택'}
        <select value={manualOriginId} onChange={event => setManualOriginId(event.currentTarget.value)}>
          <option value="">{en ? 'Choose a place' : '출발 장소 선택'}</option>
          {publicStarts.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name} · {candidate.area}</option>)}
        </select>
      </label>
      <button type="button" className="google-directions-primary" disabled={!selectedStart || locating} onClick={() => {
        if (!selectedStart || beforeLaunch?.() === false) return;
        setProblem('');
        setOrigin(selectedStart);
      }}>{en ? 'Show driving route' : '선택한 출발지에서 길찾기'}</button>
    </div>}

    {mode === 'transit' && transitMap && <section className="google-directions-preview" aria-label={en ? 'Google Maps transit route' : '구글 대중교통 경로'}>
      <iframe title={en ? 'Google Maps transit route' : '구글 지도 대중교통 경로'} src={transitMap} referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>
    </section>}
    {showRoad && <section className="google-directions-preview google-directions-road" aria-label={en ? 'Driving route' : '자동차 도로 경로'}>
      <p className="google-directions-provider">{roadEndpoint ? (en ? 'NAVER road directions' : '네이버 도로 경로') : (en ? 'OSRM road directions' : 'OSRM 도로 경로')}</p>
      <Suspense fallback={<p className="google-directions-note" role="status">{en ? 'Loading road map…' : '도로 지도를 불러오는 중이에요.'}</p>}>
        <RouteMap places={[origin, destination]}/>
      </Suspense>
    </section>}
    {!demo && !canLocate && !showRoad && (mode !== 'driving' || !publicStarts.length) && <p className="google-directions-note">
      {en ? 'In-app directions are unavailable for this mode or destination. Open an external map to continue.' : '이 경로는 앱 안에서 바로 조회할 수 없어요. 아래 지도에서 확인해 주세요.'}
    </p>}
    <div className="google-directions-fallback">
      {isDriving && <p>{en ? 'Google Maps driving directions are limited in South Korea.' : '국내에서는 구글 자동차 경로 제공이 제한돼요.'}</p>}
      <a href={isDriving && kakaoUrl ? kakaoUrl : googleUrl} target="_blank" rel="noopener noreferrer" onClick={handleLaunch}>
        {isDriving && kakaoUrl ? (en ? 'Open KakaoMap driving directions' : '카카오맵에서 자동차 길찾기') : (en ? 'Open Google Maps' : '구글 지도에서 자세히 보기')}
        <ArrowUpRight size={16} aria-hidden="true"/>
      </a>
      {!demo && <a href={naverDirectionsUrl(place)} target="_blank" rel="noopener noreferrer" onClick={handleLaunch}>
        {en ? 'Open NAVER Map' : '네이버 지도에서 찾기'}<ArrowUpRight size={16} aria-hidden="true"/>
      </a>}
    </div>
  </div>;
}

export default function GoogleDirectionsButton({ place, className, iconOnly, label, en, beforeLaunch }: Props) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [inlineOpen, setInlineOpen] = useState(false);
  const openDetail = useBottomSheetDetail();
  if (!googleDirectionsUrl(place, 'transit')) return null;

  const title = en ? 'Directions' : '길찾기';
  const action = label || (en ? 'Directions' : '길찾기');
  const destination = place.name.trim() || place.address?.trim();
  const options = <DirectionsOptions key={googleDirectionsUrl(place)} place={place} en={en} beforeLaunch={beforeLaunch} />;
  return <>
    <button type="button" className={['google-directions-trigger', className].filter(Boolean).join(' ')}
      aria-label={destination ? `${destination} · ${action}` : action} aria-haspopup="dialog" aria-expanded={sheetOpen || inlineOpen}
      title={iconOnly ? action : undefined} onClick={event => {
        if (!openDetail) { setSheetOpen(true); return; }
        if (event.currentTarget.closest('[data-spotlog-sheet-detail]')) { setInlineOpen(value => !value); return; }
        openDetail({ title, description: destination, children: options });
      }}><Navigation size={17} aria-hidden="true" />{!iconOnly && action}</button>
    {inlineOpen && <section className="google-directions-inline" aria-label={title}>{options}</section>}
    {sheetOpen && <BottomSheet title={title} description={destination} onClose={() => setSheetOpen(false)}>{options}</BottomSheet>}
  </>;
}
