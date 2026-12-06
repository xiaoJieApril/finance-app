import { useRouter } from 'expo-router';
import { Bell, CheckCheck, ChevronRight } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NavigationMenuButton, NotificationButton, SettingsButton, SyncIndicator } from '../components/ledger';
import { useTransactions } from '../hooks/useTransactions';
import { getLocalReportNotifications, markAllReportNotificationsRead, markReportNotificationRead, ReportNotification, syncReportNotifications } from '../services/reportNotifications';

export default function NotificationsScreen() {
  const router = useRouter();
  const client = useQueryClient();
  const { userId } = useTransactions();
  const inbox = useQuery({ queryKey: ['report-notifications', userId], enabled: Boolean(userId), queryFn: () => getLocalReportNotifications(userId!) });
  const markRead = useMutation({ mutationFn: (id: string) => markReportNotificationRead(userId!, id), onSuccess: (rows) => client.setQueryData(['report-notifications', userId], rows) });
  const markAllRead = useMutation({ mutationFn: () => markAllReportNotificationsRead(userId!), onSuccess: (updated) => client.setQueryData(['report-notifications', userId], updated) });
  React.useEffect(() => {
    if (!userId) return;
    void syncReportNotifications(userId).then((synced) => client.setQueryData(['report-notifications', userId], synced)).catch(() => undefined);
  }, [client, userId]);
  const rows = inbox.data ?? [];
  const open = async (notification: ReportNotification) => {
    await markRead.mutateAsync(notification.id);
    router.push({ pathname: '/reports', params: { type: notification.kind, start: notification.period_start } } as never);
  };
  if (!userId || inbox.isLoading) return <View className="flex-1 items-center justify-center bg-[#F4F7F4]"><ActivityIndicator color="#477A60" /></View>;

  return <SafeAreaView className="flex-1 bg-[#F4F7F4]" edges={['top']}><ScrollView className="flex-1 px-5" contentContainerStyle={{ paddingBottom: 32 }}>
    <View className="flex-row items-center pt-4"><NavigationMenuButton /><View className="ml-3 flex-1"><Text className="text-3xl font-bold tracking-tight text-[#183C32]">通知中心</Text><View className="mt-2"><SyncIndicator /></View></View><NotificationButton /><View className="ml-2"><SettingsButton /></View></View>
    <Text className="mt-1 text-sm text-[#5D6D63]">财务报告准备好时会在这里提醒你</Text>
    <View className="mb-2 mt-5 flex-row items-center justify-between"><Text className="text-sm font-semibold text-[#5D6D63]">{rows.filter((row) => !row.read_at).length ? `${rows.filter((row) => !row.read_at).length} 条未读` : '全部已读'}</Text>{rows.some((row) => !row.read_at) && <TouchableOpacity onPress={() => markAllRead.mutate()} className="flex-row items-center"><CheckCheck size={16} color="#477A60" /><Text className="ml-1 text-xs font-semibold text-[#477A60]">全部标为已读</Text></TouchableOpacity>}</View>
    {rows.length === 0 ? <View className="mt-3 items-center rounded-[24px] border border-[#DCE7E0] bg-white px-6 py-12"><View className="h-14 w-14 items-center justify-center rounded-full bg-[#EAF1EC]"><Bell size={24} color="#477A60" /></View><Text className="mt-4 text-base font-bold text-[#183C32]">还没有通知</Text><Text className="mt-2 text-center text-sm leading-5 text-[#5D6D63]">每周、每月和每年的财务报告准备好后，会出现在这里。</Text></View> : rows.map((row) => <TouchableOpacity key={row.id} onPress={() => void open(row)} className={`mb-3 flex-row items-center rounded-[22px] border p-4 ${row.read_at ? 'border-[#DCE7E0] bg-white' : 'border-[#B8C9BE] bg-[#F1F6F2]'}`}><View className="mr-3 h-11 w-11 items-center justify-center rounded-full bg-[#EAF1EC]"><Bell size={19} color="#477A60" /></View><View className="flex-1 pr-2"><View className="flex-row items-center"><Text className="flex-1 text-sm font-bold text-[#183C32]">{row.title}</Text>{!row.read_at && <View className="ml-2 h-2 w-2 rounded-full bg-[#78A364]" />}</View><Text className="mt-1 text-xs leading-5 text-[#5D6D63]">{row.body}</Text><Text className="mt-1 text-[10px] text-[#87958D]">{row.period_start} 至 {row.period_end}</Text></View><ChevronRight size={18} color="#87958D" /></TouchableOpacity>)}
  </ScrollView></SafeAreaView>;
}
