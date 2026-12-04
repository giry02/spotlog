import { useState, type FormEvent, type ReactNode } from 'react';
import { Check, MapPin, MessageCircle, Sparkles } from 'lucide-react';
import { placeCatalog, placeKindLabel, type Place } from '../src/data';
import { placeAssistantPromptLimit, preparePlaceAssistant } from '../src/placeAssistantModel';
import { buildCreationGroupDraft, buildCreationPlans, interpretCreationPrompt, validateCreationBrief } from '../src/together/creationPlanner';
import { isInReportLocality, reportLocality, reportNightCountIssue, reportRequestedPlaceCount, reportUnverifiedConditions } from './reportAiConditions';
import './report-ai-demos.css';

export type ReportAiScene = 'ai-place' | 'ai-group' | 'ai-trip' | 'appointment-chat';

const placeById = new Map(placeCatalog.map(place => [place.id, place]));
const placeExample = '부산 해운대에서 식사할 식당 3곳을 찾아주세요.';
const groupExample = '부산에서 바다 사진을 찍고 산책하는 모임을 만들고 싶어요. 처음 참여하는 분도 환영해요.';
const tripExample = '부산 해운대구에서 가족 4명이 1박 2일 여행을 해요. 산책하고 점심 먹은 뒤 카페에 가고 싶어요.';

function ExamplePrompt({ example, label, maxLength = 250, children }: { example: string; label: string; maxLength?: number; children: (prompt: string) => ReactNode }) {
  const [input, setInput] = useState(example);
  const [applied, setApplied] = useState({ prompt: example, revision: 0 });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (input.trim()) setApplied(previous => ({ prompt: input.trim(), revision: previous.revision + 1 }));
  }
  return <>
    <form className="business-rehearsal__card report-demo__prompt" onSubmit={submit}>
      <label>요청 문장
        <textarea rows={2} maxLength={maxLength} aria-label="요청 문장" required value={input} onChange={event => setInput(event.currentTarget.value)}/>
      </label>
      <button type="submit" className="business-rehearsal__button" disabled={!input.trim()}><Sparkles size={16} aria-hidden="true"/>{label}</button>
    </form>
    <div key={applied.revision}>{children(applied.prompt)}</div>
  </>;
}

function PlaceDetails({ place }: { place: Place }) {
  return <details className="report-demo__place">
    <summary>
      {place.image ? <img src={place.image} alt="" loading="lazy"/> : <span className="report-demo__place-icon"><MapPin size={18} aria-hidden="true"/></span>}
      <span><strong>{place.name}</strong><small>{placeKindLabel[place.kind]} · {place.area}</small></span>
    </summary>
    <p>{place.description}</p>
    <p className="business-rehearsal__meta">{place.address}</p>
  </details>;
}

function ReportChecks({ conditions }: { conditions: readonly string[] }) {
  if (!conditions.length) return null;
  return <div className="report-demo__checks">
    <strong>방문 전 확인할 조건</strong>
    <p>{conditions.join(' · ')}</p>
    <p>등록 자료에서 확인되지 않았어요. 업체나 현장에서 직접 확인해 주세요.</p>
  </div>;
}

function PlaceResults({ prompt }: { prompt: string }) {
  const result = preparePlaceAssistant({ prompt }, placeCatalog);
  const locality = reportLocality(prompt, result.region);
  const { count, issue: countIssue } = reportRequestedPlaceCount(prompt);
  const issue = result.issue || locality.issue || countIssue;
  const places = issue ? [] : result.localPlaceIds.flatMap(id => {
    const place = placeById.get(id);
    return place && isInReportLocality(place, locality.labels) ? [place] : [];
  }).slice(0, count);
  const unverified = reportUnverifiedConditions(prompt, result.unverified);
  const area = [result.region, ...locality.labels].filter(Boolean).join(' ');
  return <section className="business-rehearsal__card report-demo__results" aria-label="장소 추천 결과">
    <h2>장소 추천 결과 {places.length}곳</h2>
    {area && !issue && <p className="business-rehearsal__meta">검색 지역 · {area}</p>}
    {!issue && <ReportChecks conditions={unverified}/>}
    {issue || !places.length ? <p role="status">{issue || '이 지역에서 조건에 맞는 등록 장소가 없어요. 지역이나 장소 종류를 바꿔 보세요.'}</p>
      : <ul className="report-demo__list">{places.map(place => <li key={place.id}><PlaceDetails place={place}/></li>)}</ul>}
  </section>;
}

