import test from 'node:test';
import assert from 'node:assert/strict';
import { createTogetherRepository, togetherStorageKey, isTogetherState } from '../src/together/repository.ts';
import { createEmptyState, createGroupFromJourney, acceptInvite, copyJourneyForGroup, roomIdForGroup, roomIdForActivity, canEditActivity, isShareableJourney, snapshotJourneyForGroup, removeGroupMember, restoreGroupMemberAccess, approveGroupApplication, rejectGroupApplication, countGroupParticipants, setGroupParticipation, isMember } from '../src/together/model.ts';
import { createReportGroupSeed, createSeedState, hydrateReportGroupSample, TOGETHER_REVIEW_MEMBER_ID } from '../src/together/seed.ts';

function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return { values, getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key), key: index => [...values.keys()][index], clear: () => values.clear(), get length() { return values.size; } };
}
const place = { id: 'food', kind: 'FOOD', name: '기존 음식점', area: '부산', address: '부산', lat: 35, lng: 129, image: '/existing.jpg', note: '비공개 메모', description: '공용 소개', duration: '1시간', visitId: 'old-visit', bookingFixed: true };
const journey = () => ({ id: 'personal-plan', purpose: 'PLAN', title: '원본 여행', region: '부산', dateRange: '', duration: '1박 2일', status: 'PLANNING', visibility: 'PRIVATE', cover: '/existing.jpg', summary: '개인 요약', story: '개인 이야기', tags: [], saves: 5, author: '원작자', isMine: true,
  planningPreferences: { prompt: '개인 요청' }, editorDraft: { secret: true }, travelProgress: { secret: true }, businessCandidates: [{ secret: true }],
  days: [{ dayId: 'old-day', day: 1, date: '', title: '첫날', story: '개인 DAY 메모', places: [{ ...place }], blocks: [{ id: 'old-block', type: 'PLACE', visitId: 'old-visit', placeId: 'food' }] }] });

test('together writes only an account-specific new namespace and preserves existing customer/admin bytes', () => {
  const disk = storage({ 'spotlog.web.journeys.v4': 'private-old', 'spotlog.admin.store': 'admin-old' });
  const one = createTogetherRepository('account-a', '가', [], disk);
  const two = createTogetherRepository('account-b', '나', [], disk);
  assert.equal(one.update(state => { state.members[0].name = '새 이름'; }), true);
  assert.equal(two.getSnapshot().members[0].name, '나');
  assert.equal(disk.getItem('spotlog.web.journeys.v4'), 'private-old');
  assert.equal(disk.getItem('spotlog.admin.store'), 'admin-old');
  assert.equal(disk.values.size, 3);
  assert.ok(disk.getItem(togetherStorageKey('account-a')));
  assert.notEqual(togetherStorageKey('a/b'), togetherStorageKey('a%2Fb'));
});

test('only the existing local review identity receives fictional joined scenes; other accounts remain nonmembers', () => {
  for (const viewer of ['', 'actual-member']) {
    const state = createSeedState(viewer, '이름', [place]);
    assert.ok(state.groups.every(group => group.visibility === 'PUBLIC' && !group.memberIds.includes(viewer)));
    assert.equal(state.messages.length, 0);
    assert.ok(state.activities.every(activity => state.groups.some(group => group.id === activity.groupId && group.visibility === 'PUBLIC' && group.promotionActivityIds.includes(activity.id))));
    assert.equal(state.media.length, 0);
  }
  const state = createSeedState(TOGETHER_REVIEW_MEMBER_ID, '검수', [place]);
  assert.ok(state.groups.some(group => group.memberIds.includes(TOGETHER_REVIEW_MEMBER_ID)));
  assert.ok(state.messages.some(message => message.roomId === roomIdForGroup('family-busan')));
  assert.ok(state.messages.some(message => message.roomId === roomIdForActivity('family-next')));
  assert.equal(state.reviewDemoContentVersion, 4);
  for (const room of [roomIdForGroup('family-busan'), roomIdForActivity('family-next'), roomIdForGroup('weekend-walk'), roomIdForActivity('friends-next')]) {
    assert.ok(state.messages.filter(message => message.roomId === room).length >= 8);
  }
  assert.ok(state.posts.some(post => post.category === 'REVIEW' && post.attachments?.length >= 2));
  assert.equal(state.posts.find(post => post.id === 'family-post').attachments.length, 2);
  assert.ok(state.messages.filter(message => message.roomId === roomIdForGroup('family-busan')).length >= 40);
  assert.equal(state.invites[0].id, 'seed-family-invite');
  const accepted = structuredClone(state);
  const newGroupId = acceptInvite(accepted, 'seed-family-invite', TOGETHER_REVIEW_MEMBER_ID);
  assert.equal(accepted.groups.find(group => group.id === newGroupId).ownerId, 'example-friend');
  assert.equal(accepted.groups.length, state.groups.length + 1);
  assert.equal(isTogetherState(state), true);
});

