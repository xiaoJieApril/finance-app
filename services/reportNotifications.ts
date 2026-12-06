import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { supabase } from './supabase';
import { dateKey, ReportKind, startOfWeek } from './reporting';

export type ReportNotification = {
  id: string;
  user_id: string;
  kind: ReportKind;
  period_start: string;
  period_end: string;
  title: string;
  body: string;
  created_at: string;
  read_at: string | null;
};

const keyFor = (userId: string) => `finance-report-notifications-v1:${userId}`;
const loadLocal = async (userId: string): Promise<ReportNotification[]> => {
  const raw = await AsyncStorage.getItem(keyFor(userId));
  if (!raw) return [];
  try { const value = JSON.parse(raw); return Array.isArray(value) ? value : []; }
  catch { return []; }
};
const saveLocal = (userId: string, rows: ReportNotification[]) => AsyncStorage.setItem(keyFor(userId), JSON.stringify(rows));
const makeId = (userId: string, kind: ReportKind, start: string) => {
  const input = `report:${userId}:${kind}:${start}`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) hash = Math.imul(hash ^ input.charCodeAt(i), 16777619);
  return `report-${kind}-${(hash >>> 0).toString(16).padStart(8, '0')}-${start}`;
};

const previousMonthStart = (date: Date) => new Date(date.getFullYear(), date.getMonth() - 1, 1, 12);
const dueRows = (now: Date): ReportNotification[] => {
  const output: ReportNotification[] = [];
  const thisWeekStart = startOfWeek(now);
  const latestSunday = new Date(thisWeekStart);
  latestSunday.setDate(latestSunday.getDate() - 1);
  if (now.getDay() === 0 && now.getHours() >= 12) latestSunday.setDate(latestSunday.getDate() + 7);
  const weekStart = new Date(latestSunday);
  weekStart.setDate(weekStart.getDate() - 6);
  const weekEnd = new Date(latestSunday);
  weekEnd.setDate(weekEnd.getDate() + 1);
  const releaseWeek = latestSunday;
  const monthRelease = new Date(now.getFullYear(), now.getMonth(), 1, 12);
  if (now.getDate() === 1 && now.getHours() < 12) monthRelease.setMonth(monthRelease.getMonth() - 1);
  const monthStart = previousMonthStart(monthRelease);
  const yearRelease = new Date(now.getFullYear(), 0, 1, 12);
  if (now.getMonth() === 0 && now.getDate() === 1 && now.getHours() < 12) yearRelease.setFullYear(yearRelease.getFullYear() - 1);
  const yearStart = new Date(yearRelease.getFullYear() - 1, 0, 1, 12);
  const created = now.toISOString();
  const add = (kind: ReportKind, start: Date, endExclusive: Date, title: string, body: string) => {
    const end = new Date(endExclusive);
    end.setDate(end.getDate() - 1);
    output.push({
      id: makeId('', kind, dateKey(start)), user_id: '', kind, period_start: dateKey(start), period_end: dateKey(end),
      title, body, created_at: created, read_at: null,
    });
  };
  // The Sunday notice covers the last complete Monday-to-Sunday week.
  add('week', weekStart, weekEnd, '每周财务报告已出炉', '上周的支出分类与消费活动已整理好，点此查看。');
  add('month', monthStart, new Date(monthRelease.getFullYear(), monthRelease.getMonth(), 1, 12), '每月财务报告已准备好', `${monthStart.getFullYear()}年${monthStart.getMonth() + 1}月电子对账单已准备好。`);
  add('year', yearStart, new Date(yearRelease.getFullYear(), 0, 1, 12), '年度财务报告已准备好', `${yearStart.getFullYear()}年度电子对账单已准备好。`);
  // Only create a report when its release date/time has passed. Reconcile the
  // latest completed period on resume; stable IDs make repeated resumes safe.
  return output.filter((row) => {
    if (row.kind === 'week') return now >= new Date(releaseWeek.getFullYear(), releaseWeek.getMonth(), releaseWeek.getDate(), 12);
    if (row.kind === 'month') return now >= monthRelease;
    return now >= yearRelease;
  });
};

