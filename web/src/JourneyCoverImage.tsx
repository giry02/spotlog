import { useState } from 'react';
import { Route } from 'lucide-react';
import type { Journey } from './data';
import { journeyCoverCandidates } from './journeyCoverModel';
import './journey-cover.css';

export function useJourneyCover(journey: Pick<Journey, 'cover' | 'days'>) {
  const [failedImages, setFailedImages] = useState<ReadonlySet<string>>(() => new Set());
  const image = journeyCoverCandidates(journey).find(candidate => !failedImages.has(candidate)) ?? '';
  return { image, onError: () => setFailedImages(previous => new Set([...previous, image])) };
}

export function JourneyCover({ journey, lazy = true }: { journey: Pick<Journey, 'cover' | 'days'>; lazy?: boolean }) {
  const { image, onError } = useJourneyCover(journey);
  return image
    ? <img src={image} alt="" loading={lazy ? 'lazy' : undefined} onError={onError} />
    : <span className="journey-cover-placeholder" aria-hidden="true"><Route size={24} /></span>;
}
