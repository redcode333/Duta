// "Everything Dūta can do" on the landing page. React and the cards are fetched
// only when the section is a screen and a half away.
const spot = document.getElementById("everything")!;
const PLACES = { send: "send", group: "group", talk: "photo" };

new IntersectionObserver(
  async ([e], watcher) => {
    if (!e.isIntersecting) return;
    watcher.disconnect();
    const [{ createRoot }, { Tools }] = await Promise.all([import("react-dom/client"), import("../tools/Tools")]);
    createRoot(spot).render(<Tools onUse={(tool) => { location.href = `/app.html#/${PLACES[tool]}`; }} />);
  },
  { rootMargin: "150% 0px" },
).observe(spot);
