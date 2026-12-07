import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { AppointmentInput } from '../community/platformModel';
import { readReceiptAttachment } from '../receiptImage';
import { customerStorage, reportSampleMode, reportSampleStorageKey } from '../reportSample';
import { ScreenHeader } from '../ScreenHeader';
import SettlementPanel from '../SettlementPanel';
import { calculateSettlement, saveSettlementExpense } from '../settlementModel';
import { quoteDefaultsForPlan, won, type VenueQuote } from './companyEventPlan';
import { downloadSettlement } from './downloadSettlement';
import EnterpriseEvent from './EnterpriseEvent';
import EnterpriseQuotes from './EnterpriseQuotes';
import { applyEnterprisePlan, readEnterpriseWorkspace, sampleReceiptId, saveEnterpriseWorkspace, type EnterpriseRecord } from './enterpriseWorkspaceModel';
import { REPORT_ENTERPRISE_RECORD_KEY } from './reportEnterpriseDate';
import './enterprise-form.css';

export type EnterpriseRoute = 'company-event' | 'group-quotes' | 'company-settlement';
const titles: Record<EnterpriseRoute, string> = {
  'company-event': '기업 행사 운영',
  'group-quotes': '단체 견적 비교',
  'company-settlement': '행사 비용 정산',
};
const sampleReceiptUrl = import.meta.env.BASE_URL + 'reports/spotinmoim-demo-20261125/settlement-receipt-busan.png';

interface Props {
  route: EnterpriseRoute;
  navigate: (route: EnterpriseRoute) => void;
  onBack: () => void;
  accountId?: string;
  reportAppointmentDate?: string;
  onSaveAppointment?: (input: AppointmentInput) => string | false;
  onOpenAppointment?: (id: string, view: 'detail' | 'chat') => void;
}

interface GuestHandoff {
  appointment: AppointmentInput;
  record: EnterpriseRecord;
}

export default function EnterpriseWorkspace(props: Props) {
  const [guestHandoff, setGuestHandoff] = useState<GuestHandoff>();
  return <Workspace key={reportSampleMode ? 'report' : props.accountId ?? 'guest'} {...props}
    guestHandoff={!reportSampleMode && props.accountId ? guestHandoff : undefined} onGuestHandoff={setGuestHandoff}/>;
}

