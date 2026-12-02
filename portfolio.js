const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const PAGE_ALIGNMENT_TOLERANCE = 8;
const PAGE_EDGE_TOLERANCE = 20;
const MIN_WHEEL_DELTA = 50;
const demonstrations = [];

function isOnCurrentPage(element, page, allowTallPage = false) {
  const top = layoutTop(page);
  const aligned = Math.abs(window.scrollY - top) < PAGE_ALIGNMENT_TOLERANCE;
  const withinTallPage =
    allowTallPage &&
    page.offsetHeight > window.innerHeight &&
    window.scrollY >= top - PAGE_ALIGNMENT_TOLERANCE &&
    window.scrollY <= top + page.offsetHeight - window.innerHeight + PAGE_ALIGNMENT_TOLERANCE;
  const rect = element.getBoundingClientRect();
  const inView = rect.bottom > 0 && rect.top < window.innerHeight;
  return (aligned || withinTallPage) && inView && !document.hidden;
}

document.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
  document.body.style.setProperty('--pointer-x', `${event.clientX}px`);
  document.body.style.setProperty('--pointer-y', `${event.clientY}px`);
  document.body.classList.add('pointer-active');
});

document.addEventListener('pointerleave', () => {
  document.body.classList.remove('pointer-active');
});

const groups = document.querySelectorAll('.media-group');

for (const group of groups) {
  const images = [...group.querySelectorAll('img[data-motion]')];
  if (!images.length) continue;
  const page = group.closest('.section-block, .story-stage, .case-page');
  const figures = group.classList.contains('sequence') ? [...group.querySelectorAll('.motions figure')] : [];
  const position = group.querySelector('.sequence-position');
  let active = 0;
  let playing = false;
  let timer;

  images.forEach((image) => {
    image.dataset.poster = image.getAttribute('src');
  });

  function showStep(index) {
    active = (index + figures.length) % figures.length;
    figures.forEach((figure, index) => {
      figure.hidden = index !== active;
    });
    images.forEach((image, index) => {
      image.src = playing && index === active ? image.dataset.motion : image.dataset.poster;
    });
    position.textContent = `${active + 1} / ${figures.length}`;
  }

  function setPlaying(value) {
    clearInterval(timer);
    playing = value;
    if (figures.length) {
      showStep(active);
      if (playing) timer = setInterval(() => showStep(active + 1), 2600);
    } else {
      images.forEach((image) => {
        image.src = playing ? image.dataset.motion : image.dataset.poster;
      });
    }
  }

  if (figures.length) {
    group.classList.add('sequence-ready');
    showStep(0);
    group.querySelector('.sequence-prev').addEventListener('click', () => showStep(active - 1));
    group.querySelector('.sequence-next').addEventListener('click', () => showStep(active + 1));
  }
  demonstrations.push({
    update() {
      const shouldPlay = isOnCurrentPage(group, page, true) && !reducedMotion.matches;
      if (shouldPlay !== playing) setPlaying(shouldPlay);
    },
  });
}

for (const cycle of document.querySelectorAll('[data-image-cycle]')) {
  const images = [...cycle.querySelectorAll('.cycle-stack img')];
  const page = cycle.closest('.section-block');
  let active = 0;
  let timer = null;

  function show(index) {
    active = index;
    images.forEach((image, i) => image.classList.toggle('cycle-current', i === active));
  }

  demonstrations.push({
    update() {
      const visible = isOnCurrentPage(cycle, page);
      if (visible && !reducedMotion.matches && timer === null) {
        timer = setInterval(() => show((active + 1) % images.length), 2000);
      } else if ((!visible || reducedMotion.matches) && timer !== null) {
        clearInterval(timer);
        timer = null;
        show(0);
      }
    },
  });
}

for (const video of document.querySelectorAll('[data-recording]')) {
  const page = video.closest('.section-block');
  const clock = video.parentElement.querySelector('output');
  let active = false;

  video.addEventListener('timeupdate', () => {
    clock.textContent = video.currentTime.toFixed(1) + '초';
  });
  demonstrations.push({
    update() {
      const shouldPlay = isOnCurrentPage(video, page) && !reducedMotion.matches;
      if (shouldPlay === active) return;
      active = shouldPlay;
      if (active) {
        video.currentTime = 0;
        video.play().catch((error) => {
          if (error.name !== 'AbortError') console.warn('영상 재생에 실패했습니다.', error);
        });
      } else {
        video.pause();
      }
    },
  });
}

let scrollTimer;
function updateDemonstrations() {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => {
    demonstrations.forEach((item) => item.update());
  }, 180);
}
window.addEventListener('scroll', updateDemonstrations, { passive: true });
window.addEventListener('resize', updateDemonstrations);
document.addEventListener('visibilitychange', updateDemonstrations);
reducedMotion.addEventListener('change', updateDemonstrations);
window.addEventListener('load', updateDemonstrations);

