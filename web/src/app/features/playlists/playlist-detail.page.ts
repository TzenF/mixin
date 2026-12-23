import { UnavailableComponent } from '../../shared/unavailable/unavailable.component';
import { AccessService } from '../../core/access.service';
import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../core/api/api-error';
import { LOGIN_PAGE } from '../../core/api/auth.service';
import {
  ExportOutcome,
  PlaylistDetail,
  PlaylistItem,
  PlaylistService,
  UndoAction,
} from '../../core/api/playlist.service';
import { CurrentPlaylistService } from '../../core/current-playlist.service';
import { AudioPlayerService } from '../../core/audio-player.service';
import { FileDownloadService } from '../../core/file-download.service';
import { TrackCorrectionComponent } from '../../shared/track-correction/track-correction.component';
import { PlayButtonComponent } from '../../shared/play-button/play-button.component';
import { TransitionRowComponent } from './transition-row/transition-row.component';
import { AddPanelComponent } from './add-panel/add-panel.component';
import { OrderProposalComponent } from './order-proposal/order-proposal.component';
import { PlaylistCurveComponent } from './playlist-curve/playlist-curve.component';
import { SetDurationComponent } from './set-duration/set-duration.component';
import { CamelotWheelComponent } from './camelot-wheel/camelot-wheel.component';
import { FavoriteButtonComponent } from '../../shared/favorite-button/favorite-button.component';
import { hueOf, keyTextColor } from '../../shared/iris';
import { KeyLabelComponent } from '../../shared/key-label/key-label.component';
import { SetDiscComponent } from '../../shared/set-disc/set-disc.component';
import { breakable, titleSize } from '../../shared/set-title';
import { HeroComponent } from '../../shared/hero/hero.component';
import { EqualizerComponent } from '../../shared/equalizer/equalizer.component';
import { formatClock, playedDuration } from '../../shared/duration';
import { describeTransition, tempoJumps } from '../../shared/key-moves';
import { PlaylistTextFormat, playlistFileName, playlistText } from '../../shared/playlist-text';

/** Texte du bouton « Annuler » selon ce qu'il défait. */
const UNDO_LABELS: Record<UndoAction, string> = {
  add: "↶ Annuler l'ajout",
  reorder: '↶ Annuler le nouvel ordre',
  remove: '↶ Annuler le retrait',
  import: '↶ Annuler le réimport',
  undo: '↷ Rétablir',
};

type State =
  | { kind: 'loading' }
  | { kind: 'disconnected' }
  | { kind: 'not_found' }
  | { kind: 'ready'; playlist: PlaylistDetail }
  | { kind: 'error'; message: string };

/** Page d'un set : morceaux dans l'ordre et qualité de chaque enchaînement. */
@Component({
  selector: 'app-playlist-detail-page',
  imports: [
    RouterLink,
    UnavailableComponent,
    DatePipe,
    DecimalPipe,
    NgTemplateOutlet,
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    FavoriteButtonComponent,
    HeroComponent,
    KeyLabelComponent,
    SetDiscComponent,
    EqualizerComponent,
    TrackCorrectionComponent,
    PlayButtonComponent,
    AddPanelComponent,
    TransitionRowComponent,
    OrderProposalComponent,
    PlaylistCurveComponent,
    CamelotWheelComponent,
    SetDurationComponent,
  ],
  templateUrl: './playlist-detail.page.html',
  styleUrl: './playlist-detail.page.scss',
})
export class PlaylistDetailPage {
  private readonly service = inject(PlaylistService);
  private readonly router = inject(Router);
  private readonly currentPlaylist = inject(CurrentPlaylistService);
  private readonly files = inject(FileDownloadService);
  private readonly player = inject(AudioPlayerService);
  private readonly playlistId = inject(ActivatedRoute).snapshot.paramMap.get('playlistId') ?? '';

