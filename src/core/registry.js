/**
 * Plugin Registry for Data Structure Simulators.
 *
 * Every simulator registers a SimulatorDefinition object implementing:
 *   - id: string (unique URL-safe identifier)
 *   - name: string (display title)
 *   - shortName: string (compact tab label)
 *   - category: string (e.g. 'Range Query Tree', 'Disjoint Sets')
 *   - tagline: string
 *   - legend: Array<{ label: string, token: string }>
 *   - complexity: Array<{ op: string, time: string, space?: string }>
 *   - pseudocode: Record<string, string[]>
 *   - createController(callbacks): SimulatorController
 *   - renderControls(container, controller): void
 *   - renderScene(svgLayer, frame, helpers): { bounds }
 *   - renderInspector(container, frame, controller): void
 */
(function (DSViz) {
  'use strict';

  const plugins = new Map();
  const order = [];

  const REQUIRED_FIELDS = [
    'id',
    'name',
    'shortName',
    'createController',
    'renderControls',
    'renderScene',
    'renderInspector'
  ];

  DSViz.registry = {
    register(definition) {
      if (!definition || typeof definition !== 'object') {
        throw new Error('Simulator definition must be an object.');
      }
      for (const field of REQUIRED_FIELDS) {
        if (!(field in definition)) {
          throw new Error(`Simulator "${definition.id || 'unknown'}" is missing required field "${field}".`);
        }
      }
      if (!plugins.has(definition.id)) {
        order.push(definition.id);
      }
      plugins.set(definition.id, definition);
      return definition;
    },

    get(id) {
      return plugins.get(id) || null;
    },

    list() {
      return order.map((id) => plugins.get(id));
    }
  };
})(window.DSViz);