function GroupResult({ prompt }: { prompt: string }) {
  const parsed = interpretCreationPrompt(prompt, { purpose: 'GROUP' });
  const region = parsed.region.split(' ')[0];
  const locality = reportLocality(prompt, region);
  const brief = locality.labels.length ? { ...parsed, region: [region, ...locality.labels].join(' ') } : parsed;
  const issues = [locality.issue, ...validateCreationBrief(brief)].filter(Boolean);
  const draft = buildCreationGroupDraft(brief);
  const [name, setName] = useState(draft.name);
  const [introduction, setIntroduction] = useState(draft.introduction);
  const [confirmed, setConfirmed] = useState(false);
  return <section className="business-rehearsal__card report-demo__results" aria-label="모임 초안 결과">
    <h2>모임 초안</h2>
    {issues.length ? <p role="status">{issues.join(' ')}</p> : <>
      <div className="report-demo__draft">
        <label>모임 이름<input aria-label="모임 이름" value={name} maxLength={60} onChange={event => { setName(event.currentTarget.value); setConfirmed(false); }}/></label>
        <label>모임 소개<textarea aria-label="모임 소개" rows={3} maxLength={400} value={introduction} onChange={event => { setIntroduction(event.currentTarget.value); setConfirmed(false); }}/></label>
      </div>
      <dl className="report-demo__facts">
        <dt>활동 지역</dt><dd>{draft.region}</dd>
        <dt>첫 활동</dt><dd>{draft.firstActivityIdea}</dd>
        {draft.welcome && <><dt>참여 안내</dt><dd>{draft.welcome}</dd></>}
      </dl>
      <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" disabled={!name.trim() || !introduction.trim() || confirmed} onClick={() => setConfirmed(true)}><Check size={16} aria-hidden="true"/>초안 확인</button>
      {confirmed && <p className="report-demo__status" role="status">모임 초안 ‘{name}’을 확인했어요.</p>}
    </>}
  </section>;
}

function TripResult({ prompt }: { prompt: string }) {
  const brief = interpretCreationPrompt(prompt, { purpose: 'TRIP' });
  const region = brief.region.split(' ')[0];
  const locality = reportLocality(prompt, region);
  const area = [region, ...locality.labels].filter(Boolean).join(' ');
  const issues = [reportNightCountIssue(prompt), locality.issue, ...validateCreationBrief(brief)].filter(Boolean);
  const catalog = locality.labels.length ? placeCatalog.filter(place => isInReportLocality(place, locality.labels)) : placeCatalog;
  const plan = issues.length ? undefined : buildCreationPlans(brief, catalog)[0];
  const checks = reportUnverifiedConditions(prompt);
  const inputNotes = brief.notes.split('\n').filter(Boolean);
  const notes = plan?.unknowns ?? [];
  const [dayNumber, setDayNumber] = useState(1);
  const [checked, setChecked] = useState(false);
  const day = plan?.days.find(item => item.day === dayNumber);
  return <section className="business-rehearsal__card report-demo__results" aria-label="여행 초안 결과">
    <h2>여행 초안</h2>
    {issues.length || !plan ? <p role="status">{issues.join(' ') || (area ? area + '에서 일정에 넣을 등록 장소를 찾지 못했어요. 지역이나 활동을 바꿔 보세요.' : '일정에 넣을 장소가 없어요. 지역과 하고 싶은 활동을 바꿔 보세요.')}</p> : <>
      <h3>{plan.title}</h3>
      <p className="business-rehearsal__meta">{area || brief.region} · {plan.days.length}일{brief.people ? ' · ' + brief.people + '명' : ''}</p>
      {(brief.date || brief.budgetPerPerson !== undefined) && <dl className="report-demo__facts">
        {brief.date && <><dt>요청한 날짜</dt><dd>{brief.date}{brief.endDate ? ' ~ ' + brief.endDate : ' 출발'}</dd></>}
        {brief.budgetPerPerson !== undefined && <><dt>요청한 1인 예산</dt><dd>{brief.budgetPerPerson.toLocaleString('ko-KR')}원</dd></>}
      </dl>}
      <ReportChecks conditions={checks}/>
      {inputNotes.length > 0 && <div className="report-demo__checks">
        <strong>입력에서 확인할 내용</strong>
        <ul>{inputNotes.map(note => <li key={note}>{note}</li>)}</ul>
      </div>}
      <div className="report-demo__days" role="group" aria-label="여행 날짜">
        {plan.days.map(item => <button type="button" key={item.day} aria-pressed={item.day === dayNumber} onClick={() => setDayNumber(item.day)}>DAY {item.day}</button>)}
      </div>
      <ol className="report-demo__list">
        {day?.placeIds.map(id => { const place = placeById.get(id); return place && <li key={id}><PlaceDetails place={place}/></li>; })}
      </ol>
      {!day?.placeIds.length && <p>이날 들를 곳을 추가로 정해 주세요.</p>}
      {notes.length > 0 && <details className="report-demo__checks">
        <summary>일정에서 확인할 내용 {notes.length}건</summary>
        <ul>{notes.map(note => <li key={note}>{note}</li>)}</ul>
      </details>}
      <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" disabled={checked} onClick={() => setChecked(true)}><Check size={16} aria-hidden="true"/>일정 확인</button>
      {checked && <p className="report-demo__status" role="status">{plan.days.length}일 여행 초안을 확인했어요.</p>}
    </>}
  </section>;
}

