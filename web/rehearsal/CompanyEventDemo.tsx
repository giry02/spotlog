import { useEffect, useRef, useState, type FormEvent } from 'react';
import ReceiptAttachmentField from '../src/ReceiptAttachmentField';
import { readReceiptAttachment } from '../src/receiptImage';
import type { SettlementReceipt } from '../src/settlementModel';
import { businessVenueExamples, businessVenueIssues, estimateBusinessVenue } from './businessVenueExamples';
import { CompanyEventDigest, CompanyVenueChooser, type CompanyVenueChoice } from './CompanyEventPlanning';
import './company-event-demo.css';

interface VenueQuote {
  name: string;
  total: number;
  date: string;
  time: string;
  guests: number;
}

interface Conditions {
  title: string;
  date: string;
  attendees: number;
  unitBudget: number;
  vegetarian: number;
  start: string;
  end: string;
  indoor: boolean;
}

interface Expense {
  id: string;
  title: string;
  amount: number;
  receipt?: SettlementReceipt;
}

interface Plan {
  conditions: Conditions;
  venue?: VenueQuote;
  place?: CompanyVenueChoice;
  confirmed: boolean;
}

const exampleExpenses: readonly Expense[] = [
  { id: 'sample-transport', title: '이동 교통비', amount: 64_000 },
  { id: 'sample-dinner', title: '단체 식사비', amount: 320_000 },
];
const exampleReceiptExpense: Expense = { id: 'sample-receipt', title: '주차 및 간식비', amount: 60_000 };
const sampleDeposit = 400_000;

const numberFormat = new Intl.NumberFormat('ko-KR');
const won = (amount: number) => `${numberFormat.format(amount)}원`;
const dateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
});

function exampleConditions(): Conditions {
  return {
    title: '부산 고객 방문', date: dateFormat.format(new Date(Date.now() + 7 * 86_400_000)),
    attendees: 8, unitBudget: 70_000, vegetarian: 1, start: '15:00', end: '20:00', indoor: false,
  };
}

function exampleConfirmedPlan(conditions: Conditions): Plan {
  const venue = businessVenueExamples[0];
  return {
    conditions,
    venue: {
      name: venue.name, total: estimateBusinessVenue(venue, conditions.attendees),
      date: conditions.date, time: '18:00', guests: conditions.attendees,
    },
    confirmed: true,
  };
}

function sampleExpenseRows(meal?: { name: string; amount: number }): Expense[] {
  if (!meal) return [...exampleExpenses];
  return [exampleExpenses[0], {
    ...exampleExpenses[1], title: `${meal.name} 식사비`, amount: meal.amount,
  }];
}

function mealExpenseForPlan(plan?: Plan) {
  if (!plan) return undefined;
  if (plan.venue) return { name: plan.venue.name, amount: plan.venue.total };
  const place = businessVenueExamples.find(item => item.id === plan.place?.venueId);
  return place && { name: place.name, amount: estimateBusinessVenue(place, plan.conditions.attendees) };
}