function Workspace({ route, navigate, onBack, accountId, onSaveAppointment, onOpenAppointment, reportAppointmentDate, guestHandoff, onGuestHandoff }: Props & {
  guestHandoff?: GuestHandoff;
  onGuestHandoff: (handoff?: GuestHandoff) => void;
}) {
  const key = reportSampleMode ? REPORT_ENTERPRISE_RECORD_KEY : 'spotlog.enterprise-event.v1:' + encodeURIComponent(accountId ?? 'guest');
  const storage = (() => { try { return customerStorage(); } catch { return undefined; } })();
  const [snapshot, setSnapshot] = useState(() => {
    const opened = readEnterpriseWorkspace(storage, key, reportSampleMode, reportAppointmentDate);
    return guestHandoff && opened.raw === null && !opened.error ? { ...opened, record: guestHandoff.record } : opened;
  });
  const latest = useRef(snapshot);
  const [notice, setNotice] = useState('');
  const scrollView = useRef<HTMLDivElement>(null);
  const { plan, quote, ledger, appointmentId, appointmentSaved } = snapshot.record;
  const sampleReceiptPrepared = snapshot.record.sampleReceiptPrepared || ledger.expenses.some(expense => expense.id === sampleReceiptId && expense.receipt);
  const quoteDefaults = useMemo(() => plan && quoteDefaultsForPlan(plan), [plan]);

  function refresh() {
    const next = readEnterpriseWorkspace(storage, key, reportSampleMode, reportAppointmentDate);
    if (latest.current.raw === next.raw && latest.current.error === next.error
      && latest.current.record.plan?.conditions.date === next.record.plan?.conditions.date) return;
    latest.current = next;
    setSnapshot(next);
  }

  function commit(update: (current: EnterpriseRecord) => EnterpriseRecord) {
    try {
      const next = saveEnterpriseWorkspace(storage, key, latest.current, update(latest.current.record));
      latest.current = next;
      setSnapshot(next);
      setNotice('');
      return true;
    } catch (error) {
      refresh();
      setNotice(error instanceof Error ? error.message : '행사 기록을 저장하지 못했어요.');
      return false;
    }
  }

  useEffect(() => {
    const storageKey = reportSampleMode ? reportSampleStorageKey(key) : key;
    const sync = (event: StorageEvent) => { if (event.key === null || event.key === storageKey) refresh(); };
    window.addEventListener('storage', sync);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', refresh);
    };
  }, [key, storage, reportAppointmentDate]);

  useEffect(() => {
    if (!guestHandoff || latest.current.raw !== null || latest.current.error) return;
    if (commit(() => guestHandoff.record)) onGuestHandoff();
  }, [guestHandoff]);

  useEffect(() => { scrollView.current?.closest('.content')?.scrollTo({ top: 0 }); }, [route]);

  useEffect(() => {
    if (!reportSampleMode || route !== 'company-settlement' || sampleReceiptPrepared) return;
    const controller = new AbortController();
    async function loadSampleReceipt() {
      try {
        const response = await fetch(sampleReceiptUrl, { signal: controller.signal });
        if (!response.ok) return;
        const photo = new File([await response.blob()], '부산 행사 시연 영수증.png', { type: 'image/png' });
        const receipt = await readReceiptAttachment(photo);
        if (controller.signal.aborted || latest.current.record.sampleReceiptPrepared) return;
        commit(record => {
          const seed = record.ledger.expenses.find(expense => expense.id === sampleReceiptId);
          return seed && !seed.receipt ? { ...record, sampleReceiptPrepared: true, ledger: saveSettlementExpense(record.ledger, { ...seed, receipt }) } : record;
        });
      } catch { /* The original example expense remains available for manual OCR. */ }
    }
    void loadSampleReceipt();
    return () => controller.abort();
  }, [route, sampleReceiptPrepared]);

  function chooseQuote(selected: VenueQuote) {
    return commit(record => ({ ...record, quote: selected }));
  }

  function saveAppointment(input: AppointmentInput) {
    if (!onSaveAppointment || latest.current.record.appointmentId || latest.current.record.appointmentSaved) return;
    if (!accountId && !reportSampleMode) {
      onGuestHandoff({ appointment: input, record: latest.current.record });
      onSaveAppointment(input);
      return;
    }
    const id = onSaveAppointment(input);
    if (id && storage) commit(record => ({ ...record, appointmentId: id }));
  }

  const totals = route === 'company-settlement' && plan ? calculateSettlement(ledger) : null;
  const shares = [...new Set(totals?.participants.filter(member => member.active !== false || member.share > 0).map(member => member.share) ?? [])];

  return <article className="enterprise-workspace">
    <ScreenHeader title={titles[route]} variant="detail" context={reportSampleMode ? '보고서 예시 데이터' : undefined}
      leading={<button type="button" aria-label="뒤로" onClick={onBack}><ArrowLeft size={20}/></button>}/>
    <nav className="enterprise-workspace__tabs" aria-label="기업 행사 메뉴">
      {(Object.keys(titles) as EnterpriseRoute[]).map(item => <button key={item} type="button" aria-current={item === route ? 'page' : undefined}
        onClick={() => navigate(item)}>{item === 'company-event' ? '행사' : item === 'group-quotes' ? '견적' : '정산'}</button>)}
    </nav>
    <div className="enterprise-workspace__body" ref={scrollView}>
      {(notice || snapshot.error) && <p className="business-rehearsal__status" role="alert">{notice || snapshot.error}</p>}
      {guestHandoff && snapshot.raw !== null && <section className="business-rehearsal__card" aria-label="로그인 전에 작성한 행사">
        <h2>로그인 전에 작성한 행사</h2>
        <p>{guestHandoff.appointment.title}</p>
        <div className="business-rehearsal__actions">
          <button type="button" className="business-rehearsal__button" onClick={() => {
            if (onSaveAppointment?.(guestHandoff.appointment)) onGuestHandoff();
          }}>이 행사를 내 약속에 저장</button>
          <button type="button" className="business-rehearsal__button business-rehearsal__button--secondary" onClick={() => onGuestHandoff()}>닫기</button>
        </div>
      </section>}
      <div hidden={route !== 'company-event'}><EnterpriseEvent reportSample={reportSampleMode} plan={plan} quote={quote} appointmentId={appointmentId}
        onSavePlan={next => commit(record => applyEnterprisePlan(record, next, reportSampleMode))}
        onOpenQuotes={() => navigate('group-quotes')} onOpenSettlement={() => navigate('company-settlement')}
        onSaveAppointment={appointmentSaved || !onSaveAppointment ? undefined : saveAppointment} onOpenAppointment={onOpenAppointment}/></div>
      {route === 'group-quotes' && <EnterpriseQuotes onSelectVenue={chooseQuote} requestDefaults={quoteDefaults} reportSample={reportSampleMode}
        savedQuote={quote ?? (reportSampleMode ? undefined : plan?.venue)} onOpenCompany={() => navigate('company-event')}/>}
      {route === 'company-settlement' && (plan && totals ? <section aria-label="행사 비용 정산">
        <p className="business-rehearsal__meta">{plan.conditions.title} · {plan.conditions.attendees}명</p>
        <dl className="enterprise-workspace__totals">
          <div><dt>전체 예치금</dt><dd>{won(totals.depositTotal)}</dd></div>
          <div><dt>예치금 차감 후</dt><dd>{won(Math.max(0, totals.spent - totals.depositTotal))}</dd></div>
          <div><dt>1인 분담</dt><dd>{shares.length === 1 ? won(shares[0]) : '최종 정산에서 확인'}</dd></div>
        </dl>
        {!reportSampleMode && plan.venue && <div className="business-rehearsal__card enterprise-workspace__estimate">
          <p><strong>{plan.venue.source === 'MANUAL' ? '받은 견적' : '예시 견적'} · {plan.venue.name}</strong></p>
          <dl><div><dt>예상 식사비</dt><dd>{won(plan.venue.total)}</dd></div>
            <div><dt>{ledger.budget < plan.venue.total ? '견적 기준 예산 초과' : '견적 기준 남는 예산'}</dt>
              <dd>{won(Math.abs(ledger.budget - plan.venue.total))}</dd></div></dl>
          <p className="business-rehearsal__meta">결제한 금액을 지출로 등록하면 실제 정산에 합산돼요.</p>
        </div>}
        {!plan.confirmed && <p className="business-rehearsal__status" role="status">아직 행사 일정이 초안이에요.</p>}
        <SettlementPanel ledger={ledger} scopeTitle={plan.conditions.title} preferredPayerId="enterprise-member-1"
          demoReceipt={reportSampleMode ? sampleReceiptUrl : undefined} canEdit={!snapshot.error}
          onSave={next => commit(record => {
            const hadReceipt = record.ledger.expenses.some(expense => expense.id === sampleReceiptId && expense.receipt);
            return { ...record, ledger: next, ...(hadReceipt && { sampleReceiptPrepared: true }) };
          })}/>
        {ledger.expenses.length > 0 && <div className="business-rehearsal__actions"><button type="button" className="business-rehearsal__button business-rehearsal__button--secondary"
          onClick={() => downloadSettlement(plan.conditions, ledger.expenses, totals.spent, ledger.budget)}>정산표 다운로드</button></div>}
      </section> : <div className="business-rehearsal business-rehearsal__card">
        <h2>행사부터 만들어 주세요</h2><p>일정과 참석 인원을 정하면 예산과 정산을 기록할 수 있어요.</p>
        <button type="button" className="business-rehearsal__button" onClick={() => navigate('company-event')}>행사 만들기</button>
      </div>)}
    </div>
  </article>;
}
