import { businessVenueExamples, estimateBusinessVenue } from './businessVenueExamples.ts';

export interface VenueQuote {
  name: string;
  total: number;
  date: string;
  time: string;
  guests: number;
  source?: 'MANUAL' | 'EXAMPLE';
}

export interface Conditions {
  title: string;
  date: string;
  attendees: number;
  unitBudget: number;
  vegetarian: number;
  start: string;
  end: string;
  indoor: boolean;
  meetingPoint?: string;
  visit?: string;
}

export type CompanyVenueChoice = { name: string; venueId?: string; origin: 'direct' | 'recommended' };
export interface Plan {
  conditions: Conditions;
  venue?: VenueQuote;
  place?: CompanyVenueChoice;
  confirmed: boolean;
}

const numberFormat = new Intl.NumberFormat('ko-KR');
export const won = (amount: number) => numberFormat.format(amount) + '원';
const dateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function eventConditions(sample: boolean): Conditions {
  return {
    title: sample ? '부산 고객 방문' : '',
    date: dateFormat.format(new Date(Date.now() + (sample ? 7 : 0) * 86_400_000)),
    attendees: 8, unitBudget: 70_000, vegetarian: sample ? 1 : 0, start: '15:00', end: '20:00', indoor: false,
    meetingPoint: sample ? '해운대역' : '', visit: sample ? '미팅 후 동백섬 해안 산책' : '',
  };
}

export function exampleConfirmedPlan(conditions: Conditions): Plan {
  const venue = businessVenueExamples[0];
  return {
    conditions,
    venue: {
      name: venue.name, total: estimateBusinessVenue(venue, conditions.attendees),
      date: conditions.date, time: '18:00', guests: conditions.attendees, source: 'EXAMPLE',
    },
    confirmed: true,
  };
}

export function mealExpenseForPlan(plan?: Plan) {
  if (!plan) return undefined;
  if (plan.venue) return { name: plan.venue.name, amount: plan.venue.total };
  const place = businessVenueExamples.find(item => item.id === plan.place?.venueId);
  return place && { name: place.name, amount: estimateBusinessVenue(place, plan.conditions.attendees) };
}

export function toMinutes(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function clock(minutes: number) {
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}

function suggestedMealMinutes(conditions: Conditions) {
  const start = toMinutes(conditions.start);
  return start + Math.round((toMinutes(conditions.end) - start) * 0.62 / 5) * 5;
}

export function venueSearch(conditions: Conditions) {
  const validTime = toMinutes(conditions.end) - toMinutes(conditions.start) >= 30;
  return { guests: conditions.attendees, budget: conditions.unitBudget, vegetarian: conditions.vegetarian > 0,
    time: validTime ? clock(suggestedMealMinutes(conditions)) : '', indoor: conditions.indoor };
}

function hasMealTime(conditions: Conditions, minutes: number) {
  return minutes - toMinutes(conditions.start) >= 2 && minutes < toMinutes(conditions.end);
}

export function quoteIssues(quote: VenueQuote, conditions: Conditions) {
  const issues: string[] = [];
  if (quote.date !== conditions.date) issues.push('행사 날짜가 달라요.');
  if (quote.guests !== conditions.attendees) issues.push('참석 인원이 달라요.');
  if (!hasMealTime(conditions, toMinutes(quote.time))) issues.push('집합과 종료 사이에 견적의 식사 시각이 들어가야 해요.');
  return issues;
}

export function sameVenue(first: VenueQuote, second?: VenueQuote) {
  return second && first.name === second.name && first.total === second.total && first.date === second.date
    && first.time === second.time && first.guests === second.guests && (first.source ?? 'EXAMPLE') === (second.source ?? 'EXAMPLE');
}

export function conditionsForQuote(conditions: Conditions, quote: VenueQuote) {
  const minutes = toMinutes(quote.time);
  const fits = hasMealTime(conditions, minutes) && toMinutes(conditions.end) - toMinutes(conditions.start) >= 30;
  return {
    ...conditions, date: quote.date, attendees: quote.guests, vegetarian: Math.min(conditions.vegetarian, quote.guests),
    start: fits ? conditions.start : clock(Math.max(0, minutes - 120)),
    end: fits ? conditions.end : clock(Math.min(1439, minutes + 90)),
  };
}

export function itinerary({ conditions, venue, place }: Plan) {
  const start = toMinutes(conditions.start);
  const duration = toMinutes(conditions.end) - start;
  const visit = conditions.visit || (conditions.indoor ? '실내 미팅' : '미팅 및 이동');
  const meal = venue ? toMinutes(venue.time) : suggestedMealMinutes(conditions);
  const dinnerTime = clock(meal);
  const stops = [
    { time: conditions.start, title: conditions.meetingPoint ? conditions.meetingPoint + ' 집합' : '집합 장소 정하기',
      detail: '집합 장소와 시간을 참석자에게 안내합니다.' },
    { time: clock(Math.min(start + Math.round(duration * 0.15), meal - 1)), title: visit,
      detail: conditions.indoor ? '실내 공간의 이용 가능 시간을 확인합니다.' : '이동 방법을 확인합니다.' },
    { time: dinnerTime, title: venue?.name ?? place?.name ?? '식사 장소 정하기',
      detail: conditions.vegetarian ? '채식 식사 ' + conditions.vegetarian + '인의 준비를 업체에 확인합니다.' : '단체 좌석과 주문 마감 시간을 확인합니다.' },
    { time: conditions.end, title: '행사 종료', detail: '귀가 동선을 안내합니다.' },
  ];
  return { stops, dinnerTime };
}

export function quoteDefaultsForPlan(plan: Plan) {
  const { conditions } = plan;
  return { guests: conditions.attendees, budget: conditions.unitBudget, vegetarian: conditions.vegetarian > 0,
    date: conditions.date, time: itinerary(plan).dinnerTime };
}
