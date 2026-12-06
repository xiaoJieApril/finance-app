import { ArrowRight, ChevronLeft, ChevronRight, Plus } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NavigationMenuButton, NotificationButton, SettingsButton, SyncIndicator, TransactionRow } from '../../components/ledger';
import { useTransactions } from '../../hooks/useTransactions';
import { toDateKey } from '../../services/dateUtils';
import { MonthlySpendingBudget, PlannedExpense, PlannedExpenseLink } from '../../services/planningStore';
import { Transaction } from '../../type';

const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
const NO_PLANS: PlannedExpense[] = [];
const NO_LINKS: PlannedExpenseLink[] = [];
const NO_BUDGETS: MonthlySpendingBudget[] = [];
const NO_TRANSACTIONS: Transaction[] = [];
const money = (amount: number) => `RM ${amount.toFixed(2)}`;

export default function LedgerScreen() {
  const router = useRouter();
  const { userId, fetchTransactions, fetchZeroSpendDays, fetchPlanning } = useTransactions();
  const transactions = fetchTransactions.data ?? NO_TRANSACTIONS;
  const plans = fetchPlanning.data?.plans ?? NO_PLANS;
  const planLinks = fetchPlanning.data?.links ?? NO_LINKS;
  const budgets = fetchPlanning.data?.budgets ?? NO_BUDGETS;
  const homeSettings = fetchPlanning.data?.homeSettings;
  const dailyAllowanceEnabled = homeSettings?.daily_allowance_enabled ?? false;
  const planDeductionEnabled = homeSettings?.planned_expense_deduction_enabled ?? false;
  const zeroSpendDates = useMemo(() => new Set((fetchZeroSpendDays.data ?? []).map((day) => day.local_date)), [fetchZeroSpendDays.data]);
  const [displayedMonth, setDisplayedMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12));
  const [selectedDate, setSelectedDate] = useState(() => toDateKey(new Date()));
  const [summaryPeriod, setSummaryPeriod] = useState<'month' | 'year'>('month');
  const [showReleaseNotes, setShowReleaseNotes] = useState(false);
  const year = displayedMonth.getFullYear();
  const month = displayedMonth.getMonth();
  const monthlyTotals = useMemo(() => transactions.reduce((totals, transaction) => {
    const date = new Date(transaction.date);
    if (date.getFullYear() !== year || date.getMonth() !== month) return totals;
    if (transaction.category?.type === 'income') totals.income += transaction.amount;
    if (transaction.category?.type === 'expense') totals.expense += transaction.amount;
    return totals;
  }, { income: 0, expense: 0 }), [transactions, year, month]);
  const yearlyTotals = useMemo(() => transactions.reduce((totals, transaction) => {
    if (new Date(transaction.date).getFullYear() !== year) return totals;
    if (transaction.category?.type === 'income') totals.income += transaction.amount;
    if (transaction.category?.type === 'expense') totals.expense += transaction.amount;
    return totals;
  }, { income: 0, expense: 0 }), [transactions, year]);
  const summaryTotals = summaryPeriod === 'month' ? monthlyTotals : yearlyTotals;
  const actualBalance = summaryTotals.income - summaryTotals.expense;
  const plannedDeduction = useMemo(() => {
    const relevantPlans = plans.filter((plan) => {
      if (!plan.include_in_summary) return false;
      const planDate = new Date(`${plan.month.slice(0, 7)}-01T12:00:00`);
      return planDate.getFullYear() === year && (summaryPeriod === 'year' || planDate.getMonth() === month);
    });
    const transactionById = new Map(transactions.map((transaction) => [transaction.id, transaction]));
    return relevantPlans.reduce((total, plan) => {
      const spent = planLinks.reduce((sum, link) => {
        if (link.planned_expense_id !== plan.id) return sum;
        const transaction = transactionById.get(link.transaction_id);
        return transaction && !transaction.deleted_at && transaction.category?.type === 'expense' ? sum + transaction.amount : sum;
      }, 0);
      return total + Math.max(plan.amount - spent, 0);
    }, 0);
  }, [plans, planLinks, transactions, year, month, summaryPeriod]);
  const plannedBalance = actualBalance - plannedDeduction;
  const appVersion = Constants.expoConfig?.version ?? '1.0.2';

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem('finance-app-dismissed-release-version').then((dismissedVersion) => {
      if (active && dismissedVersion !== appVersion) setShowReleaseNotes(true);
    }).catch(() => { if (active) setShowReleaseNotes(true); });
    return () => { active = false; };
  }, [appVersion]);

  const dismissReleaseNotes = async () => {
    setShowReleaseNotes(false);
    await AsyncStorage.setItem('finance-app-dismissed-release-version', appVersion).catch(() => undefined);
  };
  const calendarWeeks = useMemo(() => makeCalendarWeeks(year, month), [year, month]);

  const expensesByDate = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const transaction of transactions) {
      if (transaction.category?.type !== 'expense') continue;
      const key = toDateKey(new Date(transaction.date));
      totals[key] = (totals[key] ?? 0) + transaction.amount;
    }
    return totals;
  }, [transactions]);
  const today = new Date();
  const todayKey = toDateKey(today);
  const todayMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const todayBudget = budgets.find((item) => item.month.slice(0, 7) === todayMonthKey);
  const todayAllowance = todayBudget ? (today.getDay() === 0 || today.getDay() === 6 ? todayBudget.weekend_allowance : todayBudget.weekday_allowance) : 0;
  const todayExpense = expensesByDate[todayKey] ?? 0;
  const todayRemaining = todayAllowance - todayExpense;

  const selectedTransactions = useMemo(() => transactions
    .filter((transaction) => toDateKey(new Date(transaction.date)) === selectedDate)
    .sort((a, b) => b.date.localeCompare(a.date)), [transactions, selectedDate]);
  const selectedExpense = expensesByDate[selectedDate] ?? 0;
  const selectedDateValue = dateFromKey(selectedDate);
  const dateLabel = `${selectedDateValue.getMonth() + 1}月${selectedDateValue.getDate()}日 星期${weekdays[selectedDateValue.getDay()]}`;

  const moveMonth = (amount: number) => {
    const nextMonth = new Date(year, month + amount, 1, 12);
    setDisplayedMonth(nextMonth);
    setSelectedDate(toDateKey(nextMonth));
  };

  if (!userId || fetchTransactions.isLoading) {
    return <View className="flex-1 items-center justify-center bg-[#F4F7F4]"><ActivityIndicator color="#477A60" /></View>;
  }

  return (
    <SafeAreaView className="flex-1 bg-[#F4F7F4]" edges={['top']}>
      <ScrollView className="flex-1 px-5" contentContainerStyle={{ paddingBottom: 30 }} showsVerticalScrollIndicator={false}>
        <View className="flex-row items-center pt-4">
          <NavigationMenuButton />
          <View className="ml-3 flex-1">
            <Text className="text-3xl font-bold tracking-tight text-[#183C32]">我的账本</Text>
            <View className="mt-2"><SyncIndicator /></View>
          </View>
          <NotificationButton />
          <View className="ml-2"><SettingsButton /></View>
        </View>

        <View className="mt-5 rounded-[22px] border border-[#DCE7E0] bg-white px-4 py-4">
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="text-sm font-bold text-[#183C32]">{summaryPeriod === 'month' ? `${year}年${month + 1}月` : `${year}年`}收支汇总</Text>
            <View className="flex-row rounded-full bg-[#EAF1EC] p-0.5">
              {(['month', 'year'] as const).map((period) => <TouchableOpacity key={period} onPress={() => setSummaryPeriod(period)} className={`rounded-full px-3 py-1.5 ${summaryPeriod === period ? 'bg-[#183C32]' : ''}`}><Text className={`text-[10px] font-semibold ${summaryPeriod === period ? 'text-white' : 'text-[#5D6D63]'}`}>{period === 'month' ? '月' : '年'}</Text></TouchableOpacity>)}
            </View>
          </View>
          <View className="flex-row">
            <View className="flex-1 pr-2">
              <Text className="text-[10px] font-medium text-[#5D6D63]">总收入</Text>
              <Text className="mt-1 text-sm font-bold text-[#477A60]" numberOfLines={1}>RM {summaryTotals.income.toFixed(2)}</Text>
            </View>
            <View className="flex-1 px-2">
              <Text className="text-[10px] font-medium text-[#5D6D63]">总支出</Text>
              <Text className="mt-1 text-sm font-bold text-[#B65C51]" numberOfLines={1}>RM {summaryTotals.expense.toFixed(2)}</Text>
            </View>
            <View className="flex-1 pl-2">
              <Text className="text-[10px] font-medium text-[#5D6D63]">结余</Text>
              <Text className="mt-1 text-sm font-bold text-[#183C32]" numberOfLines={1}>{money(actualBalance)}</Text>
            </View>
          </View>
          {planDeductionEnabled && (
            <View className="mt-4 flex-row items-center justify-between border-t border-[#E7EEE9] pt-3">
              <View>
                <Text className="text-[10px] font-medium text-[#5D6D63]">已扣勾选计划</Text>
                <Text className="mt-1 text-xs font-semibold text-[#B65C51]">−{money(plannedDeduction)}</Text>
              </View>
              <View className="items-end">
                <Text className="text-[10px] font-medium text-[#5D6D63]">计划后结余</Text>
                <Text className={`mt-1 text-sm font-bold ${plannedBalance < 0 ? 'text-[#B65C51]' : 'text-[#477A60]'}`}>{money(plannedBalance)}</Text>
              </View>
            </View>
          )}
        </View>

        {dailyAllowanceEnabled && (
          <TouchableOpacity onPress={() => router.push('/settings' as never)} activeOpacity={0.9} className="mt-3 rounded-[22px] border border-[#DCE7E0] bg-white px-4 py-4">
            <View className="mb-3 flex-row items-center justify-between">
              <View>
                <Text className="text-sm font-bold text-[#183C32]">今日可花</Text>
                <Text className="mt-1 text-[10px] text-[#5D6D63]">{today.getDay() === 0 || today.getDay() === 6 ? '周末额度' : '工作日额度'} · {today.getMonth() + 1}月{today.getDate()}日</Text>
              </View>
              <Text className={`text-xl font-bold ${todayRemaining < 0 ? 'text-[#B65C51]' : 'text-[#477A60]'}`} numberOfLines={1}>{money(todayRemaining)}</Text>
            </View>
            {todayBudget ? (
              <View className="flex-row border-t border-[#E7EEE9] pt-3">
                <View className="flex-1"><Text className="text-[10px] text-[#5D6D63]">今日额度</Text><Text className="mt-1 text-xs font-bold text-[#183C32]">{money(todayAllowance)}</Text></View>
                <View className="flex-1"><Text className="text-[10px] text-[#5D6D63]">今日支出</Text><Text className="mt-1 text-xs font-bold text-[#B65C51]">{money(todayExpense)}</Text></View>
                <View className="flex-1 items-end"><Text className="text-[10px] text-[#5D6D63]">{todayRemaining < 0 ? '超出额度' : '剩余可花'}</Text><Text className={`mt-1 text-xs font-bold ${todayRemaining < 0 ? 'text-[#B65C51]' : 'text-[#477A60]'}`}>{money(Math.abs(todayRemaining))}</Text></View>
              </View>
            ) : <Text className="border-t border-[#E7EEE9] pt-3 text-xs font-semibold text-[#477A60]">还没有设置本月额度 · 点此设置</Text>}
          </TouchableOpacity>
        )}

        <View className="mt-6 rounded-[24px] border border-[#DCE7E0] bg-white px-3 pb-3 pt-4">
          <View className="mb-3 flex-row items-center justify-between px-1">
            <View>
              <Text className="text-base font-bold text-[#183C32]">{year}年{month + 1}月</Text>
              <Text className="mt-1 text-[10px] font-medium text-[#B65C51]">日支出金额（RM）</Text>
            </View>
            <View className="flex-row gap-2">
              <TouchableOpacity onPress={() => moveMonth(-1)} className="h-9 w-9 items-center justify-center rounded-full bg-[#F0F5F1]" accessibilityLabel="上个月">
                <ChevronLeft size={18} color="#183C32" />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => moveMonth(1)} className="h-9 w-9 items-center justify-center rounded-full bg-[#F0F5F1]" accessibilityLabel="下个月">
                <ChevronRight size={18} color="#183C32" />
              </TouchableOpacity>
            </View>
          </View>

          <View className="mb-1 flex-row">
            {weekdays.map((day) => <Text key={day} className="flex-1 py-2 text-center text-xs font-semibold text-[#5D6D63]">{day}</Text>)}
          </View>
          {calendarWeeks.map((week, weekIndex) => (
            <View key={weekIndex} className="flex-row">
              {week.map((day, dayIndex) => {
                if (!day) return <View key={`empty-${dayIndex}`} className="h-[54px] flex-1" />;
                const dayKey = toDateKey(new Date(year, month, day, 12));
                const isSelected = dayKey === selectedDate;
                const isToday = dayKey === todayKey;
                const expense = expensesByDate[dayKey] ?? 0;
                const zeroSpend = zeroSpendDates.has(dayKey);
                return (
                  <TouchableOpacity
                    key={dayKey}
                    onPress={() => setSelectedDate(dayKey)}
                    className={`h-[54px] flex-1 items-center justify-center rounded-xl ${isSelected ? 'bg-[#183C32]' : isToday ? 'bg-[#EAF1EC]' : ''}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${year}年${month + 1}月${day}日，${zeroSpend ? '零消费日' : `支出 RM ${expense.toFixed(2)}`}`}
                    accessibilityState={{ selected: isSelected }}
                  >
                    <Text className={`text-xs font-semibold ${isSelected ? 'text-white' : isToday ? 'text-[#477A60]' : 'text-[#183C32]'}`}>{day}</Text>
                    {zeroSpend ? (
                      <Text className={`mt-1 text-[9px] font-bold ${isSelected ? 'text-[#D7E979]' : 'text-[#477A60]'}`}>零消费</Text>
                    ) : expense > 0 ? (
                      <Text className={`mt-1 text-[9px] font-semibold ${isSelected ? 'text-[#D7E979]' : 'text-[#B65C51]'}`} numberOfLines={1}>
                        {compactAmount(expense)}
                      </Text>
                    ) : <View className="mt-1 h-[11px]" />}
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>

        <View className="mb-2 mt-7 flex-row items-end justify-between">
          <View>
            <Text className="text-xs font-semibold text-[#5D6D63]">{dateLabel} · {zeroSpendDates.has(selectedDate) ? '零消费日' : '当天消费'}</Text>
            <Text className="mt-1 text-2xl font-bold text-[#183C32]">RM {selectedExpense.toFixed(2)}</Text>
          </View>
          {transactions.length > 0 && (
            <TouchableOpacity onPress={() => router.push('/history')} className="mb-1 flex-row items-center">
              <Text className="mr-1 text-sm font-semibold text-[#477A60]">历史记录</Text>
              <ArrowRight size={15} color="#477A60" />
            </TouchableOpacity>
          )}
        </View>

        <View className="mb-1 mt-4 flex-row items-center justify-between">
          <Text className="text-lg font-bold text-[#183C32]">当天交易</Text>
          <Text className="text-xs text-[#5D6D63]">{selectedTransactions.length} 笔</Text>
        </View>
        {selectedTransactions.length > 0 ? selectedTransactions.map((transaction) => (
          <TransactionRow
            key={transaction.id}
            transaction={transaction}
            onPress={() => router.push({ pathname: '/add_transaction', params: { id: transaction.id } })}
          />
        )) : (
          <View className="border-y border-[#DCE7E0] py-6">
            <Text className="text-sm text-[#5D6D63]">{zeroSpendDates.has(selectedDate) ? '这一天已标记为零消费日。' : '这一天没有交易记录。'}</Text>
            <TouchableOpacity onPress={() => router.push('/add_transaction')} className="mt-4 flex-row items-center self-start rounded-full bg-[#D7E979] px-4 py-2.5">
              <Plus size={16} color="#183C32" />
              <Text className="ml-1.5 text-sm font-semibold text-[#183C32]">记一笔</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
      <Modal visible={showReleaseNotes} transparent animationType="fade" onRequestClose={dismissReleaseNotes}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full rounded-[24px] bg-white p-6">
            <Text className="text-xs font-bold tracking-widest text-[#477A60]">VERSION {appVersion}</Text>
            <Text className="mb-4 mt-2 text-2xl font-bold text-[#183C32]">本次更新</Text>
            <Text className="mb-2 text-sm leading-6 text-[#5D6D63]">• 新增月度与年度收支汇总切换</Text>
            <Text className="mb-2 text-sm leading-6 text-[#5D6D63]">• 新建交易时会重置表单，避免沿用上次输入</Text>
            <Text className="mb-6 text-sm leading-6 text-[#5D6D63]">• 优化主页体验</Text>
            <TouchableOpacity onPress={dismissReleaseNotes} className="items-center rounded-full bg-[#183C32] py-3.5"><Text className="font-bold text-white">知道了</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function makeCalendarWeeks(year: number, month: number) {
  const days: Array<number | null> = Array.from({ length: new Date(year, month, 1).getDay() }, () => null);
  const dayCount = new Date(year, month + 1, 0).getDate();
  for (let day = 1; day <= dayCount; day += 1) days.push(day);
  while (days.length % 7 !== 0) days.push(null);
  const weeks: Array<Array<number | null>> = [];
  for (let index = 0; index < days.length; index += 7) weeks.push(days.slice(index, index + 7));
  return weeks;
}

function dateFromKey(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function compactAmount(amount: number) {
  if (amount >= 10000) return `${(amount / 1000).toFixed(0)}k`;
  return Number(amount.toFixed(1)).toString();
}
