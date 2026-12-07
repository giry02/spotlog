import assert from 'node:assert/strict';
import test from 'node:test';
import { eventConditions } from '../src/enterprise/companyEventPlan.ts';
import { applyEnterprisePlan, readEnterpriseWorkspace, saveEnterpriseWorkspace } from '../src/enterprise/enterpriseWorkspaceModel.ts';
import { getReportEnterpriseDate, REPORT_ENTERPRISE_RECORD_KEY } from '../src/enterprise/reportEnterpriseDate.ts';
import { calculateSettlement, saveSettlementExpense } from '../src/settlementModel.ts';

function openWorkspace(sample) {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const key = 'enterprise-test';
  return { storage, key, snapshot: readEnterpriseWorkspace(storage, key, sample) };
}

test('changing the report quote updates only the sample meal row', () => {
  const { storage, key, snapshot } = openWorkspace(true);
  const { record } = snapshot;
  const initial = calculateSettlement(record.ledger);
  assert.equal(record.appointmentId, 'report-company-appointment');
  assert.equal(initial.spent, 508_000);
  assert.equal(initial.depositTotal, 400_000);
  assert.equal(initial.participants[0].share, 63_500);
  const { plan, ledger } = record;
  const manual = {
    id: 'manual', title: '현장에서 추가한 교통비', amount: 1_000,
    date: plan.conditions.date, payerId: ledger.members[0].id, participantIds: ledger.members.map(member => member.id),
  };
  const next = applyEnterprisePlan({ ...record, ledger: saveSettlementExpense(ledger, manual) }, {
    ...plan, venue: { ...plan.venue, name: '센텀 다이닝룸', total: 524_000 },
  }, true);
  assert.equal(calculateSettlement(next.ledger).spent, 649_000);
  assert.deepEqual(next.ledger.expenses.slice(1), [...ledger.expenses.slice(1), manual]);
  saveEnterpriseWorkspace(storage, key, snapshot, next);
  assert.deepEqual(readEnterpriseWorkspace(storage, key, true).record, next);
});

test('real quotes change the enterprise forecast without changing the expense ledger', () => {
  const { snapshot } = openWorkspace(false);
  const conditions = { ...eventConditions(false), title: '업체 방문', meetingPoint: '서울역' };
  const first = applyEnterprisePlan(snapshot.record, { conditions, confirmed: true }, false);
  const next = applyEnterprisePlan(first, { ...first.plan,
    venue: { name: '직접 받은 견적', total: 650_000, guests: conditions.attendees, date: conditions.date, time: '18:00', source: 'MANUAL' },
  }, false);
  assert.equal(next.plan.venue.total, 650_000);
  assert.equal(next.ledger.budget, 560_000);
  assert.equal(calculateSettlement(next.ledger).spent, 0);
});


test('report event and appointment share one seed date across cold revisits', () => {
  const { storage } = openWorkspace(false);
  const start = new Date('2026-12-07T23:59:00+09:00');
  const revisit = new Date('2026-12-28T00:01:00+09:00');
  assert.equal(getReportEnterpriseDate(start, storage), '2026-12-14');
  assert.equal(getReportEnterpriseDate(revisit, storage, '2026-12-14'), '2026-12-14');
  assert.equal(storage.getItem(REPORT_ENTERPRISE_RECORD_KEY), null);
  assert.equal(getReportEnterpriseDate(revisit), '2027-01-04');
});

test('legacy report ledgers seed the linked appointment without rewriting the ledger', () => {
  const { storage } = openWorkspace(false);
  const legacy = JSON.stringify({ plan: { conditions: { date: '2026-12-14' } }, ledger: { deposits: [{ amount: 50_000 }] } });
  storage.setItem(REPORT_ENTERPRISE_RECORD_KEY, legacy);
  assert.equal(getReportEnterpriseDate(new Date('2026-12-28T12:00:00+09:00'), storage), '2026-12-14');
  assert.equal(storage.getItem(REPORT_ENTERPRISE_RECORD_KEY), legacy);
});