  protected readonly loginUrl = LOGIN_PAGE;
  /** Vrai sur la vitrine et pour un visiteur de la démo : Spotify, Explorer et corrections cachés. */
  protected readonly limited = inject(AccessService).limited;
  protected readonly state = signal<State>({ kind: 'loading' });
  private readonly titleElement = viewChild<ElementRef<HTMLElement>>('title');
  private readonly nameField = viewChild<ElementRef<HTMLInputElement>>('nameInput');
  /** Vrai pendant la modification du nom (double-clic sur le titre). */
  protected readonly renaming = signal(false);
  /** Vrai si le nom a été ouvert au clavier : le focus revient au titre ensuite. */
  private renamingByKeyboard = false;
  /** Vrai pendant l'export vers Spotify. */
  protected readonly exporting = signal(false);
  /** Bilan du dernier export fait depuis cette page, ou null. */
  protected readonly exportOutcome = signal<ExportOutcome | null>(null);
  /** Échec de la dernière action (renommer, dupliquer, supprimer), ou null. */
  protected readonly actionError = signal<string | null>(null);

  /** Playlist affichée, ou null tant qu'elle n'est pas chargée. */
  protected readonly playlist = computed(() => {
    const s = this.state();
    return s.kind === 'ready' ? s.playlist : null;
  });

  /** Morceaux avec l'enchaînement vers le suivant (null pour le dernier) et leur heure de passage. */
  protected readonly rows = computed(() => {
    const playlist = this.playlist();
    const items = playlist?.items ?? [];
    const percent = playlist?.played_percent ?? 100;
    let start = 0;
    return items.map((item, i) => {
      const duration = playedDuration(item.track.duration_ms, percent);
      const row = {
        item,
        transition: i < items.length - 1 ? describeTransition(item.transition_to_next) : null,
        nextTrackId: items[i + 1]?.track.id ?? null,
        start: formatClock(start),
        duration: item.track.duration_ms ? formatClock(duration) : null,
      };
      start += duration;
      return row;
    });
  });

  /** Texte du bouton « Annuler », ou null s'il n'y a rien à annuler. */
  protected readonly undoLabel = computed(() => {
    const undo = this.playlist()?.undo;
    return undo ? UNDO_LABELS[undo.action] : null;
  });

  /** Place où le panneau ajoute : après cet élément (`after` null : en ouverture) ; null = panneau fermé. */
  protected readonly adding = signal<{ after: number | null } | null>(null);
  /** Bouton qui a ouvert le panneau : il reprend le focus à la fermeture. */
  private opener: HTMLElement | null = null;

  /** Morceaux du set. */
  private readonly trackIds = computed(
    () => new Set((this.playlist()?.items ?? []).map((i) => i.track.id)),
  );

  /** Vrai pendant qu'un extrait d'un morceau de cette playlist joue (le petit disque de la barre fine tourne). */
  protected readonly spinning = computed(() => {
    const current = this.player.current();
    return current !== null && this.player.state() === 'playing' && this.trackIds().has(current);
  });

  /** Morceau qui joue seul (son égaliseur danse), ou null. */
  protected readonly playingTrackId = computed(() =>
    this.player.state() === 'playing' ? this.player.current() : null,
  );

  /** Tonalités du set, dans l'ordre (couleurs du disque). */
  protected readonly keys = computed(() =>
    (this.playlist()?.items ?? []).map((i) => i.track.camelot),
  );
  protected readonly breakable = breakable;
  protected readonly tempoJumps = tempoJumps;
  protected readonly keyTextColor = keyTextColor;
  protected readonly titleSize = computed(() => titleSize(this.playlist()?.name ?? ''));

  /** Place du morceau sous le bras du disque : celui qui joue, ou le dernier choisi. */
  protected readonly place = linkedSignal<number, number>({
    source: () => {
      const id = this.playingTrackId();
      return id === null ? -1 : (this.playlist()?.items.findIndex((i) => i.track.id === id) ?? -1);
    },
    computation: (playing, previous) => (playing >= 0 ? playing : (previous?.value ?? 0)),
  });
  /** Teinte du morceau sous le bras : elle éclaire la page. */
  protected readonly litHue = computed(() => hueOf(this.keys().at(this.place())));