test('report family time is structured and only the untouched legacy appointment is normalized', () => {
  const viewer = TOGETHER_REVIEW_MEMBER_ID;
  const ordinary = createSeedState(viewer, '검수', [place]);
  const seeded = createReportGroupSeed(viewer, '검수', [place]);
  const findActivity = state => state.activities.find(activity => activity.id === 'family-next');
  const corrected = findActivity(seeded);
  assert.equal(corrected.startTime, '10:30');
  assert.equal(corrected.meetingPoint, '부산역 2번 출구');
  assert.equal(findActivity(ordinary).startTime, undefined);
  assert.equal(findActivity(ordinary).meetingPoint, '부산역 2번 출구 · 10:30');
  assert.equal(isTogetherState(seeded), true);

  const legacy = structuredClone(seeded);
  Object.assign(findActivity(legacy), { meetingPoint: '부산역 2번 출구 · 10:30' });
  delete findActivity(legacy).startTime;
  const migrated = hydrateReportGroupSample(legacy, viewer);
  assert.deepEqual(findActivity(migrated), corrected);
  assert.deepEqual(migrated.messages, legacy.messages);
  assert.equal(hydrateReportGroupSample(migrated, viewer), migrated);
  assert.equal(hydrateReportGroupSample(legacy, 'account-a'), legacy);
  for (const change of [{ revision: 2 }, { startTime: '11:30' }, { meetingPoint: '사용자가 바꾼 집결 장소' }]) {
    const edited = structuredClone(legacy);
    Object.assign(findActivity(edited), change);
    assert.equal(hydrateReportGroupSample(edited, viewer), edited);
  }
  const cafe = { ...place, id: 'catalog-busan-momos-domoheon', name: '모모스커피 도모헌점', kind: 'CAFE', bookingFixed: false };
  const completeReport = createReportGroupSeed(viewer, '검수', [place, cafe]);
  const completeActivity = findActivity(completeReport);
  assert.equal(completeActivity.revision, 2);
  assert.equal(completeActivity.startTime, '10:30');
  const priorReport = structuredClone(completeReport);
  const priorActivity = findActivity(priorReport);
  priorActivity.meetingPoint = '부산역 2번 출구 · 10:30';
  delete priorActivity.startTime;
  assert.deepEqual(hydrateReportGroupSample(priorReport, viewer), completeReport);
  priorActivity.revision = 3;
  assert.equal(hydrateReportGroupSample(priorReport, viewer), priorReport);
});

test('an expired report family itinerary rolls forward and keeps existing preparation and evidence', () => {
  const viewer = TOGETHER_REVIEW_MEMBER_ID;
  const cafe = { ...place, id: 'catalog-busan-momos-domoheon', name: '모모스커피 도모헌점', kind: 'CAFE', bookingFixed: false };
  const state = createReportGroupSeed(viewer, '검수', [place, cafe]);
  const findActivity = current => current.activities.find(activity => activity.id === 'family-next');
  const appointment = findActivity(state);
  const oldDays = ['2026-12-10', '2026-12-11', '2026-12-12'];
  Object.assign(appointment, { date: oldDays[0], endDate: oldDays[2] });
  appointment.journey.days.forEach((day, index) => { day.date = oldDays[index]; });
  const reservationTask = state.tasks.find(task => task.id === 'family-task-reservation');
  reservationTask.dueDate = '2026-12-09';
  const savedTask = { ...reservationTask, id: 'report-user-task', title: '직접 작성한 준비', dueDate: '2026-12-08' };
  state.tasks.push(savedTask);

  assert.equal(hydrateReportGroupSample(state, viewer, new Date('2026-12-12T14:00:00Z')), state);
  const revisit = new Date('2026-12-17T02:00:00Z');
  const result = hydrateReportGroupSample(state, viewer, revisit);
  const next = findActivity(result);
  assert.equal(next.date, '2026-12-20');
  assert.equal(next.endDate, '2026-12-22');
  assert.equal(next.startTime, '10:30');
  assert.equal(next.meetingPoint, '부산역 2번 출구');
  assert.deepEqual(next.journey.days.map(day => day.date), ['2026-12-20', '2026-12-21', '2026-12-22']);
  assert.deepEqual(next.journey.days.map(day => day.places), appointment.journey.days.map(day => day.places));
  assert.equal(result.messages, state.messages);
  assert.equal(result.tasks.find(task => task.id === reservationTask.id).dueDate, '2026-12-19');
  assert.equal(result.tasks.find(task => task.id === savedTask.id), savedTask);
  assert.equal(hydrateReportGroupSample(result, viewer, revisit), result);
  assert.equal(findActivity(hydrateReportGroupSample(result, viewer, new Date('2027-01-18T02:00:00Z'))).date, '2027-01-21');
  assert.equal(isTogetherState(result), true);

  for (const edit of [{ revision: 3 }, { status: 'CANCELLED' }, { meetingPoint: '직접 고친 장소' }, { startTime: '11:00' }, { date: '2026-12-13' }]) {
    const changed = structuredClone(state);
    Object.assign(findActivity(changed), edit);
    assert.equal(hydrateReportGroupSample(changed, viewer, revisit), changed);
  }
});

