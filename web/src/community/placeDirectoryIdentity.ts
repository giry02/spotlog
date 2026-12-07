import type { Place } from '../data';
import type { CardThread } from '../cardSocialState';

const normalizeIdentity = (value: string) => value.normalize('NFKC').replace(/\s+/gu, '').toLocaleLowerCase('ko-KR');

interface PlaceDirectoryAlias {
  place: Place;
  legacyId: string;
}

/** The legacy Waveon card and the sourced catalogue entry refer to the same café. */
export function waveonDirectoryAlias(places: readonly Place[]): PlaceDirectoryAlias | undefined {
  const canonical = places.find(place => place.id === 'catalog-busan-waveon');
  const legacy = places.find(place => place.id === 'busan-waveon');
  if (!canonical || !legacy || canonical.personal || legacy.personal
    || canonical.kind !== 'CAFE' || legacy.kind !== canonical.kind) return undefined;
  const address = normalizeIdentity(canonical.address);
  if (!address || address !== normalizeIdentity(legacy.address)
    || normalizeIdentity(canonical.name) !== normalizeIdentity(legacy.name)) return undefined;
  return { place: canonical, legacyId: legacy.id };
}

/** Collapse only the known pair. Either recorded name and description can match the search. */
export function uniqueDirectoryPlaces(matches: Place[], alias?: PlaceDirectoryAlias): Place[] {
  if (!alias) return matches;
  const seen = new Set<string>();
  return matches.flatMap(place => {
    const record = place.id === alias.legacyId ? alias.place : place;
    if (seen.has(record.id)) return [];
    seen.add(record.id);
    return [record];
  });
}

/** Existing discussions and drafts stay on their original record. */
export function hasPlaceDiscussion(thread?: CardThread): boolean {
  return Boolean(thread && (thread.comments.length || thread.likes.length || thread.draft?.body
    || thread.draft?.parentId || thread.draft?.editingId));
}
