import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { requestSessionsList } from '@/src/screens/VotingScreen';
import { theme } from '@/src/theme';

export default function TabsLayout() {
    return (
        <Tabs
            screenOptions={{
                headerShown: false,
                tabBarStyle: {
                    backgroundColor: theme.colors.surface,
                    borderTopColor: theme.colors.border,
                    height: 62,
                    paddingTop: 6,
                    paddingBottom: 8,
                },
                tabBarLabelStyle: {
                    fontSize: 11,
                    fontWeight: '600',
                },
                tabBarActiveTintColor: theme.colors.accent,
                tabBarInactiveTintColor: theme.colors.textMuted,
            }}
        >
            <Tabs.Screen
                name="sessions"
                listeners={{
                    tabPress: () => {
                        requestSessionsList();
                    },
                }}
                options={{
                    title: 'Sessions',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="musical-notes" size={size} color={color as any} />
                    ),
                }}
            />
            <Tabs.Screen
                name="contests"
                options={{
                    title: 'Contests',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="trophy" size={size} color={color as any} />
                    ),
                }}
            />
            <Tabs.Screen
                name="spotify"
                options={{
                    title: 'Spotify',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="person-circle" size={size} color={color as any} />
                    ),
                }}
            />
        </Tabs>
    );
}
