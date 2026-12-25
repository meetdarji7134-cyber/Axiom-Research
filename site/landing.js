const trace = document.querySelector('[data-trace]');
const tabList = trace.querySelector('[data-trace-tabs]');
const tabs = [...tabList.querySelectorAll('button')];
const panels = tabs.map(tab => document.getElementById(tab.dataset.target));
const nextButton = trace.querySelector('[data-next]');
const nextLabels = ['Next: weights', 'Next: replay', 'Read from the start'];
const instrument = trace.querySelector('[data-instrument]');
const tracks = [...instrument.querySelectorAll('[data-instrument-bar]')];
const scaleNotes = [...instrument.querySelectorAll('[data-instrument-scale]')];
const cutoff = instrument.querySelector('[data-instrument-cutoff]');
const comparisonKey = instrument.querySelector('[data-instrument-key]');
const instrumentTitle = instrument.querySelector('[data-instrument-title]');
const instrumentContext = instrument.querySelector('[data-instrument-context]');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const duration = 510;
const pct = selector => Number.parseFloat(trace.querySelector(selector).textContent);
const onScale = (value, ceiling) => Math.min(value / ceiling, 1);

const scenes = [
  {
    cue: 'returns', title: 'Completed daily returns', context: 'Oct 30 cutoff',
    scales: ['126 returns in the risk estimate', ''], cutoff: 1,
    bands: [[.57,1,1], [.57,0,0], [.78,0,0], [.92,0,0]],
  },
  {
    cue: 'estimate', title: 'Estimated annual volatility', context: 'Oct 30 signal',
    scales: ['0% to 16%', ''], cutoff: 0,
    bands: [
      [.45,onScale(pct('[data-estimate="optimized"]'),16),1],
      [.68,onScale(pct('[data-estimate="equal"]'),16),1],
      [.84,0,0], [.95,0,0],
    ],
  },
  {
    cue: 'replay', title: 'Full historical replay', context: 'Jan 2023 to Nov 2026',
    scales: ['Annualized volatility · 0% to 16%', 'Net return · 0% to 100%'], cutoff: 0,
    bands: [
      [.30,onScale(pct('[data-replay="optimized-volatility"]'),16),1],
      [.43,onScale(pct('[data-replay="equal-volatility"]'),16),1],
      [.76,onScale(pct('[data-replay="optimized-return"]'),100),1],
      [.90,onScale(pct('[data-replay="equal-return"]'),100),1],
    ],
  },
];
let selected;
let interpolation;
let frame;

function coordinates(scene) {
  const values = {cutoff: scene.cutoff};
  for (const [index, [row, length, opacity]] of scene.bands.entries()) {
    values['row' + index] = row;
    values['length' + index] = length;
    values['opacity' + index] = opacity;
  }
  return values;
}

function draw(values) {
  for (const [index, line] of tracks.entries()) {
    line.style.setProperty('--row', Math.min(1, Math.max(0, values['row' + index])));
    line.style.setProperty('--length', Math.min(1, Math.max(0, values['length' + index])));
    line.style.opacity = values['opacity' + index];
  }
  cutoff.style.opacity = values.cutoff;
}

function showInstrument(active, motion) {
  if (typeof globalThis.Ola !== 'function') return;
  const scene = scenes[active];
  const target = coordinates(scene);
  const animate = motion && interpolation && !reducedMotion.matches;
  cancelAnimationFrame(frame);
  instrument.hidden = false;
  trace.dataset.instrumentReady = '';
  instrument.dataset.cue = scene.cue;
  instrumentTitle.textContent = scene.title;
  instrumentContext.textContent = scene.context;
  scaleNotes.forEach((note, index) => { note.textContent = scene.scales[index]; });
  comparisonKey.hidden = active === 0;
  if (!animate) {
    interpolation = globalThis.Ola(target, duration);
    draw(target);
    instrument.removeAttribute('data-in-motion');
    return;
  }

  interpolation.set(target);
  instrument.dataset.inMotion = '';
  const started = performance.now();
  function paint(time) {
    if (time - started >= duration) {
      draw(target);
      instrument.removeAttribute('data-in-motion');
      return;
    }
    draw(interpolation);
    frame = requestAnimationFrame(paint);
  }
  frame = requestAnimationFrame(paint);
}


function select(active) {
  const changed = selected !== undefined && selected !== active;
  selected = active;
  trace.style.setProperty('--step', active);
  for (const [index, tab] of tabs.entries()) {
    const current = index === active;
    tab.setAttribute('aria-selected', String(current));
    tab.tabIndex = current ? 0 : -1;
    panels[index].hidden = !current;
  }
  nextButton.firstChild.nodeValue = nextLabels[active] + ' ';
  showInstrument(active, changed);
}

tabList.setAttribute('role', 'tablist');
for (const [index, tab] of tabs.entries()) {
  tab.setAttribute('role', 'tab');
  tab.setAttribute('aria-controls', panels[index].id);
  panels[index].setAttribute('role', 'tabpanel');
  panels[index].setAttribute('aria-labelledby', tab.id);
  panels[index].tabIndex = 0;
  tab.addEventListener('click', () => select(index));
  tab.addEventListener('keydown', event => {
    let next;
    switch (event.key) {
      case 'ArrowLeft': next = (index - 1 + tabs.length) % tabs.length; break;
      case 'ArrowRight': next = (index + 1) % tabs.length; break;
      case 'Home': next = 0; break;
      case 'End': next = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    select(next);
    tabs[next].focus();
  });
}

nextButton.addEventListener('click', () => {
  select((selected + 1) % tabs.length);
  panels[selected].focus();
});
reducedMotion.addEventListener('change', () => showInstrument(selected, false));
select(0);
trace.dataset.interactive = '';
tabList.hidden = false;
nextButton.hidden = false;
