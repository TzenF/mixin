import { inject } from '@angular/core';
import { CanMatchFn } from '@angular/router';
import { AccessService } from './access.service';

/** Laisse passer seulement dans la démo ou la vitrine : la route suivante (la vraie page) sert sinon. */
export const limitedOnly: CanMatchFn = () => inject(AccessService).limited();
