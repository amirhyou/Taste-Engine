import { useLocalSearchParams } from 'expo-router';
import { ContestDetailScreen } from '@/src/screens/ContestDetailScreen';

export default function ContestDetailRoute() {
    const { id } = useLocalSearchParams<{ id?: string | string[] }>();
    const contestId = Array.isArray(id) ? id[0] : id;
    if (!contestId) {
        return null;
    }
    return <ContestDetailScreen contestId={contestId} />;
}
