import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { SavedContestListSchema } from '../schemas';
import { StorageService } from './storage';

const KEY = 'tastify_my_contests';

export interface SavedContest {
    id: string;
    title: string;
    inviteCode: string;
    published: boolean;
    closed: boolean;
    createdAt: number;
}

let migrationAttempted = false;

async function migrateFromSecureStoreIfNeeded(): Promise<void> {
    if (migrationAttempted || Platform.OS === 'web') return;
    migrationAttempted = true;
    try {
        if (StorageService.get(KEY) !== undefined) return;
        const legacyRaw = await SecureStore.getItemAsync(KEY);
        if (!legacyRaw) return;
        const parsed = SavedContestListSchema.safeParse(JSON.parse(legacyRaw));
        if (parsed.success) {
            StorageService.setJSON(KEY, parsed.data);
        }
        await SecureStore.deleteItemAsync(KEY).catch(() => {});
    } catch {
        // Ignore legacy migration failures so normal storage continues to work.
    }
}

async function load(): Promise<SavedContest[]> {
    await migrateFromSecureStoreIfNeeded();
    return StorageService.getValidatedJSON(KEY, SavedContestListSchema) ?? [];
}

function save(items: SavedContest[]): void {
    StorageService.setJSON(KEY, items);
}

export const myContestsStore = {
    async getAll(): Promise<SavedContest[]> {
        const items = await load();
        return items.sort((a, b) => b.createdAt - a.createdAt);
    },

    async add(contest: Omit<SavedContest, 'createdAt'>): Promise<void> {
        const items = await load();
        items.push({ ...contest, createdAt: Date.now() });
        save(items);
    },

    async setPublished(id: string, published: boolean): Promise<void> {
        const items = await load();
        const idx = items.findIndex(c => c.id === id);
        if (idx !== -1) {
            items[idx].published = published;
            save(items);
        }
    },

    async setClosed(id: string): Promise<void> {
        const items = await load();
        const idx = items.findIndex(c => c.id === id);
        if (idx !== -1) {
            items[idx].closed = true;
            items[idx].published = false;
            save(items);
        }
    },
};
