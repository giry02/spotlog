import { useUiCopy } from './frontendCopy';
import { useLocale } from './locale';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Activity, ArrowDown, ArrowUp, ArrowLeft, ArrowRight, CalendarDays, ChevronRight, MapPin, MapPinPlus, Plus, ReceiptText, Sparkles, Trash2, MoreHorizontal, Copy, Undo2, CheckCircle2, SkipForward, RefreshCw, Clock3, Map as MapIcon, Utensils, Coffee, BedDouble, Store, GripVertical } from 'lucide-react';
import { placeKindLabel, type Journey, type Place, type PlanningSlot } from './data';
import { plannerTimeline, planningSlotLabel, planningGapLabel, plannerVisitContext } from './plannerTimeline';
import { DayNavigation } from './DayNavigation';
import { BottomSheet } from './BottomSheet';
import { TripCandidateReview } from './TripCandidateReview';
import { addNearbyVisit, addTripCandidate, confirmTripCandidates, isCandidateAnchor, nearbyPlanningSlot } from './tripCandidates';
import { TripPlacePicker } from './TripPlacePicker';
import { PhotoCredit } from './PublicTourismCredit';
import { JourneyCover } from './JourneyCoverImage';
import { Button, Field } from './ui';
import { NearbyBusinessSheet, StayForm, type StayChoice } from './NearbyBusinessSheet';
import { addPlanDay, appendPlanPlace, canDragPlanVisit, copyPlanDay, distanceBetween, hasLocation, movePlanVisitBefore, normalizePlan, planVisitGroups, removePlanDay, removePlanVisit, reorderPlanVisit, replacePlanBusiness, setPlanDates, setPlanStay, transferVisit } from './tripPlan';
import { usePlanDragOrder } from './usePlanDragOrder';
import { OfflineTripControl, OfflineTripManagement, useOfflineTrip } from './OfflineTripControl';
import { nextPendingInDay, nextPendingDay, rememberTravelPosition, setVisitProgress, tripChangeIdentity, visitProgress } from './tripProgress';
import GoogleDirectionsButton from './GoogleDirectionsButton';
import { parseDurationMinutes } from './routeData';
import { courseDayFacts, courseStayLabel } from './coursePreviewModel';
import type { RouteWarning } from './routeWarnings';
import { privatePlanningPreferences } from './together/creationPreferences';
import { setPersonalTripDateRange } from './personalTripDates';
import { placeSearchActionLabel, planningAiAvailable } from './planningAiAvailability';
import './trip-plan.css';
import './personal-trip-refinement.css';
import './trip-usability.css';
import './personal-trip-purpose.css';
import './together/creation-preferences.css';

const CustomerSettlement = lazy(() => import('./CustomerSettlement'));

type Props = { journey: Journey; initialDay?: number; catalog: Place[]; savedPlaces: Place[]; onBack: () => void; onChange: (next: Journey) => boolean; onAddLandmark: () => void;
  onGuide?: (day: number) => void; onTrash?: () => void; onTogether?: () => void; onTryWithPeople?: () => void;
  settlementAccountId?: string;
  onSaveBusiness:(place:Place)=>boolean;
  onCopy: () => void; onJournal: (options?: { includePlanned?: boolean }) => void; renderMap: (places: Place[], selected: string | undefined, onSelect: (id: string) => void, onResolveWarning?: (warning: RouteWarning) => void) => ReactNode };
