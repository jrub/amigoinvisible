// The draw: who gives to whom. People are numbered 0..n-1; couples are pairs
// of numbers who must not give to each other (in either direction).

const MAX_TRIES = 100000;

// Unbiased integer in [0, n) from the platform's secure random generator.
// Rejection sampling avoids the small bias of a plain modulo.
export function cryptoRandom(n) {
  const limit = Math.floor(0x100000000 / n) * n;
  const buffer = new Uint32Array(1);
  do crypto.getRandomValues(buffer); while (buffer[0] >= limit);
  return buffer[0] % n;
}

const numbers = (n) => Array.from({ length: n }, (_, i) => i);

function shuffle(list, random) {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function allowedMatrix(n, couples) {
  const allowed = numbers(n).map((giver) => numbers(n).map((receiver) => giver !== receiver));
  for (const [a, b] of couples) {
    allowed[a][b] = false;
    allowed[b][a] = false;
  }
  return allowed;
}

// Maximum bipartite matching (Kuhn's augmenting paths). giverOf[receiver]
// is the matched giver or -1; unmatched lists givers left without a receiver.
function findMatching(n, givers, options) {
  const giverOf = new Array(n).fill(-1);
  const augment = (giver, seen) => {
    for (const receiver of options[giver]) {
      if (seen[receiver]) continue;
      seen[receiver] = true;
      if (giverOf[receiver] === -1 || augment(giverOf[receiver], seen)) {
        giverOf[receiver] = giver;
        return true;
      }
    }
    return false;
  };
  const unmatched = givers.filter((giver) => !augment(giver, new Array(n).fill(false)));
  return { giverOf, unmatched };
}

// When the matching is not perfect, the givers reachable from an unmatched
// one by alternating paths have fewer possible receivers than people
// (Hall's theorem). That set is what we report: who is left without options.
function peopleWithoutOptions(start, options, giverOf) {
  const stuck = new Set([start]);
  const receivers = new Set();
  const queue = [start];
  while (queue.length > 0) {
    for (const receiver of options[queue.shift()]) {
      if (receivers.has(receiver)) continue;
      receivers.add(receiver);
      const giver = giverOf[receiver];
      if (!stuck.has(giver)) {
        stuck.add(giver);
        queue.push(giver);
      }
    }
  }
  const sorted = (set) => [...set].sort((a, b) => a - b);
  return { stuck: sorted(stuck), options: sorted(receivers) };
}

// Returns { ok: true, receivers } where receivers[giver] is the person they
// give to, or { ok: false, stuck, options } when no valid draw exists.
export function draw(n, couples, { random = cryptoRandom, maxTries = MAX_TRIES } = {}) {
  const allowed = allowedMatrix(n, couples);
  const options = allowed.map((row) => numbers(n).filter((receiver) => row[receiver]));

  const { giverOf, unmatched } = findMatching(n, numbers(n), options);
  if (unmatched.length > 0) {
    return { ok: false, ...peopleWithoutOptions(unmatched[0], options, giverOf) };
  }

  // Shuffle until every pair is allowed: every valid draw is equally likely.
  for (let tries = 0; tries < maxTries; tries++) {
    const receivers = shuffle(numbers(n), random);
    if (receivers.every((receiver, giver) => allowed[giver][receiver])) {
      return { ok: true, receivers };
    }
  }

  // Only with very tight couples: a randomized matching. Always valid, but
  // not every draw is exactly equally likely.
  const shuffledOptions = options.map((list) => shuffle(list, random));
  const matching = findMatching(n, shuffle(numbers(n), random), shuffledOptions);
  const receivers = new Array(n);
  matching.giverOf.forEach((giver, receiver) => { receivers[giver] = receiver; });
  return { ok: true, receivers };
}

// Independent check of a result before it is saved: everyone gives once and
// receives once, nobody gives to themselves, no couple is paired.
export function isValidDraw(n, couples, receivers) {
  if (!Array.isArray(receivers) || receivers.length !== n) return false;
  if (new Set(receivers).size !== n) return false;
  const inRange = receivers.every((r) => Number.isInteger(r) && r >= 0 && r < n);
  if (!inRange) return false;
  if (receivers.some((receiver, giver) => receiver === giver)) return false;
  return couples.every(([a, b]) => receivers[a] !== b && receivers[b] !== a);
}