test('existing review data gains fictional conversations and photo posts once without overwriting saved records', () => {
  const reviewId = TOGETHER_REVIEW_MEMBER_ID;
  const original = createSeedState(reviewId, '검수', [place]);
  delete original.reviewDemoContentVersion;
  original.messages = original.messages.filter(message => !message.id.includes('review-demo-'));
  original.posts = original.posts.filter(post => !post.id.startsWith('review-demo-'));
  original.messages.find(message => message.id === 'family-chat-1').body = '기존 메시지 수정 내용';
  const originalReview = original.posts.find(post => post.id === 'family-post');
  originalReview.body = '내가 고쳐 쓴 후기';
  delete originalReview.attachments;
  original.groups.find(group => group.id === 'weekend-walk').archived = true;
  const key = togetherStorageKey(reviewId);
  const disk = storage({ [key]: JSON.stringify(original) });

  const first = createTogetherRepository(reviewId, '검수', [place], disk);
  const installed = first.getSnapshot();
  assert.equal(first.getError(), null);
  assert.equal(installed.reviewDemoContentVersion, 4);
  for (const item of original.messages) assert.deepEqual(installed.messages.find(message => message.id === item.id), item);
  for (const item of original.posts) if (item.id !== 'family-post') assert.deepEqual(installed.posts.find(post => post.id === item.id), item);
  const { attachments, ...updatedReview } = installed.posts.find(post => post.id === 'family-post');
  assert.deepEqual(updatedReview, originalReview);
  assert.equal(attachments.length, 2);
  assert.ok(installed.messages.some(message => message.roomId === 'activity:family-next' && message.id.includes('review-demo-')));
  assert.ok(installed.posts.some(post => post.id.startsWith('review-demo-') && post.groupId === 'family-busan' && post.attachments?.length));
  assert.equal(installed.messages.some(message => message.id.includes('review-demo-') && ['group:weekend-walk', 'activity:friends-next'].includes(message.roomId)), false);
  assert.equal(installed.posts.some(post => post.id.startsWith('review-demo-') && post.groupId === 'weekend-walk'), false);

  const bytes = disk.getItem(key);
  const reopened = createTogetherRepository(reviewId, '검수', [place], disk);
  assert.deepEqual(reopened.getSnapshot(), installed);
  assert.equal(disk.getItem(key), bytes);
});

test('review content version two adds family dialogue while retaining explicit photos and deleted version-one examples', () => {
  const reviewId = TOGETHER_REVIEW_MEMBER_ID;
  const stored = createSeedState(reviewId, '검수', [place]);
  stored.reviewDemoContentVersion = 1;
  const addedMessage = 'review-demo-family-board-added-photos';
  const removedMessage = 'review-demo-family-photo-request';
  const removedPost = 'review-demo-family-lunch';
  stored.messages = stored.messages.filter(message => ![addedMessage, removedMessage].includes(message.id));
  stored.posts = stored.posts.filter(post => post.id !== removedPost);
  const review = stored.posts.find(post => post.id === 'family-post');
  review.attachments = [{ id: 'existing-photo', url: '/existing.jpg', caption: '직접 추가한 사진' }];

  const key = togetherStorageKey(reviewId);
  const disk = storage({ [key]: JSON.stringify(stored) });
  const repo = createTogetherRepository(reviewId, '검수', [place], disk);
  const current = repo.getSnapshot();
  assert.equal(repo.getError(), null);
  assert.equal(current.reviewDemoContentVersion, 4);
  assert.deepEqual(current.posts.find(post => post.id === 'family-post'), review);
  assert.equal(current.posts.some(post => post.id === removedPost), false);
  assert.equal(current.messages.some(message => message.id === removedMessage), false);
  assert.equal(current.messages.filter(message => message.id === addedMessage && message.roomId === 'group:family-busan').length, 1);
});

