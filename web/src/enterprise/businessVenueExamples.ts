/** Fictional venues shared by the location and quote rehearsals. */
export const businessVenueExamples = [
  {
    id: 'harbor-table', name: '마린 테이블', district: '해운대 · 단체석',
    perGuest: 48000, spaceFee: 0, capacity: 20, vegetarian: true, parking: false, privateRoom: false,
    opens: '17:00', lastStart: '20:00', included: '코스 요리, 채식 메뉴 요청 가능',
    cancellation: '행사 2일 전까지 무료 취소',
  },
  {
    id: 'bay-room', name: '센텀 다이닝룸', district: '센텀시티 · 독립 공간',
    perGuest: 58000, spaceFee: 60000, capacity: 32, vegetarian: true, parking: true, privateRoom: true,
    opens: '12:00', lastStart: '20:30', included: '코스 요리, 독립 공간, 채식 메뉴, 2시간 주차',
    cancellation: '행사 3일 전까지 무료 취소',
  },
  {
    id: 'pier-kitchen', name: '수영 포트키친', district: '수영 · 단체석',
    perGuest: 42000, spaceFee: 0, capacity: 12, vegetarian: false, parking: true, privateRoom: false,
    opens: '11:30', lastStart: '19:30', included: '한식 세트, 1시간 주차',
    cancellation: '행사 1일 전까지 무료 취소',
  },
] as const;

export type BusinessVenueExample = typeof businessVenueExamples[number];
export type BusinessVenueRequest = {
  guests: number;
  budget: number;
  vegetarian: boolean;
  time: string;
  parking?: boolean;
};

export function estimateBusinessVenue(venue: BusinessVenueExample, guests: number) {
  return guests * venue.perGuest + venue.spaceFee;
}

export function businessVenueIssues(venue: BusinessVenueExample, request: BusinessVenueRequest) {
  const reasons: string[] = [];
  if (request.guests > venue.capacity) reasons.push(`최대 ${venue.capacity}명`);
  if (request.vegetarian && !venue.vegetarian) reasons.push('채식 메뉴 미제공');
  if (request.parking && !venue.parking) reasons.push('주차 미제공');
  if (request.time < venue.opens || request.time > venue.lastStart) {
    reasons.push(`예약 가능 시각 ${venue.opens}~${venue.lastStart}`);
  }
  if (estimateBusinessVenue(venue, request.guests) > request.guests * request.budget) reasons.push('예산 초과');
  return reasons;
}
