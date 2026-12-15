// M1: is there a way to reach a friend here? (The only two-player code in the start bundle; the rest loads when you press "Play with a friend".) Under the dev server (the relay), and
// wherever the browser can make a direct link (M1b: RTCPeerConnection; an iframe that does not allow it says no here and the button is not shown).
export const netAvailable = () => !!import.meta.hot || typeof RTCPeerConnection === 'function';
