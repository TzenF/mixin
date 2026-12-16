import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LANG_STORAGE_KEY, LanguageService } from './language.service';

describe('LanguageService', () => {
  /** Faux document : stockage local en mémoire et langue du navigateur au choix. */
  function fakeDocument(browserLang: string, stored: string | null = null) {
    const store = new Map<string, string>(stored ? [[LANG_STORAGE_KEY, stored]] : []);
    return {
      defaultView: {
        navigator: { language: browserLang },
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => store.set(key, value),
        },
      },
      store,
    };
  }

  /** Crée le service sur ce faux document. */
  function create(doc: ReturnType<typeof fakeDocument>): LanguageService {
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: doc }] });
    const service = TestBed.inject(LanguageService);
    TestBed.tick();
    return service;
  }

  it('suit la langue du navigateur au premier passage', () => {
    expect(create(fakeDocument('fr-FR')).lang()).toBe('fr');
    TestBed.resetTestingModule();
    expect(create(fakeDocument('en-GB')).lang()).toBe('en');
  });

  it('garde le choix fait et le réapplique ensuite', () => {
    const doc = fakeDocument('fr-FR');
    const service = create(doc);

    service.set('en');
    TestBed.tick();

    expect(service.lang()).toBe('en');
    expect(doc.store.get(LANG_STORAGE_KEY)).toBe('en');
    TestBed.resetTestingModule();
    expect(create(fakeDocument('fr-FR', 'en')).lang()).toBe('en');
  });
});
