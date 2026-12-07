import haeundaeNight from '../../../assets/spotlog/busan-haeundae-blue-hour.webp';
import gukjeMarket from '../../../assets/spotlog/public-tourism/busan-gukje.png';
import huinnyeoul from '../../../assets/spotlog/busan-business/public-busan-huinnyeoul-metadata006339.webp';
import hyeopjae from '../../../assets/spotlog/jeju-hyeopjae-tidepool.webp';
import seoulForest from '../../../assets/spotlog/seoul-forest-evening.webp';
import { koreaDay, shiftDay } from '../together/discovery.ts';
import { isUpcomingTourSession } from './tourOperatorStore.ts';

export interface TravelTourSession {
  id: string;
  date: string;
  time: string;
  seats: number;
}

export interface TravelTour {
  id: string;
  title: string;
  operator: string;
  area: string;
  region: string;
  category: string;
  description: string;
  image: string;
  price: number;
  durationMinutes: number;
  sponsored: boolean;
  meeting: { name: string; address: string; lat: number; lng: number };
  photoCredit?: { label: string; url: string };
  review: { author: string; score: number; text: string };
  sessions: readonly TravelTourSession[];
}

export interface TravelTourBooking {
  tourId: string;
  sessionId: string;
  partySize: number;
}

interface TourSchedule {
  weekdays: readonly number[];
  time: string;
  seats: number;
}

