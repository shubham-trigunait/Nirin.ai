/** Usernames Nirin makes up, so that nobody has to think of one to get in. Plain, friendly words only. People can change theirs at any time. */
export const FIRST = ['amber', 'bold', 'brave', 'bright', 'calm', 'cheery', 'clever', 'cosmic', 'cosy', 'curious', 'daring', 'eager', 'early', 'gentle', 'golden', 'happy', 'honest', 'jolly', 'keen', 'kind', 'lively', 'lucky', 'mellow', 'merry', 'mighty', 'misty', 'nimble', 'noble', 'patient', 'quick', 'quiet', 'sunny', 'swift', 'tidy', 'warm', 'wise', 'witty', 'zesty'];
export const SECOND = ['badger', 'bamboo', 'banyan', 'beacon', 'cedar', 'comet', 'compass', 'coral', 'dolphin', 'falcon', 'fern', 'gecko', 'harbour', 'heron', 'island', 'kite', 'koala', 'lantern', 'lotus', 'mango', 'maple', 'meadow', 'meteor', 'monsoon', 'otter', 'panda', 'peacock', 'pebble', 'pepper', 'puffin', 'rocket', 'sailor', 'sparrow', 'sunrise', 'teapot', 'tiger', 'turtle', 'walnut'];
const one = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)];
/** Such as calm_otter_42. Always within the rules of usernameProblem(). */
export const invent = () => `${one(FIRST)}_${one(SECOND)}_${10 + Math.floor(Math.random() * 90)}`;
