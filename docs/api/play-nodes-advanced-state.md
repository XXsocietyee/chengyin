# Play nodes: state of the special game (QA-097b)

`GET /api/play/nodes` — two read-only fields on a stop that has an enabled special game
(`advancedConfigJson` from the frozen config of the running game, checked with
`AdvancedGameConfigValidator.hasEnabledMechanic`). Every other field is unchanged.

| Field | Type | Meaning |
|---|---|---|
| `advancedGameState` | string | `NOT_STARTED`, `STARTED`, `COMPLETED`, `FAILED` or `TIMED_OUT` |
| `advancedGameSessionId` | number | Same value as `sessionId` from `POST /api/play/advanced/start`. Missing when `NOT_STARTED`. Can be passed to `GET /api/play/advanced/state`. |

## Rules

- The session is chosen the same way as in `start` and `completeGate`: shared team game, then the generic player
  game, then the player's own session in the current play instance, else the latest team session.
  After a restart (new play instance) the old game is `NOT_STARTED`.
- Reading never writes: no insert, no update, no timeout write, no version change, no reward, no row lock.
  Shared team games are read once per route with a plain read of the team state, never `FOR UPDATE`,
  so refreshing the page does not wait for a team member who is solving a co-op puzzle.
- A running session whose deadline has passed is `TIMED_OUT`, or `COMPLETED` when the frozen config would count
  the timeout as passed (`outcomeRules` v1 with `timer.timeoutResult = COMPLETED`). A failure that was already
  stored because of the timeout is also `TIMED_OUT`.
- `COMPLETED` is only sent when the special game itself lets the player go on. A finished session with an open
  compass check is `STARTED`. A zero-HP challenge that ended without success is `FAILED`.
- A running session whose steps are all done is still `STARTED` until the stop is completed.
- A stop that is still locked by its predecessor gets neither field.
- A viewer who is not registered (for example a club leader watching) gets `NOT_STARTED`. No sessions are read.
- If the state cannot be read, both fields are left out for that stop and a warning is logged.
- No answers, solutions or `state_json` content are sent.

## Example

```json
{
  "nodeId": 29,
  "advancedConfigJson": "{...}",
  "advancedGameState": "STARTED",
  "advancedGameSessionId": 51
}
```