test('older review data enriches the original review in place without restoring removed posts or messages', () => {
  const reviewId = TOGETHER_REVIEW_MEMBER_ID;
  const stored = createSeedState(reviewId, '검수', [place]);
  stored.reviewDemoContentVersion = 2;
  const review = stored.posts.find(post => post.id === 'family-post');
  review.body = '많은 곳보다 함께 쉬어 간 시간이 좋았어요. 다음에도 중간에 카페 시간을 넣으면 좋겠어요.';
  const albumPhoto = stored.media.find(item => item.id === 'family-photo-0');
  delete albumPhoto.comments;
  stored.messages = stored.messages.filter(message => message.id !== 'review-demo-family-board-added-photos');
  stored.posts = stored.posts.filter(post => post.id !== 'review-demo-family-lunch');
  const key = togetherStorageKey(reviewId);
  const disk = storage({ [key]: JSON.stringify(stored) });

  const repo = createTogetherRepository(reviewId, '검수', [place], disk);
  const state = repo.getSnapshot();
  assert.equal(repo.getError(), null);
  assert.equal(state.reviewDemoContentVersion, 4);
  const updated = state.posts.find(post => post.id === 'family-post');
  assert.equal(updated.body.split('\n\n').length, 4);
  assert.match(updated.body, /바닷길.+걸어/);
  assert.match(updated.body, /카페로 들어갔어요/);
  assert.deepEqual({ ...updated, body: review.body }, review);
  assert.deepEqual(state.messages, stored.messages);
  assert.deepEqual(state.posts.map(post => post.id), stored.posts.map(post => post.id));
  assert.equal(state.media.find(item => item.id === 'family-photo-0').comments[1].parentId, 'family-photo-first-comment');
  assert.deepEqual(createTogetherRepository(reviewId, '검수', [place], disk).getSnapshot(), state);
});

test('version four adds reply examples to the exact review and photo without duplicating them', () => {
  const reviewId = TOGETHER_REVIEW_MEMBER_ID;
  const stored = createSeedState(reviewId, '검수', [place]);
  stored.reviewDemoContentVersion = 3;
  const post = stored.posts.find(item => item.id === 'family-post');
  post.comments = [];
  const photo = stored.media.find(item => item.id === 'family-photo-0');
  photo.comments = photo.comments.filter(item => !item.parentId);
  const key = togetherStorageKey(reviewId);
  const disk = storage({ [key]: JSON.stringify(stored) });

  const state = createTogetherRepository(reviewId, '검수', [place], disk).getSnapshot();
  const updatedPost = state.posts.find(item => item.id === post.id);
  const updatedPhoto = state.media.find(item => item.id === photo.id);
  assert.equal(state.reviewDemoContentVersion, 4);
  assert.deepEqual({ ...updatedPost, comments: [] }, post);
  assert.equal(updatedPost.comments[1].parentId, updatedPost.comments[0].id);
  assert.deepEqual(updatedPhoto.comments[0], photo.comments[0]);
  assert.equal(updatedPhoto.comments[1].parentId, photo.comments[0].id);
  assert.deepEqual(createTogetherRepository(reviewId, '검수', [place], disk).getSnapshot(), state);
});

test('a shared itinerary remaps independent DAY/visit/block IDs and booking constraints while stripping private notes and drafts', () => {
  const source = journey();
  source.days[0].places.push({ ...place, id: 'cafe', kind: 'CAFE', visitId: 'old-cafe', anchorVisitId: 'old-visit' });
  source.days[0].places[0].stayDayIds = ['old-day', 'old-day-2'];
  source.days.push({ ...source.days[0], dayId: 'old-day-2', day: 2, places: [] });
  const snapshot = structuredClone(source);
  const one = copyJourneyForGroup(source, '가족');
  const two = copyJourneyForGroup(source, '친구');
  assert.deepEqual(source, snapshot);
  assert.notEqual(one.id, two.id);
  assert.notEqual(one.days[0].dayId, source.days[0].dayId);
  assert.notEqual(one.days[0].places[0].visitId, two.days[0].places[0].visitId);
  assert.equal(one.days[0].places[1].anchorVisitId, one.days[0].places[0].visitId);
  assert.equal(one.days[0].blocks[0].visitId, one.days[0].places[0].visitId);
  assert.equal(one.days[0].places[0].note, '');
  assert.equal(one.days[0].places[0].bookingFixed, true);
  assert.deepEqual(one.days[0].places[0].stayDayIds, one.days.map(day => day.dayId));
  for (const field of ['editorDraft', 'travelProgress', 'planningPreferences', 'businessCandidates']) assert.equal(one[field], undefined);
  assert.equal(one.story, ''); assert.equal(one.days[0].story, ''); assert.notEqual(one.id, source.id);
  const missingIds = copyJourneyForGroup({ ...journey(), days: journey().days.concat(journey().days).map(day => ({ ...day, dayId: undefined })) }, '가족');
  assert.notEqual(missingIds.days[0].dayId, missingIds.days[1].dayId);
});

