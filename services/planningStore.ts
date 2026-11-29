import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

export type PlannedExpense = { id: string; user_id: string; month: string; title: string; amount: number; category_id: string; include_in_summary: boolean; updated_at: string; deleted_at: string | null };
export type PlannedExpenseLink = { id: string; user_id: string; planned_expense_id: string; transaction_id: string; updated_at: string; deleted_at: string | null };
export type FinancialGoal = { user_id: string; kind: 'investment' | 'emergency_fund'; balance: number; target: number | null; updated_at: string };
export type HomeCalculationSettings = { user_id: string; daily_allowance_enabled: boolean; planned_expense_deduction_enabled: boolean; updated_at: string };
export type MonthlySpendingBudget = { user_id: string; month: string; monthly_budget: number; weekday_allowance: number; weekend_allowance: number; updated_at: string };
type Entity = 'planned_expenses' | 'planned_expense_transactions' | 'financial_goals' | 'home_calculation_settings' | 'monthly_spending_budgets';
type Pending = { entity: Entity; id: string; revision: string };
type Snapshot = { version: 1; userId: string; plans: PlannedExpense[]; links: PlannedExpenseLink[]; goals: FinancialGoal[]; homeSettings: HomeCalculationSettings | null; budgets: MonthlySpendingBudget[]; pending: Pending[]; pulledRemote: boolean };
const keyFor = (userId: string) => `finance-planning-v1:${userId}`;
let chain: Promise<unknown> = Promise.resolve();
const serialize = <T,>(task: () => Promise<T>) => { const result = chain.then(task, task); chain = result.catch(() => undefined); return result; };
const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
const now = () => new Date().toISOString();
const empty = (userId: string): Snapshot => ({ version: 1, userId, plans: [], links: [], goals: [], homeSettings: null, budgets: [], pending: [], pulledRemote: false });
async function read(userId: string): Promise<Snapshot> {
  const raw = await AsyncStorage.getItem(keyFor(userId));
  if (!raw) return empty(userId);
  const value = JSON.parse(raw) as Snapshot;
  if (value.version !== 1 || value.userId !== userId) throw new Error('计划数据版本不受支持。');
  return { ...empty(userId), ...value, plans: (value.plans ?? []).map((plan) => ({ ...plan, include_in_summary: plan.include_in_summary ?? false })), links: value.links ?? [], goals: value.goals ?? [], budgets: value.budgets ?? [], pending: value.pending ?? [] };
}
async function write(db: Snapshot) { await AsyncStorage.setItem(keyFor(db.userId), JSON.stringify(db)); }
const mark = (db: Snapshot, entity: Entity, id: string) => { db.pending = db.pending.filter((p) => !(p.entity === entity && p.id === id)); db.pending.push({ entity, id, revision: uuid() }); };
const mutate = (userId: string, task: (db: Snapshot) => void) => serialize(async () => { const db = await read(userId); task(db); await write(db); });

export const getPlanningData = async (userId: string) => serialize(async () => {
  const db = await read(userId);
  if (db.goals.length === 0 && !db.pulledRemote) {
    for (const kind of ['investment', 'emergency_fund'] as const) {
      const goal: FinancialGoal = { user_id: userId, kind, balance: 0, target: null, updated_at: now() };
      db.goals.push(goal); mark(db, 'financial_goals', kind);
    }
    await write(db);
  }
  const homeSettings = db.homeSettings ?? { user_id: userId, daily_allowance_enabled: false, planned_expense_deduction_enabled: false, updated_at: '' };
  return { plans: db.plans.filter((plan) => !plan.deleted_at), links: db.links.filter((link) => !link.deleted_at), goals: db.goals, homeSettings, budgets: db.budgets };
});

