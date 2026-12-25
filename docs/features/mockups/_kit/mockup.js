/* The mock-ups' shared behaviour. Loaded in <head> without `defer`, so the theme is set before the
   first paint. It draws the bar (options, mode, theme, style), the header's details, each option's
   name, the icons and the tab bar. What it reads from the page: _template.html.

   A mock-up that isn't drawn for every choice says so on <html>: data-controls="mode palette" lists
   the controls it has, data-fixed-mode="light" pins one it doesn't. A script that needs the choice
   listens to `mockup:change` on document (detail: mode as light / dark, palette, style). */
;(function () {
  'use strict'

  var CONTROLS = [
    {
      key: 'mode',
      label: 'โหมด',
      options: [
        ['system', 'ตามระบบ'],
        ['light', 'สว่าง'],
        ['dark', 'มืด'],
      ],
    },
    {
      // Keep in sync with PALETTES in web/src/app/core/theme/theme.service.ts.
      key: 'palette',
      label: 'ธีม',
      options: [
        ['midnight-gold', 'Midnight'],
        ['indigo-night', 'Indigo'],
        ['gold-coin', 'Gold'],
        ['plum', 'Plum'],
      ],
    },
    {
      key: 'style',
      label: 'สไตล์',
      options: [
        ['liquid-glass', 'Liquid Glass'],
        ['classic', 'Classic'],
      ],
    },
  ]

  // Lucide outlines, as in the app: <svg class="i"><use href="#i-plus" /></svg>
  var ICONS = {
    back: '<path d="m15 18-6-6 6-6"/>',
    next: '<path d="m9 18 6-6-6-6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    plus: '<path d="M5 12h14M12 5v14"/>',
    sort: '<path d="m21 16-4 4-4-4M17 20V4M3 8l4-4 4 4M7 4v16"/>',
    transfer: '<path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4"/>',
    pencil: '<path d="M21.2 6.8a2.8 2.8 0 0 0-4-4L3.8 16.2 2 22l5.8-1.8Z"/>',
    calendar: '<path d="M8 2v4M16 2v4M3 10h18"/><rect x="3" y="4" width="18" height="18" rx="2"/>',
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM9 21v-8h6v8"/>',
    food: '<path d="M3 2v7a3 3 0 0 0 6 0V2M6 2v20M21 15V2a5 5 0 0 0-5 5v8ZM21 15v7"/>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/>',
    transactions: '<path d="M3 5h.01M3 12h.01M3 19h.01M8 5h13M8 12h13M8 19h13"/>',
    finance:
      '<path d="M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6"/><path d="M17 14h.01"/>',
    reports: '<path d="M21 12A9 9 0 1 1 12 3v9ZM21 8a9 9 0 0 0-5-5v5Z"/>',
    account: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
  }
  var TABS = [
    ['transactions', 'รายการ'],
    ['finance', 'การเงิน'],
    ['reports', 'รายงาน'],
    ['account', 'บัญชี'],
  ]

  var root = document.documentElement
  var has = (root.dataset.controls || 'mode palette style').split(' ')
  var systemDark = matchMedia('(prefers-color-scheme: dark)')
  var query = new URLSearchParams(location.search)
  var chosen = {}

  // The address wins (?mode=dark&palette=plum&style=classic, for a screenshot or a link), then the
  // last choice on this device, shared by every mock-up; else the app's defaults.
  CONTROLS.forEach(function (control) {
    if (has.indexOf(control.key) < 0) {
      var fixed = root.getAttribute('data-fixed-' + control.key)
      chosen[control.key] = fixed || control.options[0][0]
      return
    }
    var saved = null
    try {
      saved = localStorage.getItem('tpn-mock-' + control.key)
    } catch (e) {}
    var wanted = query.get(control.key) || saved
    var known = control.options.some(function (option) {
      return option[0] === wanted
    })
    chosen[control.key] = known ? wanted : control.options[0][0]
  })

  function apply() {
    var dark = chosen.mode === 'dark' || (chosen.mode === 'system' && systemDark.matches)
    root.classList.toggle('dark', dark)
    root.setAttribute('data-theme', dark ? 'dark' : 'light') // the mock-ups from before the template
    root.setAttribute('data-palette', chosen.palette)
    root.setAttribute('data-style', chosen.style)
    document.querySelectorAll('.mk-seg button').forEach(function (button) {
      button.setAttribute(
        'aria-pressed',
        String(chosen[button.dataset.key] === button.dataset.value),
      )
    })
    document.dispatchEvent(
      new CustomEvent('mockup:change', {
        detail: { mode: dark ? 'dark' : 'light', palette: chosen.palette, style: chosen.style },
      }),
    )
  }

  function el(tag, className, text) {
    var node = document.createElement(tag)
    if (className) node.className = className
    if (text) node.textContent = text
    return node
  }

  function icon(name) {
    return '<svg class="i" aria-hidden="true"><use href="#i-' + name + '"/></svg>'
  }

  function drawIcons() {
    var symbols = Object.keys(ICONS).map(function (name) {
      return '<symbol id="i-' + name + '" viewBox="0 0 24 24">' + ICONS[name] + '</symbol>'
    })
    document.body.insertAdjacentHTML('beforeend', '<svg style="display: none">' + symbols.join('') + '</svg>')
  }

  function drawBar(options) {
    var bar = el('div', 'mk-bar')
    var inner = bar.appendChild(el('div'))
    var nav = inner.appendChild(el('nav', 'mk-nav'))
    nav.setAttribute('aria-label', 'ทางเลือก')
    options.forEach(function (option) {
      var link = nav.appendChild(el('a', '', option.dataset.label || option.id))
      link.href = '#' + option.id
    })
    CONTROLS.forEach(function (control) {
      if (has.indexOf(control.key) < 0) return
      var group = inner.appendChild(el('div', 'mk-control'))
      group.appendChild(el('span', '', control.label))
      var segment = group.appendChild(el('div', 'mk-seg'))
      segment.setAttribute('role', 'group')
      segment.setAttribute('aria-label', control.label)
      control.options.forEach(function (option) {
        var button = segment.appendChild(el('button'))
        button.type = 'button'
        button.dataset.key = control.key
        button.dataset.value = option[0]
        if (control.key === 'palette') {
          button.appendChild(el('i', 'mk-dot')).setAttribute('data-palette', option[0])
        }
        button.append(option[1])
        button.addEventListener('click', function () {
          chosen[control.key] = option[0]
          try {
            localStorage.setItem('tpn-mock-' + control.key, option[0])
          } catch (e) {}
          apply()
        })
      })
    })
    document.body.prepend(bar)
  }

  function drawHead(head) {
    var data = head.dataset
    var meta = el('p', 'mk-meta')
    if (data.doc) {
      var link = meta.appendChild(el('a', '', data.doc + '.md'))
      link.href = '../' + data.doc + '.md'
      meta.append(' · ')
    }
    meta.append(
      'รอบ ' + (data.round || '1') + ' · ' + data.date + ' · ' +
        (data.chosen === 'done'
          ? 'ตัดสินใจแล้ว'
          : data.chosen
            ? 'เลือก ' + data.chosen + ' แล้ว'
            : 'รอเลือก'),
    )
    head.prepend(meta)
  }

  function drawOption(option, picks) {
    var title = option.querySelector('h2')
    title.prepend(el('span', 'mk-id', option.dataset.label || option.id))
    if (picks.indexOf(option.id) >= 0) {
      title.append(el('span', 'mk-tag chosen', 'เลือกแล้ว'))
    } else if (option.hasAttribute('data-recommended')) {
      title.append(el('span', 'mk-tag', 'แนะนำ'))
    }
  }

  function drawTabBar(host) {
    var active = TABS.findIndex(function (tab) {
      return tab[0] === host.dataset.tabbar
    })
    function tab(item, index, withName) {
      return (
        '<span class="tab' + (index === active ? ' active' : '') + '">' +
        icon(item[0]) + (withName ? item[1] : '') + '</span>'
      )
    }
    var glass = TABS.map(function (item, index) {
      return tab(item, index, false)
    })
    var classic = TABS.map(function (item, index) {
      return tab(item, index, true)
    })
    classic.splice(2, 0, '<span class="fab">' + icon('plus') + '</span>')
    host.innerHTML =
      '<div class="bar-glass"><div class="tpn-lg-bar">' +
      (active < 0 ? '' : '<span class="tpn-lg-lens" style="--tab:' + active + '"></span>') +
      glass.join('') + '</div><span class="tpn-lg-fab">' + icon('plus') + '</span></div>' +
      '<div class="bar-classic">' + classic.join('') + '</div>'
  }

  apply()
  systemDark.addEventListener('change', apply)
  document.addEventListener('DOMContentLoaded', function () {
    var head = document.querySelector('.mk-head')
    var options = Array.from(document.querySelectorAll('.mk-option'))
    var picks = (head.dataset.chosen || '').split(/[ ,]+/)
    drawHead(head)
    options.forEach(function (option) {
      drawOption(option, picks)
    })
    document.querySelectorAll('[data-tabbar]').forEach(drawTabBar)
    drawBar(options)
    drawIcons()
    apply()
    // The options got their ids' place only now that the bar is in.
    if (location.hash) location.replace(location.hash)
  })
})()
