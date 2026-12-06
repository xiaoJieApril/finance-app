import { BriefcaseBusiness, CarFront, Circle, Coffee, FileBarChart2, HeartPulse, House, Menu, Settings, ShoppingBag, Sparkles, Wallet, X, Bell } from 'lucide-react-native';
import { usePathname, useRouter } from 'expo-router';
import React from 'react';
import { Modal, Pressable, Text, TouchableOpacity, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useSyncStore } from '../store/useSyncStore';
import { Category, Transaction } from '../type';
import { useTransactions } from '../hooks/useTransactions';
import { getLocalReportNotifications } from '../services/reportNotifications';

const palette = {
  ink: '#183C32',
  moss: '#477A60',
  lime: '#D7E979',
  coral: '#B65C51',
  mist: '#DCE7E0',
  muted: '#5D6D63',
};

const CategoryMark = ({ category }: { category?: Category | null }) => {
  const props = { size: 18, color: palette.moss, strokeWidth: 1.8 };
  switch (category?.icon) {
    case 'utensils': return <Coffee {...props} />;
    case 'car': return <CarFront {...props} />;
    case 'shopping-bag': return <ShoppingBag {...props} />;
    case 'home': return <House {...props} />;
    case 'sparkles': return <Sparkles {...props} />;
    case 'heart-pulse': return <HeartPulse {...props} />;
    case 'wallet': return <Wallet {...props} />;
    case 'briefcase': return <BriefcaseBusiness {...props} />;
    default: return <Circle {...props} />;
  }
};

export function SyncIndicator() {
  const status = useSyncStore((state) => state.status);
  const pendingCount = useSyncStore((state) => state.pendingCount);
  if (status === 'syncing') return <Text className="text-xs text-[#477A60]">正在同步</Text>;
  if (status === 'offline') return <Text className="text-xs text-[#B65C51]">{pendingCount > 0 ? `云端暂不可用 · ${pendingCount} 项待同步` : '云端暂不可用'}</Text>;
  if (pendingCount > 0) return <Text className="text-xs text-[#5D6D63]">{pendingCount} 项待同步</Text>;
  return <Text className="text-xs text-[#5D6D63]">已同步</Text>;
}

export function NavigationMenuButton() {
  const router = useRouter();
  const pathname = usePathname();
  const [visible, setVisible] = React.useState(false);
  const navigate = (path: string) => { setVisible(false); if (pathname !== path) router.replace(path as never); };
  return (
    <>
      <TouchableOpacity onPress={() => setVisible(true)} accessibilityRole="button" accessibilityLabel="打开侧边导航" className="h-10 w-10 items-center justify-center rounded-full bg-[#EAF1EC]">
        <Menu size={20} color={palette.ink} />
      </TouchableOpacity>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <View className="flex-1 flex-row bg-black/35">
          <View className="h-full w-[82%] max-w-[340px] bg-[#F4F7F4] px-5 pb-10 pt-14">
            <View className="mb-7 flex-row items-center justify-between">
              <View><Text className="text-2xl font-bold text-[#183C32]">理财账本</Text><Text className="mt-1 text-xs text-[#5D6D63]">导航菜单</Text></View>
              <TouchableOpacity onPress={() => setVisible(false)} className="h-10 w-10 items-center justify-center rounded-full bg-[#EAF1EC]}"><X size={19} color={palette.ink} /></TouchableOpacity>
            </View>
            <DrawerItem icon={<House size={20} color={palette.moss} />} label="回到账本" onPress={() => navigate('/')} />
            <DrawerItem icon={<FileBarChart2 size={20} color={palette.moss} />} label="财务报告" onPress={() => navigate('/reports')} />
            <DrawerItem icon={<Bell size={20} color={palette.moss} />} label="通知中心" onPress={() => navigate('/notifications')} />
            <DrawerItem icon={<Settings size={20} color={palette.moss} />} label="设置" onPress={() => navigate('/settings')} />
          </View>
          <Pressable accessibilityLabel="关闭侧边导航" onPress={() => setVisible(false)} className="flex-1" />
        </View>
      </Modal>
    </>
  );
}

