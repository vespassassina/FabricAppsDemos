// Minimal DOM shim shared by D75 tests (copied from the D74 track-a test).
const styleLog = [];
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------------------------------------------------------------------------
// DOM shim
// ---------------------------------------------------------------------------

class FakeEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.detail = init.detail;
    this.key = init.key;
    this.bubbles = Boolean(init.bubbles);
    this.target = null;
    this.currentTarget = null;
    this._stopped = false;
  }
  preventDefault() {}
  stopPropagation() { this._stopped = true; }
}

function dispatchPath(start, event) {
  if (!event.target) event.target = start;
  let current = start;
  while (current) {
    event.currentTarget = current;
    const handler = current[`on${event.type}`];
    if (typeof handler === 'function') handler.call(current, event);
    for (const fn of current.listeners.get(event.type) ?? []) fn(event);
    if (event._stopped || !event.bubbles) break;
    current = current.parentNode;
  }
  return true;
}

class El {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase();
    this.doc = doc;
    this.namespaceURI = null;
    this.attributes = new Map();
    this.children = [];
    this.parentNode = null;
    this.listeners = new Map();
    this._text = '';
    this._classes = new Set();
    this.hidden = false;
    this.value = '';
    this.open = false;
    this.checked = false;
    this.disabled = false;
    this.readOnly = false;
    this.style = { setProperty: (name) => { styleLog.push(`${this.tagName}:${name}`); } };
    this.classList = {
      contains: name => this._classes.has(name),
      add: (...names) => { names.forEach(n => this._classes.add(n)); this._syncClass(); },
      remove: (...names) => { names.forEach(n => this._classes.delete(n)); this._syncClass(); },
      toggle: (name, force) => {
        const on = force === undefined ? !this._classes.has(name) : Boolean(force);
        if (on) this._classes.add(name); else this._classes.delete(name);
        this._syncClass();
        return on;
      },
    };
    const attrName = prop => 'data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
    this.dataset = new Proxy({}, {
      set: (_target, prop, val) => { this.setAttribute(attrName(prop), String(val)); return true; },
      get: (_target, prop) => this.getAttribute(attrName(prop)) ?? undefined,
    });
  }

  _syncClass() { this.attributes.set('class', [...this._classes].join(' ')); }
  get className() { return this.attributes.get('class') ?? ''; }
  set className(value) {
    this._classes = new Set(String(value || '').split(/\s+/).filter(Boolean));
    this._syncClass();
  }
  get id() { return this.attributes.get('id') ?? ''; }
  set id(value) { this.attributes.set('id', String(value)); }

  get textContent() {
    if (this.tagName === '#TEXT') return this._text;
    return this._text + this.children.map(c => c.textContent).join('');
  }
  set textContent(value) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    this._text = String(value ?? '');
  }

  set innerHTML(html) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    this._text = '';
    const stack = [this];
    const re = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9:-]+)\s*>|<([a-zA-Z0-9:-]+)([^>]*?)(\/?)>|([^<]+)/g;
    let m;
    while ((m = re.exec(String(html ?? '')))) {
      const top = stack[stack.length - 1];
      if (m[1]) {
        const closeTag = m[1].toUpperCase();
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i].tagName === closeTag) { stack.length = i; break; }
        }
      } else if (m[2]) {
        const node = new El(m[2], this.doc);
        const attrRe = /([a-zA-Z0-9_:-]+)(?:="([^"]*)")?/g;
        let am;
        while ((am = attrRe.exec(m[3]))) node.setAttribute(am[1], am[2] !== undefined ? unesc(am[2]) : '');
        top.appendChild(node);
        if (!m[4] && !VOID.has(node.tagName)) stack.push(node);
      } else if (m[5]) {
        const text = new El('#text', this.doc);
        text._text = unesc(m[5]);
        top.appendChild(text);
      }
    }
  }

  setAttribute(name, value) {
    const s = String(value);
    if (name === 'style') styleLog.push(`${this.tagName}:style`);
    if (name === 'class') { this.className = s; return; }
    this.attributes.set(name, s);
    if (name === 'value') this.value = s;
    if (name === 'readonly') this.readOnly = true;
    if (name === 'disabled') this.disabled = true;
  }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
  hasAttribute(name) { return this.attributes.has(name); }
  removeAttribute(name) {
    this.attributes.delete(name);
    if (name === 'disabled') this.disabled = false;
  }

  get isConnected() {
    let node = this;
    while (node.parentNode) node = node.parentNode;
    return node === this.doc.documentElement;
  }
  get selectedIndex() { return 0; }
  get firstChild() { return this.children[0] ?? null; }
  get nextElementSibling() { return this._sibling(1); }
  get previousElementSibling() { return this._sibling(-1); }
  _sibling(step) {
    const siblings = this.parentNode?.children ?? [];
    for (let i = siblings.indexOf(this) + step; i >= 0 && i < siblings.length; i += step) {
      if (siblings[i].tagName !== '#text') return siblings[i];
    }
    return null;
  }

  remove() {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter(c => c !== this);
    this.parentNode = null;
  }
  insertBefore(child, refNode) {
    if (!child) return child;
    if (!refNode) return this.appendChild(child);
    child.remove();
    child.parentNode = this;
    const at = this.children.indexOf(refNode);
    if (at === -1) this.children.push(child);
    else this.children.splice(at, 0, child);
    return child;
  }
  after(...nodes) {
    if (!this.parentNode) return;
    const siblings = this.parentNode.children;
    const refNode = siblings[siblings.indexOf(this) + 1] ?? null;
    for (const node of nodes) {
      const el = typeof node === 'string' ? Object.assign(new El('#text', this.doc), { _text: node }) : node;
      if (el) this.parentNode.insertBefore(el, refNode);
    }
  }
  appendChild(child) {
    if (!child) return child;
    child.remove();
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...nodes) {
    for (const node of nodes) {
      if (typeof node === 'string') {
        const text = new El('#text', this.doc);
        text._text = node;
        this.appendChild(text);
      } else if (node) {
        this.appendChild(node);
      }
    }
  }
  replaceChildren(...nodes) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    this._text = '';
    this.append(...nodes);
  }

  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  removeEventListener(type, fn) {
    const list = this.listeners.get(type);
    if (list) this.listeners.set(type, list.filter(f => f !== fn));
  }
  dispatchEvent(event) { return dispatchPath(this, event); }
  click() {
    if (this.disabled) return;
    this.dispatchEvent(new FakeEvent('click', { bubbles: true }));
  }
  focus() {}
  blur() {}
  scrollIntoView() {}
  select() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 620, height: 420 }; }

  matches(selector) { return selectorGroups(selector).some(steps => matchesSteps(this, steps, steps.length - 1)); }
  closest(selector) {
    const groups = selectorGroups(selector);
    for (let node = this; node && node.tagName !== undefined; node = node.parentNode) {
      if (groups.some(steps => matchesSteps(node, steps, steps.length - 1))) return node;
    }
    return null;
  }
  querySelectorAll(selector) { return queryAll(this, selector); }
  querySelector(selector) { return queryAll(this, selector)[0] ?? null; }
}

