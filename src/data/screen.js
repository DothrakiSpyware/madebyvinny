// Every word on the front screen (the world view), with a default for each.
// The editor's "Front page" tab saves changes into site.json → "screen"; anything left out
// there falls back to the defaults below. Used by the site and by the editor.

export const SCREEN_DEFAULTS = {
  brand: { small: 'made by', big: 'vinny' }, // the badge in the top-left corner
  listButton: 'List view',
  hint: 'Click something to look closer', // bottom-right, on computers
  hintTouch: 'Tap twice to go in · swipe to look around', // bottom-right, on phones
  clockLabel: 'Stamford', // before the time in the bottom-left
  goIn: 'Click to go in', // under a name when you hover something
  goInTouch: 'Tap again to go in',
  comingSoonLabel: 'Coming soon', // under a name when it isn't live yet
  comingSoonMessage: 'Coming soon. Still tuning it.', // the pop-up when you click it
  lockedName: 'Cabin',
  lockedTitle: 'Access denied', // the pop-up title when you click the cabin
  backButton: '[ESC] Step back', // the button in the terminal
  present: {
    enabled: true, // the wrapped present that opens the site (once per visit)
    to: 'whoever found this early',
    message: ['Still wrapping this one.', 'Things will move, break and change while I build it.'],
    from: 'Vinny',
    stamp: 'Beta',
    finishLabel: 'Finished by',
    finish: '2027-01-01', // YYYY-MM-DD; the countdown counts to it
    ribbon: 'WORK IN PROGRESS ✦ BETA',
    button: 'Click to unwrap',
    buttonTouch: 'Tap to unwrap',
  },
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** defaults, overlaid with whatever was saved (empty boxes keep the default) */
export function withDefaults(saved = {}, defs = SCREEN_DEFAULTS) {
  const out = {};
  for (const [k, d] of Object.entries(defs)) {
    const v = saved?.[k];
    out[k] = isObj(d) ? withDefaults(v, d) : v === undefined || v === null || v === '' ? d : v;
  }
  return out;
}
