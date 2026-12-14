// Copy buttons, and the film-look search on the home page ("/" focuses it).
for (const button of document.querySelectorAll("[data-copy]")) {
  const label = button.textContent;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Select and copy";
    }
    setTimeout(() => { button.textContent = label; }, 1600);
  });
}

const search = document.getElementById("look-search");
if (search) {
  const looks = [...document.querySelectorAll(".look")];
  const groups = [...document.querySelectorAll(".look-group")];
  const count = document.getElementById("look-count");
  search.addEventListener("input", () => {
    const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const look of looks) {
      const hit = words.every((w) => look.dataset.q.includes(w));
      look.hidden = !hit;
      if (hit) shown += 1;
    }
    for (const group of groups) group.hidden = !group.querySelector(".look:not([hidden])");
    count.textContent = words.length ? `${shown} of ${looks.length}` : String(looks.length);
  });
  document.addEventListener("keydown", (event) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "");
    if (event.key === "/" && !typing) {
      event.preventDefault();
      search.focus();
    }
  });
}
