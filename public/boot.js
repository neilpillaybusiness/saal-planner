// Paints the saved paper colour before the app loads, so a dark theme never flashes light.
try {
  var p = JSON.parse(localStorage.getItem('saal-paint') || 'null');
  if (p) { document.documentElement.style.background = p.stock; document.documentElement.style.colorScheme = p.scheme; }
} catch (e) { /* first visit */ }
