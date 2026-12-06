import { Transaction } from '../type';

export type ReportKind = 'week' | 'month' | 'year';
export type ReportPeriod = { kind: ReportKind; start: Date; endExclusive: Date };
export type CategoryTotal = { id: string; name: string; total: number; count: number };
export type ReportData = {
  period: ReportPeriod;
  transactions: Transaction[];
  total: number;
  average: number;
  maximum: Transaction | null;
  categories: CategoryTotal[];
  monthlyTotals: number[];
};

export const startOfLocalDay = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate(), 12);
export const dateKey = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;

export const startOfWeek = (value: Date) => {
  const day = startOfLocalDay(value);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return day;
};

export const previousCompleteWeek = (reference = new Date()): ReportPeriod => {
  const currentWeek = startOfWeek(reference);
  if (reference.getDay() === 0 && reference.getHours() >= 12) {
    const endExclusive = new Date(currentWeek);
    endExclusive.setDate(endExclusive.getDate() + 7);
    return { kind: 'week', start: currentWeek, endExclusive };
  }
  const endExclusive = currentWeek;
  const start = new Date(endExclusive);
  start.setDate(start.getDate() - 7);
  return { kind: 'week', start, endExclusive };
};

export const periodFromStart = (kind: ReportKind, value: Date): ReportPeriod => {
  const start = kind === 'week' ? startOfWeek(value) : startOfLocalDay(value);
  let endExclusive = new Date(start);
  if (kind === 'week') endExclusive.setDate(endExclusive.getDate() + 7);
  if (kind === 'month') endExclusive = new Date(start.getFullYear(), start.getMonth() + 1, 1, 12);
  if (kind === 'year') endExclusive = new Date(start.getFullYear() + 1, 0, 1, 12);
  if (kind === 'month') start.setDate(1);
  if (kind === 'year') { start.setMonth(0, 1); }
  return { kind, start, endExclusive };
};

