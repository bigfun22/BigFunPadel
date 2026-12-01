(() => {
  "use strict";

  const STORAGE_KEY = "padel-americano-tournament-v1";
  const elements = {
    notice: document.querySelector("#notice"),
    error: document.querySelector("#settings-error"),
    errorMessage: document.querySelector("#settings-error-message"),
    noTournament: document.querySelector("#no-tournament"),
    content: document.querySelector("#settings-content"),
    subtitle: document.querySelector("#settings-subtitle"),
    renameForm: document.querySelector("#rename-form"),
    renameInput: document.querySelector("#rename-input"),
    addPlayerForm: document.querySelector("#add-player-form"),
    newPlayerName: document.querySelector("#new-player-name"),
    playerCount: document.querySelector("#player-count"),
    playerList: document.querySelector("#player-list"),
    playerEmpty: document.querySelector("#player-empty"),
    newTournament: document.querySelector("#new-tournament"),
  };

  let state;
  let messageTimeout;

  function showMessage(message, isError = false) {
    window.clearTimeout(messageTimeout);
    elements.notice.textContent = message;
    elements.notice.classList.toggle("notice-error", isError);
    elements.notice.hidden = false;
    messageTimeout = window.setTimeout(() => { elements.notice.hidden = true; }, 5000);
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return { version: 1, started: false, tournamentName: "", players: [], rounds: [] };
      const parsed = JSON.parse(saved);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.players) || !Array.isArray(parsed.rounds)) {
        throw new Error("De opgeslagen toernooi-indeling is ongeldig.");
      }
      return parsed;
    } catch (error) {
      elements.errorMessage.textContent = `De configuratie kon niet worden geladen: ${error.message || "browseropslag is niet beschikbaar."}`;
      elements.error.hidden = false;
      return null;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      showMessage(`Opslaan is mislukt: ${error.message || "browseropslag is niet beschikbaar."}`, true);
      return false;
    }
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character]);
  }

  function makePlayerId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function renderPlayers() {
    elements.playerCount.textContent = `${state.players.length} ${state.players.length === 1 ? "speler" : "spelers"}`;
    elements.playerEmpty.hidden = state.players.length > 0;
    elements.playerList.innerHTML = state.players.map((player) => `
      <li class="player-row">
        <span class="player-name" title="${escapeHtml(player.name)}">${escapeHtml(player.name)}</span>
        <span class="player-state">
          <button class="button ${player.active ? "button-active" : "button-inactive"}" type="button" data-action="toggle-active" data-player-id="${escapeHtml(player.id)}" aria-pressed="${player.active}">
            ${player.active ? "Meedoen" : "Gestopt"}
          </button>
          ${player.active ? `<button class="button ${player.skipNextRound ? "button-skip-on" : "button-skip"}" type="button" data-action="toggle-skip" data-player-id="${escapeHtml(player.id)}" aria-pressed="${player.skipNextRound}">
            ${player.skipNextRound ? "Overgeslagen" : "Sla ronde over"}
          </button>` : ""}
        </span>
      </li>
    `).join("");
  }

  function render() {
    if (!state) return;
    elements.noTournament.hidden = state.started;
    elements.content.hidden = !state.started;
    if (!state.started) return;
    elements.subtitle.textContent = `${state.tournamentName} · ${state.rounds.length} van 8 rondes gespeeld`;
    elements.renameInput.value = state.tournamentName;
    renderPlayers();
  }

  elements.renameForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = elements.renameInput.value.trim();
    if (!name) return showMessage("De toernooinaam mag niet leeg zijn.", true);
    state.tournamentName = name;
    if (!saveState()) return;
    render();
    showMessage("Toernooinaam aangepast.");
  });

  elements.addPlayerForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = elements.newPlayerName.value.trim();
    if (!name) return;
    if (state.players.some((player) => player.name.toLocaleLowerCase("nl") === name.toLocaleLowerCase("nl"))) {
      return showMessage("Deze naam staat al in de deelnemerslijst.", true);
    }
    state.players.push({ id: makePlayerId(), name, active: true, skipNextRound: false });
    if (!saveState()) return;
    elements.addPlayerForm.reset();
    render();
    showMessage(`${name} is toegevoegd en kan vanaf de volgende ronde meedoen.`);
  });

  elements.playerList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const player = state.players.find((item) => item.id === button.dataset.playerId);
    if (!player) return showMessage("De deelnemer is niet gevonden.", true);
    if (button.dataset.action === "toggle-active") {
      player.active = !player.active;
      if (!player.active) player.skipNextRound = false;
      if (!saveState()) return;
      render();
      showMessage(player.active ? `${player.name} doet weer mee vanaf de volgende ronde.` : `${player.name} is afgemeld voor volgende rondes.`);
      return;
    }
    player.skipNextRound = !player.skipNextRound;
    if (!saveState()) return;
    render();
    showMessage(player.skipNextRound ? `${player.name} slaat de volgende ronde over.` : `${player.name} staat weer klaar voor de volgende ronde.`);
  });

  elements.newTournament.addEventListener("click", () => {
    if (!window.confirm("Een nieuw toernooi starten? Het huidige toernooi en de uitslagen worden vervangen.")) return;
    state = { version: 1, started: false, tournamentName: "", players: [], rounds: [] };
    if (!saveState()) return;
    window.location.href = "index.html";
  });

  state = loadState();
  if (state) render();
})();
