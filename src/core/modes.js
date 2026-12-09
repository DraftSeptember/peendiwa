// Game modes: walk | inspect | climb | fall | belay (B1). enterClimb is a stub for G2 (climb dev sets `modes.handlers.climb`).
export const modes = {
  mode: 'walk', uiOpen: false, // uiOpen: a modal (journal) blocks walking input
 listeners: [], stubCalls: 0, lastProblem: null,
  setMode(m) { this.mode = m; this.listeners.forEach(f => f(m)); },
  handlers: { climb: null },
  enterClimb(problemId) {
    if (this.handlers.climb) return this.handlers.climb(problemId);
    console.info('[modes] enterClimb stub:', problemId); this.stubCalls++; this.lastProblem = problemId;
    this.onStub?.(problemId);
  },
};