export const reportForPeriod = (transactions: Transaction[], period: ReportPeriod): ReportData => {
  const selected = transactions
    .filter((transaction) => !transaction.deleted_at && transaction.category?.type === 'expense')
    .filter((transaction) => {
      const date = new Date(transaction.date);
      return date >= period.start && date < period.endExclusive;
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const total = selected.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const categoryMap = new Map<string, CategoryTotal>();
  for (const item of selected) {
    const id = item.category_id || item.category?.id || 'unknown';
    const current = categoryMap.get(id) ?? { id, name: item.category?.name ?? '未分类', total: 0, count: 0 };
    current.total += Number(item.amount || 0);
    current.count += 1;
    categoryMap.set(id, current);
  }
  const startUtc = Date.UTC(period.start.getFullYear(), period.start.getMonth(), period.start.getDate());
  const endUtc = Date.UTC(period.endExclusive.getFullYear(), period.endExclusive.getMonth(), period.endExclusive.getDate());
  const dayCount = Math.max(1, Math.round((endUtc - startUtc) / 86400000));
  const averageDivisor = period.kind === 'year' ? 12 : dayCount;
  const monthlyTotals = Array.from({ length: 12 }, (_, month) => selected.reduce((sum, item) => {
    const date = new Date(item.date);
    return date.getFullYear() === period.start.getFullYear() && date.getMonth() === month ? sum + Number(item.amount || 0) : sum;
  }, 0));
  return {
    period,
    transactions: selected,
    total,
    average: total / averageDivisor,
    maximum: [...selected].sort((a, b) => Number(b.amount) - Number(a.amount))[0] ?? null,
    categories: [...categoryMap.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
    monthlyTotals,
  };
};

export const formatMoney = (value: number) => `RM ${Number(value || 0).toFixed(2)}`;
export const formatPeriod = (period: ReportPeriod) => {
  const end = new Date(period.endExclusive);
  end.setDate(end.getDate() - 1);
  const startLabel = `${period.start.getFullYear()}年${period.start.getMonth() + 1}月${period.start.getDate()}日`;
  const endLabel = `${end.getFullYear()}年${end.getMonth() + 1}月${end.getDate()}日`;
  return period.kind === 'year'
    ? `${period.start.getFullYear()}年`
    : period.kind === 'month'
      ? `${period.start.getFullYear()}年${period.start.getMonth() + 1}月`
      : `${startLabel} - ${endLabel}`;
};

export const shiftPeriod = (period: ReportPeriod, amount: number): ReportPeriod => {
  const next = new Date(period.start);
  if (period.kind === 'week') next.setDate(next.getDate() + amount * 7);
  if (period.kind === 'month') next.setMonth(next.getMonth() + amount, 1);
  if (period.kind === 'year') next.setFullYear(next.getFullYear() + amount, 0, 1);
  return periodFromStart(period.kind, next);
};

const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const csvCell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;

export const createReportCsv = (report: ReportData) => {
  const rows = [
    ['日期', '项目', '类别', '备注', '金额 (RM)'],
    ...report.transactions.map((item) => [
      dateKey(new Date(item.date)), item.note?.trim() || item.category?.name || '支出', item.category?.name ?? '未分类', item.note ?? '', Number(item.amount || 0).toFixed(2),
    ]),
  ];
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
};

export const createReportHtml = (report: ReportData, options: { categories: boolean; details: boolean; notes: boolean }) => {
  const { period } = report;
  const title = period.kind === 'month' ? '月结单' : '年度报告';
  const periodLabel = formatPeriod(period);
  const categories = report.categories.map((category) => {
    const percent = report.total ? category.total / report.total * 100 : 0;
    const monthly = category.total / (period.kind === 'year' ? 12 : 1);
    return `<tr><td>${escapeHtml(category.name)}</td><td>${percent.toFixed(1)}%</td><td>${formatMoney(monthly)}</td><td>${formatMoney(category.total)}</td></tr>`;
  }).join('');
  const maxMonthly = Math.max(...report.monthlyTotals, 1);
  const peakMonthIndex = report.monthlyTotals.indexOf(Math.max(...report.monthlyTotals));
  const chart = report.monthlyTotals.map((value, index) => `<div class="bar-wrap"><div class="bar-value">${value ? value.toFixed(2) : '0.00'}</div><div class="bar" style="height:${Math.max(4, value / maxMonthly * 100)}%"></div><div class="bar-label">${index + 1}月</div></div>`).join('');
  const categorySection = options.categories ? period.kind === 'year'
    ? `<section><h2>分类汇总</h2><table><thead><tr><th>类别</th><th>占比</th><th>月均 (RM)</th><th>全年 (RM)</th></tr></thead><tbody>${categories || '<tr><td colspan="4">暂无支出记录</td></tr>'}</tbody></table></section>`
    : `<section><h2>分类统计</h2>${report.categories.length ? report.categories.map((item) => `<div class="category"><span>${escapeHtml(item.name)}</span><div class="track"><i style="width:${report.total ? item.total / report.total * 100 : 0}%"></i></div><span class="right">${formatMoney(item.total)} · ${report.total ? (item.total / report.total * 100).toFixed(1) : '0.0'}%</span></div>`).join('') : '<p>暂无支出记录</p>'}</section>` : '';
  const detailsSection = options.details ? `<section><h2>${period.kind === 'year' ? '全年最大 5 笔支出' : '交易明细'}</h2><table><thead><tr><th>日期</th><th>项目</th><th>类别</th>${options.notes ? '<th>备注</th>' : ''}<th class="amount">金额 (RM)</th></tr></thead><tbody>${(period.kind === 'year' ? [...report.transactions].sort((a, b) => Number(b.amount) - Number(a.amount)).slice(0, 5) : report.transactions).map((item) => `<tr><td>${escapeHtml(dateKey(new Date(item.date)).slice(5).replace('-', '/'))}</td><td>${escapeHtml(item.note?.trim() || item.category?.name || '支出')}</td><td>${escapeHtml(item.category?.name ?? '未分类')}</td>${options.notes ? `<td>${escapeHtml(item.note || '—')}</td>` : ''}<td class="amount">${Number(item.amount).toFixed(2)}</td></tr>`).join('') || `<tr><td colspan="${options.notes ? 5 : 4}">暂无支出记录</td></tr>`}</tbody>${period.kind === 'year' ? '' : `<tfoot><tr><td colspan="${options.notes ? 4 : 3}">合计</td><td class="amount">${report.total.toFixed(2)}</td></tr></tfoot>`}</table></section>` : '';
  const annualChart = period.kind === 'year' ? `<section><h2>每月支出 (RM)</h2><div class="chart">${chart}</div></section>` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page{size:A4;margin:14mm}*{box-sizing:border-box}body{font-family:-apple-system,BlinkMacSystemFont,"Arial","Noto Sans CJK SC",sans-serif;color:#183c32;font-size:10px;margin:0}header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #183c32;padding:0 0 12px;margin-bottom:16px}h1{font-size:25px;margin:0 0 4px}h2{font-size:13px;margin:16px 0 8px}.muted{color:#5d6d63}.metrics{display:flex;gap:8px}.metric{flex:1;padding:10px;border-radius:9px;background:#edf3ef}.metric:first-child{background:#183c32;color:white}.metric small{display:block;font-size:8px;margin-bottom:5px}.metric strong{font-size:15px}.category{display:flex;align-items:center;gap:10px;margin:8px 0}.category span:first-child{width:70px}.track{height:7px;background:#edf3ef;flex:1}.track i{display:block;height:100%;background:#477a60}.right{width:125px;text-align:right;color:#5d6d63}.chart{height:180px;display:flex;align-items:flex-end;gap:5px;border-bottom:1px solid #b8c9be}.bar-wrap{height:100%;flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px}.bar-value,.bar-label{font-size:7px}.bar{width:100%;background:#477a60;min-height:4px}table{width:100%;border-collapse:collapse}th{text-align:left;border-bottom:2px solid #183c32;padding:6px 4px}td{border-bottom:1px solid #e3eae5;padding:6px 4px}.amount{text-align:right}tfoot td{font-weight:bold;border-bottom:2px solid #183c32}footer{position:fixed;bottom:0;left:0;right:0;border-top:1px solid #e3eae5;padding-top:7px;color:#5d6d63;font-size:8px}
  </style></head><body><header><div><h1>${title}</h1><div class="muted">Finance e-Statement</div></div><div class="muted">账单期间：${periodLabel}<br>生成日期：${new Date().toLocaleDateString()}</div></header>
  <div class="metrics"><div class="metric"><small>${period.kind === 'year' ? '全年总支出' : '总支出'}</small><strong>${formatMoney(report.total)}</strong></div><div class="metric"><small>交易笔数</small><strong>${report.transactions.length} 笔</strong></div><div class="metric"><small>${period.kind === 'year' ? '月均支出' : '日均支出'}</small><strong>${formatMoney(report.average)}</strong></div><div class="metric"><small>${period.kind === 'year' ? '最高月份支出' : '最大单笔支出'}</small><strong>${period.kind === 'year' ? `${formatMoney(Math.max(...report.monthlyTotals, 0))} · ${peakMonthIndex + 1}月` : formatMoney(Number(report.maximum?.amount ?? 0))}</strong></div></div>
  ${annualChart}${categorySection}${detailsSection}<footer>本报告由 App 根据个人记账记录生成，并非银行结单。 · ${escapeHtml(periodLabel)}</footer></body></html>`;
};
