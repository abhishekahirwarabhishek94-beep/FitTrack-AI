# FitTrack AI Firestore Security Specification

## Data Invariants
1. Every document under `/users/{userId}` and its subcollections is strictly owner-isolated (`request.auth.uid == userId` and `request.auth.token.email_verified == true`).
2. Subcollection documents (`workouts`, `routines`, `meals`, `hydration`, `habits`, `coachMessages`, `challenges`, `gameSessions`, `savedPlaces`) require the parent `/users/{userId}` document to exist (`exists(...)` Master Gate) and must carry `userId == request.auth.uid`.
3. Client writes cannot introduce ghost/shadow fields (such as `isPremium`, `role`, `isAdmin`, `subscriptionActive`) because every entity helper enforces `keys().hasOnly(...)` and updates enforce `affectedKeys().hasOnly(...)`.
4. All document IDs are strictly validated via `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
5. All strings enforce `.size()` bounds and all arrays enforce bounded lengths and element type checks.
6. Immutable fields (`uid`, `userId`, `id`, `createdAt`) cannot be altered on update, and `createdAt` / `updatedAt` must equal `request.time`.
7. `savedPlaces` strictly restricts stored Google Maps references to `placeId` (`^[a-zA-Z0-9_\-]+$`, max 256 chars) plus user-authored `customLabel` and `category` to honor Google Maps Platform ToS.

## The Dirty Dozen Adversarial Payloads
1. **Cross-User Profile Read**: User B attempts `get` on `/users/userA`. Expected: `PERMISSION_DENIED`.
2. **Ghost Premium Escalation**: User A creates `/users/userA` with extra field `isPremium: true`. Expected: `PERMISSION_DENIED`.
3. **Unverified Email Write**: User with `email_verified: false` writes `/users/userA/workouts/w1`. Expected: `PERMISSION_DENIED`.
4. **Orphan Subcollection Write**: User A writes `/users/userA/gameSessions/g1` before `/users/userA` exists. Expected: `PERMISSION_DENIED`.
5. **Identity Spoofing**: User A writes `/users/userA/savedPlaces/s1` with `userId: "userB"`. Expected: `PERMISSION_DENIED`.
6. **ID Poisoning**: User A creates `/users/userA/workouts/invalid$id!with..chars`. Expected: `PERMISSION_DENIED`.
7. **Timestamp Forgery**: User A writes `createdAt` with a backdated client timestamp instead of `request.time`. Expected: `PERMISSION_DENIED`.
8. **Immutable Field Tampering**: User A updates `/users/userA/meals/m1` attempting to alter `createdAt` or `userId`. Expected: `PERMISSION_DENIED`.
9. **Value Poisoning on Create/Update**: User A writes a `gameSession` with negative score (`-10`) or excessive score (`999999999`) or invalid `savedPlaces` category. Expected: `PERMISSION_DENIED`.
10. **Array Exhaustion**: User A creates a workout with 31+ exercises or equipment array > 8 items. Expected: `PERMISSION_DENIED`.
11. **Blanket List Query**: User B lists `/users/userA/gameSessions` or `/users/userA/savedPlaces`. Expected: `PERMISSION_DENIED`.
12. **Catch-All Unmapped Path**: Any authenticated user reads/writes `/admin/secrets` or `/subscriptions/userA`. Expected: `PERMISSION_DENIED`.
