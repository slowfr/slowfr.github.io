# Firestore Security Specification (`site_stats`)

## 1. Data Invariants
- Only document `/site_stats/views` may be created, read (`get`), or updated.
- No collection listing (`list`) or document deletion (`delete`) is ever permitted.
- `count` must always be a positive integer starting at `1` on creation and incrementing by strictly `+1` (`incoming().count == existing().count + 1`) on every update, capped below `1000000000`.
- `updatedAt` must always equal `request.time` (server timestamp), preventing backdated or forged timestamps.
- No extra ("shadow" or "ghost") fields may ever be attached (`keys().hasOnly(['count', 'updatedAt'])` and `affectedKeys().hasOnly(['count', 'updatedAt'])`).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. `create /site_stats/views` with `{ count: 999, updatedAt: serverTimestamp() }` (initial count > 1).
2. `create /site_stats/views` with `{ count: 0, updatedAt: serverTimestamp() }` (zero/non-positive count).
3. `create /site_stats/views` with `{ count: 1, updatedAt: serverTimestamp(), isAdmin: true }` (shadow field injection).
4. `create /site_stats/views` with `{ count: 1, updatedAt: Timestamp.fromMillis(1000) }` (forged non-server timestamp).
5. `create /site_stats/other_doc` with `{ count: 1, updatedAt: serverTimestamp() }` (unauthorized document ID).
6. `create /site_stats/${'a'.repeat(200)}` with `{ count: 1, updatedAt: serverTimestamp() }` (oversized/poisoned document ID).
7. `update /site_stats/views` with `{ count: existing + 50, updatedAt: serverTimestamp() }` (multi-step jump).
8. `update /site_stats/views` with `{ count: existing - 1, updatedAt: serverTimestamp() }` (counter decrement/reset).
9. `update /site_stats/views` with `{ count: "100", updatedAt: serverTimestamp() }` (type poisoning string instead of int).
10. `update /site_stats/views` with `{ count: existing + 1, updatedAt: serverTimestamp(), role: "owner" }` (shadow update field).
11. `list /site_stats` query (unbounded collection scan).
12. `delete /site_stats/views` (destructive deletion).
