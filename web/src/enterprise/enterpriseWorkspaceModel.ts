import { calculateSettlement, createSettlementLedger, isSettlementLedger, reconcileSettlementMembers,
  saveSettlementDeposit, saveSettlementExpense, SETTLEMENT_POT_ID, setSettlementSettings,
  type SettlementLedger, type SettlementMember } from '../settlementModel.ts';
import { eventConditions, exampleConfirmedPlan, mealExpenseForPlan, type Plan, type VenueQuote } from './companyEventPlan.ts';
import { getReportEnterpriseDate } from './reportEnterpriseDate.ts';

export const sampleReceiptId = 'enterprise-receipt';
const sampleMealId = 'enterprise-meal';
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export interface EnterpriseRecord {
  version: 1;
  plan?: Plan;
  quote?: VenueQuote;
  ledger: SettlementLedger;
  appointmentSaved?: boolean;
  appointmentId?: string;
  sampleReceiptPrepared?: boolean;
}

export interface EnterpriseSnapshot {
  raw: string | null;
  record: EnterpriseRecord;
  error: string;
}

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const integer = (value: unknown, min: number, max: number) => Number.isInteger(value) && Number(value) >= min && Number(value) <= max;
const text = (value: unknown, max: number): value is string => typeof value === 'string' && !!value.trim() && value.length <= max;
const date = (value: unknown) => typeof value === 'string' && isoDate.test(value) && Number.isFinite(Date.parse(value + 'T00:00:00Z'))
  && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
const time = (value: unknown) => typeof value === 'string' && clock.test(value);

function isVenueQuote(value: unknown): value is VenueQuote {
  return object(value) && text(value.name, 120) && integer(value.total, 1, 3_000_000_000)
    && date(value.date) && time(value.time) && integer(value.guests, 1, 300)
    && (value.source === undefined || value.source === 'MANUAL' || value.source === 'EXAMPLE');
}

function isPlan(value: unknown): value is Plan {
  if (!object(value) || !object(value.conditions) || typeof value.confirmed !== 'boolean') return false;
  const { title, date: day, attendees, unitBudget, vegetarian, start, end, indoor, meetingPoint, visit } = value.conditions;
  return text(title, 80) && date(day) && integer(attendees, 1, 300) && integer(unitBudget, 1, 10_000_000)
    && integer(vegetarian, 0, Number(attendees)) && time(start) && time(end) && typeof indoor === 'boolean'
    && (meetingPoint === undefined || typeof meetingPoint === 'string' && meetingPoint.length <= 120)
    && (visit === undefined || typeof visit === 'string' && visit.length <= 120)
    && (value.venue === undefined || isVenueQuote(value.venue))
    && (value.place === undefined || object(value.place) && text(value.place.name, 100)
      && (value.place.venueId === undefined || text(value.place.venueId, 120))
      && (value.place.origin === 'direct' || value.place.origin === 'recommended'));
}

function isRecord(value: unknown): value is EnterpriseRecord {
  return object(value) && value.version === 1 && isSettlementLedger(value.ledger)
    && (value.plan === undefined || isPlan(value.plan)) && (value.quote === undefined || isVenueQuote(value.quote))
    && (value.appointmentSaved === undefined || typeof value.appointmentSaved === 'boolean')
    && (value.appointmentId === undefined || text(value.appointmentId, 180))
    && (value.sampleReceiptPrepared === undefined || typeof value.sampleReceiptPrepared === 'boolean');
}

function roster(attendees: number, existing: readonly SettlementMember[]): SettlementMember[] {
  return Array.from({ length: attendees }, (_, index) => {
    const id = 'enterprise-member-' + (index + 1);
    const member = existing.find(candidate => candidate.id === id);
    return member
      ? { ...member, active: true }
      : { id, name: index === 0 ? '행사 총무' : '참석자 ' + (index + 1) };
  });
}

