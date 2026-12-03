importScripts('triangulation.js', 'engine.js', 'ai.js');

self.onmessage = function (event) {
    const message = event.data || {};
    if (message.type !== 'move') {
        return;
    }

    try {
        const move = self.SpernerAI.chooseMove(message.state, {
            level: message.level,
            timeLimit: message.timeLimit,
            maxDepth: message.maxDepth,
        });
        self.postMessage({ id: message.id, move });
    } catch (error) {
        self.postMessage({ id: message.id, error: error && error.message ? error.message : String(error) });
    }
};