test('first acceptance binds one group to the shared intent; retries and a second token never duplicate it', () => {
  const state = createEmptyState('sender', '보낸 사람');
  state.members.push({ id: 'a', name: '가' }, { id: 'b', name: '나' });
  const invite = { id: 'token-a', intentId: 'one-intent', sourceTripId: 'personal-plan', sourceJourney: { ...journey(), businessCandidates: undefined }, senderId: 'sender', name: '가족', kind: 'FAMILY', region: '부산', acceptedBy: [], expiresAt: '2099-01-01T00:00:00Z', revoked: false };
  state.invites.push(invite, { ...structuredClone(invite), id: 'token-b' });
  const id = acceptInvite(state, 'token-a', 'a');
  assert.equal(acceptInvite(state, 'token-a', 'a'), id);
  assert.equal(acceptInvite(state, 'token-b', 'b'), id);
  assert.equal(state.groups.length, 1); assert.equal(state.activities.length, 1);
  assert.equal(state.groups[0].ownerId, 'sender');
  assert.deepEqual(state.groups[0].memberIds, ['sender', 'a', 'b']);
  assert.deepEqual(state.activities[0].participants, {});
  assert.deepEqual(state.invites[0].acceptedBy, ['a']);
  assert.throws(() => acceptInvite(state, 'token-a', 'sender'));
});

test('different intents from the same personal source create independent groups; expired/revoked invites do not create', () => {
  const state = createEmptyState('sender', '보낸 사람'); state.members.push({ id: 'a', name: '가' });
  for (const id of ['a', 'b', 'expired', 'revoked']) state.invites.push({ id, intentId: id, sourceTripId: 'same', senderId: 'sender', name: id, kind: 'FAMILY', region: '부산', acceptedBy: [], expiresAt: id === 'expired' ? '2000-01-01T00:00:00Z' : '2099-01-01T00:00:00Z', revoked: id === 'revoked' });
  assert.notEqual(acceptInvite(state, 'a', 'a'), acceptInvite(state, 'b', 'a'));
  assert.throws(() => acceptInvite(state, 'expired', 'a'));
  assert.throws(() => acceptInvite(state, 'revoked', 'a'));
  assert.equal(state.groups.length, 2);
});

test('journal sharing keeps authored text as an independent snapshot, without creating a future activity', () => {
  const state = createEmptyState('a', '가');
  const source = { ...journey(), purpose: 'JOURNAL', story: '공유할 여행기', days: journey().days.map(day => ({ ...day, story: '여행 후기', blocks: [{ id: 'text', type: 'TEXT', body: '후기 본문' }, ...day.blocks] })) };
  createGroupFromJourney(state, source, 'a');
  assert.equal(state.activities.length, 0); assert.equal(state.sharedJournals.length, 1);
  assert.equal(state.sharedJournals[0].journey.story, '공유할 여행기');
  assert.equal(state.sharedJournals[0].journey.days[0].blocks[0].body, '후기 본문');
  source.story = '나중에 수정'; assert.equal(state.sharedJournals[0].journey.story, '공유할 여행기');
});

test('malformed storage is preserved and blocked from overwrite', () => {
  const key = togetherStorageKey('a'); const disk = storage({ [key]: '{broken json' });
  const repo = createTogetherRepository('a', '가', [], disk);
  assert.ok(repo.getError());
  assert.equal(repo.update(state => { state.groups.length = 0; }), false);
  assert.equal(disk.getItem(key), '{broken json');
});

test('quota failure preserves previous snapshot and bytes; invalid recipes cannot persist', () => {
  const disk = storage(); const repo = createTogetherRepository('a', '가', [], disk);
  assert.equal(repo.update(state => { state.members[0].name = '저장된 이름'; }), true);
  const before = repo.getSnapshot(); const raw = disk.getItem(togetherStorageKey('a'));
  disk.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal(repo.update(state => { state.members[0].name = '실패한 이름'; }), false);
  assert.equal(repo.getSnapshot(), before); assert.equal(disk.getItem(togetherStorageKey('a')), raw); assert.ok(repo.getError());
  assert.equal(repo.update(state => { state.groups.push({ id: 'invalid' }); }), false);
  assert.equal(repo.getSnapshot(), before);
});

test('a concurrent tab change is loaded before rejecting stale edits', () => {
  const disk = storage(); const one = createTogetherRepository('a', '가', [], disk); const two = createTogetherRepository('a', '가', [], disk);
  assert.equal(one.update(state => { state.members[0].name = '첫 창'; }), true);
  let called = false;
  assert.equal(two.update(state => { called = true; state.members[0].name = '덮어쓰기'; }), false);
  assert.equal(called, false); assert.equal(two.getSnapshot().members[0].name, '첫 창');
  assert.equal(two.update(state => { state.members[0].name = '다시 확인 후'; }), true);
});

test('activity editors must still be active group members; archiving revokes editing', () => {
  const state = createSeedState(TOGETHER_REVIEW_MEMBER_ID, '검수', []); const activity = state.activities.find(item => item.id === 'family-next');
  assert.equal(canEditActivity(state, TOGETHER_REVIEW_MEMBER_ID, activity), true);
  activity.editorIds.push('outsider'); assert.equal(canEditActivity(state, 'outsider', activity), false);
  state.groups.find(group => group.id === activity.groupId).archived = true;
  assert.equal(canEditActivity(state, TOGETHER_REVIEW_MEMBER_ID, activity), false);
});

