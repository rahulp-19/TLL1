import { CHAPTERS, WORLD_REGIONS } from '../story/StoryData.js';
import { REGION_ANCHORS } from '../world/WorldRegions.js';

/**
 * StoryHUD
 *
 * Displays the active Chapter & Objective banner, interactive proximity prompts
 * for Mother's Letters & Visions, quick Save / Menu actions, and a Journal modal
 * listing Mother's Story, the 12 Chapters, and the 8 Regions.
 */
export class StoryHUD {
  /**
   * @param {HTMLElement} uiRoot
   * @param {import('../story/StoryManager.js').StoryManager} storyManager
   */
  constructor(uiRoot, storyManager) {
    this.uiRoot = uiRoot;
    this.storyManager = storyManager;
    this.callbacks = {};

    this.container = document.createElement('div');
    this.container.className = 'story-hud hidden';
    this.container.innerHTML = `
      <div class="story-tracker">
        <div class="story-chapter" data-role="chapter"></div>
        <div class="story-coords" data-role="coords"></div>
        <div class="story-objective" data-role="objective"></div>
        <div class="story-actions">
          <button class="story-pill-btn" data-action="journal" type="button">Journal (J)</button>
          <button class="story-pill-btn" data-action="mute" type="button">Audio: On</button>
          <button class="story-pill-btn" data-action="save" type="button">Save</button>
          <button class="story-pill-btn" data-action="menu" type="button">Menu (M)</button>
        </div>
      </div>

      <div class="interact-prompt hidden" data-role="prompt"></div>
      <div class="toast-banner hidden" data-role="toast"></div>

      <div class="journal-modal hidden" data-role="journal-modal">
        <div class="journal-card">
          <div class="journal-header">
            <div>
              <div class="journal-title">MOTHER'S JOURNAL &amp; CHRONICLE</div>
              <div class="journal-sub" data-role="journal-sub"></div>
            </div>
            <button class="story-pill-btn" data-action="close-journal" type="button">Close (J)</button>
          </div>
          <div class="journal-tabs">
            <button class="journal-tab active" data-tab="memories" type="button">Mother's Memories</button>
            <button class="journal-tab" data-tab="chapters" type="button">12 Chapters</button>
            <button class="journal-tab" data-tab="regions" type="button">8 Regions</button>
          </div>
          <div class="journal-body" data-role="journal-body"></div>
        </div>
      </div>
    `;

    this.chapterEl = this.container.querySelector('[data-role="chapter"]');
    this.coordsEl = this.container.querySelector('[data-role="coords"]');
    this.objectiveEl = this.container.querySelector('[data-role="objective"]');
    this.promptEl = this.container.querySelector('[data-role="prompt"]');
    this.toastEl = this.container.querySelector('[data-role="toast"]');
    this.journalModal = this.container.querySelector('[data-role="journal-modal"]');
    this.journalSub = this.container.querySelector('[data-role="journal-sub"]');
    this.journalBody = this.container.querySelector('[data-role="journal-body"]');
    this.muteBtn = this.container.querySelector('[data-action="mute"]');

    this._activeTab = 'memories';
    this._toastTimeout = null;

    this.container.querySelector('[data-action="journal"]').addEventListener('click', () => {
      this.toggleJournal();
    });
    this.muteBtn.addEventListener('click', () => {
      this.callbacks.onToggleMute?.();
    });
    this.container.querySelector('[data-action="close-journal"]').addEventListener('click', () => {
      this.toggleJournal(false);
    });
    this.container.querySelector('[data-action="save"]').addEventListener('click', () => {
      this.callbacks.onSave?.();
    });
    this.container.querySelector('[data-action="menu"]').addEventListener('click', () => {
      this.callbacks.onOpenMenu?.();
    });
    this.promptEl.addEventListener('click', () => {
      this.callbacks.onPromptTap?.();
    });

    for (const tabBtn of this.container.querySelectorAll('.journal-tab')) {
      tabBtn.addEventListener('click', () => {
        this._activeTab = tabBtn.dataset.tab;
        for (const b of this.container.querySelectorAll('.journal-tab')) {
          b.classList.toggle('active', b === tabBtn);
        }
        this._renderJournalTab();
      });
    }

    this._onKeyDown = (e) => {
      if (this.container.classList.contains('hidden')) return;
      if (e.code === 'KeyJ') {
        this.toggleJournal();
      } else if (e.code === 'KeyM') {
        this.callbacks.onOpenMenu?.();
      }
    };
    window.addEventListener('keydown', this._onKeyDown);

    this._unsubscribe = this.storyManager.onChange(() => this.refresh());
    this.uiRoot.appendChild(this.container);
    this.refresh();
  }

  setCallbacks(callbacks) {
    this.callbacks = callbacks;
  }

