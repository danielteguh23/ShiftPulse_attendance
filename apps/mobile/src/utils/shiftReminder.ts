import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

const REMINDER_TAG = 'shiftpulse-shift-reminder';

export async function syncShiftReminderNotification(params: {
  enabled: boolean;
  shiftName?: string | null;
  startTime?: string | null; // "HH:mm"
  isEn: boolean;
}): Promise<{ scheduled: boolean; message: string }> {
  if (Platform.OS === 'web') {
    return {
      scheduled: params.enabled,
      message: params.enabled
        ? params.isEn
          ? 'Shift reminder preference saved (push notifications fire on iOS/Android devices).'
          : 'Preferensi pengingat shift disimpan (notifikasi push aktif di perangkat iOS/Android).'
        : params.isEn
          ? 'Shift reminder disabled.'
          : 'Pengingat shift dinonaktifkan.',
    };
  }

  try {
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of existing) {
      if (item.content.data?.tag === REMINDER_TAG) {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }

    if (!params.enabled) {
      return {
        scheduled: false,
        message: params.isEn
          ? 'Shift reminder canceled.'
          : 'Pengingat shift dibatalkan.',
      };
    }

    const perm = await Notifications.requestPermissionsAsync();
    if (perm.status !== 'granted') {
      return {
        scheduled: false,
        message: params.isEn
          ? 'Notification permission denied.'
          : 'Izin notifikasi ditolak perangkat.',
      };
    }

    const [hStr = '09', mStr = '00'] = (params.startTime ?? '09:00').split(':');
    let totalMinutes = Number(hStr) * 60 + Number(mStr) - 15;
    if (totalMinutes < 0) totalMinutes += 24 * 60;
    const hour = Math.floor(totalMinutes / 60) % 24;
    const minute = totalMinutes % 60;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: params.isEn ? 'Shift Starting Soon' : 'Shift Segera Dimulai',
        body: params.isEn
          ? `${params.shiftName ?? 'Your shift'} starts in 15 minutes (${params.startTime ?? '09:00'}). Don't forget to Clock-In.`
          : `${params.shiftName ?? 'Shift Anda'} dimulai 15 menit lagi (${params.startTime ?? '09:00'}). Jangan lupa Clock-In.`,
        data: { tag: REMINDER_TAG },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      },
    });

    const hh = String(hour).padStart(2, '0');
    const mm = String(minute).padStart(2, '0');
    return {
      scheduled: true,
      message: params.isEn
        ? `Daily reminder scheduled at ${hh}:${mm}.`
        : `Pengingat harian dijadwalkan pukul ${hh}:${mm}.`,
    };
  } catch {
    return {
      scheduled: false,
      message: params.isEn
        ? 'Could not schedule local notification on this device.'
        : 'Tidak dapat menjadwalkan notifikasi lokal pada perangkat ini.',
    };
  }
}
