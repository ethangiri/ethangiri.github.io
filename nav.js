(function () {
  const toggle = document.getElementById("navToggle");
  const links = document.getElementById("navLinks");
  if (!toggle || !links) return;
  const label = toggle.querySelector(".nav-toggle-label");

  function setOpen(open) {
    links.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    if (label) label.textContent = open ? "Close" : "Menu";
  }

  toggle.addEventListener("click", () => {
    setOpen(toggle.getAttribute("aria-expanded") !== "true");
  });

  links.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => setOpen(false));
  });

  const bookToggle = document.getElementById("bookToggle");
  const bookMenu = document.getElementById("bookMenu");

  function setBookOpen(open) {
    if (!bookToggle || !bookMenu) return;
    bookMenu.hidden = !open;
    bookToggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  if (bookToggle && bookMenu) {
    bookToggle.addEventListener("click", () => {
      setBookOpen(bookMenu.hidden);
    });
    document.addEventListener("click", (event) => {
      if (bookMenu.hidden) return;
      if (bookToggle.contains(event.target) || bookMenu.contains(event.target)) return;
      setBookOpen(false);
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    setOpen(false);
    setBookOpen(false);
  });

  window.matchMedia("(min-width: 861px)").addEventListener("change", (event) => {
    if (event.matches) setOpen(false);
  });
})();
