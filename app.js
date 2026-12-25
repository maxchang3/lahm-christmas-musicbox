// @ts-check

/**
 * @typedef {'left' | 'front' | 'right'} ViewName
 *
 * @typedef {object} View
 * @property {HTMLElement} root
 * @property {HTMLElement} live
 * @property {string} src
 */

(() => {
  'use strict';

  /** @type {readonly ViewName[]} */
  const VIEW_ORDER = ['left', 'front', 'right'];

  const LIVE_STYLE = `
    :host { display: block; width: 100%; }
    svg { display: block; width: 100%; height: auto; aspect-ratio: 272 / 360; }
    :host(:not([data-playing])) .a { animation: none !important; }
  `;

  /**
   * @template {Element} T
   * @param {string} selector
   * @param {new (...args: never[]) => T} ctor
   * @param {ParentNode} [root=document]
   * @returns {T}
   */
  function expectElement(selector, ctor, root = document) {
    const element = root.querySelector(selector);
    if (!(element instanceof ctor)) {
      throw new Error(`找不到元素或类型不符：${selector}`);
    }
    return /** @type {T} */ (element);
  }

  const audio = expectElement('#audio', HTMLAudioElement);
  const toggle = expectElement('#toggle', HTMLButtonElement);
  const prev = expectElement('#prev', HTMLButtonElement);
  const next = expectElement('#next', HTMLButtonElement);

  /**
   * @param {ViewName} name
   * @returns {View}
   */
  function createView(name) {
    const root = expectElement(`.view[data-view="${name}"]`, HTMLElement);
    const live = expectElement('.live', HTMLElement, root);
    const src = live.dataset.src;
    if (!src) throw new Error(`视图 ${name} 缺少 data-src`);
    return { root, live, src };
  }

  /** @type {Record<ViewName, View>} */
  const views = {
    left: createView('left'),
    front: createView('front'),
    right: createView('right'),
  };

  /** @type {{ active: ViewName, playing: boolean }} */
  const state = { active: 'front', playing: false };

  /** 丢弃过期的 play() 失败回调 */
  let playAttempt = 0;

  function render() {
    for (const name of VIEW_ORDER) {
      const view = views[name];
      const isActive = name === state.active;
      view.root.hidden = !isActive;
      // 有 data-playing 时 SVG 运行动画，否则停在首帧
      view.live.toggleAttribute('data-playing', isActive && state.playing);
    }

    prev.disabled = state.active === 'left';
    next.disabled = state.active === 'right';
    prev.setAttribute('aria-label', state.active === 'right' ? '回正' : '向左');
    next.setAttribute('aria-label', state.active === 'left' ? '回正' : '向右');

    toggle.setAttribute('aria-label', state.playing ? '暂停音乐' : '播放音乐');
    toggle.setAttribute('aria-pressed', String(state.playing));
  }

  /**
   * @param {-1 | 1} direction
   */
  function step(direction) {
    const nextName = VIEW_ORDER.at(VIEW_ORDER.indexOf(state.active) + direction);
    if (!nextName || nextName === state.active) return;
    state.active = nextName;
    render();
  }

  async function play() {
    const attempt = ++playAttempt;
    state.playing = true;
    render();
    try {
      await audio.play();
    } catch {
      // 自动播放被拒绝或加载失败：回到暂停状态
      if (attempt !== playAttempt || !state.playing) return;
      state.playing = false;
      audio.pause();
      render();
    }
  }

  function pause() {
    playAttempt += 1;
    audio.pause();
    state.playing = false;
    render();
  }

  function togglePlay() {
    if (audio.paused) void play();
    else pause();
  }

  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  toggle.addEventListener('click', togglePlay);

  audio.addEventListener('play', () => {
    if (state.playing) return;
    state.playing = true;
    render();
  });

  audio.addEventListener('pause', () => {
    if (!state.playing) return;
    state.playing = false;
    render();
  });

  document.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    switch (event.key) {
      case ' ':
        event.preventDefault();
        if (!event.repeat) togglePlay();
        break;
      case 'ArrowLeft':
        event.preventDefault();
        step(-1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        step(1);
        break;
    }
  });

  /**
   * @param {ViewName} name
   */
  async function loadView(name) {
    const { live, src } = views[name];
    const response = await fetch(src);
    if (!response.ok) throw new Error(`加载 ${src} 失败：${response.status}`);
    const svg = await response.text();

    live.attachShadow({ mode: 'open' }).innerHTML = `<style>${LIVE_STYLE}</style>${svg}`;
  }

  render();

  for (const name of VIEW_ORDER) {
    loadView(name).catch((error) => console.error(`视图 ${name} 加载失败`, error));
  }
})();
