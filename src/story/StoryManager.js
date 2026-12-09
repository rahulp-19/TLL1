import { CHAPTERS, MOTHER_MEMORIES, WORLD_REGIONS } from './StoryData.js';

/**
 * StoryManager
 *
 * Tracks the hero's chapter progression, active narrative objective,
 * current region, and discovered memories/letters from Mother.
 */
export class StoryManager {
  constructor() {
    this.introCompleted = false;
    this.chapterNumber = 1;
    this.regionId = 'greenwood_valley';
    this.customObjective = '';
    this.discoveredMemories = new Set();
    this._listeners = new Set();
  }

  onChange(callback) {
    this._listeners.add(callback);
    return () => this._listeners.delete(callback);
  }

  _emit() {
    const snapshot = this.getSnapshot();
    for (const cb of this._listeners) {
      cb(snapshot);
    }
  }

  getCurrentChapter() {
    return CHAPTERS.find((c) => c.number === this.chapterNumber) || CHAPTERS[0];
  }

  getCurrentRegion() {
    return WORLD_REGIONS.find((r) => r.id === this.regionId) || WORLD_REGIONS[0];
  }

  getUnlockedMemories() {
    return MOTHER_MEMORIES.filter((m) => this.discoveredMemories.has(m.id));
  }

  startNewJourney() {
    this.introCompleted = false;
    this.chapterNumber = 1;
    this.regionId = 'greenwood_valley';
    this.customObjective = '';
    this.discoveredMemories.clear();
    this._emit();
  }

  completeOpeningIntro() {
    this.introCompleted = true;
    this.chapterNumber = 1;
    this.regionId = 'greenwood_valley';
    this.unlockMemory('pendant_promise');
    this._emit();
  }

  unlockMemory(memoryId) {
    const exists = MOTHER_MEMORIES.some((m) => m.id === memoryId);
    if (!exists || this.discoveredMemories.has(memoryId)) return false;
    this.discoveredMemories.add(memoryId);
    this._emit();
    return true;
  }

  setObjective(text) {
    this.customObjective = text;
    this._emit();
  }

  advanceChapter(nextNumber) {
    const target = CHAPTERS.find((c) => c.number === nextNumber);
    if (!target) return;
    this.chapterNumber = target.number;
    this.regionId = target.regionId;
    this.customObjective = '';
    this._emit();
  }

  applySaveData(saveData) {
    if (!saveData) return;
    this.introCompleted = Boolean(saveData.introCompleted);
    this.chapterNumber = saveData.chapterNumber || 1;
    this.regionId = saveData.regionId || 'greenwood_valley';
    this.customObjective = saveData.objective || '';
    this.discoveredMemories = new Set(saveData.discoveredMemories || []);
    this._emit();
  }

  getSnapshot() {
    const chapter = this.getCurrentChapter();
    const region = this.getCurrentRegion();
    return {
      introCompleted: this.introCompleted,
      chapterNumber: chapter.number,
      chapterTitle: chapter.title,
      chapterSummary: chapter.summary,
      regionId: region.id,
      regionName: region.name,
      objective: this.customObjective || chapter.objective,
      unlockedMemories: this.getUnlockedMemories(),
    };
  }
}
