/**
 * Core namespace and shared utilities for Data Structure Simulators (DSViz).
 * Designed with zero external dependencies so simulators run directly via
 * file://, any local HTTP server, or GitHub Pages.
 */
(function (global) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const DSViz = (global.DSViz = global.DSViz || {});

  DSViz.SVG_NS = SVG_NS;

  DSViz.utils = {
    deepClone(obj) {
      if (obj === null || typeof obj !== 'object') return obj;
      if (Array.isArray(obj)) return obj.map(DSViz.utils.deepClone);
      const out = {};
      for (const key of Object.keys(obj)) {
        out[key] = DSViz.utils.deepClone(obj[key]);
      }
      return out;
    },

    clamp(val, min, max) {
      return Math.max(min, Math.min(max, val));
    },

    escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    formatNumber(val) {
      if (val === Infinity) return '+∞';
      if (val === -Infinity) return '-∞';
      if (val === null || val === undefined || Number.isNaN(val)) return '—';
      return String(val);
    },

    createSvgEl(tag, attrs = {}, textContent = null) {
      const el = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) {
          el.setAttribute(k, String(v));
        }
      }
      if (textContent !== null && textContent !== undefined) {
        el.textContent = String(textContent);
      }
      return el;
    },

    createEl(tag, attrs = {}, children = []) {
      const el = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null) continue;
        if (k === 'className') el.className = v;
        else if (k === 'text') el.textContent = String(v);
        else if (k === 'html') el.innerHTML = String(v);
        else if (k.startsWith('on') && typeof v === 'function') {
          el.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (k === 'dataset' && typeof v === 'object') {
          for (const [dk, dv] of Object.entries(v)) {
            el.dataset[dk] = String(dv);
          }
        } else {
          el.setAttribute(k, String(v));
        }
      }
      for (const child of children) {
        if (child === null || child === undefined) continue;
        if (typeof child === 'string' || typeof child === 'number') {
          el.appendChild(document.createTextNode(String(child)));
        } else {
          el.appendChild(child);
        }
      }
      return el;
    },

    parseIntList(str, { minLen = 1, maxLen = 16, minVal = -999, maxVal = 999 } = {}) {
      const parts = String(str)
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length < minLen) {
        return { ok: false, error: `Please enter at least ${minLen} integer(s).` };
      }
      if (parts.length > maxLen) {
        return { ok: false, error: `Please enter at most ${maxLen} integers for clean rendering.` };
      }
      const nums = [];
      for (const p of parts) {
        if (!/^-?\d+$/.test(p)) {
          return { ok: false, error: `"${p}" is not a valid integer.` };
        }
        const n = parseInt(p, 10);
        if (n < minVal || n > maxVal) {
          return { ok: false, error: `Value ${n} must be between ${minVal} and ${maxVal}.` };
        }
        nums.push(n);
      }
      return { ok: true, values: nums };
    }
  };
})(window);