  /** Éléments apparus au dernier rechargement (pont, chemin, retrait annulé…) : ils s'allument un instant. */
  protected readonly arrived = signal<ReadonlySet<number>>(new Set());

  private readonly injector = inject(Injector);
  /** Vrai entre un déplacement et le rechargement qui le suit. */
  private reordering = false;

  /** Nombre de sauts de tempo (⚠) et d'enchaînements inconnus. */
  protected readonly counts = computed(() => {
    const transitions = this.rows().flatMap((r) => (r.transition ? [r.transition] : []));
    return {
      warn: transitions.filter((t) => t.kind === 'warn').length,
      unknown: transitions.filter((t) => t.kind === 'unknown').length,
    };
  });

  /** Message d'erreur de chargement, ou null. */
  protected readonly errorMessage = computed(() => {
    const s = this.state();
    return s.kind === 'error' ? s.message : null;
  });

  constructor() {
    this.load();
    this.currentPlaylist.refresh();
    // Le champ du nom apparaît prêt à taper, l'ancien nom sélectionné.
    effect(() => {
      const field = this.nameField()?.nativeElement;
      field?.focus(); // `select()` seul ne donne pas le focus partout
      field?.select();
    });
  }

  /** Charge la playlist ; 401 = pas connectée, 404 = pas à moi ou inexistante. */
  protected load(): void {
    this.state.set({ kind: 'loading' });
    this.reload();
  }

  /** Après une correction de BPM ou de tonalité : enchaînements recalculés. */
  protected onCorrected(): void {
    this.reload();
  }

  /** Ouvre le panneau pour ajouter après cet élément (null : en ouverture), ou le referme s'il y est déjà. */
  protected toggleAdd(after: number | null, event: Event): void {
    if (this.isAddingAfter(after)) {
      this.closePanel();
      return;
    }
    this.opener = event.currentTarget as HTMLElement;
    this.adding.set({ after });
  }

  /** Vrai si le panneau ajoute à cette place. */
  protected isAddingAfter(after: number | null): boolean {
    const adding = this.adding();
    return adding !== null && adding.after === after;
  }

  /** Nom du bouton « + Ajouter ici » : la place, pour le distinguer des autres au lecteur d'écran. */
  protected addLabel(after: number | null): string {
    const before = this.playlist()?.items.find((item) => item.item_id === after);
    return before ? `Ajouter ici, après ${before.track.title}` : 'Ajouter ici, en ouverture';
  }

  /** Ferme le panneau et rend le focus au bouton qui l'a ouvert. */
  protected closePanel(): void {
    this.adding.set(null);
    this.opener?.focus();
  }

  /** Après un ajout depuis le panneau : nouveaux enchaînements, et le panneau passe juste après ce morceau. */
  protected onInserted(itemId: number): void {
    this.reload(() => this.adding.set({ after: itemId }));
  }

  /** Après un changement de créneau ou un retrait de morceaux : playlist rechargée. */
  protected onDurationChanged(): void {
    this.reload();
  }

  /** Après « Appliquer » sur un ordre proposé : nouveaux enchaînements. */
  protected onOrderApplied(): void {
    this.reload();
  }

