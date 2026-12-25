;(() => {
  "use strict";

  const workspace = $("workspace-nav");
  const core = $("workspace-primary");
  const advanced = $("workspace-advanced");
  const toggle = $("workspace-advanced-toggle");
  const coreRoutes = [
    ["Company explorer", "explore12", false, "#company", "Filings and fundamentals"],
    ["Attribution", "s8", false, "#attribution", "Drivers of past returns"],
    ["Stress Test", "stress", false, "#stress", "Range of potential losses"],
    ["Validation", "validation12", false, "#optimizer", "Backtest and locked study"]
  ];
  const extraRoutes = [
    ["Factor lab", "f55"],
    ["Portfolio", "pm7"],
    ["Backtest", "bt"],
    ["Research desk", "team10", true],
    ["Monitor", "desk9", true],
    ["Filing analyst", "desk"],
    ["Financials", "research"],
    ["Valuation lab", "lab"],
    ["Committee", "c6"]
  ];
  const legacyRoutes = new Map([...bar.children].map(button => [button.textContent.trim(), button]));
  if ([...coreRoutes, ...extraRoutes].some(([label]) => !legacyRoutes.has(label))) return;

  const buttons = new Map();
  const paths = new Map(coreRoutes.map(([label, , , path]) => [path, legacyRoutes.get(label)]));
  const routePaths = new Map(Array.from(paths, ([path, route]) => [route, path]));
  let currentPanel;
  let currentButton;
  let headingEffects = [];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const marker = document.createElement('span');
  marker.className = 'workspace-active-marker';
  marker.setAttribute('aria-hidden', 'true');
  marker.hidden = true;
  core.append(marker);

  function positionMarker(button) {
    if (!button || button.parentNode !== core) {
      marker.hidden = true;
      return;
    }
    marker.style.setProperty('--marker-x', button.offsetLeft + 'px');
    marker.style.setProperty('--marker-y', (button.offsetTop + 8) + 'px');
    marker.style.height = (button.offsetHeight - 16) + 'px';
    marker.hidden = false;
  }

  function stopHeadingMotion() {
    for (const effect of headingEffects) effect.cancel();
    headingEffects = [];
  }

  function playHeadingMotion(panel) {
    stopHeadingMotion();
    if (reducedMotion.matches) return;
    const masthead = panel?.querySelector('.banner12,.hero8,.stress-hero');
    const heading = masthead?.querySelector('h1,h2');
    if (!heading) return;
    let sweep = masthead.querySelector('.workspace-route-sweep');
    if (!sweep) {
      sweep = document.createElement('span');
      sweep.className = 'workspace-route-sweep';
      sweep.setAttribute('aria-hidden', 'true');
      masthead.append(sweep);
    }
    headingEffects = [
      sweep.animate([
        {opacity:0, transform:'translateX(-55%)'},
        {opacity:.55, offset:.38},
        {opacity:0, transform:'translateX(55%)'},
      ], {duration:360, easing:'cubic-bezier(.16,.7,.35,1)'}),
      heading.animate([
        {opacity:.68, transform:'translateY(5px)'},
        {opacity:1, transform:'translateY(0)'},
      ], {duration:250, easing:'cubic-bezier(.16,.7,.35,1)'}),
    ];
  }
  function addRoutes(group, routes) {
    for (const [label, panelId, , , purpose] of routes) {
      const route = legacyRoutes.get(label);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "workspace-route";
      button.setAttribute("aria-label", label);
      button.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-controls", panelId);
      const title = document.createElement("span");
      title.className = "workspace-route-title";
      title.textContent = label;
      button.append(title);
      if (purpose) {
        const hint = document.createElement("span");
        hint.className = "workspace-route-purpose";
        hint.textContent = purpose;
        button.append(hint);
      }
      const arrow = document.createElement("span");
      arrow.className = "workspace-arrow";
      arrow.setAttribute("aria-hidden", "true");
      button.append(arrow);
      button.addEventListener("click", () => route.click());
      group.append(button);
      buttons.set(route, button);
    }
  }

  function showAdvanced(expanded) {
    advanced.hidden = !expanded;
    toggle.setAttribute("aria-expanded", String(expanded));
  }

  function markRoute(route) {
    const active = buttons.get(route);
    if (!active) return;
    for (const button of buttons.values()) button.setAttribute("aria-pressed", String(button === active));
    showAdvanced(active.parentNode === advanced);
    const panel = $(active.getAttribute("aria-controls"));
    if (panel !== currentPanel) {
      if (currentPanel) playHeadingMotion(panel);
      currentPanel = panel;
    }
    currentButton = active;
    positionMarker(active);
    const path = routePaths.get(route) ?? '';
    if (location.hash !== path && (path || paths.has(location.hash))) {
      const url = new URL(location.href);
      url.hash = path;
      history.replaceState(history.state, '', url);
    }
  }

  const offline = location.protocol !== 'http:' || location.hostname !== '127.0.0.1';
  addRoutes(core, coreRoutes);
  addRoutes(advanced, extraRoutes.filter(([, , needsLauncher]) => !offline || !needsLauncher));
  toggle.addEventListener("click", () => showAdvanced(advanced.hidden));
  bar.addEventListener("click", event => markRoute(event.target));
  $("workspace-advanced-note").hidden = !offline;
  const mode = $("workspace-mode");
  mode.dataset.edition = offline ? "offline" : "local";
  mode.textContent = offline
    ? "Offline · Bundled data"
    : "Local app · Market dates shown in each view";

  document.body.classList.add('axiom-workspace-ready');
  workspace.hidden = false;
  const markerLayout = new ResizeObserver(() => positionMarker(currentButton));
  markerLayout.observe(core);
  for (const button of core.querySelectorAll('.workspace-route')) markerLayout.observe(button);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) stopHeadingMotion();
  });
  bar.hidden = true;
  bar.setAttribute('aria-hidden','true');
  function openHashRoute() {
    const route = paths.get(location.hash);
    if (route && buttons.get(route)?.getAttribute('aria-pressed') !== 'true') route.click();
  }
  addEventListener('hashchange', openHashRoute);
  if (!$('stress').hidden) markRoute(legacyRoutes.get('Stress Test'));
  else if (paths.has(location.hash)) openHashRoute();
  else (document.querySelector('meta[name="axiom-live-study"]') ? legacyRoutes.get('Validation') : legacyRoutes.get('Company explorer')).click();
})();
