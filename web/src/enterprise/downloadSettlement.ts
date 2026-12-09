import type { SettlementExpense } from '../settlementModel';
import { won, type Conditions } from './companyEventPlan';

function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function downloadSettlement(conditions: Conditions, expenses: readonly SettlementExpense[], total: number, budget: number) {
  const rows = expenses.map(({ title, amount, receipt }) =>
    '<tr><td>' + escapeHtml(title) + '</td><td class="amount">' + won(amount) + '</td><td class="receipt">'
    + (receipt ? '<img src="' + escapeHtml(receipt.url) + '" alt="' + escapeHtml(receipt.name) + '">' : '—')
    + '</td></tr>').join('');
  const balance = budget - total;
  const report = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>기업 행사 정산표</title>'
    + `<style>
      body{margin:24px auto;padding:0 16px;max-width:720px;font:16px/1.5 system-ui,sans-serif}
      table{width:100%;border-collapse:collapse}
      th,td{padding:8px;border-bottom:1px solid #bbb;text-align:left;overflow-wrap:anywhere}
      .amount{width:1%;text-align:right;white-space:nowrap;overflow-wrap:normal;font-variant-numeric:tabular-nums}
      .receipt{width:clamp(60px,22vw,180px)}
      .receipt img{display:block;max-width:100%;height:auto}
      tr{break-inside:avoid}
      @media(max-width:420px){body{padding-inline:12px;font-size:14px}th,td{padding:8px 6px}}
    </style>`
    + '</head><body><h1>' + escapeHtml(conditions.title) + ' 정산표</h1><p>' + escapeHtml(conditions.date) + ' · ' + conditions.attendees + '명 · 스팟인모임</p><p>'
    + '전체 예산 ' + won(budget) + ' · 지출 합계 ' + won(total) + ' · ' + (balance < 0 ? '예산 초과' : '남은 예산') + ' ' + won(Math.abs(balance))
    + '</p><table><thead><tr><th scope="col">지출 항목</th><th scope="col" class="amount">금액</th><th scope="col" class="receipt">영수증</th></tr></thead><tbody>' + rows + '</tbody></table></body></html>';
  const href = URL.createObjectURL(new Blob([report], { type: 'text/html;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = href;
  link.download = 'spotinmoim-event-settlement.html';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 30_000);
}