test('unfinished route candidates cannot be silently converted to confirmed group visits', () => {
  const state = createEmptyState('a', '가'); const source = journey();
  assert.equal(isShareableJourney(source), false);
  assert.throws(() => createGroupFromJourney(state, source, 'a'));
  assert.equal(state.groups.length, 0);
  assert.throws(() => createGroupFromJourney(state, { ...source, businessCandidates: undefined, planStage: 'DRAFT' }, 'a'));
  const ready = { ...source, businessCandidates: undefined, planStage: 'READY', startDate: '2026-11-01', days: source.days.map(day => ({ ...day, date: '2026-11-02' })) };
  assert.equal(isShareableJourney(ready), true);
  createGroupFromJourney(state, ready, 'a');
  assert.equal(state.activities[0].date, '2026-11-01');
  assert.equal(state.activities[0].endDate, '2026-11-02');
  assert.equal(state.activities[0].journey.startDate, '2026-11-01');
});

test('sanitized journal invitation snapshots preserve journal mode and never create an unintended future trip', () => {
  const source = { ...journey(), purpose: 'JOURNAL', story: '함께 볼 후기', sourceJourneyId: 'older-public-source' };
  const snapshot = snapshotJourneyForGroup(source, '보낸 사람');
  assert.equal(snapshot.purpose, 'JOURNAL'); assert.equal(snapshot.story, '함께 볼 후기');
  assert.equal(snapshot.sourceJourneyId, source.id);
  assert.equal(snapshot.planningPreferences, undefined); assert.equal(snapshot.days[0].places[0].note, '');
  const state = createEmptyState('sender', '보낸 사람'); state.members.push({ id: 'recipient', name: '받는 사람' });
  state.invites.push({ id: 'journal-invite', intentId: 'journal-intent', sourceTripId: source.id, sourceJourney: snapshot, senderId: 'sender', name: '추억 모임', kind: 'FAMILY', region: '부산', acceptedBy: [], expiresAt: '2099-01-01T00:00:00Z', revoked: false });
  acceptInvite(state, 'journal-invite', 'recipient');
  assert.equal(state.activities.length, 0); assert.equal(state.sharedJournals.length, 1);
  assert.equal(state.sharedJournals[0].journey.story, '함께 볼 후기');
  assert.equal(state.sharedJournals[0].sourceJourneyId, source.id);
});

test('member removal revokes only the selected group, retains history and blocks old invites and approvals', () => {
  const state = createSeedState(TOGETHER_REVIEW_MEMBER_ID, '검수', [place]);
  const group = state.groups.find(item => item.id === 'family-busan');
  const other = state.groups.find(item => item.id === 'weekend-walk'); other.memberIds.push('example-sibling');
  const messageHistory = structuredClone(state.messages); const photoHistory = structuredClone(state.media);
  const activity = state.activities.find(item => item.id === 'family-next'); activity.arrivedIds.push('example-sibling');
  state.invites.push({ id: 'old-family-link', intentId: 'old-family-intent', groupId: group.id, senderId: TOGETHER_REVIEW_MEMBER_ID, name: group.name, kind: 'FAMILY', region: '부산', acceptedBy: ['example-sibling'], expiresAt: '2099-01-01T00:00:00Z', revoked: false });
  state.applications.push({ id: 'kicked-application', groupId: group.id, userId: 'example-sibling', status: 'PENDING' });
  removeGroupMember(state, group.id, TOGETHER_REVIEW_MEMBER_ID, 'example-sibling');
  assert.equal(isMember(state, 'example-sibling', group.id), false);
  assert.equal(isMember(state, 'example-sibling', other.id), true);
  assert.equal(canEditActivity(state, 'example-sibling', activity), false);
  assert.equal(activity.editorIds.includes('example-sibling'), false);
  assert.equal(activity.arrivedIds.includes('example-sibling'), true);
  assert.equal(activity.participants['example-sibling'], 'MAYBE');
  assert.deepEqual(state.messages, messageHistory); assert.deepEqual(state.media, photoHistory);
  assert.throws(() => acceptInvite(state, 'old-family-link', 'example-sibling'));
  assert.throws(() => approveGroupApplication(state, 'kicked-application', TOGETHER_REVIEW_MEMBER_ID));
  assert.equal(state.applications.find(item => item.id === 'kicked-application').status, 'DECLINED');
  restoreGroupMemberAccess(state, group.id, TOGETHER_REVIEW_MEMBER_ID, 'example-sibling');
  assert.equal(isMember(state, 'example-sibling', group.id), false);
  assert.throws(() => approveGroupApplication(state, 'kicked-application', TOGETHER_REVIEW_MEMBER_ID));
  state.applications.find(item => item.id === 'kicked-application').status = 'PENDING'; // an explicit new request
  approveGroupApplication(state, 'kicked-application', TOGETHER_REVIEW_MEMBER_ID);
  assert.equal(isMember(state, 'example-sibling', group.id), true);
});

