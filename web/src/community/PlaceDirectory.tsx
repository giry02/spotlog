import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Bookmark, Check, ChevronRight, Image, ImageOff, List, MapPin, Search, SlidersHorizontal, Sparkles, Video, X } from 'lucide-react';
import type { Place, PlaceKind } from '../data';
import { DemoPlaceRating, DemoPlaceReviewThread, DemoSponsoredPlace } from '../DemoPlaceStories';
import { compareDemoPlaceReviews, getDemoPlaceReview, selectDemoSponsoredPlace } from '../demoPlaceReviewData';
import { formatPlaceSearchDistance, placeSearchOriginOptions } from '../placeSearchPresentation';
import { distanceBetween } from '../tripPlan';
import { AppMenuButton } from '../AppMenu';
import { CardSocial, useCardSocialStore } from '../CardSocial';
import { cardKey } from '../cardSocialState';
import { BottomSheet } from '../BottomSheet';
import { filterHomePlaces, publicPlaceRegion, type HomeRegionReference } from '../homeDiscovery';
import { interestKindLabels } from '../interestCollectionStore';
import { LandmarkGuideCard } from '../LandmarkGuideCard';
import { getPlacePhotos } from '../PhotoPlaceCard';
import { usePublicReview } from '../publicReview';
import { ScreenHeader } from '../ScreenHeader';
import { placeSearchActionLabel, planningAiAvailable } from '../planningAiAvailability';
import PublicPlaceFacts from './PublicPlaceFacts';
import { hasPlaceDiscussion, uniqueDirectoryPlaces, waveonDirectoryAlias } from './placeDirectoryIdentity';
import './place-directory.css';

export interface PlaceDirectorySearch { region: string; district?: string; query: string }
export interface PlaceDirectoryProps {
  active?: boolean;
  places: Place[];
  references?: ReadonlyArray<HomeRegionReference>;
  search: PlaceDirectorySearch;
  kind: PlaceKind | 'ALL';
  savedIds: string[];
  onSearchChange: (search: PlaceDirectorySearch) => void;
  onKindChange: (kind: PlaceKind | 'ALL') => void;
  onApplyFilters?: (search: PlaceDirectorySearch, kind: PlaceKind | 'ALL') => void;
  onReset: () => void;
  onToggle: (id: string, equivalentIds?: readonly string[]) => void;
  onShare: (place: Place) => void;
  onUsePlace?: (place: Place) => void;
  onOpenAiSearch?: () => void;
  onBack: () => void;
  onViewChange: (view: 'GUIDE' | 'PHOTO' | 'VIDEO') => void;
}
const emptyReferences: ReadonlyArray<HomeRegionReference> = [];
const placeKinds: Array<PlaceKind | 'ALL'> = ['ALL', 'LANDMARK', 'FOOD', 'CAFE', 'STAY', 'SHOP', 'LEISURE'];
const kindName = (kind: PlaceKind | 'ALL') => kind === 'ALL' ? '전체 종류' : interestKindLabels[kind];
const pageSize = 12;
const initialThumbnailCount = 5;
const placeDiscussionNamespace = 'directory:public-place';
type DirectorySort = 'DEFAULT' | 'NAME' | 'DISTANCE' | 'RATING' | 'REVIEW_COUNT';
const isReviewSort = (sort: DirectorySort) => sort === 'RATING' || sort === 'REVIEW_COUNT';

function sortDirectoryPlaces(places: Place[], sort: DirectorySort, origin?: Place) {
  if (sort === 'RATING') return [...places].sort(compareDemoPlaceReviews);
  if (sort === 'REVIEW_COUNT') return [...places].sort((left, right) =>
    (getDemoPlaceReview(right)?.reviewCount ?? 0) - (getDemoPlaceReview(left)?.reviewCount ?? 0));
  if (sort === 'NAME') return [...places].sort((left, right) => left.name.localeCompare(right.name, 'ko-KR'));
  if (sort === 'DISTANCE' && origin) {
    const distances = new Map(places.map(place => [place.id, distanceBetween(origin, place)]));
    return [...places].sort((left, right) => (distances.get(left.id) ?? Infinity) - (distances.get(right.id) ?? Infinity));
  }
  return places;
}

