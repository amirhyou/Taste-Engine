import {
    clearPreviewCache,
    getCachedPreviewUrl,
    resolvePreviewUrl,
} from '../services/previewResolver';

const mockFetch = jest.fn();
globalThis.fetch = mockFetch as any;

beforeEach(() => {
    clearPreviewCache();
    mockFetch.mockReset();
});

describe('previewResolver', () => {
    it('returns existingUrl immediately without fetching', async () => {
        const url = await resolvePreviewUrl({
            name: 'Bohemian Rhapsody',
            artist: 'Queen',
            existingUrl: 'https://example.com/spotify-preview.mp3',
        });
        expect(url).toBe('https://example.com/spotify-preview.mp3');
        expect(mockFetch).not.toHaveBeenCalled();
    });

    it('scores iTunes candidates and prefers exact title/artist over karaoke covers', async () => {
        mockFetch.mockResolvedValueOnce({
            ok: true,
            json: async () => ({
                results: [
                    {
                        trackName: 'Blinding Lights (Karaoke)',
                        artistName: 'Tribute Band',
                        previewUrl: 'https://itunes.example/karaoke.m4a',
                    },
                    {
                        trackName: 'Blinding Lights',
                        artistName: 'The Weeknd',
                        previewUrl: 'https://itunes.example/original.m4a',
                    },
                ],
            }),
        });

        const url = await resolvePreviewUrl({
            name: 'Blinding Lights',
            artist: 'The Weeknd',
        });

        expect(url).toBe('https://itunes.example/original.m4a');
        expect(getCachedPreviewUrl({ name: 'Blinding Lights', artist: 'The Weeknd' })).toBe(
            'https://itunes.example/original.m4a'
        );
    });

    it('caches successful lookups and skips repeat fetches', async () => {
        mockFetch.mockResolvedValueOnce({
            ok: true,
            json: async () => ({
                results: [
                    {
                        trackName: 'Nights',
                        artistName: 'Frank Ocean',
                        previewUrl: 'https://itunes.example/nights.m4a',
                    },
                ],
            }),
        });

        const first = await resolvePreviewUrl({ name: 'Nights', artist: 'Frank Ocean' });
        const second = await resolvePreviewUrl({ name: 'Nights (Remastered)', artist: 'Frank Ocean' });

        expect(first).toBe('https://itunes.example/nights.m4a');
        expect(second).toBe('https://itunes.example/nights.m4a');
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('deduplicates concurrent in-flight requests for the same track', async () => {
        mockFetch.mockResolvedValueOnce({
            ok: true,
            json: async () => ({
                results: [
                    {
                        trackName: 'Redbone',
                        artistName: 'Childish Gambino',
                        previewUrl: 'https://itunes.example/redbone.m4a',
                    },
                ],
            }),
        });

        const [a, b] = await Promise.all([
            resolvePreviewUrl({ name: 'Redbone', artist: 'Childish Gambino' }),
            resolvePreviewUrl({ name: 'Redbone', artist: 'Childish Gambino' }),
        ]);

        expect(a).toBe('https://itunes.example/redbone.m4a');
        expect(b).toBe('https://itunes.example/redbone.m4a');
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('returns null without throwing on network errors and does not permanently cache failure', async () => {
        mockFetch.mockRejectedValueOnce(new Error('Network down'));

        const first = await resolvePreviewUrl({ name: 'Dreams', artist: 'Fleetwood Mac' });
        expect(first).toBeNull();
        expect(getCachedPreviewUrl({ name: 'Dreams', artist: 'Fleetwood Mac' })).toBeUndefined();
    });
});
