import { TestBed } from '@angular/core/testing';
import { LANG_STORAGE_KEY, LanguageService } from '../../core/language.service';
import { LanguageSwitchComponent } from './language-switch.component';

describe('LanguageSwitchComponent', () => {
  beforeEach(() => localStorage.setItem(LANG_STORAGE_KEY, 'fr'));
  afterEach(() => localStorage.removeItem(LANG_STORAGE_KEY));

  it('marque la langue en cours et passe à l’autre au clic', async () => {
    const fixture = TestBed.createComponent(LanguageSwitchComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const fr = root.querySelector<HTMLButtonElement>('[data-testid="lang-fr"]')!;
    const en = root.querySelector<HTMLButtonElement>('[data-testid="lang-en"]')!;
    expect(fr.getAttribute('aria-pressed')).toBe('true');
    expect(en.getAttribute('aria-pressed')).toBe('false');

    en.click();
    await fixture.whenStable();

    expect(TestBed.inject(LanguageService).lang()).toBe('en');
    expect(en.getAttribute('aria-pressed')).toBe('true');
    expect(fr.getAttribute('aria-pressed')).toBe('false');
  });
});
