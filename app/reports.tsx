import { useLocalSearchParams } from 'expo-router';
import { ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { NavigationMenuButton, NotificationButton, SettingsButton, SyncIndicator } from '../components/ledger';
import { useTransactions } from '../hooks/useTransactions';
import { createReportCsv, createReportHtml, formatMoney, formatPeriod, periodFromStart, previousCompleteWeek, ReportKind, reportForPeriod, shiftPeriod } from '../services/reporting';
import { Transaction } from '../type';

const NO_TRANSACTIONS: Transaction[] = [];
const KINDS: { value: ReportKind; label: string }[] = [{ value: 'week', label: '周报' }, { value: 'month', label: '月报' }, { value: 'year', label: '年报' }];

export default function ReportsScreen() {
  const params = useLocalSearchParams<{ type?: string; start?: string }>();
  const { userId, fetchTransactions } = useTransactions();
  const [kind, setKind] = useState<ReportKind>(params.type === 'month' || params.type === 'year' ? params.type : 'week');
  const [periodStart, setPeriodStart] = useState<Date>(() => {
    if (params.start) { const [year, month, day] = params.start.split('-').map(Number); if (year && month && day) return new Date(year, month - 1, day, 12); }
    return previousCompleteWeek().start;
  });
  const [includeCategories, setIncludeCategories] = useState(true);
  const [includeDetails, setIncludeDetails] = useState(true);
  const [includeNotes, setIncludeNotes] = useState(true);
  const [exporting, setExporting] = useState(false);
  useEffect(() => { if (params.type === 'week' || params.type === 'month' || params.type === 'year') setKind(params.type); }, [params.type]);
  useEffect(() => { if (!params.start) return; const [year, month, day] = params.start.split('-').map(Number); if (year && month && day) setPeriodStart(new Date(year, month - 1, day, 12)); }, [params.start]);
  const transactions = fetchTransactions.data ?? NO_TRANSACTIONS;
  const period = useMemo(() => periodFromStart(kind, periodStart), [kind, periodStart]);
  const report = useMemo(() => reportForPeriod(transactions, period), [transactions, period]);
  const move = (amount: number) => setPeriodStart(shiftPeriod(period, amount).start);

  const exportPdf = async () => {
    setExporting(true);
    try {
      const html = createReportHtml(report, { categories: includeCategories, details: includeDetails, notes: includeNotes });
      if (Platform.OS === 'web') { await Print.printAsync({ html }); return; }
      const { uri } = await Print.printToFileAsync({ html });
      const shareable = await Sharing.isAvailableAsync();
      if (!shareable) throw new Error('此装置目前无法分享文件。');
      const safeDate = `${period.start.getFullYear()}-${String(period.start.getMonth() + 1).padStart(2, '0')}`;
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: `${safeDate} 财务报告` });
    } catch (error) { Alert.alert('无法导出 PDF', error instanceof Error ? error.message : '请稍后重试。'); }
    finally { setExporting(false); }
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const csv = createReportCsv(report);
      const safeDate = `${period.start.getFullYear()}-${String(period.start.getMonth() + 1).padStart(2, '0')}`;
      const filename = `finance-report-${kind}-${safeDate}.csv`;
      if (Platform.OS === 'web') {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click(); URL.revokeObjectURL(url);
      } else {
        const file = new File(Paths.cache, filename); file.create({ overwrite: true }); file.write(csv);
        if (!(await Sharing.isAvailableAsync())) throw new Error('此装置目前无法分享文件。');
        await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: `${safeDate} 财务报告 CSV` });
      }
    } catch (error) { Alert.alert('无法导出 CSV', error instanceof Error ? error.message : '请稍后重试。'); }
    finally { setExporting(false); }
  };

  if (!userId || fetchTransactions.isLoading) return <View className="flex-1 items-center justify-center bg-[#F4F7F4]"><ActivityIndicator color="#477A60" /></View>;

  return <SafeAreaView className="flex-1 bg-[#F4F7F4]" edges={['top']}>
    <ScrollView className="flex-1 px-5" contentContainerStyle={{ paddingBottom: 36 }} showsVerticalScrollIndicator={false}>
      <View className="flex-row items-center pt-4"><NavigationMenuButton /><View className="ml-3 flex-1"><Text className="text-3xl font-bold tracking-tight text-[#183C32]">财务报告</Text><View className="mt-2"><SyncIndicator /></View></View><NotificationButton /><View className="ml-2"><SettingsButton /></View></View>
      <Text className="mt-1 text-sm text-[#5D6D63]">查看支出趋势，导出月度或年度电子对账单</Text>
      <View className="mt-5 flex-row rounded-full bg-[#E7EEE9] p-1">{KINDS.map((item) => <TouchableOpacity key={item.value} onPress={() => { setKind(item.value); setPeriodStart(item.value === 'week' ? previousCompleteWeek().start : item.value === 'month' ? new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12) : new Date(new Date().getFullYear(), 0, 1, 12)); }} className={`flex-1 items-center rounded-full py-2.5 ${kind === item.value ? 'bg-[#183C32]' : ''}`}><Text className={`font-semibold ${kind === item.value ? 'text-white' : 'text-[#5D6D63]'}`}>{item.label}</Text></TouchableOpacity>)}</View>
      <View className="mt-4 rounded-[24px] border border-[#DCE7E0] bg-white p-5">
        <View className="flex-row items-center justify-between"><TouchableOpacity onPress={() => move(-1)} accessibilityLabel="上一期" className="h-10 w-10 items-center justify-center rounded-full bg-[#EAF1EC]"><ChevronLeft size={20} color="#183C32" /></TouchableOpacity><Text className="text-lg font-bold text-[#183C32]">{formatPeriod(period)}</Text><TouchableOpacity onPress={() => move(1)} accessibilityLabel="下一期" className="h-10 w-10 items-center justify-center rounded-full bg-[#EAF1EC]"><ChevronRight size={20} color="#183C32" /></TouchableOpacity></View>
        <View className="mt-5 flex-row"><Metric label={kind === 'year' ? '全年总支出' : '总支出'} value={formatMoney(report.total)} strong /><Metric label="交易笔数" value={`${report.transactions.length} 笔`} /><Metric label={kind === 'year' ? '月均支出' : '日均支出'} value={formatMoney(report.average)} /></View>
        {kind !== 'week' && <View className="mt-2 flex-row"><Metric label={kind === 'year' ? '支出最高月份' : '最大单笔支出'} value={kind === 'year' ? report.total ? `${formatMoney(Math.max(...report.monthlyTotals, 0))} · ${report.monthlyTotals.indexOf(Math.max(...report.monthlyTotals)) + 1}月` : '—' : formatMoney(Number(report.maximum?.amount ?? 0))} /></View>}
        {report.transactions.length === 0 && <Text className="mt-5 rounded-2xl bg-[#F4F7F4] px-4 py-5 text-center text-sm text-[#5D6D63]">这个期间还没有支出记录。</Text>}
      </View>

      {kind === 'year' && <View className="mt-4 rounded-[24px] border border-[#DCE7E0] bg-white p-5"><Text className="text-base font-bold text-[#183C32]">每月支出</Text><View className="mt-4 h-44 flex-row items-end gap-1">{report.monthlyTotals.map((value, index) => { const max = Math.max(...report.monthlyTotals, 1); return <View key={index} className="flex-1 items-center justify-end"><Text className="mb-1 text-[8px] text-[#5D6D63]" numberOfLines={1}>{value ? value.toFixed(0) : ''}</Text><View style={{ height: `${Math.max(value ? 5 : 2, value / max * 100)}%` }} className="w-full rounded-t bg-[#477A60]" /><Text className="mt-1 text-[9px] text-[#5D6D63]">{index + 1}月</Text></View>; })}</View></View>}

      <View className="mt-4 rounded-[24px] border border-[#DCE7E0] bg-white p-5"><Text className="text-base font-bold text-[#183C32]">{kind === 'week' ? '支出分类排行' : kind === 'year' ? '分类年度汇总' : '分类统计'}</Text>
        {report.categories.length ? report.categories.map((item) => <View key={item.id} className="mt-4"><View className="flex-row items-center justify-between"><Text className="text-sm font-semibold text-[#183C32]">{item.name}</Text><Text className="text-sm font-semibold text-[#183C32]">{formatMoney(item.total)} · {report.total ? (item.total / report.total * 100).toFixed(1) : '0.0'}%</Text></View><View className="mt-2 h-2 overflow-hidden rounded-full bg-[#EAF1EC]"><View style={{ width: `${report.total ? item.total / report.total * 100 : 0}%` }} className="h-full rounded-full bg-[#477A60]" /></View>{kind === 'year' && <Text className="mt-1 text-xs text-[#5D6D63]">月均 {formatMoney(item.total / 12)} · {item.count} 笔</Text>}</View>) : <Text className="mt-3 text-sm text-[#87958D]">暂无分类支出</Text>}
      </View>

      {kind === 'week' ? <View className="mt-4 rounded-[24px] border border-[#DCE7E0] bg-white p-5"><Text className="text-base font-bold text-[#183C32]">消费活动</Text>{report.transactions.length ? [...report.transactions].sort((a, b) => Number(b.amount) - Number(a.amount)).map((item) => <View key={item.id} className="flex-row items-center border-b border-[#E7EEE9] py-3"><View className="flex-1 pr-3"><Text className="text-sm font-semibold text-[#183C32]">{item.note?.trim() || item.category?.name || '支出'}</Text><Text className="mt-1 text-xs text-[#5D6D63]">{item.category?.name ?? '未分类'} · {new Date(item.date).toLocaleDateString()}</Text></View><Text className="font-bold text-[#B65C51]">{formatMoney(item.amount)}</Text></View>) : <Text className="mt-3 text-sm text-[#87958D]">暂无消费活动</Text>}</View> : null}
      {kind === 'month' || kind === 'year' ? <View className="mt-4 rounded-[24px] border border-[#DCE7E0] bg-white p-5"><Text className="mb-1 text-base font-bold text-[#183C32]">导出设置</Text><ToggleRow label="分类统计" value={includeCategories} onChange={setIncludeCategories} /><ToggleRow label="交易明细" value={includeDetails} onChange={setIncludeDetails} /><ToggleRow label="显示备注" value={includeNotes} onChange={setIncludeNotes} /><TouchableOpacity onPress={() => void exportPdf()} disabled={exporting} className="mt-4 flex-row items-center justify-center rounded-full bg-[#D7E979] py-4"><FileText size={18} color="#183C32" /><Text className="ml-2 font-bold text-[#183C32]">{exporting ? '正在准备…' : '导出 PDF'}</Text></TouchableOpacity><TouchableOpacity onPress={() => void exportCsv()} disabled={exporting} className="mt-3 flex-row items-center justify-center rounded-full border border-[#477A60] py-3.5"><FileSpreadsheet size={17} color="#477A60" /><Text className="ml-2 font-bold text-[#477A60]">导出 CSV（Excel 可打开）</Text></TouchableOpacity></View> : <View className="mt-4 flex-row items-center rounded-2xl bg-[#EAF1EC] p-4"><Download size={17} color="#477A60" /><Text className="ml-2 flex-1 text-xs leading-5 text-[#5D6D63]">月报和年报可预览后导出为 PDF 或 CSV。</Text></View>}
    </ScrollView>
  </SafeAreaView>;
}

function Metric({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) { return <View className={`mr-2 flex-1 rounded-2xl p-3 ${strong ? 'bg-[#183C32]' : 'bg-[#EDF3EF]'}`}><Text className={`text-[10px] ${strong ? 'text-white' : 'text-[#5D6D63]'}`}>{label}</Text><Text className={`mt-1 text-sm font-bold ${strong ? 'text-[#D7E979]' : 'text-[#183C32]'}`} numberOfLines={1}>{value}</Text></View>; }
function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) { return <TouchableOpacity onPress={() => onChange(!value)} className="flex-row items-center justify-between border-b border-[#E7EEE9] py-3"><Text className="text-sm text-[#183C32]">{label}</Text><View className={`h-6 w-6 items-center justify-center rounded ${value ? 'bg-[#183C32]' : 'border border-[#A9B7AE]'}`}>{value && <Text className="text-sm font-bold text-white">✓</Text>}</View></TouchableOpacity>; }
