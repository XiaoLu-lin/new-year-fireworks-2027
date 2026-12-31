/* Explicit names from NianBroken/Firework_Simulator; shared by scheduling and rendering. */
(function () {
  'use strict';
  var types = ['Crackle', 'Crossette', 'Crysanthemum', 'Falling Leaves', 'Floral', 'Ghost', 'Horse Tail', 'Palm', 'Ring', 'Strobe', 'Willow'];
  window.FireworkShells = Object.freeze({
    types: Object.freeze(types),
    ambient: Object.freeze(types.slice()),
    finale: Object.freeze(types.slice()),
    center: Object.freeze(['Crackle', 'Crossette', 'Willow'])
  });
})();
