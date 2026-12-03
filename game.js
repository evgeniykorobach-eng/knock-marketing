/* «Кто стучится в маркетинг?» — игровая логика.
 * Все тексты, картинки и ссылки берутся из window.GAME_CONFIG (config.js). */
(function () {
  'use strict';

  var cfg = window.GAME_CONFIG;

  function $(id) { return document.getElementById(id); }

  var els = {
    screens: {
      start: $('screen-start'),
      rules: $('screen-rules'),
      game: $('screen-game'),
      final: $('screen-final')
    },
    startScene: $('start-scene'),
    startDoor: $('start-door'),
    startGuard: $('start-guard'),
    startTitle: $('start-title'),
    startIntro: $('start-intro'),
    btnStart: $('btn-start'),
    rulesTitle: $('rules-title'),
    rulesList: $('rules-list'),
    btnPlay: $('btn-play'),
    btnVoice: $('btn-voice'),
    sceneBg: $('scene-bg'),
    guard: $('guard'),
    doorWrap: $('door-wrap'),
    character: $('character'),
    silhouette: $('silhouette'),
    door: $('door'),
    knock: $('knock'),
    progress: $('progress'),
    scoreChip: $('score-chip'),
    timerFill: $('timer-fill'),
    timerNum: $('timer-num'),
    replicaText: $('replica-text'),
    askTitle: $('ask-title'),
    questions: $('questions'),
    decideTitle: $('decide-title'),
    btnOpen: $('btn-open'),
    btnClose: $('btn-close'),
    openText: $('open-text'),
    closeText: $('close-text'),
    result: $('result'),
    finalTitle: $('final-title'),
    finalScoreNum: $('final-score-num'),
    finalScoreLabel: $('final-score-label'),
    finalEnding: $('final-ending'),
    wolvesTitle: $('wolves-title'),
    wolvesNote: $('wolves-note'),
    wolvesList: $('wolves-list'),
    offerBtn: $('offer-btn'),
    btnReplay: $('btn-replay')
  };

  var state = null;
  var knockTimeout = null;

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function fmt(tpl, map) {
    return String(tpl).replace(/\{(\w+)\}/g, function (_, key) { return map[key]; });
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function showScreen(name) {
    Object.keys(els.screens).forEach(function (key) {
      els.screens[key].hidden = key !== name;
    });
    window.scrollTo(0, 0);
  }

  /* ---------- экран правил и озвучка ---------- */

  function pluralize(n, forms) {
    var d = n % 10;
    var h = n % 100;
    if (d === 1 && h !== 11) return forms[0];
    if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return forms[1];
    return forms[2];
  }

  function rulesTexts() {
    var total = Math.min(cfg.guestsCount, cfg.guests.length);
    var map = {
      total: total,
      guestsWord: pluralize(total, ['гость', 'гостя', 'гостей']),
      seconds: cfg.roundSeconds,
      secondsWord: pluralize(cfg.roundSeconds, ['секунда', 'секунды', 'секунд'])
    };
    return cfg.rules.items.map(function (item) { return fmt(item, map); });
  }

  function showRules() {
    var items = rulesTexts();
    els.rulesTitle.textContent = cfg.rules.title;
    els.rulesList.innerHTML = '';
    items.forEach(function (text) {
      els.rulesList.appendChild(el('li', null, text));
    });
    els.btnPlay.textContent = cfg.rules.playButton;
    els.btnVoice.textContent = cfg.rules.voiceButton;
    els.btnVoice.hidden = !cfg.rules.voiceEnabled;
    showScreen('rules');
    speakRules();
  }

  function speakRules() {
    if (!cfg.rules.voiceEnabled) return;
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      var text = cfg.rules.voiceIntro + ' ' + rulesTexts().join(' ') + ' ' + cfg.rules.voiceOutro;
      var utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'ru-RU';
      utterance.rate = 1;
      window.speechSynthesis.speak(utterance);
    } catch (e) { /* озвучка недоступна — правила остаются на экране */ }
  }

  function stopSpeaking() {
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (e) { /* noop */ }
    }
  }

  /* ---------- игровой процесс ---------- */

  function startGame() {
    stopSpeaking();
    stopTimer();
    clearTimeout(knockTimeout);
    state = {
      order: shuffle(cfg.guests).slice(0, Math.min(cfg.guestsCount, cfg.guests.length)),
      round: 0,
      score: 0,
      wolvesMet: [],
      asked: false,
      decided: false,
      timerId: null,
      remaining: cfg.roundSeconds
    };
    showScreen('game');
    startRound();
  }

  function currentGuest() {
    return state.order[state.round];
  }

  function startRound() {
    var g = currentGuest();
    state.asked = false;
    state.decided = false;

    // сцена: дверь закрыта, за ней силуэт
    els.doorWrap.classList.remove('open', 'leaving');
    els.character.classList.remove('pop');
    els.character.src = g.image;
    els.character.alt = g.name;
    els.silhouette.hidden = false;

    // панель
    els.progress.textContent = fmt(cfg.ui.progress, { n: state.round + 1, total: state.order.length });
    els.scoreChip.textContent = fmt(cfg.ui.score, { score: state.score });
    els.replicaText.textContent = g.firstLine;
    els.askTitle.textContent = cfg.ui.askTitle;
    els.decideTitle.textContent = cfg.ui.decideTitle;
    els.result.hidden = true;
    els.result.innerHTML = '';
    els.openText.textContent = cfg.ui.open;
    els.closeText.textContent = cfg.ui.dontOpen;
    els.btnOpen.disabled = false;
    els.btnClose.disabled = false;
    renderQuestions(g);

    // анимация стука
    els.doorWrap.classList.remove('knocking');
    els.knock.classList.remove('show');
    void els.doorWrap.offsetWidth; // перезапуск анимации
    els.doorWrap.classList.add('knocking');
    els.knock.classList.add('show');
    knockTimeout = setTimeout(function () {
      els.doorWrap.classList.remove('knocking');
      els.knock.classList.remove('show');
    }, 1400);

    startTimer();
  }

  function renderQuestions(g) {
    els.questions.innerHTML = '';
    g.questions.forEach(function (qa, idx) {
      var btn = el('button', 'btn-question', qa.q);
      btn.type = 'button';
      btn.addEventListener('click', function () { onQuestion(idx); });
      els.questions.appendChild(btn);
    });
  }

  function onQuestion(idx) {
    if (!state || state.asked || state.decided) return;
    state.asked = true;
    var qa = currentGuest().questions[idx];

    els.askTitle.textContent = cfg.ui.answerTitle;
    els.questions.innerHTML = '';
    els.questions.appendChild(el('div', 'bubble bubble--player', qa.q));
    els.questions.appendChild(el('div', 'bubble bubble--guest', qa.a));
  }

  function onDecision(open) {
    if (!state || state.decided) return;
    state.decided = true;
    stopTimer();

    var g = currentGuest();
    var correct = (open && g.type === 'goat') || (!open && g.type === 'wolf');
    if (correct) state.score += 1;
    rememberWolf(g);

    revealCharacter();
    lockControls();
    updateScoreChip();

    if (g.type === 'wolf') {
      showResult({
        kind: correct ? 'ok' : 'bad',
        icon: correct ? '✓' : '✕',
        title: correct ? cfg.ui.blockedWolfTitle : cfg.ui.openedWolfTitle,
        text: g.revealText,
        status: correct ? cfg.ui.correct : cfg.ui.incorrect
      });
    } else if (open) {
      showResult({
        kind: 'ok',
        icon: '✓',
        title: cfg.ui.openedGoatTitle,
        gift: g.gift,
        status: cfg.ui.correct
      });
    } else {
      showResult({
        kind: 'bad',
        icon: '✕',
        title: cfg.ui.blockedGoatTitle,
        text: cfg.ui.blockedGoatText + (g.gift ? g.gift.title : g.name) + '.',
        status: cfg.ui.incorrect
      });
    }
  }

  function onTimeout() {
    if (!state || state.decided) return;
    state.decided = true;
    stopTimer();

    var g = currentGuest();
    rememberWolf(g);

    els.doorWrap.classList.add('leaving');
    lockControls();

    var typeLabel = g.type === 'wolf' ? cfg.ui.typeWolf : cfg.ui.typeGoat;
    showResult({
      kind: 'time',
      icon: '⏱',
      title: cfg.ui.timeUpTitle,
      text: cfg.ui.timeUpText,
      guestCard: { name: g.name, typeLabel: typeLabel, image: g.image }
    });
  }

  function rememberWolf(g) {
    if (g.type !== 'wolf') return;
    for (var i = 0; i < state.wolvesMet.length; i++) {
      if (state.wolvesMet[i].id === g.id) return;
    }
    state.wolvesMet.push(g);
  }

  function revealCharacter() {
    els.doorWrap.classList.add('open');
    els.character.classList.add('pop');
  }

  function lockControls() {
    els.btnOpen.disabled = true;
    els.btnClose.disabled = true;
    var btns = els.questions.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) btns[i].disabled = true;
  }

  function updateScoreChip() {
    els.scoreChip.textContent = fmt(cfg.ui.score, { score: state.score });
  }

  /* ---------- таймер ---------- */

  function startTimer() {
    stopTimer();
    state.remaining = cfg.roundSeconds;
    renderTimer();
    state.timerId = setInterval(function () {
      state.remaining -= 0.1;
      if (state.remaining <= 0) {
        state.remaining = 0;
        renderTimer();
        onTimeout();
        return;
      }
      renderTimer();
    }, 100);
  }

  function stopTimer() {
    if (state && state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function renderTimer() {
    var pct = Math.max(0, state.remaining / cfg.roundSeconds * 100);
    els.timerFill.style.width = pct + '%';
    els.timerNum.textContent = Math.ceil(state.remaining) + ' с';
    els.timerFill.classList.toggle('danger', state.remaining <= 3.05);
  }

  /* ---------- результат раунда ---------- */

  function showResult(opts) {
    els.result.innerHTML = '';
    els.result.className = 'result result--' + opts.kind;

    var head = el('div', 'result-head');
    head.appendChild(el('span', 'result-icon', opts.icon));
    head.appendChild(el('span', 'result-title', opts.title));
    els.result.appendChild(head);

    if (opts.text) {
      els.result.appendChild(el('p', null, opts.text));
    }

    if (opts.guestCard) {
      var card = el('div', 'result-guest');
      var img = el('img');
      img.src = opts.guestCard.image;
      img.alt = opts.guestCard.name;
      card.appendChild(img);
      var who = el('div');
      who.appendChild(el('strong', null, opts.guestCard.name));
      who.appendChild(el('span', 'result-guest-type', opts.guestCard.typeLabel));
      card.appendChild(who);
      els.result.appendChild(card);
    }

    if (opts.gift) {
      var gift = el('div', 'gift');
      gift.appendChild(el('strong', null, opts.gift.title));
      gift.appendChild(el('p', null, opts.gift.text));
      if (opts.gift.url) {
        var link = el('a', 'gift-link', cfg.ui.giftLink);
        link.href = opts.gift.url;
        link.target = '_blank';
        link.rel = 'noopener';
        gift.appendChild(link);
      }
      els.result.appendChild(gift);
    }

    if (opts.status) {
      var okKind = opts.kind === 'ok';
      els.result.appendChild(el('span', 'status-chip status-chip--' + (okKind ? 'ok' : 'bad'), opts.status));
    }

    var isLast = state.round >= state.order.length - 1;
    var nextBtn = el('button', 'btn-next', isLast ? cfg.ui.toResults : cfg.ui.nextGuest);
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', nextRound);
    els.result.appendChild(nextBtn);

    els.result.hidden = false;
    els.result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function nextRound() {
    state.round += 1;
    if (state.round >= state.order.length) {
      showFinal();
    } else {
      startRound();
    }
  }

  /* ---------- финал ---------- */

  function showFinal() {
    stopTimer();
    var total = state.order.length;
    var score = state.score;

    els.finalTitle.textContent = cfg.ui.finalTitle;
    els.finalScoreNum.textContent = score + ' / ' + total;
    els.finalScoreLabel.textContent = cfg.ui.finalScoreLabel;

    var ending = cfg.endings[0];
    for (var i = 0; i < cfg.endings.length; i++) {
      if (score >= cfg.endings[i].min && score <= cfg.endings[i].max) {
        ending = cfg.endings[i];
        break;
      }
    }
    els.finalEnding.textContent = ending.text;

    els.wolvesTitle.textContent = cfg.ui.wolvesTitle;
    els.wolvesNote.textContent = cfg.ui.wolvesNote;
    els.wolvesList.innerHTML = '';
    if (state.wolvesMet.length === 0) {
      els.wolvesList.appendChild(el('p', 'wolves-empty', cfg.ui.noWolves));
    } else {
      state.wolvesMet.forEach(function (wolf) {
        var item = el('div', 'wolf-item');
        var img = el('img');
        img.src = wolf.image;
        img.alt = wolf.name;
        item.appendChild(img);
        var body = el('div');
        body.appendChild(el('strong', null, wolf.name));
        body.appendChild(el('p', null, wolf.revealText));
        item.appendChild(body);
        els.wolvesList.appendChild(item);
      });
    }

    els.offerBtn.textContent = cfg.offer.buttonText;
    els.offerBtn.href = cfg.offer.url;
    els.btnReplay.textContent = cfg.ui.replay;

    showScreen('final');
  }

  /* ---------- инициализация ---------- */

  function init() {
    document.title = cfg.title;
    els.startTitle.textContent = cfg.title;
    els.startIntro.textContent = cfg.intro;
    els.btnStart.textContent = cfg.startButtonText;

    els.startScene.src = cfg.assets.scene;
    els.startDoor.src = cfg.assets.door;
    els.startGuard.src = cfg.assets.guard;
    els.sceneBg.src = cfg.assets.scene;
    els.door.src = cfg.assets.door;
    els.guard.src = cfg.assets.guard;
    els.silhouette.src = cfg.assets.silhouette;

    els.btnStart.addEventListener('click', showRules);
    els.btnPlay.addEventListener('click', startGame);
    els.btnVoice.addEventListener('click', speakRules);
    els.btnOpen.addEventListener('click', function () { onDecision(true); });
    els.btnClose.addEventListener('click', function () { onDecision(false); });
    els.btnReplay.addEventListener('click', startGame);

    showScreen('start');
  }

  init();
})();