  /** Recharge la playlist sans afficher « Chargement… », puis appelle `then` ; l'ouvrir en fait le set en cours. */
  private reload(then?: () => void): void {
    this.service.get(this.playlistId).subscribe({
      next: (playlist) => {
        this.reordering = false;
        const before = this.playlist();
        const known = new Set(before?.items.map((i) => i.item_id));
        // Au premier chargement, rien n'« arrive » : tout est déjà là.
        this.arrived.set(
          new Set(
            before ? playlist.items.filter((i) => !known.has(i.item_id)).map((i) => i.item_id) : [],
          ),
        );
        this.state.set({ kind: 'ready', playlist });
        this.currentPlaylist.select(
          this.playlistId,
          playlist.items.map((i) => i.track.id),
        );
        const after = this.adding()?.after ?? null;
        if (after !== null && !playlist.items.some((i) => i.item_id === after)) {
          this.adding.set(null); // le morceau d'avant a été retiré : la place n'existe plus
        }
        then?.();
      },
      error: (err: HttpErrorResponse) => {
        this.reordering = false;
        if (err.status === 401) {
          this.state.set({ kind: 'disconnected' });
        } else if (err.status === 404) {
          this.state.set({ kind: 'not_found' });
        } else {
          this.state.set({
            kind: 'error',
            message: apiErrorMessage(err, 'Impossible de charger la playlist.'),
          });
        }
      },
    });
  }

  /** Remplace le titre par un champ ; `byKeyboard` : ouvert avec Entrée plutôt qu'au double-clic. */
  protected startRename(byKeyboard: boolean): void {
    this.renamingByKeyboard = byKeyboard;
    this.renaming.set(true);
  }

  /** Enregistre le nouveau nom en quittant le champ ; vide ou inchangé, garde l'ancien. */
  protected rename(nameInput: HTMLInputElement): void {
    if (!this.renaming()) {
      return; // annulé : le champ perd le focus en disparaissant
    }
    const name = nameInput.value.trim();
    if (name === '' || name === this.playlist()?.name) {
      this.closeRename();
      return;
    }
    this.service.rename(this.playlistId, name).subscribe({
      next: (renamed) => {
        this.state.update((s) =>
          s.kind === 'ready' ? { ...s, playlist: { ...s.playlist, name: renamed.name } } : s,
        );
        this.closeRename();
        this.currentPlaylist.refresh();
      },
      error: (err: HttpErrorResponse) => this.fail(err, 'Impossible de renommer la playlist.'),
    });
  }

  /** Remet le titre à la place du champ, et lui rend le focus au clavier si rien d'autre ne l'a pris. */
  protected closeRename(): void {
    this.renaming.set(false);
    if (!this.renamingByKeyboard) {
      return;
    }
    afterNextRender(
      () => {
        if (document.activeElement === document.body) {
          this.titleElement()?.nativeElement.focus({ preventScroll: true });
        }
      },
      { injector: this.injector },
    );
  }

  /** Déplace un morceau glissé dans la liste. */
  protected drop(event: CdkDragDrop<PlaylistItem[]>): void {
    this.moveItem(event.previousIndex, event.currentIndex);
  }

  /** Déplace un morceau d'une place avec les flèches, en gardant le focus sur sa poignée. */
  protected onHandleKeydown(event: KeyboardEvent, index: number): void {
    const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (step === 0) {
      return;
    }
    event.preventDefault();
    const to = index + step;
    // Un déplacement à la fois : sinon une réponse en retard remettrait un ordre plus ancien.
    if (this.reordering || to < 0 || to >= (this.playlist()?.items.length ?? 0)) {
      return;
    }
    const handle = event.currentTarget as HTMLElement;
    this.moveItem(index, to);
    afterNextRender(() => handle.focus(), { injector: this.injector });
  }

  /** Déplace un morceau (liste ou courbe) : affiché tout de suite, enregistré, puis enchaînements recalculés. */
  protected moveItem(from: number, to: number): void {
    const playlist = this.playlist();
    if (playlist === null || from === to) {
      return;
    }
    const items = [...playlist.items];
    moveItemInArray(items, from, to);
    this.state.set({ kind: 'ready', playlist: { ...playlist, items } });
    this.actionError.set(null);
    this.reordering = true;
    this.service
      .reorder(
        this.playlistId,
        items.map((i) => i.item_id),
      )
      .subscribe({
        next: () => this.reload(),
        error: (err: HttpErrorResponse) => {
          this.fail(
            err,
            err.status === 422
              ? 'La playlist a changé entre-temps : elle a été rechargée.'
              : "Impossible d'enregistrer le nouvel ordre.",
          );
          this.reload();
        },
      });
  }

