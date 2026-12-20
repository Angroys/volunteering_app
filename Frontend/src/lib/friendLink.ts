// The friend link someone opened before signing in. Kept for this tab only, so
// the next person on a shared device doesn't get somebody else's friend.
// Signing up also saves it in the account, as the email may open elsewhere.
const KEY = 'relay-friend-link';

export const friendUrl = (token: string) => `${window.location.origin}/f/${token}`;
export const keepFriendToken = (token: string) => sessionStorage.setItem(KEY, token);
export const keptFriendToken = () => sessionStorage.getItem(KEY);
export const dropFriendToken = () => sessionStorage.removeItem(KEY);