const directoryPhotoFraming: Partial<Record<string, { sourceId: string; position: string }>> = {
  'catalog-busan-piark': { sourceId: 'busan-business-metadata015285', position: '50% 90%' },
  'catalog-busan-waveon': { sourceId: 'busan-business-metadata012148', position: '43% 50%' },
  'catalog-busan-geumsu': { sourceId: 'busan-business-metadata012464', position: '74% 50%' },
};

function Thumbnail({ place, eager }: { place: Place; eager: boolean }) {
  const [failed, setFailed] = useState<string[]>([]);
  const { state: { withdrawnImages } } = usePublicReview();
  const framing = directoryPhotoFraming[place.id];
  const photos = getPlacePhotos(place, true).filter(photo => !failed.includes(photo.image) && !withdrawnImages.includes(photo.image));
  const featured = framing && photos.find(photo => photo.sourceId === framing.sourceId);
  const photo = featured || photos.find(photo => photo.image === place.image) || photos[0];
  const position = featured ? framing?.position : photo?.objectPosition;
  return photo ? <img src={photo.image} alt="" loading={eager ? 'eager' : 'lazy'} style={position ? { objectPosition: position } : undefined} onError={() => setFailed(current => [...current, photo.image])}/>
    : <span className="community-place-directory__image-empty" aria-hidden="true"><ImageOff size={24}/></span>;
}

