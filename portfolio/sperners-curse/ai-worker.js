// Lets the strategic opponent calculate beside the page, so that the page stays responsive.
importScripts('engine.js', 'ai.js');

self.onmessage = ({ data: { state, level } }) => {
    self.postMessage(self.SpernerAI.chooseMove(state, { level }));
};