const VOID = new Set(['BR', 'HR', 'IMG', 'INPUT', 'META', 'LINK']);
const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

function selectorGroups(selector) {
  return String(selector).split(/,(?![^\[]*\])/).map(s => s.trim()).filter(Boolean).map(parseSelector);
}

// A step's comb is the combinator that links it to the previous step: ' ' (ancestor) or '>' (parent).
function parseSelector(group) {
  const steps = [];
  let pending = ' ';
  for (const token of group.match(/(?:\[[^\]]*\]|[^\s>\[])+|>/g) ?? []) {
    if (token === '>') { pending = '>'; continue; }
    steps.push({ comb: pending, compound: parseCompound(token) });
    pending = ' ';
  }
  return steps;
}

function parseCompound(token) {
  const compound = { tag: null, id: null, classes: [], attrs: [], lastChild: false };
  const tag = /^[a-zA-Z][\w-]*/.exec(token);
  if (tag) compound.tag = tag[0].toUpperCase();
  const rest = token.slice(tag ? tag[0].length : 0);
  const re = /#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]|:last-child/g;
  let m;
  while ((m = re.exec(rest))) {
    if (m[1]) compound.id = m[1];
    else if (m[2]) compound.classes.push(m[2]);
    else if (m[3]) compound.attrs.push([m[3], m[4]]);
    else compound.lastChild = true;
  }
  return compound;
}

