import assert from 'node:assert/strict';
import test from 'node:test';
import { isInReportLocality, reportLocality, reportNightCountIssue, reportRequestedPlaceCount, reportUnverifiedConditions } from '../rehearsal/reportAiConditions.ts';

test('requested districts constrain output even without a catalog match', () => {
  const seoul = reportLocality('서울 종로에서 식당 3곳을 추천해 주세요.', '서울');
  assert.deepEqual(seoul.labels, ['종로구']);
  assert.equal(isInReportLocality({ area: '서울 성동', address: '서울특별시 성동구 왕십리로 1' }, seoul.labels), false);
  assert.equal(isInReportLocality({ area: '서울 종로', address: '서울특별시 종로구 사직로 1' }, seoul.labels), true);
  assert.deepEqual(reportLocality('부산 강서구의 펫동반 식당', '부산').labels, ['강서구']);
});

test('explicit sub-localities stay scoped and ordinary nouns do not change the area', () => {
  const gimhae = reportLocality('경남 김해 대동면에서 카페를 찾아주세요.', '경남');
  assert.deepEqual(gimhae.labels, ['김해시', '대동면']);
  assert.equal(isInReportLocality({ area: '경남 김해', address: '경상남도 김해시 동상동 1' }, gimhae.labels), false);
  assert.equal(isInReportLocality({ area: '경남 김해', address: '경상남도 김해시 대동면 1' }, gimhae.labels), true);
  assert.deepEqual(reportLocality('부산 친구 모임에서 바다를 보러 가요.', '부산').labels, []);
  assert.deepEqual(reportLocality('부산 해운대구 운동 모임을 만들어요.', '부산').labels, ['해운대구']);
  assert.match(reportLocality('부산 기장·해운대의 카페', '부산').issue, /여러 곳/);
});

test('uncorroborated venue conditions are described as checks', () => {
  assert.deepEqual(reportUnverifiedConditions('휠체어 접근, 비건, 펫동반, 주차, 24시, 조용한 카페', ['영업 시간', '주차']),
    ['주차', '식단·메뉴', '반려동물 동반', '휠체어 등 접근성', '영업일·운영 시간', '후기·분위기·혼잡도']);
});

test('place count and contradictory trip durations are reported', () => {
  assert.equal(reportRequestedPlaceCount('부산 카페 3곳을 보여주세요.').count, 3);
  assert.match(reportRequestedPlaceCount('카페 0곳을 찾아주세요.').issue, /1~8곳/);
  assert.match(reportRequestedPlaceCount('카페 19곳을 찾아주세요.').issue, /1~8곳/);
  assert.match(reportNightCountIssue('2박 2일 여행'), /맞지 않아요/);
  assert.equal(reportNightCountIssue('２박 ３일 여행'), '');
});