  /** Retire un morceau de la playlist. */
  protected removeItem(item: PlaylistItem): void {
    this.actionError.set(null);
    this.service.removeItem(this.playlistId, item.item_id).subscribe({
      next: () => this.reload(),
      error: (err: HttpErrorResponse) => this.fail(err, 'Impossible de retirer ce morceau.'),
    });
  }

  /** Annule la dernière modification des morceaux, ou la rétablit. */
  protected undo(): void {
    this.actionError.set(null);
    this.service.undo(this.playlistId).subscribe({
      next: () => this.reload(),
      error: (err: HttpErrorResponse) => {
        this.fail(err, "Impossible d'annuler.");
        this.reload();
      },
    });
  }

  /** Télécharge la playlist en texte : détaillée (BPM, tonalité, enchaînements) ou simple tracklist. */
  protected downloadText(format: PlaylistTextFormat): void {
    const playlist = this.playlist();
    if (playlist !== null) {
      this.files.saveText(playlistFileName(playlist.name, format), playlistText(playlist, format));
    }
  }

  /** Exporte la playlist vers Spotify, ou met à jour l'export précédent. */
  protected exportToSpotify(): void {
    this.exporting.set(true);
    this.actionError.set(null);
    this.exportOutcome.set(null);
    this.service.exportToSpotify(this.playlistId).subscribe({
      next: (outcome) => {
        this.exporting.set(false);
        this.exportOutcome.set(outcome);
        this.state.update((s) =>
          s.kind === 'ready'
            ? {
                ...s,
                playlist: {
                  ...s.playlist,
                  spotify_export: { url: outcome.url, exported_at: outcome.exported_at },
                },
              }
            : s,
        );
      },
      error: (err: HttpErrorResponse) => {
        this.exporting.set(false);
        // Ici, un 401 vient de Spotify (jeton expiré ou révoqué) : on affiche le message, sans quitter la page.
        this.actionError.set(apiErrorMessage(err, "L'export vers Spotify a échoué."));
      },
    });
  }

  /** Duplique la playlist et ouvre la copie. */
  protected duplicate(): void {
    this.service.copy(this.playlistId).subscribe({
      next: (copy) => {
        this.currentPlaylist.refresh();
        void this.router.navigate(['/playlists', copy.id]);
      },
      error: (err: HttpErrorResponse) => this.fail(err, 'Impossible de dupliquer la playlist.'),
    });
  }

  /** Supprime la playlist après confirmation, puis revient à la liste. */
  protected remove(playlist: PlaylistDetail): void {
    if (!confirm(`Supprimer « ${playlist.name} » ? Les morceaux restent dans le catalogue.`)) {
      return;
    }
    this.service.delete(this.playlistId).subscribe({
      next: () => {
        this.currentPlaylist.refresh();
        this.backToList();
      },
      error: (err: HttpErrorResponse) => this.fail(err, 'Impossible de supprimer la playlist.'),
    });
  }

  /** Montre dans la liste le morceau cliqué sur le disque : il s'allume un instant. */
  protected reveal(place: number): void {
    const item = this.playlist()?.items.at(place);
    if (item === undefined) {
      return;
    }
    this.arrived.set(new Set([item.item_id]));
    document
      .getElementById(`morceau-${item.item_id}`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /** Revient à la liste des playlists. */
  protected backToList(): void {
    void this.router.navigate(['/playlists']);
  }

  /** Affiche l'échec d'une action ; 401 = pas connectée. */
  private fail(err: HttpErrorResponse, fallback: string): void {
    if (err.status === 401) {
      this.state.set({ kind: 'disconnected' });
    } else if (err.status === 422) {
      this.actionError.set(fallback);
    } else {
      this.actionError.set(apiErrorMessage(err, fallback));
    }
  }
}