export function PersonalTrip({ journey: input, initialDay, catalog, savedPlaces, onBack, onChange, onCopy, onJournal, renderMap,onSaveBusiness,onGuide,onTrash,onTogether,onTryWithPeople,settlementAccountId }: Props) {
  const copy=useUiCopy();
  const { locale, t } = useLocale();
  const en = locale === 'en';
  const journey = normalizePlan(input);
  const planningPreferences = privatePlanningPreferences(journey);
  const offlineTrip = useOfflineTrip(journey);
  const [isEditing, setIsEditing] = useState(() => journey.planStage === 'DRAFT' || Boolean(journey.businessCandidates?.length) || !journey.days.some(day => day.places.length));
  const [selectedDay, setSelectedDay] = useState(() => journey.days.find(day => day.day === initialDay)?.day
    ?? journey.days.find(day => day.dayId === journey.travelProgress?.dayId)?.day ?? 1);
  const [anchorId, setAnchorId] = useState<string | null>(null);
  const [planningSlot,setPlanningSlot]=useState<PlanningSlot|undefined>();
  const [removing, setRemoving] = useState<Place | null>(null);
  const [addingLandmark, setAddingLandmark] = useState(false);
  const [placeSearchMode,setPlaceSearchMode] = useState<'MANUAL'|'ASSISTANT'>('MANUAL');
  const [menu, setMenu] = useState<'trip'|'day'|null>(null);
  const [settlementOpen, setSettlementOpen] = useState(false);
  const [tripSettings, setTripSettings] = useState<{title:string;startDate:string;endDate:string;datesOnly?:boolean}|null>(null);
  const [editing, setEditing] = useState<Place | null>(null);
  const [stayEditing,setStayEditing]=useState<Place|null>(null);
  const [transferring, setTransferring] = useState<Place | null>(null);
  const [targetDay, setTargetDay] = useState('');
  const [copyVisit, setCopy] = useState(false);
  const [linked, setLinked] = useState(true);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [mapOpen, setMapOpen] = useState(() => input.planStage !== 'DRAFT' && !input.businessCandidates?.length && input.days.some(day => day.places.length));
  const [reviewOpen, setReviewOpen] = useState(false);
  const [includePlanned, setIncludePlanned] = useState(false);
  const [selectedVisit, setSelectedVisit] = useState(() => journey.days.find(day => day.day === selectedDay)?.places
    .find(place => place.visitId === journey.travelProgress?.visitId)?.visitId);
  const [replacing, setReplacing] = useState<{ dayId: string; visitId: string; closerTo?: Place } | null>(null);
  const [warning, setWarning] = useState<RouteWarning | null>(null);
  const [undo, setUndo] = useState<{ previous: Journey; after: string;previousDay:number } | null>(null);
  const day = journey.days.find(day => day.day === selectedDay) ?? journey.days[0];
  const canReorder = isEditing && journey.isMine && journey.purpose === 'PLAN' && journey.visibility === 'PRIVATE' && !journey.trash;
  const candidateCount = new Set(journey.businessCandidates?.flatMap(group => group.options.map(option => option.place.id))).size;
  const hasPlaces = journey.days.some(item => item.places.length);
  const emptyTrip = !hasPlaces && !candidateCount && !journey.days.some(item => item.blocks.length || item.story.trim() || item.planningGaps?.length);
  const canEditTrip = journey.isMine && journey.purpose === 'PLAN' && journey.visibility === 'PRIVATE' && !journey.trash;
  const needsReview = journey.planStage === 'DRAFT' || candidateCount > 0;
  // A planning generator's dateRange is not a selected departure date or provenance.
  const dateLabel = journey.startDate || (en ? 'Dates undecided' : '날짜 미정');
  const curatedCopy = (journey.sourceAuthor === '스팟인모임 큐레이션' && journey.tags.includes('스팟인모임 추천'))
    || (journey.sourceAuthor === 'Spotlog 큐레이션' && journey.tags.includes('Spotlog추천'));
  const visitedCount = journey.days.reduce((total, item) => total + item.places.filter(place => visitProgress(journey, place.visitId) === 'done').length, 0);
  const journalLabel = visitedCount ? `다녀온 ${visitedCount}곳으로 여행기 만들기` : copy("여행기로 남기기");
  const anchor = day?.places.find(place => place.visitId === anchorId);
  const replacementDay = journey.days.find(day => day.dayId === replacing?.dayId);
  const replacementTarget = replacementDay?.places.find(place => place.visitId === replacing?.visitId);
  const replacementIndex = replacementDay?.places.indexOf(replacementTarget!) ?? -1;
  const replacementAnchor = replacementDay?.places.find(place => place.visitId === replacementTarget?.anchorVisitId)
    ?? replacementDay?.places.slice(0, replacementIndex).reverse().find(place => place.kind === 'LANDMARK')
    ?? replacementDay?.places.find(place => place.kind === 'LANDMARK') ?? replacementTarget;
  const nextVisit = day && nextPendingInDay(journey, day);
  const nextDay = day && !nextVisit ? nextPendingDay(journey, day.dayId!) : undefined;
  const resolvedCount = day?.places.filter(place => visitProgress(journey, place.visitId) !== 'pending').length ?? 0;
  const traveling = !isEditing && Boolean(journey.travelProgress && (journey.status === 'TRAVELING' || Object.keys(journey.travelProgress.visits).length > 0));
  const warningVisit = journey.days.flatMap(day => day.places).find(place => place.visitId === warning?.visitId);
  const warningFrom = journey.days.flatMap(day => day.places).find(place => place.visitId === warning?.fromVisitId);
  useEffect(() => {
    const visitId = input.travelProgress?.visitId;
    if (!visitId) return;
    const frame = requestAnimationFrame(() => document.getElementById(`plan-visit-${visitId}`)?.scrollIntoView({ block: 'center' }));
    return () => cancelAnimationFrame(frame);
  }, [input.id]);
  const save = (value: Journey, completed = false) => {
    // Registration changes remain a recoverable private draft until explicit completion.
    const next=normalizePlan(isEditing && !completed ? { ...value, planStage: 'DRAFT' } : value);
    const saved = onChange(next);
    if (saved) { setUndo({ previous: structuredClone(journey), after: tripChangeIdentity(next),previousDay:day?.day??1 }); setError(''); }
    else setError(copy("저장하지 못했어요. 이전 일정은 그대로예요."));
    setStatus(saved ? copy("변경한 일정을 저장했어요") : '');
    return saved;
  };
  const attempt = (operation: () => Journey, close?: () => void, focusDay?: string | number) => { try { let next=operation(); if(focusDay!==undefined){const target=next.days.find(item=>typeof focusDay==='number'?item.day===focusDay:item.dayId===focusDay);if(target)next=rememberTravelPosition(next,target.dayId!,nextPendingInDay(next,target)?.visitId);} if(save(next)){if(focusDay!==undefined)setSelectedVisit(next.travelProgress?.visitId);close?.();} } catch (error) { setError(error instanceof Error ? error.message : copy("변경하지 못했어요.")); } };
  const changeOrder = (visitId: string, beforeVisitId: string | null) => {
    if (!day || !isEditing) return;
    try {
      const next = movePlanVisitBefore(journey, day.dayId!, visitId, beforeVisitId);
      if (next !== journey && save(next)) setStatus(en ? 'Visit order saved.' : '방문 순서를 저장했어요.');
    } catch (problem) { setError(problem instanceof Error ? problem.message : copy("변경하지 못했어요.")); }
  };
  const dragOrder = usePlanDragOrder({ day, enabled: canReorder, en,
    onDrop: changeOrder,
    onStep: (visitId, direction) => {
      if (!day) return;
      const groups = planVisitGroups(day), index = groups.findIndex(group => group.some(place => place.visitId === visitId));
      const target = groups[index + direction];
      if (index < 0 || !target || !canDragPlanVisit(day, target[0].visitId!)) return;
      changeOrder(visitId, direction === -1 ? target[0].visitId! : groups[index + 2]?.[0].visitId ?? null);
    },
  });
  if (!day) return <div className="page"><button onClick={onBack}>{copy("내 여행으로")}</button><p>{copy("일정을 확인할 수 없어요.")}</p></div>;
  const remove = (related: boolean) => { if (removing?.visitId) attempt(()=>removePlanVisit(journey,removing.visitId!,related),()=>setRemoving(null)); };
  const previousStay = journey.days.find(item=>item.day===day.day-1)?.places.find(place=>place.kind==='STAY');
  const routePlaces = previousStay ? [previousStay,...day.places] : day.places;
  const rememberPosition = (targetDay: typeof day, visitId?: string) => {
    try {
      if (!onChange(normalizePlan(rememberTravelPosition(journey, targetDay.dayId!, visitId)))) { setError(en ? 'Could not save your position.' : '진행 위치를 저장하지 못했어요.'); return false; }
      setSelectedDay(targetDay.day); setSelectedVisit(visitId); setError(''); return true;
    } catch { setError(en ? 'This stop has changed. Check your itinerary.' : '방문 위치가 바뀌었어요. 일정을 확인해 주세요.'); return false; }
  };
  const chooseVisit = (visitId: string) => { if (day.places.some(place => place.visitId === visitId) && !rememberPosition(day, visitId)) return; setSelectedVisit(visitId); document.getElementById(`plan-visit-${visitId}`)?.scrollIntoView({behavior:'smooth',block:'center'}); };
  const changeProgress = (place: Place, value: 'done' | 'skipped' | 'pending') => {
    try {
      const next = setVisitProgress(journey, day.dayId!, place.visitId!, value);
      if (!save(next)) return;
      setSelectedVisit(next.travelProgress?.visitId); setEditing(null);
      setStatus(en ? value === 'done' ? 'Visit completed.' : value === 'skipped' ? 'Visit skipped. You can restore it in the place menu.' : 'Visit restored.' : value === 'done' ? '방문 완료로 표시했어요.' : value === 'skipped' ? '건너뛰었어요. 장소 메뉴에서 되돌릴 수 있어요.' : '미방문으로 되돌렸어요.');
    } catch (error) { setError(error instanceof Error ? error.message : '진행을 저장하지 못했어요.'); }
  };
  const startReplacement = (place: Place, closerTo?: Place) => {
    const sourceDay = journey.days.find(item => item.places.some(visit => visit.visitId === place.visitId));
    if (!sourceDay) return;
    if (!isEditing) startEditing();
    setEditing(null); setWarning(null); setReplacing({ dayId: sourceDay.dayId!, visitId: place.visitId!, closerTo }); setError('');
  };
  const openTransfer = (place: Place) => { if(!isEditing)startEditing();setTransferring(place); setTargetDay(journey.days.find(item => item.dayId !== day.dayId)?.dayId ?? day.dayId!); setCopy(false); setLinked(true); setEditing(null); setWarning(null); };
  const closeMenu = () => { setMenu(null);setError(''); };
  const openMapVisit=(place:Place)=>{if(!rememberPosition(day, place.visitId))return false;if(!hasLocation(place)){setEditing(structuredClone(place));return false;}setSelectedVisit(place.visitId);setMapOpen(true);requestAnimationFrame(()=>document.getElementById('personal-route')?.scrollIntoView({behavior:'smooth',block:'start'}));return true;};
  const startEditing = () => { setIsEditing(true); setMapOpen(false); setUndo(null); setStatus(''); setError(''); };
  const openTripSettings = (datesOnly = false) => {
    if (!isEditing) startEditing();
    setError('');
    setTripSettings({ title: journey.title, startDate: journey.startDate ?? '', endDate: journey.startDate ? journey.days.at(-1)?.date ?? '' : '', datesOnly });
  };
  const changeTripStart = (value: string) => setTripSettings(current => {
    if (!current) return current;
    try {
      const dated = setPlanDates(journey, value);
      const pendingSpan = (Date.parse(`${current.endDate}T00:00:00Z`) - Date.parse(`${current.startDate}T00:00:00Z`)) / 86400000;
      const endDate = !value ? '' : Number.isInteger(pendingSpan) && pendingSpan >= 0 && pendingSpan < 30
        ? new Date(Date.parse(`${value}T00:00:00Z`) + pendingSpan * 86400000).toISOString().slice(0, 10)
        : dated.days.at(-1)!.date;
      return { ...current, startDate: value, endDate };
    }
    catch { return { ...current, startDate: value }; }
  });
  const saveTripSettings = () => {
    if (!tripSettings) return;
    try {
      const next = setPersonalTripDateRange({ ...journey, title: tripSettings.title.trim() }, tripSettings.startDate, tripSettings.endDate);
      if (save(next)) { setSelectedDay(current => Math.min(current, next.days.length)); setTripSettings(null); }
    } catch (problem) { setError(problem instanceof Error ? problem.message : copy('날짜를 확인해 주세요.')); }
  };
  const completed = () => { setIsEditing(false); setMapOpen(true); setUndo(null); setStatus(en?'Your private itinerary is saved.':'내 여행에 저장했어요. 수정은 필요할 때 다시 할 수 있어요.'); };
  const finishEditing = () => {
    if (candidateCount) { setReviewOpen(true); return; }
    try { if (save(confirmTripCandidates(journey), true)) completed(); }
    catch (problem) { setError(problem instanceof Error ? problem.message : '장소를 확인해 주세요.'); }
  };
  const closeNearby = () => { setAnchorId(null); setPlanningSlot(undefined); };
  const useNearbyPlace = (direct: boolean, place: Place, stay?: StayChoice): string | null => {
    if (!canEditTrip || !anchor?.visitId) return '기준 장소와 DAY를 다시 확인해 주세요.';
    const context = {
      dayId: stay?.dayId ?? day.dayId!,
      anchorVisitId: anchor.visitId,
      slot: nearbyPlanningSlot(place.kind, planningSlot),
      nights: stay?.nights,
      fixed: stay?.fixed,
    };
    try {
      if (direct) {
        if (!save(addNearbyVisit(journey, place, context), true)) return '장소를 담지 못했어요. 다시 시도해 주세요.';
        closeNearby();
        setStatus(en ? 'Added to your itinerary.' : `DAY ${journey.days.find(item => item.dayId === context.dayId)?.day ?? day.day}에 추가했어요.`);
      } else {
        const next = addTripCandidate(journey, place, context);
        if (!save({ ...next, planStage: 'DRAFT' })) return '후보를 저장하지 못했어요. 다시 시도해 주세요.';
        setIsEditing(true);
        setMapOpen(false);
        setStatus('후보로 담았어요. 마지막 확인에서 한 곳을 골라요.');
      }
      return null;
    } catch (problem) {
      return problem instanceof Error ? problem.message : '담지 못했어요.';
    }
  };
  return <div className={`personal-trip ${isEditing?'plan-edit-mode':'plan-view-mode'}${traveling?' plan-field-mode':''}`}>
    <header className="editor-topbar"><button onClick={onBack} aria-label={copy("뒤로")}><ArrowLeft size={20}/></button><div><small>{emptyTrip?(en?'Saved privately':'내 여행에 저장됨'):isEditing?(en?'Editing itinerary':'일정 작성 중'):t('personalPlan')}</small><strong>{journey.title}</strong></div><div className="plan-header-actions">{!emptyTrip && <Button variant={isEditing?'primary':'secondary'} size="compact" className="plan-mode-action" onClick={isEditing?finishEditing:startEditing}>{isEditing?(en?'Done':'완료'):(en?'Edit':'수정')}</Button>}<button aria-label={t('tripMenu')} onClick={()=>{setIncludePlanned(false);setMenu('trip');}}><MoreHorizontal size={20}/></button></div></header>
    <section className="plan-overview" aria-label={en?'Private itinerary overview':'내 여행 요약'}><div><strong>{emptyTrip?(en?'Your trip is saved':'여행을 만들어 두었어요'):[journey.region,journey.duration].filter(Boolean).join(' · ')}</strong><p>{emptyTrip?(en?'Private · Choose dates and places here, whenever you like.':'나만 보기 · 날짜와 장소는 여기서 하나씩 정해요.'):<>{dateLabel} · {journey.days.reduce((n,item)=>n+item.places.length,0)}{copy('곳')}{curatedCopy ? (en?' · From a curated course':' · 추천 코스에서 가져옴') : ''}</>}</p>{!emptyTrip && <small>{isEditing ? (en?'Choose stops and review alternatives before finishing.':'방문 순서를 바꾸고, 담은 후보는 마지막에 한 곳씩 골라요.') : traveling ? (en?'Follow the next stop and mark visits as you go.':'다음 방문과 길찾기를 확인하며 다녀온 곳을 표시해요.') : (en?'Check each day’s route. Edit only when you need a change.':'DAY별 동선을 먼저 확인하고, 바꿀 때만 수정해요.')}</small>}</div>{!emptyTrip && <JourneyCover journey={journey} />}</section>
    {canEditTrip && <button type="button" className="plan-date-action" onClick={()=>openTripSettings(true)}><CalendarDays size={19} aria-hidden="true"/><span><strong>{journey.startDate ? journey.dateRange : en?'Set dates':'날짜 정하기'}</strong><small>{journey.startDate ? (en?'Change dates':'날짜 변경') : (en?'Undecided · You can do this later':'미정 · 나중에 정해도 돼요')}</small></span><ChevronRight size={17} aria-hidden="true"/></button>}
    {planningPreferences && <details className="plan-private-preferences"><summary>{en?'What you entered while planning':'계획할 때 적은 내용'}<span>{en?'Private':'나만 보기'}</span></summary><div>
      {planningPreferences.prompt.trim() && <p>{planningPreferences.prompt}</p>}
      {(planningPreferences.companions || planningPreferences.transport !== 'undecided' || planningPreferences.arrival) && <p className="plan-private-facts">{[
        planningPreferences.companions ? `${en?'Expected group':'예상 인원'} · ${planningPreferences.companions}` : '',
        planningPreferences.transport !== 'undecided' ? (en ? {walk:'Walking',transit:'Public transport',car:'Car'} : {walk:'도보',transit:'대중교통',car:'자동차'})[planningPreferences.transport] : '',
        planningPreferences.arrival ? `${en?'Starting time':'시작 시각'} · ${planningPreferences.arrival}` : '',
      ].filter(Boolean).join(' · ')}</p>}
    </div></details>}
    <DayNavigation compact showBack={false} days={journey.days} selectedDay={day.day} onSelect={next=>{const target=journey.days.find(item=>item.day===next);if(target&&rememberPosition(target,nextPendingInDay(journey,target)?.visitId)){setAnchorId(null);}}} onBack={onBack}/>
    {isEditing && candidateCount > 0 && <aside className="plan-candidate-banner"><div><strong>{`업체·숙소 후보 ${candidateCount}곳`}</strong><p>완료를 누르면 후보마다 한 곳씩 고를 수 있어요.</p></div></aside>}
    <section className="plan-day">
      <div className="section-heading">
        <div><h2>DAY {day.day}{traveling ? (en?' · On the trip':' · 여행 중') : ''}</h2>{day.places.length ? <p>{day.places.length}{copy('곳')} · {courseStayLabel(courseDayFacts(day).stayMinutes)}{en?' · excludes transfers':' · 이동 제외'}</p> : <p>{en ? 'Choose where you want to go.' : '가고 싶은 곳부터 담아보세요.'}</p>}</div>
        {(routePlaces.length > 0 || isEditing) && <div className="plan-day-tools">
          {routePlaces.length > 0 && <button type="button" className="plan-view-map-toggle" aria-label={mapOpen?copy("지도 접기"):copy("이날의 동선 지도")} title={mapOpen?copy("지도 접기"):copy("이날의 동선 지도")} aria-expanded={mapOpen} aria-controls={mapOpen ? 'personal-route' : undefined} onClick={()=>setMapOpen(!mapOpen)}><MapIcon size={20} aria-hidden="true"/></button>}
          {isEditing && <button type="button" className="plan-icon" aria-label={`DAY ${day.day} ${en?'menu':'메뉴'}`} aria-haspopup="dialog" onClick={()=>setMenu('day')}><MoreHorizontal size={20} aria-hidden="true"/></button>}
        </div>}
      </div>
      {traveling && day.places.length > 0 && <div className="plan-travel-next">
        <p className="plan-help">{en ? `${resolvedCount}/${day.places.length} stops checked` : `${resolvedCount}/${day.places.length}곳 확인`}</p>
        {nextVisit ? <div>
          <button className="outline" onClick={()=>chooseVisit(nextVisit.visitId!)}><ArrowRight size={14}/><span>{en ? 'Continue' : '이어서 방문'} · {nextVisit.name}</span></button>
          <Button size="compact" variant="secondary" className="plan-next-complete" aria-label={`${nextVisit.name} · ${en?'Mark visited':'방문 완료'}`} onClick={()=>changeProgress(nextVisit,'done')}><CheckCircle2 size={14}/>{en?'Done':'완료'}</Button>
          <GoogleDirectionsButton place={nextVisit} className="plan-directions-link" iconOnly en={en} beforeLaunch={() => rememberPosition(day, nextVisit.visitId)}/>
        </div> : nextDay ? <button className="outline" onClick={()=>rememberPosition(nextDay,nextPendingInDay(journey,nextDay)?.visitId)}><ArrowRight size={14}/>{en ? `This day is checked · Continue DAY ${nextDay.day}` : `이 DAY 확인 끝 · DAY ${nextDay.day} 이어가기`}</button> : <p className="plan-help">{en ? 'All planned stops have been checked. You can restore visits from their menus.' : '모든 일정의 방문을 확인했어요. 장소 메뉴에서 미방문으로 되돌릴 수 있어요.'}</p>}
      </div>}
      {mapOpen && !!routePlaces.length && <div className="plan-route" id="personal-route">{renderMap(routePlaces,selectedVisit,chooseVisit,setWarning)}</div>}
      {!isEditing && previousStay && <button id={`plan-visit-${previousStay.visitId}`} className="plan-departure" onClick={()=>{setSelectedVisit(previousStay.visitId);setMapOpen(true);}}>1 · {previousStay.name}{copy("에서 출발")}</button>}
      {canReorder && day.places.some(place => canDragPlanVisit(day, place.visitId!)) && <p className="plan-drag-hint" aria-hidden="true"><GripVertical size={16}/>{en?'Drag the handle to reorder':'손잡이를 끌어 순서 변경'}</p>}
      {canReorder && <span id="plan-drag-instructions" className="plan-drag-sr">{en?'Drag to reorder this day. Linked places move together. Use up and down arrow keys on the handle. Escape cancels.':'손잡이를 끌어 이 DAY의 순서를 바꿀 수 있어요. 연결된 장소는 함께 이동해요. 손잡이에서 위아래 방향키로도 변경할 수 있어요. Escape 키로 취소해요.'}</span>}
      <div className={`plan-stops${dragOrder.preview?' plan-sort-active':''}`}>{plannerTimeline(day).map(entry=>{
        if(entry.type==='gap')return <article className="plan-stop plan-timeline-gap" key={entry.gap.id}>
          <div className="plan-gap-copy"><small>{planningSlotLabel(entry.gap.slot,en)}</small><strong>{planningGapLabel(entry.gap,en)}</strong><p>{plannerVisitContext(day,entry,en)}</p></div>
          {isEditing && <button type="button" className="plan-icon" aria-label={`${planningSlotLabel(entry.gap.slot,en)} · ${en?'Add a place':copy("장소 담기")}`} title={en?'Add a place':copy("장소 담기")} aria-haspopup="dialog" onClick={()=>{const target=day.places.find(p=>p.visitId===(entry.gap.afterVisitId??entry.gap.beforeVisitId)&&isCandidateAnchor(p))??day.places.find(isCandidateAnchor);setPlanningSlot(entry.gap.slot);if(target){setAnchorId(target.visitId!);}else setAddingLandmark(true);}}><MapPinPlus size={20} aria-hidden="true"/></button>}
        </article>;
        const {place}=entry,index=day.places.indexOf(place);
        const KindIcon=place.kind==='FOOD'?Utensils:place.kind==='CAFE'?Coffee:place.kind==='STAY'?BedDouble:place.kind==='SHOP'?Store:place.kind==='LEISURE'?Activity:MapPin;
        const draggable=canReorder&&canDragPlanVisit(day,place.visitId!);
        return <article key={place.visitId} id={`plan-visit-${place.visitId}`} data-plan-visit={place.visitId} className={`plan-stop ${place.anchorVisitId?'plan-stop-related':''} ${selectedVisit===place.visitId?'plan-stop-selected':''}${dragOrder.preview?.visitIds.includes(place.visitId!)?' plan-dragging':''}${dragOrder.preview?.valid&&dragOrder.preview.before===place.visitId?' plan-drop-before':''}`}>
        <div className={`plan-stop-heading${draggable?' plan-stop-heading-draggable':''}`}>
        <button className="plan-stop-main plan-select-stop" onClick={()=>{setEditing(structuredClone(place));setError('');}} aria-label={`${place.name} · ${isEditing?(en?'Edit place':'장소 수정'):(en?'Place information':'장소 정보')}`}><span className="plan-stop-number">{index+1+(!isEditing&&previousStay?1:0)}</span>{place.image?<img src={place.image} alt=""/>:<span className="plan-image-empty"><KindIcon size={22}/></span>}<span className="plan-stop-copy"><small className="ai-planner-kind" data-kind={place.kind}><KindIcon size={13} aria-hidden="true"/>{copy(placeKindLabel[place.kind])}{place.kind==='STAY'&&place.bookingFixed?copy(" · 예약 고정"):''}</small><strong>{place.name}</strong><small>{place.address||copy("주소 확인 필요")}{!hasLocation(place)&&(en?' · Location unverified':' · 위치 미확인')}</small></span></button>
        {draggable && <button type="button" className="plan-drag-handle" aria-label={`${place.name} · ${en?'Drag to reorder':'끌어서 순서 변경'}`} aria-describedby="plan-drag-instructions" title={en?'Drag to reorder · Linked places move together':'끌어서 순서 변경 · 연결된 장소는 함께 이동'} onPointerDown={event=>dragOrder.start(event,place.visitId!)} onKeyDown={event=>dragOrder.keyboard(event,place.visitId!)} onClick={event=>{event.preventDefault();event.stopPropagation();}}><GripVertical size={20} aria-hidden="true"/></button>}
        </div>
        {isEditing && isCandidateAnchor(place) && journey.businessCandidates?.some(group=>group.anchorVisitId===place.visitId) && <button className="plan-shortlist-link" onClick={()=>setReviewOpen(true)}><CheckCircle2 size={14}/>담은 후보 {journey.businessCandidates.filter(group=>group.anchorVisitId===place.visitId).reduce((n,group)=>n+group.options.length,0)}곳 · 마지막 확인</button>}
        {visitProgress(journey,place.visitId)!=='pending'&&<p className="plan-help plan-visit-state">{visitProgress(journey,place.visitId)==='done'?<CheckCircle2 size={14}/>:<SkipForward size={14}/>} {en ? visitProgress(journey,place.visitId)==='done'?'Visited':'Skipped' : visitProgress(journey,place.visitId)==='done'?'방문 완료':'건너뜀'}</p>}
        {place.planningSlot&&<p className="plan-help plan-timeline-context">{planningSlotLabel(place.planningSlot,en)}{place.kind!=='LANDMARK'&&plannerVisitContext(day,entry,en)?` · ${plannerVisitContext(day,entry,en)}`:''}</p>}
        {!isEditing && <GoogleDirectionsButton place={place} className="plan-icon" iconOnly en={en}/>}
        {(place.time||place.note) && <p className="plan-help">{place.time && `${place.time} · `}{place.note}</p>}
        {((canEditTrip && isCandidateAnchor(place)) || isEditing) && <div className="plan-stop-actions">
          {canEditTrip && isCandidateAnchor(place) && <button type="button" aria-label={t('nearby')} title={t('nearby')} aria-haspopup="dialog" onClick={() => { setPlanningSlot(undefined); setAnchorId(place.visitId!); }}><MapPinPlus size={20} aria-hidden="true"/></button>}
          {isEditing && <button type="button" aria-label={`${place.name} · ${en ? 'Place menu' : '장소 메뉴'}`} aria-haspopup="dialog" onClick={() => { setEditing(structuredClone(place)); setError(''); }}><MoreHorizontal size={20} aria-hidden="true"/></button>}
        </div>}
      </article>})}{dragOrder.preview?.valid&&dragOrder.preview.before===null&&<div className="plan-drop-end" aria-hidden="true"/>}</div>
      {dragOrder.preview&&<div className="plan-drag-preview" style={{left:dragOrder.preview.left,top:dragOrder.preview.top,width:dragOrder.preview.width}} aria-hidden="true"><GripVertical size={18}/><span>{dragOrder.preview.label}</span></div>}
      {canReorder && <span className="plan-drag-sr" role="status" aria-live="polite">{dragOrder.preview?.label||dragOrder.announcement}</span>}
      {!day.places.length && <div className="plan-empty-day"><MapPin size={24} aria-hidden="true"/><strong>{en?'Your places will appear here':'담은 장소가 여기에 보여요'}</strong><p>{en?'Restaurants, cafes, stays and sights — start with any place.':'음식점·카페·숙소·명소, 어떤 장소부터 담아도 돼요.'}</p></div>}
      <Button variant={day.places.length?'secondary':'primary'} className="plan-add-place" onClick={()=>{if(!isEditing)startEditing();setPlanningSlot(undefined);setAddingLandmark(true);}}><Plus size={17}/>{en?'Add places':'장소 담기'}</Button>
      {canEditTrip && <button type="button" className="plan-ai-place-action" onClick={()=>{if(!isEditing)startEditing();setPlanningSlot(undefined);setPlaceSearchMode('ASSISTANT');setAddingLandmark(true);}}>{planningAiAvailable ? <Sparkles size={16}/> : <MapPin size={16}/>}
        {en ? (planningAiAvailable ? 'Find places with AI' : 'Find places by criteria') : placeSearchActionLabel}
      </button>}
      {canEditTrip && isEditing && <button type="button" className="plan-add-day" disabled={journey.days.length>=30} onClick={()=>attempt(()=>addPlanDay(journey),()=>setSelectedDay(journey.days.length+1),journey.days.length+1)}><Plus size={16}/>{en?'Add a day':'DAY 추가'}</button>}
      {undo && <button className="plan-undo" onClick={()=>{ if(tripChangeIdentity(journey)!==undo.after){setError(copy("이후 변경된 내용이 있어요. 현재 일정을 유지할게요."));return;} if(onChange(undo.previous)){setSelectedDay(undo.previousDay);setSelectedVisit(undo.previous.travelProgress?.visitId);setUndo(null);setStatus(copy("마지막 변경을 취소했어요."));setError('');}else setError(copy("취소 내용을 저장하지 못했어요.")); }}><Undo2 size={16}/>{copy("마지막 변경 취소")}</button>}
      {status && !addingLandmark && <p className="plan-help" role="status">{status}</p>}{error && !addingLandmark && <p className="ui-error" role="alert">{error}</p>}
      {!isEditing && journey.isMine && journey.purpose === 'PLAN' && journey.visibility === 'PRIVATE' && !journey.trash && <details className="plan-offline-tools"><summary>{en?'Offline copy':'오프라인 보관'}<span>{offlineTrip.busy ? (en?'Saving…':'저장 중') : offlineTrip.status?.state === 'saved' ? (en?'Saved':'저장됨') : offlineTrip.status?.state === 'stale' ? (en?'Update needed':'업데이트 필요') : (en?'Save/manage':'저장·관리')}</span></summary><OfflineTripControl state={offlineTrip} onManage={()=>setMenu('trip')}/></details>}
      {!isEditing && <button className="plan-journal-link" disabled={needsReview} onClick={()=>onJournal()}>{journalLabel}</button>}
    </section>
    {anchor && <NearbyBusinessSheet journey={journey} dayId={day.dayId!} anchor={anchor} catalog={catalog} savedPlaces={savedPlaces}
      initialKind={planningSlot === 'stay' ? 'STAY' : planningSlot === 'afternoon' ? 'CAFE' : 'FOOD'}
      slotLabel={planningSlot ? planningSlotLabel(planningSlot, en) : undefined} candidateSlot={planningSlot} onClose={closeNearby}
      onAdd={(place, stay) => useNearbyPlace(false, place, stay)} onAddDirect={(place, stay) => useNearbyPlace(true, place, stay)}/>}
    {reviewOpen && <TripCandidateReview journey={journey} onChange={next=>save(next,next.planStage==='READY'&&!next.businessCandidates?.length)} onConfirmed={completed} onClose={()=>setReviewOpen(false)}/>}
    {removing && <BottomSheet title={copy("일정에서 빼기")} description={en?`Remove ${removing.name} from this itinerary? Your saved place is kept.`:`${removing.name}을 일정에서 뺄까요? 저장한 장소는 유지돼요.`} onClose={()=>setRemoving(null)}><div className="plan-form"><Button onClick={()=>remove(false)}>{copy("이 장소만 빼기")}</Button>{day.places.some(place=>place.anchorVisitId===removing.visitId) && <Button variant="secondary" onClick={()=>remove(true)}>{copy("함께 담은 업체도 빼기")}</Button>}{error && <p role="alert">{error}</p>}</div></BottomSheet>}
    {addingLandmark && <TripPlacePicker key={`${journey.id}:${day.dayId}`} journey={journey} dayId={day.dayId!} catalog={catalog} savedPlaces={savedPlaces} initialMode={placeSearchMode} initialKind={planningSlot==='lunch'||planningSlot==='dinner'?'FOOD':planningSlot==='afternoon'?'CAFE':planningSlot==='stay'?'STAY':'ALL'} initialSlot={planningSlot} onClose={()=>{setAddingLandmark(false);setPlanningSlot(undefined);setPlaceSearchMode('MANUAL');}} onAddStay={(place,choice)=>{try{return save(setPlanStay(journey,place,choice.dayId,choice.nights,choice.fixed))?null:'저장하지 못했어요. 기존 숙소는 그대로예요.';}catch(reason){return reason instanceof Error?reason.message:'숙소를 담지 못했어요.';}}} onAdd={(place,slot)=>{try{return save(appendPlanPlace(journey,day.dayId!,place,slot))?null:'저장하지 못했어요. 일정을 유지했어요.';}catch(error){return error instanceof Error?error.message:'장소를 담지 못했어요.';}}}/>}
    {tripSettings && <BottomSheet title={tripSettings.datesOnly?(en?'Set trip dates':'여행 날짜 정하기'):copy("여행 이름과 날짜")} onClose={()=>{setTripSettings(null);setError('');}}><div className="plan-form">{!tripSettings.datesOnly && <Field label={copy("여행 이름")}><input value={tripSettings.title} onChange={event=>setTripSettings({...tripSettings,title:event.target.value})}/></Field>}<Field label={copy("출발 날짜 (선택)")}><input type="date" aria-label={en?'Start date':'출발 날짜'} value={tripSettings.startDate} onInput={event=>changeTripStart(event.currentTarget.value)} onChange={event=>changeTripStart(event.currentTarget.value)}/></Field><Field label={en?'Last date (optional)':'마지막 날짜 (선택)'}><input type="date" aria-label={en?'Last date':'마지막 날짜'} min={tripSettings.startDate||undefined} value={tripSettings.endDate} onInput={event=>setTripSettings({...tripSettings,endDate:event.currentTarget.value})} onChange={event=>setTripSettings({...tripSettings,endDate:event.currentTarget.value})}/></Field><p className="plan-help">{emptyTrip?(en?'Empty days follow your chosen dates. You can add places whenever you like.':'선택한 기간만큼 DAY를 만들어요. 장소는 나중에 담아도 돼요.'):(en?'Places and bookings are kept. To shorten the trip, review days in the DAY menu first.':'담은 장소와 예약은 유지해요. 기간을 줄이려면 DAY 메뉴에서 먼저 확인해 주세요.')}</p><Button disabled={!tripSettings.title.trim()} onClick={saveTripSettings}>{tripSettings.datesOnly?(en?'Save dates':'날짜 저장'):en ? 'Save changes' : copy("변경 저장")}</Button>{error&&<p role="alert">{error}</p>}</div></BottomSheet>}
    {menu && <BottomSheet title={menu==='trip'?(en ? 'Manage trip' : copy("내 여행 관리")):`DAY ${day.day} ${en ? 'settings' : copy("관리")}`} onClose={closeMenu}><div className="plan-form">{menu==='trip'?<>{onTryWithPeople && <Button variant="secondary" onClick={() => { closeMenu(); onTryWithPeople(); }}>우리끼리 해보기 · 동선으로 약속 만들기</Button>}{onTogether && <Button variant="secondary" onClick={() => { closeMenu(); onTogether(); }}>함께하기 · 모임에 일정 담기</Button>}
      <Button variant="secondary" onClick={()=>{closeMenu();openTripSettings();}}>{en ? 'Trip name and dates' : copy("여행 이름 · 날짜")}</Button>
      {canEditTrip && settlementAccountId && <Button variant="secondary" onClick={() => { closeMenu(); setSettlementOpen(true); }}><ReceiptText size={17}/>{en ? 'Trip expenses' : '여행 비용 정산'}</Button>}
      {!isEditing && <>
        <OfflineTripManagement state={offlineTrip}/>
        {onGuide && <Button variant="secondary" onClick={()=>{closeMenu();onGuide(day.day);}}><MapPin size={16}/>{en?'Travel guide':'여행 안내'}</Button>}
        <Button variant="secondary" onClick={onCopy}><Copy size={17}/>{en ? 'Copy trip' : copy("내 여행 복사")}</Button>
        {visitedCount > 0 && <label className="plan-journal-option"><input type="checkbox" checked={includePlanned} disabled={needsReview} onChange={event=>setIncludePlanned(event.target.checked)}/><span>{copy("예정 장소도 포함")}</span></label>}
        <Button variant="secondary" disabled={needsReview} onClick={()=>{closeMenu();onJournal({includePlanned});}}>{includePlanned ? copy("예정 장소도 여행기에 담기") : journalLabel}</Button>
      </>}
      {onTrash && <Button variant="danger" onClick={() => {closeMenu();onTrash();}}><Trash2 size={16}/>{en ? 'Move to Trash' : copy("휴지통으로 이동")}</Button>}
    </>:<>
      <Button variant="secondary" disabled={journey.days.length>=30} onClick={()=>attempt(()=>addPlanDay(journey),()=>{setSelectedDay(journey.days.length+1);closeMenu();},journey.days.length+1)}>{en ? 'Add a day' : copy("DAY 추가")}</Button>
      {day.places.some(place=>place.kind==='STAY')&&<p className="plan-help">{copy("이 DAY를 복사하면 숙박 다음 날도 함께 추가해요. 새 숙박일의 예약 여부는 다시 확인해 주세요.")}</p>}
      <Button variant="secondary" disabled={journey.days.length>=30} onClick={()=>attempt(()=>copyPlanDay(journey,day.dayId!),()=>{setSelectedDay(journey.days.length+1);closeMenu();},journey.days.length+1)}>{en ? 'Copy this day' : copy("이 DAY 복사")}</Button>
      <p className="plan-help">{copy("DAY를 삭제하면 이 날짜의 장소도 빠져요. 현재 화면에서 마지막 변경 취소로 되돌릴 수 있어요.")}</p>
      <Button variant="danger" disabled={journey.days.length<=1} onClick={()=>attempt(()=>removePlanDay(journey,day.dayId!),()=>{setSelectedDay(Math.max(1,day.day-1));closeMenu();},Math.max(1,day.day-1))}>{en ? 'Remove this day' : copy("이 DAY 삭제")}</Button>
    </>}{error && <p className="ui-error" role="alert">{error}</p>}</div></BottomSheet>}
    {settlementOpen && canEditTrip && settlementAccountId && <BottomSheet title={en ? 'Trip expenses' : '여행 비용 정산'} onClose={() => setSettlementOpen(false)}>
      <Suspense fallback={<p role="status">{en ? 'Loading…' : '정산 내역을 불러오는 중…'}</p>}>
        <CustomerSettlement scope={{ kind: 'PERSONAL_TRIP', accountId: settlementAccountId, id: journey.id }} title={journey.title} canEdit/>
      </Suspense>
    </BottomSheet>}
    {stayEditing&&<BottomSheet title={`${stayEditing.name} · ${en?'Add stay dates':'숙박일 추가'}`} onClose={()=>setStayEditing(null)}><div className="plan-form"><p className="plan-help">{copy("기존 숙박일은 유지하고, 선택한 날에도 이 숙소를 담아요.")}</p><StayForm journey={journey} dayId={day.dayId!} onSubmit={choice=>{try{if(!save(setPlanStay(journey,stayEditing,choice.dayId,choice.nights,choice.fixed)))return en?'Could not save.':'저장하지 못했어요.';setStayEditing(null);return null;}catch(error){return error instanceof Error?error.message:copy("숙박일을 확인해 주세요.");}}}/></div></BottomSheet>}
    {editing && <BottomSheet title={editing.name} onClose={()=>setEditing(null)}><div className="plan-form">
      {!isEditing && <>
        {editing.image && <><img className="plan-place-detail-image" src={editing.image} alt={editing.name} onError={event=>{event.currentTarget.hidden=true;}}/><PhotoCredit image={editing.image}/></>}
        {editing.description && <p className="plan-place-description">{editing.description}</p>}
        {(editing.time||editing.note)&&<p className="plan-help">{editing.time&&`${editing.time} · `}{editing.note}</p>}
      <div className="plan-progress-options" role="group" aria-label={en ? 'Visit status' : '방문 상태'}>
        <Button size="compact" variant="secondary" aria-pressed={visitProgress(journey,editing.visitId)==='pending'} onClick={()=>changeProgress(editing,'pending')}><Undo2 size={14}/>{en?'Not visited':'미방문'}</Button>
        <Button size="compact" variant="secondary" aria-pressed={visitProgress(journey,editing.visitId)==='done'} onClick={()=>changeProgress(editing,'done')}><CheckCircle2 size={14}/>{en?'Visited':'완료'}</Button>
        <Button size="compact" variant="secondary" aria-pressed={visitProgress(journey,editing.visitId)==='skipped'} onClick={()=>changeProgress(editing,'skipped')}><SkipForward size={14}/>{en?'Skip':'건너뛰기'}</Button>
      </div>
      </>}
      <p className="plan-help">{editing.address||copy("주소 확인 필요")}{!hasLocation(editing)&&(en?' · Location unverified':' · 위치 미확인')}</p>
      <GoogleDirectionsButton place={editing} className="plan-directions-link" en={en}/>
      {!isEditing && <>
        {hasLocation(editing)&&<Button variant="secondary" onClick={()=>{if(openMapVisit(editing))setEditing(null);}}><MapIcon size={16}/>{en?'View on route map':'동선 지도에서 보기'}</Button>}
        <Button variant="secondary" onClick={startEditing}>{en?'Edit this place':'이 장소 수정'}</Button>
      </>}
      {isEditing && <>
      {(editing.kind==='FOOD'||editing.kind==='CAFE')&&<Button size="compact" variant="secondary" className="plan-local-action" onClick={()=>startReplacement(editing)}><RefreshCw size={14}/>{en ? 'Replace just this place' : '이 장소만 다른 곳으로 교체'}</Button>}
      {!editing.anchorVisitId && editing.kind!=='STAY' && <div className="plan-place-order">
        <Button variant="secondary" size="compact" disabled={day.places[0]?.visitId===editing.visitId} aria-label={`${editing.name} · ${en?'Move up':'위로 이동'}`} onClick={()=>attempt(()=>reorderPlanVisit(journey,day.dayId!,editing.visitId!,-1))}><ArrowUp size={16}/>{en?'Move up':'위로'}</Button>
        <Button variant="secondary" size="compact" disabled={day.places.slice(day.places.findIndex(place=>place.visitId===editing.visitId)+1).every(next=>next.anchorVisitId===editing.visitId||next.kind==='STAY')} aria-label={`${editing.name} · ${en?'Move down':'아래로 이동'}`} onClick={()=>attempt(()=>reorderPlanVisit(journey,day.dayId!,editing.visitId!,1))}><ArrowDown size={16}/>{en?'Move down':'아래로'}</Button>
      </div>}
      <Field label={copy("메모 (선택)")}><textarea value={editing.note} onChange={event=>setEditing({...editing,note:event.target.value})} placeholder={copy("나중에 기억할 내용만 적어두세요.")} rows={3}/></Field>
      <Field label={copy("방문 시각 (선택)")}><input type="time" value={editing.time??''} onChange={event=>setEditing({...editing,time:event.target.value})}/></Field>
      {editing.kind!=='STAY'&&<Field label={en ? 'Planned time here · minutes (optional)' : '예상 체류시간 · 분 (선택)'}><input type="number" min={1} max={1440} step={1} value={parseDurationMinutes(editing.duration)??''} onChange={event=>setEditing({...editing,duration:event.target.value?`${Number(event.target.value)}분`:''})}/></Field>}
      {editing.kind==='STAY' && <label className="plan-check"><input type="checkbox" checked={editing.bookingFixed??false} onChange={event=>setEditing({...editing,bookingFixed:event.target.checked})}/>{copy("예약한 숙소로 고정")}</label>}
      <Button onClick={()=>attempt(()=>{if(/^[-+\d.eE]+분$/.test(editing.duration)){const minutes=Number(editing.duration.slice(0,-1));if(!Number.isInteger(minutes)||minutes<1||minutes>1440)throw new Error(en?'Enter a duration from 1 to 1440 minutes.':'체류시간은 1~1440분으로 입력해 주세요.');}return {...journey,days:journey.days.map(item=>({...item,places:item.places.map(place=>place.visitId===editing.visitId?editing:place)}))};},()=>setEditing(null))}>{en ? 'Save changes' : copy("변경 저장")}</Button>
      {editing.anchorVisitId&&<Button variant="secondary" onClick={()=>attempt(()=>({...journey,days:journey.days.map(item=>({...item,places:item.places.map(place=>place.visitId===editing.visitId?{...place,anchorVisitId:undefined}:place)}))}),()=>setEditing(null))}>{copy("연결을 풀고 독립 방문으로")}</Button>}
      {editing.kind==='STAY'&&<Button variant="secondary" onClick={()=>{setStayEditing(editing);setEditing(null);}}>{copy("다른 숙박일에도 담기")}</Button>}
      {editing.kind!=='STAY' && <Button variant="secondary" onClick={()=>openTransfer(editing)}>{copy("다른 DAY로 이동 · 복사")}</Button>}
      <Button variant="danger" onClick={()=>{setRemoving(editing);setEditing(null);}}>{copy("일정에서 빼기")}</Button>
      </>}
      <Button variant="secondary" disabled={savedPlaces.some(place=>place.id===editing.id)} onClick={()=>{if(!onSaveBusiness(editing))setError(copy("장소를 저장하지 못했어요. 다시 시도해 주세요."));}}>{savedPlaces.some(place=>place.id===editing.id)?copy("저장한 장소"):copy("장소 저장")}</Button>
      {error && <p className="ui-error" role="alert">{error}</p>}
    </div></BottomSheet>}
    {replacementTarget && replacementDay && replacementAnchor && <NearbyBusinessSheet key={`replace:${replacementTarget.visitId}`} journey={journey} dayId={replacementDay.dayId!} anchor={replacementAnchor} catalog={catalog} savedPlaces={savedPlaces} replacing={replacementTarget} closerTo={replacing?.closerTo} initialKind={replacementTarget.kind} slotLabel={replacementTarget.planningSlot?planningSlotLabel(replacementTarget.planningSlot,en):undefined} onClose={()=>setReplacing(null)} onAdd={place=>{
      try { if(!save(replacePlanBusiness(journey,replacementDay.dayId!,replacementTarget.visitId!,place))) return en?'Could not replace this place. Your itinerary is kept.':'교체하지 못했어요. 원래 일정은 그대로예요.'; setReplacing(null); setSelectedVisit(replacementTarget.visitId); setStatus(en?'Replaced one place. The day, order and planned time are kept.':'한 곳만 교체했어요. DAY·순서·방문 시각은 유지했어요.'); return null; }
      catch(error){return error instanceof Error?error.message:'교체하지 못했어요.';}
    }}/>}
    {warning && warningVisit && <BottomSheet title={en?'Review this connection':'이 구간 확인·수정'} description={warningFrom?`${warningFrom.name} → ${warningVisit.name}`:warningVisit.name} onClose={()=>setWarning(null)}><div className="plan-form">
      <p className="plan-help">{warning.code==='ESTIMATED_TIME_CONFLICT' ? en?`Estimated time is short by ${warning.shortfallMinutes} minutes. Actual travel conditions need checking.`:`추정 계산상 ${warning.shortfallMinutes}분 부족해요. 실제 이동 시간은 확인이 필요해요.` : warning.code==='LOCATION_UNVERIFIED' ? en?'The location is unverified. Check the saved address in Google Maps.':'위치가 미확인이에요. 등록된 주소를 구글 지도에서 확인해 주세요.' : warning.code==='TRAVEL_TIME_UNVERIFIED' ? en?'Walking time has not been verified. Adjustments do not verify the route.':'도보 경로·시간이 미확인이에요. 일정을 수정해도 실제 경로 확인은 별도로 필요해요.' : en?'Add visit times and planned durations to compare this connection.':'방문 시각과 체류시간을 넣으면 이 구간의 추정 시간을 비교할 수 있어요.'}</p>
      {warning.actions.includes('view-place')&&<Button size="compact" variant="secondary" className="plan-local-action" onClick={()=>{setEditing(structuredClone(warningVisit));setWarning(null);}}><MapPin size={14}/>{en?'View place information':'장소 정보 확인'}</Button>}
      {warning.actions.includes('edit-time')&&<>
        {warningFrom&&warningFrom.kind!=='STAY'&&<Button size="compact" variant="secondary" className="plan-local-action" onClick={()=>{if(!isEditing)startEditing();setSelectedDay(journey.days.find(item=>item.places.some(place=>place.visitId===warningFrom.visitId))!.day);setEditing(structuredClone(warningFrom));setWarning(null);}}><Clock3 size={14}/>{warningFrom.name} · {en?'Edit time here':'체류시간 수정'}</Button>}
        <Button size="compact" variant="secondary" className="plan-local-action" onClick={()=>{if(!isEditing)startEditing();setEditing(structuredClone(warningVisit));setWarning(null);}}><Clock3 size={14}/>{warningVisit.name} · {en?'Edit visit time':'방문 시각 수정'}</Button>
      </>}
      {warning.actions.includes('move-day')&&journey.days.length>1&&<Button size="compact" variant="secondary" className="plan-local-action" onClick={()=>openTransfer(warningVisit)}><ArrowRight size={14}/>{en?'Move this stop to another DAY':'이 장소를 다른 DAY로 이동'}</Button>}
      {warning.actions.includes('replace-business')&&<Button size="compact" variant="secondary" className="plan-local-action" onClick={()=>startReplacement(warningVisit,warningFrom)}><RefreshCw size={14}/>{en?'See closer candidates · straight-line distance':'가까운 후보 보기 · 직선거리 기준'}</Button>}
      <GoogleDirectionsButton place={warningVisit} className="plan-directions-link" label={en ? 'Directions from current location' : '현재 위치에서 길찾기'} en={en}/>
    </div></BottomSheet>}
    {transferring && <BottomSheet title={`${transferring.name} 이동·복사`} onClose={()=>setTransferring(null)}><div className="plan-form">
      <Field label={copy("대상 DAY")}><select value={targetDay} onChange={event=>setTargetDay(event.target.value)}>{journey.days.map(day=><option key={day.dayId} value={day.dayId}>DAY {day.day}</option>)}</select></Field>
      <label className="plan-check"><input type="checkbox" checked={copyVisit} onChange={event=>setCopy(event.target.checked)}/>{copy("원본을 남기고 복사")}</label>
      {day.places.some(place=>place.anchorVisitId===transferring.visitId) && <label className="plan-check"><input type="checkbox" checked={linked} onChange={event=>setLinked(event.target.checked)}/>{copy("함께 담은 업체도 이동·복사")}</label>}
      <p className="plan-help">{copy("장소에 연결한 기록도 함께 처리해요. 업체만 따로 옮기면 독립된 방문으로 남아요.")}</p>
      <Button disabled={!copyVisit&&targetDay===day.dayId} onClick={()=>attempt(()=>transferVisit(journey,day.dayId!,transferring.visitId!,targetDay,copyVisit,linked),()=>{setSelectedDay(journey.days.find(item=>item.dayId===targetDay)?.day??day.day);setTransferring(null);},targetDay)}>{copyVisit?copy("이 DAY에 복사"):copy("이 DAY로 이동")}</Button>
      {error && <p className="ui-error" role="alert">{error}</p>}
    </div></BottomSheet>}
  </div>;
}
