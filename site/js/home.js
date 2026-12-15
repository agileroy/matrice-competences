// Page d'accueil : équipes ouvertes sur ce navigateur, ouverture par un lien (la création est réservée à l'administration),
// corbeille des équipes connues. Aucune règle métier ici : tout passe par matrix-core.js.

import {
  MESSAGES, parseTeamId, teamUrl, parseTeam, forgetTeam, renameRecentTeam, isPurgeable,
} from './matrix-core.js?v=__VERSION__';
import {
  $, esc, showScreen, showFatal, toast, loadRecentTeams, saveRecentTeams,
  formatDate, watchConnection, siteBaseUrl,
} from './shared.js?v=__VERSION__';
import { DEMO_TEAM_ID, teamRequestMailto } from './demo-core.js?v=__VERSION__';

const SVG = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS = {
  rate: SVG('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 17.5l2 2 4-4"/>'),
  sim: SVG('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c.6-3.4 2.8-5.2 5.5-5.2 1.3 0 2.5.4 3.4 1.2"/><path d="M16 15l5 5M21 15l-5 5"/>'),
  plan: SVG('<path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 15l4-4 3 3 5-6"/>'),
  arrow: SVG('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  play: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>',
};

export async function startHome(store) {
  try {
    await store.start();
  } catch (error) {
    console.error('Connexion Firebase refusée :', error?.code ?? error);
    showFatal('Impossible de se connecter au service temps réel. Vérifiez votre connexion, puis rechargez la page.');
    return;
  }
  watchConnection(store);

  let recent = loadRecentTeams();
  /** État lu dans la base pour chaque équipe récente : fiche, ou null si introuvable. */
  const states = new Map();
  const open = (teamId) => { location.href = teamUrl(siteBaseUrl(), teamId); };

  function render() {
    const known = recent.map((t) => ({ ...t, team: states.get(t.id) }));
    const active = known.filter((t) => !t.team?.deletedAt);
    $('screen-home').innerHTML = `
      <section class="hero" aria-labelledby="hero-title">
        <div class="hero-text">
          <span class="hero-kicker"><span class="hero-dot" aria-hidden="true"></span>Gratuit · sans compte · en temps réel</span>
          <h2 class="hero-title" id="hero-title">Votre équipe tient-elle <em>une absence imprévue</em>&nbsp;?</h2>
          <p class="hero-lede">Pour chaque compétence, un <strong>référent</strong> et un <strong>back-up</strong> au niveau visé. La matrice montre d'un coup d'œil où l'équipe est solide, et où tout repose sur une seule personne.</p>
          <ul class="hero-points">
            <li><span class="hp-icon hp-rate" aria-hidden="true">${ICONS.rate}</span><span><strong>Notez ensemble</strong> les niveaux, en temps réel</span></li>
            <li><span class="hp-icon hp-sim" aria-hidden="true">${ICONS.sim}</span><span><strong>Simulez une absence</strong> et voyez ce qui tombe</span></li>
            <li><span class="hp-icon hp-plan" aria-hidden="true">${ICONS.plan}</span><span><strong>Obtenez le plan de formation</strong> qui comble les trous</span></li>
          </ul>
          <div class="hero-cta">
            <a class="button button-primary button-big" href="${esc(teamUrl(siteBaseUrl(), DEMO_TEAM_ID))}">Essayer la démo ${ICONS.arrow}</a>
            <span class="muted">Équipe fictive déjà remplie, sans compte. Vos essais restent dans votre navigateur.</span>
          </div>
        </div>
        <figure class="hero-video">
          <video controls playsinline preload="metadata" poster="video/tuto.jpg" aria-label="Tuto vidéo de la matrice de compétences">
            <source src="video/tuto.mp4" type="video/mp4">
            <track kind="captions" src="video/tuto.vtt" srclang="fr" label="Français">
          </video>
          <figcaption><span class="hero-play" aria-hidden="true">${ICONS.play}</span>L'outil en 1 min 25, avec sous-titres</figcaption>
        </figure>
      </section>
      <div class="home-grid">
        <section class="card home-open">
          <h2>Ouvrir avec un lien</h2>
          <p class="muted">Collez le lien reçu, ou scannez le QR code de l'équipe.</p>
          <form class="inline-form" id="open-form" novalidate>
            <input type="text" class="field grow" id="open-link" name="link" placeholder="Lien ou identifiant de l'équipe" autocomplete="off" spellcheck="false" aria-label="Lien de l'équipe">
            <button class="button button-primary" type="submit">Ouvrir</button>
          </form>
        </section>
        <section class="card home-teams">
          <div class="toolbar"><h2>Vos équipes</h2><span class="muted">sur ce navigateur</span></div>
          ${active.length ? `<ul class="team-list">${active.map((t) => `
            <li class="team-row">
              <a class="team-link" href="${esc(teamUrl(siteBaseUrl(), t.id))}">${esc(t.name)}</a>
              <span class="muted">ouverte le ${formatDate(t.lastVisit)}</span>
              <button type="button" class="link-button" data-action="forget" data-id="${esc(t.id)}" title="Retirer de cette liste (l'équipe n'est pas supprimée)">Retirer de la liste</button>
            </li>`).join('')}</ul>`
            : '<p class="muted">Aucune équipe ouverte sur ce navigateur pour l\'instant.</p>'}
        </section>
      </div>
      <p class="muted home-note">Les équipes ne sont pas listées publiquement : gardez leur lien ou leur QR code. Pour créer votre équipe, <a href="${esc(teamRequestMailto())}">écrivez à l'administrateur</a>. · <a href="admin.html">Administration</a></p>`;
  }

  async function refreshTeam(teamId) {
    const raw = await store.getTeam(teamId);
    if (raw === undefined) return; // lecture impossible : on garde l'entrée telle quelle
    const team = parseTeam(teamId, raw);
    if (!team) {
      states.delete(teamId);
      recent = forgetTeam(recent, teamId);
    } else if (isPurgeable(team.deletedAt, store.serverNow())) {
      if (await store.purgeTeam(teamId)) recent = forgetTeam(recent, teamId);
      else states.set(teamId, team);
    } else {
      states.set(teamId, team);
      recent = renameRecentTeam(recent, teamId, team.name);
    }
    saveRecentTeams(recent);
  }

  document.querySelector('.home-link').textContent = 'Résilience d\'équipe';
  // La vidéo est déjà sur la page : le bouton « Tuto vidéo » de l'en-tête ne sert qu'aux pages d'équipe.
  document.querySelector('.topbar .tuto-btn')?.setAttribute('hidden', '');
  showScreen('home');
  render();
  await Promise.all(recent.map((t) => refreshTeam(t.id)));
  render();

  $('screen-home').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (event.target.id === 'open-form') {
      const teamId = parseTeamId($('open-link').value);
      if (!teamId) { toast(MESSAGES.invalidLink); $('open-link').focus(); return; }
      open(teamId);
    }
  });

  $('screen-home').addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const { id } = button.dataset;
    if (button.dataset.action === 'forget') {
      recent = forgetTeam(recent, id);
      saveRecentTeams(recent);
      render();
    }
  });
}
