// Lets the strategic opponent calculate beside the page, so that the page stays responsive.
importScripts('engine.js', 'fog.js', 'solver.js', 'ai.js');

self.onmessage = ({ data: { state, ...options } }) => {
    self.postMessage(self.TuckerAI.chooseMove(state, options));
};
