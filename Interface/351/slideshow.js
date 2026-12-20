(() => {
  const slides = window.SHOW_SLIDES || [];
  if (!slides.length) return;

  const section = document.getElementById('show');
  const startBtn = document.getElementById('showStart');
  const pauseBtn = document.getElementById('showPause');
  const exitBtn = document.getElementById('showExit');
  const gallery = document.getElementById('gallery');
  const stage = document.getElementById('showStage');
  const mediaEl = document.getElementById('showMedia');
  const img = document.getElementById('showImg');
  const video = document.getElementById('showVideo');
  const scrim = document.getElementById('showScrim');
  const tlWrap = document.getElementById('showTL');
  const tlImg = document.getElementById('showTLImg');
  const logoEl = document.getElementById('showLogo');
  const textBox = document.getElementById('showText');
  const dateEl = document.getElementById('showDate');
  const titleEl = document.getElementById('showTitle');
  const secondEl = document.getElementById('showSecond');
  const pageEl = document.getElementById('showPage');
  const progressEl = document.getElementById('showProgress');
  const audio = document.getElementById('bgm');

  // 音频也先拉成 blob，绕过预览服务器不支持 HTTP Range 的问题
  (function preloadAudioAsBlob(){
    const srcEl = audio.querySelector('source');
    const raw = srcEl ? srcEl.src : audio.src;
    if (!raw || typeof fetch !== 'function') return;
    fetch(raw, { cache: 'force-cache' }).then(r => r.ok ? r.blob() : null).then(b => {
      if (b && b.size > 0) {
        audio.querySelectorAll('source').forEach(s => s.remove());
        audio.src = URL.createObjectURL(b);
        audio.load();
      }
    }).catch(() => {});
  })();

  // 视频同样提前 blob 化（只有两段，共约 2MB），切到视频页时立即可播
  slides.forEach(s => {
    if (s.video && typeof pickVideoCandidates === 'function' && typeof toPlayableSrc === 'function') {
      pickVideoCandidates({ src: s.video.mp4, webm: s.video.webm })
        .forEach(c => { toPlayableSrc(c.url).catch(() => {}); });
    }
  });

  const starts = [];
  let acc = 0;
  slides.forEach(s => { starts.push(acc); acc += s.dur; });
  const total = acc;

  let running = false;
  let current = -1;
  let raf = 0;
  let tickWatchdog = 0;
  let imgAnim = null;
  let textAnim = null;

  // 幻灯片时钟：以 performance.now() 推进，audio.currentTime 只做缓慢纠偏。
  // 这样即使浏览器音频时钟卡住，画面和进度条也不会停。
  let accumulated = 0;
  let startedAt = 0;
  let clockRunning = false;
  let lastAudioT = 0;

  const clamp01 = v => Math.max(0, Math.min(1, v));
  const easeOut = x => 1 - Math.pow(1 - x, 2.2);
  const elapsed = () => accumulated + (clockRunning ? performance.now() - startedAt : 0);

  function syncState() {
    section.classList.toggle('paused', !clockRunning);
  }

  function pauseAnims() {
    if (imgAnim && imgAnim.playState === 'running') imgAnim.pause();
    if (textAnim && textAnim.playState === 'running') textAnim.pause();
  }

  function resumeAnims() {
    if (imgAnim && imgAnim.playState === 'paused') imgAnim.play();
    if (textAnim && textAnim.playState === 'paused') textAnim.play();
  }

  function pauseClock() {
    if (!clockRunning) return;
    accumulated += performance.now() - startedAt;
    clockRunning = false;
    pauseAnims();
    if (!video.paused) { try { video.pause(); } catch (e) {} }
    syncState();
    clearTimeout(tickWatchdog);
  }

  function resumeClock() {
    if (clockRunning) return;
    clockRunning = true;
    startedAt = performance.now();
    resumeAnims();
    syncState();
  }

  /* ---- 视频页播放 ---- */
  let vToken = 0;

  function stopShowVideo() {
    vToken++;
    try { video.pause(); } catch (e) {}
    video.classList.remove('on');
    if (video.dataset.src) {
      video.removeAttribute('src');
      video.dataset.src = '';
      try { video.load(); } catch (e) {}
    }
  }

  async function loadShowVideo(s) {
    const token = ++vToken;
    video.classList.remove('on');
    const cands = pickVideoCandidates({ src: s.video.mp4, webm: s.video.webm });
    for (const c of cands) {
      if (token !== vToken) return;
      let src;
      try { src = await toPlayableSrc(c.url); } catch (e) { continue; }
      if (token !== vToken) return;
      if (video.dataset.src === src && video.readyState >= 2 && !video.error) {
        video.classList.add('on');
        return;
      }
      const ok = await new Promise(res => {
        let done = false;
        const cleanup = () => {
          video.removeEventListener('loadeddata', good);
          video.removeEventListener('canplay', good);
          video.removeEventListener('error', bad);
          clearTimeout(tm);
        };
        const good = () => { if (done) return; done = true; cleanup(); res(true); };
        const bad = () => { if (done) return; done = true; cleanup(); res(false); };
        const tm = setTimeout(bad, 6000);
        video.addEventListener('loadeddata', good);
        video.addEventListener('canplay', good);
        video.addEventListener('error', bad);
        video.dataset.src = src;
        video.src = src;
        try { video.load(); } catch (e) { bad(); }
      });
      if (token !== vToken) return;
      if (ok && !video.error) {
        video.classList.add('on');
        return;
      }
    }
    // 加载失败：保留静态 bg 底图，不抛错
  }

  function syncShowVideo(local) {
    if (!video.classList.contains('on') || video.readyState < 1) return;
    const target = local / 1000;
    const dur = isFinite(video.duration) && video.duration > 0 ? video.duration : target;
    const want = Math.min(target, Math.max(0, dur - 0.04));
    if (Math.abs(video.currentTime - want) > 0.18) {
      try { video.currentTime = want; } catch (e) {}
    }
    const atEnd = target >= dur - 0.05;
    if (clockRunning) {
      if (!atEnd && video.paused && video.readyState >= 2) {
        const p = video.play(); if (p && p.catch) p.catch(() => {});
      }
      // 极短的尾段（视频比页略短）停在最后一帧
      if (atEnd && !video.paused) { try { video.pause(); } catch (e) {} }
    } else if (!video.paused) {
      try { video.pause(); } catch (e) {}
    }
  }

  /* ---- 片尾渲染 ---- */
  function renderEnding(s, local) {
    if (s.type === 'timeline') {
      const p = clamp01(local / s.scrollEnd);
      tlImg.style.transform = `translate3d(0,${(-p * 3 * stage.clientHeight).toFixed(2)}px,0)`;
      let op = 1;
      if (s.fadeIn && local < s.fadeIn[1]) {
        op = easeOut(clamp01((local - s.fadeIn[0]) / Math.max(1, s.fadeIn[1] - s.fadeIn[0])));
      } else if (s.fadeOut && local > s.fadeOut[0]) {
        op = 1 - easeOut(clamp01((local - s.fadeOut[0]) / Math.max(1, s.fadeOut[1] - s.fadeOut[0])));
      }
      tlWrap.style.opacity = op.toFixed(3);
    } else if (s.type === 'logo') {
      const k = s.keys;
      let op = 0;
      if (local >= k[k.length - 1][0]) {
        op = k[k.length - 1][1];
      } else {
        for (let j = 0; j < k.length - 1; j++) {
          if (local >= k[j][0] && local <= k[j + 1][0]) {
            const u = (local - k[j][0]) / Math.max(1, k[j + 1][0] - k[j][0]);
            op = k[j][1] + (k[j + 1][1] - k[j][1]) * u;
            break;
          }
        }
      }
      logoEl.style.opacity = op.toFixed(3);
    }
  }

  function preload(i) {
    if (i < 0 || i >= slides.length) return;
    const im = new Image();
    im.src = slides[i].bg;
  }

  function animateSlide(s) {
    if (imgAnim) { imgAnim.cancel(); imgAnim = null; }
    if (textAnim) { textAnim.cancel(); textAnim = null; }

    if (s.type) {
      // 片尾特殊页：不缩放，交给出片时钟逐帧渲染
      mediaEl.style.opacity = '1';
      mediaEl.style.transform = 'none';
      if (s.type === 'timeline') {
        tlImg.style.transform = 'translate3d(0,0,0)';
        tlWrap.style.opacity = '0';
      }
      if (s.type === 'logo') logoEl.style.opacity = '0';
      return;
    }

    const dur = Math.max(1, s.dur);
    const fi = Math.min(0.05, 80 / dur);
    const fo = Math.max(fi, Math.min(1, (dur - 160) / dur));

    imgAnim = mediaEl.animate([
      { opacity: 0, transform: 'scale(1.10)', offset: 0 },
      { opacity: 1, transform: 'scale(1.09)', offset: fi },
      { opacity: 1, transform: 'scale(1)', offset: fo },
      { opacity: 0, transform: 'scale(1)', offset: 1 }
    ], { duration: dur, easing: 'linear', fill: 'forwards' });

    textAnim = textBox.animate([
      { opacity: 0, transform: 'translateY(8px)', offset: 0 },
      { opacity: 1, transform: 'translateY(0)', offset: fi },
      { opacity: 1, transform: 'translateY(0)', offset: fo },
      { opacity: 0, transform: 'translateY(-6px)', offset: 1 }
    ], { duration: dur, easing: 'linear', fill: 'forwards' });

    if (!clockRunning) { pauseAnims(); }
  }

  function setSlide(i) {
    if (i === current) return;
    current = i;
    const s = slides[i];
    const type = s.type || 'item';

    stage.dataset.type = type;
    if (s.video) {
      stage.dataset.video = s.video.vertical ? 'vertical' : 'horizontal';
    } else {
      delete stage.dataset.video;
    }

    img.src = s.bg;
    if (type === 'logo') logoEl.src = s.logo;
    dateEl.textContent = s.date || '';
    titleEl.textContent = s.title || '';
    secondEl.textContent = s.second || '';
    pageEl.textContent = s.num ? String(s.num).padStart(2, '0') + ' / ' + slides.length : '';

    if (s.video) {
      loadShowVideo(s);
    } else {
      stopShowVideo();
    }

    animateSlide(s);
    preload(i + 1);
  }

  function tick() {
    if (!running) return;

    const audioT = audio.currentTime * 1000;
    const clockT = elapsed();
    // 只有音频确实在前进时才纠偏，避免音频卡住把画面一起拖住。
    if (clockRunning && !audio.paused && audioT > lastAudioT + 20 && Math.abs(audioT - clockT) > 300) {
      accumulated += audioT - clockT;
    }
    lastAudioT = audioT;

    const t = elapsed();
    if (t >= total) { finish(); return; }

    let i = slides.length - 1;
    for (let k = 0; k < starts.length; k++) {
      if (t >= starts[k] && t < starts[k] + slides[k].dur) { i = k; break; }
    }
    setSlide(i);

    const s = slides[i];
    const local = Math.max(0, Math.min(s.dur, t - starts[i]));
    if (s.type) {
      renderEnding(s, local);
    } else {
      if (imgAnim && Math.abs(imgAnim.currentTime - local) > 25) imgAnim.currentTime = local;
      if (textAnim && Math.abs(textAnim.currentTime - local) > 25) textAnim.currentTime = local;
      if (s.video) syncShowVideo(local);
    }
    progressEl.style.transform = `scaleX(${clamp01(t / total)})`;

    scheduleTick();
  }

  // rAF 在后台/被节流时可能停摆，加 setTimeout 兜底
  function scheduleTick() {
    if (!running) return;
    if (typeof requestAnimationFrame === 'function') {
      raf = requestAnimationFrame(() => {
        // 若 rAF 长时间未被调用（节流），setTimeout 仍会推进
        tick();
      });
    } else {
      raf = setTimeout(tick, 33);
    }
    // 兜底心跳：若 250ms 内 tick 没跑，强制推进
    clearTimeout(tickWatchdog);
    tickWatchdog = setTimeout(() => { if (running) tick(); }, 250);
  }

  function start() {
    if (running) return;
    running = true;
    current = -1;
    accumulated = 0;
    lastAudioT = 0;
    clockRunning = true;
    startedAt = performance.now();

    section.classList.add('playing');
    audio.loop = false;
    try { audio.currentTime = 0; } catch (e) {}
    audio.play().catch(() => {});
    syncState();

    cancelAnimationFrame(raf);
    clearTimeout(tickWatchdog);
    scheduleTick();
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function finish() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    clearTimeout(tickWatchdog);
    clockRunning = false;
    audio.pause();
    audio.loop = true;
    try { audio.currentTime = 0; } catch (e) {}
    section.classList.remove('playing', 'paused');

    stopShowVideo();
    if (imgAnim) { imgAnim.cancel(); imgAnim = null; }
    if (textAnim) { textAnim.cancel(); textAnim = null; }
    delete stage.dataset.type;
    delete stage.dataset.video;
    tlWrap.style.opacity = '0';
    logoEl.style.opacity = '0';
    mediaEl.style.opacity = '';
    mediaEl.style.transform = '';
    progressEl.style.transform = 'scaleX(0)';
    current = -1;

    gallery.hidden = false;
    gallery.classList.add('reveal');
    setTimeout(() => gallery.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }

  audio.addEventListener('play', () => { if (running) resumeClock(); });
  // 注意：不因音频被动暂停而冻结画面；只在用户点暂停按钮时才停钟
  audio.addEventListener('ended', () => { if (running) finish(); });

  startBtn.addEventListener('click', start);
  pauseBtn.addEventListener('click', () => {
    if (!running) return;
    if (clockRunning) {
      pauseClock();
      audio.pause();
    } else {
      audio.play().catch(() => {});
      resumeClock();
    }
  });
  exitBtn.addEventListener('click', finish);

  preload(0);
  syncState();
})();