function seededRecord(sample: boolean, reportAppointmentDate?: string): EnterpriseRecord {
  const record: EnterpriseRecord = { version: 1, ledger: createSettlementLedger() };
  if (!sample) return record;
  const plan = exampleConfirmedPlan({ ...eventConditions(true), date: getReportEnterpriseDate(new Date(), undefined, reportAppointmentDate) });
  const { conditions, venue } = plan;
  const members = roster(conditions.attendees, []);
  let ledger = setSettlementSettings(createSettlementLedger(members), { budget: 560_000, depositTarget: 50_000 });
  for (const member of members) ledger = saveSettlementDeposit(ledger, {
    id: member.id + '-deposit', memberId: member.id, amount: 50_000, date: conditions.date,
  });
  const participantIds = members.map(member => member.id);
  for (const expense of [
    { id: sampleMealId, title: venue!.name + ' 식사비', amount: venue!.total },
    { id: 'enterprise-transport', title: '이동 교통비', amount: 64_000 },
    { id: sampleReceiptId, title: '주차 및 간식비', amount: 60_000 },
  ]) ledger = saveSettlementExpense(ledger, { ...expense, date: conditions.date, payerId: SETTLEMENT_POT_ID, participantIds });
  return { ...record, plan, ledger, appointmentId: 'report-company-appointment' };
}

export function readEnterpriseWorkspace(storage: Storage | undefined, key: string, sample: boolean, reportAppointmentDate?: string): EnterpriseSnapshot {
  let raw: string | null = null;
  if (storage) try {
    raw = storage.getItem(key);
    if (raw === null) return { raw, record: seededRecord(sample, reportAppointmentDate), error: '' };
    const parsed: unknown = JSON.parse(raw);
    if (isRecord(parsed)) return { raw, record: parsed, error: '' };
  } catch { /* keep corrupt data intact */ }
  return { raw, record: seededRecord(sample, reportAppointmentDate), error: '기기의 행사 기록을 불러오지 못했어요.' };
}

export function saveEnterpriseWorkspace(storage: Storage | undefined, key: string, base: EnterpriseSnapshot, record: EnterpriseRecord): EnterpriseSnapshot {
  if (!storage || base.error || !isRecord(record)) throw new Error(base.error || '행사 기록을 저장할 수 없어요.');
  if (storage.getItem(key) !== base.raw) throw new Error('다른 화면에서 행사 기록이 바뀌었어요. 최신 내역을 확인하고 다시 저장해 주세요.');
  const raw = JSON.stringify(record);
  storage.setItem(key, raw);
  return { raw, record, error: '' };
}

export function applyEnterprisePlan(record: EnterpriseRecord, plan: Plan, sample: boolean): EnterpriseRecord {
  const { conditions } = plan;
  const previous = record.plan;
  let ledger = record.ledger;
  const countChanged = previous?.conditions.attendees !== conditions.attendees;
  const budgetChanged = countChanged || previous?.conditions.unitBudget !== conditions.unitBudget;
  const nextMeal = mealExpenseForPlan(plan);
  const previousMeal = mealExpenseForPlan(previous);
  const mealChanged = nextMeal?.name !== previousMeal?.name || nextMeal?.amount !== previousMeal?.amount;
  const sampleMeal = sample && mealChanged ? ledger.expenses.find(expense => expense.id === sampleMealId) : undefined;
  if (ledger.final && (budgetChanged || sampleMeal)) throw new Error('확정된 정산을 다시 연 후 행사 조건이나 견적을 바꿔 주세요.');
  if (countChanged) ledger = reconcileSettlementMembers(ledger, roster(conditions.attendees, ledger.members));
  if (budgetChanged) ledger = setSettlementSettings(ledger, {
    budget: conditions.attendees * conditions.unitBudget, depositTarget: ledger.depositTarget,
  });
  if (sampleMeal) ledger = saveSettlementExpense(ledger, { ...sampleMeal,
    title: nextMeal ? nextMeal.name + ' 식사비' : '단체 식사비',
    amount: nextMeal?.amount ?? 320_000,
    participantIds: ledger.members.filter(member => member.active !== false).map(member => member.id),
  });
  calculateSettlement(ledger);
  return { ...record, plan, ledger };
}
