(() => {
  const tabs = [...document.querySelectorAll('.tabs a')];
  const panels = tabs.map(tab => document.querySelector(tab.hash));
  const bar = document.querySelector('.tabs');
  bar.setAttribute('role', 'tablist');
  tabs.forEach((tab, i) => {
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panels[i].id);
    panels[i].setAttribute('role', 'tabpanel');
  });
  // The three tabs have independent searches. Build the index for a tab only
  // on its first query, using the existing names and download labels.
  const filter = document.querySelector('#find-asset');
  const status = document.querySelector('#matches');
  const prompts = {
    fonts: 'Find a font by name',
    icons: 'Find an icon by name or ID',
    dropcaps: 'Find an alphabet by name',
  };
  const searches = new Map();
  const groups = document.querySelector('#font-groups');
  let active;
  let fontGroup = '';
  function showMatches() {
    const search = searches.get(active);
    const terms = filter.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    search.query = filter.value;
    const group = active.id === 'fonts' && fontGroup;
    if (!group && !terms.length && !search.items) {
      status.textContent = '';
      return;
    }
    search.items ??= [...active.querySelectorAll('.font-item, .icon-item, .dropcap-set')].map(item => {
      const name = item.querySelector('h2')?.textContent ??
        item.querySelector('a').getAttribute('aria-label').replace(/^Download | SVG$/g, '');
      return { item, key: name.toLowerCase() };
    });
    let count = 0;
    for (const { item, key } of search.items) {
      item.hidden = (group && item.dataset.group !== group) || !terms.every(term => key.includes(term));
      if (!item.hidden) count++;
    }
    status.textContent = !terms.length && (!group || count) ? '' :
      !count && group ? 'No matches in this style. Try All fonts or another name.' :
      !count ? 'No matches. Try another name.' :
      count === 1 ? '1 match' : count.toLocaleString() + ' matches';
  }
  if (filter) {
    panels.forEach(panel => searches.set(panel, { query: '' }));
    filter.addEventListener('input', showMatches);
    filter.hidden = false;
    if (groups) {
      groups.hidden = false;
      groups.addEventListener('change', event => {
        fontGroup = event.target.value;
        showMatches();
      });
      fontGroup = groups.querySelector(':checked').value;
    }
  }
  // Show one enlarged copy outside the grid. Downloads and accessible names
  // stay on the original links, including when the user has no script.
  const detail = document.querySelector('#asset-detail');
  // Compare the actual files at CSS pixel sizes, in both ink directions.
  // Keep the full grid as the only set of download targets.
  function sizeSamples(picture, icon) {
    const samples = document.createDocumentFragment();
    for (const px of icon ? [16, 24, 32, 48] : [32, 48, 64]) {
      const pair = document.createElement('span');
      pair.style.setProperty('--sample-px', px + 'px');
      const label = document.createElement('small');
      label.textContent = px + ' px';
      for (let i = 0; i < 2; i++) {
        const sample = document.createElement('span');
        sample.append(picture.cloneNode(true));
        pair.append(sample);
      }
      pair.append(label);
      samples.append(pair);
    }
    return samples;
  }
  let enlarged;
  function preview(link) {
    if (!detail || enlarged === link) return;
    enlarged?.removeAttribute('data-enlarged');
    enlarged = link;
    detail.hidden = !link;
    if (!link) return;
    link.setAttribute('data-enlarged', '');
    const picture = link.querySelector('svg, img').cloneNode(true);
    picture.removeAttribute('loading');
    const id = link.closest('.icon-item')?.id;
    const caption = link.getAttribute('aria-label').replace(/^Download | SVG$/g, '');
    detail.querySelector('.asset-drawing').replaceChildren(picture);
    detail.querySelector('.asset-sizes').replaceChildren(sizeSamples(picture, id));
    detail.querySelector('.asset-name').textContent = id ? caption.slice(id.length + 2) : caption;
    detail.querySelector('.asset-code').textContent = id || '';
  }
  function firstMatch() {
    if (!detail) return;
    preview(active.querySelector('.icon-item:not([hidden]) a, .dropcap-set:not([hidden]) .dropcap-grid a'));
  }
  if (detail) {
    const follow = event => {
      const link = event.target.closest('.icon-item a, .dropcap-grid a');
      if (link) preview(link);
    };
    for (const panel of panels) {
      // Scrolling to keyboard focus can fire pointerover under a stationary mouse.
      panel.addEventListener('pointermove', follow);
      panel.addEventListener('focusin', follow);
    }
    filter.addEventListener('input', firstMatch);
  }
  const activate = (moveToStart = false) => {
    const chosen = Math.max(0, tabs.findIndex(tab => tab.hash === location.hash));
    active = panels[chosen];
    if (filter) {
      filter.value = searches.get(active).query;
      filter.placeholder = prompts[active.id];
      filter.setAttribute('aria-label', prompts[active.id]);
      filter.setAttribute('aria-controls', active.id);
      showMatches();
    }
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === chosen));
      tab.tabIndex = i === chosen ? 0 : -1;
      panels[i].hidden = i !== chosen;
    });
    firstMatch();
    // Keep the first matches below the sticky tabs after switching deep in a list.
    if (moveToStart === true && active.scrollIntoView &&
        active.getBoundingClientRect().top < bar.getBoundingClientRect().bottom) {
      active.scrollIntoView({ block: 'start' });
    }
  };
  bar.addEventListener('keydown', event => {
    const index = tabs.indexOf(document.activeElement);
    if (index < 0 || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    tabs[next].focus();
    history.replaceState(null, '', tabs[next].hash);
    activate(true);
  });
  tabs.forEach(tab => tab.addEventListener('click', event => {
    event.preventDefault();
    if (location.hash !== tab.hash) history.pushState(null, '', tab.hash);
    activate(true);
  }));
  window.addEventListener('hashchange', activate);
  window.addEventListener('popstate', activate);
  document.querySelector('#sample').addEventListener('input', event => {
    document.querySelectorAll('.font-preview').forEach(preview => { preview.textContent = event.target.value || event.target.defaultValue; });
  });
  const size = document.querySelector('#preview-size');
  if (size) {
    const sample = document.querySelector('#sample');
    const output = document.querySelector('#size-value');
    const reset = document.querySelector('#reset-preview');
    const updateSize = () => {
      panels[0].style.setProperty('--sample-size', size.value / 16 + 'rem');
      output.value = size.value + ' px';
      size.setAttribute('aria-valuetext', size.value + ' pixels');
    };
    size.closest('label').hidden = reset.hidden = false;
    size.addEventListener('input', updateSize);
    reset.addEventListener('click', () => {
      size.value = size.defaultValue;
      sample.value = sample.defaultValue;
      sample.dispatchEvent(new Event('input'));
      updateSize();
    });
    updateSize();
  }
  const fontItems = [...document.querySelectorAll('.font-item')];
  // Offer comparison only after the actual face has loaded. Keep the pinned
  // sample outside the filtered results, on the same size and text controls.
  const pinned = document.querySelector('#pinned-face');
  let selected;
  function selectFace(button) {
    if (selected) {
      selected.setAttribute('aria-pressed', 'false');
      selected.textContent = 'Pin';
    }
    selected = button;
    pinned.hidden = !button;
    if (!button) return;
    const item = button.closest('.font-item');
    const original = item.querySelector('.font-preview');
    const preview = pinned.querySelector('.font-preview');
    preview.style.fontFamily = original.style.fontFamily;
    preview.textContent = original.textContent;
    pinned.querySelector('strong').textContent = item.querySelector('h2').textContent;
    button.setAttribute('aria-pressed', 'true');
    button.textContent = 'Pinned';
  }
  if (pinned) {
    const toolbar = pinned.parentElement;
    pinned.querySelector('button').addEventListener('click', () => {
      selectFace(null);
      document.querySelector('#sample').focus({ preventScroll: true });
    });
    const measure = () => {
      const height = toolbar.offsetHeight;
      toolbar.classList.toggle('in-flow', height > window.innerHeight * .4);
      panels[0].style.setProperty('--bar-height', height + 'px');
    };
    if (window.ResizeObserver) new ResizeObserver(measure).observe(toolbar);
    else toolbar.classList.add('in-flow');
    window.addEventListener('resize', measure);
  }
  function offerPin(item) {
    if (!pinned || item.querySelector('.pin-face')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pin-face';
    button.textContent = 'Pin';
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', 'Pin ' + item.querySelector('h2').textContent + ' for comparison');
    button.addEventListener('click', () => {
      selectFace(selected === button ? null : button);
      if (button.getBoundingClientRect().top < pinned.parentElement.getBoundingClientRect().bottom) {
        button.scrollIntoView({block: 'center'});
      }
    });
    item.querySelector('header').insertBefore(button, item.querySelector('nav'));
  }
  const loadFont = async item => {
    if (item.dataset.fontStatus === 'loading' || item.dataset.fontStatus === 'loaded') return;
    item.dataset.fontStatus = 'loading';
    try {
      const font = new FontFace(item.dataset.fontFamily, `url("${item.dataset.fontUrl}")`, {display: 'swap'});
      await font.load();
      document.fonts.add(font);
      item.querySelector('.font-preview').style.fontFamily = `"${item.dataset.fontFamily}",${item.dataset.fontFallback}`;
      item.dataset.fontStatus = 'loaded';
      offerPin(item);
    } catch {
      item.dataset.fontStatus = 'error';
      item.querySelector('.font-preview').title = 'Font could not load. Use the download link to get the font file.';
    }
  };
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          loadFont(entry.target);
          observer.unobserve(entry.target);
        }
      });
    }, {rootMargin: '350px 0px'});
    fontItems.forEach(item => observer.observe(item));
  } else {
    const loadVisible = () => {
      if (document.querySelector('#fonts').hidden) return;
      fontItems.forEach(item => {
        if (item.hidden) return;
        const bounds = item.getBoundingClientRect();
        if (bounds.bottom >= -350 && bounds.top <= window.innerHeight + 350) loadFont(item);
      });
    };
    window.addEventListener('scroll', loadVisible, {passive: true});
    window.addEventListener('resize', loadVisible);
    window.addEventListener('hashchange', loadVisible);
    window.addEventListener('popstate', loadVisible);
    tabs.forEach(tab => tab.addEventListener('click', loadVisible));
    bar.addEventListener('keydown', loadVisible);
    filter?.addEventListener('input', loadVisible);
    requestAnimationFrame(loadVisible);
  }
  document.querySelector('#fonts').addEventListener('focusin', event => {
    const item = event.target.closest('.font-item');
    if (item) loadFont(item);
  });
  activate();
})();
