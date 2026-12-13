# Decisions

Decisions made while building, newest last. For each: the date, the decision, and the reason.

- 2026-12-13. Share a catalog of rank patterns across hints and validation to keep wild substitutions consistent. For equally powerful ordinary combinations of different types on lead, compare their high ranks, then prefer the later catalog entry on a tie. On follow, restrict ordinary candidates to the led type. Bots lead long natural groups to reduce the number of turns.

- 2026-12-13. Remove a submitted double tribute immediately and expose it in an extra offers field. This lets everyone see the card and count while the second giver chooses, before the protocol can name the recipients. Keep the reading and a first-play flag in public state for unambiguous hints and tribute displays after reconnect.

- 2026-12-13. Use an in-process seat adapter for bots so they receive the same private view and submit the same messages without loopback connections. Cap their delay at the clock duration on short test tables. Publish remaining milliseconds and clock duration so reconnects do not depend on synchronized clocks. Use POST /api/practice for immediate public play and GET /config for the runtime build label.

- 2026-12-13. Bundle Noto Sans SC as a fallback because Chromium rendered empty boxes for Chinese in a clean Linux environment. Serve font ranges locally for offline play.

- 2026-12-13. Keep the exchange summary visible for the entire hand so slow readers can review it. Mark the first matching copy of a received card because duplicate card codes are interchangeable. Use a browser-generated chime, unlocking audio on interaction for browsers that restrict autoplay.

- 2026-12-13. Use unminified production React builds with source maps. Chromium coverage mapped the minified bundle to library code, so the reporting script checks for browser function counts and combines the browser results with Vitest before enforcing 80 percent.

- 2026-12-13. Serialize moves per table and commit complete JSONB snapshots before sending state. This preserves private rule counters across crashes and lets unrelated tables run concurrently. Restart pending turns with a fresh clock and clear previous timeout notices. Use isolated Postgres schemas per test suite to avoid touching existing accounts and games.

- 2026-12-13. Normalize email addresses to lowercase, hash passwords with asynchronous salted scrypt, and store digests of random bearer tokens and codes. Use separate counters for confirmation and reset so reset requests cannot confirm an unverified account. Lock the account when consuming a code to keep retries and session revocation atomic.

- 2026-12-13. Use a locked lobby row to allocate seats and start the game with the same seat tokens. GET /api/tables/<id> gives members and invitees a lobby view with only their own token. Store every invitation for the rolling email limit and group by table for the newest-first list. Use current ratings under ordered row locks at settlement, so concurrent finishes cannot overwrite each other.

- 2026-12-13. Count the AI delay toward the turn clock. Treat an unconfigured model, provider failure or malformed answer like an illegal move to keep play moving. A pending timer identifies the exact turn, so stale work cannot act in a later trick.

- 2026-12-13. Group 2 moves display name entry from home to sign-up. Exercise that input on the new page in the group 1 browser journeys and sign in before practice, preserving the layout and table checks. After registration or password reset, direct the player to sign-in. Keep the bearer token in browser storage for reloads and invitation links.

- 2026-12-13. Poll invitations every three seconds and the waiting room every 800 milliseconds. This keeps changes visible without opening a second socket protocol. Send seated players to their own play links when the match starts.

- 2026-12-13. Keep the HTTP listener open for one second after draining the store on SIGTERM. A child process test showed even a health probe after 80 ms missed the 503 response when the database closed immediately.

- 2026-12-13. Save Chromium coverage before leaving each tested account or lobby page. Sampling only at the end missed already executed code from earlier documents. Keep the existing coverage threshold and source set.

- 2026-12-13. Store room voice on the private room. Existing rooms stay silent because their members never agreed to microphone use. New private tables opt in by default. Return the choice on the authenticated lobby read to keep creation and game messages unchanged.

- 2026-12-13. Use a separate /voice WebSocket on the same listener and heartbeat as /ws. Check the private room and human seat token in Postgres before accepting audio. Tag each binary packet with its source seat for separate decoding, replace duplicate connections and skip slow receivers to avoid stale playback.

- 2026-12-13. Acquire the microphone before the create or join request. Keep the audio context started by that click alive with same-document navigation into the lobby and match. This also preserves local mute and gain. Verify membership again on direct visits. The existing multiplayer browser journey selects voice off so it can still run without a microphone.
- 2026-12-13. Use a mono AudioWorklet with an RMS silence gate and WebCodecs Opus at 16 kbit/s. Each 60 ms speech packet normally uses 120 bytes, leaving room for framing within 32 kbit/s. Keep independent, briefly buffered playback queues for overlapping speakers. Test with two distinct synthetic microphone frequencies and sample the speaker signal after gain. Check for self-echo while the remote microphone is silent to avoid mistaking codec harmonics for local playback.

- 2026-12-13. Serialize schema upgrades with a transaction advisory lock and check the schema inside the lock. Store test mail in Postgres so all copies see the same ordered mailbox. Sample machine counters locally and use cgroup counters in the Docker image so sibling processes count against the same limits.

- 2026-12-13. Give each process a random lease identity, renewed every half second for four seconds. Serialize placement briefly and count committed placements including lobbies so a burst stays balanced. Recover abandoned placements even under load to keep existing games moving. Lock the placement through snapshot and rating commit, bound idle time inside transactions, and discard sockets and timers after lease loss. Forward raw WebSocket upgrades to the owner for both seats and voice to preserve close codes, pings and binary packets.

- 2026-12-13. Run the same Node proxy in Compose and the local launcher. Discover healthy endpoints with repeated DNS lookups in Docker and ephemeral loopback ports locally. Print the local addresses and process IDs so integration tests can place clients on specific copies and kill an owner. Avoid replaying a POST after an uncertain write.

- 2026-12-13. Use a two-stage Node 22 build for both services, a named Postgres volume and a loopback-only port for the proxy. The host can terminate TLS with Caddy while the local stack works without certificates. Default model seats to the offline adapter so the default setup needs no credentials.

- 2026-12-13. Give proxied reads a one-second inactivity deadline and retry on a healthy peer. A SIGSTOP test showed that merely removing the silent endpoint from discovery leaves existing requests stuck. Explicitly flag a draining response so the proxy can safely retry it without retrying a genuine capacity refusal.

- 2026-12-13. Support both Linux cgroup layouts because a host using the older CPU accounting controller reports nanoseconds and exposes memory limits separately. Verify both with the same five-second load trace.

- 2026-12-13. Retry an interrupted WebSocket handshake at the proxy with jitter for up to seven seconds, only before the upgrade succeeds. The load run recovered all seats, but thousands of client retries arrived before takeover. Holding the handshake lets even a program that reconnects immediately get its state without another attempt.

- 2026-12-13. Isolate in-process tests from the runner's load. Simulating saturated CPU reproduced the reported table creation failures and the missing Mute button. Supply controlled readings to fixture stores, verify placement at 80% and rejection just above it, and run test files serially to keep Chromium and password hashing from competing with short turn clocks. Tests still run concurrent requests and processes within each scenario. Production and TEST_MODE servers retain the real sampler.

- 2026-12-13. For the subprocess tests, set both busy and available readings in the disposable Postgres schema on registration and heartbeat. Simulating only the busy copy left the other copy vulnerable to host load, especially when it registered again after SIGCONT. Assert the owner of the second game before killing it. No server flags or changes to production admission handling are needed.

- 2026-12-13. Skip the model request when its configured delay consumes the full turn. A fresh run found a late model playing instead of passing. The callback capped at 100 ms can observe 99 ms of wall time, even though the requested delay is 200 ms. A controlled timer test reproduces that boundary.
