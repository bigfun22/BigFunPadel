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
    courtsForm: document.querySelector("#courts-form"),
    maxCourts: document.querySelector("#max-courts"),
    addPlayerForm: document.querySelector("#add-player-form"),
    newPlayerName: document.querySelector("#new-player-name"),
    playerCount: document.querySelector("#player-count"),
    playerList: document.querySelector("#player-list"),
    playerEmpty: document.querySelector("#player-empty"),
    endTournament: document.querySelector("#end-tournament"),
    endTournamentHelp: document.querySelector("#end-tournament-help"),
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

  function tournamentIsFinished() {
    const lastRound = state.rounds[state.rounds.length - 1];
    return state.finished === true ||
      (state.rounds.length >= 8 && lastRound && lastRound.matches.length > 0 &&
        lastRound.matches.every((match) => Array.isArray(match.score) && match.score.length === 2));
  }

  function roundIsComplete(round) {
    return round.matches.length > 0 &&
      round.matches.every((match) => Array.isArray(match.score) && match.score.length === 2);
  }

  function completedRoundCount() {
    return state.rounds.filter(roundIsComplete).length;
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
    const finished = tournamentIsFinished();
    elements.noTournament.hidden = state.started;
    elements.content.hidden = !state.started;
    if (!state.started) return;
    elements.subtitle.textContent = `${state.tournamentName} · ${state.rounds.length} van 8 rondes gespeeld${finished ? " · beëindigd" : ""}`;
    elements.renameInput.value = state.tournamentName;
    elements.maxCourts.value = Number.isSafeInteger(state.maxCourts) && state.maxCourts > 0 ? state.maxCourts : 4;
    elements.endTournament.hidden = finished;
    elements.endTournamentHelp.textContent = finished
      ? "Dit toernooi is beëindigd. De uitslagen blijven bewaard totdat je een nieuw toernooi start."
      : "Beëindig het huidige toernooi tussentijds om daarna een nieuw toernooi te kunnen aanmaken. De uitslagen blijven bewaard totdat je het nieuwe toernooi start.";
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

  elements.courtsForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const maxCourts = Number(elements.maxCourts.value);
    if (!Number.isSafeInteger(maxCourts) || maxCourts < 1) {
      return showMessage("Vul een geldig positief aantal banen in.", true);
    }
    state.maxCourts = maxCourts;
    if (!saveState()) return;
    render();
    showMessage("Maximum aantal banen aangepast.");
  });

  elements.addPlayerForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = elements.newPlayerName.value.trim();
    if (!name) return;
    if (state.players.some((player) => player.name.toLocaleLowerCase("nl") === name.toLocaleLowerCase("nl"))) {
      return showMessage("Deze naam staat al in de deelnemerslijst.", true);
    }
    state.players.push({
      id: makePlayerId(),
      name,
      active: true,
      skipNextRound: false,
      initialRestCount: completedRoundCount() > 0 ? 1 : 0,
    });
    if (!saveState()) return;
    elements.addPlayerForm.reset();
    render();
    showMessage(`${name} is toegevoegd en kan bij een nieuwe indeling worden meegenomen.`);
  });

  elements.playerList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const player = state.players.find((item) => item.id === button.dataset.playerId);
    if (!player) return showMessage("De deelnemer is niet gevonden.", true);
    if (button.dataset.action === "toggle-active") {
      const completedRounds = completedRoundCount();
      if (player.active) {
        player.inactiveAfterRound = completedRounds;
      } else {
        const inactiveAfterRound = Number.isSafeInteger(player.inactiveAfterRound) ? player.inactiveAfterRound : 0;
        if (completedRounds > inactiveAfterRound) {
          player.initialRestCount = (Number.isSafeInteger(player.initialRestCount) ? player.initialRestCount : 0) + 1;
        }
        delete player.inactiveAfterRound;
      }
      player.active = !player.active;
      if (!player.active) player.skipNextRound = false;
      if (!saveState()) return;
      render();
      showMessage(player.active ? `${player.name} doet weer mee bij de volgende indeling.` : `${player.name} is afgemeld voor volgende rondes.`);
      return;
    }
    player.skipNextRound = !player.skipNextRound;
    if (!saveState()) return;
    render();
    showMessage(player.skipNextRound ? `${player.name} slaat de volgende ronde over.` : `${player.name} staat weer klaar voor de volgende ronde.`);
  });

  elements.endTournament.addEventListener("click", () => {
    if (tournamentIsFinished()) return;
    if (!window.confirm("Dit toernooi tussentijds beëindigen? De uitslagen blijven bewaard en je kunt daarna een nieuw toernooi aanmaken.")) return;
    const currentRound = state.rounds[state.rounds.length - 1];
    if (currentRound && currentRound.timerEndsAt) {
      currentRound.remainingMs = Math.max(0, currentRound.timerEndsAt - Date.now());
      currentRound.timerEndsAt = null;
    }
    state.finished = true;
    if (!saveState()) return;
    window.location.href = "index.html";
  });

  state = loadState();
  if (state) render();
})();
