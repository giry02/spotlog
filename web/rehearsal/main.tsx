const routes: Record<string, { screen: string; view?: string }> = {
  reviews: { screen: 'places-guide', view: 'reviews' },
  ads: { screen: 'places-guide', view: 'places' },
  settlement: { screen: 'activitysettlement-family-past' },
  'route-appointment': { screen: 'activity-family-next' },
  'route-travel': { screen: 'journey-public-busan-coast-day' },
  'route-days': { screen: 'journey-public-busan-oldtown-2days' },
  'company-event': { screen: 'company-event' },
  'group-quotes': { screen: 'group-quotes' },
  'ai-place': { screen: 'places-ai' },
  'ai-group': { screen: 'together-plan-group' },
  'ai-trip': { screen: 'together-plan-trip-draft' },
  'appointment-chat': { screen: 'activitychat-family-next' },
};

const scene = window.location.hash.slice(1);
const oldSearch = new URLSearchParams(window.location.search);
const fixedTravelRoute = scene === 'route-travel' && oldSearch.get('routeDemo') === 'sk-c';
const route = fixedTravelRoute ? { screen: 'recommendation-curation-seoul-halfday' }
  : scene === 'company-event' && oldSearch.get('view') === 'settlement' ? { screen: 'company-settlement' }
  : Object.hasOwn(routes, scene) ? routes[scene] : routes.reviews;
const destination = new URL('../', window.location.href);
destination.searchParams.set('demo', 'report');
if (fixedTravelRoute) destination.searchParams.set('routeDemo', 'sk-c');
if (route.view) destination.searchParams.set('view', route.view);
destination.hash = route.screen;

document.querySelector<HTMLAnchorElement>('#customer-feature')!.href = destination.href;
window.location.replace(destination.href);