export const savePlannedExpense = (userId: string, values: { id?: string; month: string; title: string; amount: number; category_id: string }) => mutate(userId, (db) => {
  const id = values.id ?? uuid(); const timestamp = now();
  const current = db.plans.find((item) => item.id === id);
  const item: PlannedExpense = { ...current, ...values, id, user_id: userId, title: values.title.trim(), include_in_summary: current?.include_in_summary ?? false, updated_at: timestamp, deleted_at: null };
  db.plans = [item, ...db.plans.filter((entry) => entry.id !== id)]; mark(db, 'planned_expenses', id);
});
export const setPlanIncludedInSummary = (userId: string, id: string, included: boolean) => mutate(userId, (db) => {
  const plan = db.plans.find((item) => item.id === id && !item.deleted_at); if (!plan) throw new Error('找不到这个计划。');
  plan.include_in_summary = included; plan.updated_at = now(); mark(db, 'planned_expenses', id);
});
export const deletePlannedExpense = (userId: string, id: string) => mutate(userId, (db) => {
  const timestamp = now(); const plan = db.plans.find((item) => item.id === id); if (!plan) return;
  plan.deleted_at = timestamp; plan.updated_at = timestamp; mark(db, 'planned_expenses', id);
  for (const link of db.links.filter((item) => item.planned_expense_id === id && !item.deleted_at)) { link.deleted_at = timestamp; link.updated_at = timestamp; mark(db, 'planned_expense_transactions', link.id); }
});
export const linkExpenseToPlan = (userId: string, planId: string, transactionId: string) => mutate(userId, (db) => {
  const plan = db.plans.find((item) => item.id === planId && !item.deleted_at); if (!plan) throw new Error('找不到这个计划。');
  const prior = db.links.find((item) => item.transaction_id === transactionId && !item.deleted_at);
  if (prior?.planned_expense_id === planId) return;
  const timestamp = now();
  if (prior) { prior.deleted_at = timestamp; prior.updated_at = timestamp; mark(db, 'planned_expense_transactions', prior.id); }
  const link: PlannedExpenseLink = { id: uuid(), user_id: userId, planned_expense_id: planId, transaction_id: transactionId, updated_at: timestamp, deleted_at: null };
  db.links.unshift(link); mark(db, 'planned_expense_transactions', link.id);
});
export const unlinkExpenseFromPlan = (userId: string, linkId: string) => mutate(userId, (db) => { const link = db.links.find((item) => item.id === linkId); if (link && !link.deleted_at) { link.deleted_at = now(); link.updated_at = link.deleted_at; mark(db, 'planned_expense_transactions', link.id); } });
export const updateFinancialGoal = (userId: string, kind: FinancialGoal['kind'], balance: number, target: number | null) => mutate(userId, (db) => {
  const timestamp = now();
  const goal: FinancialGoal = { user_id: userId, kind, balance, target, updated_at: timestamp };
  db.goals = [goal, ...db.goals.filter((item) => item.kind !== kind)]; mark(db, 'financial_goals', kind);
});

export const updateHomeCalculationSettings = (userId: string, values: Partial<Pick<HomeCalculationSettings, 'daily_allowance_enabled' | 'planned_expense_deduction_enabled'>>) => mutate(userId, (db) => {
  const current = db.homeSettings ?? { user_id: userId, daily_allowance_enabled: false, planned_expense_deduction_enabled: false, updated_at: now() };
  db.homeSettings = { ...current, ...values, user_id: userId, updated_at: now() };
  mark(db, 'home_calculation_settings', userId);
});

export const countMonthDayTypes = (month: string) => {
  const [year, monthNumber] = month.slice(0, 7).split('-').map(Number);
  const dayCount = new Date(year, monthNumber, 0).getDate();
  let weekdays = 0; let weekendDays = 0;
  for (let day = 1; day <= dayCount; day += 1) {
    const dayOfWeek = new Date(year, monthNumber - 1, day, 12).getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) weekendDays += 1;
    else weekdays += 1;
  }
  return { weekdays, weekendDays };
};

export const monthlyAllowanceTotal = (month: string, weekdayAllowance: number, weekendAllowance: number) => {
  const counts = countMonthDayTypes(month);
  return counts.weekdays * weekdayAllowance + counts.weekendDays * weekendAllowance;
};

export const saveMonthlySpendingBudget = (userId: string, values: Omit<MonthlySpendingBudget, 'user_id' | 'updated_at'>) => mutate(userId, (db) => {
  if (![values.monthly_budget, values.weekday_allowance, values.weekend_allowance].every((value) => Number.isFinite(value) && value >= 0)) throw new Error('额度必须是零或正数。');
  const allocated = monthlyAllowanceTotal(values.month, values.weekday_allowance, values.weekend_allowance);
  if (allocated > values.monthly_budget + 0.000001) throw new Error('工作日和周末额度合计不能超过本月总额度。');
  const month = `${values.month.slice(0, 7)}-01`;
  const row: MonthlySpendingBudget = { ...values, month, user_id: userId, updated_at: now() };
  db.budgets = [row, ...db.budgets.filter((item) => item.month.slice(0, 7) !== month.slice(0, 7))];
  mark(db, 'monthly_spending_budgets', month);
});

