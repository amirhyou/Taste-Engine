import { Engine, EngineSnapshot, PairRecommendation } from '@taste-engine/core';
import { engineManager, ItemMetadata } from './engineManager';

export class SessionController {
    private engine: Engine | null = null;
    private activePair: PairRecommendation | null = null;
    private stagedPair: PairRecommendation | null = null;
    private undoStack: Array<{
        snapshot: EngineSnapshot;
        activePair: PairRecommendation | null;
        stagedPair: PairRecommendation | null;
    }> = [];

    init() {
        this.engine = engineManager.getEngine();
        this.activePair = null;
        this.stagedPair = null;
        this.undoStack = [];
        this.refreshPairs();
    }

    private refreshPairs() {
        if (!this.engine) return;
        if (!this.activePair) {
            this.activePair = this.engine.nextPair();
        }
        if (!this.stagedPair) {
            this.stagedPair = this.engine.nextPair();
        }
    }

    private pushUndoState() {
        if (!this.engine) return;
        this.undoStack.push({
            snapshot: this.engine.snapshot(),
            activePair: this.activePair,
            stagedPair: this.stagedPair,
        });
        if (this.undoStack.length > 20) {
            this.undoStack.shift();
        }
    }

    private advancePair() {
        if (!this.engine) return;
        // Dual-Buffer Promotion:
        // Move staged to active, and pre-calculate the next stage
        this.activePair = this.stagedPair;
        this.stagedPair = this.engine.nextPair();

        // Safety if engine runs out of pairs
        if (!this.activePair && this.stagedPair) {
            this.activePair = this.stagedPair;
            this.stagedPair = null;
        }
    }

    getActivePair(): PairRecommendation | null {
        if (!this.activePair && this.engine) this.refreshPairs();
        return this.activePair;
    }

    getStagedPair(): PairRecommendation | null {
        return this.stagedPair;
    }

    getMetadata(itemId: string): ItemMetadata {
        return engineManager.getMetadata(itemId);
    }

    async ingest(strength: number) {
        if (!this.activePair || !this.engine) return;

        this.pushUndoState();

        const isDraw = Math.abs(strength) < 0.1;
        this.engine.ingest({
            a: this.activePair.a,
            b: this.activePair.b,
            result: isDraw ? 'tie' : (strength < 0 ? 'a' : 'b'),
            strength: isDraw ? undefined : Math.abs(strength),
            t: Date.now(),
        });

        // Auto-save via manager
        await engineManager.save();

        this.advancePair();
    }

    async skip() {
        if (!this.activePair || !this.engine) return;

        this.pushUndoState();

        this.engine.ingest({
            a: this.activePair.a,
            b: this.activePair.b,
            result: 'skip',
            t: Date.now(),
        });

        await engineManager.save();

        this.advancePair();
    }

    canUndo(): boolean {
        return this.undoStack.length > 0;
    }

    async undo(): Promise<boolean> {
        if (!this.engine || this.undoStack.length === 0) return false;
        const prev = this.undoStack.pop()!;
        this.engine.loadSnapshot(prev.snapshot);
        this.activePair = prev.activePair;
        this.stagedPair = prev.stagedPair;
        await engineManager.save();
        return true;
    }

    getVoteCount(): number {
        if (!this.engine) return 0;
        return this.engine.snapshot().events.filter(e => e.result !== 'skip').length;
    }

    getTargetK(): number {
        return this.engine ? this.engine.snapshot().config.k : 0;
    }

    getTargetQ(): number {
        return this.engine ? Math.round(this.engine.snapshot().config.q * 100) : 90;
    }

    getStatusMessage(): string {
        if (!this.engine) return "Loading...";
        const stats = this.engine.status();
        const k = this.engine.snapshot().config.k;

        if (stats.canStop || stats.stability >= 0.9) {
            return `Stable! Your Top ${k} is ready to export.`;
        }

        if (stats.stability >= 0.8) {
            return "Almost there! Preferences are solidifying.";
        }

        if (stats.stability >= 0.5) {
            return "Getting a good sense of your taste...";
        }

        if (stats.stability < 0.2 && engineManager.hasSession()) {
            return "Slight taste drift detected. Solidifying...";
        }

        return "Ranking tracks...";
    }

    getStability(): number {
        return this.engine ? Math.round(this.engine.status().stability * 100) : 0;
    }

    getContestedItems(): ItemMetadata[] {
        if (!this.engine) return [];
        return this.engine.status().contested.map(id => this.getMetadata(id));
    }

    getCycleCount(): number {
        return this.engine ? this.engine.status().cycles.length : 0;
    }

    getContestedCount(): number {
        return this.engine ? this.engine.status().contested.length : 0;
    }

    canExport(): boolean {
        return this.engine ? this.engine.status().canStop : false;
    }
}

// Export singleton instance for UI usage
export const sessionController = new SessionController();
