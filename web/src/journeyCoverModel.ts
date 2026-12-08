import type { Journey, Place } from './data';

type JourneyCoverContent = Pick<Journey, 'cover' | 'days'>;

export function placeCoverCandidates(places: readonly Place[]): string[] {
  return places.flatMap(place => {
    const photos = place.photos?.filter(photo => photo.placeId === undefined || photo.placeId === place.id);
    if (photos) return photos.filter(photo => photo.availability !== 'withdrawn').map(photo => photo.image);
    return [place.image];
  }).filter(Boolean);
}

export function journeyCoverCandidates(journey: JourneyCoverContent, places = journey.days.flatMap(day => day.places)): string[] {
  const story = journey.days.flatMap(day => day.blocks.flatMap(block => block.type === 'IMAGE'
    ? block.images?.map(photo => photo.image) ?? (block.image ? [block.image] : [])
    : []));
  return [...new Set([journey.cover, ...story, ...placeCoverCandidates(places)].filter(Boolean))];
}
