import { useEffect, useRef, useState } from 'react';
import type { RouteCoordinates, KakaoRoute } from './placeDirections';

type LatLng = object;
type Bounds = { extend: (point: LatLng) => void };
type KakaoMap = { setBounds: (bounds: Bounds, top: number, right: number, bottom: number, left: number) => void };
type KakaoMaps = {
  load: (callback: () => void) => void;
  LatLng: new (lat: number, lng: number) => LatLng;
  LatLngBounds: new () => Bounds;
  Map: new (element: HTMLElement, options: { center: LatLng; level: number; scrollwheel: boolean }) => KakaoMap;
  Polyline: new (options: { map: KakaoMap; path: LatLng[]; strokeWeight: number; strokeColor: string; strokeOpacity: number }) => { setMap: (map: null) => void };
  Marker: new (options: { map: KakaoMap; position: LatLng; title: string }) => { setMap: (map: null) => void };
};
const getMaps = () => (window as Window & { kakao?: { maps?: KakaoMaps } }).kakao?.maps;
let sdk: Promise<KakaoMaps> | undefined;

function loadMaps(key: string): Promise<KakaoMaps> {
  if (sdk) return sdk;
  sdk = new Promise<KakaoMaps>((resolve, reject) => {
    const script = document.createElement('script');
    let settled = false;
    const finish = (maps?: KakaoMaps) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (maps) resolve(maps);
      else {
        script.remove();
        reject(new Error('Kakao Maps unavailable'));
      }
    };
    const initialize = () => {
      const maps = getMaps();
      if (typeof maps?.load !== 'function') { finish(); return; }
      try { maps.load(() => finish(typeof maps.Map === 'function' ? maps : undefined)); }
      catch { finish(); }
    };
    const timeout = window.setTimeout(() => finish(), 10000);
    if (getMaps()?.load) initialize();
    else {
      script.src = `https://dapi.kakao.com/v2/maps/sdk.js?${new URLSearchParams({ appkey: key, autoload: 'false' })}`;
      script.async = true;
      script.onload = initialize;
      script.onerror = () => finish();
      document.head.append(script);
    }
  }).catch(error => { sdk = undefined; throw error; });
  return sdk;
}

export default function KakaoDirectionsMap({ sdkKey, route, origin, destination, en }: {
  sdkKey: string;
  route: KakaoRoute;
  origin: RouteCoordinates;
  destination: RouteCoordinates & { name: string };
  en?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    let cancelled = false;
    let clearMap: (() => void) | undefined;
    loadMaps(sdkKey).then(maps => {
      if (cancelled || !container.current) return;
      const element = container.current;
      const start = new maps.LatLng(origin.lat, origin.lng);
      const end = new maps.LatLng(destination.lat, destination.lng);
      const path = route.geometry.map(([lng, lat]) => new maps.LatLng(lat, lng));
      const map = new maps.Map(element, { center: start, level: 5, scrollwheel: false });
      const line = new maps.Polyline({ map, path, strokeWeight: 6, strokeColor: '#2573ef', strokeOpacity: .9 });
      const from = new maps.Marker({ map, position: start, title: en ? 'Current location' : '현재 위치' });
      const to = new maps.Marker({ map, position: end, title: destination.name });
      clearMap = () => {
        from.setMap(null);
        to.setMap(null);
        line.setMap(null);
        element.replaceChildren();
      };
      const bounds = new maps.LatLngBounds();
      path.forEach(point => bounds.extend(point));
      bounds.extend(start);
      bounds.extend(end);
      map.setBounds(bounds, 34, 34, 34, 34);
      setStatus('ready');
    }).catch(() => { if (!cancelled) setStatus('error'); });
    return () => { cancelled = true; clearMap?.(); };
  }, [sdkKey, route, origin.lat, origin.lng, destination.lat, destination.lng, destination.name, en]);

  const distance = route.distanceMeters < 1000
    ? `${route.distanceMeters.toLocaleString(en ? 'en' : 'ko')} m`
    : `${(route.distanceMeters / 1000).toLocaleString(en ? 'en' : 'ko', { maximumFractionDigits: 1 })} km`;
  const minutes = Math.max(1, Math.ceil(route.durationSeconds / 60));

  return <section className="google-directions-preview" aria-label={en ? 'Kakao route' : '카카오 경로'}>
    <p className="google-directions-result"><strong>{en ? 'KakaoMap' : '카카오맵'}</strong>
      <span>{distance} · {en ? `${minutes} min` : `약 ${minutes}분`}</span></p>
    {status !== 'ready' && <p className="google-directions-note" role="status">{status === 'error'
      ? (en ? 'The map could not be loaded. You can open KakaoMap below.' : '지도를 불러오지 못했어요. 아래에서 카카오맵을 열 수 있어요.')
      : (en ? 'Loading map…' : '지도를 불러오는 중이에요.')}</p>}
    {status !== 'error' && <div ref={container} className="kakao-directions-map" data-kakao-map-state={status} />}
  </section>;
}
