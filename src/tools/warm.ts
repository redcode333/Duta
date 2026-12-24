// The first time a size of text is drawn the browser has to prepare its letters,
// which is slow, and an opened tool uses a dozen new sizes at once. So each is
// drawn once out of sight, one at a time, while nothing else is happening.
const PIECES: [parent: string, html: string][] = [
  [".inf", "<h2>Make a photo talk</h2>"],
  [".inf", "<p>Type it, and your photo says it.</p>"],
  [".ctl", '<span class="lb2">He speaks</span>'],
  [".ctl", '<div class="sg"><button>Spanish</button><button aria-pressed="true">Tagalog</button></div>'],
  [".ctl", '<button class="swt"><i></i>Break it</button>'],
  [".prf", "<div><small>Read back</small><p>Please don’t wake him</p></div>"],
  [".a", '<p class="cp"><b>Llegaré el lunes.</b></p>'],
  [".a", '<div class="bit">Please don’t wake him</div>'],
  [".a", '<div class="bit dk" style="font-size:6cqw">We start at 6 am</div>'],
  [".a", '<span class="tg ok">✓ Meaning checked</span>'],
  [".a", '<div class="bit" style="font-size:4.8cqw"><span lang="hi">बजे</span> <span lang="ar">صباحًا</span></div>'],
  [".a", '<div class="bit" style="font-size:4.8cqw"><span lang="ko">내일</span> <span lang="zh">早上</span></div>'],
];

export function warm(home: HTMLElement, moving: () => boolean) {
  if (!("requestIdleCallback" in window)) return () => {};
  const page = document.createElement("div");
  page.className = "see";
  page.setAttribute("aria-hidden", "true");
  page.inert = true;
  page.style.cssText = "visibility:hidden;z-index:-1;contain:strict";
  page.innerHTML = '<div class="sw"><div class="frame"><div class="a"></div></div><div class="inf"><div class="ctl"></div></div><div class="prf"></div></div>';
  home.append(page);
  let next = 0;
  let waiting = 0;
  let later = 0;
  const one = () => {
    if (moving()) {
      later = window.setTimeout(() => { waiting = requestIdleCallback(one); }, 200);
      return;
    }
    const [parent, html] = PIECES[next++];
    page.querySelector(parent)!.insertAdjacentHTML("beforeend", html);
    void page.offsetHeight;
    if (next < PIECES.length) waiting = requestIdleCallback(one);
    else page.remove();
  };
  waiting = requestIdleCallback(one);
  return () => {
    clearTimeout(later);
    cancelIdleCallback(waiting);
    page.remove();
  };
}