/** Compact public list. Rich photos, attribution and existing actions belong to one detail sheet. */
export default function PlaceDirectory({ active = true, places, references = emptyReferences, search, kind, savedIds, onSearchChange, onKindChange, onApplyFilters, onReset, onToggle, onShare, onUsePlace, onOpenAiSearch, onBack, onViewChange }: PlaceDirectoryProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftRegion, setDraftRegion] = useState(search.region);
  const [draftKind, setDraftKind] = useState<PlaceKind | 'ALL'>(kind);
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const [reportQuery] = useState(() => new URLSearchParams(window.location.search));
  const reportView = reportQuery.get('view');
  const reportExamples = reportQuery.get('demo') === 'places'
    || (reportQuery.get('demo') === 'report' && (reportView === 'places' || reportView === 'reviews'));
  const [showExamples, setShowExamples] = useState(reportExamples);
  const [sort, setSort] = useState<DirectorySort>(reportExamples ? 'RATING' : 'DEFAULT');
  const [originId, setOriginId] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const reportExamplePrefilled = useRef(false);
  const sharedPlaceOpened = useRef(false);
  const discussions = useCardSocialStore();
  const alias = useMemo(() => waveonDirectoryAlias(places), [places]);
  const selected = places.find(place => place.id === selectedId);
  const equivalentIds = (id: string) => alias?.place.id === id ? [alias.legacyId] : [];
  const isSaved = (id: string) => savedIds.includes(id) || equivalentIds(id).some(legacyId => savedIds.includes(legacyId));
  const toggleSaved = (id: string) => onToggle(id, equivalentIds(id));
  const legacyDiscussionId = selected && equivalentIds(selected.id).find(id => hasPlaceDiscussion(discussions?.[cardKey(placeDiscussionNamespace, id)]));
  const selectedHasDiscussion = selected && hasPlaceDiscussion(discussions?.[cardKey(placeDiscussionNamespace, selected.id)]);
  const selectedDiscussionId = selectedHasDiscussion ? selected?.id : legacyDiscussionId ?? selected?.id;
  const results = useMemo(() => uniqueDirectoryPlaces(filterHomePlaces(places, { ...search, kind }, references), alias),
    [places, alias, references, search.region, search.district, search.query, kind]);
  const origins = useMemo(() => sort === 'DISTANCE' ? placeSearchOriginOptions(uniqueDirectoryPlaces(
    places.filter(place => !search.region || publicPlaceRegion(place, references) === search.region), alias,
  )) : [], [places, alias, search.region, references, sort]);
  const origin = origins.find(place => place.id === originId);
  const featuredReview = showExamples ? results.find(place => getDemoPlaceReview(place)) : undefined;
  const sponsor = featuredReview ? selectDemoSponsoredPlace([featuredReview], results) : undefined;
  const organicResults = sponsor ? results.filter(place => place.id !== sponsor.id) : results;
  const rankedResults = sortDirectoryPlaces(organicResults, sort, origin);
  const selectedIsSponsored = Boolean(sponsor && selected?.id === sponsor.id);
  const regions = [...new Set(places.map(place => publicPlaceRegion(place, references)))].filter(region => region && region !== '지역 미정');
  if (search.region && !regions.includes(search.region)) regions.push(search.region);
  const hasFilters = Boolean(search.region || search.district || search.query.trim() || kind !== 'ALL');
  useEffect(() => { setVisibleCount(pageSize); }, [search.region, search.district, search.query, kind, sort, originId]);
  useEffect(() => {
    const id = reportQuery.get('place');
    if (!active || !id || sharedPlaceOpened.current) return;
    const target = places.find(place => place.id === id && !place.personal);
    if (target) {
      sharedPlaceOpened.current = true;
      setSelectedId(alias?.legacyId === target.id ? alias.place.id : target.id);
    }
  }, [active, alias, places, reportQuery]);
  useEffect(() => {
    if (!active || !reportExamples || reportExamplePrefilled.current) return;
    reportExamplePrefilled.current = true;
    if (reportView === 'reviews' && places.some(place => place.id === 'catalog-busan-waveon')) {
      setSelectedId('catalog-busan-waveon');
    }
    if (search.region || search.district || search.query.trim() || kind !== 'ALL') return;
    const preset = { region: '부산', query: '' };
    if (onApplyFilters) onApplyFilters(preset, 'CAFE');
    else { onSearchChange(preset); onKindChange('CAFE'); }
  }, [active, reportExamples, reportView, places, search, kind, onApplyFilters, onSearchChange, onKindChange]);
  const toggleExamples = () => {
    setShowExamples(!showExamples);
    if (showExamples) {
      if (isReviewSort(sort)) setSort('DEFAULT');
    } else {
      setSort('RATING');
    }
  };
  const openFilters = () => { setDraftRegion(search.region); setDraftKind(kind); setFiltersOpen(true); };
  const applyFilters = () => {
    const next = { region: draftRegion, ...(draftRegion === search.region && search.district ? { district: search.district } : {}), query: search.query };
    if (onApplyFilters) onApplyFilters(next, draftKind);
    else { onSearchChange(next); onKindChange(draftKind); }
    setFiltersOpen(false);
  };
  return <div className="community-place-directory">
    <ScreenHeader title="장소 찾기" leading={<button type="button" aria-label="장소 찾기 이전 화면" onClick={onBack}><ArrowLeft size={22}/></button>} actions={<AppMenuButton/>}/>
    <div className="community-place-directory__content">
      <label className="community-place-directory__search"><Search size={18} aria-hidden="true"/><input type="search" aria-label="장소 이름·지역 검색" placeholder="가고 싶은 곳을 검색하세요" value={search.query} onChange={event => onSearchChange({ ...search, query: event.target.value })}/>{search.query && <button type="button" aria-label="장소 검색어 지우기" onClick={() => onSearchChange({ ...search, query: '' })}><X size={18}/></button>}</label>
      {onOpenAiSearch && <button type="button" className="place-assistant-entry" onClick={onOpenAiSearch}>{planningAiAvailable ? <Sparkles size={18} aria-hidden="true"/> : <SlidersHorizontal size={18} aria-hidden="true"/>}<span><strong>{placeSearchActionLabel}</strong><small>지역과 원하는 분위기를 문장으로 말해요</small></span><ChevronRight size={17} aria-hidden="true"/></button>}
      <div className="community-place-directory__toolbar"><button type="button" className="community-place-directory__filter" aria-haspopup="dialog" onClick={openFilters}><SlidersHorizontal size={17}/><span>{[search.region, search.district].filter(Boolean).join(' ') || '전체 지역'} · {kindName(kind)}</span></button><div className="community-place-directory__views" role="group" aria-label="장소 보는 방식"><button type="button" aria-label="장소 목록" aria-pressed="true" onClick={() => onViewChange('GUIDE')}><List size={19}/></button><button type="button" aria-label="장소 사진 둘러보기" aria-pressed="false" onClick={() => onViewChange('PHOTO')}><Image size={19}/></button><button type="button" aria-label="장소 영상 둘러보기" aria-pressed="false" onClick={() => onViewChange('VIDEO')}><Video size={19}/></button></div></div>
      <div className="community-place-directory__results-title"><h2>{search.query.trim() ? `“${search.query.trim()}” 검색 결과` : search.region ? `${search.region} ${kind === 'ALL' ? '장소' : kindName(kind)}` : kind === 'ALL' ? '모든 장소' : kindName(kind)}<span>{results.length}곳</span></h2>{hasFilters && <button type="button" onClick={onReset}>초기화</button>}</div>
      <div className="community-place-directory__sort">
        <label><span>정렬</span><select aria-label="장소 정렬" value={sort} onChange={event => setSort(event.target.value as DirectorySort)}>
          <option value="DEFAULT">등록 순서</option><option value="NAME">이름순</option><option value="DISTANCE">가까운순</option>
          {showExamples && <><option value="RATING">예시 평점 높은순</option><option value="REVIEW_COUNT">예시 후기 많은순</option></>}
        </select></label>
        <button type="button" aria-label="예시 후기·광고 보기" aria-pressed={showExamples} onClick={toggleExamples}>{showExamples ? '예시 숨기기' : '예시 후기·광고 보기'}</button>
      </div>
      {sort === 'DISTANCE' && <div className="community-place-directory__distance">
        <label><span>거리 기준 장소</span><select value={origin?.id ?? ''} onChange={event => setOriginId(event.target.value)}>
          <option value="">기준 장소 선택</option>{origins.map(place => <option value={place.id} key={place.id}>{place.name} · {place.area}</option>)}
        </select></label>
        <p>{origin ? '등록된 좌표 사이의 직선 거리입니다.' : '기준 장소를 선택하면 가까운 순서로 보여줘요.'}</p>
      </div>}
      {showExamples && <p className="community-place-directory__example-note">예시용 평점·후기·광고를 표시합니다.</p>}
      {results.length ? <><div className="community-place-directory__list" aria-label="공개 장소 목록">{rankedResults.slice(0, visibleCount).map((place, index) => {
        const saved = isSaved(place.id);
        const review = showExamples ? getDemoPlaceReview(place) : undefined;
        return <Fragment key={place.id}>
          <article className="community-place-directory__row">
            <button type="button" className="community-place-directory__open" onClick={() => setSelectedId(place.id)} aria-label={`${place.name} 상세 보기`}>
              {review && isReviewSort(sort) && <span className="community-place-directory__rank" aria-label={`예시 순위 ${index + 1}위`}>{index + 1}</span>}
              <span className="community-place-directory__image"><Thumbnail place={place} eager={active && index < initialThumbnailCount}/></span>
              <span className="community-place-directory__copy">
                <span className="community-place-directory__meta">{interestKindLabels[place.kind]} · {place.area}</span>
                <strong>{place.name}</strong>
                {review && <DemoPlaceRating place={place} enabled/>}
                {sort === 'DISTANCE' && origin && <span className="community-place-directory__meta">{formatPlaceSearchDistance(distanceBetween(origin, place))}</span>}
                <span className="community-place-directory__description">{review?.oneLine || place.hook || place.description}</span>
              </span>
            </button>
            <button type="button" className="community-place-directory__save" aria-label={`${place.name} ${saved ? '저장 해제' : '저장'}`} aria-pressed={saved} onClick={() => toggleSaved(place.id)}><Bookmark size={22} fill={saved ? 'currentColor' : 'none'}/></button>
          </article>
          {sponsor && index === Math.min(1, rankedResults.length - 1) && <div className="community-place-directory__sponsor"><DemoSponsoredPlace place={sponsor} enabled onOpen={() => setSelectedId(sponsor.id)}/></div>}
        </Fragment>;
      })}</div>{visibleCount < rankedResults.length && <button type="button" className="community-place-directory__load" onClick={() => setVisibleCount(current => current + pageSize)}>장소 더 불러오기<ChevronRight size={17}/><span>{Math.min(visibleCount, rankedResults.length)} / {rankedResults.length}</span></button>}</> : <section className="community-place-directory__empty">
        <MapPin size={26} aria-hidden="true"/><h3>조건에 맞는 장소가 없어요</h3>
        <div className="community-place-directory__empty-actions">
          {search.query.trim() && <button type="button" onClick={() => onSearchChange({ ...search, query: '' })}>검색어 지우기</button>}
          {search.region && search.district && <button type="button" onClick={() => onSearchChange({ region: search.region, query: search.query })}>{search.region} 전체 보기</button>}
          {hasFilters && <button type="button" onClick={onReset}>조건 초기화</button>}
        </div>
      </section>}
    </div>
    {filtersOpen && <BottomSheet title="장소 찾기 조건" onClose={() => setFiltersOpen(false)}><div className="community-place-directory-filters"><label><span>활동 지역</span><select aria-label="장소 필터 지역" value={draftRegion} onChange={event => setDraftRegion(event.target.value)}><option value="">전체 지역</option>{regions.map(region => <option key={region} value={region}>{region}</option>)}</select></label>{search.district && draftRegion === search.region && <button type="button" onClick={() => { onSearchChange({ region: search.region, query: search.query }); setFiltersOpen(false); }}>{search.district} 동네 조건 해제<X size={16}/></button>}<fieldset><legend>장소 종류</legend><div className="community-place-directory-filters__kinds">{placeKinds.map(value => <button type="button" key={value} aria-pressed={draftKind === value} onClick={() => setDraftKind(value)}><span>{kindName(value)}</span>{draftKind === value && <Check size={16}/>}</button>)}</div></fieldset><button type="button" className="community-place-directory-filters__apply" onClick={applyFilters}>이 조건으로 보기</button></div></BottomSheet>}
    {selected && <BottomSheet title="장소 상세" onClose={() => setSelectedId(null)}>{selectedIsSponsored && <p className="community-place-directory__example-note">광고 · 시연 예시</p>}<LandmarkGuideCard place={selected} variant="detail" facts={<PublicPlaceFacts key={selected.id} place={selected}/>} saved={isSaved(selected.id)} onToggle={() => toggleSaved(selected.id)} onShare={() => onShare(selected)} showCredit/><section className="community-place-directory__discussion" aria-label="방문 이야기">
      <h3>방문 이야기</h3>
      <CardSocial key={selectedDiscussionId} journeyId={placeDiscussionNamespace} blockId={selectedDiscussionId ?? selected.id} placeName={selected.name} scope="place"/>
      {selectedHasDiscussion && legacyDiscussionId && <details className="community-place-directory__legacy-discussion">
        <summary>이전 장소 등록의 방문 이야기</summary>
        <CardSocial key={legacyDiscussionId} journeyId={placeDiscussionNamespace} blockId={legacyDiscussionId} placeName={selected.name + ' 이전 등록'} scope="place"/>
      </details>}
    </section>{showExamples && <DemoPlaceReviewThread key={selected.id} place={selected} enabled showExamplePhoto/>}{onUsePlace && <button type="button" className="primary wide place-use-action" onClick={() => { setSelectedId(null); onUsePlace(selected); }}><MapPin size={18}/>여행·약속에 담기</button>}</BottomSheet>}
  </div>;
}
