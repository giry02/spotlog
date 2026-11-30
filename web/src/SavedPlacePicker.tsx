import { useState } from 'react';
import { BedDouble, Coffee, MapPin, ShoppingBag, Ticket, Utensils, type LucideIcon } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import type { Place, PlaceKind } from './data';
import { filterInterestPlaces, interestKindLabels, interestPlaceRegion } from './interestCollectionStore';
import { getPlacePhotos, type PlacePhoto } from './PhotoPlaceCard';
import './saved-place-use.css';

const placeKinds = Object.entries(interestKindLabels) as [PlaceKind, string][];
const byName = new Intl.Collator('ko');
const kindIcons: Record<PlaceKind, LucideIcon> = {
  LANDMARK: MapPin, FOOD: Utensils, CAFE: Coffee, STAY: BedDouble, SHOP: ShoppingBag, LEISURE: Ticket,
};

function SavedPickerThumbnail({ photo, kind }: { photo?: PlacePhoto; kind: PlaceKind }) {
  const [failed, setFailed] = useState(false);
  const Icon = kindIcons[kind];
  return <span className="saved-use-picker-photo" aria-hidden="true">
    {photo && !failed ? <img src={photo.image} alt="" style={{ objectPosition: photo.objectPosition }} loading="lazy" decoding="async" onError={() => setFailed(true)}/> : <Icon size={20}/>}
  </span>;
}

export default function SavedPlacePicker({ places, visiblePlaces, onClose, onUse }: {
  places: Place[];
  visiblePlaces: Place[];
  onClose: () => void;
  onUse: (places: Place[]) => void;
}) {
  const [kind, setKind] = useState<PlaceKind | ''>('');
  const [region, setRegion] = useState('');
  const [allPlaces, setAllPlaces] = useState(false);
  const [chosenIds, setChosenIds] = useState<string[]>([]);
  const [onlyChosen, setOnlyChosen] = useState(false);
  const hasScope = visiblePlaces.length < places.length;
  const inScope = hasScope && !allPlaces ? visiblePlaces : places;
  const availableById = new Map(places.map(place => [place.id, place]));
  const chosen = chosenIds.flatMap(id => {
    const place = availableById.get(id);
    return place ? [place] : [];
  });
  const options = onlyChosen ? chosen : inScope;
  const regions = [...new Set(options.map(interestPlaceRegion))].sort(byName.compare);
  const inRegion = filterInterestPlaces(options, undefined, region);
  const availableKinds = new Set(inRegion.map(place => place.kind));
  const matching = inRegion.filter(place => !kind || place.kind === kind).sort((first, second) => byName.compare(first.name, second.name));
  const chosenSet = new Set(chosenIds);
  const clearFilters = () => { setRegion(''); setKind(''); };

  return <BottomSheet title="사용할 장소 고르기" onClose={onClose}>
    <div className="saved-use-picker">
      <div className="saved-use-picker-controls">
        {hasScope && <button type="button" className="saved-use-picker-scope" aria-pressed={allPlaces} onClick={() => {
          setAllPlaces(current => !current);
          clearFilters();
        }}>{allPlaces ? '현재 목록만 보기' : '보관함 전체에서 고르기'}</button>}
        <fieldset className="saved-use-picker-kinds">
          <legend>장소 종류</legend>
          <button type="button" aria-pressed={!kind} onClick={() => setKind('')}>전체</button>
          {placeKinds.filter(([value]) => availableKinds.has(value) || value === kind).map(([value, label]) => {
            const Icon = kindIcons[value];
            return <button type="button" key={value} aria-pressed={kind === value} onClick={() => setKind(value)}><Icon size={15} aria-hidden="true"/>{label}</button>;
          })}
        </fieldset>
        <div className="saved-use-picker-filters">
          <label><span>지역</span><select value={region} onChange={event => setRegion(event.currentTarget.value)}>
            <option value="">전체 지역</option>
            {regions.map(value => <option key={value} value={value}>{value}</option>)}
            {region && !regions.includes(region) && <option value={region}>{region}</option>}
          </select></label>
          <button className="saved-use-picker-selected" type="button" aria-pressed={onlyChosen} onClick={() => {
            setOnlyChosen(current => !current);
            clearFilters();
          }}>선택한 장소 {chosen.length}곳</button>
        </div>
        <span className="saved-use-picker-count" role="status">{matching.length}곳 표시</span>
      </div>
      <div className="saved-use-picker-results">
        {placeKinds.map(([value, label]) => {
          const group = matching.filter(place => place.kind === value);
          const Icon = kindIcons[value];
          return group.length > 0 && <section key={value} className="saved-use-picker-group" aria-label={label}>
            <h3><Icon size={17} aria-hidden="true"/>{label}<small>{group.length}곳</small></h3>
            {group.map(place => {
              const photo = getPlacePhotos(place)[0];
              return <label key={place.id} className="saved-use-picker-place">
                <SavedPickerThumbnail key={photo?.image} photo={photo} kind={place.kind}/>
                <span className="saved-use-picker-copy"><small><span>{label}</span><span aria-hidden="true">·</span>{place.area || interestPlaceRegion(place)}</small><strong>{place.name}</strong></span>
                <input type="checkbox" checked={chosenSet.has(place.id)} onChange={event => {
                  const checked = event.currentTarget.checked;
                  setChosenIds(current => checked ? [...new Set([...current, place.id])] : current.filter(id => id !== place.id));
                }}/>
              </label>;
            })}
          </section>;
        })}
        {!matching.length && <div className="saved-use-picker-empty">
          <p>{onlyChosen && !chosen.length ? '아직 선택한 장소가 없어요.' : '선택한 조건에 맞는 장소가 없어요.'}</p>
          {(kind || region) && <button type="button" onClick={clearFilters}>필터 초기화</button>}
        </div>}
      </div>
      <footer className="saved-use-picker-footer">
        <button type="button" className="primary wide" disabled={!chosen.length} onClick={() => onUse(chosen)}>
          {chosen.length ? `${chosen.length}곳 사용하기` : '장소를 선택해 주세요'}
        </button>
      </footer>
    </div>
  </BottomSheet>;
}
