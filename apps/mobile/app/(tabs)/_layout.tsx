import React from 'react';
import {
  Image,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tabs } from 'expo-router';
import {
  PulseHistoryIcon,
  PulseHomeIcon,
  PulseRequestIcon,
  PulseSettingsIcon,
  PulseTeamIcon,
} from '@/components/BrandIcons';
import { OfflineBanner } from '@/components/OfflineBanner';
import { useOfflineSyncStatus } from '@/hooks/useOfflineSync';
import { useAuthStore } from '@/stores/authStore';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';

const LOGO_IMAGE = require('../../assets/images/shiftpulse-logo.jpeg');

export default function TabsLayout() {
  const user = useAuthStore((state) => state.user);
  const language = useLanguageStore((state) => state.language);
  const palette = useThemeStore((state) => state.palette);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isExpanded = width >= 768;

  const { isOnline, isSyncing, pendingSyncCount, triggerManualSync } =
    useOfflineSyncStatus();

  const isManagerOrAdmin =
    user?.role === 'ADMIN' ||
    user?.role === 'HR' ||
    user?.role === 'MANAGER' ||
    user?.role === 'SUPERVISOR';

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.root, { backgroundColor: palette.bg }]}
    >
      <View
        style={[
          styles.header,
          {
            backgroundColor: palette.surface,
            borderBottomColor: palette.border,
          },
        ]}
      >
        <View style={styles.brandRow}>
          <Image
            source={LOGO_IMAGE}
            accessibilityLabel="Logo ShiftPulse"
            style={styles.headerLogo}
            resizeMode="contain"
          />
          <View style={styles.orgTextWrap}>
            <Text
              numberOfLines={1}
              style={[styles.appName, { color: palette.textPrimary }]}
            >
              ShiftPulse
            </Text>
            <Text
              numberOfLines={1}
              style={[styles.tenantName, { color: palette.textSecondary }]}
            >
              {user?.tenant.name ??
                (language === 'en'
                  ? 'Organization not loaded'
                  : 'Organisasi belum dimuat')}
            </Text>
          </View>
        </View>
      </View>

      <OfflineBanner
        isOnline={isOnline}
        isSyncing={isSyncing}
        pendingSyncCount={pendingSyncCount}
        onManualSync={() => {
          void triggerManualSync();
        }}
      />

      <View style={styles.tabsWrap}>
        <Tabs
          screenOptions={{
            headerShown: false,
            tabBarPosition: isExpanded ? 'left' : 'bottom',
            tabBarActiveTintColor: palette.accentSubtleText,
            tabBarInactiveTintColor: palette.textSecondary,
            tabBarStyle: isExpanded
              ? {
                  backgroundColor: palette.surface,
                  borderRightColor: palette.border,
                  borderRightWidth: 1,
                  borderTopWidth: 0,
                  width: 96,
                  paddingTop: 12,
                  paddingBottom: Math.max(12, insets.bottom),
                }
              : {
                  backgroundColor: palette.surface,
                  borderTopColor: palette.border,
                  borderTopWidth: 1,
                  minHeight: 58 + Math.max(8, insets.bottom),
                  paddingTop: 6,
                  paddingBottom: Math.max(8, insets.bottom),
                },
            tabBarLabelStyle: {
              fontSize: 12,
              fontWeight: '700',
            },
          }}
        >
          <Tabs.Screen
            name="index"
            options={{
              title: language === 'id' ? 'Presensi' : 'Home',
              tabBarIcon: ({ color, size }) => (
                <PulseHomeIcon color={color} accent={palette.accent} size={size} />
              ),
            }}
          />
          <Tabs.Screen
            name="history"
            options={{
              title: language === 'id' ? 'Riwayat' : 'History',
              tabBarIcon: ({ color, size }) => (
                <PulseHistoryIcon color={color} accent={palette.accent} size={size} />
              ),
            }}
          />
          <Tabs.Screen
            name="requests"
            options={{
              title: language === 'id' ? 'Izin' : 'Requests',
              tabBarIcon: ({ color, size }) => (
                <PulseRequestIcon color={color} accent={palette.accent} size={size} />
              ),
            }}
          />
          <Tabs.Screen
            name="admin"
            options={{
              title: language === 'id' ? 'Kelola Tim' : 'Team',
              href: isManagerOrAdmin ? '/(tabs)/admin' : null,
              tabBarIcon: ({ color, size }) => (
                <PulseTeamIcon color={color} accent={palette.accent} size={size} />
              ),
            }}
          />
          <Tabs.Screen
            name="settings"
            options={{
              title: language === 'id' ? 'Pengaturan' : 'Settings',
              tabBarIcon: ({ color, size }) => (
                <PulseSettingsIcon color={color} accent={palette.accent} size={size} />
              ),
            }}
          />
        </Tabs>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerLogo: {
    width: 36,
    height: 36,
    borderRadius: 8,
  },
  orgTextWrap: {
    flex: 1,
  },
  appName: {
    fontSize: 16,
    fontWeight: '800',
  },
  tenantName: {
    fontSize: 12,
    fontWeight: '600',
  },
  tabsWrap: {
    flex: 1,
  },
});
