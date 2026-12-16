import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, BaseRouteReuseStrategy } from '@angular/router';

/** Donnée de route : la page est recréée quand ses paramètres changent (`data: { [RECREATE_ON_PARAMS]: true }`). */
export const RECREATE_ON_PARAMS = 'recreateOnParams';

/**
 * Réutilise les pages comme Angular, sauf celles marquées `RECREATE_ON_PARAMS` : passer d'un set à un autre
 * (« Dupliquer » ouvre la copie) recrée la page, qui ne garde ni l'identifiant ni l'état de l'ancien set.
 */
@Injectable()
export class ParamAwareReuseStrategy extends BaseRouteReuseStrategy {
  /** Vrai si la page peut rester affichée pour la nouvelle adresse. */
  override shouldReuseRoute(
    future: ActivatedRouteSnapshot,
    current: ActivatedRouteSnapshot,
  ): boolean {
    if (!super.shouldReuseRoute(future, current)) {
      return false;
    }
    if (future.routeConfig?.data?.[RECREATE_ON_PARAMS] !== true) {
      return true;
    }
    const keys = new Set([...future.paramMap.keys, ...current.paramMap.keys]);
    return [...keys].every((key) => future.paramMap.get(key) === current.paramMap.get(key));
  }
}
