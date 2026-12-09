import * as THREE from 'three';
import { PerformanceManager, detectRecommendedPreset } from './PerformanceManager.js';
import { Renderer } from './Renderer.js';
import { SceneManager } from './SceneManager.js';
import { RenderPipeline } from '../rendering/RenderPipeline.js';
import { CameraController } from '../camera/CameraController.js';
import { InputManager } from '../input/InputManager.js';
import { Terrain } from '../world/Terrain.js';
import { EnvironmentProps } from '../world/EnvironmentProps.js';
import { WorldStreamer } from '../world/WorldStreamer.js';
import { Hero } from '../entities/Hero.js';
import { PlayerController } from '../entities/PlayerController.js';
import { DebugOverlay } from '../ui/DebugOverlay.js';
import { TouchControls } from '../ui/TouchControls.js';
import { MainMenu } from '../ui/MainMenu.js';
import { TitleIntroReveal } from '../ui/TitleIntroReveal.js';
import { StoryHUD } from '../ui/StoryHUD.js';
import { SaveSystem } from '../systems/SaveSystem.js';
import { StoryManager } from '../story/StoryManager.js';
import { OpeningCinematic } from '../story/OpeningCinematic.js';
import { AudioManager } from '../audio/AudioManager.js';
import { VoiceManager } from '../audio/VoiceManager.js';

/**
 * Game
 *
 * Top-level coordinator connecting rendering, semi-3D world, Hero,
 * PlayerController, CameraController, PC & Mobile Touch Input,
 * StoryManager, OpeningCinematic, SaveSystem, and HUD layers.
 */
