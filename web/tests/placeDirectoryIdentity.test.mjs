import test from 'node:test';
import assert from 'node:assert/strict';
import { filterHomePlaces } from '../src/homeDiscovery.ts';
import { hasPlaceDiscussion, uniqueDirectoryPlaces, waveonDirectoryAlias } from '../src/community/placeDirectoryIdentity.ts';

const venue = (id, name, extra = {}) => ({
  id, name, kind: 'CAFE', area: '부산 기장', address: '부산 기장군 장안읍 해맞이로 286',
  lat: 35.32, lng: 129.27, image: '', description: '', note: '', duration: '', ...extra,
});
const legacy = venue('busan-waveon', '웨이브온 커피', { description: '바다 전망이 좋은 오래된 소개' });
const canonical = venue('catalog-busan-waveon', '웨이브온커피', { image: 'verified-waveon-photo.webp' });
const other = venue('other', '다른 카페', { address: '부산 기장군 장안읍 해맞이로 330' });

test('the two existing Waveon spellings point to the sourced public card before ranking', () => {
  const catalogue = [legacy, other, canonical];
  const alias = waveonDirectoryAlias(catalogue);
  assert.equal(alias?.legacyId, legacy.id);
  assert.deepEqual(uniqueDirectoryPlaces(catalogue, alias), [canonical, other]);
  for (const query of ['웨이브온 커피', '웨이브온커피', '오래된 소개']) {
    const matches = filterHomePlaces(catalogue, { region: '부산', kind: 'CAFE', query }, []);
    assert.deepEqual(uniqueDirectoryPlaces(matches, alias), [canonical]);
  }
  assert.deepEqual(catalogue.map(item => item.id), [legacy.id, other.id, canonical.id]);
});

test('distinct addresses, blank addresses, or non-public entries in the pair do not collapse', () => {
  for (const alternative of [
    { ...canonical, address: '부산 기장군 장안읍 해맞이로 330' },
    { ...canonical, address: '' },
    { ...canonical, personal: true },
  ]) {
    const records = [legacy, alternative];
    assert.equal(waveonDirectoryAlias(records), undefined);
    assert.deepEqual(uniqueDirectoryPlaces(records, waveonDirectoryAlias(records)), records);
  }
  const sameNameDifferentBranch = { ...other, name: canonical.name };
  assert.deepEqual(uniqueDirectoryPlaces([legacy, canonical, sameNameDifferentBranch], waveonDirectoryAlias([legacy, canonical])),
    [canonical, sameNameDifferentBranch]);
});

test('existing reactions, comment records and drafts qualify for continued discussion access', () => {
  assert.equal(hasPlaceDiscussion(), false);
  assert.equal(hasPlaceDiscussion({ likes: [], comments: [], draft: { body: '' } }), false);
  assert.equal(hasPlaceDiscussion({ likes: [{ id: 'same-account', name: '회원' }], comments: [] }), true);
  assert.equal(hasPlaceDiscussion({ likes: [], comments: [], draft: { body: '작성 중' } }), true);
  assert.equal(hasPlaceDiscussion({ likes: [], comments: [], draft: { body: '', parentId: 'reply-parent' } }), true);
});