const messages = [
  { id: 'first', person: '지우', time: '09:12', text: '토요일 기차에서 내려서 부산역 1번 출구에서 오전 10시에 만날까요?' },
  { id: 'change', person: '민서', time: '09:20', text: '기차 도착 시간이 바뀌어서 부산역 2번 출구, 오전 10시 30분에 만나는 걸로 확정해요.' },
  { id: 'agree', person: '지우', time: '09:23', text: '좋아요. 부산역 2번 출구 오전 10시 30분으로 확인했어요.' },
  { id: 'meal', person: '서준', time: '09:28', text: '점심 장소는 아직 못 정했어요. 해운대에서 가족석을 예약할 수 있는지 제가 확인할게요.' },
  { id: 'task', person: '지우', time: '09:34', text: '보조배터리는 제가 챙길게요. 접이식 우산도 하나 가져갈게요.' },
] as const;

const summaryRows = [
  { label: '확정', text: '부산역 2번 출구에서 오전 10시 30분에 만납니다.', sources: ['change', 'agree'] },
  { label: '변경', text: '1번 출구 오전 10시에서 2번 출구 오전 10시 30분으로 바뀌었습니다.', sources: ['first', 'change'] },
  { label: '확인할 일', text: '서준이 해운대 식당의 가족석 예약 가능 여부를 확인합니다.', sources: ['meal'], task: '서준 · 해운대 식당 가족석 확인' },
  { label: '준비물', text: '지우가 보조배터리와 접이식 우산을 챙깁니다.', sources: ['task'], task: '지우 · 보조배터리와 우산 준비' },
] as const;

function AppointmentChat() {
  const [query, setQuery] = useState('');
  const [speaker, setSpeaker] = useState('');
  const [summaryVisible, setSummaryVisible] = useState(true);
  const [tasks, setTasks] = useState(false);
  const keyword = query.normalize('NFKC').trim();
  const results = messages.filter(item => (!speaker || speaker === item.person) && (!keyword || (item.person + ' ' + item.text).includes(keyword)));
  const people = [...new Set(messages.map(message => message.person))];
  return <>
    <section className="business-rehearsal__card report-demo__results" aria-label="부산 가족여행 대화">
      <h2><MessageCircle size={18} aria-hidden="true"/>부산 가족여행</h2>
      <div className="report-demo__draft">
        <label>대화 검색<input type="search" aria-label="대화 검색" placeholder="예: 부산역, 우산" value={query} onChange={event => setQuery(event.currentTarget.value)}/></label>
        <label>보낸 사람<select aria-label="보낸 사람" value={speaker} onChange={event => setSpeaker(event.currentTarget.value)}>
          <option value="">전체</option>{people.map(name => <option key={name}>{name}</option>)}
        </select></label>
      </div>
      <ul className="report-demo__list report-demo__messages" aria-label="예시 대화">
        {results.map(item => <li key={item.id}><strong>{item.person}</strong> <time>{item.time}</time><p>{item.text}</p></li>)}
      </ul>
      {!results.length && <p role="status">검색 결과가 없어요.</p>}
    </section>
    <section className="business-rehearsal__card report-demo__results" aria-label="AI 대화 요약 예시">
      <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" aria-expanded={summaryVisible} onClick={() => setSummaryVisible(!summaryVisible)}><Sparkles size={16} aria-hidden="true"/>AI 요약 예시 {summaryVisible ? '접기' : '보기'}</button>
      {summaryVisible && <>
        <ul className="report-demo__list report-demo__summary">
          {summaryRows.map(row => <li key={row.label}>
            <strong>{row.label}</strong><p>{row.text}</p>
            <details><summary>근거 원문 보기</summary>
              {messages.filter(item => row.sources.some(id => id === item.id)).map(item => <blockquote key={item.id}>{item.person} · {item.text}</blockquote>)}
            </details>
          </li>)}
        </ul>
        <button className="business-rehearsal__button" type="button" disabled={tasks} onClick={() => setTasks(true)}>준비 목록에 담기</button>
        {tasks && <fieldset className="report-demo__tasks"><legend>준비 목록</legend>
          {summaryRows.map(row => 'task' in row && <label key={row.label}><input type="checkbox"/>{row.task}</label>)}
        </fieldset>}
      </>}
    </section>
  </>;
}

export default function ReportAiDemos({ scene }: { scene: ReportAiScene }) {
  return <div className="business-rehearsal report-demo">
    <p className="business-rehearsal__status">{scene === 'appointment-chat' ? '시연 데이터 · 가상 대화와 미리 준비한 요약을 확인할 수 있어요.' : '시연 데이터 · 입력 조건과 등록 장소로 결과를 만들어요.'}</p>
    {scene === 'ai-place' && <ExamplePrompt example={placeExample} label="조건으로 장소 다시 찾기" maxLength={placeAssistantPromptLimit}>{prompt => <PlaceResults prompt={prompt}/>}</ExamplePrompt>}
    {scene === 'ai-group' && <ExamplePrompt example={groupExample} label="모임 초안 다시 만들기">{prompt => <GroupResult prompt={prompt}/>}</ExamplePrompt>}
    {scene === 'ai-trip' && <ExamplePrompt example={tripExample} label="여행 초안 다시 만들기">{prompt => <TripResult prompt={prompt}/>}</ExamplePrompt>}
    {scene === 'appointment-chat' && <AppointmentChat/>}
  </div>;
}
