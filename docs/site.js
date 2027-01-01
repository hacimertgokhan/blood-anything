const copy = document.querySelector("#copy");
copy.addEventListener("click", async () => {
  const commands = document.querySelector("#commands");
  try {
    await navigator.clipboard.writeText(commands.textContent);
    copy.textContent = "Copied";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(commands);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
    copy.textContent = "Selected for copying";
  }
  setTimeout(() => {
    copy.textContent = "Copy commands";
  }, 2200);
});
const options = document.querySelectorAll("[data-value]");
for (const button of options) {
  button.addEventListener("click", () => {
    for (const item of options)
      item.setAttribute("aria-pressed", String(item === button));
    const rejected = button.dataset.value === "1000001";
    for (const id of ["original", "correct"])
      document.getElementById(id).textContent = rejected ? "exit 2" : "exit 0";
    const verdict = document.querySelector("#verdict");
    verdict.classList.toggle("pass", !rejected);
    verdict.textContent = rejected
      ? "Mismatch caught · Original rejects the input"
      : "All three accept this input";
  });
}
