/**
 * Main Application Shell Controller for DSViz.
 *
 * Connects the Plugin Registry, TimelinePlayer, SvgViewport, Controls Dock,
 * Pseudocode Tracer, Memory Inspector, Operation History, Theme Toggle,
 * SVG Export, and Keyboard Shortcuts.
 */
(function (DSViz) {
  'use strict';

  const { createEl, escapeHtml } = DSViz.utils;

  class DSVizApp {
    constructor() {
      this.plugins = DSViz.registry.list();
      this.sessions = new Map();
      this.activeId = null;

      this.timeline = new DSViz.TimelinePlayer({ baseIntervalMs: 900 });
      this.viewport = new DSViz.SvgViewport(document.getElementById('svg-stage'));

      this._cacheDom();
      this._initTheme();
      this._initSessions();
      this._renderSimulatorTabs();
      this._bindGlobalControls();

      this.timeline.subscribe((state) => this._onTimelineUpdate(state));

      // Select simulator from URL hash or default to first plugin (segment-tree)
      const hashId = window.location.hash.replace(/^#/, '');
      const initialId = this.sessions.has(hashId)
        ? hashId
        : this.plugins[0]
          ? this.plugins[0].id
          : null;

      if (initialId) {
        this.switchSimulator(initialId, true);
      }

      window.addEventListener('resize', () => {
        this.viewport.fitToBounds();
      });
    }

    _cacheDom() {
      this.dom = {
        simTabs: document.getElementById('simulator-tabs'),
        simCategory: document.getElementById('sim-category'),
        simTitle: document.getElementById('sim-title'),
        simTagline: document.getElementById('sim-tagline'),
        controlsMount: document.getElementById('controls-mount'),
        complexityTbody: document.getElementById('complexity-tbody'),
        legendBar: document.getElementById('legend-bar'),
        phaseBadge: document.getElementById('step-phase-badge'),
        stepTitle: document.getElementById('step-title'),
        stepDesc: document.getElementById('step-desc'),
        stepCounter: document.getElementById('step-counter'),
        btnStart: document.getElementById('btn-start'),
        btnPrev: document.getElementById('btn-prev'),
        btnPlay: document.getElementById('btn-play'),
        btnNext: document.getElementById('btn-next'),
        btnEnd: document.getElementById('btn-end'),
        scrubber: document.getElementById('timeline-scrubber'),
        speedSelect: document.getElementById('speed-select'),
        btnZoomIn: document.getElementById('btn-zoom-in'),
        btnZoomOut: document.getElementById('btn-zoom-out'),
        btnZoomFit: document.getElementById('btn-zoom-fit'),
        btnExportSvg: document.getElementById('btn-export-svg'),
        btnTheme: document.getElementById('btn-theme'),
        themeIcon: document.getElementById('theme-icon'),
        themeLabel: document.getElementById('theme-label'),
        btnShortcuts: document.getElementById('btn-shortcuts'),
        shortcutsModal: document.getElementById('shortcuts-modal'),
        btnCloseModal: document.getElementById('btn-close-modal'),
        pseudoOpLabel: document.getElementById('pseudo-op-label'),
        pseudocodeBox: document.getElementById('pseudocode-box'),
        memoryMount: document.getElementById('memory-mount'),
        historyList: document.getElementById('history-list'),
        insTabs: Array.from(document.querySelectorAll('.ins-tab')),
        insPanes: {
          pseudocode: document.getElementById('tab-pseudocode'),
          memory: document.getElementById('tab-memory'),
          history: document.getElementById('tab-history')
        }
      };
    }

    _initTheme() {
      let saved = 'dark';
      try {
        saved = localStorage.getItem('dsviz-theme') || 'dark';
      } catch (_) {
        // ignore storage errors on restricted file:// origins
      }
      this._applyTheme(saved);
    }

    _applyTheme(theme) {
      const next = theme === 'light' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      this.dom.themeIcon.textContent = next === 'dark' ? '☀' : '☾';
      this.dom.themeLabel.textContent = next === 'dark' ? 'Light' : 'Dark';
      try {
        localStorage.setItem('dsviz-theme', next);
      } catch (_) {
        // ignore
      }
    }

    _initSessions() {
      for (const plugin of this.plugins) {
        const session = {
          plugin,
          controller: null,
          frames: [],
          frameIndex: 0,
          history: [],
          activeHistoryIdx: 0
        };

        session.controller = plugin.createController({
          emitOperation: ({ label, frames, autoplay = true }) => {
            session.frames = frames;
            session.frameIndex = 0;
            session.history.unshift({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              label,
              frames,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
            });
            if (session.history.length > 30) session.history.pop();
            session.activeHistoryIdx = 0;

            if (this.activeId === plugin.id) {
              this._renderHistory(session);
              this.timeline.loadFrames(frames, { autoplay });
            }
          }
        });

        const initFrames = session.controller.getInitialFrames();
        session.frames = initFrames;
        session.history.push({
          id: 'initial',
          label: 'Initial State',
          frames: initFrames,
          timestamp: 'Init'
        });

        this.sessions.set(plugin.id, session);
      }
    }

    _renderSimulatorTabs() {
      this.dom.simTabs.innerHTML = '';
      for (const plugin of this.plugins) {
        const btn = createEl('button', {
          type: 'button',
          className: 'sim-tab',
          dataset: { simId: plugin.id },
          text: plugin.shortName,
          onClick: () => this.switchSimulator(plugin.id)
        });
        this.dom.simTabs.appendChild(btn);
      }
    }

    switchSimulator(id, forceAutoFit = true) {
      const session = this.sessions.get(id);
      if (!session) return;

      // Save current frame index of outgoing simulator
      if (this.activeId && this.sessions.has(this.activeId)) {
        this.sessions.get(this.activeId).frameIndex = this.timeline.currentIndex;
      }

      this.activeId = id;
      if (window.location.hash !== `#${id}`) {
        try {
          history.replaceState(null, '', `#${id}`);
        } catch (_) {
          // ignore on restricted origins
        }
      }

      // Highlight top tab
      for (const btn of this.dom.simTabs.querySelectorAll('.sim-tab')) {
        btn.classList.toggle('is-active', btn.dataset.simId === id);
      }

      const { plugin, controller } = session;

      // Populate metadata & complexity table
      this.dom.simCategory.textContent = plugin.category || 'Simulator';
      this.dom.simTitle.textContent = plugin.name;
      this.dom.simTagline.textContent = plugin.tagline || '';

      this.dom.complexityTbody.innerHTML = '';
      for (const row of plugin.complexity || []) {
        this.dom.complexityTbody.appendChild(
          createEl('tr', {}, [
            createEl('td', { text: row.op }),
            createEl('td', { text: row.time }),
            createEl('td', { text: row.space || '—' })
          ])
        );
      }

      // Legend pills
      this.dom.legendBar.innerHTML = '';
      for (const item of plugin.legend || []) {
        this.dom.legendBar.appendChild(
          createEl('span', { className: 'legend-pill' }, [
            createEl('span', { className: 'legend-dot', dataset: { token: item.token } }),
            createEl('span', { text: item.label })
          ])
        );
      }

      // Mount simulator-specific controls
      plugin.renderControls(this.dom.controlsMount, controller);
      this._renderHistory(session);

      // Restore simulator's frames & auto-fit viewport
      this._pendingAutoFit = forceAutoFit;
      this.timeline.loadFrames(session.frames, { autoplay: false });
      if (session.frameIndex > 0 && session.frameIndex < session.frames.length) {
        this.timeline.seek(session.frameIndex);
      }
    }

    _onTimelineUpdate(state) {
      const session = this.sessions.get(this.activeId);
      if (!session) return;

      session.frameIndex = state.currentIndex;

      // Update playback controls
      this.dom.btnPrev.disabled = !state.canStepBack;
      this.dom.btnStart.disabled = !state.canStepBack;
      this.dom.btnNext.disabled = !state.canStepForward;
      this.dom.btnEnd.disabled = !state.canStepForward;
      this.dom.btnPlay.disabled = state.total <= 1;
      this.dom.btnPlay.textContent = state.isPlaying ? '⏸' : '▶';

      this.dom.scrubber.max = String(Math.max(0, state.total - 1));
      this.dom.scrubber.value = String(state.currentIndex);
      this.dom.stepCounter.textContent = `Step ${state.total ? state.currentIndex + 1 : 0} / ${state.total}`;

      const frame = state.currentFrame;
      if (!frame) return;

      // Narration banner
      this.dom.phaseBadge.textContent = (frame.phase || 'step').toUpperCase();
      this.dom.phaseBadge.dataset.phase = frame.phase || 'idle';
      this.dom.stepTitle.textContent = frame.title || '';
      this.dom.stepDesc.textContent = frame.description || '';

      // Render SVG visualization
      const autoFit = Boolean(this._pendingAutoFit);
      this._pendingAutoFit = false;
      this.viewport.render(
        (sceneGroup) => session.plugin.renderScene(sceneGroup, frame),
        { autoFit }
      );

      // Render pseudocode + memory inspector
      this._renderPseudocode(session.plugin, frame);
      session.plugin.renderInspector(this.dom.memoryMount, frame, session.controller);
    }

    _renderPseudocode(plugin, frame) {
      const codeMap = plugin.pseudocode || {};
      const opKey = frame.op && codeMap[frame.op] ? frame.op : Object.keys(codeMap)[0];
      const lines = codeMap[opKey] || [];
      this.dom.pseudoOpLabel.textContent = opKey ? `${plugin.shortName} :: ${opKey}()` : 'Pseudocode';

      this.dom.pseudocodeBox.innerHTML = lines
        .map((line, idx) => {
          const active = idx === frame.pseudocodeLine ? ' is-active' : '';
          return `<div class="code-line${active}"><span class="code-ln">${idx + 1}</span><span>${escapeHtml(line)}</span></div>`;
        })
        .join('');
    }

    _renderHistory(session) {
      this.dom.historyList.innerHTML = '';
      session.history.forEach((entry, idx) => {
        const li = createEl('li', {}, [
          createEl(
            'button',
            {
              type: 'button',
              className: `history-item${idx === session.activeHistoryIdx ? ' is-current' : ''}`,
              onClick: () => {
                session.activeHistoryIdx = idx;
                session.frames = entry.frames;
                this._renderHistory(session);
                this.timeline.loadFrames(entry.frames, { autoplay: entry.frames.length > 1 });
              }
            },
            [
              createEl('span', { text: entry.label }),
              createEl('span', { className: 'history-frames', text: `${entry.frames.length}f` })
            ]
          )
        ]);
        this.dom.historyList.appendChild(li);
      });
    }

    _bindGlobalControls() {
      this.dom.btnPlay.addEventListener('click', () => this.timeline.toggle());
      this.dom.btnPrev.addEventListener('click', () => this.timeline.stepBackward());
      this.dom.btnNext.addEventListener('click', () => this.timeline.stepForward());
      this.dom.btnStart.addEventListener('click', () => this.timeline.jumpStart());
      this.dom.btnEnd.addEventListener('click', () => this.timeline.jumpEnd());

      this.dom.scrubber.addEventListener('input', (e) => {
        this.timeline.seek(parseInt(e.target.value, 10));
      });

      this.dom.speedSelect.addEventListener('change', (e) => {
        this.timeline.setSpeed(parseFloat(e.target.value));
      });

      this.dom.btnZoomIn.addEventListener('click', () => this.viewport.zoomBy(1.18));
      this.dom.btnZoomOut.addEventListener('click', () => this.viewport.zoomBy(1 / 1.18));
      this.dom.btnZoomFit.addEventListener('click', () => this.viewport.fitToBounds());

      this.dom.btnExportSvg.addEventListener('click', () => {
        const id = this.activeId || 'dsviz';
        const step = this.timeline.currentIndex + 1;
        this.viewport.exportSvg(`${id}-step-${step}.svg`);
      });

      this.dom.btnTheme.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme');
        this._applyTheme(cur === 'dark' ? 'light' : 'dark');
      });

      // Inspector tabs
      for (const tabBtn of this.dom.insTabs) {
        tabBtn.addEventListener('click', () => {
          const target = tabBtn.dataset.tab;
          for (const btn of this.dom.insTabs) {
            const active = btn.dataset.tab === target;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', String(active));
          }
          for (const [k, pane] of Object.entries(this.dom.insPanes)) {
            pane.classList.toggle('is-active', k === target);
          }
        });
      }

      // Modal controls
      const toggleModal = (force) => {
        const isHidden = this.dom.shortcutsModal.hidden;
        this.dom.shortcutsModal.hidden = force !== undefined ? !force : !isHidden;
      };
      this.dom.btnShortcuts.addEventListener('click', () => toggleModal());
      this.dom.btnCloseModal.addEventListener('click', () => toggleModal(false));
      this.dom.shortcutsModal.addEventListener('click', (e) => {
        if (e.target === this.dom.shortcutsModal) toggleModal(false);
      });

      // Keyboard shortcuts (ignored when typing inside inputs)
      document.addEventListener('keydown', (e) => {
        const tag = (e.target && e.target.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

        if (e.key === 'Escape' && !this.dom.shortcutsModal.hidden) {
          toggleModal(false);
          return;
        }
        if (e.key === '?') {
          e.preventDefault();
          toggleModal();
        } else if (e.key === ' ') {
          e.preventDefault();
          this.timeline.toggle();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.timeline.stepForward();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.timeline.stepBackward();
        } else if (e.key === 'Home') {
          e.preventDefault();
          this.timeline.jumpStart();
        } else if (e.key === 'End') {
          e.preventDefault();
          this.timeline.jumpEnd();
        } else if (e.key === 'f' || e.key === 'F') {
          e.preventDefault();
          this.viewport.fitToBounds();
        } else if (e.key === '1' && this.plugins[0]) {
          this.switchSimulator(this.plugins[0].id);
        } else if (e.key === '2' && this.plugins[1]) {
          this.switchSimulator(this.plugins[1].id);
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    DSViz.app = new DSVizApp();
  });
})(window.DSViz);