test('owner and manager removal permissions cannot be bypassed; old schema stays valid', () => {
  const state = createSeedState(TOGETHER_REVIEW_MEMBER_ID, '검수', [place]);
  const group = state.groups.find(item => item.id === 'family-busan'); group.managerIds.push('example-sibling', 'example-parent');
  assert.equal(isTogetherState(state), true);
  assert.throws(() => removeGroupMember(state, group.id, 'example-sibling', group.ownerId));
  assert.throws(() => removeGroupMember(state, group.id, group.ownerId, group.ownerId));
  assert.throws(() => removeGroupMember(state, group.id, 'example-sibling', 'example-parent'));
  assert.throws(() => removeGroupMember(state, group.id, 'outsider', 'example-parent'));
  assert.throws(() => restoreGroupMemberAccess(state, group.id, 'outsider', 'example-parent'));
  removeGroupMember(state, group.id, group.ownerId, 'example-parent');
  assert.equal(group.managerIds.includes('example-parent'), false);
  assert.equal(group.blockedMemberIds.includes('example-parent'), true);
  assert.equal(isTogetherState(state), true);
});

test('a rejected domain operation keeps input feedback and never partially saves draft changes', () => {
  const disk = storage(); const repo = createTogetherRepository('a', '가', [], disk); const snapshot = repo.getSnapshot();
  assert.equal(repo.update(draft => { draft.members[0].name = '실패할 변경'; throw new Error('후보와 방문 장소를 먼저 확인해 주세요.'); }), false);
  assert.equal(repo.getError(), '후보와 방문 장소를 먼저 확인해 주세요.');
  assert.equal(repo.getSnapshot(), snapshot); assert.equal(disk.length, 0);
});

test('messages accept only a closed sticker identifier with the required text contract and reject remote image injection', () => {
  const disk = storage(); const repo = createTogetherRepository('a', '가', [], disk);
  const base = { id: 'sticker-message', roomId: 'group:own', authorId: 'a', body: '함께 가요!', createdAt: '2026-10-28T00:00:00Z', stickerId: 'bunny-hi' };
  assert.equal(repo.update(state => { state.messages.push(base); }), true);
  const saved = repo.getSnapshot(); const bytes = disk.getItem(togetherStorageKey('a'));
  assert.equal(saved.messages.at(-1).body, '함께 가요!');
  for (const id of ['unknown-sticker', 'https://example.com/track.svg', 'data:image/svg+xml,<svg onload=alert(1)>', 'javascript:alert(1)', '', 17]) {
    assert.equal(repo.update(state => { state.messages.push({ ...base, id: `invalid-${id}`, stickerId: id }); }), false);
    assert.equal(repo.getSnapshot(), saved); assert.equal(disk.getItem(togetherStorageKey('a')), bytes);
  }
  assert.equal(repo.update(state => { const { body: _body, ...missingText } = base; state.messages.push(missingText); }), false);
  assert.equal(repo.getSnapshot(), saved);
  assert.equal(repo.update(state => { state.messages.push({ ...base, id: 'plain-text', stickerId: undefined }); }), true);
});

test('application decisions require operating permission, respect pending state, and cannot duplicate or revive old memberships', () => {
  const state = createSeedState(TOGETHER_REVIEW_MEMBER_ID, '검수', []); const group = state.groups.find(group => group.id === 'family-busan');
  const application = state.applications.find(item => item.id === 'seed-family-application'); application.message = '책과 취미 이야기를 함께하고 싶어요.'; application.createdAt = '2026-10-28T00:00:00Z';
  assert.throws(() => approveGroupApplication(state, application.id, 'example-parent'));
  assert.throws(() => rejectGroupApplication(state, application.id, 'outsider'));
  approveGroupApplication(state, application.id, TOGETHER_REVIEW_MEMBER_ID);
  const decided = application.decidedAt; approveGroupApplication(state, application.id, TOGETHER_REVIEW_MEMBER_ID);
  assert.equal(group.memberIds.filter(id => id === application.userId).length, 1);
  assert.equal(application.decidedAt, decided); assert.equal(application.decidedBy, TOGETHER_REVIEW_MEMBER_ID);
  assert.equal(application.message, '책과 취미 이야기를 함께하고 싶어요.');
  group.memberIds = group.memberIds.filter(id => id !== application.userId);
  assert.throws(() => approveGroupApplication(state, application.id, TOGETHER_REVIEW_MEMBER_ID));
  application.status = 'PENDING'; rejectGroupApplication(state, application.id, TOGETHER_REVIEW_MEMBER_ID);
  assert.equal(application.status, 'DECLINED');
  assert.throws(() => approveGroupApplication(state, application.id, TOGETHER_REVIEW_MEMBER_ID));
  assert.throws(() => rejectGroupApplication(state, application.id, TOGETHER_REVIEW_MEMBER_ID));
  application.status = 'PENDING'; group.archived = true;
  assert.throws(() => approveGroupApplication(state, application.id, TOGETHER_REVIEW_MEMBER_ID));
});