function matchesCompound(el, c) {
  if (el.tagName === '#TEXT') return false;
  if (c.tag && el.tagName !== c.tag) return false;
  if (c.id !== null && el.getAttribute('id') !== c.id) return false;
  if (!c.classes.every(name => el.classList.contains(name))) return false;
  if (!c.attrs.every(([name, value]) => el.hasAttribute(name) && (value === undefined || el.getAttribute(name) === value))) return false;
  if (c.lastChild) {
    const siblings = (el.parentNode?.children ?? []).filter(x => x.tagName !== '#TEXT');
    if (siblings.at(-1) !== el) return false;
  }
  return true;
}

function matchesSteps(el, steps, i) {
  if (!el || el.tagName === '#TEXT' || !matchesCompound(el, steps[i].compound)) return false;
  if (i === 0) return true;
  if (steps[i].comb === '>') return matchesSteps(el.parentNode, steps, i - 1);
  for (let p = el.parentNode; p; p = p.parentNode) if (matchesSteps(p, steps, i - 1)) return true;
  return false;
}

function queryAll(root, selector) {
  const groups = selectorGroups(selector);
  const out = [];
  const walk = node => {
    for (const child of node.children) {
      if (child.tagName === '#TEXT') continue;
      if (groups.some(steps => matchesSteps(child, steps, steps.length - 1))) out.push(child);
      walk(child);
    }
  };
  walk(root);
  return out;
}

function makeDocument() {
  const doc = { listeners: new Map() };
  doc.documentElement = new El('html', doc);
  doc.body = new El('body', doc);
  doc.documentElement.appendChild(doc.body);
  doc.createElement = tag => new El(tag, doc);
  doc.createElementNS = (ns, tag) => {
    const node = new El(tag, doc);
    node.namespaceURI = ns;
    return node;
  };
  doc.createTextNode = text => {
    const node = new El('#text', doc);
    node._text = String(text ?? '');
    return node;
  };
  doc.querySelector = selector => queryAll(doc.body, selector)[0] ?? null;
  doc.querySelectorAll = selector => queryAll(doc.body, selector);
  doc.addEventListener = (type, fn) => {
    if (!doc.listeners.has(type)) doc.listeners.set(type, []);
    doc.listeners.get(type).push(fn);
  };
  doc.removeEventListener = (type, fn) => {
    const list = doc.listeners.get(type);
    if (list) doc.listeners.set(type, list.filter(f => f !== fn));
  };
  doc.dispatchEvent = event => {
    if (!event.target) event.target = doc;
    for (const fn of doc.listeners.get(event.type) ?? []) fn(event);
    return true;
  };
  return doc;
}

const GLOBAL_NAMES = ['document', 'navigator', 'window', 'matchMedia', 'CustomEvent', 'Event', 'Option'];

// Installs the shim as globals for one test and restores every previous global afterwards.
async function withDom(navigatorValue, run) {
  const doc = makeDocument();
  const saved = GLOBAL_NAMES.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true, enumerable: false });
  const matchMedia = () => ({ matches: false });
  define('document', doc);
  define('navigator', navigatorValue);
  define('window', { matchMedia });
  define('matchMedia', matchMedia);
  define('CustomEvent', FakeEvent);
  define('Event', FakeEvent);
  define('Option', function Option(text, value) {
    const option = doc.createElement('option');
    option.textContent = String(text);
    option.value = value;
    return option;
  });
  styleLog.length = 0;
  try {
    return await run(doc);
  } finally {
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
}

const textOf = el => el.value || el.textContent;
const isReadonly = el => el.readOnly === true || el.hasAttribute('readonly');

function makeEl(doc) {
  return (tag, attrs = {}, text = '') => {
    const node = doc.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    if (text) node.textContent = text;
    return node;
  };
}

export { withDom, queryAll, FakeEvent, styleLog, flush };
