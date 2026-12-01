(() => {
  const callouts = document.querySelectorAll(
    ".interview-feature .answer p.callout"
  );

  if (!callouts.length || !("IntersectionObserver" in window)) {
    return;
  }

  let observer;
  let resizeFrame;

  const observeCallouts = () => {
    if (observer) {
      observer.disconnect();
    }

    const centerBandInset = Math.round(window.innerHeight * 0.42);
    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          entry.target.classList.toggle("is-active", entry.isIntersecting);
        });
      },
      {
        rootMargin: `-${centerBandInset}px 0px -${centerBandInset}px 0px`,
        threshold: 0,
      }
    );

    callouts.forEach((callout) => observer.observe(callout));
  };

  observeCallouts();
  document.documentElement.classList.add("has-interview-highlights");

  window.addEventListener(
    "resize",
    () => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(observeCallouts);
    },
    { passive: true }
  );
})();
