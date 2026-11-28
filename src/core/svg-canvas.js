/**
 * Interactive SVG Viewport with Pan, Zoom, Fit-to-View, and Standalone SVG Export.
 */
(function (DSViz) {
  'use strict';

  const { createSvgEl, clamp } = DSViz.utils;

  class SvgViewport {
    constructor(containerEl) {
      this.container = containerEl;
      this.scale = 1;
      this.tx = 0;
      this.ty = 0;
      this.lastBounds = { x: 0, y: 0, width: 800, height: 480 };
      this._dragging = false;
      this._dragStart = { x: 0, y: 0, tx: 0, ty: 0 };

      this._buildSvg();
      this._bindEvents();
    }

    _buildSvg() {
      this.container.innerHTML = '';
      this.svg = createSvgEl('svg', {
        class: 'viz-svg',
        width: '100%',
        height: '100%',
        role: 'img',
        'aria-label': 'Data structure visualization canvas'
      });

      const defs = createSvgEl('defs');
      defs.appendChild(this._createArrowMarker('arrow-default', 'var(--edge-default)'));
      defs.appendChild(this._createArrowMarker('arrow-active', 'var(--accent-cyan)'));
      defs.appendChild(this._createArrowMarker('arrow-compress', 'var(--accent-violet)'));
      defs.appendChild(this._createArrowMarker('arrow-success', 'var(--accent-emerald)'));
      defs.appendChild(this._createArrowMarker('arrow-warn', 'var(--accent-amber)'));

      // Soft highlight glow filter
      const glow = createSvgEl('filter', {
        id: 'node-glow',
        x: '-40%',
        y: '-40%',
        width: '180%',
        height: '180%'
      });
      glow.appendChild(createSvgEl('feGaussianBlur', { stdDeviation: '4', result: 'coloredBlur' }));
      const merge = createSvgEl('feMerge');
      merge.appendChild(createSvgEl('feMergeNode', { in: 'coloredBlur' }));
      merge.appendChild(createSvgEl('feMergeNode', { in: 'SourceGraphic' }));
      glow.appendChild(merge);
      defs.appendChild(glow);

      this.svg.appendChild(defs);

      this.sceneGroup = createSvgEl('g', { class: 'viz-scene-root' });
      this.svg.appendChild(this.sceneGroup);
      this.container.appendChild(this.svg);
    }

    _createArrowMarker(id, colorVar) {
      const marker = createSvgEl('marker', {
        id,
        viewBox: '0 0 10 10',
        refX: '8.5',
        refY: '5',
        markerWidth: '6.5',
        markerHeight: '6.5',
        orient: 'auto-start-reverse'
      });
      marker.appendChild(
        createSvgEl('path', {
          d: 'M 1 1.5 L 9 5 L 1 8.5 z',
          fill: colorVar
        })
      );
      return marker;
    }

    _bindEvents() {
      this.svg.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        this._dragging = true;
        this._dragStart = { x: e.clientX, y: e.clientY, tx: this.tx, ty: this.ty };
        this.svg.classList.add('is-dragging');
        this.svg.setPointerCapture(e.pointerId);
      });

      this.svg.addEventListener('pointermove', (e) => {
        if (!this._dragging) return;
        this.tx = this._dragStart.tx + (e.clientX - this._dragStart.x);
        this.ty = this._dragStart.ty + (e.clientY - this._dragStart.y);
        this._applyTransform();
      });

      const endDrag = (e) => {
        if (!this._dragging) return;
        this._dragging = false;
        this.svg.classList.remove('is-dragging');
        try {
          this.svg.releasePointerCapture(e.pointerId);
        } catch (_) {
          // ignore if pointer already released
        }
      };

      this.svg.addEventListener('pointerup', endDrag);
      this.svg.addEventListener('pointercancel', endDrag);

      this.svg.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          const rect = this.svg.getBoundingClientRect();
          const px = e.clientX - rect.left;
          const py = e.clientY - rect.top;
          const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
          this.zoomAt(px, py, factor);
        },
        { passive: false }
      );
    }

    _applyTransform() {
      this.sceneGroup.setAttribute(
        'transform',
        `translate(${this.tx.toFixed(2)}, ${this.ty.toFixed(2)}) scale(${this.scale.toFixed(4)})`
      );
    }

    zoomAt(px, py, factor) {
      const nextScale = clamp(this.scale * factor, 0.3, 2.8);
      const ratio = nextScale / this.scale;
      this.tx = px - (px - this.tx) * ratio;
      this.ty = py - (py - this.ty) * ratio;
      this.scale = nextScale;
      this._applyTransform();
    }

    zoomBy(factor) {
      const rect = this.svg.getBoundingClientRect();
      this.zoomAt(rect.width / 2, rect.height / 2, factor);
    }

    fitToBounds(bounds = this.lastBounds, padding = 28) {
      if (!bounds || bounds.width <= 0 || bounds.height <= 0) return;
      this.lastBounds = bounds;
      const rect = this.svg.getBoundingClientRect();
      const vw = Math.max(320, rect.width || 800);
      const vh = Math.max(240, rect.height || 480);

      const availW = Math.max(100, vw - padding * 2);
      const availH = Math.max(100, vh - padding * 2);
      const nextScale = clamp(Math.min(availW / bounds.width, availH / bounds.height), 0.35, 1.35);

      this.scale = nextScale;
      this.tx = (vw - bounds.width * nextScale) / 2 - bounds.x * nextScale;
      this.ty = (vh - bounds.height * nextScale) / 2 - bounds.y * nextScale;
      this._applyTransform();
    }

    render(renderFn, { autoFit = false } = {}) {
      while (this.sceneGroup.firstChild) {
        this.sceneGroup.removeChild(this.sceneGroup.firstChild);
      }
      const result = renderFn(this.sceneGroup);
      if (result && result.bounds) {
        const prev = this.lastBounds;
        const next = result.bounds;
        const sizeChanged =
          Math.abs(prev.width - next.width) > 4 || Math.abs(prev.height - next.height) > 4;
        this.lastBounds = next;
        if (autoFit || sizeChanged) {
          this.fitToBounds(next);
        }
      }
    }

    exportSvg(filename = 'data-structure-visualization.svg') {
      const b = this.lastBounds;
      const pad = 24;
      const clone = this.svg.cloneNode(true);
      clone.setAttribute('xmlns', DSViz.SVG_NS);
      clone.setAttribute('width', String(Math.ceil(b.width + pad * 2)));
      clone.setAttribute('height', String(Math.ceil(b.height + pad * 2)));
      clone.setAttribute(
        'viewBox',
        `${b.x - pad} ${b.y - pad} ${b.width + pad * 2} ${b.height + pad * 2}`
      );

      // Reset transform on cloned root so exported SVG frames cleanly
      const clonedScene = clone.querySelector('.viz-scene-root');
      if (clonedScene) {
        clonedScene.removeAttribute('transform');
      }

      // Inline computed theme variables and key SVG styles for standalone portability
      const cs = getComputedStyle(document.documentElement);
      const varNames = [
        '--bg-canvas', '--bg-surface', '--bg-elevated', '--text-primary',
        '--text-secondary', '--text-muted', '--border-subtle', '--edge-default',
        '--accent-cyan', '--accent-emerald', '--accent-amber', '--accent-violet',
        '--accent-rose', '--accent-slate', '--node-fill', '--node-stroke'
      ];
      const varCss = varNames
        .map((v) => `${v}:${cs.getPropertyValue(v).trim()};`)
        .join('');

      const bgRect = createSvgEl('rect', {
        x: b.x - pad,
        y: b.y - pad,
        width: b.width + pad * 2,
        height: b.height + pad * 2,
        fill: cs.getPropertyValue('--bg-canvas').trim() || '#0b1120'
      });
      clone.insertBefore(bgRect, clone.firstChild);

      const styleEl = createSvgEl('style');
      styleEl.textContent = `:root{${varCss}} svg{font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;}`;
      clone.insertBefore(styleEl, clone.firstChild);

      const serializer = new XMLSerializer();
      const source = '<?xml version="1.0" encoding="UTF-8"?>\n' + serializer.serializeToString(clone);
      const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  DSViz.SvgViewport = SvgViewport;
})(window.DSViz);
