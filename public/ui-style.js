// Runs before the first paint so the saved UI style does not flash. Keep in step with src/lib/uiStyle.ts.
try {
  if (localStorage.getItem('kgg.ui-style') === 'ink') document.documentElement.dataset.uiStyle = 'ink';
} catch { /* Storage may be unavailable; the default style stays. */ }