export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {HTMLElement} uiRoot
   */
  constructor(canvas, uiRoot) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;

    this.clock = new THREE.Clock();
    this.elapsedSeconds = 0;
    this._rafId = null;
    this._isRunning = false;
    this._autoSaveTimer = 0;
    this._interactHeldLastFrame = false;
    this._tapInteractQueued = false;

    this.performanceManager = new PerformanceManager(detectRecommendedPreset());
    this.renderer = new Renderer(this.performanceManager);
    this.renderPipeline = new RenderPipeline(
      this.canvas,
      this.renderer,
      this.performanceManager
    );
    this.sceneManager = new SceneManager(this.performanceManager);
    this.cameraController = new CameraController();
    this.inputManager = new InputManager(this.canvas);

    this.terrain = new Terrain();
    this.environmentProps = new EnvironmentProps(this.terrain);
    this.environmentProps.setDensityScale(this.performanceManager.getPreset().grassScale);
    this.worldStreamer = new WorldStreamer(
      this.environmentProps.getStructuresGroup(),
      this.performanceManager.getPreset().chunkRadius
    );
    this.performanceManager.onPresetChange((preset) => {
      this.worldStreamer.setChunkRadius(preset.chunkRadius || 1);
      this.environmentProps.setDensityScale(preset.grassScale ?? 0.7);
    });
    this.terrain.attachStreamer(this.worldStreamer);
    this.worldStreamer.update(0, 0, true);
    this._currentBiomeId = 'greenwood_valley';

    this.hero = new Hero();

    const startX = 0;
    const startZ = 0;
    const startY = this.terrain.getHeightAt(startX, startZ);
    this.hero.setPosition(startX, startY, startZ);

    this.playerController = new PlayerController(
      this.hero,
      this.terrain,
      this.environmentProps.getColliders(),
      this.worldStreamer
    );
    this.playerController.setControlsEnabled(false);

    const scene = this.sceneManager.getScene();
    scene.add(this.terrain.getMesh());
    scene.add(this.environmentProps.getGroup());
    scene.add(this.hero.getGroup());

    this.cameraController.snapTo(this.hero.getPosition());

    // Audio, Persistence, Story & UI Modules
    this.audioManager = new AudioManager();
    this.voiceManager = new VoiceManager(this.audioManager);
    this.saveSystem = new SaveSystem();
    this.storyManager = new StoryManager();

    this.playerController.setAudioCallbacks({
      onFootstep: (isSprint) => this.audioManager.playFootstep(isSprint),
      onJump: () => this.audioManager.playJump(),
      onLand: () => this.audioManager.playLand(),
    });

    this.debugOverlay = new DebugOverlay(
      this.uiRoot,
      this.performanceManager,
      this.renderPipeline
    );
    this.touchControls = new TouchControls(this.uiRoot, this.inputManager);
    this.touchControls.setGameplayActive(false);
    this.debugOverlay.setTouchActive(this.touchControls.visible);
    this.touchControls.onVisibilityChange((vis) => {
      this.debugOverlay.setTouchActive(vis);
    });

    this.storyHUD = new StoryHUD(this.uiRoot, this.storyManager);
    this.titleIntroReveal = new TitleIntroReveal(this.uiRoot, this.audioManager);
    this.mainMenu = new MainMenu({
      uiRoot: this.uiRoot,
      performanceManager: this.performanceManager,
      renderPipeline: this.renderPipeline,
      touchControls: this.touchControls,
    });

    this.openingCinematic = new OpeningCinematic({
      sceneManager: this.sceneManager,
      cameraController: this.cameraController,
      renderer: this.renderer,
      hero: this.hero,
      playerController: this.playerController,
      terrain: this.terrain,
      environmentProps: this.environmentProps,
      audioManager: this.audioManager,
      voiceManager: this.voiceManager,
      uiRoot: this.uiRoot,
    });

    this._wireMenuAndHud();
    this._initSaveState();

    this._onResize = this._handleResize.bind(this);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    window.visualViewport?.addEventListener('resize', this._onResize);
    this._handleResize();
  }

  _wireMenuAndHud() {
    this.mainMenu.setCallbacks({
      onNewGame: () => {
        this.audioManager.unlock();
        this.mainMenu.close();
        this.storyHUD.setVisible(false);
        this.touchControls.setGameplayActive(false);
        this.storyManager.startNewJourney();

        this.titleIntroReveal.play(() => {
          this.openingCinematic.start(() => {
            this.storyManager.completeOpeningIntro();
            this._enterPlayableMode();
            this.storyHUD.showToast('Chapter 1: The Lost Homeland · Press J for Mother’s Journal');
            this._saveCurrentProgress(true);
          });
        });
      },
      onContinue: async () => {
        this.audioManager.unlock();
        const saved = await this.saveSystem.load();
        if (!saved) return;
        this.storyManager.applySaveData(saved);
        const hx = saved.heroPosition.x;
        const hz = saved.heroPosition.z;
        const hy = this.terrain.getHeightAt(hx, hz);
        this.hero.setPosition(hx, hy, hz);
        this.playerController.resetState(0.72);
        this.cameraController.snapTo(this.hero.getPosition());

        this.mainMenu.close();
        this.titleIntroReveal.play(() => {
          this.worldStreamer.update(hx, hz, true);
          this._enterPlayableMode();
          this.storyHUD.showToast(`Resumed Chapter ${saved.chapterNumber}`);
        });
      },
      onExplore: () => {
        this.audioManager.unlock();
        if (!this.storyManager.introCompleted) {
          this.storyManager.completeOpeningIntro();
        }
        this.mainMenu.close();
        this.titleIntroReveal.play(() => {
          this._enterPlayableMode();
          this._saveCurrentProgress(true);
        });
      },
      onAudioToggle: (muted) => {
        this._setAudioMuted(muted);
      },
      onSettingsChanged: () => {
        this.debugOverlay.syncControls(
          this.performanceManager.getPresetKey(),
          this.mainMenu.paletteSelect.value
        );
        this._saveCurrentProgress(true);
      },
    });

    this.storyHUD.setCallbacks({
      onSave: () => this._saveCurrentProgress(false),
      onPromptTap: () => {
        this._tapInteractQueued = true;
      },
      onToggleMute: () => {
        this._setAudioMuted(!this.audioManager.muted);
        this._saveCurrentProgress(true);
      },
      onListenMemory: (memory) => {
        this.audioManager.unlock();
        const speaker = memory.kind === 'Vision' || memory.kind === 'Letter' ? 'Mother' : 'Narrator';
        this.voiceManager.speak(speaker, memory.excerpt);
      },
      onFastTravel: (anchor) => {
        const ty = this.terrain.getHeightAt(anchor.x, anchor.z);
        this.worldStreamer.update(anchor.x, anchor.z, true);
        this.hero.setPosition(anchor.x, ty, anchor.z);
        this.playerController.resetState(0.72);
        this.cameraController.snapTo(this.hero.getPosition());
        this.audioManager.playDiscoveryChime();
        this.storyHUD.showToast(`Waystone Travel: ${anchor.name}`);
        this._saveCurrentProgress(true);
      },
      onOpenMenu: async () => {
        this._saveCurrentProgress(true);
        this.voiceManager.stop();
        this.audioManager.setMood('menu');
        this.audioManager.setWeatherAmbience({ rain: 0, wind: 0.05 });
        this.playerController.setControlsEnabled(false);
        this.storyHUD.setVisible(false);
        this.touchControls.setGameplayActive(false);
        const latest = await this.saveSystem.load();
        this.mainMenu.setSaveInfo(latest);
        this.mainMenu.open();
      },
    });
  }

  async _initSaveState() {
    const saved = await this.saveSystem.load();
    if (saved?.settings) {
      if (saved.settings.quality) this.performanceManager.setPreset(saved.settings.quality);
      if (saved.settings.palette) this.renderPipeline.setColorMode(saved.settings.palette);
      if (saved.settings.glyphs) this.renderPipeline.setCharSet(saved.settings.glyphs);
      if (saved.settings.touchHud) this.touchControls.setMode(saved.settings.touchHud);
      if (typeof saved.settings.muted === 'boolean') this._setAudioMuted(saved.settings.muted);
      this.mainMenu.syncSettings(saved.settings);
      this.debugOverlay.syncControls(saved.settings.quality, saved.settings.palette, saved.settings.glyphs);
    }
    this.mainMenu.setSaveInfo(saved);
    this.mainMenu.open();
  }

  _setAudioMuted(muted) {
    this.audioManager.setMuted(muted);
    this.voiceManager.setEnabled(!muted);
    this.storyHUD.setMuted(muted);
    this.mainMenu.syncSettings({ muted });
  }

  _enterPlayableMode() {
    this.audioManager.setMood('explore');
    this.audioManager.setWeatherAmbience({ rain: 0, wind: 0.08 });
    this.playerController.setControlsEnabled(true);
    this.storyHUD.setVisible(true);
    this.touchControls.setGameplayActive(true);
  }

  async _saveCurrentProgress(silent = false) {
    const pos = this.hero.getPosition();
    const snap = this.storyManager.getSnapshot();
    const ok = await this.saveSystem.save({
      introCompleted: snap.introCompleted,
      chapterNumber: snap.chapterNumber,
      regionId: snap.regionId,
      objective: snap.objective,
      heroPosition: { x: pos.x, y: pos.y, z: pos.z },
      discoveredMemories: snap.unlockedMemories.map((m) => m.id),
      settings: {
        quality: this.performanceManager.getPresetKey(),
        palette: this.mainMenu.paletteSelect.value,
        glyphs: this.debugOverlay.glyphSelect.value,
        touchHud: this.touchControls.mode,
        muted: this.audioManager.muted,
      },
    });
    if (!silent) {
      this.storyHUD.showToast(ok ? 'Journey saved.' : 'Save failed.');
    }
  }

  _updateStoryInteractions() {
    if (!this.playerController.controlsEnabled || this.openingCinematic.active) {
      this.storyHUD.setPrompt('');
      this.touchControls.setInteractHighlight(false);
      this._tapInteractQueued = false;
      return;
    }

    const pos = this.hero.getPosition();
    const interactPressed =
      (this.inputManager.actions.interact && !this._interactHeldLastFrame) ||
      this._tapInteractQueued;
    this._interactHeldLastFrame = this.inputManager.actions.interact;
    this._tapInteractQueued = false;

    // 1. Folded letter hidden beneath the left stone cottage eaves
    const distCottage = Math.hypot(pos.x - -9.6, pos.z - 1.4);
    if (distCottage < 2.9 && !this.storyManager.discoveredMemories.has('hearthstone_letter')) {
      this.touchControls.setInteractHighlight(true);
      this.storyHUD.setPrompt(
        this.touchControls.visible
          ? 'Tap [USE] or here: Inspect Folded Letter'
          : '[F / USE] Inspect Folded Letter under the cottage eaves'
      );
      if (interactPressed) {
        this.storyManager.unlockMemory('hearthstone_letter');
        this.audioManager.playDiscoveryChime();
        this.voiceManager.speak(
          'Mother',
          'If the sky ever turns dark again, leave Greenwood by the northern stone arch.'
        );
        this.storyHUD.showToast("Discovered Mother's Letter! Press J to read.");
        this._saveCurrentProgress(true);
      }
      return;
    }

    // 2. Ancient Monolith Pillar Vision
    const distPillar = Math.hypot(pos.x - 7.2, pos.z - -10.6);
    if (distPillar < 3.6 && !this.storyManager.discoveredMemories.has('guardian_vision_1')) {
      this.touchControls.setInteractHighlight(true);
      this.storyHUD.setPrompt(
        this.touchControls.visible
          ? 'Tap [USE] or here: Touch Ancient Monolith Pillar'
          : '[F / USE] Touch the Ancient Monolith Pillar'
      );
      if (interactPressed) {
        this.storyManager.unlockMemory('guardian_vision_1');
        this.audioManager.playDiscoveryChime();
        this.voiceManager.speak(
          'Mother',
          'I am still here, my child. Do not let fear dim the spark.'
        );
        this.storyManager.setObjective(
          'Follow the northern stone archway toward Elderwood Forest (More regions arriving in Phase C).'
        );
        this.storyHUD.showToast("Vision Awakened: Mother's voice echoes through the pendant!");
        this._saveCurrentProgress(true);
      }
      return;
    }

    this.touchControls.setInteractHighlight(false);
    this.storyHUD.setPrompt('');
  }

  start() {
    if (this._isRunning) return;
    this._isRunning = true;
    this.clock.start();
    this._loop();
  }

  stop() {
    this._isRunning = false;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  _loop = () => {
    if (!this._isRunning) return;
    this._rafId = requestAnimationFrame(this._loop);

    const deltaSeconds = Math.min(this.clock.getDelta(), 0.05);
    this.elapsedSeconds += deltaSeconds;

    this._update(deltaSeconds);
    this._render();
    this.inputManager.endFrame();
  };

  _update(deltaSeconds) {
    this.performanceManager.update(deltaSeconds);
    const heroPos = this.hero.getPosition();
    this.sceneManager.update(deltaSeconds, heroPos);

    if (this.openingCinematic.active) {
      this.openingCinematic.update(deltaSeconds, this.elapsedSeconds);
    } else if (this.playerController.controlsEnabled) {
      this.playerController.update(
        deltaSeconds,
        this.elapsedSeconds,
        this.inputManager,
        this.cameraController.getYaw()
      );
      this.worldStreamer.update(heroPos.x, heroPos.z, false);

      const biome = this.terrain.getBiomeAt(heroPos.x, heroPos.z);
      this.storyHUD.updateCoordinates(heroPos.x, heroPos.z, biome.name);
      if (biome.id !== this._currentBiomeId) {
        this._currentBiomeId = biome.id;
        this.storyManager.regionId = biome.id;
        this.storyHUD.refresh();
        this.storyHUD.showToast(`Entered Region: ${biome.name}`);
      }

      this._autoSaveTimer += deltaSeconds;
      if (this._autoSaveTimer >= 30) {
        this._autoSaveTimer = 0;
        this._saveCurrentProgress(true);
      }
    } else {
      // Gentle idle animation behind the Main Menu
      this.hero.update(deltaSeconds, this.elapsedSeconds, {
        speedRatio: 0,
        isGrounded: true,
        verticalVelocity: 0,
      });
    }

    this._updateStoryInteractions();
    this.environmentProps.update(this.elapsedSeconds, heroPos);

    this.cameraController.update(
      deltaSeconds,
      heroPos,
      this.inputManager,
      this.terrain
    );

    this.debugOverlay.update();
  }

  _render() {
    this.renderPipeline.render(
      this.sceneManager.getScene(),
      this.cameraController.getCamera(),
      {
        terrain: this.terrain,
        environmentProps: this.environmentProps,
        hero: this.hero,
      }
    );
  }

  _handleResize() {
    const width = Math.round(window.visualViewport?.width || window.innerWidth);
    const height = Math.round(window.visualViewport?.height || window.innerHeight);
    this.cameraController.resize(width, height);
    this.renderPipeline.resize(width, height);
  }

  dispose() {
    this.stop();
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    window.visualViewport?.removeEventListener('resize', this._onResize);
    this.openingCinematic.dispose();
    this.titleIntroReveal.dispose();
    this.mainMenu.dispose();
    this.storyHUD.dispose();
    this.touchControls.dispose();
    this.voiceManager.dispose();
    this.audioManager.dispose();
    this.debugOverlay.dispose();
    this.inputManager.dispose();
    this.hero.dispose();
    this.worldStreamer.dispose();
    this.environmentProps.dispose();
    this.terrain.dispose();
    this.sceneManager.dispose();
    this.renderPipeline.dispose();
    this.renderer.dispose();
  }
}