export function SettingsButton() {
  const router = useRouter();
  const pathname = usePathname();
  return <TouchableOpacity onPress={() => { if (pathname !== '/settings') router.replace('/settings' as never); }} accessibilityRole="button" accessibilityLabel="打开设置" className="h-10 w-10 items-center justify-center rounded-full bg-[#EAF1EC]"><Settings size={19} color={palette.ink} /></TouchableOpacity>;
}

export function NotificationButton() {
  const router = useRouter();
  const pathname = usePathname();
  const { userId } = useTransactions();
  const inbox = useQuery({ queryKey: ['report-notifications', userId], enabled: Boolean(userId), queryFn: () => getLocalReportNotifications(userId!) });
  const unreadCount = inbox.data?.filter((row) => !row.read_at).length ?? 0;
  return (
    <TouchableOpacity onPress={() => { if (pathname !== '/notifications') router.replace('/notifications' as never); }} accessibilityRole="button" accessibilityLabel={unreadCount ? `通知，${unreadCount} 条未读` : '通知'} className="relative h-10 w-10 items-center justify-center rounded-full bg-[#EAF1EC]">
      <Bell size={19} color={palette.ink} />
      {unreadCount > 0 && <View className="absolute -right-1 -top-1 min-h-[19px] min-w-[19px] items-center justify-center rounded-full border-2 border-[#F4F7F4] bg-[#B65C51] px-1"><Text className="text-[9px] font-bold text-white">{unreadCount > 99 ? '99+' : unreadCount}</Text></View>}
    </TouchableOpacity>
  );
}

function DrawerItem({ icon, label, onPress }: { icon: React.ReactNode; label: string; onPress: () => void }) {
  return <TouchableOpacity onPress={onPress} className="mb-2 flex-row items-center rounded-2xl bg-white px-4 py-4"><View className="mr-3">{icon}</View><Text className="text-[15px] font-semibold text-[#183C32]">{label}</Text></TouchableOpacity>;
}

export function TransactionRow({ transaction, onPress, showDate = false }: {
  transaction: Transaction;
  onPress?: () => void;
  showDate?: boolean;
}) {
  const hasCategory = Boolean(transaction.category);
  const isIncome = transaction.category?.type === 'income';
  const date = new Date(transaction.date);
  const dateLabel = `${date.getMonth() + 1}月${date.getDate()}日`;
  const subtitle = showDate ? `${dateLabel}${transaction.note ? ` · ${transaction.note}` : ''}` : transaction.note || '无备注';
  const Contents = (
    <View className="flex-row items-center py-3.5">
      <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-[#EAF1EC]">
        <CategoryMark category={transaction.category} />
      </View>
      <View className="min-w-0 flex-1 pr-2">
        <Text className="text-[15px] font-semibold text-[#183C32]" numberOfLines={1}>{transaction.category?.name ?? '未分类'}</Text>
        <Text className="mt-1 text-xs text-[#5D6D63]" numberOfLines={1}>{subtitle}</Text>
      </View>
      <Text className={`text-[15px] font-semibold ${!hasCategory ? 'text-[#183C32]' : isIncome ? 'text-[#477A60]' : 'text-[#B65C51]'}`}>
        {hasCategory ? `${isIncome ? '+' : '−'}RM ` : 'RM '}{transaction.amount.toFixed(2)}
      </Text>
    </View>
  );

  return (
    <View className="ml-2 border-l border-[#DCE7E0] pl-4">
      <View className="absolute -left-[4px] top-[29px] h-2 w-2 rounded-full bg-[#477A60]" />
      {onPress ? <TouchableOpacity onPress={onPress} activeOpacity={0.7}>{Contents}</TouchableOpacity> : Contents}
      <View className="h-px bg-[#E7EEE9]" />
    </View>
  );
}