const mergeRows = (local: ReportNotification[], remote: ReportNotification[]) => {
  const merged = new Map<string, ReportNotification>();
  for (const row of [...remote, ...local]) {
    const existing = merged.get(row.id);
    merged.set(row.id, existing ? { ...existing, ...row, read_at: existing.read_at && row.read_at ? (existing.read_at > row.read_at ? existing.read_at : row.read_at) : existing.read_at ?? row.read_at } : row);
  }
  return [...merged.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
};

export const getLocalReportNotifications = async (userId: string, now = new Date()) => {
  const local = (await loadLocal(userId)).map((row) => ({ ...row, user_id: userId }));
  const generated = dueRows(now).map((row) => ({ ...row, id: makeId(userId, row.kind, row.period_start), user_id: userId }));
  const rows = mergeRows(local, generated);
  await saveLocal(userId, rows);
  return rows;
};

export const syncReportNotifications = async (userId: string, now = new Date()) => {
  let rows = await getLocalReportNotifications(userId, now);
  try {
    const result = await supabase.from('financial_report_notifications').select('*').eq('user_id', userId);
    if (result.error) throw result.error;
    rows = mergeRows(rows, (result.data ?? []) as ReportNotification[]);
  } catch { /* Keep local inbox available until the schema or network is ready. */ }
  await saveLocal(userId, rows);
  try {
    const result = await supabase.from('financial_report_notifications').upsert(rows, { onConflict: 'id' });
    if (result.error) throw result.error;
  } catch { /* Rows are retained locally and retried the next time the inbox syncs. */ }
  return rows;
};

export const markReportNotificationRead = async (userId: string, id: string) => {
  const rows = await loadLocal(userId);
  const readAt = new Date().toISOString();
  const updated = rows.map((row) => row.id === id ? { ...row, read_at: row.read_at ?? readAt } : row);
  await saveLocal(userId, updated);
  const row = updated.find((item) => item.id === id);
  if (row) {
    try { await supabase.from('financial_report_notifications').upsert(row, { onConflict: 'id' }); } catch { /* Retry on next inbox sync. */ }
  }
  return updated;
};

export const markAllReportNotificationsRead = async (userId: string) => {
  const rows = await loadLocal(userId);
  const readAt = new Date().toISOString();
  const updated = rows.map((row) => row.read_at ? row : { ...row, read_at: readAt });
  await saveLocal(userId, updated);
  try {
    const result = await supabase.from('financial_report_notifications').upsert(updated, { onConflict: 'id' });
    if (result.error) throw result.error;
  } catch { /* Retry on next inbox sync. */ }
  return updated;
};

export const requestAndScheduleReportNotifications = async () => {
  if (Platform.OS === 'web') return false;
  try {
    await Notifications.setNotificationChannelAsync('financial-reports', {
      name: '财务报告', importance: Notifications.AndroidImportance.DEFAULT,
    });
    let permissions = await Notifications.getPermissionsAsync();
    if (permissions.status !== 'granted' && permissions.canAskAgain) permissions = await Notifications.requestPermissionsAsync();
    if (permissions.status !== 'granted') return false;
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    const known = new Set(existing.map((item) => item.identifier));
    const schedule = async (identifier: string, kind: ReportKind, title: string, body: string, trigger: Notifications.NotificationTriggerInput) => {
      if (!known.has(identifier)) await Notifications.scheduleNotificationAsync({ identifier, content: { title, body, data: { reportKind: kind } }, trigger });
    };
    await schedule('finance-report-weekly', 'week', '每周财务报告已出炉', '上周的支出分类与消费活动已整理好。', {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: 1, hour: 12, minute: 0,
    });
    await schedule('finance-report-monthly', 'month', '每月财务报告已准备好', '上月电子对账单已准备好。', {
      type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day: 1, hour: 12, minute: 0,
    });
    await schedule('finance-report-yearly', 'year', '年度财务报告已准备好', '上一年度电子对账单已准备好。', {
      type: Notifications.SchedulableTriggerInputTypes.YEARLY, month: 0, day: 1, hour: 12, minute: 0,
    });
    return true;
  } catch { return false; }
};