if ('IntersectionObserver' in window && !reducedMotion.matches) {
  const targets = document.querySelectorAll('.reveal');
  document.documentElement.classList.add('js-motion');
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.28 },
  );
  targets.forEach((target) => observer.observe(target));
}

const pageStops = [
  ...document.querySelectorAll('.site-header, .project-cover, .section-block, .story-stage, .case-stop'),
];
let transition = null;

function layoutTop(element) {
  let top = 0;
  for (let current = element; current; current = current.offsetParent) {
    top += current.offsetTop;
  }
  return top;
}

const caseSequences = [...document.querySelectorAll('[data-case-sequence]')].map((stage) => ({
  stage,
  frame: stage.querySelector('.case-frame'),
  panels: [...stage.querySelectorAll('[data-case-panel]')],
  current: -1,
}));

if (caseSequences.length) {
  document.documentElement.classList.add('case-scroll-ready');
}

caseSequences.forEach((sequence) => {
  sequence.stage.querySelectorAll('.case-progress a').forEach((link) => {
    link.addEventListener('click', (event) => {
      const target = sequence.stage.querySelector(link.getAttribute('href'));
      if (!target) return;
      event.preventDefault();
      history.pushState(null, '', link.getAttribute('href'));
      window.scrollTo({
        top: layoutTop(target),
        behavior: reducedMotion.matches ? 'instant' : 'smooth',
      });
    });
  });
});

let caseUpdateFrame = null;
function updateCaseSequences() {
  caseUpdateFrame = null;
  caseSequences.forEach((sequence) => {
    const distance = window.scrollY - layoutTop(sequence.stage);
    const height = sequence.frame.offsetHeight || window.innerHeight;
    const step = Math.max(0, Math.min(sequence.panels.length - 1, Math.round(distance / height)));
    if (step === sequence.current) return;
    sequence.current = step;
    sequence.panels.forEach((panel, index) => {
      const active = index === step;
      panel.classList.toggle('case-current', active);
      panel.inert = !active;
      panel.setAttribute('aria-hidden', String(!active));
    });
    if (sequence.stage.dataset.caseSequence === 'wallet') {
      const name = sequence.panels[step].dataset.casePanel;
      const shared = sequence.stage.querySelector('.wallet-shared');
      sequence.stage.dataset.walletState = name;
      shared.querySelectorAll('[data-wallet-heading], [data-wallet-image]').forEach((element) => {
        const elementState = element.dataset.walletHeading || element.dataset.walletImage;
        element.setAttribute('aria-hidden', String(elementState !== name));
      });
    }
    sequence.stage.querySelectorAll('.case-progress a').forEach((link, index) => {
      if (index === step) link.setAttribute('aria-current', 'step');
      else link.removeAttribute('aria-current');
    });
  });
}

function scheduleCaseUpdate() {
  if (caseUpdateFrame === null) caseUpdateFrame = requestAnimationFrame(updateCaseSequences);
}

window.addEventListener('scroll', scheduleCaseUpdate, { passive: true });
window.addEventListener('resize', scheduleCaseUpdate);
window.addEventListener('load', scheduleCaseUpdate);
updateCaseSequences();

function moveToPage(top) {
  const start = window.scrollY;
  const distance = top - start;
  const duration = 680;
  let startTime;
  document.documentElement.classList.add('scroll-transition');

  function frame(time) {
    if (startTime === undefined) startTime = time;
    const progress = Math.min((time - startTime) / duration, 1);
    const easing = 1 - Math.pow(1 - progress, 3);
    window.scrollTo(0, start + distance * easing);
    if (progress < 1) {
      transition = requestAnimationFrame(frame);
    } else {
      transition = null;
      document.documentElement.classList.remove('scroll-transition');
    }
  }

  transition = requestAnimationFrame(frame);
}

window.addEventListener(
  'wheel',
  (event) => {
    if (
      reducedMotion.matches ||
      event.ctrlKey ||
      Math.abs(event.deltaY) < MIN_WHEEL_DELTA ||
      Math.abs(event.deltaX) > Math.abs(event.deltaY)
    )
      return;
    if (event.target.closest('pre')) return;
    if (transition !== null) {
      event.preventDefault();
      return;
    }

    const direction = Math.sign(event.deltaY);
    const stops = pageStops.map((element) => ({
      top: layoutTop(element),
      height: element.offsetHeight,
    }));
    const current = stops.filter((stop) => stop.top <= window.scrollY + 4).at(-1);
    if (!current) return;
    const currentEnd = current.top + current.height - window.innerHeight;
    if (direction > 0 && window.scrollY < currentEnd - PAGE_EDGE_TOLERANCE) return;
    if (direction < 0 && window.scrollY > current.top + PAGE_EDGE_TOLERANCE) return;

    const destination =
      direction > 0
        ? stops.find((stop) => stop.top > window.scrollY + PAGE_EDGE_TOLERANCE)
        : [...stops].reverse().find((stop) => stop.top < window.scrollY - PAGE_EDGE_TOLERANCE);
    if (!destination) return;
    event.preventDefault();
    moveToPage(destination.top);
  },
  { passive: false },
);
