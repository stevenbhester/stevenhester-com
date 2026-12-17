// Snuffed landing page: join or start a league, then hand over to the app in play/.
(function () {
  'use strict';
  var API = /(^|\.)stevenhester\.com$/.test(location.hostname)
    ? 'https://music-grid-io-42616e204fd3.herokuapp.com/sv'
    : '/sv';
  var KEY = 'snuffed:session';
  var $ = function (id) { return document.getElementById(id); };

  // A saved session: the page's "Join a league" buttons open the league instead.
  var session = null;
  try { session = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { session = null; }
  if (session && session.code && session.token) {
    document.querySelectorAll('[data-league-link]').forEach(function (a) {
      a.setAttribute('href', 'play/');
      var arrow = a.querySelector('svg');
      a.textContent = 'Open your league';
      if (arrow) a.appendChild(arrow);
    });
  }

  // Join or start: the two tabs of the form. system.js shows the panels; this only picks one.
  var tabJoin = $('tab-join'), tabStart = $('tab-start');
  function mode(which) {
    var tab = which === 'start' ? tabStart : tabJoin;
    if (tab && tab.getAttribute('aria-selected') !== 'true') tab.click();
  }
  document.querySelectorAll('a[href="#join"]').forEach(function (a) {
    a.addEventListener('click', function () { mode(a.dataset.mode === 'start' ? 'start' : 'join'); });
  });

  // "My own cast" shows the cast field and makes it required.
  var season = $('s-season'), castField = $('s-cast-field'), cast = $('s-cast');
  function seasonChanged() {
    var custom = season.value === 'custom';
    castField.hidden = !custom;
    cast.required = custom;
    if (!custom) { cast.removeAttribute('aria-invalid'); $('s-cast-err').hidden = true; }
  }
  if (season) { season.addEventListener('change', seasonChanged); seasonChanged(); }

  // ?league=CODE: the invite link fills the code and waits at the name.
  var invite = new URLSearchParams(location.search).get('league');
  if (invite && $('j-code')) {
    $('j-code').value = invite.trim().toUpperCase().slice(0, 16);
    window.addEventListener('load', function () {
      mode('join');
      $('join').scrollIntoView();
      $('j-name').focus({ preventScroll: true });
    });
  }

  function fieldError(form, name, text) {
    var el = form.elements[name];
    if (!el) return false;
    var err = $(el.id + '-err');
    el.setAttribute('aria-invalid', 'true');
    if (err) { err.textContent = text; err.hidden = false; }
    el.focus();
    return true;
  }

  // The server's message goes under the field it is about, else on the status line.
  function showServerError(form, text) {
    var t = String(text || '').toLowerCase();
    var name = /pin/.test(t) ? 'pin'
      : /cast/.test(t) ? 'cast'
      : /code|no league|league (was )?not found|no such league/.test(t) ? 'code'
      : /league name/.test(t) ? 'league'
      : /name/.test(t) ? 'name' : '';
    if (!(name && fieldError(form, name, text))) return text;
    return '1 field to fix.';
  }

  function wire(form, path, body) {
    if (!form) return;
    var status = form.querySelector('[data-form-status]');
    var button = form.querySelector('[type="submit"]');
    form.addEventListener('submit', function (e) {
      e.preventDefault();                      // signs in by fetch; never a page load
      if (!form.checkValidity()) return;       // system.js has put each reason under its field
      var wait = setTimeout(function () { status.textContent = 'Signing in'; }, 300);
      button.disabled = true; button.setAttribute('aria-busy', 'true');
      fetch(API + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body(form))
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) { return { ok: res.ok, data: data }; });
      }).then(function (r) {
        clearTimeout(wait);
        if (!r.ok || !r.data.token) {
          status.textContent = showServerError(form, r.data.error || 'That did not work. Check the fields and try again.');
          return;
        }
        localStorage.setItem(KEY, JSON.stringify({ code: r.data.code, token: r.data.token, playerId: r.data.playerId, name: r.data.name }));
        location.href = 'play/';
      }).catch(function () {
        clearTimeout(wait);
        status.textContent = 'Not sent: the connection failed. What you typed is still here; try again.';
      }).then(function () {
        button.disabled = false; button.removeAttribute('aria-busy');
      });
    });
  }

  var val = function (form, name) { return form.elements[name].value.trim(); };
  wire($('join-form'), '/join', function (f) {
    return { code: val(f, 'code').toUpperCase(), name: val(f, 'name'), pin: val(f, 'pin') };
  });
  wire($('start-form'), '/leagues', function (f) {
    var custom = f.elements.season.value === 'custom';
    return { league: val(f, 'league'), name: val(f, 'name'), pin: val(f, 'pin'), season: f.elements.season.value, cast: custom ? val(f, 'cast') : '' };
  });
})();