  setVisible(visible) {
    this.container.classList.toggle('hidden', !visible);
    if (!visible) {
      this.toggleJournal(false);
    }
  }

  setPrompt(text) {
    if (text === this._lastPromptText) return;
    this._lastPromptText = text || '';
    if (!text) {
      this.promptEl.classList.add('hidden');
      this.promptEl.textContent = '';
    } else {
      this.promptEl.textContent = text;
      this.promptEl.classList.remove('hidden');
    }
  }

  showToast(message) {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    if (this._toastTimeout) clearTimeout(this._toastTimeout);
    this._toastTimeout = setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, 3600);
  }

  toggleJournal(forceState) {
    const isHidden = this.journalModal.classList.contains('hidden');
    const shouldOpen = forceState !== undefined ? forceState : isHidden;
    this.journalModal.classList.toggle('hidden', !shouldOpen);
    if (shouldOpen) {
      this._renderJournalTab();
    }
  }

  setMuted(muted) {
    this.muteBtn.textContent = muted ? 'Audio: Muted' : 'Audio: On';
  }

  updateCoordinates(x, z, regionName) {
    if (!this.coordsEl) return;
    const text = `${regionName} · (${Math.round(x)}m, ${Math.round(z)}m) · 8×8 km`;
    if (text !== this._lastCoordsText) {
      this._lastCoordsText = text;
      this.coordsEl.textContent = text;
    }
  }

  refresh() {
    const snap = this.storyManager.getSnapshot();
    this.chapterEl.textContent = `Chapter ${snap.chapterNumber} · ${snap.chapterTitle} (${snap.regionName})`;
    this.objectiveEl.textContent = snap.objective;
    this.journalSub.textContent = `Current Region: ${snap.regionName} · Memories Discovered: ${snap.unlockedMemories.length}`;
    if (!this.journalModal.classList.contains('hidden')) {
      this._renderJournalTab();
    }
  }

  _renderJournalTab() {
    const snap = this.storyManager.getSnapshot();

    if (this._activeTab === 'memories') {
      if (snap.unlockedMemories.length === 0) {
        this.journalBody.innerHTML = `<p class="journal-empty">No memories discovered yet. Explore the cottage eaves and ancient monolith pillar.</p>`;
        return;
      }
      this.journalBody.innerHTML = snap.unlockedMemories
        .map(
          (m) => `
          <div class="journal-entry">
            <div class="journal-entry-head">
              ${m.title}
              <span class="journal-entry-meta">
                ${m.kind}
                <button class="journal-listen-btn" data-listen-id="${m.id}" type="button">Listen</button>
              </span>
            </div>
            <p>${m.excerpt}</p>
          </div>
        `
        )
        .join('');

      for (const btn of this.journalBody.querySelectorAll('[data-listen-id]')) {
        btn.addEventListener('click', () => {
          const memory = snap.unlockedMemories.find((m) => m.id === btn.dataset.listenId);
          if (memory) {
            this.callbacks.onListenMemory?.(memory);
          }
        });
      }
      return;
    }

    if (this._activeTab === 'chapters') {
      this.journalBody.innerHTML = CHAPTERS.map((ch) => {
        const status =
          ch.number < snap.chapterNumber
            ? 'Completed'
            : ch.number === snap.chapterNumber
              ? 'Active'
              : 'Locked';
        return `
          <div class="journal-entry ${status.toLowerCase()}">
            <div class="journal-entry-head">Chapter ${ch.number}: ${ch.title} <span>${status}</span></div>
            <p>${ch.summary}</p>
          </div>
        `;
      }).join('');
      return;
    }

    this.journalBody.innerHTML = WORLD_REGIONS.map((r) => {
      const anchor = REGION_ANCHORS.find((a) => a.id === r.id);
      const coords = anchor ? `(${anchor.x}m, ${anchor.z}m)` : '';
      return `
      <div class="journal-entry ${r.id === snap.regionId ? 'active' : ''}">
        <div class="journal-entry-head">
          ${r.name}
          <span class="journal-entry-meta">
            ${coords}
            <button class="journal-listen-btn" data-travel-id="${r.id}" type="button">Waystone Travel</button>
          </span>
        </div>
        <p>${r.atmosphere}</p>
      </div>
    `;
    }).join('');

    for (const btn of this.journalBody.querySelectorAll('[data-travel-id]')) {
      btn.addEventListener('click', () => {
        const anchor = REGION_ANCHORS.find((a) => a.id === btn.dataset.travelId);
        if (anchor) {
          this.toggleJournal(false);
          this.callbacks.onFastTravel?.(anchor);
        }
      });
    }
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    this._unsubscribe?.();
    if (this._toastTimeout) clearTimeout(this._toastTimeout);
    this.container.remove();
  }
}