function toMinutes(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function clock(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function readConditions(form: HTMLFormElement): Conditions {
  const values = new FormData(form);
  return {
    title: String(values.get('title')).trim(), date: String(values.get('date')),
    attendees: Number(values.get('attendees')), unitBudget: Number(values.get('unitBudget')),
    vegetarian: Number(values.get('vegetarian')), start: String(values.get('start')),
    end: String(values.get('end')), indoor: values.has('indoor'),
  };
}

function suggestedMealMinutes(conditions: Conditions) {
  const start = toMinutes(conditions.start);
  return start + Math.round((toMinutes(conditions.end) - start) * 0.62 / 5) * 5;
}

function venueSearch(conditions: Conditions) {
  const validTime = toMinutes(conditions.end) - toMinutes(conditions.start) >= 30;
  return { guests: conditions.attendees, budget: conditions.unitBudget, vegetarian: conditions.vegetarian > 0,
    time: validTime ? clock(suggestedMealMinutes(conditions)) : '', indoor: conditions.indoor };
}

function hasMealTime(conditions: Conditions, minutes: number) {
  return minutes - toMinutes(conditions.start) >= 2 && minutes < toMinutes(conditions.end);
}

function quoteIssues(quote: VenueQuote, conditions: Conditions) {
  const issues: string[] = [];
  if (quote.date !== conditions.date) issues.push('행사 날짜가 달라요.');
  if (quote.guests !== conditions.attendees) issues.push('참석 인원이 달라요.');
  if (!hasMealTime(conditions, toMinutes(quote.time))) issues.push('집합과 종료 사이에 견적의 식사 시각이 들어가야 해요.');
  return issues;
}

function sameVenue(first: VenueQuote, second?: VenueQuote) {
  return second && first.name === second.name && first.total === second.total && first.date === second.date
    && first.time === second.time && first.guests === second.guests;
}

function itinerary({ conditions, venue, place }: Plan) {
  const start = toMinutes(conditions.start);
  const duration = toMinutes(conditions.end) - start;
  const visit = conditions.indoor ? '실내 미팅 및 주변 실내 방문' : '미팅 후 동백섬 해안 산책';
  const meal = venue ? toMinutes(venue.time) : suggestedMealMinutes(conditions);
  const dinnerTime = clock(meal);
  const stops = [
    { time: conditions.start, title: '해운대역 집합', detail: '출구와 집합 시간을 참석자에게 안내합니다.' },
    { time: clock(Math.min(start + Math.round(duration * 0.15), meal - 1)), title: visit, detail: conditions.indoor ? '단체 이용 가능 시간을 확인합니다.' : '우천 시 해운대 실내 미팅으로 변경합니다.' },
    { time: dinnerTime, title: venue?.name ?? place?.name ?? '해운대 단체 식사', detail: conditions.vegetarian ? `채식 식사 ${conditions.vegetarian}인 준비를 업체에 확인합니다.` : '단체 좌석과 주문 마감 시간을 확인합니다.' },
    { time: conditions.end, title: '행사 종료', detail: '귀가 동선을 안내합니다.' },
  ];
  return { stops, dinnerTime };
}

function balanceLabel(balance: number) {
  return balance < 0 ? '예산 초과' : '잔여 예산';
}

function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function downloadSettlement(conditions: Conditions, expenses: readonly Expense[], total: number, budget: number) {
  const rows = expenses.map(({ title, amount, receipt }) =>
    `<tr><td>${escapeHtml(title)}</td><td>${won(amount)}</td><td>${receipt ? `<img src="${escapeHtml(receipt.url)}" alt="${escapeHtml(receipt.name)}">` : '—'}</td></tr>`).join('');
  const report = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>기업 행사 정산표</title><style>body{margin:24px auto;padding:0 16px;max-width:720px;font:16px/1.5 system-ui,sans-serif}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:8px;border-bottom:1px solid #bbb;overflow-wrap:anywhere}img{display:block;max-width:min(180px,100%);height:auto}tr{break-inside:avoid}</style></head><body><h1>${escapeHtml(conditions.title)} 정산표</h1><p>${escapeHtml(conditions.date)} · ${conditions.attendees}명 · 스팟인모임 시연</p><p>총예산 ${won(budget)} · 지출 합계 ${won(total)} · ${balanceLabel(budget - total)} ${won(Math.abs(budget - total))}</p><table><thead><tr><th scope="col">지출 항목</th><th scope="col">금액</th><th scope="col">영수증</th></tr></thead><tbody>${rows}</tbody></table></body></html>`;
  const href = URL.createObjectURL(new Blob([report], { type: 'text/html;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = href;
  link.download = 'spotinmoim-event-settlement.html';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 30_000);
}

interface CompanyEventDemoProps {
  venue?: VenueQuote;
  onRequestQuote?: (conditions: { guests: number; budget: number; vegetarian: boolean; date: string; time: string }) => void;
}

export default function CompanyEventDemo({ venue, onRequestQuote }: CompanyEventDemoProps) {
  const [reportView] = useState(() => new URLSearchParams(window.location.search));
  const reportDemo = reportView.get('demo') === 'report';
  const settlementDemo = reportDemo && reportView.get('view') === 'settlement';
  const [conditions, setConditions] = useState(exampleConditions);
  const [search, setSearch] = useState(() => venueSearch(conditions));
  const [placeChoice, setPlaceChoice] = useState<CompanyVenueChoice>();
  const [plan, setPlan] = useState<Plan | undefined>(() => reportDemo ? exampleConfirmedPlan(conditions) : undefined);
  const [editing, setEditing] = useState(!reportDemo);
  const [guest, setGuest] = useState(false);
  const [expenses, setExpenses] = useState<Expense[]>(() => {
    if (!reportDemo) return [];
    const rows = sampleExpenseRows(mealExpenseForPlan(plan));
    return settlementDemo ? [...rows, exampleReceiptExpense] : rows;
  });
  const [receipt, setReceipt] = useState<SettlementReceipt>();
  const [editingExpenseId, setEditingExpenseId] = useState<string>();
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const expenseId = useRef(0);
  const conditionForm = useRef<HTMLFormElement>(null);
  const draftTitle = useRef<HTMLHeadingElement>(null);
  const guestTitle = useRef<HTMLHeadingElement>(null);
  const settlementTitle = useRef<HTMLHeadingElement>(null);
  const receiptDetails = useRef<HTMLDetailsElement>(null);
  const reportTitle = useRef<HTMLHeadingElement>(null);
  const budget = plan ? plan.conditions.attendees * plan.conditions.unitBudget : 0;
  const spent = expenses.reduce((total, expense) => total + expense.amount, 0);
  const balance = budget - spent;
  const sampleExpenses = sampleExpenseRows(mealExpenseForPlan(plan));
  const sampleReceipt = expenses.find(expense => expense.id === exampleReceiptExpense.id);
  const depositBalance = sampleDeposit - spent;
  const { stops: schedule, dinnerTime } = plan ? itinerary(plan) : { stops: [], dinnerTime: '' };
  const newVenue = venue && !sameVenue(venue, plan?.venue) ? venue : undefined;
  const venueIssues = newVenue && plan ? quoteIssues(newVenue, plan.conditions) : [];

  useEffect(() => {
    if (!editing && plan && !plan.confirmed) draftTitle.current?.focus();
  }, [editing, plan]);

  useEffect(() => {
    if (settlementDemo && window.location.hash === '#company-event') {
      settlementTitle.current?.parentElement?.scrollIntoView({ block: 'start' });
      settlementTitle.current?.focus({ preventScroll: true });
    }
  }, [settlementDemo]);

  useEffect(() => {
    if (!settlementDemo) return;
    const controller = new AbortController();

    async function attachExampleReceipt() {
      try {
        const response = await fetch(import.meta.env.BASE_URL + 'demo/settlement-receipt-busan.png', { signal: controller.signal });
        if (!response.ok) throw new Error('시연 영수증 파일을 찾을 수 없어요.');
        const image = new File([await response.blob()], '부산 행사 시연 영수증.png', { type: 'image/png' });
        const attachment = await readReceiptAttachment(image);
        if (!controller.signal.aborted) {
          setExpenses(current => current.map(expense => expense.id === exampleReceiptExpense.id
            ? { ...expense, receipt: attachment }
            : expense));
        }
      } catch {
        if (!controller.signal.aborted) setNotice('시연 영수증을 불러오지 못했어요.');
      }
    }

    void attachExampleReceipt();
    return () => controller.abort();
  }, [settlementDemo]);

  useEffect(() => { if (guest) guestTitle.current?.focus(); }, [guest]);
  useEffect(() => { if (reportOpen) reportTitle.current?.focus(); }, [reportOpen]);

  function createPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = readConditions(event.currentTarget);
    if (!next.title) { setError('행사 이름을 입력해 주세요.'); return; }
    if (next.vegetarian > next.attendees) { setError('채식 인원은 전체 인원보다 많을 수 없어요.'); return; }
    if (toMinutes(next.end) - toMinutes(next.start) < 30) { setError('종료는 시작보다 최소 30분 뒤로 설정해 주세요.'); return; }
    const place = placeChoice?.name.trim() ? { ...placeChoice, name: placeChoice.name.trim() } : undefined;
    const example = businessVenueExamples.find(item => item.id === place?.venueId);
    if (place?.origin === 'recommended' && (!example || businessVenueIssues(example, venueSearch(next)).length > 0)) {
      setError('선택한 추천 장소가 지금 조건과 맞지 않아요. 다른 장소를 선택하거나 선택을 취소해 주세요.');
      return;
    }
    const selected = plan ? plan.venue : venue;
    setConditions(next);
    const compatibleQuote = selected && !quoteIssues(selected, next).length && (!place || place.name === selected.name) ? selected : undefined;
    updatePlan({ conditions: next, venue: compatibleQuote, place, confirmed: false });
    setEditing(false);
    setGuest(false);
    setReportOpen(false);
    setError('');
    setNotice('');
  }

  function prefillVenue(quote: VenueQuote) {
    const form = conditionForm.current;
    const values = form ? new FormData(form) : undefined;
    const start = String(values?.get('start') || conditions.start);
    const end = String(values?.get('end') || conditions.end);
    const minutes = toMinutes(quote.time);
    const fits = hasMealTime({ ...conditions, start, end }, minutes) && toMinutes(end) - toMinutes(start) >= 30;
    const fields = {
      date: quote.date, attendees: quote.guests,
      start: fits ? start : clock(Math.max(0, minutes - 120)),
      end: fits ? end : clock(Math.min(1439, minutes + 90)),
    };
    if (form) {
      for (const [key, value] of Object.entries(fields)) {
        const field = form.elements.namedItem(key);
        if (field instanceof HTMLInputElement) field.value = String(value);
      }
      setSearch(venueSearch(readConditions(form)));
    } else {
      setConditions({ ...conditions, ...fields });
      setSearch(venueSearch({ ...conditions, ...fields }));
      setEditing(true);
    }
    setError('');
    setNotice('견적 날짜와 인원을 입력했어요. 시간과 나머지 조건을 확인해 주세요.');
  }

  function applyVenue() {
    if (!newVenue || !plan || venueIssues.length) return;
    updatePlan({ ...plan, venue: newVenue, place: plan.place?.name === newVenue.name ? plan.place : undefined, confirmed: false });
    setGuest(false);
    setReportOpen(false);
    setNotice(`${newVenue.name}을 일정 초안에 반영했어요.`);
  }

  function updatePlan(next: Plan) {
    setPlan(next);
    const meal = mealExpenseForPlan(next);
    if (!meal && !mealExpenseForPlan(plan)) return;
    const [, sampleDinner] = sampleExpenseRows(meal);
    setExpenses(current => current.map(expense => expense.id === sampleDinner.id ? sampleDinner : expense));
  }

  function clearExpenseEditor() {
    setEditingExpenseId(undefined);
    setExpenseTitle('');
    setExpenseAmount('');
    setReceipt(undefined);
  }

  function readSampleReceipt(expense: Expense) {
    setEditingExpenseId(expense.id);
    setExpenseTitle(expense.title);
    setExpenseAmount(String(expense.amount));
    setReceipt(expense.receipt);
    const details = receiptDetails.current;
    if (details) {
      details.open = true;
      details.querySelector('summary')?.focus();
    }
  }

  function addExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = expenseTitle.trim();
    if (!title) return;
    const expense = { id: editingExpenseId ?? `expense-${++expenseId.current}`, title, amount: Number(expenseAmount), receipt };
    setExpenses(current => editingExpenseId
      ? current.map(item => item.id === editingExpenseId ? expense : item)
      : [...current, expense]);
    clearExpenseEditor();
    setReportOpen(false);
    setNotice(`${title} ${won(expense.amount)}을 ${editingExpenseId ? '수정했어요.' : '등록했어요.'}`);
  }

  async function copyGuestPlan() {
    if (!plan?.confirmed) return;
    const { title, date } = plan.conditions;
    const text = [title, date, ...schedule.map(stop => `${stop.time} ${stop.title}`)].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setNotice('손님 안내 문구를 복사했어요.');
    } catch {
      setNotice('복사가 안 되면 안내 문구를 화면에서 선택해 복사해 주세요.');
    }
  }

  return <div className="business-rehearsal company-event-demo">
    <p className="business-rehearsal__meta">{reportDemo
      ? '부산 고객 방문의 시연용 일정과 지출을 불러왔어요. 손님 안내를 보거나 행사 조건을 수정할 수 있어요.'
      : '입력한 조건에 정해진 규칙을 적용해 시연 일정을 만듭니다. 손님 안내를 미리 보고 영수증을 붙인 정산표를 만들어 보세요.'}</p>
    <CompanyEventDigest/>
    {editing ? <section className="business-rehearsal__card" aria-label="행사 조건">
      <form className="company-event-demo__form" ref={conditionForm} onChange={event => setSearch(venueSearch(readConditions(event.currentTarget)))} onSubmit={createPlan}>
        <h2>행사 조건</h2>
        {newVenue && <div className="company-event-demo__quote">
          <p className="business-rehearsal__meta">가져온 견적 · {newVenue.name} · {newVenue.date} {newVenue.time} · {newVenue.guests}명</p>
          <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={() => prefillVenue(newVenue)}>견적 조건으로 입력</button>
        </div>}
        <div className="business-rehearsal__fields">
          <label className="company-event-demo__full">행사 이름<input name="title" required maxLength={80} defaultValue={conditions.title}/></label>
          <label className="company-event-demo__full">행사 날짜<input name="date" type="date" required defaultValue={conditions.date}/></label>
          <label>시작 시간<input name="start" type="time" required defaultValue={conditions.start}/></label>
          <label>종료 시간<input name="end" type="time" required defaultValue={conditions.end}/></label>
          <label>참석 인원<input name="attendees" type="number" required min={1} max={300} defaultValue={conditions.attendees}/></label>
          <label>1인 예산<input name="unitBudget" type="number" required min={1} max={10_000_000} step={1} defaultValue={conditions.unitBudget}/></label>
          <label>채식 인원<input name="vegetarian" type="number" required min={0} max={300} defaultValue={conditions.vegetarian}/></label>
          <label className="company-event-demo__check"><input name="indoor" type="checkbox" defaultChecked={conditions.indoor}/>실내 일정 우선</label>
        </div>
        <CompanyVenueChooser search={search} choice={placeChoice} onChange={(choice) => { setPlaceChoice(choice); setError(''); }}/>
        {error && <p className="business-rehearsal__status" role="alert">{error}</p>}
        <div className="business-rehearsal__actions">
          <button className="business-rehearsal__button" type="submit">일정 초안 만들기</button>
          {plan && <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={() => { setEditing(false); setError(''); }}>수정 취소</button>}
        </div>
      </form>
    </section> : plan && <>
      <section className="business-rehearsal__card" aria-label="행사 일정">
        <h2 ref={draftTitle} tabIndex={-1}>{plan.confirmed ? '확정 일정' : '일정 초안'}</h2>
        <p className="business-rehearsal__meta">{plan.conditions.title} · {plan.conditions.date} · {plan.conditions.attendees}명 · 총예산 {won(budget)}</p>
        {plan.venue && <p className="business-rehearsal__status">반영한 장소 견적 · {plan.venue.name} · {plan.venue.time} · {won(plan.venue.total)}</p>}
        {!plan.venue && plan.place && <p className="business-rehearsal__status">{plan.place.origin === 'recommended' ? '시연 추천에서 선택' : '직접 선택'} · {plan.place.name}</p>}
        <ol className="company-event-demo__schedule">
          {schedule.map(stop => <li key={stop.time}><time dateTime={stop.time}>{stop.time}</time><div><strong>{stop.title}</strong><p>{stop.detail}</p></div></li>)}
        </ol>
        {newVenue && <div className="company-event-demo__quote">
          <p className="business-rehearsal__meta">{newVenue.name} 견적 · {newVenue.date} {newVenue.time} · {newVenue.guests}명 · {won(newVenue.total)}</p>
          {venueIssues.length > 0 ? <>
            <p className="business-rehearsal__status">{venueIssues.join(' ')} 행사 조건을 먼저 확인해 주세요.</p>
            <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={() => prefillVenue(newVenue)}>견적 조건으로 입력</button>
          </> : <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={applyVenue}>견적을 일정에 반영</button>}
        </div>}
        <div className="business-rehearsal__actions">
          {plan.confirmed ? <button className="business-rehearsal__button" type="button" onClick={() => setGuest(!guest)} aria-expanded={guest}>{guest ? '손님 안내 닫기' : '손님 화면 보기'}</button>
            : <button className="business-rehearsal__button" type="button" onClick={() => { setPlan({ ...plan, confirmed: true }); setNotice('일정을 확정했어요.'); }}>일정 확정</button>}
          <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={() => {
            setPlaceChoice(plan.place); setSearch(venueSearch(conditions)); setEditing(true); setNotice('');
          }}>조건 수정</button>
          <a className="business-rehearsal__button business-rehearsal__button--secondary" href="#group-quotes" onClick={() => onRequestQuote?.({
            guests: plan.conditions.attendees, budget: plan.conditions.unitBudget, vegetarian: plan.conditions.vegetarian > 0,
            date: plan.conditions.date, time: dinnerTime,
          })}>단체 견적 비교</a>
        </div>
      </section>
      {plan.confirmed && guest && <section className="business-rehearsal__card company-event-demo__guest" aria-label="손님 안내">
        <h2 ref={guestTitle} tabIndex={-1}>손님 안내</h2>
        <p><strong>{plan.conditions.title}</strong> · {plan.conditions.date}</p>
        <ol className="company-event-demo__schedule">
          {schedule.map(stop => <li key={stop.time}><time dateTime={stop.time}>{stop.time}</time><strong>{stop.title}</strong></li>)}
        </ol>
        <button className="business-rehearsal__button business-rehearsal__button--secondary" type="button" onClick={() => void copyGuestPlan()}>안내 문구 복사</button>
      </section>}
      {plan.confirmed && <section className="business-rehearsal__card" aria-label="행사 비용 정산">
        <h2 ref={settlementTitle} tabIndex={-1}>행사 비용 정산</h2>
        {settlementDemo && <p className="business-rehearsal__meta">{plan.conditions.title} · {plan.conditions.attendees}명</p>}
        <dl className="company-event-demo__totals">
          <div><dt>총예산</dt><dd>{won(budget)}</dd></div>
          <div><dt>지출 합계</dt><dd>{won(spent)}</dd></div>
          <div><dt>{balanceLabel(balance)}</dt><dd>{won(Math.abs(balance))}</dd></div>
        </dl>
        {settlementDemo && <dl className="company-event-demo__totals">
          <div><dt>예치금</dt><dd>{won(sampleDeposit)}</dd></div>
          <div><dt>1인 분담</dt><dd>{won(Math.round(spent / plan.conditions.attendees))}</dd></div>
          <div><dt>{depositBalance < 0 ? '추가 정산액' : '돌려줄 예치금'}</dt><dd>{won(Math.abs(depositBalance))}</dd></div>
        </dl>}
        {expenses.length > 0 && <ul className="company-event-demo__expense-list" aria-label="등록 지출">
          {expenses.map(expense => <li key={expense.id}>
            <span>{expense.title}{expense.receipt && <small>영수증 첨부</small>}</span>
            <strong>{won(expense.amount)}</strong>
            <button type="button" aria-label={`${expense.title} 삭제`} className="company-event-demo__remove" onClick={() => {
              setExpenses(current => current.filter(item => item.id !== expense.id));
              if (editingExpenseId === expense.id) clearExpenseEditor();
              setReportOpen(false);
              setNotice(`${expense.title}을 삭제했어요.`);
            }}>삭제</button>
          </li>)}
        </ul>}
        <form className="company-event-demo__form" onSubmit={addExpense}>
          <div className="business-rehearsal__fields">
            <label>지출 항목<input name="expense" required maxLength={80} pattern=".*\S.*" placeholder="예. 저녁 식사비" value={expenseTitle} onChange={event => setExpenseTitle(event.target.value)}/></label>
            <label>지출 금액<input type="number" required min={1} max={100_000_000} step={1} inputMode="numeric" value={expenseAmount} onChange={event => setExpenseAmount(event.target.value)}/></label>
          </div>
          <details ref={receiptDetails}>
            <summary>영수증 사진 첨부·금액 읽기</summary>
            <ReceiptAttachmentField value={receipt} onChange={setReceipt} demoReceipt onRecognizedTotal={amount => setExpenseAmount(String(amount))}/>
          </details>
          <div className="business-rehearsal__actions">
            <button type="submit" className="business-rehearsal__button">{editingExpenseId ? '수정 저장' : '지출 등록'}</button>
            {editingExpenseId ? <button type="button" className="business-rehearsal__button business-rehearsal__button--secondary" onClick={clearExpenseEditor}>수정 취소</button>
              : sampleReceipt?.receipt && <button type="button" className="business-rehearsal__button business-rehearsal__button--secondary" onClick={() => readSampleReceipt(sampleReceipt)}>시연 영수증 다시 읽기</button>}
            <button type="button" className="business-rehearsal__button business-rehearsal__button--secondary" disabled={sampleExpenses.every(sample => expenses.some(expense => expense.id === sample.id))} onClick={() => {
              setExpenses(current => [...current, ...sampleExpenses.filter(sample => !current.some(expense => expense.id === sample.id))]);
              setReportOpen(false);
              setNotice('시연 지출을 등록했어요.');
            }}>시연 지출 넣기</button>
          </div>
        </form>
        <button className="business-rehearsal__button" type="button" disabled={!expenses.length} onClick={() => setReportOpen(true)}>정산표 만들기</button>
      </section>}
      {plan.confirmed && reportOpen && <section className="business-rehearsal__card" aria-label="행사 정산표">
        <h2 ref={reportTitle} tabIndex={-1}>정산표 미리보기</h2>
        <p className="business-rehearsal__meta">{plan.conditions.title} · {plan.conditions.date}</p>
        <dl className="company-event-demo__totals">
          <div><dt>총예산</dt><dd>{won(budget)}</dd></div>
          <div><dt>지출 합계</dt><dd>{won(spent)}</dd></div>
          <div><dt>{balanceLabel(balance)}</dt><dd>{won(Math.abs(balance))}</dd></div>
        </dl>
        <ul className="company-event-demo__expense-list">
          {expenses.map(expense => <li key={expense.id}><div>{expense.title}{expense.receipt && <details><summary>영수증 보기</summary><img src={expense.receipt.url} alt={expense.receipt.name}/></details>}</div><strong>{won(expense.amount)}</strong></li>)}
        </ul>
        <button className="business-rehearsal__button" type="button" onClick={() => downloadSettlement(plan.conditions, expenses, spent, budget)}>정산표 다운로드</button>
      </section>}
    </>}
    {notice && <p className="business-rehearsal__status" role="status">{notice}</p>}
  </div>;
}