// Operators, offers, availability and reviews are fictional demonstration data.
const tourDefinitions: ReadonlyArray<Omit<TravelTour, 'sessions'> & { schedule: TourSchedule }> = [
  {
    id: 'busan-haeundae-night',
    title: '부산 해운대 야경 산책',
    operator: '파도빛 로컬투어',
    area: '부산 해운대',
    region: '부산',
    category: '야경·도보',
    description: '해운대해수욕장에서 만나 동백섬 해안길과 마린시티 전망을 잇는 저녁 산책입니다. 가이드와 함께 사진 찍기 좋은 지점에서 쉬어 가며, 왕복으로 약 2.5km를 걷습니다.',
    image: haeundaeNight,
    price: 29000,
    durationMinutes: 100,
    sponsored: true,
    meeting: { name: '해운대해수욕장', address: '부산 해운대구 해운대해변로 226', lat: 35.1590004, lng: 129.1600037 },
    review: { author: '수진', score: 5, text: '해변을 지나 동백섬에서 다시 보는 야경이 좋았어요. 사진 찍는 동안 서두르지 않아서 일행과 걷기 편했어요.' },
    schedule: { weekdays: [3, 5, 6], time: '18:30', seats: 8 },
  },
  {
    id: 'busan-nampo-market',
    title: '부산 남포동 시장 먹거리 투어',
    operator: '골목한입 로컬가이드',
    area: '부산 중구',
    region: '부산',
    category: '시장·먹거리',
    description: '자갈치시장과 국제시장에 얽힌 이야기를 듣고 남포동 골목을 걷습니다. 간식 두 가지를 맛보는 소규모 도보 코스입니다.',
    image: gukjeMarket,
    price: 36000,
    durationMinutes: 120,
    sponsored: false,
    meeting: { name: '자갈치시장', address: '부산 중구 자갈치해안로 52', lat: 35.0966988, lng: 129.0310059 },
    photoCredit: { label: '부산광역시·부산관광공사 / 써머트리·이음미디어 / 공공누리 제1유형', url: 'https://visitbusan.net/archive/dataSearch/view.nm?dataSid=METADATA004398' },
    review: { author: '현우', score: 5, text: '시장의 이야기를 들으니 간판부터 다르게 보였어요. 짧은 부산 일정에서 먹거리와 구경을 한 번에 할 수 있었어요.' },
    schedule: { weekdays: [2, 4, 6], time: '11:00', seats: 6 },
  },
  {
    id: 'busan-yeongdo-photo',
    title: '영도 흰여울 바다 사진 산책',
    operator: '영도한컷 여행작업실',
    area: '부산 영도',
    region: '부산',
    category: '사진·해안',
    description: '흰여울문화마을의 공개 관람길에서 항구와 바다를 찍어 봅니다. 휴대폰으로도 참여할 수 있으며 계단과 경사가 있는 약 1.5km 코스입니다.',
    image: huinnyeoul,
    price: 25000,
    durationMinutes: 90,
    sponsored: false,
    meeting: { name: '흰여울문화마을', address: '부산 영도구 흰여울길', lat: 35.078865, lng: 129.04428 },
    photoCredit: { label: '부산광역시 / 정을호 / 공공누리 제1유형', url: 'https://visitbusan.net/archive/dataSearch/view.nm?dataSid=METADATA006339' },
    review: { author: '다은', score: 4.8, text: '가이드가 빛이 드는 시간을 잘 알려줬어요. 계단을 오를 때는 중간중간 쉬어 가서 좋았어요.' },
    schedule: { weekdays: [3, 5, 0], time: '15:00', seats: 6 },
  },
  {
    id: 'jeju-hyeopjae-walk',
    title: '제주 협재 바다와 돌담 산책',
    operator: '한림바당 가이드',
    area: '제주 한림',
    region: '제주',
    category: '자연·도보',
    description: '협재해수욕장에서 물빛과 비양도를 바라보고, 마을 돌담길을 천천히 걷습니다. 제주 지형과 마을 이야기를 곁들인 약 2km 코스입니다.',
    image: hyeopjae,
    price: 27000,
    durationMinutes: 100,
    sponsored: false,
    meeting: { name: '협재해수욕장', address: '제주 제주시 한림읍 협재리 2497-1', lat: 33.3938, lng: 126.2397 },
    review: { author: '은정', score: 5, text: '부모님과 함께 걷기에 속도가 여유로웠어요. 바다만 보고 돌아올 때와는 다른 여행이었어요.' },
    schedule: { weekdays: [2, 4, 6], time: '16:00', seats: 10 },
  },
  {
    id: 'seoul-seongsu-walk',
    title: '서울숲에서 성수 골목까지',
    operator: '서울천천히 도보여행',
    area: '서울 성동',
    region: '서울',
    category: '도시·건축',
    description: '서울숲에서 성수 골목으로 걸으며 오래된 공장과 새로 문을 연 공간을 살펴봅니다. 걷는 중간에 쉬는 시간을 둔 약 2km 코스입니다.',
    image: seoulForest,
    price: 22000,
    durationMinutes: 90,
    sponsored: false,
    meeting: { name: '서울숲', address: '서울 성동구 뚝섬로 273', lat: 37.5444, lng: 127.0374 },
    review: { author: '민규', score: 4.7, text: '많이 다니던 성수인데 공장 골목의 흔적은 처음 봤어요. 다음 약속 장소를 고르기에도 좋았어요.' },
    schedule: { weekdays: [4, 6, 0], time: '14:00', seats: 8 },
  },
];

/** Dates roll forward in Korea time. A published session's key stays the same on future visits. */
export function createDemoTravelTours(now = new Date()): readonly TravelTour[] {
  const today = koreaDay(now);
  return tourDefinitions.map(({ schedule, ...tour }) => {
    const sessions: TravelTourSession[] = [];
    for (let offset = 0; offset <= 14 && sessions.length < 3; offset += 1) {
      const date = shiftDay(today, offset);
      if (!schedule.weekdays.includes(new Date(`${date}T12:00:00Z`).getUTCDay())
        || !isUpcomingTourSession({ date, time: schedule.time }, now)) continue;
      sessions.push({
        id: `${tour.id}-${date}-${schedule.time.replace(':', '')}`,
        date,
        time: schedule.time,
        seats: schedule.seats,
      });
    }
    return { ...tour, sessions };
  });
}

export function resolveTravelTourBooking(tours: readonly TravelTour[], booking: TravelTourBooking) {
  const tour = tours.find(item => item.id === booking.tourId);
  const session = tour?.sessions.find(item => item.id === booking.sessionId);
  const { partySize } = booking;
  if (!tour || !session || !Number.isSafeInteger(partySize) || partySize < 1 || partySize > session.seats) return null;
  return { tour, session, partySize };
}