test('RSVP checks active membership, cancellation, capacity and concurrent last-seat writes', () => {
  const disk = storage(); const initial = createTogetherRepository('owner', '운영자', [], disk);
  initial.update(state => {
    state.members.push({ id: 'a', name: '가' }, { id: 'b', name: '나' });
    state.groups.push({ id: 'capacity-group', name: '동네 모임', kind: 'HOBBY', region: '부산', introduction: '', cover: '', visibility: 'PRIVATE', ownerId: 'owner', memberIds: ['owner', 'a', 'b'], managerIds: [], archived: false, promotionPublished: false });
    state.activities.push({ id: 'last-seat', groupId: 'capacity-group', title: '책 한 권 이야기', date: '', endDate: '', startTime: '19:30', capacity: 1, kind: 'MEETUP', meetingPoint: '', description: '', status: 'PLANNED', leadId: 'owner', editorIds: [], participants: { removed: 'JOINED' }, arrivedIds: [], revision: 1 });
  });
  const first = createTogetherRepository('owner', '운영자', [], disk); const second = createTogetherRepository('owner', '운영자', [], disk);
  assert.equal(first.update(state => setGroupParticipation(state, 'last-seat', 'a', 'JOINED')), true);
  assert.equal(second.update(state => setGroupParticipation(state, 'last-seat', 'b', 'JOINED')), false); // stale snapshot refreshed first
  assert.equal(second.update(state => setGroupParticipation(state, 'last-seat', 'b', 'JOINED')), false); // capacity protects retry
  assert.equal(countGroupParticipants(second.getSnapshot(), 'last-seat'), 1);
  assert.equal(first.update(state => setGroupParticipation(state, 'last-seat', 'a', 'JOINED')), true); // idempotent
  assert.equal(second.update(state => setGroupParticipation(state, 'last-seat', 'b', 'MAYBE')), true);
  const state = structuredClone(second.getSnapshot());
  assert.throws(() => setGroupParticipation(state, 'last-seat', 'outsider', 'JOINED'));
  state.activities.find(item => item.id === 'last-seat').status = 'COMPLETED';
  assert.throws(() => setGroupParticipation(state, 'last-seat', 'a', 'DECLINED'));
  assert.equal(isTogetherState(state), true);
  state.activities.find(item => item.id === 'last-seat').capacity = 501; assert.equal(isTogetherState(state), false);
});

test('existing-group invites require a currently active owner or manager, including after a personal intent was accepted', () => {
  const state = createEmptyState('owner', '모임장'); state.members.push({ id: 'manager', name: '운영진' }, { id: 'ordinary', name: '모임원' }, { id: 'recipient', name: '수락자' }, { id: 'second', name: '다음 수락자' });
  state.groups.push({ id: 'g', name: '모임', kind: 'HOBBY', region: '부산', introduction: '', cover: '', visibility: 'PRIVATE', ownerId: 'owner', memberIds: ['owner', 'manager', 'ordinary'], managerIds: ['manager'], archived: false, promotionPublished: false });
  const invite = { id: 'link', intentId: 'existing', groupId: 'g', senderId: 'ordinary', name: '모임', kind: 'HOBBY', region: '부산', acceptedBy: [], expiresAt: '2099-01-01T00:00:00Z', revoked: false }; state.invites.push(invite);
  assert.throws(() => acceptInvite(state, invite.id, 'recipient'));
  invite.senderId = 'manager'; assert.equal(acceptInvite(state, invite.id, 'recipient'), 'g');
  state.groups[0].memberIds = state.groups[0].memberIds.filter(id => id !== 'manager');
  assert.throws(() => acceptInvite(state, invite.id, 'second'));
  const personal = { ...invite, id: 'personal-intent', intentId: 'personal-intent', groupId: undefined, senderId: 'owner', sourceJourney: { ...journey(), businessCandidates: undefined }, acceptedBy: [] }; state.invites.push(personal);
  const created = acceptInvite(state, personal.id, 'second'); const newGroup = state.groups.find(group => group.id === created);
  assert.equal(newGroup.ownerId, 'owner');
  newGroup.memberIds.push('manager'); newGroup.ownerId = 'manager'; newGroup.managerIds.push('owner');
  assert.throws(() => acceptInvite(state, personal.id, 'recipient')); // new personal-intent owner must still be the sender
});
