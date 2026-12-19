export let game = {
  deck: 'office',
  identity: 'random',
  shift: 'free',
  capacity: 6,
  size: 3,
  coop: false,
  match: null,
  selectedTargetId: null,
};
export const ui = {
  catalog: 'office',
  currentHexChoices: [],
  hexRefreshed: [false, false, false],
  draftedRounds: {},
  codexCategory: 'ALL',
  restoring: false,
  focusedAug: '',
  unread: 0,
  chatOpen: false,
  covered: false,
};
export let net = {
  peer: null,
  bc: null,
  chatInbox: null,
  hostConns: [],
  guestConn: null,
  myId: 'p-' + Math.random().toString(36).slice(2, 8),
  mode: 'host',
  isSpectator: false,
  currentRoomCode: '',
  lobbyMembers: [],
  botTotalPlayers: 6,
  joinTimeoutTimer: null,
  joinRetryTimer: null,
  joinCountdownTimer: null,
  joinHandshakeDone: false,
  offlineSince: 0,
  lastHost: 0,
  leader: '',
  recovery: 0,
  retryAt: 0,
  dialing: null,
  changedHost: false,
  roomAlias: null,
  aliasRetry: 0,
};

// The Node entry point supplies room-local bindings before the first match.
// Browser builds use the single tab's plain objects above.
export function bindSessions(current) {
  const defaults = { game, net };
  function local(key) {
    return new Proxy(
      {},
      {
        get: (_, field) => current()[key][field],
        set: (_, field, value) => {
          current()[key][field] = value;
          return true;
        },
      },
    );
  }
  game = local('game');
  net = local('net');
  return () => structuredClone(defaults);
}
