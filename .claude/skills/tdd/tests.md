# Bons et mauvais tests

<!-- Adapté de mattpocock/skills (licence MIT) : traduit, exemples ramenés au projet. -->

## Bons tests

**Style intégration** : passer par les vraies interfaces, pas par des simulations des parties internes.

```python
# BON : vérifie un comportement observable
def test_refused_transition_offers_a_bridge(logged_in_client, tracks):
    a, b, c = tracks("8A 124", "3B 124", "9A 124")
    response = logged_in_client.get(f"/tracks/{a}/bridges/{b}")
    assert [t["id"] for t in response.json()] == [str(c)]
```

Caractéristiques :

- teste ce qui compte pour l'appelant ;
- n'utilise que l'interface publique ;
- survit aux remaniements internes ;
- décrit le QUOI, pas le COMMENT ;
- une seule vérification logique par test.

## Mauvais tests

**Couplés à l'implémentation** :

```typescript
// MAUVAIS : vérifie un détail interne
it('appelle http.post', () => {
  const post = vi.spyOn(http, 'post');
  service.addTrack(id);
  expect(post).toHaveBeenCalledTimes(1);
});
```

Signaux d'alerte :

- simuler des collaborateurs internes ;
- tester des fonctions privées ;
- vérifier un nombre ou un ordre d'appels ;
- le test casse quand on remanie sans changer le comportement ;
- le nom décrit le COMMENT, pas le QUOI ;
- vérifier par un moyen externe plutôt que par l'interface.

```python
# MAUVAIS : contourne l'interface pour vérifier
def test_rename_writes_column(logged_in_client, db, playlist_id):
    logged_in_client.patch(f"/playlists/{playlist_id}", json={"name": "Warm-up"})
    assert db.fetch_one("SELECT name FROM playlist WHERE id = %(id)s", {"id": playlist_id})["name"] == "Warm-up"

# BON : vérifie par l'interface
def test_rename_is_visible_in_detail(logged_in_client, playlist_id):
    logged_in_client.patch(f"/playlists/{playlist_id}", json={"name": "Warm-up"})
    assert logged_in_client.get(f"/playlists/{playlist_id}").json()["name"] == "Warm-up"
```

**Tautologiques** : la valeur attendue reprend l'implémentation.

```typescript
// MAUVAIS : recalcule l'attendu comme le code
expect(formatDuration(ms)).toBe(`${Math.round(ms / 60_000)} min`);

// BON : un littéral connu
expect(formatDuration(47 * 60_000)).toBe('47 min');
```

Les exemples ci-dessus montrent la forme ; les noms de fixtures (`tracks`, `playlist_id`) sont à vérifier dans
`tests/conftest.py` avant de s'en servir.
