import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft } from 'lucide-react';
import '../src/styles.css';
import './rehearsal.css';

const Places = lazy(() => import('../src/WebDemoPlaces'));
const Settlement = lazy(() => import('../src/WebDemoSettlement'));
const RouteDemo = lazy(() => import('../src/WebDemoRoutes'));
const CompanyEvent = lazy(() => import('./CompanyEventDemo'));
const GroupQuote = lazy(() => import('./GroupQuoteDemo'));

const screens = {
  reviews: { tab: '후기', title: '방문 후기와 답글' },
  ads: { tab: '광고', title: '추천 순위와 업체 광고' },
  settlement: { tab: '영수증·정산', title: '영수증으로 비용 정산' },
  'route-appointment': { tab: '길찾기', title: '약속 길찾기' },
  'route-travel': { tab: '여행', title: '여행 길찾기' },
  'route-days': { tab: 'DAY별 지도', title: '하루씩 보는 이동 동선' },
  'company-event': { tab: '기업 행사', title: '기업 행사 운영' },
  'group-quotes': { tab: '단체 견적', title: '단체 견적 비교' },
};
type Scene = keyof typeof screens;
type QuoteConditions = { date: string; time: string; guests: number; budget: number; vegetarian: boolean };
const primaryScenes = ['reviews', 'ads', 'settlement', 'route-appointment', 'company-event', 'group-quotes'] as const;

function sceneFromHash(): Scene {
  const hash = window.location.hash.slice(1);
  return Object.hasOwn(screens, hash) ? hash as Scene : 'reviews';
}

function isBusinessScene(scene: Scene) {
  return scene === 'company-event' || scene === 'group-quotes';
}

function Rehearsal() {
  const [scene, setScene] = useState(sceneFromHash);
  const [businessStarted, setBusinessStarted] = useState(() => isBusinessScene(scene));
  const [venue, setVenue] = useState<{ name: string; total: number; date: string; time: string; guests: number }>();
  const [quoteDefaults, setQuoteDefaults] = useState<QuoteConditions>();
  const content = useRef<HTMLElement>(null);
  const routeScene = scene === 'route-appointment' || scene === 'route-travel' || scene === 'route-days' ? scene : null;
  const businessScene = isBusinessScene(scene);
  const reportSection = scene === 'company-event' ? 'business' : scene === 'group-quotes' ? 'business-quotes' : 'run';

  useEffect(() => {
    const navigate = () => {
      const next = sceneFromHash();
      setScene(next);
      if (isBusinessScene(next)) setBusinessStarted(true);
      content.current?.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  return <div className="app-shell web-rehearsal">
    <header className="web-rehearsal__header">
      <a href={`../reports/spotinmoim-demo-20261125/#${reportSection}`}><ArrowLeft size={19} aria-hidden="true"/>시연 자료</a>
      <p>스팟인모임</p>
    </header>
    <nav className="web-rehearsal__tabs" aria-label="시연 화면">
      {primaryScenes.map(key =>
        <a key={key} href={key === 'route-appointment' ? '?routeDemo=sk-c#route-appointment' : '#' + key}
          aria-current={(scene === key || key === 'route-appointment' && routeScene) ? 'page' : undefined}>{screens[key].tab}</a>
      )}
    </nav>
    <main className="content web-rehearsal__content" ref={content}>
      <h1>{screens[scene].title}</h1>
      {businessStarted && <div className="business-rehearsal" hidden={!businessScene}>
        <div hidden={scene !== 'company-event'}>
          <Suspense fallback={<p role="status">시연 화면을 불러오는 중…</p>}>
            <CompanyEvent venue={venue} onRequestQuote={setQuoteDefaults}/>
          </Suspense>
        </div>
        <div hidden={scene !== 'group-quotes'}>
          <Suspense fallback={<p role="status">시연 화면을 불러오는 중…</p>}>
            <GroupQuote onSelectVenue={setVenue} requestDefaults={quoteDefaults}/>
          </Suspense>
        </div>
      </div>}
      {!businessScene && <Suspense fallback={<p role="status">시연 화면을 불러오는 중…</p>}>
        {scene === 'reviews' || scene === 'ads' ? <Places key={scene} scene={scene}/>
          : scene === 'settlement' ? <Settlement/> : routeScene && <RouteDemo key={routeScene} scene={routeScene}/>}
      </Suspense>}
    </main>
  </div>;
}

createRoot(document.getElementById('root')!).render(<Rehearsal/>);