export const getPlanningPendingCount = async (userId: string) => (await read(userId)).pending.length;
let syncing: Promise<void> | null = null;
export const syncPlanningUser = (userId: string) => {
  if (syncing) return syncing;
  syncing = (async () => {
    let db = await read(userId);
    for (const pending of [...db.pending]) {
      const current = db.pending.find((item) => item.entity === pending.entity && item.id === pending.id);
      if (!current || current.revision !== pending.revision) continue;
      const row = pending.entity === 'planned_expenses' ? db.plans.find((item) => item.id === pending.id)
        : pending.entity === 'planned_expense_transactions' ? db.links.find((item) => item.id === pending.id)
          : pending.entity === 'financial_goals' ? db.goals.find((item) => item.kind === pending.id)
            : pending.entity === 'home_calculation_settings' ? db.homeSettings
              : db.budgets.find((item) => item.month === pending.id);
      if (row) {
        const onConflict = pending.entity === 'financial_goals' ? 'user_id,kind'
          : pending.entity === 'home_calculation_settings' ? 'user_id'
            : pending.entity === 'monthly_spending_budgets' ? 'user_id,month' : 'id';
        const { error } = await supabase.from(pending.entity).upsert(row as never, { onConflict });
        if (error) throw error;
      }
      db = await serialize(async () => { const latest = await read(userId); latest.pending = latest.pending.filter((item) => !(item.entity === pending.entity && item.id === pending.id && item.revision === pending.revision)); await write(latest); return latest; });
    }
    const [plans, links, goals, homeSettings, budgets] = await Promise.all([
      supabase.from('planned_expenses').select('*').eq('user_id', userId),
      supabase.from('planned_expense_transactions').select('*').eq('user_id', userId),
      supabase.from('financial_goals').select('*').eq('user_id', userId),
      supabase.from('home_calculation_settings').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('monthly_spending_budgets').select('*').eq('user_id', userId),
    ]);
    if (plans.error) throw plans.error; if (links.error) throw links.error; if (goals.error) throw goals.error; if (homeSettings.error) throw homeSettings.error; if (budgets.error) throw budgets.error;
    await serialize(async () => {
      const latest = await read(userId); const pendingKeys = new Set(latest.pending.map((item) => `${item.entity}:${item.id}`));
      const merge = <T,>(local: T[], remote: T[], entity: Entity, id: (row: T) => string) => {
        const rows = new Map(local.map((row) => [id(row), row]));
        for (const row of remote) if (!pendingKeys.has(`${entity}:${id(row)}`)) rows.set(id(row), row);
        return [...rows.values()];
      };
      latest.plans = merge(latest.plans, (plans.data ?? []) as PlannedExpense[], 'planned_expenses', (row) => row.id);
      latest.links = merge(latest.links, (links.data ?? []) as PlannedExpenseLink[], 'planned_expense_transactions', (row) => row.id);
      latest.goals = merge(latest.goals, (goals.data ?? []) as FinancialGoal[], 'financial_goals', (row) => row.kind);
      latest.budgets = merge(latest.budgets, (budgets.data ?? []) as MonthlySpendingBudget[], 'monthly_spending_budgets', (row) => row.month);
      if (!pendingKeys.has(`home_calculation_settings:${userId}`) && homeSettings.data) latest.homeSettings = homeSettings.data as HomeCalculationSettings;
      for (const kind of ['investment', 'emergency_fund'] as const) if (!latest.goals.some((goal) => goal.kind === kind)) {
        const goal: FinancialGoal = { user_id: userId, kind, balance: 0, target: null, updated_at: now() }; latest.goals.push(goal); mark(latest, 'financial_goals', kind);
      }
      latest.pulledRemote = true; await write(latest);
    });
  })().catch(() => undefined).finally(() => { syncing = null; });
  return syncing;
};
