import { ChevronLeft, ChevronRight, ShieldCheck, Wallet } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NavigationActions, SyncIndicator } from '../components/ledger';
import { useTransactions } from '../hooks/useTransactions';
import { countMonthDayTypes, monthlyAllowanceTotal, MonthlySpendingBudget } from '../services/planningStore';

const NO_BUDGETS: MonthlySpendingBudget[] = [];
const toMonthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
const money = (amount: number) => `RM ${amount.toFixed(2)}`;

export default function SettingsScreen() {
  const router = useRouter();
  const { userId, fetchZeroSpendSettings, fetchPlanning, toggleZeroSpend, updateHomeSettings, updateMonthlyBudget } = useTransactions();
  const [selectedMonth, setSelectedMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12));
  const [monthlyBudgetInput, setMonthlyBudgetInput] = useState('');
  const [weekdayAllowanceInput, setWeekdayAllowanceInput] = useState('');
  const [weekendAllowanceInput, setWeekendAllowanceInput] = useState('');
  const [budgetError, setBudgetError] = useState('');
  const enabledZeroSpend = fetchZeroSpendSettings.data?.enabled ?? false;
  const homeSettings = fetchPlanning.data?.homeSettings;
  const dailyAllowanceEnabled = homeSettings?.daily_allowance_enabled ?? false;
  const planDeductionEnabled = homeSettings?.planned_expense_deduction_enabled ?? false;
  const budgets = fetchPlanning.data?.budgets ?? NO_BUDGETS;
  const selectedMonthKey = toMonthKey(selectedMonth);
  const monthDayTypes = useMemo(() => countMonthDayTypes(selectedMonthKey), [selectedMonthKey]);

  useEffect(() => {
    const current = budgets.find((budget) => budget.month.slice(0, 7) === selectedMonthKey.slice(0, 7));
    const previous = budgets
      .filter((budget) => budget.month.slice(0, 7) < selectedMonthKey.slice(0, 7))
      .sort((a, b) => b.month.localeCompare(a.month))[0];
    const defaults = current ?? previous;
    setMonthlyBudgetInput(defaults ? String(defaults.monthly_budget) : '0');
    setWeekdayAllowanceInput(defaults ? String(defaults.weekday_allowance) : '0');
    setWeekendAllowanceInput(defaults ? String(defaults.weekend_allowance) : '0');
    setBudgetError('');
  }, [budgets, selectedMonthKey]);

  const parseMoney = (value: string) => Number(value.trim().replace(',', '.'));
  const monthlyBudget = parseMoney(monthlyBudgetInput);
  const weekdayAllowance = parseMoney(weekdayAllowanceInput);
  const weekendAllowance = parseMoney(weekendAllowanceInput);
  const allocatedTotal = Number.isFinite(weekdayAllowance) && Number.isFinite(weekendAllowance)
    ? monthlyAllowanceTotal(selectedMonthKey, weekdayAllowance, weekendAllowance)
    : 0;
  const exceedsMonthlyBudget = Number.isFinite(monthlyBudget) && allocatedTotal > monthlyBudget + 0.000001;

  const saveBudget = async () => {
    if (![monthlyBudget, weekdayAllowance, weekendAllowance].every((value) => Number.isFinite(value) && value >= 0)) {
      setBudgetError('额度必须是零或正数。');
      return;
    }
    if (exceedsMonthlyBudget) {
      setBudgetError(`按${monthDayTypes.weekdays}个工作日和${monthDayTypes.weekendDays}个周末日计算，日额度合计 ${money(allocatedTotal)}，超过月度额度 ${money(monthlyBudget)}。`);
      return;
    }
    setBudgetError('');
    try {
      await updateMonthlyBudget.mutateAsync({ month: selectedMonthKey, monthly_budget: monthlyBudget, weekday_allowance: weekdayAllowance, weekend_allowance: weekendAllowance });
      Alert.alert('已保存', `${selectedMonth.getFullYear()}年${selectedMonth.getMonth() + 1}月的额度已保存。`);
    } catch (error) {
      setBudgetError(error instanceof Error ? error.message : '额度暂未保存，请稍后重试。');
    }
  };

  if (!userId || fetchZeroSpendSettings.isLoading || fetchPlanning.isLoading) {
    return <View className="flex-1 items-center justify-center bg-[#F4F7F4]"><ActivityIndicator color="#477A60" /></View>;
  }

  return (
    <SafeAreaView className="flex-1 bg-[#F4F7F4]" edges={['top']}>
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <View className="flex-row items-center px-5 pb-3 pt-4">
            <TouchableOpacity onPress={() => router.back()} className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-[#EAF1EC]" accessibilityLabel="返回">
              <ChevronLeft size={22} color="#183C32" />
            </TouchableOpacity>
            <View className="flex-1">
              <Text className="text-2xl font-bold text-[#183C32]">设置</Text>
              <View className="mt-1"><SyncIndicator /></View>
            </View>
            <NavigationActions />
          </View>

          <View className="mx-5 mt-3 rounded-[24px] border border-[#DCE7E0] bg-white p-5">
            <View className="flex-row items-center">
              <View className="mr-3 h-11 w-11 items-center justify-center rounded-full bg-[#EAF1EC]"><Wallet size={21} color="#477A60" /></View>
              <View className="flex-1 pr-2">
                <Text className="text-base font-bold text-[#183C32]">今日可花</Text>
                <Text className="mt-1 text-xs leading-5 text-[#5D6D63]">按工作日和周末额度计算，并扣除当天实际支出。</Text>
              </View>
              <Switch
                value={dailyAllowanceEnabled}
                onValueChange={(value) => updateHomeSettings.mutate({ daily_allowance_enabled: value })}
                disabled={updateHomeSettings.isPending}
                trackColor={{ false: '#DCE7E0', true: '#A7C7AE' }}
                thumbColor={dailyAllowanceEnabled ? '#477A60' : '#FFFFFF'}
                accessibilityLabel="开启今日可花额度"
              />
            </View>
          </View>

          <View className="mx-5 mt-3 rounded-[24px] border border-[#DCE7E0] bg-white p-5">
            <View className="flex-row items-center">
              <View className="mr-3 h-11 w-11 items-center justify-center rounded-full bg-[#EAF1EC]"><ShieldCheck size={21} color="#477A60" /></View>
              <View className="flex-1 pr-2">
                <Text className="text-base font-bold text-[#183C32]">计划后结余</Text>
                <Text className="mt-1 text-xs leading-5 text-[#5D6D63]">主页并列显示实际结余与扣除已勾选计划后的结余。</Text>
              </View>
              <Switch
                value={planDeductionEnabled}
                onValueChange={(value) => updateHomeSettings.mutate({ planned_expense_deduction_enabled: value })}
                disabled={updateHomeSettings.isPending}
                trackColor={{ false: '#DCE7E0', true: '#A7C7AE' }}
                thumbColor={planDeductionEnabled ? '#477A60' : '#FFFFFF'}
                accessibilityLabel="开启计划后结余"
              />
            </View>
          </View>
          {updateHomeSettings.isError && <Text className="mx-5 mt-2 text-sm text-[#B65C51]">显示设置暂未同步，请稍后重试。</Text>}

          <View className="mx-5 mt-5 rounded-[24px] border border-[#DCE7E0] bg-white p-5">
            <View className="flex-row items-center justify-between">
              <View>
                <Text className="text-base font-bold text-[#183C32]">月度与每日额度</Text>
                <Text className="mt-1 text-xs text-[#5D6D63]">新月份默认沿用最近一次已设额度</Text>
              </View>
              <View className="flex-row">
                <TouchableOpacity onPress={() => setSelectedMonth(new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() - 1, 1, 12))} className="mr-2 h-9 w-9 items-center justify-center rounded-full bg-[#EAF1EC]" accessibilityLabel="上个月额度"><ChevronLeft size={18} color="#183C32" /></TouchableOpacity>
                <TouchableOpacity onPress={() => setSelectedMonth(new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 1, 12))} className="h-9 w-9 items-center justify-center rounded-full bg-[#EAF1EC]" accessibilityLabel="下个月额度"><ChevronRight size={18} color="#183C32" /></TouchableOpacity>
              </View>
            </View>
            <Text className="mb-4 mt-4 text-sm font-semibold text-[#477A60]">{selectedMonth.getFullYear()}年{selectedMonth.getMonth() + 1}月</Text>

            <MoneyField label="本月总额度（RM）" value={monthlyBudgetInput} onChangeText={setMonthlyBudgetInput} />
            <MoneyField label={`工作日每日额度 · ${monthDayTypes.weekdays}天（RM）`} value={weekdayAllowanceInput} onChangeText={setWeekdayAllowanceInput} />
            <MoneyField label={`周末每日额度 · ${monthDayTypes.weekendDays}天（RM）`} value={weekendAllowanceInput} onChangeText={setWeekendAllowanceInput} />

            <View className="mt-3 rounded-2xl bg-[#F0F5F1] p-3.5">
              <View className="flex-row justify-between"><Text className="text-xs text-[#5D6D63]">日额度合计</Text><Text className={`text-xs font-bold ${exceedsMonthlyBudget ? 'text-[#B65C51]' : 'text-[#183C32]'}`}>{money(allocatedTotal)}</Text></View>
              <View className="mt-2 flex-row justify-between"><Text className="text-xs text-[#5D6D63]">月度未分配额度</Text><Text className="text-xs font-semibold text-[#477A60]">{money(Math.max(0, monthlyBudget - allocatedTotal))}</Text></View>
            </View>
            {!!budgetError && <Text className="mt-3 text-xs leading-5 text-[#B65C51]">{budgetError}</Text>}
            <TouchableOpacity onPress={() => void saveBudget()} disabled={updateMonthlyBudget.isPending} className={`mt-4 items-center rounded-full py-3.5 ${updateMonthlyBudget.isPending ? 'bg-[#87958D]' : 'bg-[#183C32]'}`}>
              <Text className="font-bold text-white">{updateMonthlyBudget.isPending ? '正在保存…' : '保存本月额度'}</Text>
            </TouchableOpacity>
          </View>

          <View className="mx-5 mt-5 rounded-[24px] border border-[#DCE7E0] bg-white p-5">
            <View className="flex-row items-center">
              <View className="mr-3 h-11 w-11 items-center justify-center rounded-full bg-[#EAF1EC]"><ShieldCheck size={21} color="#477A60" /></View>
              <View className="flex-1 pr-2">
                <Text className="text-base font-bold text-[#183C32]">自动记录零消费日</Text>
                <Text className="mt-1 text-xs leading-5 text-[#5D6D63]">一整天没有任何收支时，自动标记为零消费日。</Text>
              </View>
              <Switch
                value={enabledZeroSpend}
                onValueChange={(value) => toggleZeroSpend.mutate(value)}
                disabled={toggleZeroSpend.isPending}
                trackColor={{ false: '#DCE7E0', true: '#A7C7AE' }}
                thumbColor={enabledZeroSpend ? '#477A60' : '#FFFFFF'}
                accessibilityLabel="自动记录零消费日"
              />
            </View>
            <View className="mt-4 border-t border-[#E7EEE9] pt-4">
              <Text className="text-xs leading-5 text-[#5D6D63]">系统会在跨日后检查，并在下次打开应用时补齐漏掉的日期。后台执行时间由手机系统决定，不保证恰好在午夜。</Text>
            </View>
          </View>
          {toggleZeroSpend.isError && <Text className="mx-5 mt-3 text-sm text-[#B65C51]">设置暂未保存，请检查网络后重试。</Text>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function MoneyField({ label, value, onChangeText }: { label: string; value: string; onChangeText: (value: string) => void }) {
  return (
    <View className="mb-3">
      <Text className="mb-1 text-xs font-medium text-[#5D6D63]">{label}</Text>
      <TextInput value={value} onChangeText={onChangeText} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor="#87958D" className="rounded-xl border border-[#DCE7E0] bg-[#FAFCFA] px-3.5 py-3 text-base text-[#183C32]" />
    </View>
  );
}
